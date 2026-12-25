use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};

#[derive(Default)]
pub struct ModWatcherState {
    inner: Mutex<Option<ActiveModWatcher>>,
}

struct ActiveModWatcher {
    watched_dir: PathBuf,
    _watcher: RecommendedWatcher,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModsFsChangedPayload {
    pub mods_path: String,
    pub changed_files: Vec<String>,
}

pub fn start_watching_mods_dir(
    state: &ModWatcherState,
    app: AppHandle,
    mods_path: &str,
) -> Result<bool, String> {
    let trimmed = mods_path.trim();
    if trimmed.is_empty() {
        stop_watching_mods_dir(state);
        return Ok(false);
    }

    let dir = Path::new(trimmed);
    if !dir.exists() || !dir.is_dir() {
        stop_watching_mods_dir(state);
        return Ok(false);
    }

    let canonical = std::fs::canonicalize(dir).unwrap_or_else(|_| dir.to_path_buf());
    {
        let guard = state
            .inner
            .lock()
            .map_err(|_| "模组目录监控状态锁异常".to_string())?;
        if let Some(existing) = guard.as_ref()
            && existing.watched_dir == canonical
        {
            return Ok(true);
        }
    }

    let last_emit = Arc::new(Mutex::new(Instant::now() - Duration::from_secs(5)));
    let watched_label = trimmed.to_string();
    let app_handle = app.clone();

    let mut watcher = notify::recommended_watcher(move |res: notify::Result<Event>| {
        let Ok(event) = res else {
            return;
        };
        if !matches!(
            event.kind,
            EventKind::Create(_) | EventKind::Remove(_) | EventKind::Modify(_)
        ) {
            return;
        }

        let pak_names = event
            .paths
            .iter()
            .filter(|p| {
                p.extension()
                    .and_then(|e| e.to_str())
                    .is_some_and(|e| e.eq_ignore_ascii_case("pak"))
            })
            .filter_map(|p| p.file_name().and_then(|n| n.to_str()).map(str::to_string))
            .collect::<Vec<_>>();

        if pak_names.is_empty() {
            return;
        }

        if let Ok(mut ts) = last_emit.lock() {
            if ts.elapsed() < Duration::from_millis(450) {
                return;
            }
            *ts = Instant::now();
        }

        let _ = app_handle.emit(
            "mods:fs-changed",
            ModsFsChangedPayload {
                mods_path: watched_label.clone(),
                changed_files: pak_names,
            },
        );
    })
    .map_err(|e| format!("初始化 Mods 目录监听器失败: {e}"))?;

    watcher
        .watch(&canonical, RecursiveMode::NonRecursive)
        .map_err(|e| format!("监听 Mods 目录失败: {e}"))?;

    let mut guard = state
        .inner
        .lock()
        .map_err(|_| "模组目录监控状态锁异常".to_string())?;
    *guard = Some(ActiveModWatcher {
        watched_dir: canonical,
        _watcher: watcher,
    });
    Ok(true)
}

pub fn stop_watching_mods_dir(state: &ModWatcherState) {
    if let Ok(mut guard) = state.inner.lock() {
        *guard = None;
    }
}
