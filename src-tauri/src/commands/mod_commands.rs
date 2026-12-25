use crate::models::load_order::LoadOrder;
use crate::models::mod_data::ModData;
use crate::commands::profile_commands::validate_load_order_file_path_in_dir;
use crate::services::http_client::shared_http_client;
use crate::services::sidecar::call_sidecar;
use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::Semaphore;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use std::ffi::OsStr;
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System};
use tauri::{AppHandle, Emitter, Manager};

#[tauri::command]
pub async fn load_mods(
    app: AppHandle,
    mods_path: String,
    game_data_path: String,
) -> Result<LoadModsResult, String> {
    call_sidecar(
        &app,
        "load_mods",
        json!({
            "mods_path": mods_path,
            "game_data_path": game_data_path
        }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SkippedModInfo {
    pub file_name: String,
    pub reason: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadModsResult {
    pub mods: Vec<ModData>,
    pub skipped: Vec<SkippedModInfo>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PakFileConflictEntry {
    pub virtual_path: String,
    pub pak_file_names: Vec<String>,
    pub winner_pak_file_name: String,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanPakConflictsResult {
    pub scanned_pak_count: usize,
    pub conflict_file_count: usize,
    pub conflicts: Vec<PakFileConflictEntry>,
}

#[tauri::command]
pub async fn scan_pak_conflicts(
    app: AppHandle,
    mods_path: String,
    active_pak_files: Option<Vec<String>>,
) -> Result<ScanPakConflictsResult, String> {
    call_sidecar(
        &app,
        "scan_pak_conflicts",
        json!({
            "mods_path": mods_path,
            "active_pak_files": active_pak_files.unwrap_or_default()
        }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn check_bg3_running() -> Result<bool, String> {
    tokio::task::spawn_blocking(|| {
        let refreshes = RefreshKind::nothing().with_processes(ProcessRefreshKind::nothing());
        let mut sys = System::new_with_specifics(refreshes)
            .map_err(|e| format!("初始化系统进程探针失败: {e}"))?;
        sys.refresh_processes(ProcessesToUpdate::All, true);

        let running = ["bg3.exe", "bg3_dx11.exe", "bg3", "bg3_dx11"]
            .iter()
            .any(|name| sys.processes_by_exact_name(OsStr::new(name)).next().is_some());
        Ok(running)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn open_mod_folder(mods_path: String) -> Result<(), String> {
    let path = validate_existing_directory(&mods_path, "模组目录")?;
    std::process::Command::new("explorer")
        .arg(path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn open_game_folder(game_exe_path: String) -> Result<(), String> {
    let exe_path = validate_bg3_executable_path(&game_exe_path)?;
    let folder = exe_path
        .parent()
        .map(|p| p.to_string_lossy().to_string())
        .ok_or_else(|| "游戏可执行文件缺少父目录".to_string())?;
    std::process::Command::new("explorer")
        .arg(&folder)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn open_logs_folder(logs_path: String) -> Result<(), String> {
    let path = ensure_existing_directory(&logs_path, "日志目录")?;
    std::process::Command::new("explorer")
        .arg(path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub async fn launch_game(exe_path: String) -> Result<(), String> {
    let exe_path = validate_bg3_executable_path(&exe_path)?;
    spawn_command(exe_path.to_string_lossy().as_ref(), "")?;
    Ok(())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LaunchGameOptions {
    pub launch_type: String,
    pub game_executable_path: String,
    pub launch_dx11: bool,
    pub custom_launch_action: String,
    pub custom_launch_args: String,
    pub game_launch_params: String,
    pub game_story_log_enabled: bool,
    pub action_on_game_launch: String,
}

#[tauri::command]
pub async fn launch_game_with_options(
    app: AppHandle,
    options: LaunchGameOptions,
) -> Result<(), String> {
    let launch_type = options.launch_type.as_str();
    match launch_type {
        "Steam" => {
            let launch_args =
                build_game_launch_args(&options.game_launch_params, options.game_story_log_enabled);
            tauri_plugin_opener::open_url(build_steam_launch_url(&launch_args), None::<&str>).map_err(|e| e.to_string())?;
        }
        "Custom" => {
            if options.custom_launch_action.trim().is_empty() {
                return Err("未配置自定义启动命令".to_string());
            }
            let extra = build_game_launch_args(&options.game_launch_params, options.game_story_log_enabled);
            let combined_args = match (options.custom_launch_args.trim(), extra.trim()) {
                ("", e) => e.to_string(),
                (c, "") => c.to_string(),
                (c, e) => format!("{c} {e}"),
            };
            spawn_command(&options.custom_launch_action, &combined_args)?;
        }
        _ => {
            let exe_path = resolve_game_exe(&options.game_executable_path, options.launch_dx11);
            let exe_path = validate_bg3_executable_path(&exe_path)?;
            ensure_steam_appid_file(&exe_path)?;
            let launch_args =
                build_game_launch_args(&options.game_launch_params, options.game_story_log_enabled);
            spawn_command(exe_path.to_string_lossy().as_ref(), &launch_args)?;
        }
    }
    apply_launch_window_action(&app, &options.action_on_game_launch)?;
    Ok(())
}

fn ensure_steam_appid_file(exe_path: &Path) -> Result<(), String> {
    let Some(bin_folder) = exe_path.parent() else {
        return Ok(());
    };
    let steam_api_dll = bin_folder.join("steam_api64.dll");
    let steam_appid_path = bin_folder.join("steam_appid.txt");
    if steam_api_dll.exists() && !steam_appid_path.exists() {
        std::fs::write(&steam_appid_path, "1086940")
            .map_err(|e| format!("创建 {} 失败: {e}", steam_appid_path.display()))?;
    }
    Ok(())
}

fn apply_launch_window_action(app: &AppHandle, action: &str) -> Result<(), String> {
    let Some(window) = app.get_webview_window("main") else {
        return Ok(());
    };

    match action {
        "Minimize" => window.minimize().map_err(|e| e.to_string())?,
        "Close" => window.close().map_err(|e| e.to_string())?,
        _ => {}
    }

    Ok(())
}

fn resolve_game_exe(game_executable_path: &str, launch_dx11: bool) -> String {
    if !launch_dx11 {
        return game_executable_path.to_string();
    }
    let path = Path::new(game_executable_path);
    if let Some(parent) = path.parent() {
        let candidate = parent.join("bg3_dx11.exe");
        if candidate.exists() {
            return candidate.to_string_lossy().to_string();
        }
    }
    game_executable_path.to_string()
}

fn validate_bg3_executable_path(exe_path: &str) -> Result<PathBuf, String> {
    let trimmed = exe_path.trim();
    if trimmed.is_empty() {
        return Err("未配置游戏可执行文件路径".to_string());
    }

    let path = Path::new(trimmed);
    if !path.exists() {
        return Err(format!("游戏可执行文件不存在：{}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("游戏可执行路径不是文件：{}", path.display()));
    }

    let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
        return Err("游戏可执行文件路径无效".to_string());
    };
    if !file_name.eq_ignore_ascii_case("bg3.exe") && !file_name.eq_ignore_ascii_case("bg3_dx11.exe")
    {
        return Err("默认启动只允许 bg3.exe 或 bg3_dx11.exe；其他启动器请使用自定义启动方式".to_string());
    }

    Ok(path.to_path_buf())
}

fn validate_existing_directory(path: &str, label: &str) -> Result<PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(format!("未配置{label}"));
    }

    let path = Path::new(trimmed);
    if !path.exists() {
        return Err(format!("{label}不存在：{}", path.display()));
    }
    if !path.is_dir() {
        return Err(format!("{label}不是文件夹：{}", path.display()));
    }

    Ok(path.to_path_buf())
}

fn ensure_existing_directory(path: &str, label: &str) -> Result<PathBuf, String> {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return Err(format!("未配置{label}"));
    }

    let path = Path::new(trimmed);
    if !path.exists() {
        std::fs::create_dir_all(path).map_err(|e| format!("创建{label}失败：{e}"))?;
    }
    if !path.is_dir() {
        return Err(format!("{label}不是文件夹：{}", path.display()));
    }

    Ok(path.to_path_buf())
}

fn spawn_command(program: &str, args: &str) -> Result<(), String> {
    let mut command = std::process::Command::new(program);
    if let Some(parent_dir) = Path::new(program).parent().filter(|p| !p.as_os_str().is_empty() && p.is_dir()) {
        command.current_dir(parent_dir);
    }
    for arg in split_command_args(args) {
        command.arg(arg);
    }
    command.spawn().map_err(|e| e.to_string())?;
    Ok(())
}

fn build_game_launch_args(base_args: &str, story_log_enabled: bool) -> String {
    let mut args = base_args.trim().to_string();
    if story_log_enabled && !args.to_ascii_lowercase().contains("storylog")
    {
        if !args.is_empty() {
            args.push(' ');
        }
        args.push_str("-storylog 1");
    }
    args
}

fn build_steam_launch_url(launch_args: &str) -> String {
    let args = launch_args.trim();
    if args.is_empty() {
        return "steam://rungameid/1086940".to_string();
    }
    format!("steam://run/1086940//{}", percent_encode_steam_arg_tail(args))
}

fn percent_encode_steam_arg_tail(value: &str) -> String {
    value
        .bytes()
        .map(|byte| match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (byte as char).to_string()
            }
            b' ' => "%20".to_string(),
            other => format!("%{other:02X}"),
        })
        .collect::<String>()
}

fn split_command_args(args: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut current = String::new();
    let mut in_quotes = false;
    let mut chars = args.chars().peekable();
    while let Some(ch) = chars.next() {
        match ch {
            '"' => in_quotes = !in_quotes,
            '\\' if in_quotes && matches!(chars.peek(), Some('"')) => {
                current.push('"');
                chars.next();
            }
            c if c.is_whitespace() && !in_quotes => {
                if !current.is_empty() {
                    out.push(std::mem::take(&mut current));
                }
            }
            c => current.push(c),
        }
    }
    if !current.is_empty() {
        out.push(current);
    }
    out
}

#[tauri::command]
pub async fn delete_mod_file(file_path: String, mods_path: Option<String>) -> Result<(), String> {
    let path = Path::new(&file_path);
    if path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| !e.eq_ignore_ascii_case("pak"))
        .unwrap_or(true)
    {
        return Err("只能删除 .pak 模组文件".to_string());
    }

    if let Some(mods_path) = mods_path.as_deref().filter(|p| !p.trim().is_empty()) {
        let file_abs = std::fs::canonicalize(path).map_err(|e| e.to_string())?;
        let mods_abs = std::fs::canonicalize(mods_path).map_err(|e| e.to_string())?;
        if !file_abs.starts_with(&mods_abs) {
            return Err("只能删除模组目录内的文件".to_string());
        }
    }

    std::fs::remove_file(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn extract_mod(
    app: AppHandle,
    pak_path: String,
    output_dir: String,
    overwrite: Option<bool>,
) -> Result<(), String> {
    let overwrite = overwrite.unwrap_or(false);
    prepare_extract_output_dir(Path::new(&output_dir), overwrite)?;
    let ok: bool = call_sidecar(
        &app,
        "extract_pak",
        json!({
            "pak_path": pak_path,
            "output_dir": output_dir,
            "overwrite": overwrite
        }),
    )
    .await
    .map_err(|e| e.to_string())?;
    if ok {
        Ok(())
    } else {
        Err("Sidecar 解包失败".to_string())
    }
}

fn prepare_extract_output_dir(output_dir: &Path, overwrite: bool) -> Result<(), String> {
    if output_dir.exists() {
        if !output_dir.is_dir() {
            return Err("解包输出路径必须是目录".to_string());
        }

        let mut entries = std::fs::read_dir(output_dir).map_err(|e| e.to_string())?;
        let has_entries = entries.next().transpose().map_err(|e| e.to_string())?.is_some();
        if has_entries && !overwrite {
            return Err("解包输出目录不为空；请选择空目录或启用覆盖".to_string());
        }
        return Ok(());
    }

    std::fs::create_dir_all(output_dir).map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Copy, Deserialize)]
pub enum ImportConflictPolicy {
    Fail,
    Overwrite,
    Rename,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bg3InfoModMetadata {
    pub uuid: String,
    pub name: String,
    pub folder: String,
    pub author: String,
    pub description: String,
    pub version: String,
    pub created: Option<String>,
    pub group: Option<String>,
    pub md5: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawBg3InfoJson {
    #[serde(rename = "Mods", alias = "mods", default)]
    mods: Vec<RawBg3InfoModEntry>,
    #[serde(rename = "MD5", alias = "md5")]
    md5: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RawBg3InfoModEntry {
    #[serde(rename = "Author", alias = "author")]
    author: Option<String>,
    #[serde(rename = "Name", alias = "name")]
    name: Option<String>,
    #[serde(rename = "Folder", alias = "folder")]
    folder: Option<String>,
    #[serde(rename = "Version", alias = "version")]
    version: Option<Value>,
    #[serde(rename = "Description", alias = "description")]
    description: Option<String>,
    #[serde(rename = "UUID", alias = "uuid")]
    uuid: Option<String>,
    #[serde(rename = "Created", alias = "created")]
    created: Option<String>,
    #[serde(rename = "Group", alias = "group")]
    group: Option<String>,
}

fn parse_bg3_info_json(contents: &str) -> Option<Vec<Bg3InfoModMetadata>> {
    let clean = contents.trim_start_matches('\u{feff}');
    let parsed: RawBg3InfoJson = serde_json::from_str(clean).ok()?;
    if parsed.mods.is_empty() {
        return None;
    }
    let root_md5 = parsed.md5;
    let items = parsed
        .mods
        .into_iter()
        .map(|entry| {
            let version = match entry.version {
                Some(Value::String(s)) => s,
                Some(Value::Number(n)) => n.to_string(),
                _ => String::new(),
            };
            Bg3InfoModMetadata {
                uuid: entry.uuid.unwrap_or_default().trim().to_string(),
                name: entry.name.unwrap_or_default().trim().to_string(),
                folder: entry.folder.unwrap_or_default().trim().to_string(),
                author: entry.author.unwrap_or_default().trim().to_string(),
                description: entry.description.unwrap_or_default().trim().to_string(),
                version,
                created: entry.created,
                group: entry.group,
                md5: root_md5.clone(),
            }
        })
        .collect::<Vec<_>>();
    Some(items)
}

pub fn infer_nexus_mod_id_from_archive_name(path_or_name: &str) -> Option<u64> {
    let stem = Path::new(path_or_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(path_or_name);
    // Nexus standard filename pattern: ModName-<modId>-<ver>-<timestamp>
    let parts: Vec<&str> = stem.split('-').collect();
    if parts.len() >= 3 {
        for candidate in &parts[1..] {
            if candidate.len() >= 2
                && candidate.len() <= 7
                && candidate.chars().all(|c| c.is_ascii_digit())
                && let Ok(id) = candidate.parse::<u64>()
                && id > 0
            {
                return Some(id);
            }
        }
    }
    None
}

fn is_zip_archive_path(path: &str) -> bool {
    Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("zip"))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SidecarArchiveJsonPayload {
    entry_name: String,
    content: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SidecarArchiveInspectResult {
    entries: Vec<String>,
    json_files: Vec<SidecarArchiveJsonPayload>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SidecarExtractedPakFile {
    #[allow(dead_code)]
    entry_name: String,
    file_name: String,
    extracted_path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SidecarArchiveExtractResult {
    extracted_paks: Vec<SidecarExtractedPakFile>,
    json_files: Vec<SidecarArchiveJsonPayload>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportPreflightResult {
    pub archive_entries: Vec<String>,
    pub pak_file_names: Vec<String>,
    pub conflicting_pak_file_names: Vec<String>,
    pub duplicate_pak_file_names: Vec<String>,
    pub load_order_file_names: Vec<String>,
    pub preferred_load_order_file_name: Option<String>,
    pub invalid_entries: Vec<String>,
    pub info_metadata: Vec<Bg3InfoModMetadata>,
    pub inferred_nexus_mod_id: Option<u64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PakImportPreflightResult {
    pub file_name: String,
    pub conflict_exists: bool,
}

#[tauri::command]
pub async fn inspect_import_archive(
    app: AppHandle,
    zip_path: String,
    mods_path: String,
) -> Result<ImportPreflightResult, String> {
    if is_zip_archive_path(&zip_path) {
        return tokio::task::spawn_blocking(move || {
            inspect_import_archive_contents(&zip_path, &mods_path)
        })
        .await
        .map_err(|e| e.to_string())?;
    }

    let sidecar_res: SidecarArchiveInspectResult = call_sidecar(
        &app,
        "inspect_archive",
        json!({ "archive_path": zip_path }),
    )
    .await
    .map_err(|e| format!("解析压缩包失败：{e}"))?;

    let json_pairs = sidecar_res
        .json_files
        .into_iter()
        .map(|j| (j.entry_name, j.content))
        .collect::<Vec<_>>();

    summarize_archive_preflight(&zip_path, &mods_path, sidecar_res.entries, &json_pairs)
}

#[tauri::command]
pub async fn inspect_import_pak(file_path: String, mods_path: String) -> Result<PakImportPreflightResult, String> {
    inspect_import_pak_file(&file_path, &mods_path)
}

#[tauri::command]
pub async fn import_mod_from_file(
    app: AppHandle,
    file_path: String,
    mods_path: String,
    conflict_policy: Option<ImportConflictPolicy>,
) -> Result<String, String> {
    let pak_path = file_path.clone();
    validate_pak_with_sidecar(&app, &pak_path).await?;
    import_mod_from_file_with_policy(
        file_path,
        mods_path,
        conflict_policy.unwrap_or(ImportConflictPolicy::Fail),
    )
    .await
}

async fn import_mod_from_file_with_policy(
    file_path: String,
    mods_path: String,
    conflict_policy: ImportConflictPolicy,
) -> Result<String, String> {
    import_mod_from_file_with_policy_and_validator(file_path, mods_path, conflict_policy, |_| Ok(()))
        .await
}

async fn import_mod_from_file_with_policy_and_validator<F>(
    file_path: String,
    mods_path: String,
    conflict_policy: ImportConflictPolicy,
    validator: F,
) -> Result<String, String>
where
    F: FnOnce(&Path) -> Result<(), String>,
{
    let src = Path::new(&file_path);
    let file_name = src.file_name().ok_or("无效的文件路径")?.to_string_lossy();
    let file_name = validate_pak_basename(&file_name)?;
    validator(src)?;
    std::fs::create_dir_all(&mods_path).map_err(|e| e.to_string())?;
    let dest = resolve_import_destination(Path::new(&mods_path), &file_name, conflict_policy)?;
    std::fs::copy(src, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().to_string())
}

fn inspect_import_archive_contents(zip_path: &str, mods_path: &str) -> Result<ImportPreflightResult, String> {
    let file = std::fs::File::open(zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    let mut entries = Vec::with_capacity(archive.len());
    let mut json_pairs = Vec::new();

    for index in 0..archive.len() {
        let mut entry = archive.by_index(index).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().map_err(|e| e.to_string())?.into_owned();
        if name.to_ascii_lowercase().ends_with(".json") && entry.size() <= 2 * 1024 * 1024 {
            let mut text = String::new();
            if entry.read_to_string(&mut text).is_ok() {
                json_pairs.push((name.clone(), text));
            }
        }
        entries.push(name);
    }

    summarize_archive_preflight(zip_path, mods_path, entries, &json_pairs)
}

fn summarize_archive_preflight(
    archive_path: &str,
    mods_path: &str,
    archive_entries: Vec<String>,
    json_pairs: &[(String, String)],
) -> Result<ImportPreflightResult, String> {
    std::fs::create_dir_all(mods_path).map_err(|e| e.to_string())?;

    let mut pak_file_names = Vec::new();
    let mut conflicting_pak_file_names = Vec::new();
    let mut duplicate_pak_file_names = Vec::new();
    let mut seen_pak_names = std::collections::HashSet::new();
    let mut load_order_file_names = Vec::new();
    let mut preferred_load_order_file_name: Option<String> = None;
    let mut invalid_entries = Vec::new();
    let mut info_metadata = Vec::new();

    let json_map: std::collections::HashMap<&str, &str> = json_pairs
        .iter()
        .map(|(k, v)| (k.as_str(), v.as_str()))
        .collect();

    for name in &archive_entries {
        if name.to_lowercase().ends_with(".pak") {
            let file_name = Path::new(name)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| name.clone());
            match validate_pak_basename(&file_name) {
                Ok(valid_name) => {
                    if !seen_pak_names.insert(valid_name.to_ascii_lowercase()) {
                        duplicate_pak_file_names.push(valid_name.clone());
                    }
                    if Path::new(mods_path).join(&valid_name).exists() {
                        conflicting_pak_file_names.push(valid_name.clone());
                    }
                    pak_file_names.push(valid_name);
                }
                Err(_) => invalid_entries.push(name.clone()),
            }
            continue;
        }

        if name.to_lowercase().ends_with(".json") {
            let file_name = Path::new(name)
                .file_name()
                .and_then(|value| value.to_str())
                .map(str::to_string)
                .unwrap_or_else(|| name.clone());
            if file_name.eq_ignore_ascii_case("info.json") {
                if let Some(raw) = json_map.get(name.as_str())
                    && let Some(mut parsed) = parse_bg3_info_json(raw)
                {
                    info_metadata.append(&mut parsed);
                }
                continue;
            }
            if preferred_load_order_file_name.is_none() || file_name.eq_ignore_ascii_case("load-order.json") {
                preferred_load_order_file_name = Some(file_name.clone());
            }
            load_order_file_names.push(file_name);
        }
    }

    Ok(ImportPreflightResult {
        archive_entries,
        pak_file_names,
        conflicting_pak_file_names,
        duplicate_pak_file_names,
        load_order_file_names,
        preferred_load_order_file_name,
        invalid_entries,
        info_metadata,
        inferred_nexus_mod_id: infer_nexus_mod_id_from_archive_name(archive_path),
    })
}

fn inspect_import_pak_file(file_path: &str, mods_path: &str) -> Result<PakImportPreflightResult, String> {
    let src = Path::new(file_path);
    let file_name = src.file_name().ok_or("无效的文件路径")?.to_string_lossy();
    let file_name = validate_pak_basename(&file_name)?;
    std::fs::create_dir_all(mods_path).map_err(|e| e.to_string())?;
    let conflict_exists = Path::new(mods_path).join(&file_name).exists();

    Ok(PakImportPreflightResult {
        file_name,
        conflict_exists,
    })
}

async fn validate_pak_with_sidecar(app: &AppHandle, pak_path: &str) -> Result<(), String> {
    let ok: bool = call_sidecar(
        app,
        "validate_pak",
        json!({
            "pak_path": pak_path,
        }),
    )
    .await
    .map_err(|e| e.to_string())?;
    if ok {
        Ok(())
    } else {
        Err("不是有效的 BG3 pak".to_string())
    }
}

fn resolve_import_destination(
    mods_path: &Path,
    file_name: &str,
    conflict_policy: ImportConflictPolicy,
) -> Result<std::path::PathBuf, String> {
    let dest = mods_path.join(file_name);
    if !dest.exists() {
        return Ok(dest);
    }

    match conflict_policy {
        ImportConflictPolicy::Fail => Err(format!("目标模组文件已存在：{}", dest.display())),
        ImportConflictPolicy::Overwrite => Ok(dest),
        ImportConflictPolicy::Rename => next_available_pak_name(mods_path, file_name),
    }
}

fn next_available_pak_name(mods_path: &Path, file_name: &str) -> Result<std::path::PathBuf, String> {
    let stem = Path::new(file_name)
        .file_stem()
        .and_then(|value| value.to_str())
        .ok_or_else(|| format!("无效的 .pak 文件名：{file_name}"))?;
    for index in 1..1000 {
        let candidate = mods_path.join(format!("{stem} ({index}).pak"));
        if !candidate.exists() {
            return Ok(candidate);
        }
    }
    Err(format!("无法为 {file_name} 生成可用的重命名文件名"))
}

#[tauri::command]
pub async fn export_order_to_zip(
    output_path: String,
    pak_file_names: Vec<String>,
    mods_path: String,
    load_order: Option<LoadOrder>,
) -> Result<usize, String> {
    tokio::task::spawn_blocking(move || {
        let pak_files = resolve_export_pak_files(&mods_path, &pak_file_names)?;
        let file = std::fs::File::create(&output_path).map_err(|e| e.to_string())?;
        let mut zip = zip::ZipWriter::new(file);
        let options = zip::write::SimpleFileOptions::default()
            .compression_method(zip::CompressionMethod::Deflated);

        let mut count = 0usize;
        for (pak_name, pak_path) in &pak_files {
            let mut f = std::fs::File::open(pak_path).map_err(|e| e.to_string())?;
            zip.start_file(pak_name, options)
                .map_err(|e| e.to_string())?;
            // 64KB 流式拷贝，杜绝 GB 级 .pak 一次性读入内存导致 OOM
            std::io::copy(&mut f, &mut zip).map_err(|e| e.to_string())?;
            count += 1;
        }
        if let Some(load_order) = load_order {
            let order_file_name = load_order_archive_file_name(&load_order.name);
            let manifest = serde_json::to_vec_pretty(&load_order).map_err(|e| e.to_string())?;
            zip.start_file(order_file_name, options)
                .map_err(|e| e.to_string())?;
            zip.write_all(&manifest).map_err(|e| e.to_string())?;
        }
        zip.finish().map_err(|e| e.to_string())?;
        Ok(count)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn build_editor_project_pak(
    app: AppHandle,
    game_data_path: String,
    mod_folder: String,
    output_path: String,
) -> Result<String, String> {
    call_sidecar(
        &app,
        "build_project_pak",
        json!({
            "game_data_path": game_data_path,
            "mod_folder": mod_folder,
            "output_path": output_path
        }),
    )
    .await
    .map_err(|e| e.to_string())
}

fn resolve_export_pak_files(
    mods_path: &str,
    pak_file_names: &[String],
) -> Result<Vec<(String, PathBuf)>, String> {
    let mods_path = Path::new(mods_path);
    if !mods_path.exists() {
        return Err(format!("模组目录不存在：{}", mods_path.display()));
    }
    if !mods_path.is_dir() {
        return Err(format!("模组路径不是文件夹：{}", mods_path.display()));
    }

    let mut files = Vec::with_capacity(pak_file_names.len());
    let mut missing = Vec::new();
    for pak_name in pak_file_names {
        let pak_name = validate_pak_basename(pak_name)?;
        let pak_path = mods_path.join(&pak_name);
        if pak_path.is_file() {
            files.push((pak_name, pak_path));
        } else {
            missing.push(pak_name);
        }
    }

    if !missing.is_empty() {
        return Err(format!("以下模组文件不存在，已取消导出：{}", missing.join(", ")));
    }

    Ok(files)
}

fn load_order_archive_file_name(order_name: &str) -> String {
    let mut safe = order_name
        .chars()
        .map(|ch| match ch {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            ch if ch.is_control() => '_',
            ch => ch,
        })
        .collect::<String>()
        .trim()
        .trim_matches('.')
        .to_string();
    if safe.is_empty() {
        safe = "load-order".to_string();
    }
    if !safe.to_ascii_lowercase().ends_with(".json") {
        safe.push_str(".json");
    }
    safe
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportZipResult {
    pub imported_file_names: Vec<String>,
    pub import_operations: Vec<ImportOperationResult>,
    pub load_order: Option<LoadOrder>,
    pub load_orders: Vec<LoadOrder>,
    pub load_order_file_name: Option<String>,
    pub archive_json_count: usize,
    pub skipped_json_count: usize,
    pub info_metadata: Vec<Bg3InfoModMetadata>,
    pub inferred_nexus_mod_id: Option<u64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportOperationResult {
    pub source_file_name: String,
    pub final_file_name: String,
    pub operation: String,
}

#[tauri::command]
pub async fn import_order_from_zip(
    app: AppHandle,
    zip_path: String,
    mods_path: String,
    conflict_policy: Option<ImportConflictPolicy>,
) -> Result<ImportZipResult, String> {
    let policy = conflict_policy.unwrap_or(ImportConflictPolicy::Fail);
    if is_zip_archive_path(&zip_path) {
        return import_order_from_zip_with_policy_and_validator(
            zip_path,
            mods_path,
            policy,
            |path| {
                let handle = app.clone();
                let path = path.to_string_lossy().to_string();
                async move { validate_pak_with_sidecar(&handle, &path).await }
            },
        )
        .await;
    }

    import_non_zip_archive_with_sidecar(&app, &zip_path, &mods_path, policy).await
}

async fn import_non_zip_archive_with_sidecar(
    app: &AppHandle,
    archive_path: &str,
    mods_path: &str,
    conflict_policy: ImportConflictPolicy,
) -> Result<ImportZipResult, String> {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or_default();
    let staging_dir = std::env::temp_dir().join(format!("bg3mm-sc-extract-{stamp}"));
    std::fs::create_dir_all(&staging_dir).map_err(|e| e.to_string())?;

    let extract_res: Result<SidecarArchiveExtractResult, String> = call_sidecar(
        app,
        "extract_archive",
        json!({
            "archive_path": archive_path,
            "output_dir": staging_dir.to_string_lossy().to_string(),
        }),
    )
    .await
    .map_err(|e| format!("Sidecar 解压压缩包失败：{e}"));

    let extracted_data = match extract_res {
        Ok(data) => data,
        Err(err) => {
            let _ = std::fs::remove_dir_all(&staging_dir);
            return Err(err);
        }
    };

    let mut pending = Vec::with_capacity(extracted_data.extracted_paks.len());
    for item in extracted_data.extracted_paks {
        let valid_name = match validate_pak_basename(&item.file_name) {
            Ok(n) => n,
            Err(e) => {
                let _ = std::fs::remove_dir_all(&staging_dir);
                return Err(e);
            }
        };
        pending.push(PendingPakImport {
            file_name: valid_name,
            temp_path: Some(PathBuf::from(item.extracted_path)),
        });
    }

    let json_pairs = extracted_data
        .json_files
        .into_iter()
        .map(|j| (j.entry_name, j.content))
        .collect::<Vec<_>>();

    let finalize = finalize_extracted_archive_import(
        archive_path,
        mods_path,
        conflict_policy,
        pending,
        &json_pairs,
        |path| {
            let handle = app.clone();
            let p = path.to_string_lossy().to_string();
            async move { validate_pak_with_sidecar(&handle, &p).await }
        },
    )
    .await;

    let _ = std::fs::remove_dir_all(&staging_dir);
    finalize
}

async fn import_order_from_zip_with_policy_and_validator<F, Fut>(
    zip_path: String,
    mods_path: String,
    conflict_policy: ImportConflictPolicy,
    validator: F,
) -> Result<ImportZipResult, String>
where
    F: Fn(PathBuf) -> Fut,
    Fut: std::future::Future<Output = Result<(), String>>,
{
    import_order_from_zip_with_policy_validator_and_temp_dir(
        zip_path,
        mods_path,
        conflict_policy,
        validator,
        std::env::temp_dir(),
    )
    .await
}

async fn import_order_from_zip_with_policy_validator_and_temp_dir<F, Fut>(
    zip_path: String,
    mods_path: String,
    conflict_policy: ImportConflictPolicy,
    validator: F,
    temp_dir: PathBuf,
) -> Result<ImportZipResult, String>
where
    F: Fn(PathBuf) -> Fut,
    Fut: std::future::Future<Output = Result<(), String>>,
{
    let file = std::fs::File::open(&zip_path).map_err(|e| e.to_string())?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&mods_path).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(&temp_dir).map_err(|e| e.to_string())?;

    let mut pending = Vec::new();
    let mut json_pairs: Vec<(String, String)> = Vec::new();
    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| e.to_string())?;
        if entry.is_dir() {
            continue;
        }
        let name = entry.name().map_err(|e| e.to_string())?.into_owned();
        if name.to_lowercase().ends_with(".pak") {
            let file_name = Path::new(&name)
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or(name.clone());
            let file_name = validate_pak_basename(&file_name)?;
            let temp_path = temp_pak_path_in(&temp_dir, &file_name);
            {
                let mut out = std::fs::File::create(&temp_path).map_err(|e| e.to_string())?;
                std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
            }
            pending.push(PendingPakImport {
                file_name,
                temp_path: Some(temp_path),
            });
        } else if name.to_lowercase().ends_with(".json") {
            let mut contents = String::new();
            entry.read_to_string(&mut contents).map_err(|e| e.to_string())?;
            json_pairs.push((name, contents));
        }
    }

    drop(archive);

    finalize_extracted_archive_import(
        &zip_path,
        &mods_path,
        conflict_policy,
        pending,
        &json_pairs,
        validator,
    )
    .await
}

async fn finalize_extracted_archive_import<F, Fut>(
    archive_path: &str,
    mods_path: &str,
    conflict_policy: ImportConflictPolicy,
    mut pending: Vec<PendingPakImport>,
    json_pairs: &[(String, String)],
    validator: F,
) -> Result<ImportZipResult, String>
where
    F: Fn(PathBuf) -> Fut,
    Fut: std::future::Future<Output = Result<(), String>>,
{
    std::fs::create_dir_all(mods_path).map_err(|e| e.to_string())?;

    let mut archive_load_orders: Vec<ArchiveLoadOrder> = Vec::new();
    let mut preferred_load_order_index: Option<usize> = None;
    let mut archive_json_count = 0usize;
    let mut skipped_json_count = 0usize;
    let mut info_metadata: Vec<Bg3InfoModMetadata> = Vec::new();

    for (name, contents) in json_pairs {
        let base_name = Path::new(name)
            .file_name()
            .and_then(|v| v.to_str())
            .unwrap_or(name.as_str());
        if base_name.eq_ignore_ascii_case("info.json") {
            if let Some(mut parsed) = parse_bg3_info_json(contents) {
                info_metadata.append(&mut parsed);
                continue;
            }
        }

        archive_json_count += 1;
        let clean = contents.trim_start_matches('\u{feff}');
        let Ok(mut order) = serde_json::from_str::<LoadOrder>(clean) else {
            skipped_json_count += 1;
            continue;
        };
        let file_stem = Path::new(name)
            .file_stem()
            .and_then(|value| value.to_str())
            .map(str::to_string);
        if let Some(stem) = file_stem.as_deref() {
            order.name = stem.to_string();
        }
        order.file_path = None;
        order.is_mod_settings = false;
        let file_name = base_name.to_string();
        archive_load_orders.push(ArchiveLoadOrder { file_name: file_name.clone(), order });
        let current_index = archive_load_orders.len() - 1;
        if preferred_load_order_index.is_none() || file_name.eq_ignore_ascii_case("load-order.json") {
            preferred_load_order_index = Some(current_index);
        }
    }

    if pending.is_empty() && archive_load_orders.is_empty() {
        cleanup_pending_temp_files(&pending);
        return Err("压缩包中没有可导入的 .pak 文件或 .json 加载顺序".to_string());
    }

    for index in 0..pending.len() {
        let temp_path = pending[index]
            .temp_path
            .as_ref()
            .ok_or_else(|| "临时文件状态无效".to_string())?
            .clone();
        if let Err(message) = validator(temp_path).await {
            cleanup_pending_temp_files(&pending);
            return Err(format!("{}：{}", pending[index].file_name, message));
        }
    }

    let mut extracted = Vec::new();
    let mut import_operations = Vec::new();
    for index in 0..pending.len() {
        let temp_path = pending[index]
            .temp_path
            .as_ref()
            .ok_or_else(|| "临时文件状态无效".to_string())?
            .clone();
        let dest = match resolve_import_destination(Path::new(mods_path), &pending[index].file_name, conflict_policy) {
            Ok(d) => d,
            Err(err) => {
                cleanup_pending_temp_files(&pending);
                return Err(err);
            }
        };
        let operation = classify_import_operation(&pending[index].file_name, &dest, conflict_policy);
        if let Err(err) = std::fs::rename(&temp_path, &dest).or_else(|_| {
            std::fs::copy(&temp_path, &dest)?;
            std::fs::remove_file(&temp_path)
        }) {
            cleanup_pending_temp_files(&pending);
            return Err(err.to_string());
        }
        pending[index].temp_path = None;
        let imported_name = dest
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or(&pending[index].file_name)
            .to_string();
        extracted.push(imported_name.clone());
        import_operations.push(ImportOperationResult {
            source_file_name: pending[index].file_name.clone(),
            final_file_name: imported_name,
            operation,
        });
    }

    let load_orders = archive_load_orders
        .iter()
        .map(|entry| entry.order.clone())
        .collect::<Vec<_>>();
    let preferred = preferred_load_order_index.and_then(|index| archive_load_orders.get(index));

    Ok(ImportZipResult {
        imported_file_names: extracted,
        import_operations,
        load_order: preferred.map(|entry| entry.order.clone()),
        load_orders,
        load_order_file_name: preferred.map(|entry| entry.file_name.clone()),
        archive_json_count,
        skipped_json_count,
        info_metadata,
        inferred_nexus_mod_id: infer_nexus_mod_id_from_archive_name(archive_path),
    })
}

fn classify_import_operation(
    source_file_name: &str,
    destination: &Path,
    conflict_policy: ImportConflictPolicy,
) -> String {
    let final_file_name = destination
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or(source_file_name);

    match conflict_policy {
        ImportConflictPolicy::Overwrite if final_file_name.eq_ignore_ascii_case(source_file_name) => {
            "Overwritten".to_string()
        }
        ImportConflictPolicy::Rename if !final_file_name.eq_ignore_ascii_case(source_file_name) => {
            "Renamed".to_string()
        }
        _ => "Imported".to_string(),
    }
}

struct ArchiveLoadOrder {
    file_name: String,
    order: LoadOrder,
}

struct PendingPakImport {
    file_name: String,
    temp_path: Option<PathBuf>,
}

fn temp_pak_path_in(temp_dir: &Path, file_name: &str) -> PathBuf {
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or_default();
    temp_dir.join(format!("bg3mm-{stamp}-{file_name}"))
}

fn cleanup_pending_temp_files(items: &[PendingPakImport]) {
    for item in items {
        if let Some(temp_path) = &item.temp_path {
            let _ = std::fs::remove_file(temp_path);
        }
    }
}

fn validate_pak_basename(file_name: &str) -> Result<String, String> {
    let trimmed = file_name.trim();
    if trimmed.is_empty() {
        return Err("模组文件名为空".to_string());
    }
    if trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains("..") {
        return Err(format!("模组文件名必须是不含路径的 .pak 文件：{trimmed}"));
    }
    if trimmed.chars().any(|ch| matches!(ch, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*')) {
        return Err(format!("模组文件名包含非法字符：{trimmed}"));
    }
    let path = Path::new(trimmed);
    if path.file_name().and_then(|name| name.to_str()) != Some(trimmed) {
        return Err(format!("模组文件名必须是不含路径的 .pak 文件：{trimmed}"));
    }
    if path.extension().and_then(|ext| ext.to_str()).map(|ext| ext.eq_ignore_ascii_case("pak")) != Some(true) {
        return Err(format!("只支持 .pak 模组文件：{trimmed}"));
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
pub async fn export_order_to_text(order_text: String, file_path: String) -> Result<(), String> {
    let path = validate_text_export_file_path(&file_path)?;
    std::fs::write(&path, order_text).map_err(|e| e.to_string())
}

#[cfg(test)]
pub fn format_structured_order_export(mods: &[ModData], format: &str) -> String {
    if format.eq_ignore_ascii_case("tsv") {
        let mut output = String::from("Index\tName\tAuthor\tFileName\tTags\tDependencies\tURL\n");
        output.push_str(
            &mods
                .iter()
                .enumerate()
                .map(|(index, mod_data)| mod_to_tsv_line(index, mod_data))
                .collect::<Vec<_>>()
                .join("\n"),
        );
        output
    } else {
        mods.iter()
            .enumerate()
            .map(|(index, mod_data)| mod_to_text_line(index, mod_data))
            .collect::<Vec<_>>()
            .join("\n")
    }
}

#[cfg(test)]
fn mod_to_tsv_line(index: usize, mod_data: &ModData) -> String {
    format!(
        "{}\t{}\t{}\t{}\t{}\t{}\t{}",
        mod_export_index(index, mod_data),
        mod_data.name,
        mod_data.author,
        mod_data.file_name,
        mod_data.tags.join(", "),
        mod_data.dependencies.join(", "),
        mod_export_urls(mod_data).join(";")
    )
}

#[cfg(test)]
fn mod_to_text_line(index: usize, mod_data: &ModData) -> String {
    let urls = mod_export_urls(mod_data).join(";");
    if urls.is_empty() {
        format!(
            "{} {} ({})",
            mod_export_index(index, mod_data),
            mod_data.name,
            mod_data.file_name
        )
    } else {
        format!(
            "{} {} ({}) {}",
            mod_export_index(index, mod_data),
            mod_data.name,
            mod_data.file_name,
            urls
        )
    }
}

#[cfg(test)]
fn mod_export_index(index: usize, mod_data: &ModData) -> String {
    if mod_data.is_force_loaded {
        "Override".to_string()
    } else {
        (index + 1).to_string()
    }
}

#[cfg(test)]
fn mod_export_urls(mod_data: &ModData) -> Vec<String> {
    let mut urls = Vec::new();
    if let Some(workshop_id) = mod_data.workshop_id.as_deref().filter(|value| !value.is_empty()) {
        urls.push(format!(
            "https://steamcommunity.com/sharedfiles/filedetails/?id={workshop_id}"
        ));
    }
    if let Some(nexus_mod_id) = mod_data.nexus_mod_id {
        urls.push(format!(
            "https://www.nexusmods.com/baldursgate3/mods/{nexus_mod_id}"
        ));
    }
    urls
}

#[tauri::command]
pub async fn scan_load_orders(orders_dir: String) -> Result<Vec<LoadOrder>, String> {
    let dir = Path::new(&orders_dir);
    if !dir.exists() {
        return Ok(vec![]);
    }
    let mut orders = Vec::new();
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) == Some("json") {
                if let Ok(content) = std::fs::read_to_string(&path) {
                    if let Ok(mut order) = serde_json::from_str::<LoadOrder>(&content) {
                        // 确保 file_path 已设置
                        if order.file_path.is_none() {
                            order.file_path = Some(path.to_string_lossy().to_string());
                        }
                        orders.push(order);
                    }
                }
            }
        }
    }
    Ok(orders)
}

#[tauri::command]
pub async fn delete_load_order_file(file_path: String, orders_dir: String) -> Result<(), String> {
    let path = validate_load_order_file_path_in_dir(&file_path, &orders_dir)?;
    std::fs::remove_file(&path).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn rename_load_order_file(
    old_path: String,
    new_path: String,
    orders_dir: String,
) -> Result<(), String> {
    let old_path = validate_load_order_file_path_in_dir(&old_path, &orders_dir)?;
    let new_path = validate_load_order_file_path_in_dir(&new_path, &orders_dir)?;
    std::fs::rename(&old_path, &new_path).map_err(|e| e.to_string())
}

fn validate_text_export_file_path(file_path: &str) -> Result<PathBuf, String> {
    let path = Path::new(file_path);
    let valid_extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .is_some_and(|ext| {
            ["txt", "tsv", "md", "bbcode", "json"]
                .iter()
                .any(|allowed| ext.eq_ignore_ascii_case(allowed))
        });
    if !valid_extension {
        return Err("导出文件格式必须是 .txt、.tsv、.md、.bbcode 或 .json".to_string());
    }
    if path.file_name().and_then(|name| name.to_str()).is_none() {
        return Err("文本导出文件路径无效".to_string());
    }
    if path.exists() && path.is_dir() {
        return Err("文本导出路径不能是文件夹".to_string());
    }
    Ok(path.to_path_buf())
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ParsedNxmLink {
    pub game_domain: String,
    pub mod_id: u64,
    pub file_id: u64,
    pub key: Option<String>,
    pub expires: Option<String>,
}

pub fn parse_nxm_url(raw_url: &str) -> Result<ParsedNxmLink, String> {
    let trimmed = raw_url.trim().trim_matches('"');
    let Some(rest) = trimmed.strip_prefix("nxm://") else {
        return Err("无效的 Nexus 深链：必须以 nxm:// 开头".to_string());
    };
    let (path_part, query_part) = match rest.split_once('?') {
        Some((p, q)) => (p, Some(q)),
        None => (rest, None),
    };
    let segments = path_part
        .trim_matches('/')
        .split('/')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>();
    // Expected: baldursgate3 / mods / {mod_id} / files / {file_id}
    if segments.len() < 5 || !segments[1].eq_ignore_ascii_case("mods") || !segments[3].eq_ignore_ascii_case("files") {
        return Err("无效的 nxm:// 链接结构（期望 nxm://baldursgate3/mods/<id>/files/<fileId>）".to_string());
    }
    let game_domain = segments[0].to_ascii_lowercase();
    if game_domain != "baldursgate3" {
        return Err(format!("此 nxm:// 链接属于游戏 {game_domain}，而非博德之门3 (baldursgate3)"));
    }
    let mod_id = segments[2]
        .parse::<u64>()
        .map_err(|_| "nxm:// 链接中的模组 ID 无效".to_string())?;
    let file_id = segments[4]
        .parse::<u64>()
        .map_err(|_| "nxm:// 链接中的文件 ID 无效".to_string())?;

    let mut key = None;
    let mut expires = None;
    if let Some(q) = query_part {
        for pair in q.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                if k.eq_ignore_ascii_case("key") && !v.is_empty() {
                    key = Some(v.to_string());
                } else if k.eq_ignore_ascii_case("expires") && !v.is_empty() {
                    expires = Some(v.to_string());
                }
            }
        }
    }

    Ok(ParsedNxmLink {
        game_domain,
        mod_id,
        file_id,
        key,
        expires,
    })
}

#[derive(Debug, Deserialize)]
struct NexusDownloadMirror {
    #[serde(rename = "URI", alias = "uri")]
    uri: String,
    #[serde(default)]
    short_name: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NxmDownloadProgressPayload {
    pub mod_id: u64,
    pub file_id: u64,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub phase: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NxmImportResult {
    pub nexus_mod_id: u64,
    pub nexus_file_id: u64,
    pub mirror_name: String,
    pub imported_file_names: Vec<String>,
    pub import_result: ImportZipResult,
}

#[tauri::command]
pub async fn download_nxm_mod(
    app: AppHandle,
    nxm_url: String,
    mods_path: String,
    api_key: String,
    conflict_policy: Option<ImportConflictPolicy>,
) -> Result<NxmImportResult, String> {
    let api_key = api_key.trim();
    if api_key.is_empty() {
        return Err("请先在「偏好设置 -> Nexus 平台」中配置有效的 Nexus Mods API 密钥".to_string());
    }

    let parsed = parse_nxm_url(&nxm_url)?;
    let client = shared_http_client();

    let mut endpoint = format!(
        "https://api.nexusmods.com/v1/games/baldursgate3/mods/{}/files/{}/download_link.json",
        parsed.mod_id, parsed.file_id
    );
    if let (Some(k), Some(exp)) = (&parsed.key, &parsed.expires) {
        endpoint.push_str(&format!("?key={k}&expires={exp}"));
    }

    let link_resp = client
        .get(&endpoint)
        .header("apikey", api_key)
        .send()
        .await
        .map_err(|e| format!("请求 Nexus 下载地址失败：{e}"))?;

    if !link_resp.status().is_success() {
        let status = link_resp.status();
        let detail = link_resp.text().await.unwrap_or_default();
        return Err(format!(
            "Nexus API 拒绝生成下载链接 (HTTP {status})：请确认网页登录账号与 API 密钥一致，或重新点击网页上的 Mod Manager Download。{detail}"
        ));
    }

    let mirrors: Vec<NexusDownloadMirror> = link_resp
        .json()
        .await
        .map_err(|e| format!("解析 Nexus CDN 镜像列表失败：{e}"))?;
    let mirror = mirrors
        .into_iter()
        .find(|m| !m.uri.trim().is_empty())
        .ok_or_else(|| "Nexus API 未返回任何可用的 CDN 下载镜像".to_string())?;
    let mirror_name = mirror.short_name.unwrap_or_else(|| "Nexus CDN".to_string());

    let _ = app.emit(
        "nxm:download-progress",
        NxmDownloadProgressPayload {
            mod_id: parsed.mod_id,
            file_id: parsed.file_id,
            downloaded_bytes: 0,
            total_bytes: None,
            phase: "connecting".to_string(),
        },
    );

    let mut dl_resp = client
        .get(&mirror.uri)
        .send()
        .await
        .map_err(|e| format!("连接 Nexus CDN 失败：{e}"))?
        .error_for_status()
        .map_err(|e| format!("下载 Nexus 模组文件失败：{e}"))?;

    let total_bytes = dl_resp.content_length();
    let ext = infer_download_extension(&mirror.uri);
    let stamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or_default();
    let temp_file_path = std::env::temp_dir().join(format!(
        "bg3mm-nxm-{}-{}-{stamp}.{ext}",
        parsed.mod_id, parsed.file_id
    ));

    let mut out_file = std::fs::File::create(&temp_file_path)
        .map_err(|e| format!("创建临时下载文件失败：{e}"))?;
    let mut downloaded: u64 = 0;
    let mut last_emit_bytes: u64 = 0;

    while let Some(chunk) = dl_resp
        .chunk()
        .await
        .map_err(|e| {
            let _ = std::fs::remove_file(&temp_file_path);
            format!("流式下载中断：{e}")
        })?
    {
        if let Err(e) = out_file.write_all(&chunk) {
            let _ = std::fs::remove_file(&temp_file_path);
            return Err(format!("写入下载缓存失败：{e}"));
        }
        downloaded += chunk.len() as u64;
        if downloaded - last_emit_bytes >= 256 * 1024 || Some(downloaded) == total_bytes {
            last_emit_bytes = downloaded;
            let _ = app.emit(
                "nxm:download-progress",
                NxmDownloadProgressPayload {
                    mod_id: parsed.mod_id,
                    file_id: parsed.file_id,
                    downloaded_bytes: downloaded,
                    total_bytes,
                    phase: "downloading".to_string(),
                },
            );
        }
    }
    drop(out_file);

    let _ = app.emit(
        "nxm:download-progress",
        NxmDownloadProgressPayload {
            mod_id: parsed.mod_id,
            file_id: parsed.file_id,
            downloaded_bytes: downloaded,
            total_bytes,
            phase: "extracting".to_string(),
        },
    );

    let policy = conflict_policy.unwrap_or(ImportConflictPolicy::Overwrite);
    let import_res = if ext.eq_ignore_ascii_case("pak") {
        let dest = import_mod_from_file(
            app.clone(),
            temp_file_path.to_string_lossy().to_string(),
            mods_path,
            Some(policy),
        )
        .await;
        let _ = std::fs::remove_file(&temp_file_path);
        let dest_str = dest?;
        let final_name = Path::new(&dest_str)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("imported.pak")
            .to_string();
        ImportZipResult {
            imported_file_names: vec![final_name.clone()],
            import_operations: vec![ImportOperationResult {
                source_file_name: final_name.clone(),
                final_file_name: final_name,
                operation: "Imported".to_string(),
            }],
            load_order: None,
            load_orders: vec![],
            load_order_file_name: None,
            archive_json_count: 0,
            skipped_json_count: 0,
            info_metadata: vec![],
            inferred_nexus_mod_id: Some(parsed.mod_id),
        }
    } else {
        let res = import_order_from_zip(
            app.clone(),
            temp_file_path.to_string_lossy().to_string(),
            mods_path,
            Some(policy),
        )
        .await;
        let _ = std::fs::remove_file(&temp_file_path);
        let mut unwrapped = res?;
        unwrapped.inferred_nexus_mod_id = Some(parsed.mod_id);
        unwrapped
    };

    Ok(NxmImportResult {
        nexus_mod_id: parsed.mod_id,
        nexus_file_id: parsed.file_id,
        mirror_name,
        imported_file_names: import_res.imported_file_names.clone(),
        import_result: import_res,
    })
}

fn infer_download_extension(uri: &str) -> String {
    let path_part = uri.split('?').next().unwrap_or(uri).to_ascii_lowercase();
    if path_part.ends_with(".tar.gz") {
        return "tar.gz".to_string();
    }
    for ext in ["7z", "rar", "zip", "pak", "tgz"] {
        if path_part.ends_with(&format!(".{ext}")) {
            return ext.to_string();
        }
    }
    "zip".to_string()
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckRequest {
    pub uuid: String,
    pub name: String,
    pub version: String,
    pub workshop_id: Option<String>,
    pub nexus_mod_id: Option<u64>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckOptions {
    pub nexus_api_key: Option<String>,
    pub nexus_enabled: bool,
    pub workshop_enabled: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub uuid: String,
    pub name: String,
    pub source: String,
    pub status: String,
    pub current_version: String,
    pub latest_version: Option<String>,
    pub url: Option<String>,
    pub message: Option<String>,
}

#[tauri::command]
pub async fn check_mod_updates(
    mods: Vec<UpdateCheckRequest>,
    options: Option<UpdateCheckOptions>,
) -> Result<Vec<UpdateCheckResult>, String> {
    let options = options.unwrap_or(UpdateCheckOptions {
        nexus_api_key: None,
        nexus_enabled: true,
        workshop_enabled: true,
    });
    let client = shared_http_client();
    let options = Arc::new(options);
    let semaphore = Arc::new(Semaphore::new(6));
    let mut handles = Vec::with_capacity(mods.len());

    for item in mods {
        let options = Arc::clone(&options);
        let semaphore = Arc::clone(&semaphore);
        handles.push(tokio::spawn(async move {
            let _permit = semaphore.acquire().await;
            // 若同时绑定 Nexus 与 Steam，优先使用已启用的渠道（不再在 Steam 关闭时吞掉 Nexus 检查）
            let has_nexus = item.nexus_mod_id.is_some();
            let has_steam = item.workshop_id.as_deref().is_some_and(|v| !v.trim().is_empty());

            if has_nexus && (options.nexus_enabled || !has_steam) {
                let id = item.nexus_mod_id.unwrap();
                let url = format!("https://www.nexusmods.com/baldursgate3/mods/{}", id);
                if !options.nexus_enabled {
                    return UpdateCheckResult {
                        uuid: item.uuid,
                        name: item.name,
                        source: "Nexus".to_string(),
                        status: "unsupported".to_string(),
                        current_version: item.version,
                        latest_version: None,
                        url: Some(url),
                        message: Some("Nexus Mods 更新检查已在设置中关闭".to_string()),
                    };
                }
                let status = inspect_nexus(client, &url, id, options.nexus_api_key.as_deref()).await;
                return UpdateCheckResult {
                    uuid: item.uuid,
                    name: item.name,
                    source: "Nexus".to_string(),
                    status: status.0,
                    current_version: item.version,
                    latest_version: status.1,
                    url: Some(url),
                    message: status.2,
                };
            }

            if let Some(id) = item.workshop_id.as_deref().map(str::trim).filter(|v| !v.is_empty()) {
                let url = format!("https://steamcommunity.com/sharedfiles/filedetails/?id={}", id);
                if !options.workshop_enabled {
                    return UpdateCheckResult {
                        uuid: item.uuid,
                        name: item.name,
                        source: "Steam".to_string(),
                        status: "unsupported".to_string(),
                        current_version: item.version,
                        latest_version: None,
                        url: Some(url),
                        message: Some("Steam Workshop 更新检查已在设置中关闭".to_string()),
                    };
                }
                let status = inspect_steam_page(client, &url).await;
                return UpdateCheckResult {
                    uuid: item.uuid,
                    name: item.name,
                    source: "Steam".to_string(),
                    status: status.0,
                    current_version: item.version,
                    latest_version: status.1,
                    url: Some(url),
                    message: status.2,
                };
            }

            UpdateCheckResult {
                uuid: item.uuid,
                name: item.name,
                source: "未知".to_string(),
                status: "unsupported".to_string(),
                current_version: item.version,
                latest_version: None,
                url: None,
                message: Some("缺少 Steam Workshop 或 Nexus Mods 标识".to_string()),
            }
        }));
    }

    let mut results = Vec::with_capacity(handles.len());
    for handle in handles {
        results.push(handle.await.map_err(|e| format!("并发更新检查任务异常：{e}"))?);
    }
    Ok(results)
}

#[derive(Debug, Default)]
struct PageUpdateInfo {
    latest_version: Option<String>,
    message: String,
}

async fn inspect_nexus_page(
    client: &reqwest::Client,
    url: &str,
) -> (String, Option<String>, Option<String>) {
    match fetch_html(client, url).await {
        Ok(html) => {
            let info = extract_nexus_update_info(&html);
            (
                "reachable".to_string(),
                info.latest_version,
                Some(info.message),
            )
        }
        Err(message) => ("error".to_string(), None, Some(message)),
    }
}

async fn inspect_nexus(
    client: &reqwest::Client,
    page_url: &str,
    mod_id: u64,
    api_key: Option<&str>,
) -> (String, Option<String>, Option<String>) {
    if let Some(api_key) = api_key.filter(|key| !key.trim().is_empty()) {
        match fetch_nexus_mod_info(client, mod_id, api_key).await {
            Ok(info) => {
                return (
                    "reachable".to_string(),
                    info.latest_version,
                    Some(info.message),
                );
            }
            Err(message) => {
                let html_status = inspect_nexus_page(client, page_url).await;
                let fallback_message = html_status
                    .2
                    .map(|msg| format!("Nexus API 失败（{}）；{}", message, msg))
                    .unwrap_or_else(|| format!("Nexus API 失败（{}）；已退回 HTML 检查", message));
                return (html_status.0, html_status.1, Some(fallback_message));
            }
        }
    }

    inspect_nexus_page(client, page_url).await
}

async fn fetch_nexus_mod_info(
    client: &reqwest::Client,
    mod_id: u64,
    api_key: &str,
) -> Result<PageUpdateInfo, String> {
    let url = format!(
        "https://api.nexusmods.com/v1/games/baldursgate3/mods/{}.json",
        mod_id
    );
    let response = client
        .get(url)
        .header("apikey", api_key)
        .send()
        .await
        .map_err(|err| err.to_string())?;

    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }

    let json = response
        .json::<Value>()
        .await
        .map_err(|err| format!("解析响应失败：{}", err))?;

    Ok(extract_nexus_api_update_info(&json))
}

fn extract_nexus_api_update_info(value: &Value) -> PageUpdateInfo {
    let latest_version = find_value_in_json(
        value,
        &[
            "version",
            "mod_version",
            "latest_version",
            "latestVersion",
            "version_number",
            "versionNumber",
        ],
    )
    .and_then(|value| clean_short_value(&value, 120));

    let updated = find_value_in_json(
        value,
        &[
            "updated_time",
            "updatedTime",
            "latest_file_update",
            "latestFileUpdate",
            "date_updated",
            "dateUpdated",
            "modified_time",
            "uploaded_time",
            "created_time",
        ],
    )
    .and_then(|value| clean_short_value(&value, 120));

    let endorsement_count = find_value_in_json(value, &["endorsement_count", "endorsementCount"]);
    let downloads = find_value_in_json(value, &["mod_downloads", "downloads", "unique_downloads"]);

    let mut parts = vec!["Nexus API 可访问".to_string()];
    if let Some(version) = latest_version.as_deref() {
        parts.push(format!("平台版本：{}", version));
    }
    if let Some(updated) = updated.as_deref() {
        parts.push(format!("最近更新：{}", updated));
    }
    if let Some(downloads) = downloads.as_deref() {
        parts.push(format!("下载：{}", downloads));
    }
    if let Some(endorsement_count) = endorsement_count.as_deref() {
        parts.push(format!("推荐：{}", endorsement_count));
    }

    PageUpdateInfo {
        latest_version,
        message: parts.join("；"),
    }
}

async fn inspect_steam_page(
    client: &reqwest::Client,
    url: &str,
) -> (String, Option<String>, Option<String>) {
    match fetch_html(client, url).await {
        Ok(html) => {
            let info = extract_steam_update_info(&html);
            (
                "reachable".to_string(),
                info.latest_version,
                Some(info.message),
            )
        }
        Err(message) => ("error".to_string(), None, Some(message)),
    }
}

async fn fetch_html(client: &reqwest::Client, url: &str) -> Result<String, String> {
    let response = client
        .get(url)
        .header(reqwest::header::ACCEPT, "text/html,application/xhtml+xml")
        .send()
        .await
        .map_err(|err| err.to_string())?;

    if !response.status().is_success() {
        return Err(format!("平台返回 HTTP {}", response.status()));
    }

    response.text().await.map_err(|err| err.to_string())
}

fn extract_nexus_update_info(html: &str) -> PageUpdateInfo {
    let latest_version = extract_from_json_ld(html, NEXUS_VERSION_KEYS)
        .or_else(|| find_json_string_value(html, NEXUS_VERSION_KEYS))
        .or_else(|| find_meta_content(html, NEXUS_VERSION_KEYS))
        .or_else(|| find_labeled_version(html, "version"));

    let updated = extract_from_json_ld(html, UPDATED_KEYS)
        .or_else(|| find_json_string_value(html, UPDATED_KEYS))
        .or_else(|| find_meta_content(html, UPDATED_KEYS))
        .or_else(|| find_labeled_value(html, "updated"))
        .or_else(|| find_labeled_value(html, "last updated"));

    let message = match (latest_version.as_deref(), updated.as_deref()) {
        (Some(version), Some(date)) => format!(
            "页面可访问；提取到平台版本：{}；最近更新：{}",
            version, date
        ),
        (Some(version), None) => format!("页面可访问；提取到平台版本：{}", version),
        (None, Some(date)) => format!("页面可访问；未能提取版本号；最近更新：{}", date),
        (None, None) => "页面可访问；未能从页面 HTML 提取版本号或最近更新信息".to_string(),
    };

    PageUpdateInfo {
        latest_version,
        message,
    }
}

fn extract_steam_update_info(html: &str) -> PageUpdateInfo {
    let title = extract_title(html)
        .map(|value| value.replace("Steam Workshop::", ""))
        .and_then(|value| clean_short_value(&value, 120));
    let updated = find_labeled_value(html, "updated");

    let message = match (title.as_deref(), updated.as_deref()) {
        (Some(title), Some(date)) => {
            format!("页面可访问；标题：{}；最近更新：{}", title, date)
        }
        (Some(title), None) => format!("页面可访问；标题：{}；未能提取最近更新日期", title),
        (None, Some(date)) => format!("页面可访问；最近更新：{}", date),
        (None, None) => "页面可访问；未能从页面 HTML 提取标题或最近更新信息".to_string(),
    };

    PageUpdateInfo {
        latest_version: None,
        message,
    }
}

const NEXUS_VERSION_KEYS: &[&str] = &[
    "version",
    "mod_version",
    "latest_version",
    "latestVersion",
    "softwareVersion",
];
const UPDATED_KEYS: &[&str] = &[
    "updated",
    "updated_at",
    "updatedAt",
    "last_update",
    "lastUpdated",
    "date_updated",
    "dateUpdated",
    "dateModified",
    "modified_time",
    "article:modified_time",
    "og:updated_time",
];

fn extract_from_json_ld(html: &str, keys: &[&str]) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let mut cursor = 0;
    while let Some(script_offset) = lower[cursor..].find("<script") {
        let script_start = cursor + script_offset;
        let tag_end = lower[script_start..]
            .find('>')
            .map(|offset| script_start + offset)?;
        let tag = &lower[script_start..=tag_end];
        let close_start = lower[tag_end + 1..]
            .find("</script>")
            .map(|offset| tag_end + 1 + offset)?;

        if tag.contains("application/ld+json") {
            let script_body = html[tag_end + 1..close_start].trim();
            if let Ok(value) = serde_json::from_str::<Value>(script_body) {
                if let Some(found) = find_value_in_json(&value, keys) {
                    return clean_short_value(&found, 120);
                }
            }
        }

        cursor = close_start + "</script>".len();
    }
    None
}

fn find_value_in_json(value: &Value, keys: &[&str]) -> Option<String> {
    match value {
        Value::Object(map) => {
            for (key, value) in map {
                if keys
                    .iter()
                    .any(|candidate| key.eq_ignore_ascii_case(candidate))
                {
                    if let Some(found) = json_value_to_string(value) {
                        return Some(found);
                    }
                }
            }
            map.values()
                .find_map(|value| find_value_in_json(value, keys))
        }
        Value::Array(items) => items
            .iter()
            .find_map(|value| find_value_in_json(value, keys)),
        _ => None,
    }
}

fn json_value_to_string(value: &Value) -> Option<String> {
    match value {
        Value::String(value) => Some(value.clone()),
        Value::Number(value) => Some(value.to_string()),
        _ => None,
    }
}

fn find_json_string_value(html: &str, keys: &[&str]) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    for key in keys {
        let patterns = [
            format!("\"{}\"", key.to_ascii_lowercase()),
            format!("'{}'", key.to_ascii_lowercase()),
        ];
        for pattern in patterns {
            let mut cursor = 0;
            while let Some(offset) = lower[cursor..].find(&pattern) {
                let key_start = cursor + offset;
                let after_key = key_start + pattern.len();
                if let Some(colon_offset) = lower[after_key..].find(':') {
                    let between = &lower[after_key..after_key + colon_offset];
                    if colon_offset > 16 || between.contains('<') || between.contains('>') {
                        cursor = after_key;
                        continue;
                    }
                    let value_start = after_key + colon_offset + 1;
                    if let Some(value) = read_script_value(&html[value_start..]) {
                        if let Some(cleaned) = clean_short_value(&value, 120) {
                            return Some(cleaned);
                        }
                    }
                }
                cursor = after_key;
            }
        }
    }
    None
}

fn read_script_value(input: &str) -> Option<String> {
    let trimmed = input.trim_start();
    let mut chars = trimmed.chars();
    let first = chars.next()?;
    if first == '"' || first == '\'' {
        let mut escaped = false;
        let mut value = String::new();
        for ch in chars {
            if escaped {
                value.push(ch);
                escaped = false;
            } else if ch == '\\' {
                escaped = true;
            } else if ch == first {
                return Some(value);
            } else {
                value.push(ch);
            }
        }
        return None;
    }

    let value: String = trimmed
        .chars()
        .take_while(|ch| !matches!(ch, ',' | '}' | ']' | '<' | '\n' | '\r'))
        .collect();
    Some(value)
}

fn find_meta_content(html: &str, keys: &[&str]) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let mut cursor = 0;
    while let Some(offset) = lower[cursor..].find("<meta") {
        let tag_start = cursor + offset;
        let Some(tag_end) = lower[tag_start..]
            .find('>')
            .map(|offset| tag_start + offset)
        else {
            break;
        };
        let tag = &html[tag_start..=tag_end];
        let searchable = [
            extract_attr(tag, "property"),
            extract_attr(tag, "name"),
            extract_attr(tag, "itemprop"),
            extract_attr(tag, "http-equiv"),
        ]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>()
        .join(" ");

        if keys.iter().any(|key| {
            searchable.eq_ignore_ascii_case(key)
                || searchable
                    .to_ascii_lowercase()
                    .contains(&key.to_ascii_lowercase())
        }) {
            if let Some(content) =
                extract_attr(tag, "content").and_then(|value| clean_short_value(&value, 120))
            {
                return Some(content);
            }
        }
        cursor = tag_end + 1;
    }
    None
}

fn extract_title(html: &str) -> Option<String> {
    find_tag_text(html, "title").or_else(|| find_meta_content(html, &["og:title", "twitter:title"]))
}

fn find_tag_text(html: &str, tag_name: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let start_pattern = format!("<{}", tag_name.to_ascii_lowercase());
    let end_pattern = format!("</{}>", tag_name.to_ascii_lowercase());
    let tag_start = lower.find(&start_pattern)?;
    let text_start = lower[tag_start..]
        .find('>')
        .map(|offset| tag_start + offset + 1)?;
    let text_end = lower[text_start..]
        .find(&end_pattern)
        .map(|offset| text_start + offset)?;
    clean_short_value(&html[text_start..text_end], 160)
}

fn find_labeled_version(html: &str, label: &str) -> Option<String> {
    find_labeled_value(html, label)
        .and_then(|value| value.split_whitespace().find_map(clean_version_token))
}

fn find_labeled_value(html: &str, label: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let label_lower = label.to_ascii_lowercase();
    let label_start = lower.find(&label_lower)?;
    let window_end = html.len().min(label_start + 700);
    let window = &html[label_start..window_end];
    let text = strip_tags(window);
    let text_lower = text.to_ascii_lowercase();
    let value_start = text_lower
        .find(&label_lower)
        .map(|offset| offset + label_lower.len())?;
    let mut value = text[value_start..]
        .trim_start_matches(|ch: char| ch == ':' || ch == '-' || ch == '|' || ch.is_whitespace())
        .to_string();

    for boundary in [
        "Posted",
        "File Size",
        "Change Notes",
        "Created by",
        "Version",
        "Updated",
        "Last updated",
        "Uploaded",
        "Endorsements",
    ] {
        let boundary_lower = boundary.to_ascii_lowercase();
        if !boundary.eq_ignore_ascii_case(label) {
            if let Some(index) = value.to_ascii_lowercase().find(&boundary_lower) {
                value.truncate(index);
            }
        }
    }

    clean_short_value(&value, 120)
}

fn extract_attr(tag: &str, attr_name: &str) -> Option<String> {
    let lower = tag.to_ascii_lowercase();
    let pattern = format!("{}=", attr_name.to_ascii_lowercase());
    let attr_start = lower.find(&pattern)? + pattern.len();
    let rest = tag[attr_start..].trim_start();
    let mut chars = rest.chars();
    let first = chars.next()?;
    if first == '"' || first == '\'' {
        let value: String = chars.take_while(|ch| *ch != first).collect();
        Some(value)
    } else {
        let mut value = String::new();
        value.push(first);
        value.extend(chars.take_while(|ch| !ch.is_whitespace() && *ch != '>'));
        Some(value)
    }
}

fn strip_tags(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut in_tag = false;
    for ch in input.chars() {
        match ch {
            '<' => {
                in_tag = true;
                output.push(' ');
            }
            '>' => {
                in_tag = false;
                output.push(' ');
            }
            _ if !in_tag => output.push(ch),
            _ => {}
        }
    }
    collapse_whitespace(&decode_html_entities(&output))
}

fn clean_version_token(token: &str) -> Option<String> {
    let cleaned = token.trim_matches(|ch: char| {
        matches!(ch, ',' | ';' | ':' | '"' | '\'' | '(' | ')' | '[' | ']')
    });
    if cleaned.len() > 32 || !cleaned.chars().any(|ch| ch.is_ascii_digit()) {
        return None;
    }
    if cleaned
        .chars()
        .all(|ch| ch.is_ascii_alphanumeric() || matches!(ch, '.' | '-' | '_' | '+'))
    {
        Some(cleaned.to_string())
    } else {
        None
    }
}

fn clean_short_value(value: &str, max_len: usize) -> Option<String> {
    let cleaned = collapse_whitespace(&strip_tags_if_needed(value))
        .trim_matches(|ch: char| matches!(ch, '"' | '\'' | ',' | ';'))
        .trim()
        .to_string();

    if cleaned.is_empty()
        || cleaned.len() > max_len
        || cleaned.to_ascii_lowercase().starts_with("http")
    {
        None
    } else {
        Some(cleaned)
    }
}

fn strip_tags_if_needed(value: &str) -> String {
    if value.contains('<') && value.contains('>') {
        strip_tags(value)
    } else {
        decode_html_entities(value)
    }
}

fn decode_html_entities(value: &str) -> String {
    value
        .replace("&quot;", "\"")
        .replace("&#34;", "\"")
        .replace("&#x22;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&apos;", "'")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
}

fn collapse_whitespace(value: &str) -> String {
    value.split_whitespace().collect::<Vec<_>>().join(" ")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::load_order::LoadOrderEntry;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn extracts_nexus_version_from_json_like_html() {
        let html = r#"
            <html>
              <script>
                window.__mod = {"name":"Example","version":"2.4.1","updated":"2026-05-12T10:00:00Z"};
              </script>
            </html>
        "#;

        let info = extract_nexus_update_info(html);

        assert_eq!(info.latest_version.as_deref(), Some("2.4.1"));
        assert!(info.message.contains("2026-05-12"));
    }

    #[test]
    fn extracts_nexus_updated_date_when_version_missing() {
        let html = r#"
            <meta property="article:modified_time" content="2026-04-03T09:30:00+00:00">
        "#;

        let info = extract_nexus_update_info(html);

        assert_eq!(info.latest_version, None);
        assert!(info.message.contains("2026-04-03"));
    }

    #[test]
    fn extracts_steam_title_and_updated_date() {
        let html = r#"
            <html>
              <head><title>Steam Workshop::Better Tooltips</title></head>
              <body><div class="detailsStatRight">Updated: 1 Jun, 2026 @ 9:12pm</div></body>
            </html>
        "#;

        let info = extract_steam_update_info(html);

        assert!(info.message.contains("Better Tooltips"));
        assert!(info.message.contains("1 Jun, 2026"));
    }

    #[test]
    fn extracts_nexus_api_version_and_metadata() {
        let json = serde_json::json!({
            "version": "3.1.0",
            "updated_time": "2026-06-02T11:20:00Z",
            "mod_downloads": 12034,
            "endorsement_count": 876
        });

        let info = extract_nexus_api_update_info(&json);

        assert_eq!(info.latest_version.as_deref(), Some("3.1.0"));
        assert!(info.message.contains("2026-06-02"));
        assert!(info.message.contains("12034"));
        assert!(info.message.contains("876"));
    }

    #[test]
    fn launch_args_include_story_log_when_enabled() {
        let args = build_game_launch_args("--skip-launcher", true);

        assert_eq!(args, "--skip-launcher -storylog 1");
    }

    #[test]
    fn launch_args_do_not_duplicate_story_log() {
        let args = build_game_launch_args("-storylog 1", true);

        assert_eq!(args, "-storylog 1");
    }

    #[test]
    fn steam_launch_url_includes_encoded_launch_args() {
        let url = build_steam_launch_url("-continueGame -storylog 1");

        assert_eq!(url, "steam://run/1086940//-continueGame%20-storylog%201");
    }

    #[test]
    fn steam_launch_url_uses_simple_form_without_args() {
        let url = build_steam_launch_url("  ");

        assert_eq!(url, "steam://rungameid/1086940");
    }

    #[test]
    fn creates_steam_appid_file_when_steam_api_dll_exists() {
        let root = unique_temp_dir("bg3mm-steam-appid");
        std::fs::create_dir_all(&root).unwrap();
        let exe = root.join("bg3.exe");
        let steam_api = root.join("steam_api64.dll");
        let steam_appid = root.join("steam_appid.txt");
        std::fs::write(&exe, b"fake exe").unwrap();
        std::fs::write(&steam_api, b"fake dll").unwrap();

        ensure_steam_appid_file(&exe).unwrap();

        assert_eq!(std::fs::read_to_string(&steam_appid).unwrap(), "1086940");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn steam_appid_file_is_not_overwritten() {
        let root = unique_temp_dir("bg3mm-steam-appid-existing");
        std::fs::create_dir_all(&root).unwrap();
        let exe = root.join("bg3.exe");
        let steam_api = root.join("steam_api64.dll");
        let steam_appid = root.join("steam_appid.txt");
        std::fs::write(&exe, b"fake exe").unwrap();
        std::fs::write(&steam_api, b"fake dll").unwrap();
        std::fs::write(&steam_appid, "custom").unwrap();

        ensure_steam_appid_file(&exe).unwrap();

        assert_eq!(std::fs::read_to_string(&steam_appid).unwrap(), "custom");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn launch_options_accept_frontend_camel_case_payload() {
        let json = r#"{
          "launchType": "Exe",
          "gameExecutablePath": "C:\\Games\\Baldurs Gate 3\\bin\\bg3.exe",
          "launchDx11": true,
          "customLaunchAction": "",
          "customLaunchArgs": "",
          "gameLaunchParams": "--skip-launcher",
          "gameStoryLogEnabled": true,
          "actionOnGameLaunch": "None"
        }"#;

        let options: LaunchGameOptions = serde_json::from_str(json).unwrap();

        assert!(options.launch_dx11);
        assert_eq!(options.game_launch_params, "--skip-launcher");
    }

    #[tokio::test]
    async fn open_mod_folder_requires_existing_directory() {
        let root = unique_temp_dir("bg3mm-open-mod-folder");

        let result = open_mod_folder(root.to_string_lossy().to_string()).await;

        assert!(result.unwrap_err().contains("不存在"));
        assert!(!root.exists());
    }

    #[tokio::test]
    async fn open_game_folder_requires_existing_executable() {
        let root = unique_temp_dir("bg3mm-open-game-folder");
        let exe = root.join("bin").join("bg3.exe");

        let result = open_game_folder(exe.to_string_lossy().to_string()).await;

        assert!(result.unwrap_err().contains("不存在"));
        assert!(!root.exists());
    }

    #[tokio::test]
    async fn open_logs_folder_creates_missing_directory() {
        let root = unique_temp_dir("bg3mm-open-logs-folder");

        let result = open_logs_folder(root.to_string_lossy().to_string()).await;

        assert!(result.is_ok());
        assert!(root.exists());
    }

    #[test]
    fn deserializes_load_mods_result_with_skipped_files() {
        let json = r#"{
          "mods": [],
          "skipped": [
            { "fileName": "Broken.pak", "reason": "缺少 meta.lsx" }
          ]
        }"#;

        let result: LoadModsResult = serde_json::from_str(json).unwrap();

        assert_eq!(result.mods.len(), 0);
        assert_eq!(result.skipped[0].file_name, "Broken.pak");
        assert!(result.skipped[0].reason.contains("meta.lsx"));
    }

    #[test]
    fn rejects_zip_export_names_that_escape_mods_folder() {
        assert!(validate_pak_basename("ImprovedUI.pak").is_ok());
        assert!(validate_pak_basename("../secrets.pak").is_err());
        assert!(validate_pak_basename("Nested\\secrets.pak").is_err());
        assert!(validate_pak_basename("not-a-pak.txt").is_err());
    }

    #[test]
    fn extract_output_dir_rejects_non_empty_without_overwrite() {
        let root = unique_temp_dir("bg3mm-extract-safe");
        let output = root.join("Extracted");
        std::fs::create_dir_all(&output).unwrap();
        std::fs::write(output.join("existing.txt"), b"keep me").unwrap();

        let result = prepare_extract_output_dir(&output, false);

        assert!(result.unwrap_err().contains("不为空"));
        assert_eq!(std::fs::read(output.join("existing.txt")).unwrap(), b"keep me");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn extract_output_dir_allows_non_empty_with_overwrite() {
        let root = unique_temp_dir("bg3mm-extract-overwrite");
        let output = root.join("Extracted");
        std::fs::create_dir_all(&output).unwrap();
        std::fs::write(output.join("existing.txt"), b"replaceable").unwrap();

        let result = prepare_extract_output_dir(&output, true);

        assert!(result.is_ok());
        assert_eq!(std::fs::read(output.join("existing.txt")).unwrap(), b"replaceable");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn extract_output_dir_creates_missing_directory() {
        let root = unique_temp_dir("bg3mm-extract-create");
        let output = root.join("Extracted");

        let result = prepare_extract_output_dir(&output, false);

        assert!(result.is_ok());
        assert!(output.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn export_order_to_zip_includes_load_order_manifest() {
        let root = unique_temp_dir("bg3mm-export-zip-manifest");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("Example.pak"), b"pak").unwrap();
        let zip_path = root.join("mods.zip");
        let manifest = LoadOrder {
            name: "Example Order".to_string(),
            file_path: None,
            order: vec![LoadOrderEntry {
                uuid: "example-uuid".to_string(),
                name: "Example".to_string(),
                file_name: Some("Example.pak".to_string()),
                folder: Some("ExampleFolder".to_string()),
                version: Some("1".to_string()),
                author: Some("Example Author".to_string()),
            }],
            is_mod_settings: false,
        };

        export_order_to_zip(
            zip_path.to_string_lossy().to_string(),
            vec!["Example.pak".to_string()],
            mods.to_string_lossy().to_string(),
            Some(manifest),
        )
        .await
        .unwrap();

        let file = std::fs::File::open(&zip_path).unwrap();
        let mut archive = zip::ZipArchive::new(file).unwrap();
        let mut entry = archive.by_name("Example Order.json").unwrap();
        let mut contents = String::new();
        entry.read_to_string(&mut contents).unwrap();
        assert!(contents.contains("Example Order"));
        assert!(contents.contains("example-uuid"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn load_order_archive_file_name_sanitizes_order_names() {
        assert_eq!(load_order_archive_file_name("Public/Current:Order"), "Public_Current_Order.json");
        assert_eq!(load_order_archive_file_name("..."), "load-order.json");
        assert_eq!(load_order_archive_file_name("Already.json"), "Already.json");
    }

    #[tokio::test]
    async fn export_order_to_zip_rejects_missing_pak_files_without_partial_zip() {
        let root = unique_temp_dir("bg3mm-export-zip-missing");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("Present.pak"), b"pak").unwrap();
        let zip_path = root.join("mods.zip");

        let result = export_order_to_zip(
            zip_path.to_string_lossy().to_string(),
            vec!["Present.pak".to_string(), "Missing.pak".to_string()],
            mods.to_string_lossy().to_string(),
            None,
        )
        .await;

        assert!(result.unwrap_err().contains("Missing.pak"));
        assert!(!zip_path.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn export_order_to_text_rejects_unsafe_binary_extension() {
        let root = unique_temp_dir("bg3mm-export-text-extension");
        let file_path = root.join("load-order.exe");

        let result = export_order_to_text("Example".to_string(), file_path.to_string_lossy().to_string()).await;

        assert!(result.unwrap_err().contains(".txt"));
    }

    #[tokio::test]
    async fn export_order_to_text_allows_markdown_bbcode_and_json_reports() {
        let root = unique_temp_dir("bg3mm-export-report-formats");
        std::fs::create_dir_all(&root).unwrap();
        for ext in ["md", "bbcode", "json"] {
            let file_path = root.join(format!("modlist-report.{ext}"));
            export_order_to_text("# Report".to_string(), file_path.to_string_lossy().to_string())
                .await
                .unwrap();
            assert!(file_path.exists());
        }
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn parse_nxm_url_extracts_bg3_mod_and_file_ids_with_tokens() {
        let parsed = parse_nxm_url(
            "nxm://baldursgate3/mods/9382/files/58124?key=AbC_123-xyz&expires=1798761600&user_id=42",
        )
        .unwrap();
        assert_eq!(parsed.game_domain, "baldursgate3");
        assert_eq!(parsed.mod_id, 9382);
        assert_eq!(parsed.file_id, 58124);
        assert_eq!(parsed.key.as_deref(), Some("AbC_123-xyz"));
        assert_eq!(parsed.expires.as_deref(), Some("1798761600"));
        assert!(parse_nxm_url("nxm://skyrimspecialedition/mods/1/files/2").is_err());
    }

    #[test]
    fn parse_bg3_info_json_extracts_mod_metadata_and_root_md5() {
        let raw = r#"{"Mods":[{"Author":"Norbyte","Name":"5eSpells","Folder":"5eSpells","Version":"36028797018963968","Description":"D&D 5e spells","UUID":"fb5f528d-4d48-4bf2-a668-2274d3cfba96"}],"MD5":"ef3fcba3f3684b3088ad1f9874d4957c"}"#;
        let items = parse_bg3_info_json(raw).unwrap();
        assert_eq!(items.len(), 1);
        assert_eq!(items[0].author, "Norbyte");
        assert_eq!(items[0].name, "5eSpells");
        assert_eq!(items[0].md5.as_deref(), Some("ef3fcba3f3684b3088ad1f9874d4957c"));
        assert_eq!(infer_nexus_mod_id_from_archive_name("5eSpells-125-2-1-0-1715000000.7z"), Some(125));
    }

    #[test]
    fn structured_text_export_uses_tsv_header_and_source_urls() {
        let mods = vec![ModData {
            uuid: "11111111-1111-1111-1111-111111111111".to_string(),
            name: "Example".to_string(),
            author: "Author".to_string(),
            description: String::new(),
            version: "1.0.0.0".to_string(),
            folder: "ExampleFolder".to_string(),
            file_name: "Example.pak".to_string(),
            mod_type: "Module".to_string(),
            dependencies: vec!["Dependency One".to_string(), "Dependency Two".to_string()],
            is_active: true,
            is_force_loaded: false,
            is_editor_mod: false,
            workshop_id: Some("12345".to_string()),
            nexus_mod_id: Some(678),
            last_updated: None,
            tags: vec!["TagA".to_string(), "TagB".to_string()],
            osiris_mod_status: None,
            md5: None,
            publish_handle: None,
            file_path: None,
            source_path: None,
        }];

        let output = format_structured_order_export(&mods, "tsv");

        assert!(output.starts_with("Index\tName\tAuthor\tFileName\tTags\tDependencies\tURL"));
        assert!(output.contains("1\tExample\tAuthor\tExample.pak\tTagA, TagB\tDependency One, Dependency Two"));
        assert!(output.contains("https://steamcommunity.com/sharedfiles/filedetails/?id=12345"));
        assert!(output.contains("https://www.nexusmods.com/baldursgate3/mods/678"));
    }

    #[tokio::test]
    async fn rename_load_order_file_rejects_non_json_extension() {
        let root = unique_temp_dir("bg3mm-rename-order-extension");
        std::fs::create_dir_all(&root).unwrap();
        let old_path = root.join("Example.json");
        let new_path = root.join("Example.txt");
        std::fs::write(&old_path, b"{}").unwrap();

        let result = rename_load_order_file(
            old_path.to_string_lossy().to_string(),
            new_path.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
        )
        .await;

        assert!(result.unwrap_err().contains(".json"));
        assert!(old_path.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn delete_load_order_file_rejects_paths_outside_orders_dir() {
        let root = unique_temp_dir("bg3mm-delete-order-root");
        let orders_dir = root.join("Orders");
        let outside_dir = root.join("Outside");
        std::fs::create_dir_all(&orders_dir).unwrap();
        std::fs::create_dir_all(&outside_dir).unwrap();
        let outside_file = outside_dir.join("Example.json");
        std::fs::write(&outside_file, b"{}").unwrap();

        let result = delete_load_order_file(
            outside_file.to_string_lossy().to_string(),
            orders_dir.to_string_lossy().to_string(),
        )
        .await;

        assert!(result.unwrap_err().contains("加载顺序目录"));
        assert!(outside_file.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn rename_load_order_file_rejects_destination_outside_orders_dir() {
        let root = unique_temp_dir("bg3mm-rename-order-root");
        let orders_dir = root.join("Orders");
        let outside_dir = root.join("Outside");
        std::fs::create_dir_all(&orders_dir).unwrap();
        std::fs::create_dir_all(&outside_dir).unwrap();
        let old_path = orders_dir.join("Example.json");
        let new_path = outside_dir.join("Example.json");
        std::fs::write(&old_path, b"{}").unwrap();

        let result = rename_load_order_file(
            old_path.to_string_lossy().to_string(),
            new_path.to_string_lossy().to_string(),
            orders_dir.to_string_lossy().to_string(),
        )
        .await;

        assert!(result.unwrap_err().contains("加载顺序目录"));
        assert!(old_path.exists());
        assert!(!new_path.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_rejects_existing_pak_conflicts() {
        let root = unique_temp_dir("bg3mm-import-zip");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("Example.pak"), b"existing").unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Example.pak", options).unwrap();
            zip.write_all(b"new").unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await;

        assert!(result.unwrap_err().contains("已存在"));
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"existing");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn inspect_import_archive_reports_conflicts_and_contents() {
        let root = unique_temp_dir("bg3mm-import-preflight");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("Existing.pak"), b"existing").unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Mods/Fresh.pak", options).unwrap();
            zip.write_all(b"fresh").unwrap();
            zip.start_file("Mods/Existing.pak", options).unwrap();
            zip.write_all(b"new").unwrap();
            zip.start_file("Orders/load-order.json", options).unwrap();
            zip.write_all(br#"{"name":"Shared","order":[],"isModSettings":false}"#).unwrap();
            zip.start_file("Nested/Bad?.pak", options).unwrap();
            zip.write_all(b"bad").unwrap();
            zip.finish().unwrap();
        }

        let result = inspect_import_archive_contents(
            &zip_path.to_string_lossy(),
            &mods.to_string_lossy(),
        )
        .unwrap();

        assert_eq!(result.pak_file_names, vec!["Fresh.pak", "Existing.pak"]);
        assert_eq!(result.conflicting_pak_file_names, vec!["Existing.pak"]);
        assert_eq!(result.load_order_file_names, vec!["load-order.json"]);
        assert_eq!(result.invalid_entries, vec!["Nested/Bad?.pak"]);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_can_overwrite_or_rename_conflicts() {
        let root = unique_temp_dir("bg3mm-import-zip-policy");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::write(mods.join("Example.pak"), b"existing").unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Example.pak", options).unwrap();
            zip.write_all(b"new").unwrap();
            zip.finish().unwrap();
        }

        let renamed = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Rename,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();
        assert_eq!(renamed.imported_file_names, vec!["Example (1).pak"]);
        assert!(renamed.load_order.is_none());
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"existing");
        assert_eq!(std::fs::read(mods.join("Example (1).pak")).unwrap(), b"new");

        let overwritten = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Overwrite,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();
        assert_eq!(overwritten.imported_file_names, vec!["Example.pak"]);
        assert!(overwritten.load_order.is_none());
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"new");

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_reads_load_order_manifest() {
        let root = unique_temp_dir("bg3mm-import-zip-manifest");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Example.pak", options).unwrap();
            zip.write_all(b"new").unwrap();
            zip.start_file("load-order.json", options).unwrap();
            zip.write_all(br#"{
              "name": "Shared Order",
              "file_path": "ignored",
              "order": [{ "uuid": "example-uuid", "name": "Example" }],
              "is_mod_settings": true
            }"#).unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();

        assert_eq!(result.imported_file_names, vec!["Example.pak"]);
        let order = result.load_order.unwrap();
        assert_eq!(order.name, "load-order");
        assert_eq!(order.file_path, None);
        assert!(!order.is_mod_settings);
        assert_eq!(order.order[0].uuid, "example-uuid");
        assert_eq!(result.load_order_file_name.as_deref(), Some("load-order.json"));
        assert_eq!(result.archive_json_count, 1);
        assert_eq!(result.load_orders.len(), 1);
        assert_eq!(result.skipped_json_count, 0);

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_reads_named_json_load_order() {
        let root = unique_temp_dir("bg3mm-import-zip-named-json");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Example.pak", options).unwrap();
            zip.write_all(b"new").unwrap();
            zip.start_file("Orders/My Shared Order.json", options).unwrap();
            zip.write_all(br#"{
              "name": "Original Name",
              "order": [{ "uuid": "example-uuid", "name": "Example" }],
              "isModSettings": true
            }"#).unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();

        let order = result.load_order.unwrap();
        assert_eq!(order.name, "My Shared Order");
        assert_eq!(order.file_path, None);
        assert!(!order.is_mod_settings);
        assert_eq!(order.order[0].uuid, "example-uuid");
        assert_eq!(result.load_order_file_name.as_deref(), Some("My Shared Order.json"));
        assert_eq!(result.archive_json_count, 1);
        assert_eq!(result.load_orders.len(), 1);
        assert_eq!(result.skipped_json_count, 0);

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_prefers_legacy_load_order_json_when_multiple_jsons_exist() {
        let root = unique_temp_dir("bg3mm-import-zip-multiple-json");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Other Order.json", options).unwrap();
            zip.write_all(br#"{
              "name": "Other",
              "order": [{ "uuid": "other-uuid", "name": "Other" }],
              "isModSettings": false
            }"#).unwrap();
            zip.start_file("load-order.json", options).unwrap();
            zip.write_all(br#"{
              "name": "Legacy",
              "order": [{ "uuid": "legacy-uuid", "name": "Legacy" }],
              "isModSettings": false
            }"#).unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();

        let order = result.load_order.unwrap();
        assert_eq!(order.name, "load-order");
        assert_eq!(order.order[0].uuid, "legacy-uuid");
        assert_eq!(result.load_order_file_name.as_deref(), Some("load-order.json"));
        assert_eq!(result.archive_json_count, 2);
        assert_eq!(result.load_orders.len(), 2);
        assert_eq!(result.load_orders[0].name, "Other Order");
        assert_eq!(result.load_orders[1].name, "load-order");
        assert_eq!(result.skipped_json_count, 0);

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_skips_invalid_json_orders() {
        let root = unique_temp_dir("bg3mm-import-zip-invalid-json");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Broken.json", options).unwrap();
            zip.write_all(br#"{ "not": "a load order" }"#).unwrap();
            zip.start_file("Good.json", options).unwrap();
            zip.write_all(br#"{
              "name": "Good",
              "order": [{ "uuid": "good-uuid", "name": "Good" }],
              "isModSettings": false
            }"#).unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await
        .unwrap();

        assert_eq!(result.archive_json_count, 2);
        assert_eq!(result.skipped_json_count, 1);
        assert_eq!(result.load_orders.len(), 1);
        assert_eq!(result.load_order.unwrap().name, "Good");

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_rejects_archives_without_importable_content() {
        let root = unique_temp_dir("bg3mm-import-zip-empty");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("readme.txt", options).unwrap();
            zip.write_all(b"nothing importable").unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Ok(()) },
        )
        .await;

        assert!(result.unwrap_err().contains("没有可导入"));
        assert_eq!(std::fs::read_dir(&mods).unwrap().count(), 0);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_does_not_copy_when_entry_validation_fails() {
        let root = unique_temp_dir("bg3mm-import-zip-validate");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&mods).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Broken.pak", options).unwrap();
            zip.write_all(b"not really a pak").unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_and_validator(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| async { Err("不是有效的 BG3 pak".to_string()) },
        )
        .await;

        assert!(result.unwrap_err().contains("BG3 pak"));
        assert!(!mods.join("Broken.pak").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_order_from_zip_cleans_all_temp_files_when_later_validation_fails() {
        let root = unique_temp_dir("bg3mm-import-zip-cleanup");
        let mods = root.join("Mods");
        let temp = root.join("Temp");
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::create_dir_all(&temp).unwrap();

        let zip_path = root.join("mods.zip");
        {
            let file = std::fs::File::create(&zip_path).unwrap();
            let mut zip = zip::ZipWriter::new(file);
            let options = zip::write::SimpleFileOptions::default();
            zip.start_file("Good.pak", options).unwrap();
            zip.write_all(b"good").unwrap();
            zip.start_file("Broken.pak", options).unwrap();
            zip.write_all(b"bad").unwrap();
            zip.finish().unwrap();
        }

        let result = import_order_from_zip_with_policy_validator_and_temp_dir(
            zip_path.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |path: PathBuf| async move {
                if path.file_name().and_then(|name| name.to_str()).is_some_and(|name| name.contains("Broken")) {
                    Err("不是有效的 BG3 pak".to_string())
                } else {
                    Ok(())
                }
            },
            temp.clone(),
        )
        .await;

        assert!(result.unwrap_err().contains("Broken.pak"));
        assert!(!mods.join("Good.pak").exists());
        assert!(!mods.join("Broken.pak").exists());
        assert_eq!(std::fs::read_dir(&temp).unwrap().count(), 0);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_mod_from_file_requires_pak_and_rejects_conflicts() {
        let root = unique_temp_dir("bg3mm-import-pak");
        let source = root.join("source");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::create_dir_all(&mods).unwrap();

        let txt = source.join("readme.txt");
        std::fs::write(&txt, b"not a pak").unwrap();
        let txt_result = import_mod_from_file_with_policy(
            txt.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
        )
        .await;
        assert!(txt_result.unwrap_err().contains(".pak"));

        let pak = source.join("Example.pak");
        std::fs::write(&pak, b"new").unwrap();
        std::fs::write(mods.join("Example.pak"), b"existing").unwrap();
        let conflict_result = import_mod_from_file_with_policy(
            pak.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
        )
        .await;
        assert!(conflict_result.unwrap_err().contains("已存在"));
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"existing");

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_mod_from_file_can_overwrite_or_rename_conflicts() {
        let root = unique_temp_dir("bg3mm-import-policy");
        let source = root.join("source");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::create_dir_all(&mods).unwrap();
        let pak = source.join("Example.pak");
        std::fs::write(&pak, b"new").unwrap();
        std::fs::write(mods.join("Example.pak"), b"existing").unwrap();

        let renamed = import_mod_from_file_with_policy(
            pak.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Rename,
        )
        .await
        .unwrap();
        assert!(renamed.ends_with("Example (1).pak"));
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"existing");
        assert_eq!(std::fs::read(mods.join("Example (1).pak")).unwrap(), b"new");

        std::fs::write(&pak, b"updated").unwrap();
        let overwritten = import_mod_from_file_with_policy(
            pak.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Overwrite,
        )
        .await
        .unwrap();
        assert!(overwritten.ends_with("Example.pak"));
        assert_eq!(std::fs::read(mods.join("Example.pak")).unwrap(), b"updated");

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn import_mod_from_file_does_not_copy_when_validation_fails() {
        let root = unique_temp_dir("bg3mm-import-validate");
        let source = root.join("source");
        let mods = root.join("Mods");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::create_dir_all(&mods).unwrap();
        let pak = source.join("Broken.pak");
        std::fs::write(&pak, b"not really a pak").unwrap();

        let result = import_mod_from_file_with_policy_and_validator(
            pak.to_string_lossy().to_string(),
            mods.to_string_lossy().to_string(),
            ImportConflictPolicy::Fail,
            |_| Err("不是有效的 BG3 pak".to_string()),
        )
        .await;

        assert!(result.unwrap_err().contains("BG3 pak"));
        assert!(!mods.join("Broken.pak").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn validates_only_bg3_executables_for_default_launch() {
        let root = unique_temp_dir("bg3mm-launch-exe");
        std::fs::create_dir_all(&root).unwrap();
        let bg3 = root.join("bg3.exe");
        let dx11 = root.join("bg3_dx11.exe");
        let other = root.join("launcher.exe");
        std::fs::write(&bg3, b"fake exe").unwrap();
        std::fs::write(&dx11, b"fake exe").unwrap();
        std::fs::write(&other, b"fake exe").unwrap();

        assert!(validate_bg3_executable_path(&bg3.to_string_lossy()).is_ok());
        assert!(validate_bg3_executable_path(&dx11.to_string_lossy()).is_ok());
        assert!(validate_bg3_executable_path(&other.to_string_lossy())
            .unwrap_err()
            .contains("bg3.exe"));

        std::fs::remove_dir_all(root).unwrap();
    }

    fn unique_temp_dir(prefix: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("{prefix}-{stamp}"))
    }
}
