use anyhow::Result;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::VecDeque;
use std::future::Future;
use std::pin::Pin;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::AppHandle;
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};
use tokio::sync::Mutex;
use tokio::time::{timeout, Instant};

const SIDECAR_TIMEOUT: Duration = Duration::from_secs(120);
const STDERR_TAIL_LIMIT: usize = 5;
const MAX_RESTART_ATTEMPTS: usize = 1;

type BoxFuture<'a, T> = Pin<Box<dyn Future<Output = T> + Send + 'a>>;
type BoxSidecarSession = Box<dyn SidecarSessionTransport>;

#[derive(Serialize)]
struct SidecarRequest<'a> {
    command: &'a str,
    args: Value,
}

#[derive(Debug, Deserialize)]
struct SidecarResponse<T> {
    success: bool,
    data: Option<T>,
    error: Option<String>,
}

trait SidecarSessionTransport: Send {
    fn write(&mut self, buf: &[u8]) -> Result<()>;
    fn recv<'a>(&'a mut self) -> BoxFuture<'a, Option<CommandEvent>>;
    fn kill(&mut self) -> Result<()>;
}

struct LiveSidecarSession {
    rx: tauri::async_runtime::Receiver<CommandEvent>,
    child: Option<CommandChild>,
}

impl SidecarSessionTransport for LiveSidecarSession {
    fn write(&mut self, buf: &[u8]) -> Result<()> {
        self.child
            .as_mut()
            .ok_or_else(|| anyhow::anyhow!("Sidecar 会话已关闭"))?
            .write(buf)?;
        Ok(())
    }

    fn recv<'a>(&'a mut self) -> BoxFuture<'a, Option<CommandEvent>> {
        Box::pin(async move { self.rx.recv().await })
    }

    fn kill(&mut self) -> Result<()> {
        if let Some(child) = self.child.take() {
            child.kill()?;
        }
        Ok(())
    }
}

struct SidecarManager {
    session: Mutex<Option<BoxSidecarSession>>,
}

fn is_idempotent_sidecar_command(command: &str) -> bool {
    !matches!(
        command,
        "write_mod_settings" | "extract_pak" | "rename_save" | "build_project_pak"
    )
}

impl SidecarManager {
    fn new() -> Self {
        Self {
            session: Mutex::new(None),
        }
    }

    async fn call_with_spawn<T, Spawn>(&self, command: &str, args: Value, spawn: Spawn) -> Result<T>
    where
        T: for<'de> Deserialize<'de>,
        Spawn: Fn() -> Result<BoxSidecarSession>,
    {
        let request = serialize_sidecar_request(command, args)?;
        let mut session = self.session.lock().await;
        let mut last_restart_cause: Option<anyhow::Error> = None;
        let max_attempts = if is_idempotent_sidecar_command(command) {
            MAX_RESTART_ATTEMPTS
        } else {
            0
        };

        for attempt in 0..=max_attempts {
            ensure_session(&mut session, &spawn).map_err(|spawn_error| {
                if let Some(previous) = last_restart_cause.take() {
                    anyhow::anyhow!("{previous}；Sidecar 重启失败：{spawn_error}")
                } else {
                    spawn_error
                }
            })?;

            let response = {
                let active_session = session
                    .as_mut()
                    .expect("sidecar session must exist after ensure_session");
                run_sidecar_request::<T>(active_session.as_mut(), &request, command).await
            };

            match response {
                Ok(response) => return unwrap_sidecar_response(command, response),
                Err(error) if attempt < max_attempts => {
                    last_restart_cause = Some(error);
                    clear_session(&mut session);
                }
                Err(error) => {
                    clear_session(&mut session);
                    return Err(error);
                }
            }
        }

        unreachable!("sidecar retry loop should always return")
    }
}

/// 调用 C# Sidecar，发送一条命令并等待响应。
/// 通过单实例持久化会话串行复用 sidecar；幂等读命令在会话失效时自动重启重试一次。
pub async fn call_sidecar<T: for<'de> Deserialize<'de>>(
    app: &AppHandle,
    command: &str,
    args: Value,
) -> Result<T> {
    sidecar_manager()
        .call_with_spawn(command, args, || spawn_live_sidecar(app))
        .await
}

/// 应用退出或自动更新前主动释放持久化 Sidecar 进程，解除 LSLibNative.dll 文件占用锁。
pub fn shutdown_sidecar() {
    if let Ok(mut guard) = sidecar_manager().session.try_lock() {
        clear_session(&mut guard);
    }
}

fn sidecar_manager() -> &'static SidecarManager {
    static SIDECAR_MANAGER: OnceLock<SidecarManager> = OnceLock::new();
    SIDECAR_MANAGER.get_or_init(SidecarManager::new)
}

fn spawn_live_sidecar(app: &AppHandle) -> Result<BoxSidecarSession> {
    let sidecar_cmd = app.shell().sidecar("bg3mm-sidecar")?;
    let (rx, child) = sidecar_cmd.spawn()?;
    Ok(Box::new(LiveSidecarSession {
        rx,
        child: Some(child),
    }))
}

fn ensure_session<Spawn>(session: &mut Option<BoxSidecarSession>, spawn: &Spawn) -> Result<()>
where
    Spawn: Fn() -> Result<BoxSidecarSession>,
{
    if session.is_none() {
        *session = Some(spawn()?);
    }
    Ok(())
}

fn clear_session(session: &mut Option<BoxSidecarSession>) {
    if let Some(mut active_session) = session.take() {
        let _ = active_session.kill();
    }
}

fn serialize_sidecar_request(command: &str, args: Value) -> Result<String> {
    Ok(format!(
        "{}\n",
        serde_json::to_string(&SidecarRequest { command, args })?
    ))
}

async fn run_sidecar_request<T: for<'de> Deserialize<'de>>(
    session: &mut dyn SidecarSessionTransport,
    request: &str,
    command_name: &str,
) -> Result<SidecarResponse<T>> {
    session.write(request.as_bytes()).map_err(|error| {
        anyhow::anyhow!("Sidecar 命令 {} 写入失败：{}", command_name, error)
    })?;

    let deadline = Instant::now() + SIDECAR_TIMEOUT;
    let mut stderr_tail: VecDeque<String> = VecDeque::new();
    // 使用原始字节缓冲区按 '\n' 切帧后再解码 UTF-8，彻底杜绝中文多字节字符跨块截断变成 U+FFFD 乱码
    let mut stdout_bytes: Vec<u8> = Vec::new();

    loop {
        let now = Instant::now();
        if now >= deadline {
            return Err(anyhow::anyhow!(append_stderr_tail(
                format!("Sidecar 命令 {} 超时", command_name),
                &stderr_tail,
            )));
        }

        let remaining = deadline.saturating_duration_since(now);
        let event = timeout(remaining, session.recv())
            .await
            .map_err(|_| {
                anyhow::anyhow!(append_stderr_tail(
                    format!("Sidecar 命令 {} 超时", command_name),
                    &stderr_tail,
                ))
            })?;

        match event {
            Some(CommandEvent::Stdout(chunk)) => {
                stdout_bytes.extend_from_slice(&chunk);
                if let Some(response) = drain_sidecar_response_bytes::<T>(&mut stdout_bytes)? {
                    return Ok(response);
                }
            }
            Some(CommandEvent::Stderr(line)) => {
                push_tail(
                    &mut stderr_tail,
                    String::from_utf8_lossy(&line).trim().to_string(),
                );
            }
            Some(CommandEvent::Error(error)) => {
                return Err(anyhow::anyhow!(append_stderr_tail(
                    format!("Sidecar 进程错误: {}", error),
                    &stderr_tail,
                )));
            }
            Some(CommandEvent::Terminated(payload)) => {
                let mut message = "Sidecar 进程已退出".to_string();
                if let Some(code) = payload.code {
                    message = format!("{message}（退出码 {code}）");
                }
                return Err(anyhow::anyhow!(append_stderr_tail(message, &stderr_tail)));
            }
            Some(_) => {}
            None => {
                return Err(anyhow::anyhow!(append_stderr_tail(
                    "Sidecar 无响应".to_string(),
                    &stderr_tail,
                )));
            }
        }
    }
}

fn unwrap_sidecar_response<T>(command_name: &str, response: SidecarResponse<T>) -> Result<T> {
    if response.success {
        return Ok(response
            .data
            .ok_or_else(|| anyhow::anyhow!("Sidecar 命令 {} 返回空数据", command_name))?);
    }

    Err(anyhow::anyhow!(
        "Sidecar 命令 {} 失败：{}",
        command_name,
        response.error.unwrap_or_else(|| "未知错误".to_string())
    ))
}

fn append_stderr_tail(message: String, stderr_tail: &VecDeque<String>) -> String {
    if stderr_tail.is_empty() {
        message
    } else {
        format!("{message}；stderr: {}", format_stderr_tail(stderr_tail))
    }
}

fn try_parse_sidecar_response<T: for<'de> Deserialize<'de>>(
    line: &str,
) -> Result<Option<SidecarResponse<T>>> {
    let trimmed = line.trim();
    if !trimmed.starts_with('{') || !trimmed.contains("\"success\"") {
        return Ok(None);
    }
    Ok(Some(serde_json::from_str(trimmed)?))
}

fn drain_sidecar_response_bytes<T: for<'de> Deserialize<'de>>(
    buffer: &mut Vec<u8>,
) -> Result<Option<SidecarResponse<T>>> {
    while let Some(newline_index) = buffer.iter().position(|&b| b == b'\n') {
        let mut line_bytes: Vec<u8> = buffer.drain(..=newline_index).collect();
        if line_bytes.last() == Some(&b'\n') {
            line_bytes.pop();
        }
        if line_bytes.last() == Some(&b'\r') {
            line_bytes.pop();
        }
        let line = String::from_utf8_lossy(&line_bytes);
        if let Some(response) = try_parse_sidecar_response::<T>(&line)? {
            return Ok(Some(response));
        }
    }
    Ok(None)
}

#[cfg(test)]
fn drain_sidecar_response<T: for<'de> Deserialize<'de>>(
    buffer: &mut String,
) -> Result<Option<SidecarResponse<T>>> {
    let mut raw = std::mem::take(buffer).into_bytes();
    let result = drain_sidecar_response_bytes(&mut raw);
    *buffer = String::from_utf8_lossy(&raw).into_owned();
    result
}

fn push_tail(tail: &mut VecDeque<String>, line: String) {
    if line.is_empty() {
        return;
    }
    if tail.len() >= STDERR_TAIL_LIMIT {
        tail.pop_front();
    }
    tail.push_back(line);
}

fn format_stderr_tail(tail: &VecDeque<String>) -> String {
    tail.iter().cloned().collect::<Vec<_>>().join(" | ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;
    use std::sync::{
        atomic::{AtomicUsize, Ordering},
        Arc, Mutex as StdMutex,
    };
    use tokio::sync::mpsc::{unbounded_channel, UnboundedReceiver, UnboundedSender};
    use tokio::task::yield_now;

    struct FakeSidecarSession {
        writes: Arc<StdMutex<Vec<String>>>,
        rx: UnboundedReceiver<CommandEvent>,
        kill_calls: Arc<AtomicUsize>,
    }

    #[derive(Clone)]
    struct FakeSidecarHandle {
        tx: UnboundedSender<CommandEvent>,
        writes: Arc<StdMutex<Vec<String>>>,
        kill_calls: Arc<AtomicUsize>,
    }

    impl FakeSidecarHandle {
        fn send_stdout_line(&self, line: &str) {
            let _ = self.tx.send(CommandEvent::Stdout(line.as_bytes().to_vec()));
        }

        fn send_stderr_line(&self, line: &str) {
            let _ = self.tx.send(CommandEvent::Stderr(line.as_bytes().to_vec()));
        }

        fn send_error(&self, message: &str) {
            let _ = self.tx.send(CommandEvent::Error(message.to_string()));
        }

        fn send_terminated(&self, code: Option<i32>) {
            let _ = self.tx.send(CommandEvent::Terminated(
                tauri_plugin_shell::process::TerminatedPayload { code, signal: None },
            ));
        }

        fn writes(&self) -> Vec<String> {
            self.writes.lock().unwrap().clone()
        }

        fn kill_calls(&self) -> usize {
            self.kill_calls.load(Ordering::SeqCst)
        }
    }

    impl SidecarSessionTransport for FakeSidecarSession {
        fn write(&mut self, buf: &[u8]) -> Result<()> {
            self.writes
                .lock()
                .unwrap()
                .push(String::from_utf8(buf.to_vec())?);
            Ok(())
        }

        fn recv<'a>(&'a mut self) -> BoxFuture<'a, Option<CommandEvent>> {
            Box::pin(async move { self.rx.recv().await })
        }

        fn kill(&mut self) -> Result<()> {
            self.kill_calls.fetch_add(1, Ordering::SeqCst);
            Ok(())
        }
    }

    struct FakeSpawner {
        sessions: StdMutex<VecDeque<FakeSidecarSession>>,
        spawn_count: AtomicUsize,
    }

    impl FakeSpawner {
        fn new(sessions: Vec<FakeSidecarSession>) -> Self {
            Self {
                sessions: StdMutex::new(VecDeque::from(sessions)),
                spawn_count: AtomicUsize::new(0),
            }
        }

        fn spawn_box(&self) -> Result<BoxSidecarSession> {
            self.spawn_count.fetch_add(1, Ordering::SeqCst);
            self.sessions
                .lock()
                .unwrap()
                .pop_front()
                .map(|session| Box::new(session) as BoxSidecarSession)
                .ok_or_else(|| anyhow::anyhow!("no fake sidecar session queued"))
        }

        fn spawn_count(&self) -> usize {
            self.spawn_count.load(Ordering::SeqCst)
        }
    }

    fn fake_session() -> (FakeSidecarSession, FakeSidecarHandle) {
        let (tx, rx) = unbounded_channel();
        let writes = Arc::new(StdMutex::new(Vec::new()));
        let kill_calls = Arc::new(AtomicUsize::new(0));
        (
            FakeSidecarSession {
                writes: writes.clone(),
                rx,
                kill_calls: kill_calls.clone(),
            },
            FakeSidecarHandle {
                tx,
                writes,
                kill_calls,
            },
        )
    }

    fn success_line(data: Value) -> String {
        format!(
            "{}\n",
            serde_json::json!({
                "success": true,
                "data": data,
                "error": null
            })
        )
    }

    async fn wait_for_write_count(handle: &FakeSidecarHandle, expected: usize) {
        for _ in 0..100 {
            if handle.writes().len() >= expected {
                return;
            }
            yield_now().await;
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        panic!("timed out waiting for write count {expected}");
    }

    #[test]
    fn parses_sidecar_response_after_stdout_noise() {
        let mut buffer = String::new();
        buffer.push_str("LSLib warmup log\n");
        buffer.push_str(r#"{"success":true,"data":{"value":42},"error":null}"#);
        buffer.push('\n');

        let parsed = drain_sidecar_response::<serde_json::Value>(&mut buffer)
            .unwrap()
            .and_then(|response| response.data);

        assert_eq!(parsed.unwrap()["value"], 42);
    }

    #[test]
    fn buffers_sidecar_response_split_across_multibyte_utf8_chunks() {
        let full = "{\"success\":true,\"data\":{\"name\":\"博德之门模组\"},\"error\":null}\n";
        let bytes = full.as_bytes();
        let split_at = full.find("博").unwrap() + 1; // split right inside 3-byte UTF-8 char!
        let mut buffer = Vec::new();
        buffer.extend_from_slice(&bytes[..split_at]);
        assert!(drain_sidecar_response_bytes::<serde_json::Value>(&mut buffer)
            .unwrap()
            .is_none());
        buffer.extend_from_slice(&bytes[split_at..]);
        let parsed = drain_sidecar_response_bytes::<serde_json::Value>(&mut buffer)
            .unwrap()
            .and_then(|r| r.data)
            .unwrap();
        assert_eq!(parsed["name"], "博德之门模组");
    }

    #[tokio::test]
    async fn reuses_single_persistent_session_and_serializes_requests() {
        let manager = Arc::new(SidecarManager::new());
        let (session, handle) = fake_session();
        let spawner = Arc::new(FakeSpawner::new(vec![session]));

        let manager_first = manager.clone();
        let spawner_first = spawner.clone();
        let first = tokio::spawn(async move {
            manager_first
                .call_with_spawn::<Value, _>("first", serde_json::json!({ "index": 1 }), || {
                    spawner_first.spawn_box()
                })
                .await
        });

        wait_for_write_count(&handle, 1).await;

        let manager_second = manager.clone();
        let spawner_second = spawner.clone();
        let second = tokio::spawn(async move {
            manager_second
                .call_with_spawn::<Value, _>("second", serde_json::json!({ "index": 2 }), || {
                    spawner_second.spawn_box()
                })
                .await
        });

        tokio::time::sleep(Duration::from_millis(20)).await;
        assert_eq!(handle.writes().len(), 1);

        handle.send_stdout_line(&success_line(serde_json::json!({ "value": 1 })));
        let first_result = first.await.unwrap().unwrap();
        assert_eq!(first_result["value"], 1);

        wait_for_write_count(&handle, 2).await;
        handle.send_stdout_line(&success_line(serde_json::json!({ "value": 2 })));
        let second_result = second.await.unwrap().unwrap();
        assert_eq!(second_result["value"], 2);

        let writes = handle.writes();
        assert_eq!(writes.len(), 2);
        assert_eq!(spawner.spawn_count(), 1);
    }

    #[tokio::test]
    async fn restarts_session_and_retries_after_transport_failure() {
        let manager = SidecarManager::new();
        let (first_session, first_handle) = fake_session();
        let (second_session, second_handle) = fake_session();
        let spawner = Arc::new(FakeSpawner::new(vec![first_session, second_session]));

        let manager_task = tokio::spawn({
            let spawner = spawner.clone();
            async move {
                manager
                    .call_with_spawn::<Value, _>("reload", serde_json::json!({ "id": 7 }), || {
                        spawner.spawn_box()
                    })
                    .await
            }
        });

        wait_for_write_count(&first_handle, 1).await;
        first_handle.send_stderr_line("fatal one");
        first_handle.send_terminated(Some(101));

        wait_for_write_count(&second_handle, 1).await;
        second_handle.send_stdout_line(&success_line(serde_json::json!({ "ok": true })));

        let result = manager_task.await.unwrap().unwrap();
        assert_eq!(result["ok"], true);
        assert_eq!(spawner.spawn_count(), 2);
        assert_eq!(first_handle.kill_calls(), 1);
    }

    #[tokio::test]
    async fn preserves_recent_stderr_tail_in_transport_errors() {
        let (session, handle) = fake_session();
        let request = serialize_sidecar_request("tail", serde_json::json!({})).unwrap();

        let task = tokio::spawn(async move {
            let mut session = session;
            run_sidecar_request::<Value>(&mut session, &request, "tail").await
        });

        handle.send_stderr_line("line-1");
        handle.send_stderr_line("line-2");
        handle.send_stderr_line("line-3");
        handle.send_stderr_line("line-4");
        handle.send_stderr_line("line-5");
        handle.send_stderr_line("line-6");
        handle.send_error("boom");

        let error = task.await.unwrap().unwrap_err().to_string();
        assert!(error.contains("Sidecar 进程错误: boom"));
        assert!(!error.contains("line-1"));
        assert!(error.contains("line-2 | line-3 | line-4 | line-5 | line-6"));
    }
}
