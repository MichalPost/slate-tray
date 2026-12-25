use serde::{Deserialize, Serialize};

const DEFAULT_PATHWAYS_JSON: &str = include_str!("../../../src/config/defaultPathways.json");
const APP_FEATURES_JSON: &str = include_str!("../../../src/config/appFeatures.json");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppResources {
    pub default_pathways: DefaultPathways,
    pub app_features: AppFeatures,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultPathways {
    pub steam: StorePathway,
    pub gog: StorePathway,
    pub documents_game_folder: String,
    pub app_data_game_folder: String,
    pub game_data_folder: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorePathway {
    pub app_id: String,
    pub registry32: String,
    pub registry64: String,
    pub root_folder_name: String,
    pub exe_path: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppFeatures {
    pub script_extender: bool,
    pub nexus_mods: bool,
    pub workshop: bool,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawDefaultPathways {
    steam: RawStorePathway,
    #[serde(rename = "GOG")]
    gog: RawStorePathway,
    documents_game_folder: String,
    app_data_game_folder: String,
    game_data_folder: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawStorePathway {
    #[serde(rename = "AppID")]
    app_id: String,
    #[serde(rename = "Registry_32")]
    registry32: String,
    #[serde(rename = "Registry_64")]
    registry64: String,
    root_folder_name: String,
    exe_path: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct RawAppFeatures {
    script_extender: bool,
    nexus_mods: bool,
    workshop: bool,
}

pub fn app_resources() -> AppResources {
    AppResources {
        default_pathways: default_pathways(),
        app_features: app_features(),
    }
}

pub fn default_pathways() -> DefaultPathways {
    let raw = serde_json::from_str::<RawDefaultPathways>(DEFAULT_PATHWAYS_JSON)
        .expect("bundled DefaultPathways.json should parse");
    DefaultPathways {
        steam: normalize_store_pathway(raw.steam),
        gog: normalize_store_pathway(raw.gog),
        documents_game_folder: raw.documents_game_folder,
        app_data_game_folder: raw.app_data_game_folder,
        game_data_folder: raw.game_data_folder,
    }
}

pub fn app_features() -> AppFeatures {
    let raw = serde_json::from_str::<RawAppFeatures>(APP_FEATURES_JSON)
        .expect("bundled AppFeatures.json should parse");
    AppFeatures {
        script_extender: raw.script_extender,
        nexus_mods: raw.nexus_mods,
        workshop: raw.workshop,
    }
}

fn normalize_store_pathway(raw: RawStorePathway) -> StorePathway {
    StorePathway {
        app_id: raw.app_id,
        registry32: raw.registry32,
        registry64: raw.registry64,
        root_folder_name: raw.root_folder_name,
        exe_path: raw.exe_path,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_official_default_pathways() {
        let pathways = default_pathways();

        assert_eq!(pathways.steam.app_id, "1086940");
        assert_eq!(pathways.gog.app_id, "360014030297");
        assert_eq!(pathways.steam.exe_path, "bin\\bg3.exe");
        assert_eq!(pathways.game_data_folder, "Data");
    }

    #[test]
    fn parses_official_feature_flags() {
        let features = app_features();

        assert!(features.script_extender);
        assert!(!features.nexus_mods);
        assert!(!features.workshop);
    }
}
