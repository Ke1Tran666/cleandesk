mod commands;
mod permissions;

use std::sync::atomic::AtomicBool;
use std::sync::Arc;

pub struct AppState {
    pub cancel_flag: Arc<AtomicBool>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            cancel_flag: Arc::new(AtomicBool::new(false)),
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_platform_info,
            commands::get_disks,
            commands::get_disk_health,
            commands::run_disk_maintenance_cmd,
            commands::get_config,
            commands::update_config,
            commands::get_audit_logs,
            commands::start_scan,
            commands::start_duplicate_scan,
            commands::start_storage_analysis,
            commands::start_clean,
            commands::cancel_operation,
            commands::open_macos_fda_settings,
            commands::relaunch_as_admin,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CleanDesk application");
}
