use serde::{Deserialize, Serialize};

fn default_mod_type() -> String {
    "Adventure".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModData {
    #[serde(alias = "Uuid", alias = "UUID")]
    pub uuid: String,
    #[serde(alias = "Name")]
    pub name: String,
    #[serde(default, alias = "Author")]
    pub author: String,
    #[serde(default, alias = "Description")]
    pub description: String,
    #[serde(default, alias = "Version", alias = "Version64")]
    pub version: String,
    #[serde(default, alias = "Folder")]
    pub folder: String,
    #[serde(default, alias = "FileName")]
    pub file_name: String,
    #[serde(default = "default_mod_type", alias = "ModType")]
    pub mod_type: String,
    #[serde(default, alias = "Dependencies")]
    pub dependencies: Vec<String>,
    #[serde(default, alias = "IsActive")]
    pub is_active: bool,
    #[serde(default, alias = "IsForceLoaded")]
    pub is_force_loaded: bool,
    #[serde(default, alias = "IsEditorMod")]
    pub is_editor_mod: bool,
    #[serde(default, alias = "WorkshopId")]
    pub workshop_id: Option<String>,
    #[serde(default, alias = "NexusModId")]
    pub nexus_mod_id: Option<u64>,
    #[serde(default, alias = "LastUpdated")]
    pub last_updated: Option<String>,
    #[serde(default, alias = "Tags")]
    pub tags: Vec<String>,
    #[serde(default, alias = "OsirisModStatus")]
    pub osiris_mod_status: Option<String>,
    #[serde(default, alias = "MD5", alias = "Md5")]
    pub md5: Option<String>,
    #[serde(default, alias = "PublishHandle")]
    pub publish_handle: Option<String>,
    #[serde(default, alias = "FilePath")]
    pub file_path: Option<String>,
    #[serde(default, alias = "SourcePath")]
    pub source_path: Option<String>,
}
