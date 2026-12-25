use crate::services::{app_resources, file_system, http_client::shared_http_client, mod_watcher::{self, ModWatcherState}, pe_version, registry, tray};
use sha2::{Digest, Sha256};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs::File;
use std::io::{Cursor, Read};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const BG3SE_LATEST_RELEASE_URL: &str = "https://api.github.com/repos/Norbyte/bg3se/releases/latest";
const BG3SE_EXTENDER_MANIFEST_URL: &str = "https://bg3se-updates.norbyte.dev/Channels/{0}/Manifest.json";
const EXTENDER_SETTINGS_FILE: &str = "ScriptExtenderSettings.json";
const EXTENDER_UPDATER_CONFIG_FILE: &str = "ScriptExtenderUpdaterConfig.json";
const EXTENDER_DLL_FILE: &str = "DWrite.dll";

#[tauri::command]
pub fn auto_detect_paths(documents_folder_path_override: Option<String>) -> serde_json::Value {
    let (game_path, steam_path) = registry::auto_detect_game_paths();
    let pathways = app_resources::default_pathways();
    let override_path = documents_folder_path_override.as_deref();
    let mods_path = file_system::get_mods_path(override_path);
    let profiles_path = file_system::get_profiles_path(override_path);
    let game_data_path = game_path.as_deref().map(|path| {
        Path::new(path)
            .join(&pathways.game_data_folder)
            .to_string_lossy()
            .to_string()
    });
    let game_executable_path = game_path.as_deref().map(|path| {
        Path::new(path)
            .join(&pathways.steam.exe_path)
            .to_string_lossy()
            .to_string()
    });
    serde_json::json!({
        "gamePath": game_path,
        "gameDataPath": game_data_path,
        "gameExecutablePath": game_executable_path,
        "steamPath": steam_path,
        "modsPath": mods_path,
        "profilesPath": profiles_path,
    })
}

#[tauri::command]
pub fn get_app_config() -> app_resources::AppResources {
    app_resources::app_resources()
}

#[tauri::command]
pub fn open_url(url: String) -> Result<(), String> {
    validate_external_url(&url)?;
    tauri_plugin_opener::open_url(&url, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_folder(folder_path: String) -> Result<(), String> {
    let path = Path::new(folder_path.trim());
    if !path.exists() {
        return Err(format!("文件夹不存在：{}", path.display()));
    }
    if !path.is_dir() {
        return Err(format!("路径不是文件夹：{}", path.display()));
    }
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn open_file(file_path: String) -> Result<(), String> {
    let path = Path::new(file_path.trim());
    if !path.exists() {
        return Err(format!("文件不存在：{}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("路径不是文件：{}", path.display()));
    }
    tauri_plugin_opener::open_path(path, None::<&str>).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reveal_file(file_path: String) -> Result<(), String> {
    let path = Path::new(file_path.trim());
    if !path.exists() {
        return Err(format!("文件不存在：{}", path.display()));
    }
    if !path.is_file() {
        return Err(format!("路径不是文件：{}", path.display()));
    }
    tauri_plugin_opener::reveal_item_in_dir(path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_mod_crash_sanity_check(app_data_game_folder: String) -> Result<bool, String> {
    let game_folder = Path::new(app_data_game_folder.trim());
    let file_name = game_folder
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| "AppData 游戏目录无效".to_string())?;
    if !file_name.eq_ignore_ascii_case("Baldur's Gate 3") {
        return Err("只能清理 Baldur's Gate 3 AppData 目录中的 ModCrashSanityCheck".to_string());
    }

    let target = game_folder.join("ModCrashSanityCheck");
    if !target.exists() {
        return Ok(false);
    }
    if !target.is_dir() {
        return Err(format!("ModCrashSanityCheck 不是文件夹：{}", target.display()));
    }
    std::fs::remove_dir_all(&target)
        .map_err(|e| format!("删除 {} 失败: {e}", target.display()))?;
    Ok(true)
}

#[tauri::command]
pub fn update_launcher_preferences(
    app_data_larian_folder: String,
    enable_telemetry: bool,
    enable_mod_warnings: bool,
    force: bool,
) -> Result<bool, String> {
    let settings_path = launcher_preferences_path(&app_data_larian_folder)?;
    if !settings_path.exists() {
        return Ok(false);
    }

    let content = std::fs::read_to_string(&settings_path)
        .map_err(|e| format!("读取 Launcher preferences 失败: {e}"))?;
    let mut preferences: Value = serde_json::from_str(&content)
        .map_err(|e| format!("解析 Launcher preferences 失败: {e}"))?;
    patch_launcher_preferences(&mut preferences, enable_telemetry, enable_mod_warnings, force)?;
    write_pretty_json(&settings_path, preferences)?;
    Ok(true)
}

fn launcher_preferences_path(app_data_larian_folder: &str) -> Result<PathBuf, String> {
    let root = Path::new(app_data_larian_folder.trim());
    let file_name = root
        .file_name()
        .and_then(|name| name.to_str())
        .ok_or_else(|| "Larian Studios AppData 目录无效".to_string())?;
    if !file_name.eq_ignore_ascii_case("Larian Studios") {
        return Err("只能更新 Larian Studios AppData 目录中的 Launcher preferences".to_string());
    }
    Ok(root.join("Launcher").join("Settings").join("preferences.json"))
}

fn patch_launcher_preferences(
    preferences: &mut Value,
    enable_telemetry: bool,
    enable_mod_warnings: bool,
    force: bool,
) -> Result<(), String> {
    let Some(settings) = preferences.as_object_mut() else {
        return Err("Launcher preferences 必须是 JSON 对象".to_string());
    };

    settings.insert("SendStats".to_string(), Value::Bool(enable_telemetry));
    if force || !enable_mod_warnings {
        settings.insert(
            "ModsWarningShown".to_string(),
            Value::Bool(!enable_mod_warnings),
        );
        settings.insert(
            "DataWarningShown".to_string(),
            Value::Bool(!enable_mod_warnings),
        );
        settings.insert(
            "DisplayFilesValidationMsg".to_string(),
            Value::Bool(enable_mod_warnings),
        );
        settings.insert(
            "DisplayModsDetectedMsg".to_string(),
            Value::Bool(enable_mod_warnings),
        );
    }
    Ok(())
}

#[tauri::command]
pub fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
pub fn get_default_load_order_path(app: AppHandle) -> Result<String, String> {
    let path = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("Orders");
    std::fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    Ok(path_to_string(&path))
}

#[tauri::command]
pub fn get_workshop_path() -> Result<String, String> {
    let steam_path = registry::find_steam_path().ok_or_else(|| "未检测到 Steam 安装路径".to_string())?;
    registry::get_bg3_workshop_path(&steam_path)
        .ok_or_else(|| "无法解析 BG3 Steam Workshop 路径".to_string())
}

#[tauri::command]
pub fn get_executable_version(executable_path: String) -> Result<String, String> {
    let path = Path::new(executable_path.trim());
    pe_version::read_pe_file_version(path)
}

#[tauri::command]
pub async fn compute_file_sha256(file_path: String) -> Result<String, String> {
    tokio::task::spawn_blocking(move || {
        let path = Path::new(file_path.trim());
        if !path.exists() || !path.is_file() {
            return Err(format!("文件不存在：{}", path.display()));
        }
        let mut file = File::open(path).map_err(|e| format!("打开文件失败: {e}"))?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 64 * 1024];
        loop {
            let n = file.read(&mut buffer).map_err(|e| format!("读取文件失败: {e}"))?;
            if n == 0 {
                break;
            }
            hasher.update(&buffer[..n]);
        }
        Ok(hex::encode(hasher.finalize()))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn watch_mods_directory(
    app: AppHandle,
    state: tauri::State<'_, ModWatcherState>,
    mods_path: String,
) -> Result<bool, String> {
    mod_watcher::start_watching_mods_dir(&state, app, &mods_path)
}

#[tauri::command]
pub fn unwatch_mods_directory(state: tauri::State<'_, ModWatcherState>) -> Result<(), String> {
    mod_watcher::stop_watching_mods_dir(&state);
    Ok(())
}

#[tauri::command]
pub fn clear_app_cache(app: AppHandle) -> Result<u64, String> {
    let cache_dir = app.path().app_cache_dir().map_err(|e| e.to_string())?;

    if !cache_dir.exists() {
        return Ok(0);
    }

    let removed = remove_dir_contents(&cache_dir).map_err(|e| e.to_string())?;
    Ok(removed)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptExtenderInstallStatus {
    pub installed: bool,
    pub bin_path: Option<String>,
    pub installed_path: Option<String>,
    pub detected_files: Vec<String>,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptExtenderInstallResult {
    pub installed: bool,
    pub bin_path: String,
    pub installed_path: String,
    pub release_tag: String,
    pub asset_name: String,
    pub message: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptExtenderUpdateVersionInfo {
    pub build_date: i64,
    pub digest: String,
    pub min_game_version: String,
    pub notice: String,
    pub url: String,
    pub version: String,
    pub signature: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptExtenderUpdateManifestInfo {
    pub manifest_minor_version: i64,
    pub manifest_version: i64,
    pub no_matching_version_notice: String,
    pub versions: Vec<ScriptExtenderUpdateVersionInfo>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptExtenderConfigExportResult {
    pub settings_path: String,
    pub updater_config_path: String,
    pub message: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsRequest {
    pub game_data_path: String,
    pub game_executable_path: String,
    pub mods_path: String,
    pub profiles_path: String,
    pub load_order_path: String,
    pub extender_log_directory: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum DiagnosticStatus {
    Pass,
    Warning,
    Error,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticItem {
    pub id: String,
    pub label: String,
    pub status: DiagnosticStatus,
    pub message: String,
    pub path: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticsReport {
    pub status: DiagnosticStatus,
    pub generated_at: String,
    pub items: Vec<DiagnosticItem>,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    assets: Vec<GithubReleaseAsset>,
}

#[derive(Debug, Clone, Deserialize)]
struct GithubReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptExtenderUpdateData {
    manifest_minor_version: Option<i64>,
    manifest_version: Option<i64>,
    no_matching_version_notice: Option<String>,
    resources: Vec<ScriptExtenderUpdateResource>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptExtenderUpdateResource {
    versions: Vec<ScriptExtenderUpdateVersion>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ScriptExtenderUpdateVersion {
    build_date: i64,
    digest: Option<String>,
    min_game_version: Option<String>,
    notice: Option<String>,
    url: Option<String>,
    version: Option<String>,
    signature: Option<String>,
}

#[tauri::command]
pub async fn fetch_script_extender_updates(
    update_channel: String,
    custom_manifest_url: Option<String>,
) -> Result<ScriptExtenderUpdateManifestInfo, String> {
    let channel = update_channel.trim();
    if channel.is_empty() {
        return Err("更新频道不能为空".to_string());
    }

    let url = custom_manifest_url
        .as_deref()
        .map(str::trim)
        .filter(|u| !u.is_empty())
        .map(|u| u.replacen("{0}", channel, 1))
        .unwrap_or_else(|| BG3SE_EXTENDER_MANIFEST_URL.replacen("{0}", channel, 1));
    let text = shared_http_client()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("读取 Script Extender manifest 失败: {e}"))?
        .error_for_status()
        .map_err(|e| format!("Script Extender manifest 请求失败: {e}"))?
        .text()
        .await
        .map_err(|e| format!("读取 Script Extender manifest 内容失败: {e}"))?;

    let data: ScriptExtenderUpdateData = serde_json::from_str(&text)
        .map_err(|e| format!("解析 Script Extender manifest 失败: {e}"))?;
    let versions = data
        .resources
        .into_iter()
        .flat_map(|resource| resource.versions.into_iter())
        .map(|version| ScriptExtenderUpdateVersionInfo {
            build_date: version.build_date,
            digest: version.digest.unwrap_or_default(),
            min_game_version: version.min_game_version.unwrap_or_default(),
            notice: version.notice.unwrap_or_default(),
            url: version.url.unwrap_or_default(),
            version: version.version.unwrap_or_default(),
            signature: version.signature.unwrap_or_default(),
        })
        .collect::<Vec<_>>();

    Ok(ScriptExtenderUpdateManifestInfo {
        manifest_minor_version: data.manifest_minor_version.unwrap_or_default(),
        manifest_version: data.manifest_version.unwrap_or_default(),
        no_matching_version_notice: data.no_matching_version_notice.unwrap_or_default(),
        versions,
    })
}

#[tauri::command]
pub async fn check_script_extender_installation(
    game_executable_path: String,
    game_data_path: Option<String>,
) -> Result<ScriptExtenderInstallStatus, String> {
    let bin_path = match resolve_bg3_bin_path(&game_executable_path, game_data_path.as_deref()) {
        Ok(path) => path,
        Err(message) => {
            return Ok(ScriptExtenderInstallStatus {
                installed: false,
                bin_path: None,
                installed_path: None,
                detected_files: Vec::new(),
                message,
            });
        }
    };

    let detected = detect_extender_files(&bin_path);
    let installed_path = detected
        .iter()
        .find(|path| {
            path.file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.eq_ignore_ascii_case(EXTENDER_DLL_FILE))
        })
        .or_else(|| detected.first())
        .map(path_to_string);
    let installed = installed_path.is_some();
    let detected_files = detected.iter().map(path_to_string).collect::<Vec<_>>();

    Ok(ScriptExtenderInstallStatus {
        installed,
        bin_path: Some(path_to_string(&bin_path)),
        installed_path,
        detected_files,
        message: if installed {
            "已检测到 Script Extender 文件".to_string()
        } else {
            "未在游戏 bin 目录中检测到 Script Extender".to_string()
        },
    })
}

#[tauri::command]
pub async fn install_script_extender(
    game_executable_path: String,
    game_data_path: Option<String>,
) -> Result<ScriptExtenderInstallResult, String> {
    let bin_path = resolve_existing_bg3_bin_path(&game_executable_path, game_data_path.as_deref())?;
    let client = reqwest::Client::builder()
        .user_agent("BG3ModManager/3.0 script-extender-installer")
        .build()
        .map_err(|e| format!("创建下载客户端失败: {e}"))?;

    let release = client
        .get(BG3SE_LATEST_RELEASE_URL)
        .send()
        .await
        .map_err(|e| format!("读取 GitHub 最新 release 失败: {e}"))?
        .error_for_status()
        .map_err(|e| format!("GitHub release 请求失败: {e}"))?
        .json::<GithubRelease>()
        .await
        .map_err(|e| format!("解析 GitHub release JSON 失败: {e}"))?;

    let asset = select_script_extender_asset(&release.assets).ok_or_else(|| {
        "未能在 Norbyte/bg3se 最新 release 中找到可安装的 Script Extender asset".to_string()
    })?;

    let bytes = client
        .get(&asset.browser_download_url)
        .send()
        .await
        .map_err(|e| format!("下载 {} 失败: {e}", asset.name))?
        .error_for_status()
        .map_err(|e| format!("下载 {} 返回错误: {e}", asset.name))?
        .bytes()
        .await
        .map_err(|e| format!("读取 {} 内容失败: {e}", asset.name))?;

    let installed_path = if asset.name.to_ascii_lowercase().ends_with(".zip") {
        install_extender_from_zip(&bytes, &bin_path)?
    } else if asset.name.eq_ignore_ascii_case(EXTENDER_DLL_FILE)
        || asset.name.to_ascii_lowercase().ends_with(".dll")
    {
        let target = bin_path.join(EXTENDER_DLL_FILE);
        std::fs::write(&target, &bytes)
            .map_err(|e| format!("写入 Script Extender DLL 到 {} 失败: {e}", target.display()))?;
        target
    } else {
        return Err(format!(
            "不支持的 Script Extender asset 类型: {}",
            asset.name
        ));
    };

    Ok(ScriptExtenderInstallResult {
        installed: true,
        bin_path: path_to_string(&bin_path),
        installed_path: path_to_string(&installed_path),
        release_tag: release.tag_name,
        asset_name: asset.name,
        message: "Script Extender 已安装/更新到游戏 bin 目录".to_string(),
    })
}

#[tauri::command]
pub fn export_script_extender_config(
    game_executable_path: String,
    game_data_path: Option<String>,
    profile_path: Option<String>,
    extender_settings: Value,
    updater_settings: Value,
) -> Result<ScriptExtenderConfigExportResult, String> {
    let export_dir = resolve_config_export_dir(
        profile_path.as_deref(),
        &game_executable_path,
        game_data_path.as_deref(),
    )?;
    std::fs::create_dir_all(&export_dir).map_err(|e| {
        format!(
            "创建 Script Extender 配置目录 {} 失败: {e}",
            export_dir.display()
        )
    })?;

    let settings_path = export_dir.join(EXTENDER_SETTINGS_FILE);
    let updater_config_path = export_dir.join(EXTENDER_UPDATER_CONFIG_FILE);
    write_pretty_json(
        &settings_path,
        build_extender_settings_json(&extender_settings),
    )?;
    write_pretty_json(
        &updater_config_path,
        build_extender_updater_config_json(&updater_settings),
    )?;

    Ok(ScriptExtenderConfigExportResult {
        settings_path: path_to_string(&settings_path),
        updater_config_path: path_to_string(&updater_config_path),
        message: format!("已导出 Script Extender 配置到 {}", export_dir.display()),
    })
}

#[tauri::command]
pub async fn run_diagnostics(request: DiagnosticsRequest) -> Result<DiagnosticsReport, String> {
    tokio::task::spawn_blocking(move || build_diagnostics_report(&request))
        .await
        .map_err(|e| format!("运行诊断失败: {e}"))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NexusUserValidationResult {
    pub valid: bool,
    pub name: String,
    pub is_premium: bool,
    pub daily_remaining: Option<String>,
    pub hourly_remaining: Option<String>,
    pub message: String,
}

#[tauri::command]
pub async fn validate_nexus_api_key(api_key: String) -> Result<NexusUserValidationResult, String> {
    let trimmed = api_key.trim();
    if trimmed.is_empty() {
        return Err("请先输入 Nexus Mods 个人 API 密钥".to_string());
    }

    let response = shared_http_client()
        .get("https://api.nexusmods.com/v1/users/validate.json")
        .header("apikey", trimmed)
        .send()
        .await
        .map_err(|e| format!("连接 Nexus Mods API 失败：{e}"))?;

    let daily_remaining = response
        .headers()
        .get("x-rl-daily-remaining")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);
    let hourly_remaining = response
        .headers()
        .get("x-rl-hourly-remaining")
        .and_then(|v| v.to_str().ok())
        .map(str::to_string);

    if !response.status().is_success() {
        return Ok(NexusUserValidationResult {
            valid: false,
            name: String::new(),
            is_premium: false,
            daily_remaining,
            hourly_remaining,
            message: format!("API 密钥校验未通过（HTTP {}）", response.status()),
        });
    }

    let payload = response
        .json::<Value>()
        .await
        .map_err(|e| format!("解析 Nexus 用户信息失败：{e}"))?;
    let name = payload
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or("Nexus 用户")
        .to_string();
    let is_premium = payload
        .get("is_premium")
        .and_then(Value::as_bool)
        .unwrap_or(false);

    Ok(NexusUserValidationResult {
        valid: true,
        name: name.clone(),
        is_premium,
        daily_remaining,
        hourly_remaining,
        message: format!(
            "已验证账号：{}（{}）",
            name,
            if is_premium { "Premium 会员" } else { "普通会员" }
        ),
    })
}

#[tauri::command]
pub fn set_tray_minimize_preference(enabled: bool) {
    tray::set_minimize_to_tray(enabled);
}

fn remove_dir_contents(path: &Path) -> std::io::Result<u64> {
    let mut removed = 0;
    for entry in std::fs::read_dir(path)? {
        let entry = entry?;
        let entry_path = entry.path();
        if entry_path.is_dir() {
            removed += remove_dir_contents(&entry_path)?;
            std::fs::remove_dir(&entry_path)?;
            removed += 1;
        } else {
            std::fs::remove_file(&entry_path)?;
            removed += 1;
        }
    }
    Ok(removed)
}

fn validate_external_url(url: &str) -> Result<(), String> {
    let trimmed = url.trim();
    let Some((scheme, rest)) = trimmed.split_once(':') else {
        return Err("URL 缺少协议".to_string());
    };
    let scheme = scheme.to_ascii_lowercase();
    match scheme.as_str() {
        "http" | "https" => {
            if !rest.starts_with("//") || rest.trim_start_matches('/').is_empty() {
                return Err("HTTP URL 无效".to_string());
            }
        }
        "steam" => {
            if !trimmed.starts_with("steam://") {
                return Err("Steam URL 无效".to_string());
            }
        }
        _ => return Err(format!("不允许打开 {scheme}: 协议")),
    }
    Ok(())
}

fn build_diagnostics_report(request: &DiagnosticsRequest) -> DiagnosticsReport {
    let mut items = vec![
        check_required_dir(
            "game_data_path",
            "游戏 Data 目录",
            &request.game_data_path,
            "未配置游戏 Data 目录，无法读取游戏内置模组和校验路径",
        ),
        check_required_file(
            "game_executable_path",
            "游戏可执行文件",
            &request.game_executable_path,
            "未配置游戏可执行文件，无法从管理器启动游戏",
        ),
        check_required_dir(
            "mods_path",
            "模组目录",
            &request.mods_path,
            "未配置 Mods 目录，无法导入或扫描 .pak 模组",
        ),
        check_required_dir(
            "profiles_path",
            "Profiles 目录",
            &request.profiles_path,
            "未配置 PlayerProfiles 目录，无法读取或写入 modsettings.lsx",
        ),
        check_optional_dir(
            "load_order_path",
            "加载顺序目录",
            &request.load_order_path,
            "加载顺序目录未配置；仍可使用当前顺序，但无法保存/加载本地顺序文件",
        ),
        check_optional_dir(
            "extender_log_directory",
            "Script Extender 日志目录",
            request.extender_log_directory.as_deref().unwrap_or_default(),
            "未配置日志目录；Script Extender 日志快捷入口不可用",
        ),
    ];

    items.push(check_script_extender_for_diagnostics(
        &request.game_executable_path,
        Some(request.game_data_path.as_str()),
    ));

    DiagnosticsReport {
        status: aggregate_diagnostic_status(&items),
        generated_at: now_unix_seconds().to_string(),
        items,
    }
}

fn check_required_dir(id: &str, label: &str, path: &str, missing_message: &str) -> DiagnosticItem {
    check_path(id, label, path, true, true, missing_message)
}

fn check_required_file(id: &str, label: &str, path: &str, missing_message: &str) -> DiagnosticItem {
    check_path(id, label, path, false, true, missing_message)
}

fn check_optional_dir(id: &str, label: &str, path: &str, missing_message: &str) -> DiagnosticItem {
    check_path(id, label, path, true, false, missing_message)
}

fn check_path(
    id: &str,
    label: &str,
    path: &str,
    expect_dir: bool,
    required: bool,
    missing_message: &str,
) -> DiagnosticItem {
    let trimmed = path.trim();
    if trimmed.is_empty() {
        return DiagnosticItem {
            id: id.to_string(),
            label: label.to_string(),
            status: if required {
                DiagnosticStatus::Error
            } else {
                DiagnosticStatus::Warning
            },
            message: missing_message.to_string(),
            path: None,
        };
    }

    let path = Path::new(trimmed);
    if !path.exists() {
        return DiagnosticItem {
            id: id.to_string(),
            label: label.to_string(),
            status: if required {
                DiagnosticStatus::Error
            } else {
                DiagnosticStatus::Warning
            },
            message: format!("路径不存在：{}", path.display()),
            path: Some(path_to_string(&path.to_path_buf())),
        };
    }

    let kind_ok = if expect_dir { path.is_dir() } else { path.is_file() };
    if !kind_ok {
        return DiagnosticItem {
            id: id.to_string(),
            label: label.to_string(),
            status: DiagnosticStatus::Error,
            message: if expect_dir {
                format!("路径不是文件夹：{}", path.display())
            } else {
                format!("路径不是文件：{}", path.display())
            },
            path: Some(path_to_string(&path.to_path_buf())),
        };
    }

    DiagnosticItem {
        id: id.to_string(),
        label: label.to_string(),
        status: DiagnosticStatus::Pass,
        message: "已找到".to_string(),
        path: Some(path_to_string(&path.to_path_buf())),
    }
}

fn check_script_extender_for_diagnostics(
    game_executable_path: &str,
    game_data_path: Option<&str>,
) -> DiagnosticItem {
    match resolve_bg3_bin_path(game_executable_path, game_data_path) {
        Ok(bin_path) => {
            let dwrite_path = bin_path.join(EXTENDER_DLL_FILE);
            if dwrite_path.exists() {
                DiagnosticItem {
                    id: "script_extender".to_string(),
                    label: "Script Extender".to_string(),
                    status: DiagnosticStatus::Pass,
                    message: "已检测到 DWrite.dll".to_string(),
                    path: Some(path_to_string(&dwrite_path)),
                }
            } else {
                DiagnosticItem {
                    id: "script_extender".to_string(),
                    label: "Script Extender".to_string(),
                    status: DiagnosticStatus::Warning,
                    message: "未检测到 DWrite.dll；需要扩展功能或成就解锁时请安装".to_string(),
                    path: Some(path_to_string(&bin_path)),
                }
            }
        }
        Err(message) => DiagnosticItem {
            id: "script_extender".to_string(),
            label: "Script Extender".to_string(),
            status: DiagnosticStatus::Warning,
            message,
            path: None,
        },
    }
}

fn aggregate_diagnostic_status(items: &[DiagnosticItem]) -> DiagnosticStatus {
    if items.iter().any(|item| item.status == DiagnosticStatus::Error) {
        DiagnosticStatus::Error
    } else if items
        .iter()
        .any(|item| item.status == DiagnosticStatus::Warning)
    {
        DiagnosticStatus::Warning
    } else {
        DiagnosticStatus::Pass
    }
}

fn now_unix_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default()
}

fn resolve_bg3_bin_path(
    game_executable_path: &str,
    game_data_path: Option<&str>,
) -> Result<PathBuf, String> {
    if let Some(path) = bin_path_from_game_executable(game_executable_path) {
        return Ok(path);
    }

    if let Some(path) = game_data_path.and_then(bin_path_from_game_data) {
        return Ok(path);
    }

    Err("请先在设置中配置 BG3 可执行文件或 Data 目录".to_string())
}

fn resolve_existing_bg3_bin_path(
    game_executable_path: &str,
    game_data_path: Option<&str>,
) -> Result<PathBuf, String> {
    let bin_path = resolve_bg3_bin_path(game_executable_path, game_data_path)?;
    if !bin_path.exists() {
        return Err(format!("游戏 bin 目录不存在: {}", bin_path.display()));
    }
    if !bin_path.is_dir() {
        return Err(format!("游戏 bin 路径不是目录: {}", bin_path.display()));
    }
    Ok(bin_path)
}

fn bin_path_from_game_executable(game_executable_path: &str) -> Option<PathBuf> {
    let trimmed = game_executable_path.trim();
    if trimmed.is_empty() {
        return None;
    }

    let path = Path::new(trimmed);
    if path.is_dir() {
        return Some(
            if path
                .file_name()
                .and_then(|name| name.to_str())
                .is_some_and(|name| name.eq_ignore_ascii_case("bin"))
            {
                path.to_path_buf()
            } else {
                path.join("bin")
            },
        );
    }

    path.parent().map(Path::to_path_buf)
}

fn bin_path_from_game_data(game_data_path: &str) -> Option<PathBuf> {
    let trimmed = game_data_path.trim();
    if trimmed.is_empty() {
        return None;
    }

    let path = Path::new(trimmed);
    if path
        .file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.eq_ignore_ascii_case("data"))
    {
        return path.parent().map(|parent| parent.join("bin"));
    }

    Some(path.join("bin"))
}

fn detect_extender_files(bin_path: &Path) -> Vec<PathBuf> {
    let mut detected = [
        EXTENDER_DLL_FILE,
        "BG3ScriptExtender.dll",
        EXTENDER_SETTINGS_FILE,
        EXTENDER_UPDATER_CONFIG_FILE,
        "BG3SEUpdater.dll",
    ]
    .iter()
    .map(|file| bin_path.join(file))
    .filter(|path| path.exists())
    .collect::<Vec<_>>();

    let native_mods = bin_path.join("NativeMods");
    if let Ok(entries) = std::fs::read_dir(native_mods) {
        detected.extend(
            entries
                .filter_map(Result::ok)
                .map(|entry| entry.path())
                .filter(|path| {
                    path.file_name()
                        .and_then(|name| name.to_str())
                        .is_some_and(|name| name.to_ascii_lowercase().contains("script"))
                }),
        );
    }

    detected
}

fn select_script_extender_asset(assets: &[GithubReleaseAsset]) -> Option<GithubReleaseAsset> {
    assets
        .iter()
        .filter(|asset| is_supported_extender_asset_name(&asset.name))
        .max_by_key(|asset| asset_score(&asset.name))
        .cloned()
}

fn is_supported_extender_asset_name(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower == "dwrite.dll"
        || (lower.ends_with(".zip")
            && (lower.contains("scriptextender")
                || lower.contains("script-extender")
                || lower.contains("bg3se")
                || lower.contains("dwrite")))
}

fn asset_score(name: &str) -> i32 {
    let lower = name.to_ascii_lowercase();
    let mut score = 0;
    if lower == "dwrite.dll" {
        score += 100;
    }
    if lower.contains("dwrite") {
        score += 80;
    }
    if lower.contains("scriptextender") || lower.contains("script-extender") {
        score += 60;
    }
    if lower.contains("updater") {
        score += 20;
    }
    if lower.ends_with(".zip") {
        score += 5;
    }
    score
}

fn install_extender_from_zip(bytes: &[u8], bin_path: &Path) -> Result<PathBuf, String> {
    let reader = Cursor::new(bytes);
    let mut archive =
        zip::ZipArchive::new(reader).map_err(|e| format!("打开 Script Extender zip 失败: {e}"))?;
    let entry_index = find_extender_dll_in_zip(&mut archive)?;
    let mut entry = archive
        .by_index(entry_index)
        .map_err(|e| format!("读取 Script Extender zip 条目失败: {e}"))?;
    let mut dll = Vec::new();
    entry
        .read_to_end(&mut dll)
        .map_err(|e| format!("读取 Script Extender DLL 内容失败: {e}"))?;

    let target = bin_path.join(EXTENDER_DLL_FILE);
    std::fs::write(&target, dll)
        .map_err(|e| format!("写入 Script Extender DLL 到 {} 失败: {e}", target.display()))?;
    Ok(target)
}

fn find_extender_dll_in_zip<R: Read + std::io::Seek>(
    archive: &mut zip::ZipArchive<R>,
) -> Result<usize, String> {
    let mut best: Option<(usize, i32)> = None;
    for index in 0..archive.len() {
        let Ok(entry) = archive.by_index(index) else {
            continue;
        };
        if entry.is_dir() {
            continue;
        }
        let Ok(raw_name) = entry.name() else {
            continue;
        };
        let name = raw_name.replace('\\', "/");
        let file_name = name.rsplit('/').next().unwrap_or(&name);
        let lower = file_name.to_ascii_lowercase();
        if !lower.ends_with(".dll") {
            continue;
        }

        let score = if lower == "dwrite.dll" {
            100
        } else if lower.contains("scriptextender") || lower.contains("bg3se") {
            70
        } else if lower.contains("updater") {
            30
        } else {
            1
        };

        if best.is_none_or(|(_, best_score)| score > best_score) {
            best = Some((index, score));
        }
    }

    best.map(|(index, _)| index)
        .ok_or_else(|| "Script Extender zip 中未找到可安装的 DLL".to_string())
}

fn resolve_config_export_dir(
    profile_path: Option<&str>,
    game_executable_path: &str,
    game_data_path: Option<&str>,
) -> Result<PathBuf, String> {
    // Norbyte BG3SE (DWrite.dll) 严格从游戏 bin 目录读取 ScriptExtenderSettings.json 与 ScriptExtenderUpdaterConfig.json
    if let Ok(bin_path) = resolve_bg3_bin_path(game_executable_path, game_data_path)
        && (bin_path.exists() || bin_path.parent().is_some_and(Path::exists))
    {
        return Ok(bin_path);
    }

    if let Some(raw_profile) = profile_path.map(str::trim).filter(|path| !path.is_empty()) {
        let p = Path::new(raw_profile);
        if p.file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|n| n.eq_ignore_ascii_case("modsettings.lsx"))
        {
            if let Some(parent) = p.parent() {
                return Ok(parent.to_path_buf());
            }
        } else {
            return Ok(p.to_path_buf());
        }
    }

    Err("请先配置有效的 BG3 可执行文件路径（bin/bg3.exe 或 bin/bg3_dx11.exe）以导出脚本扩展器配置".to_string())
}

fn build_extender_settings_json(settings: &Value) -> Value {
    json!({
        "CreateConsole": bool_setting(settings, "createConsole"),
        "EnableLogging": bool_setting(settings, "enableLogging"),
        "LogRuntime": bool_setting(settings, "logRuntime"),
        "LogCompile": bool_setting(settings, "logCompile"),
        "LogFailedCompile": bool_setting(settings, "logFailedCompile"),
        "LogDirectory": string_setting(settings, "logDirectory"),
        "EnableExtensions": bool_setting(settings, "enableExtensions"),
        "SendCrashReports": bool_setting(settings, "sendCrashReports"),
        "DeveloperMode": bool_setting(settings, "developerMode"),
        "DisableModValidation": bool_setting(settings, "disableModValidation"),
        "EnableAchievements": bool_setting(settings, "enableAchievements"),
        "EnableDebugger": bool_setting(settings, "enableDebugger"),
        "DebuggerPort": number_setting(settings, "debuggerPort"),
        "EnableLuaDebugger": bool_setting(settings, "enableLuaDebugger"),
        "LuaBuiltinResourceDirectory": string_setting(settings, "luaBuiltinResourceDirectory"),
        "ClearOnReset": bool_setting(settings, "clearOnReset"),
        "DefaultToClientConsole": bool_setting(settings, "defaultToClientConsole"),
        "ShowPerfWarnings": bool_setting(settings, "showPerfWarnings"),
        "InsanityCheck": bool_setting(settings, "insanityCheck"),
        "DisableLauncher": bool_setting(settings, "disableLauncher"),
        "DisableStoryMerge": bool_setting(settings, "disableStoryMerge"),
        "DisableStoryPatching": bool_setting(settings, "disableStoryPatching"),
        "DumpNetworkStrings": bool_setting(settings, "dumpNetworkStrings"),
        "DebuggerFlags": number_setting(settings, "debuggerFlags"),
        "CustomProfile": string_setting(settings, "customProfile"),
    })
}

fn build_extender_updater_config_json(settings: &Value) -> Value {
    json!({
        "UpdateChannel": string_setting(settings, "updateChannel"),
        "TargetVersion": string_setting(settings, "targetVersion"),
        "TargetResourceDigest": string_setting(settings, "targetResourceDigest"),
        "DisableUpdates": bool_setting(settings, "disableUpdates"),
        "IPv4Only": bool_setting(settings, "ipv4Only"),
        "Debug": bool_setting(settings, "debug"),
        "ManifestURL": string_setting(settings, "manifestUrl"),
        "ManifestName": string_setting(settings, "manifestName"),
        "CachePath": string_setting(settings, "cachePath"),
        "ValidateSignature": bool_setting(settings, "validateSignature"),
    })
}

fn bool_setting(settings: &Value, key: &str) -> bool {
    settings.get(key).and_then(Value::as_bool).unwrap_or(false)
}

fn number_setting(settings: &Value, key: &str) -> u64 {
    settings.get(key).and_then(Value::as_u64).unwrap_or(0)
}

fn string_setting(settings: &Value, key: &str) -> String {
    settings
        .get(key)
        .and_then(Value::as_str)
        .unwrap_or_default()
        .to_string()
}

fn write_pretty_json(path: &Path, value: Value) -> Result<(), String> {
    let file = File::create(path).map_err(|e| format!("创建 {} 失败: {e}", path.display()))?;
    serde_json::to_writer_pretty(file, &value)
        .map_err(|e| format!("写入 {} 失败: {e}", path.display()))
}

fn path_to_string(path: &PathBuf) -> String {
    path.to_string_lossy().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn diagnostics_report_marks_required_missing_paths_as_errors() {
        let request = DiagnosticsRequest {
            game_data_path: String::new(),
            game_executable_path: String::new(),
            mods_path: String::new(),
            profiles_path: String::new(),
            load_order_path: String::new(),
            extender_log_directory: None,
        };

        let report = build_diagnostics_report(&request);

        assert_eq!(report.status, DiagnosticStatus::Error);
        assert!(report.items.iter().any(|item| item.id == "game_data_path" && item.status == DiagnosticStatus::Error));
        assert!(report.items.iter().any(|item| item.id == "mods_path" && item.status == DiagnosticStatus::Error));
        assert!(report.items.iter().any(|item| item.id == "profiles_path" && item.status == DiagnosticStatus::Error));
    }

    #[test]
    fn app_config_command_returns_official_resources() {
        let config = get_app_config();

        assert_eq!(config.default_pathways.steam.app_id, "1086940");
        assert_eq!(config.default_pathways.gog.app_id, "360014030297");
        assert!(config.app_features.script_extender);
        assert!(!config.app_features.nexus_mods);
        assert!(!config.app_features.workshop);
    }

    #[test]
    fn diagnostics_report_passes_for_existing_bg3_like_paths() {
        let root = unique_temp_dir("bg3mm-diagnostics");
        let data = root.join("Data");
        let bin = root.join("bin");
        let mods = root.join("Mods");
        let profiles = root.join("PlayerProfiles");
        let orders = root.join("Orders");
        let logs = root.join("_Logs");
        std::fs::create_dir_all(&data).unwrap();
        std::fs::create_dir_all(&bin).unwrap();
        std::fs::create_dir_all(&mods).unwrap();
        std::fs::create_dir_all(&profiles).unwrap();
        std::fs::create_dir_all(&orders).unwrap();
        std::fs::create_dir_all(&logs).unwrap();
        let exe = bin.join("bg3.exe");
        let extender = bin.join("DWrite.dll");
        std::fs::write(&exe, b"fake exe").unwrap();
        std::fs::write(&extender, b"fake dll").unwrap();

        let request = DiagnosticsRequest {
            game_data_path: data.to_string_lossy().to_string(),
            game_executable_path: exe.to_string_lossy().to_string(),
            mods_path: mods.to_string_lossy().to_string(),
            profiles_path: profiles.to_string_lossy().to_string(),
            load_order_path: orders.to_string_lossy().to_string(),
            extender_log_directory: Some(logs.to_string_lossy().to_string()),
        };

        let report = build_diagnostics_report(&request);

        assert_eq!(report.status, DiagnosticStatus::Pass);
        assert!(report.items.iter().any(|item| item.id == "script_extender" && item.status == DiagnosticStatus::Pass));

        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn external_url_validation_allows_only_expected_protocols() {
        assert!(validate_external_url("https://github.com/Norbyte/bg3se").is_ok());
        assert!(validate_external_url("http://example.test").is_ok());
        assert!(validate_external_url("steam://rungameid/1086940").is_ok());
        assert!(validate_external_url("file:///C:/Windows/notepad.exe")
            .unwrap_err()
            .contains("不允许"));
        assert!(validate_external_url("javascript:alert(1)")
            .unwrap_err()
            .contains("不允许"));
    }

    #[test]
    fn open_folder_requires_existing_directory() {
        let root = unique_temp_dir("bg3mm-open-folder");

        let missing = open_folder(root.to_string_lossy().to_string());

        assert!(missing.unwrap_err().contains("不存在"));
        assert!(!root.exists());
    }

    #[test]
    fn open_file_requires_existing_file() {
        let root = unique_temp_dir("bg3mm-open-file");
        std::fs::create_dir_all(&root).unwrap();

        let directory_result = open_file(root.to_string_lossy().to_string());
        let missing_result = open_file(root.join("missing.txt").to_string_lossy().to_string());

        assert!(directory_result.unwrap_err().contains("不是文件"));
        assert!(missing_result.unwrap_err().contains("不存在"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn reveal_file_requires_existing_file() {
        let root = unique_temp_dir("bg3mm-reveal-file");
        std::fs::create_dir_all(&root).unwrap();

        let directory_result = reveal_file(root.to_string_lossy().to_string());
        let missing_result = reveal_file(root.join("missing.pak").to_string_lossy().to_string());

        assert!(directory_result.unwrap_err().contains("不是文件"));
        assert!(missing_result.unwrap_err().contains("不存在"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn delete_mod_crash_sanity_check_removes_bg3_appdata_folder() {
        let root = unique_temp_dir("bg3mm-mod-crash");
        let game_folder = root.join("Baldur's Gate 3");
        let sanity_check = game_folder.join("ModCrashSanityCheck");
        std::fs::create_dir_all(&sanity_check).unwrap();
        std::fs::write(sanity_check.join("marker.txt"), b"marker").unwrap();

        let removed = delete_mod_crash_sanity_check(game_folder.to_string_lossy().to_string()).unwrap();

        assert!(removed);
        assert!(!sanity_check.exists());
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn delete_mod_crash_sanity_check_reports_missing_folder() {
        let root = unique_temp_dir("bg3mm-mod-crash-missing");
        let game_folder = root.join("Baldur's Gate 3");
        std::fs::create_dir_all(&game_folder).unwrap();

        let removed = delete_mod_crash_sanity_check(game_folder.to_string_lossy().to_string()).unwrap();

        assert!(!removed);
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn delete_mod_crash_sanity_check_rejects_non_bg3_folder() {
        let root = unique_temp_dir("bg3mm-mod-crash-reject");
        std::fs::create_dir_all(&root).unwrap();

        let result = delete_mod_crash_sanity_check(root.to_string_lossy().to_string());

        assert!(result.unwrap_err().contains("Baldur's Gate 3"));
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn launcher_preferences_patch_preserves_unknown_fields() {
        let mut preferences = json!({
            "SendStats": true,
            "ModsWarningShown": false,
            "DataWarningShown": false,
            "DisplayFilesValidationMsg": true,
            "DisplayModsDetectedMsg": true,
            "Other": "kept"
        });

        patch_launcher_preferences(&mut preferences, false, false, false).unwrap();

        assert_eq!(preferences["SendStats"], false);
        assert_eq!(preferences["ModsWarningShown"], true);
        assert_eq!(preferences["DataWarningShown"], true);
        assert_eq!(preferences["DisplayFilesValidationMsg"], false);
        assert_eq!(preferences["DisplayModsDetectedMsg"], false);
        assert_eq!(preferences["Other"], "kept");
    }

    #[test]
    fn launcher_preferences_force_updates_warning_fields_when_enabled() {
        let mut preferences = json!({
            "SendStats": false,
            "ModsWarningShown": true,
            "DataWarningShown": true,
            "DisplayFilesValidationMsg": false,
            "DisplayModsDetectedMsg": false
        });

        patch_launcher_preferences(&mut preferences, true, true, true).unwrap();

        assert_eq!(preferences["SendStats"], true);
        assert_eq!(preferences["ModsWarningShown"], false);
        assert_eq!(preferences["DataWarningShown"], false);
        assert_eq!(preferences["DisplayFilesValidationMsg"], true);
        assert_eq!(preferences["DisplayModsDetectedMsg"], true);
    }

    #[test]
    fn launcher_preferences_non_force_leaves_enabled_warning_fields_unchanged() {
        let mut preferences = json!({
            "SendStats": false,
            "ModsWarningShown": true,
            "DataWarningShown": true,
            "DisplayFilesValidationMsg": false,
            "DisplayModsDetectedMsg": false
        });

        patch_launcher_preferences(&mut preferences, true, true, false).unwrap();

        assert_eq!(preferences["SendStats"], true);
        assert_eq!(preferences["ModsWarningShown"], true);
        assert_eq!(preferences["DataWarningShown"], true);
        assert_eq!(preferences["DisplayFilesValidationMsg"], false);
        assert_eq!(preferences["DisplayModsDetectedMsg"], false);
    }

    #[test]
    fn update_launcher_preferences_writes_preferences_json() {
        let root = unique_temp_dir("bg3mm-launcher-prefs");
        let larian_folder = root.join("Larian Studios");
        let settings_folder = larian_folder.join("Launcher").join("Settings");
        std::fs::create_dir_all(&settings_folder).unwrap();
        let preferences_path = settings_folder.join("preferences.json");
        std::fs::write(
            &preferences_path,
            r#"{
  "SendStats": true,
  "ModsWarningShown": false,
  "DataWarningShown": false,
  "DisplayFilesValidationMsg": true,
  "DisplayModsDetectedMsg": true,
  "Other": "kept"
}"#,
        )
        .unwrap();

        let updated = update_launcher_preferences(
            larian_folder.to_string_lossy().to_string(),
            false,
            false,
            false,
        )
        .unwrap();
        let preferences: Value =
            serde_json::from_str(&std::fs::read_to_string(&preferences_path).unwrap()).unwrap();

        assert!(updated);
        assert_eq!(preferences["SendStats"], false);
        assert_eq!(preferences["ModsWarningShown"], true);
        assert_eq!(preferences["Other"], "kept");
        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn script_extender_asset_selection_rejects_generic_dlls() {
        let assets = vec![
            GithubReleaseAsset {
                name: "TotallyUnrelated.dll".to_string(),
                browser_download_url: "https://example.test/other.dll".to_string(),
            },
            GithubReleaseAsset {
                name: "bg3se-updater.zip".to_string(),
                browser_download_url: "https://example.test/bg3se.zip".to_string(),
            },
        ];

        let selected = select_script_extender_asset(&assets).unwrap();

        assert_eq!(selected.name, "bg3se-updater.zip");
    }

    #[test]
    fn script_extender_asset_selection_prefers_dwrite_dll() {
        let assets = vec![
            GithubReleaseAsset {
                name: "bg3se-updater.zip".to_string(),
                browser_download_url: "https://example.test/bg3se.zip".to_string(),
            },
            GithubReleaseAsset {
                name: "DWrite.dll".to_string(),
                browser_download_url: "https://example.test/DWrite.dll".to_string(),
            },
        ];

        let selected = select_script_extender_asset(&assets).unwrap();

        assert_eq!(selected.name, "DWrite.dll");
    }

    #[test]
    fn extender_updater_config_exports_official_manifest_fields() {
        let settings = json!({
            "updateChannel": "Nightly",
            "targetVersion": "5.0.0.0",
            "targetResourceDigest": "abc123",
            "disableUpdates": true,
            "ipv4Only": true,
            "debug": true,
            "manifestUrl": "https://example.test/Manifest.json",
            "manifestName": "CustomManifest",
            "cachePath": "C:\\BG3SE\\Cache",
            "validateSignature": true
        });

        let config = build_extender_updater_config_json(&settings);

        assert_eq!(config["UpdateChannel"], "Nightly");
        assert_eq!(config["TargetVersion"], "5.0.0.0");
        assert_eq!(config["TargetResourceDigest"], "abc123");
        assert_eq!(config["DisableUpdates"], true);
        assert_eq!(config["IPv4Only"], true);
        assert_eq!(config["Debug"], true);
        assert_eq!(config["ManifestURL"], "https://example.test/Manifest.json");
        assert_eq!(config["ManifestName"], "CustomManifest");
        assert_eq!(config["CachePath"], "C:\\BG3SE\\Cache");
        assert_eq!(config["ValidateSignature"], true);
    }

    fn unique_temp_dir(prefix: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("{prefix}-{stamp}"))
    }
}
