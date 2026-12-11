pub mod analyzer;
pub mod config;
pub mod duplicate;
pub mod health;
pub mod model;
pub mod repair;
pub mod rules;
pub mod safety;
pub mod scanner;
pub mod smart_parse;

pub use analyzer::run_storage_analysis;
pub use config::{load_config, save_config, AppConfig};
pub use duplicate::run_duplicate_scan;
pub use health::{collect_disk_health, is_elevated};
pub use model::*;
pub use repair::run_disk_maintenance;
pub use safety::{clean_targets, read_audit_logs, validate_target_path, SafetyError};
pub use scanner::{list_disks, run_scan, ScanScope};
