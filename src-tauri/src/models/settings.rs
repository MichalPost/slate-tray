use serde::{Deserialize, Serialize};

#[allow(dead_code)]
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct AppSettings {
    pub game_data_path: String,
    pub game_executable_path: String,
    pub mods_path: String,
    pub profiles_path: String,
    pub nexus_mods_api_key: String,
    pub theme: String,    // "dark" | "light"
    pub language: String, // "zh-CN"
    pub auto_check_updates: bool,
    pub workshop_enabled: bool,
    pub nexus_enabled: bool,
}
