use crate::memory;
use crate::permissions::{build_platform_info, open_fda_settings, spawn_elevated_self};
use crate::AppState;
use cleaner_core::{
    clean_targets, collect_disk_health, execute_relocation, inspect_custom_relocation_path,
    list_disks, list_installed_apps, load_config, read_audit_logs, remove_relocation_record,
    restore_relocation, run_deep_app_scan, run_disk_maintenance, run_duplicate_scan, run_scan,
    run_storage_analysis, save_config, scan_app_leftovers, scan_relocation_candidates,
    uninstall_app, AppConfig, AppLeftoverItem, AuditEntry, CleanReport, CleanTargetRequest,
    DeleteMode, DiskHealthReport, DiskInfo, DiskMaintenanceAction, DiskMaintenanceResult,
    DuplicateScanSummary, InstalledAppsSummary, MaintenanceLogEvent, PlatformInfo, ProgressEvent,
    RelocatedRecord, RelocationCandidate, RelocationRequest, RelocationResult,
    RelocationScanSummary, ScanScope, ScanSummary, StorageAnalysisSummary, UninstallAppResult,
};
use std::sync::atomic::{AtomicU32, AtomicUsize, Ordering};
use std::sync::Arc;
use tauri::ipc::Channel;
use tauri::State;

/// Tracks an active background operation and trims working-set memory once it completes.
struct ActiveTaskGuard {
    active_tasks: Arc<AtomicUsize>,
    browser_pid: Arc<AtomicU32>,
}

impl ActiveTaskGuard {
    fn acquire(state: &State<'_, AppState>) -> Self {
        state.active_tasks.fetch_add(1, Ordering::Relaxed);
        Self {
            active_tasks: Arc::clone(&state.active_tasks),
            browser_pid: Arc::clone(&state.webview_browser_pid),
        }
    }
}

impl Drop for ActiveTaskGuard {
    fn drop(&mut self) {
        if self.active_tasks.fetch_sub(1, Ordering::Relaxed) == 1 {
            let pid = self.browser_pid.load(Ordering::Relaxed);
            memory::trim_app_memory(pid);
        }
    }
}

#[tauri::command]
pub fn get_platform_info() -> PlatformInfo {
    build_platform_info()
}

#[tauri::command]
pub fn get_disks() -> Vec<DiskInfo> {
    list_disks()
}

#[tauri::command]
pub async fn get_disk_health(state: State<'_, AppState>) -> Result<DiskHealthReport, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(collect_disk_health)
        .await
        .map_err(|e| format!("Disk health task panicked: {e}"))
}

#[tauri::command]
pub async fn run_disk_maintenance_cmd(
    mount_point: String,
    action: DiskMaintenanceAction,
    on_log: Channel<MaintenanceLogEvent>,
    state: State<'_, AppState>,
) -> Result<DiskMaintenanceResult, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(move || {
        run_disk_maintenance(&mount_point, action, move |ev| {
            let _ = on_log.send(ev);
        })
    })
    .await
    .map_err(|e| format!("Disk maintenance task panicked: {e}"))?
}

#[tauri::command]
pub fn get_config() -> AppConfig {
    load_config()
}

#[tauri::command]
pub fn update_config(config: AppConfig) -> Result<(), String> {
    save_config(&config)
}

#[tauri::command]
pub fn get_audit_logs(limit: Option<usize>) -> Vec<AuditEntry> {
    read_audit_logs(limit.unwrap_or(20))
}

#[tauri::command]
pub async fn start_scan(
    scope: ScanScope,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<ScanSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);
    let config = load_config();

    tauri::async_runtime::spawn_blocking(move || {
        run_scan(scope, &config, &cancel, move |event| {
            let _ = on_progress.send(event);
        })
    })
    .await
    .map_err(|e| format!("Scan task panicked: {e}"))
}

#[tauri::command]
pub async fn start_duplicate_scan(
    roots: Vec<String>,
    min_size_bytes: u64,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<DuplicateScanSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);
    let config = load_config();

    tauri::async_runtime::spawn_blocking(move || {
        run_duplicate_scan(&roots, min_size_bytes, &config, &cancel, move |event| {
            let _ = on_progress.send(event);
        })
    })
    .await
    .map_err(|e| format!("Duplicate scan task panicked: {e}"))
}

#[tauri::command]
pub async fn start_storage_analysis(
    root_path: String,
    large_file_min_bytes: u64,
    stale_days: u64,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<StorageAnalysisSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);

    tauri::async_runtime::spawn_blocking(move || {
        run_storage_analysis(
            &root_path,
            large_file_min_bytes,
            stale_days,
            &cancel,
            move |event| {
                let _ = on_progress.send(event);
            },
        )
    })
    .await
    .map_err(|e| format!("Storage analysis task panicked: {e}"))?
}

#[tauri::command]
pub async fn start_clean(
    targets: Vec<CleanTargetRequest>,
    mode: DeleteMode,
    dry_run: bool,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<CleanReport, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);
    let config = load_config();

    tauri::async_runtime::spawn_blocking(move || {
        clean_targets(
            &targets,
            mode,
            dry_run,
            &config.whitelist_paths,
            &cancel,
            move |event| {
                let _ = on_progress.send(event);
            },
        )
    })
    .await
    .map_err(|e| format!("Clean task panicked: {e}"))
}

#[tauri::command]
pub fn cancel_operation(state: State<'_, AppState>) {
    state.cancel_flag.store(true, Ordering::Relaxed);
}

#[tauri::command]
pub fn open_macos_fda_settings() -> Result<(), String> {
    open_fda_settings()
}

#[tauri::command]
pub fn relaunch_as_admin(app: tauri::AppHandle) -> Result<bool, String> {
    let launched = spawn_elevated_self()?;
    if launched {
        app.exit(0);
    }
    Ok(launched)
}

#[tauri::command]
pub async fn get_installed_apps(
    state: State<'_, AppState>,
) -> Result<InstalledAppsSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(list_installed_apps)
        .await
        .map_err(|e| format!("Installed apps scan panicked: {e}"))
}

#[tauri::command]
pub async fn start_deep_app_scan(
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<InstalledAppsSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);
    let config = load_config();

    tauri::async_runtime::spawn_blocking(move || {
        run_deep_app_scan(&config.whitelist_paths, &cancel, move |event| {
            let _ = on_progress.send(event);
        })
    })
    .await
    .map_err(|e| format!("Deep app scan panicked: {e}"))
}

#[tauri::command]
pub async fn scan_app_leftovers_cmd(
    app_name: String,
    publisher: Option<String>,
    install_location: Option<String>,
    state: State<'_, AppState>,
) -> Result<Vec<AppLeftoverItem>, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let config = load_config();

    tauri::async_runtime::spawn_blocking(move || {
        scan_app_leftovers(
            &app_name,
            publisher.as_deref(),
            install_location.as_deref(),
            &config.whitelist_paths,
        )
    })
    .await
    .map_err(|e| format!("App leftover scan panicked: {e}"))
}

#[tauri::command]
pub async fn uninstall_app_cmd(
    app_id: String,
    quiet: bool,
    state: State<'_, AppState>,
) -> Result<UninstallAppResult, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(move || uninstall_app(&app_id, quiet))
        .await
        .map_err(|e| format!("Uninstall task panicked: {e}"))?
}

#[tauri::command]
pub fn set_window_appearance(
    window: tauri::WebviewWindow,
    theme: String,
    surface_style: Option<String>,
) {
    let style = surface_style.as_deref().unwrap_or("default");
    crate::backdrop::apply_window_backdrop(&window, theme != "light", style);
}

#[tauri::command]
pub async fn scan_relocation_candidates_cmd(
    state: State<'_, AppState>,
) -> Result<RelocationScanSummary, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(scan_relocation_candidates)
        .await
        .map_err(|e| format!("Relocation scan panicked: {e}"))
}

#[tauri::command]
pub async fn inspect_relocation_path_cmd(
    path: String,
    state: State<'_, AppState>,
) -> Result<RelocationCandidate, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    tauri::async_runtime::spawn_blocking(move || inspect_custom_relocation_path(&path))
        .await
        .map_err(|e| format!("Relocation path inspect panicked: {e}"))?
}

#[tauri::command]
pub async fn execute_relocation_cmd(
    request: RelocationRequest,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<RelocationResult, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);

    tauri::async_runtime::spawn_blocking(move || {
        execute_relocation(&request, &cancel, move |event| {
            let _ = on_progress.send(event);
        })
    })
    .await
    .map_err(|e| format!("Relocation task panicked: {e}"))?
}

#[tauri::command]
pub async fn restore_relocation_cmd(
    record_id: String,
    on_progress: Channel<ProgressEvent>,
    state: State<'_, AppState>,
) -> Result<RelocationResult, String> {
    let _guard = ActiveTaskGuard::acquire(&state);
    let cancel = state.cancel_flag.clone();
    cancel.store(false, Ordering::Relaxed);

    tauri::async_runtime::spawn_blocking(move || {
        restore_relocation(&record_id, &cancel, move |event| {
            let _ = on_progress.send(event);
        })
    })
    .await
    .map_err(|e| format!("Restore relocation task panicked: {e}"))?
}

#[tauri::command]
pub fn remove_relocation_record_cmd(record_id: String) -> Result<Vec<RelocatedRecord>, String> {
    remove_relocation_record(&record_id)
}

#[tauri::command]
pub async fn check_latest_release() -> Result<crate::updater::AppUpdateInfo, String> {
    crate::updater::check_latest_github_release().await
}
