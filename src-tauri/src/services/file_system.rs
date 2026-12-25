use crate::services::app_resources;
use std::path::Path;

pub fn get_bg3_appdata_path(documents_folder_path_override: Option<&str>) -> Option<String> {
    if let Some(path) = documents_folder_path_override
        .map(str::trim)
        .filter(|path| !path.is_empty())
    {
        if Path::new(path).exists() {
            return Some(path.to_string());
        }
        return None;
    }

    let path = resolve_appdata_game_folder()?;
    if Path::new(&path).exists() {
        Some(path)
    } else {
        None
    }
}

fn resolve_appdata_game_folder() -> Option<String> {
    let template = app_resources::default_pathways().app_data_game_folder;
    if let Some(rest) = template.strip_prefix("%LOCALAPPDATA%\\") {
        let appdata = std::env::var("LOCALAPPDATA").ok()?;
        return Some(format!(r"{}\{}", appdata, rest));
    }
    Some(template)
}

pub fn get_profiles_path(documents_folder_path_override: Option<&str>) -> Option<String> {
    let base = get_bg3_appdata_path(documents_folder_path_override)?;
    let path = format!(r"{}\PlayerProfiles", base);
    if Path::new(&path).exists() {
        Some(path)
    } else {
        None
    }
}

pub fn get_mods_path(documents_folder_path_override: Option<&str>) -> Option<String> {
    let base = get_bg3_appdata_path(documents_folder_path_override)?;
    // 即使目录不存在也返回路径（用户可能还没安装模组）
    Some(format!(r"{}\Mods", base))
}

/// 扫描配置文件目录，返回 (profile_name, modsettings_path) 列表
pub fn scan_profiles(profiles_path: &str) -> Vec<(String, String)> {
    let mut profiles = vec![];
    if let Ok(entries) = std::fs::read_dir(profiles_path) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                let settings = path.join("modsettings.lsx");
                if settings.exists() {
                    let name = path
                        .file_name()
                        .and_then(|n| n.to_str())
                        .unwrap_or("未知")
                        .to_string();
                    profiles.push((name, settings.to_string_lossy().to_string()));
                }
            }
        }
    }
    profiles
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    #[test]
    fn override_appdata_path_is_used_for_profiles_and_mods() {
        let root = unique_temp_dir("bg3mm-appdata-override");
        let profiles = root.join("PlayerProfiles");
        std::fs::create_dir_all(&profiles).unwrap();

        assert_eq!(
            get_bg3_appdata_path(Some(&root.to_string_lossy())),
            Some(root.to_string_lossy().to_string())
        );
        assert_eq!(
            get_profiles_path(Some(&root.to_string_lossy())),
            Some(profiles.to_string_lossy().to_string())
        );
        assert_eq!(
            get_mods_path(Some(&root.to_string_lossy())),
            Some(root.join("Mods").to_string_lossy().to_string())
        );

        std::fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn missing_override_appdata_path_returns_none() {
        let root = unique_temp_dir("bg3mm-missing-appdata-override");

        assert_eq!(get_bg3_appdata_path(Some(&root.to_string_lossy())), None);
        assert_eq!(get_profiles_path(Some(&root.to_string_lossy())), None);
        assert_eq!(get_mods_path(Some(&root.to_string_lossy())), None);
    }

    #[test]
    fn official_appdata_template_uses_localappdata_placeholder() {
        let template = app_resources::default_pathways().app_data_game_folder;

        assert!(template.starts_with("%LOCALAPPDATA%\\"));
        assert!(template.ends_with(r"Larian Studios\Baldur's Gate 3"));
    }

    fn unique_temp_dir(prefix: &str) -> PathBuf {
        let stamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        std::env::temp_dir().join(format!("{prefix}-{stamp}"))
    }
}
