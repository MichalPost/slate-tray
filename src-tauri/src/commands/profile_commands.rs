use crate::models::load_order::{LoadOrder, LoadOrderEntry};
use crate::services::{file_system, sidecar::call_sidecar};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::AppHandle;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModSettingsBackupInfo {
    pub file_name: String,
    pub file_path: String,
    pub created_at: u64,
    pub size: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileCommandResult {
    pub name: String,
    pub mod_settings_path: String,
}

#[tauri::command]
pub async fn get_profiles(profiles_path: String) -> Result<Vec<(String, String)>, String> {
    Ok(file_system::scan_profiles(&profiles_path))
}

#[tauri::command]
pub async fn create_profile(
    profiles_path: String,
    profile_name: String,
) -> Result<ProfileCommandResult, String> {
    let target = resolve_profile_target_dir(&profiles_path, &profile_name)?;
    if target.exists() {
        return Err(format!("Profile 已存在：{}", target.display()));
    }

    std::fs::create_dir(&target).map_err(|e| format!("创建 profile 目录失败：{e}"))?;
    Ok(build_profile_result(target))
}

#[tauri::command]
pub async fn copy_profile(
    profiles_path: String,
    source_profile_name: String,
    target_profile_name: String,
) -> Result<ProfileCommandResult, String> {
    let source = resolve_existing_profile_dir(&profiles_path, &source_profile_name)?;
    let target = resolve_profile_target_dir(&profiles_path, &target_profile_name)?;
    if source == target {
        return Err("目标 profile 不能与源 profile 相同".to_string());
    }
    if target.exists() {
        return Err(format!("目标 Profile 已存在：{}", target.display()));
    }

    copy_directory_recursive(&source, &target)?;
    Ok(build_profile_result(target))
}

#[tauri::command]
pub async fn rename_profile(
    profiles_path: String,
    source_profile_name: String,
    target_profile_name: String,
) -> Result<ProfileCommandResult, String> {
    let source = resolve_existing_profile_dir(&profiles_path, &source_profile_name)?;
    let target = resolve_profile_target_dir(&profiles_path, &target_profile_name)?;
    if source == target {
        return Err("目标 profile 不能与源 profile 相同".to_string());
    }
    if target.exists() {
        return Err(format!("目标 Profile 已存在：{}", target.display()));
    }

    std::fs::rename(&source, &target).map_err(|e| format!("重命名 profile 失败：{e}"))?;
    Ok(build_profile_result(target))
}

#[tauri::command]
pub async fn delete_profile(profiles_path: String, profile_name: String) -> Result<(), String> {
    if profile_name.trim() == "." {
        return Err("拒绝删除 Profiles 根目录".to_string());
    }
    let target = resolve_existing_profile_dir(&profiles_path, &profile_name)?;
    let root = canonicalize_profiles_root(&profiles_path)?;
    if target == root {
        return Err("拒绝删除 Profiles 根目录".to_string());
    }

    std::fs::remove_dir_all(&target).map_err(|e| format!("删除 profile 失败：{e}"))?;
    Ok(())
}

#[tauri::command]
pub async fn parse_mod_settings(
    app: AppHandle,
    file_path: String,
    profiles_path: String,
) -> Result<Vec<serde_json::Value>, String> {
    validate_modsettings_target(&profiles_path, &file_path)?;
    call_sidecar(
        &app,
        "parse_mod_settings",
        json!({ "file_path": file_path }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn write_mod_settings(
    app: AppHandle,
    file_path: String,
    profiles_path: String,
    mods: Vec<serde_json::Value>,
) -> Result<bool, String> {
    validate_modsettings_target(&profiles_path, &file_path)?;
    call_sidecar(
        &app,
        "write_mod_settings",
        json!({ "file_path": file_path, "profiles_path": profiles_path, "mods": mods }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn backup_mod_settings(file_path: String, profiles_path: String) -> Result<String, String> {
    let path = validate_modsettings_target(&profiles_path, &file_path)?;
    if !path.is_file() {
        return Err(format!("modsettings.lsx 不存在：{}", path.display()));
    }

    let backup_path = timestamped_backup_path_for_modsettings(&path)?;
    std::fs::copy(&path, &backup_path).map_err(|e| format!("备份 modsettings.lsx 失败：{e}"))?;
    Ok(backup_path.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn list_mod_settings_backups(
    file_path: String,
    profiles_path: String,
) -> Result<Vec<ModSettingsBackupInfo>, String> {
    let path = validate_modsettings_target(&profiles_path, &file_path)?;
    let profile_dir = path
        .parent()
        .ok_or_else(|| "modsettings.lsx 缺少父目录".to_string())?;
    let mut backups = Vec::new();

    for entry in std::fs::read_dir(profile_dir).map_err(|e| format!("读取备份目录失败：{e}"))? {
        let entry = entry.map_err(|e| format!("读取备份文件失败：{e}"))?;
        let backup_path = entry.path();
        if !is_modsettings_backup_file(&backup_path) {
            continue;
        }

        let metadata = entry
            .metadata()
            .map_err(|e| format!("读取备份文件信息失败：{e}"))?;
        let file_name = backup_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("modsettings.lsx.bak")
            .to_string();
        let modified = metadata
            .modified()
            .ok()
            .and_then(system_time_secs)
            .unwrap_or(0);
        let created_at = backup_timestamp_from_name(&file_name).unwrap_or(modified);

        backups.push(ModSettingsBackupInfo {
            file_name,
            file_path: backup_path.to_string_lossy().to_string(),
            created_at,
            size: metadata.len(),
        });
    }

    backups.sort_by(|a, b| b.created_at.cmp(&a.created_at).then_with(|| b.file_name.cmp(&a.file_name)));
    Ok(backups)
}

#[tauri::command]
pub async fn restore_mod_settings_backup(
    file_path: String,
    profiles_path: String,
    backup_path: Option<String>,
) -> Result<String, String> {
    let path = validate_modsettings_target(&profiles_path, &file_path)?;
    let backup_path = match backup_path {
        Some(backup_path) => validate_modsettings_backup_target(&path, &backup_path)?,
        None => latest_modsettings_backup_path(&path)?,
    };
    if !backup_path.is_file() {
        return Err(format!("备份文件不存在：{}", backup_path.display()));
    }

    if path.is_file() {
        let restore_safety = pre_restore_backup_path_for_modsettings(&path)?;
        std::fs::copy(&path, &restore_safety)
            .map_err(|e| format!("创建恢复前备份失败：{e}"))?;
    }
    std::fs::copy(&backup_path, &path).map_err(|e| format!("恢复 modsettings.lsx 失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

fn timestamped_backup_path_for_modsettings(path: &Path) -> Result<PathBuf, String> {
    if path
        .file_name()
        .and_then(|name| name.to_str())
        .map(|name| name.eq_ignore_ascii_case("modsettings.lsx"))
        != Some(true)
    {
        return Err("只能备份 profile 下的 modsettings.lsx".to_string());
    }

    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| format!("生成备份时间戳失败：{e}"))?
        .as_secs();
    let mut backup_path = path.with_file_name(format!("modsettings.lsx.{timestamp}.bak"));
    let mut suffix = 1;
    while backup_path.exists() {
        backup_path = path.with_file_name(format!("modsettings.lsx.{timestamp}-{suffix}.bak"));
        suffix += 1;
    }
    Ok(backup_path)
}

fn pre_restore_backup_path_for_modsettings(path: &Path) -> Result<PathBuf, String> {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|e| format!("生成恢复前备份时间戳失败：{e}"))?
        .as_secs();
    let mut backup_path = path.with_file_name(format!("modsettings.lsx.pre-restore.{timestamp}.bak"));
    let mut suffix = 1;
    while backup_path.exists() {
        backup_path = path.with_file_name(format!("modsettings.lsx.pre-restore.{timestamp}-{suffix}.bak"));
        suffix += 1;
    }
    Ok(backup_path)
}

fn latest_modsettings_backup_path(path: &Path) -> Result<PathBuf, String> {
    list_mod_settings_backups_blocking(path)?
        .into_iter()
        .next()
        .map(|backup| PathBuf::from(backup.file_path))
        .ok_or_else(|| "未找到 modsettings.lsx 备份".to_string())
}

fn validate_modsettings_backup_target(modsettings_path: &Path, backup_path: &str) -> Result<PathBuf, String> {
    let backup = Path::new(backup_path);
    let profile_dir = modsettings_path
        .parent()
        .ok_or_else(|| "modsettings.lsx 缺少父目录".to_string())?
        .canonicalize()
        .map_err(|e| format!("目标 profile 目录无效：{e}"))?;
    let canonical_backup = backup
        .canonicalize()
        .map_err(|e| format!("备份文件无效：{e}"))?;

    if canonical_backup.parent() != Some(profile_dir.as_path()) || !is_modsettings_backup_file(&canonical_backup) {
        return Err("只能恢复同一 profile 文件夹下的 modsettings.lsx 备份".to_string());
    }

    Ok(canonical_backup)
}

fn list_mod_settings_backups_blocking(path: &Path) -> Result<Vec<ModSettingsBackupInfo>, String> {
    let profile_dir = path
        .parent()
        .ok_or_else(|| "modsettings.lsx 缺少父目录".to_string())?;
    let mut backups = Vec::new();
    for entry in std::fs::read_dir(profile_dir).map_err(|e| format!("读取备份目录失败：{e}"))? {
        let entry = entry.map_err(|e| format!("读取备份文件失败：{e}"))?;
        let backup_path = entry.path();
        if !is_modsettings_backup_file(&backup_path) {
            continue;
        }
        let metadata = entry
            .metadata()
            .map_err(|e| format!("读取备份文件信息失败：{e}"))?;
        let file_name = backup_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("modsettings.lsx.bak")
            .to_string();
        let modified = metadata
            .modified()
            .ok()
            .and_then(system_time_secs)
            .unwrap_or(0);
        let created_at = backup_timestamp_from_name(&file_name).unwrap_or(modified);

        backups.push(ModSettingsBackupInfo {
            file_name,
            file_path: backup_path.to_string_lossy().to_string(),
            created_at,
            size: metadata.len(),
        });
    }

    backups.sort_by(|a, b| b.created_at.cmp(&a.created_at).then_with(|| b.file_name.cmp(&a.file_name)));
    Ok(backups)
}

fn is_modsettings_backup_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .map(|name| {
            let lower = name.to_ascii_lowercase();
            lower == "modsettings.lsx.bak"
                || (lower.starts_with("modsettings.lsx.") && lower.ends_with(".bak"))
        })
        == Some(true)
}

fn system_time_secs(value: SystemTime) -> Option<u64> {
    value.duration_since(UNIX_EPOCH).ok().map(|duration| duration.as_secs())
}

fn backup_timestamp_from_name(file_name: &str) -> Option<u64> {
    let lower = file_name.to_ascii_lowercase();
    let remainder = lower.strip_prefix("modsettings.lsx.")?.strip_suffix(".bak")?;
    let timestamp = remainder
        .strip_prefix("pre-restore.")
        .unwrap_or(remainder)
        .split('-')
        .next()?;
    timestamp.parse().ok()
}

fn validate_modsettings_target(profiles_path: &str, file_path: &str) -> Result<PathBuf, String> {
    let target = Path::new(file_path);
    if target
        .file_name()
        .and_then(|name| name.to_str())
        .map(|name| name.eq_ignore_ascii_case("modsettings.lsx"))
        != Some(true)
    {
        return Err("只能写入 profile 下的 modsettings.lsx".to_string());
    }

    let profiles_root = Path::new(profiles_path);
    let canonical_root = profiles_root
        .canonicalize()
        .map_err(|e| format!("Profiles 目录无效：{e}"))?;
    let target_parent = target
        .parent()
        .ok_or_else(|| "modsettings.lsx 缺少父目录".to_string())?;
    let canonical_parent = target_parent
        .canonicalize()
        .map_err(|e| format!("目标 profile 目录无效：{e}"))?;

    if !canonical_parent.starts_with(&canonical_root) || canonical_parent == canonical_root {
        return Err("modsettings.lsx 必须位于 Profiles 目录中的某个 profile 文件夹内".to_string());
    }

    Ok(canonical_parent.join("modsettings.lsx"))
}

fn build_profile_result(profile_dir: PathBuf) -> ProfileCommandResult {
    let name = profile_dir
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or("Unknown")
        .to_string();
    let mod_settings_path = path_to_string(&profile_dir.join("modsettings.lsx"));

    ProfileCommandResult {
        name,
        mod_settings_path,
    }
}

fn canonicalize_profiles_root(profiles_path: &str) -> Result<PathBuf, String> {
    Path::new(profiles_path)
        .canonicalize()
        .map_err(|e| format!("Profiles 目录无效：{e}"))
}

fn path_to_string(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn resolve_profile_name_component(profile_name: &str) -> Result<&OsStr, String> {
    let trimmed = profile_name.trim();
    if trimmed.is_empty() {
        return Err("Profile 名称不能为空".to_string());
    }

    let mut components = Path::new(trimmed).components();
    let component = components
        .next()
        .ok_or_else(|| "Profile 名称不能为空".to_string())?;
    if components.next().is_some() {
        return Err("Profile 必须位于 Profiles 目录中的某个 profile 文件夹内".to_string());
    }

    match component {
        std::path::Component::Normal(value) => Ok(value),
        _ => Err("Profile 必须位于 Profiles 目录中的某个 profile 文件夹内".to_string()),
    }
}

fn resolve_profile_target_dir(profiles_path: &str, profile_name: &str) -> Result<PathBuf, String> {
    let root = canonicalize_profiles_root(profiles_path)?;
    let name = resolve_profile_name_component(profile_name)?;
    Ok(root.join(name))
}

fn resolve_existing_profile_dir(profiles_path: &str, profile_name: &str) -> Result<PathBuf, String> {
    let target = resolve_profile_target_dir(profiles_path, profile_name)?;
    let canonical_target = target
        .canonicalize()
        .map_err(|e| format!("目标 profile 目录无效：{e}"))?;
    let root = canonicalize_profiles_root(profiles_path)?;

    if !canonical_target.starts_with(&root) || canonical_target == root {
        return Err("Profile 必须位于 Profiles 目录中的某个 profile 文件夹内".to_string());
    }
    if !canonical_target.is_dir() {
        return Err(format!("Profile 目录不存在：{}", target.display()));
    }

    Ok(canonical_target)
}

fn copy_directory_recursive(source: &Path, target: &Path) -> Result<(), String> {
    std::fs::create_dir(target).map_err(|e| format!("创建 profile 目录失败：{e}"))?;

    for entry in std::fs::read_dir(source).map_err(|e| format!("读取 profile 目录失败：{e}"))? {
        let entry = entry.map_err(|e| format!("读取 profile 条目失败：{e}"))?;
        let entry_path = entry.path();
        let target_path = target.join(entry.file_name());

        if entry.file_type().map_err(|e| format!("读取 profile 条目类型失败：{e}"))?.is_dir() {
            copy_directory_recursive(&entry_path, &target_path)?;
        } else {
            std::fs::copy(&entry_path, &target_path)
                .map_err(|e| format!("复制 profile 文件失败：{e}"))?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn save_load_order(order: LoadOrder, file_path: String) -> Result<(), String> {
    let path = validate_load_order_file_path(&file_path)?;
    if let Some(parent) = path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
    }
    let json = serde_json::to_string_pretty(&order).map_err(|e| e.to_string())?;
    std::fs::write(&path, json).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn load_load_order(file_path: String) -> Result<LoadOrder, String> {
    let path = validate_load_order_import_file_path(&file_path)?;
    let content = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let extension = path
        .extension()
        .and_then(|ext| ext.to_str())
        .unwrap_or_default()
        .to_ascii_lowercase();

    if extension == "json" {
        // Try to deserialize as the new format first
        if let Ok(order) = serde_json::from_str::<LoadOrder>(&content) {
            return Ok(order);
        }

        // Try to deserialize as legacy format: { "Order": [ { "UUID": "...", "Name": "..." }, ... ] }
        #[derive(Deserialize)]
        struct LegacyFormat {
            #[serde(rename = "Order")]
            order: Vec<LegacyEntry>,
        }

        #[derive(Deserialize)]
        struct LegacyEntry {
            #[serde(rename = "UUID")]
            uuid: String,
            #[serde(rename = "Name")]
            name: String,
        }

        if let Ok(legacy) = serde_json::from_str::<LegacyFormat>(&content) {
            // Convert legacy format to new format
            let file_name = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Imported Order")
                .to_string();

            return Ok(LoadOrder {
                name: file_name,
                file_path: Some(path.to_string_lossy().to_string()),
                order: legacy
                    .order
                    .into_iter()
                    .map(|e| LoadOrderEntry {
                        uuid: e.uuid,
                        name: e.name,
                        file_name: None,
                        folder: None,
                        version: None,
                        author: None,
                    })
                    .collect(),
                is_mod_settings: false,
            });
        }

        return Err("Failed to parse load order file. Unsupported format.".to_string());
    }

    if extension == "tsv" {
        return parse_tsv_load_order(&path, &content);
    }

    if extension == "txt" {
        return parse_text_load_order(&path, &content);
    }

    Err("Failed to parse load order file. Unsupported format.".to_string())
}

pub(crate) fn validate_load_order_file_path(file_path: &str) -> Result<PathBuf, String> {
    let path = Path::new(file_path);
    if path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("json"))
        != Some(true)
    {
        return Err("加载顺序文件必须是 .json".to_string());
    }
    if path.file_name().and_then(|name| name.to_str()).is_none() {
        return Err("加载顺序文件路径无效".to_string());
    }
    if path.exists() && path.is_dir() {
        return Err("加载顺序路径不能是文件夹".to_string());
    }
    Ok(path.to_path_buf())
}

fn validate_load_order_import_file_path(file_path: &str) -> Result<PathBuf, String> {
    let path = Path::new(file_path);
    if path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            ext.eq_ignore_ascii_case("json")
                || ext.eq_ignore_ascii_case("txt")
                || ext.eq_ignore_ascii_case("tsv")
        })
        != Some(true)
    {
        return Err("加载顺序文件必须是 .json、.txt 或 .tsv".to_string());
    }
    if path.file_name().and_then(|name| name.to_str()).is_none() {
        return Err("加载顺序文件路径无效".to_string());
    }
    if path.exists() && path.is_dir() {
        return Err("加载顺序路径不能是文件夹".to_string());
    }
    Ok(path.to_path_buf())
}

fn parse_tsv_load_order(path: &Path, content: &str) -> Result<LoadOrder, String> {
    let mut lines = content.lines();
    let header = lines
        .next()
        .ok_or_else(|| "TSV 加载顺序文件为空".to_string())?
        .split('\t')
        .map(str::trim)
        .collect::<Vec<_>>();

    let file_name_index = header
        .iter()
        .position(|value| value.eq_ignore_ascii_case("FileName"))
        .ok_or_else(|| "TSV 加载顺序缺少 FileName 列".to_string())?;
    let name_index = header.iter().position(|value| value.eq_ignore_ascii_case("Name"));
    let url_index = header.iter().position(|value| value.eq_ignore_ascii_case("URL"));

    let order = lines
        .filter(|line| !line.trim().is_empty())
        .filter_map(|line| {
            let columns = line.split('\t').collect::<Vec<_>>();
            let file_name = columns.get(file_name_index)?.trim();
            if file_name.is_empty() {
                return None;
            }

            let mut name = columns
                .get(name_index.unwrap_or(file_name_index))
                .map(|value| value.trim().to_string())
                .filter(|value| !value.is_empty())
                .unwrap_or_else(|| file_name.to_string());

            if let Some(index) = url_index {
                if let Some(url) = columns.get(index).map(|value| value.trim()).filter(|value| !value.is_empty()) {
                    name = format!("{name} {url}");
                }
            }

            Some(LoadOrderEntry {
                uuid: String::new(),
                name,
                file_name: Some(Path::new(file_name).file_name()?.to_string_lossy().to_string()),
                folder: None,
                version: None,
                author: None,
            })
        })
        .collect::<Vec<_>>();

    Ok(build_non_json_load_order(path, order))
}

fn parse_text_load_order(path: &Path, content: &str) -> Result<LoadOrder, String> {
    let order = content
        .lines()
        .filter(|line| !line.trim().is_empty())
        .filter_map(parse_text_line_to_entry)
        .collect::<Vec<_>>();

    Ok(build_non_json_load_order(path, order))
}

fn parse_text_line_to_entry(line: &str) -> Option<LoadOrderEntry> {
    let start = line.rfind('(')?;
    let end = line[start..].find(')')? + start;
    let file_name = line.get(start + 1..end)?.trim();
    if !file_name.to_ascii_lowercase().ends_with(".pak") {
        return None;
    }

    Some(LoadOrderEntry {
        uuid: String::new(),
        name: Path::new(file_name).file_name()?.to_string_lossy().to_string(),
        file_name: Some(Path::new(file_name).file_name()?.to_string_lossy().to_string()),
        folder: None,
        version: None,
        author: None,
    })
}

fn build_non_json_load_order(path: &Path, order: Vec<LoadOrderEntry>) -> LoadOrder {
    let file_name = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("Imported Order")
        .to_string();

    LoadOrder {
        name: file_name,
        file_path: Some(path.to_string_lossy().to_string()),
        order,
        is_mod_settings: false,
    }
}

pub(crate) fn validate_load_order_file_path_in_dir(
    file_path: &str,
    orders_dir: &str,
) -> Result<PathBuf, String> {
    let path = validate_load_order_file_path(file_path)?;
    let orders_dir = orders_dir.trim();
    if orders_dir.is_empty() {
        return Err("未配置加载顺序目录".to_string());
    }

    let root = Path::new(orders_dir)
        .canonicalize()
        .map_err(|e| format!("加载顺序目录无效：{e}"))?;

    let canonical_path = if path.exists() {
        path.canonicalize()
            .map_err(|e| format!("加载顺序文件路径无效：{e}"))?
    } else {
        let parent = path
            .parent()
            .ok_or_else(|| "加载顺序文件缺少父目录".to_string())?;
        let canonical_parent = parent
            .canonicalize()
            .map_err(|e| format!("加载顺序文件父目录无效：{e}"))?;
        canonical_parent.join(
            path.file_name()
                .ok_or_else(|| "加载顺序文件路径无效".to_string())?,
        )
    };

    if !canonical_path.starts_with(&root) {
        return Err("加载顺序文件必须位于配置的加载顺序目录内".to_string());
    }

    Ok(path)
}

#[tauri::command]
pub async fn import_order_from_save(
    app: AppHandle,
    save_file_path: String,
) -> Result<Vec<serde_json::Value>, String> {
    call_sidecar(
        &app,
        "parse_save_order",
        json!({ "save_file_path": save_file_path }),
    )
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn rename_save(
    app: AppHandle,
    save_file_path: String,
    output_path: String,
) -> Result<String, String> {
    let save_path = validate_save_file_path(&save_file_path, true)?;
    let output_path = validate_save_file_path(&output_path, false)?;
    if save_path == output_path {
        return Err("新存档路径不能与原存档相同".to_string());
    }

    call_sidecar(
        &app,
        "rename_save",
        json!({
            "save_file_path": save_path.to_string_lossy().to_string(),
            "output_path": output_path.to_string_lossy().to_string(),
        }),
    )
    .await
    .map_err(|e| e.to_string())
}

fn validate_save_file_path(file_path: &str, must_exist: bool) -> Result<PathBuf, String> {
    let path = Path::new(file_path.trim());
    if path
        .extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| ext.eq_ignore_ascii_case("lsv"))
        != Some(true)
    {
        return Err("存档文件必须是 .lsv".to_string());
    }
    if path.file_name().and_then(|name| name.to_str()).is_none() {
        return Err("存档文件路径无效".to_string());
    }
    if must_exist && !path.is_file() {
        return Err(format!("存档文件不存在：{}", path.display()));
    }
    if !must_exist && path.exists() && path.is_dir() {
        return Err("新存档路径不能是文件夹".to_string());
    }

    Ok(path.to_path_buf())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn validates_modsettings_path_inside_profiles_root() {
        let root = unique_temp_dir("bg3mm-profiles");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        let target = profile.join("modsettings.lsx");

        let result = validate_modsettings_target(&root.to_string_lossy(), &target.to_string_lossy());

        assert!(result.is_ok());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn rejects_modsettings_path_outside_profiles_root() {
        let root = unique_temp_dir("bg3mm-profiles");
        let outside = unique_temp_dir("bg3mm-outside");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        let target = outside.join("modsettings.lsx");

        let result = validate_modsettings_target(&root.to_string_lossy(), &target.to_string_lossy());

        assert!(result.unwrap_err().contains("Profiles"));
        std::fs::remove_dir_all(root).unwrap();
        std::fs::remove_dir_all(outside).unwrap();
    }

    #[test]
    fn rejects_non_modsettings_file_name() {
        let root = unique_temp_dir("bg3mm-profiles");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        let target = profile.join("settings.json");

        let result = validate_modsettings_target(&root.to_string_lossy(), &target.to_string_lossy());

        assert!(result.unwrap_err().contains("modsettings.lsx"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn save_load_order_creates_parent_directory() {
        let root = unique_temp_dir("bg3mm-orders");
        let file_path = root.join("nested").join("Example.json");
        let order = LoadOrder {
            name: "Example".to_string(),
            file_path: Some(file_path.to_string_lossy().to_string()),
            order: vec![],
            is_mod_settings: false,
        };

        save_load_order(order, file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        assert!(file_path.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn backup_mod_settings_creates_timestamped_bak_next_to_profile_file() {
        let root = unique_temp_dir("bg3mm-profile-backup");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        let modsettings = profile.join("modsettings.lsx");
        std::fs::write(&modsettings, "<save>current</save>").unwrap();

        let backup = backup_mod_settings(
            modsettings.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
        )
        .await
        .unwrap();

        assert!(backup.contains("modsettings.lsx."));
        assert!(backup.ends_with(".bak"));
        assert_eq!(std::fs::read_to_string(backup).unwrap(), "<save>current</save>");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn list_mod_settings_backups_returns_profile_backups_newest_first() {
        let root = unique_temp_dir("bg3mm-profile-list-backups");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        let modsettings = profile.join("modsettings.lsx");
        std::fs::write(&modsettings, "<save>current</save>").unwrap();
        std::fs::write(profile.join("modsettings.lsx.100.bak"), "<save>older</save>").unwrap();
        std::fs::write(profile.join("modsettings.lsx.200.bak"), "<save>newer</save>").unwrap();
        std::fs::write(profile.join("unrelated.bak"), "<save>ignored</save>").unwrap();

        let backups = list_mod_settings_backups(
            modsettings.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
        )
        .await
        .unwrap();

        assert_eq!(backups.len(), 2);
        assert_eq!(backups[0].file_name, "modsettings.lsx.200.bak");
        assert_eq!(backups[1].file_name, "modsettings.lsx.100.bak");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn restore_mod_settings_backup_restores_selected_bak_and_preserves_current_copy() {
        let root = unique_temp_dir("bg3mm-profile-restore");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        let modsettings = profile.join("modsettings.lsx");
        let backup = profile.join("modsettings.lsx.200.bak");
        let other_backup = profile.join("modsettings.lsx.100.bak");
        std::fs::write(&modsettings, "<save>current</save>").unwrap();
        std::fs::write(&backup, "<save>backup</save>").unwrap();
        std::fs::write(&other_backup, "<save>older</save>").unwrap();

        restore_mod_settings_backup(
            modsettings.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
            Some(backup.to_string_lossy().to_string()),
        )
        .await
        .unwrap();

        assert_eq!(std::fs::read_to_string(&modsettings).unwrap(), "<save>backup</save>");
        let backups = list_mod_settings_backups(
            modsettings.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
        )
        .await
        .unwrap();
        let pre_restore = backups
            .iter()
            .find(|backup| backup.file_name.starts_with("modsettings.lsx.pre-restore."))
            .expect("pre-restore backup should be listed");
        assert_eq!(std::fs::read_to_string(&pre_restore.file_path).unwrap(), "<save>current</save>");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn restore_mod_settings_backup_rejects_backup_outside_profile() {
        let root = unique_temp_dir("bg3mm-profile-restore-reject");
        let outside = unique_temp_dir("bg3mm-profile-restore-outside");
        let profile = root.join("Public");
        std::fs::create_dir_all(&profile).unwrap();
        std::fs::create_dir_all(&outside).unwrap();
        let modsettings = profile.join("modsettings.lsx");
        let outside_backup = outside.join("modsettings.lsx.200.bak");
        std::fs::write(&modsettings, "<save>current</save>").unwrap();
        std::fs::write(&outside_backup, "<save>backup</save>").unwrap();

        let result = restore_mod_settings_backup(
            modsettings.to_string_lossy().to_string(),
            root.to_string_lossy().to_string(),
            Some(outside_backup.to_string_lossy().to_string()),
        )
        .await;

        assert!(result.unwrap_err().contains("同一 profile"));
        std::fs::remove_dir_all(root).unwrap();
        std::fs::remove_dir_all(outside).unwrap();
    }

    #[tokio::test]
    async fn create_profile_creates_profile_directory_and_modsettings_path() {
        let root = unique_temp_dir("bg3mm-profile-create");
        std::fs::create_dir_all(&root).unwrap();

        let created = create_profile(root.to_string_lossy().to_string(), "Public".to_string())
            .await
            .unwrap();

        assert_eq!(created.name, "Public");
        assert_eq!(created.mod_settings_path, root.join("Public").join("modsettings.lsx").to_string_lossy());
        assert!(root.join("Public").is_dir());
        assert!(!root.join("Public").join("modsettings.lsx").exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn copy_profile_duplicates_entire_directory_and_returns_new_modsettings_path() {
        let root = unique_temp_dir("bg3mm-profile-copy");
        let source = root.join("Public");
        std::fs::create_dir_all(source.join("Nested")).unwrap();
        std::fs::write(source.join("modsettings.lsx"), "<save>source</save>").unwrap();
        std::fs::write(source.join("Nested").join("notes.txt"), "hello").unwrap();

        let copied = copy_profile(
            root.to_string_lossy().to_string(),
            "Public".to_string(),
            "Public Copy".to_string(),
        )
        .await
        .unwrap();

        assert_eq!(copied.name, "Public Copy");
        assert_eq!(
            copied.mod_settings_path,
            root.join("Public Copy").join("modsettings.lsx").to_string_lossy()
        );
        assert_eq!(
            std::fs::read_to_string(root.join("Public Copy").join("modsettings.lsx")).unwrap(),
            "<save>source</save>"
        );
        assert_eq!(
            std::fs::read_to_string(root.join("Public Copy").join("Nested").join("notes.txt")).unwrap(),
            "hello"
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn rename_profile_moves_directory_and_returns_updated_modsettings_path() {
        let root = unique_temp_dir("bg3mm-profile-rename");
        let source = root.join("Public");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("modsettings.lsx"), "<save>current</save>").unwrap();

        let renamed = rename_profile(
            root.to_string_lossy().to_string(),
            "Public".to_string(),
            "Renamed".to_string(),
        )
        .await
        .unwrap();

        assert_eq!(renamed.name, "Renamed");
        assert_eq!(
            renamed.mod_settings_path,
            root.join("Renamed").join("modsettings.lsx").to_string_lossy()
        );
        assert!(!root.join("Public").exists());
        assert_eq!(
            std::fs::read_to_string(root.join("Renamed").join("modsettings.lsx")).unwrap(),
            "<save>current</save>"
        );
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn delete_profile_removes_profile_directory_but_rejects_profiles_root() {
        let root = unique_temp_dir("bg3mm-profile-delete");
        let source = root.join("Public");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("modsettings.lsx"), "<save>current</save>").unwrap();

        delete_profile(root.to_string_lossy().to_string(), "Public".to_string())
            .await
            .unwrap();
        assert!(!source.exists());

        let result = delete_profile(root.to_string_lossy().to_string(), ".".to_string()).await;
        assert!(result.unwrap_err().contains("根目录"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn profile_lifecycle_rejects_names_that_escape_profiles_root() {
        let root = unique_temp_dir("bg3mm-profile-escape");
        let source = root.join("Public");
        std::fs::create_dir_all(&source).unwrap();
        std::fs::write(source.join("modsettings.lsx"), "<save>current</save>").unwrap();

        let create_result = create_profile(root.to_string_lossy().to_string(), "..\\Escape".to_string()).await;
        assert!(create_result.unwrap_err().contains("Profiles"));

        let copy_result = copy_profile(
            root.to_string_lossy().to_string(),
            "Public".to_string(),
            "..\\Escape".to_string(),
        )
        .await;
        assert!(copy_result.unwrap_err().contains("Profiles"));

        let rename_result = rename_profile(
            root.to_string_lossy().to_string(),
            "Public".to_string(),
            "..\\Escape".to_string(),
        )
        .await;
        assert!(rename_result.unwrap_err().contains("Profiles"));

        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn load_order_round_trips_shareable_mod_metadata() {
        let root = unique_temp_dir("bg3mm-orders-metadata");
        let file_path = root.join("Example.json");
        let order = LoadOrder {
            name: "Example".to_string(),
            file_path: Some(file_path.to_string_lossy().to_string()),
            order: vec![LoadOrderEntry {
                uuid: "example-uuid".to_string(),
                name: "Example Mod".to_string(),
                file_name: Some("Example.pak".to_string()),
                folder: Some("ExampleFolder".to_string()),
                version: Some("36028797018963968".to_string()),
                author: Some("Example Author".to_string()),
            }],
            is_mod_settings: false,
        };

        save_load_order(order, file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        let loaded = load_load_order(file_path.to_string_lossy().to_string())
            .await
            .unwrap();

        let entry = &loaded.order[0];
        assert_eq!(entry.file_name.as_deref(), Some("Example.pak"));
        assert_eq!(entry.folder.as_deref(), Some("ExampleFolder"));
        assert_eq!(entry.version.as_deref(), Some("36028797018963968"));
        assert_eq!(entry.author.as_deref(), Some("Example Author"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn load_order_accepts_frontend_camel_case_json() {
        let content = r#"{
          "name": "Frontend Order",
          "filePath": "C:\\Orders\\Frontend.json",
          "isModSettings": false,
          "order": [{
            "uuid": "example-uuid",
            "name": "Example Mod",
            "fileName": "Example.pak",
            "folder": "ExampleFolder",
            "version": "1",
            "author": "Example Author"
          }]
        }"#;

        let order = serde_json::from_str::<LoadOrder>(content).unwrap();

        assert_eq!(order.file_path.as_deref(), Some("C:\\Orders\\Frontend.json"));
        assert!(!order.is_mod_settings);
        assert_eq!(order.order[0].file_name.as_deref(), Some("Example.pak"));
        assert_eq!(order.order[0].author.as_deref(), Some("Example Author"));
    }

    #[test]
    fn load_order_accepts_previous_snake_case_json() {
        let content = r#"{
          "name": "Old Order",
          "file_path": "C:\\Orders\\Old.json",
          "is_mod_settings": false,
          "order": [{
            "uuid": "example-uuid",
            "name": "Example Mod"
          }]
        }"#;

        let order = serde_json::from_str::<LoadOrder>(content).unwrap();

        assert_eq!(order.file_path.as_deref(), Some("C:\\Orders\\Old.json"));
        assert!(!order.is_mod_settings);
        assert_eq!(order.order[0].uuid, "example-uuid");
        assert_eq!(order.order[0].file_name, None);
    }

    #[tokio::test]
    async fn save_load_order_rejects_non_json_extension() {
        let root = unique_temp_dir("bg3mm-orders-bad-extension");
        let file_path = root.join("Example.txt");
        let order = LoadOrder {
            name: "Example".to_string(),
            file_path: Some(file_path.to_string_lossy().to_string()),
            order: vec![],
            is_mod_settings: false,
        };

        let result = save_load_order(order, file_path.to_string_lossy().to_string()).await;

        assert!(result.unwrap_err().contains(".json"));
    }

    #[tokio::test]
    async fn load_load_order_supports_tsv_spreadsheet_format() {
        let root = unique_temp_dir("bg3mm-orders-tsv");
        let file_path = root.join("Example.tsv");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(
            &file_path,
            "Index\tName\tAuthor\tFileName\tTags\tDependencies\tURL\n1\tExample Mod\tAuthor\tExample.pak\tTagA\tDep1\thttps://example.test/mod"
        ).unwrap();

        let loaded = load_load_order(file_path.to_string_lossy().to_string()).await.unwrap();

        assert_eq!(loaded.name, "Example");
        assert_eq!(loaded.order.len(), 1);
        assert_eq!(loaded.order[0].name, "Example Mod https://example.test/mod");
        assert_eq!(loaded.order[0].file_name.as_deref(), Some("Example.pak"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[tokio::test]
    async fn load_load_order_supports_text_export_format() {
        let root = unique_temp_dir("bg3mm-orders-txt");
        let file_path = root.join("Example.txt");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(
            &file_path,
            "1. Example Mod (Example.pak) https://steamcommunity.com/sharedfiles/filedetails/?id=12345"
        ).unwrap();

        let loaded = load_load_order(file_path.to_string_lossy().to_string()).await.unwrap();

        assert_eq!(loaded.name, "Example");
        assert_eq!(loaded.order.len(), 1);
        assert_eq!(loaded.order[0].name, "Example.pak");
        assert_eq!(loaded.order[0].file_name.as_deref(), Some("Example.pak"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn load_order_file_path_rejects_directory() {
        let root = unique_temp_dir("bg3mm-orders-dir");
        std::fs::create_dir_all(&root).unwrap();

        let result = validate_load_order_file_path(&root.to_string_lossy());

        assert!(result.is_err());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn load_order_file_path_rejects_path_outside_orders_dir() {
        let root = unique_temp_dir("bg3mm-orders-root");
        let orders_dir = root.join("Orders");
        let outside_dir = root.join("Outside");
        std::fs::create_dir_all(&orders_dir).unwrap();
        std::fs::create_dir_all(&outside_dir).unwrap();
        let outside_file = outside_dir.join("Example.json");

        let result = validate_load_order_file_path_in_dir(
            &outside_file.to_string_lossy(),
            &orders_dir.to_string_lossy(),
        );

        assert!(result.unwrap_err().contains("加载顺序目录"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn save_file_path_requires_lsv_extension() {
        let result = validate_save_file_path("C:\\Saves\\Example.zip", false);

        assert!(result.unwrap_err().contains(".lsv"));
    }

    fn unique_temp_dir(prefix: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("{prefix}-{stamp}"))
    }
}
