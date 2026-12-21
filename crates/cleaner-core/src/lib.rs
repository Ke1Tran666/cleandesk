pub mod analyzer;
pub mod apps;
mod apps_deep;
pub mod config;
pub mod duplicate;
pub mod health;
pub mod model;
pub mod relocator;
pub mod repair;
pub mod rules;
pub mod safety;
pub mod scanner;
pub mod smart_parse;

pub use analyzer::run_storage_analysis;
pub use apps::{list_installed_apps, run_deep_app_scan, scan_app_leftovers, uninstall_app};
pub use config::{load_config, save_config, AppConfig};
pub use duplicate::run_duplicate_scan;
pub use health::{collect_disk_health, is_elevated};
pub use model::*;
pub use relocator::{
    execute_relocation, inspect_custom_relocation_path, remove_relocation_record,
    restore_relocation, scan_relocation_candidates,
};
pub use repair::run_disk_maintenance;
pub use safety::{clean_targets, read_audit_logs, validate_target_path, SafetyError};
pub use scanner::{list_disks, run_scan, ScanScope};
