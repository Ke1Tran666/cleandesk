mod backdrop;
mod commands;
mod memory;
mod permissions;
mod updater;

use std::sync::atomic::{AtomicBool, AtomicU32, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{Manager, WindowEvent};

pub struct AppState {
    pub cancel_flag: Arc<AtomicBool>,
    pub active_tasks: Arc<AtomicUsize>,
    pub webview_browser_pid: Arc<AtomicU32>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let cancel_flag = Arc::new(AtomicBool::new(false));
    let active_tasks = Arc::new(AtomicUsize::new(0));
    let webview_browser_pid = Arc::new(AtomicU32::new(0));

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            cancel_flag,
            active_tasks,
            webview_browser_pid,
        })
        .setup(|app| {
            if let Some(window) = app.get_webview_window("main") {
                let initial_cfg = cleaner_core::config::load_config();
                backdrop::apply_window_backdrop(
                    &window,
                    initial_cfg.theme != "light",
                    &initial_cfg.surface_style,
                );

                let state = app.state::<AppState>();
                let pid_store = Arc::clone(&state.webview_browser_pid);
                memory::configure_low_memory_webview(&window, Arc::clone(&pid_store));

                // After startup UI paint settles, release cold Chromium/DLL init pages
                tauri::async_runtime::spawn_blocking(move || {
                    std::thread::sleep(Duration::from_secs(4));
                    let pid = pid_store.load(Ordering::Relaxed);
                    memory::trim_app_memory(pid);
                });
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            let Some(wv_win) = window.app_handle().get_webview_window(window.label()) else {
                return;
            };
            let state = window.app_handle().state::<AppState>();
            match event {
                WindowEvent::Focused(true) => {
                    memory::resume_webview(&wv_win);
                }
                WindowEvent::Focused(false) => {
                    if state.active_tasks.load(Ordering::Relaxed) == 0 {
                        let pid = state.webview_browser_pid.load(Ordering::Relaxed);
                        tauri::async_runtime::spawn_blocking(move || {
                            memory::trim_app_memory(pid);
                        });
                    }
                }
                WindowEvent::Resized(_)
                    if wv_win.is_minimized().unwrap_or(false)
                        && state.active_tasks.load(Ordering::Relaxed) == 0 =>
                {
                    memory::suspend_webview(&wv_win);
                    let pid = state.webview_browser_pid.load(Ordering::Relaxed);
                    tauri::async_runtime::spawn_blocking(move || {
                        std::thread::sleep(Duration::from_millis(350));
                        memory::trim_app_memory(pid);
                    });
                }
                _ => {}
            }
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
            commands::get_installed_apps,
            commands::start_deep_app_scan,
            commands::scan_app_leftovers_cmd,
            commands::uninstall_app_cmd,
            commands::set_window_appearance,
            commands::scan_relocation_candidates_cmd,
            commands::inspect_relocation_path_cmd,
            commands::execute_relocation_cmd,
            commands::restore_relocation_cmd,
            commands::remove_relocation_record_cmd,
            commands::check_latest_release,
        ])
        .run(tauri::generate_context!())
        .expect("error while running CleanDesk application");
}
