use crate::services::app_resources;
use std::fs;
use std::path::{Path, PathBuf};
use winreg::enums::*;
use winreg::RegKey;

const STEAM_WORKSHOP_SUBPATH: &str = r"steamapps\workshop";

pub fn find_steam_path() -> Option<String> {
    let paths = [
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Valve\Steam"),
        (HKEY_LOCAL_MACHINE, r"SOFTWARE\Wow6432Node\Valve\Steam"),
    ];
    for (hive, path) in paths {
        if let Ok(key) = RegKey::predef(hive).open_subkey(path) {
            if let Ok(val) = key.get_value::<String, _>("InstallPath") {
                return Some(val);
            }
        }
    }
    None
}

pub fn find_gog_game_path(game_id: &str) -> Option<String> {
    let paths = [
        format!(r"SOFTWARE\GOG.com\Games\{}", game_id),
        format!(r"SOFTWARE\Wow6432Node\GOG.com\Games\{}", game_id),
    ];
    for path in &paths {
        if let Ok(key) = RegKey::predef(HKEY_LOCAL_MACHINE).open_subkey(path) {
            if let Ok(val) = key.get_value::<String, _>("path") {
                return Some(val);
            }
        }
    }
    None
}

/// 自动检测 BG3 游戏路径和 Steam 路径。
/// BG3 Steam App ID: 1086940，GOG ID: 1456460669
pub fn auto_detect_game_paths() -> (Option<String>, Option<String>) {
    let pathways = app_resources::default_pathways();
    let steam_path = find_steam_path();
    let game_path = steam_path
        .as_deref()
        .and_then(|path| find_steam_game_path(path, &pathways.steam.app_id, &pathways.steam.root_folder_name));
    (
        game_path.or_else(|| find_gog_game_path(&pathways.gog.app_id)),
        steam_path,
    )
}

pub fn get_steam_workshop_path(steam_path: &str) -> Option<String> {
    let trimmed = steam_path.trim();
    if trimmed.is_empty() {
        return None;
    }

    Some(
        Path::new(trimmed)
            .join(STEAM_WORKSHOP_SUBPATH)
            .to_string_lossy()
            .into_owned(),
    )
}

pub fn get_bg3_workshop_path(steam_path: &str) -> Option<String> {
    let app_id = app_resources::default_pathways().steam.app_id;
    get_steam_workshop_path(steam_path).map(|path| {
        Path::new(&path)
            .join("content")
            .join(app_id)
            .to_string_lossy()
            .into_owned()
    })
}

fn find_steam_game_path(steam_path: &str, app_id: &str, default_install_dir: &str) -> Option<String> {
    steam_library_paths(steam_path)
        .into_iter()
        .find_map(|library_path| find_bg3_in_steam_library(&library_path, app_id, default_install_dir))
}

fn steam_library_paths(steam_path: &str) -> Vec<PathBuf> {
    let mut library_paths = Vec::new();
    push_unique_path(&mut library_paths, PathBuf::from(steam_path));

    let libraryfolders_path = Path::new(steam_path)
        .join("steamapps")
        .join("libraryfolders.vdf");

    if let Ok(contents) = fs::read_to_string(libraryfolders_path) {
        for library_path in parse_steam_library_paths(&contents) {
            push_unique_path(&mut library_paths, PathBuf::from(library_path));
        }
    }

    library_paths
}

fn find_bg3_in_steam_library(library_path: &Path, app_id: &str, default_install_dir: &str) -> Option<String> {
    let steamapps_path = library_path.join("steamapps");
    let common_path = steamapps_path.join("common");
    let manifest_path = steamapps_path.join(format!("appmanifest_{}.acf", app_id));

    if let Ok(contents) = fs::read_to_string(manifest_path) {
        if let Some(install_dir) = parse_steam_installdir(&contents) {
            let candidate = common_path.join(install_dir);
            if candidate.exists() {
                return Some(candidate.to_string_lossy().into_owned());
            }
        }
    }

    let candidate = common_path.join(default_install_dir);
    if candidate.exists() {
        Some(candidate.to_string_lossy().into_owned())
    } else {
        None
    }
}

fn push_unique_path(paths: &mut Vec<PathBuf>, path: PathBuf) {
    if !paths.iter().any(|existing| existing == &path) {
        paths.push(path);
    }
}

fn parse_steam_library_paths(contents: &str) -> Vec<String> {
    let mut paths = Vec::new();

    for line in contents.lines() {
        let strings = parse_vdf_quoted_strings(line);
        if strings.len() < 2 {
            continue;
        }

        let key = &strings[0];
        let value = &strings[1];
        let is_path_key = key.eq_ignore_ascii_case("path");
        let is_legacy_library_entry =
            key.chars().all(|ch| ch.is_ascii_digit()) && looks_like_library_path(value);

        if (is_path_key || is_legacy_library_entry) && !paths.iter().any(|path| path == value) {
            paths.push(value.clone());
        }
    }

    paths
}

fn parse_steam_installdir(contents: &str) -> Option<String> {
    for line in contents.lines() {
        let strings = parse_vdf_quoted_strings(line);
        if strings.len() >= 2
            && strings[0].eq_ignore_ascii_case("installdir")
            && !strings[1].trim().is_empty()
        {
            return Some(strings[1].clone());
        }
    }

    None
}

fn looks_like_library_path(value: &str) -> bool {
    let value = value.trim();
    let bytes = value.as_bytes();
    bytes.get(1) == Some(&b':') || value.starts_with(r"\\") || value.starts_with('/')
}

fn parse_vdf_quoted_strings(line: &str) -> Vec<String> {
    let mut strings = Vec::new();
    let mut chars = line.chars().peekable();

    while let Some(ch) = chars.next() {
        if ch != '"' {
            continue;
        }

        let mut value = String::new();
        while let Some(ch) = chars.next() {
            match ch {
                '"' => break,
                '\\' => {
                    if let Some(next) = chars.next() {
                        if next == '\\' || next == '"' {
                            value.push(next);
                        } else {
                            value.push('\\');
                            value.push(next);
                        }
                    } else {
                        value.push('\\');
                    }
                }
                _ => value.push(ch),
            }
        }

        strings.push(value);
    }

    strings
}

#[cfg(test)]
mod tests {
    #[test]
    fn parses_modern_steam_libraryfolders_paths() {
        let vdf = r#"
"libraryfolders"
{
    "0"
    {
        "path"      "C:\\Program Files (x86)\\Steam"
        "label"     ""
        "apps"
        {
            "1086940"        "146"
        }
    }
    "1"
    {
        "path"      "D:\\SteamLibrary"
    }
}
"#;

        assert_eq!(
            super::parse_steam_library_paths(vdf),
            vec![
                r"C:\Program Files (x86)\Steam".to_string(),
                r"D:\SteamLibrary".to_string()
            ]
        );
    }

    #[test]
    fn parses_bg3_appmanifest_installdir() {
        let acf = r#"
"AppState"
{
    "appid"     "1086940"
    "name"      "Baldur's Gate 3"
    "installdir"        "Baldurs Gate 3"
}
"#;

        assert_eq!(
            super::parse_steam_installdir(acf),
            Some("Baldurs Gate 3".to_string())
        );
    }

    #[test]
    fn resolves_workshop_path_from_steam_install() {
        let steam_path = r"C:\Program Files (x86)\Steam";
        let workshop = super::get_steam_workshop_path(steam_path).unwrap();

        assert_eq!(workshop, r"C:\Program Files (x86)\Steam\steamapps\workshop");
    }

    #[test]
    fn gog_id_matches_official_default_pathways() {
        assert_eq!(super::app_resources::default_pathways().gog.app_id, "360014030297");
    }
}
