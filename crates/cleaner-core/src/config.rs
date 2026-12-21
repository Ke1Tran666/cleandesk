use directories::{BaseDirs, ProjectDirs};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

fn default_surface_style() -> String {
    "default".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    pub language: String,
    pub theme: String,
    #[serde(default = "default_surface_style")]
    pub surface_style: String,
    pub project_roots: Vec<String>,
    pub whitelist_paths: Vec<String>,
    pub stale_artifact_days: u64,
    pub max_project_scan_depth: usize,
    pub check_updates_on_start: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        let mut default_roots = Vec::new();
        if let Some(base) = BaseDirs::new() {
            let home = base.home_dir();
            for candidate in ["Projects", "projects", "Code", "code", "dev", "workspace", "Documents"] {
                let path = home.join(candidate);
                if path.is_dir() {
                    default_roots.push(path.to_string_lossy().to_string());
                }
            }
        }
        Self {
            language: "vi".to_string(),
            theme: "dark".to_string(),
            surface_style: default_surface_style(),
            project_roots: default_roots,
            whitelist_paths: Vec::new(),
            stale_artifact_days: 14,
            max_project_scan_depth: 5,
            check_updates_on_start: true,
        }
    }
}

pub fn app_data_dir() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "cleandesk", "CleanDesk") {
        proj.data_local_dir().to_path_buf()
    } else {
        std::env::temp_dir().join("cleandesk")
    }
}

pub fn config_file_path() -> PathBuf {
    if let Some(proj) = ProjectDirs::from("com", "cleandesk", "CleanDesk") {
        proj.config_dir().join("config.json")
    } else {
        std::env::temp_dir().join("cleandesk").join("config.json")
    }
}

pub fn audit_log_path() -> PathBuf {
    app_data_dir().join("audit-history.jsonl")
}

pub fn relocations_manifest_path() -> PathBuf {
    app_data_dir().join("relocations.json")
}

pub fn load_config() -> AppConfig {
    let path = config_file_path();
    match fs::read_to_string(&path) {
        Ok(content) => serde_json::from_str(&content).unwrap_or_default(),
        Err(_) => AppConfig::default(),
    }
}

pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let path = config_file_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create config dir: {e}"))?;
    }
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize config: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write config: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn deserializes_legacy_config_without_surface_style() {
        let legacy = r#"{
            "language": "vi",
            "theme": "dark",
            "projectRoots": ["D:\\Projects"],
            "whitelistPaths": ["D:\\Safe"],
            "staleArtifactDays": 14,
            "maxProjectScanDepth": 5,
            "checkUpdatesOnStart": true
        }"#;
        let parsed: AppConfig = serde_json::from_str(legacy).unwrap();
        assert_eq!(parsed.surface_style, "default");
        assert_eq!(parsed.whitelist_paths, vec!["D:\\Safe"]);
    }
}
