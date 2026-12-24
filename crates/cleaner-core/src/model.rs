use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanCategory {
    SystemTemp,
    AppCache,
    ChatMedia,
    DevPackageCache,
    DevBuildArtifact,
    AiModel,
    ContainerCache,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Safe,
    Review,
    Caution,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeleteMode {
    Trash,
    Permanent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanItem {
    pub id: String,
    pub rule_id: String,
    pub name: String,
    pub description: String,
    pub category: ScanCategory,
    pub risk: RiskLevel,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub last_modified_days: Option<u64>,
    pub default_selected: bool,
    pub contents_only: bool,
    pub notes: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanSummary {
    pub items: Vec<ScanItem>,
    pub total_size_bytes: u64,
    pub total_files: u64,
    pub skipped_entries: u64,
    pub duration_ms: u64,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    pub phase: String,
    pub current_rule: String,
    pub current_path: String,
    pub scanned_items: usize,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub total_items: Option<usize>,
    pub found_bytes: u64,
    pub percent: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanTargetRequest {
    pub path: String,
    pub size_bytes: u64,
    #[serde(default)]
    pub file_count: u64,
    pub rule_id: String,
    pub name: String,
    #[serde(default)]
    pub contents_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanItemOutcome {
    pub path: String,
    pub name: String,
    pub freed_bytes: u64,
    pub success: bool,
    pub dry_run: bool,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanReport {
    pub mode: DeleteMode,
    pub dry_run: bool,
    pub total_freed_bytes: u64,
    pub succeeded: usize,
    pub failed: usize,
    pub outcomes: Vec<CleanItemOutcome>,
    pub timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AuditEntry {
    pub timestamp: String,
    pub mode: DeleteMode,
    pub total_freed_bytes: u64,
    pub succeeded: usize,
    pub failed: usize,
    pub paths: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub kind: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub is_removable: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    pub os: String,
    pub arch: String,
    pub app_version: String,
    pub has_full_disk_access: bool,
    pub needs_full_disk_access_hint: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateFile {
    pub path: String,
    pub file_name: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub modified_timestamp: Option<i64>,
    pub is_recommended_keep: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub hash: String,
    pub size_bytes: u64,
    pub wasted_bytes: u64,
    pub files: Vec<DuplicateFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateScanSummary {
    pub groups: Vec<DuplicateGroup>,
    pub total_files_scanned: u64,
    pub total_duplicate_files: u64,
    pub total_wasted_bytes: u64,
    pub skipped_entries: u64,
    pub duration_ms: u64,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageNode {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub dir_count: u64,
    pub is_dir: bool,
    pub is_virtual_other: bool,
    pub percentage: f64,
    pub children: Vec<StorageNode>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LargeFileEntry {
    pub name: String,
    pub path: String,
    pub parent_dir: String,
    pub size_bytes: u64,
    pub extension: String,
    pub last_modified_days: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExtensionStat {
    pub extension: String,
    pub size_bytes: u64,
    pub file_count: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageAnalysisSummary {
    pub root: StorageNode,
    pub large_files: Vec<LargeFileEntry>,
    pub total_matching_large_files: u64,
    pub stale_large_files: Vec<LargeFileEntry>,
    pub top_extensions: Vec<ExtensionStat>,
    pub total_size_bytes: u64,
    pub total_files: u64,
    pub total_dirs: u64,
    pub skipped_entries: u64,
    pub duration_ms: u64,
    pub cancelled: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HealthStatus {
    Healthy,
    Warning,
    Critical,
    Unknown,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PhysicalDriveHealth {
    pub id: String,
    pub model: String,
    pub serial_number: Option<String>,
    pub media_type: String,
    pub bus_type: Option<String>,
    pub size_bytes: u64,
    pub health_status: HealthStatus,
    pub smart_status_raw: String,
    pub temperature_c: Option<i32>,
    pub wear_percent: Option<u8>,
    pub power_on_hours: Option<u64>,
    pub read_errors: Option<u64>,
    pub write_errors: Option<u64>,
    pub source: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskHealthReport {
    pub drives: Vec<PhysicalDriveHealth>,
    pub volumes: Vec<DiskInfo>,
    pub is_elevated: bool,
    pub elevated_hint: Option<String>,
    pub checked_at: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DiskMaintenanceAction {
    Verify,
    Repair,
    Trim,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceLogEvent {
    pub line: String,
    pub is_error: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskMaintenanceResult {
    pub action: DiskMaintenanceAction,
    pub mount_point: String,
    pub success: bool,
    pub requires_admin: bool,
    pub exit_code: Option<i32>,
    pub summary: String,
    pub logs: Vec<String>,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AppInstallSource {
    WindowsRegistry,
    WindowsStore,
    ExternalPortable,
    MacosBundle,
    LinuxPackage,
    LinuxFlatpak,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRelatedPath {
    pub path: String,
    pub label: String,
    pub kind: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub risk: RiskLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLeftoverItem {
    pub id: String,
    pub app_name: String,
    pub path: String,
    pub location_label: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub last_modified_days: Option<u64>,
    pub reason: String,
    pub risk: RiskLevel,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApp {
    pub id: String,
    pub name: String,
    pub publisher: Option<String>,
    pub version: Option<String>,
    pub install_date: Option<String>,
    pub estimated_size_bytes: Option<u64>,
    pub measured_install_bytes: Option<u64>,
    pub related_data_bytes: u64,
    pub total_footprint_bytes: Option<u64>,
    pub install_location: Option<String>,
    pub icon_data_url: Option<String>,
    pub related_paths: Vec<AppRelatedPath>,
    pub has_quiet_uninstall: bool,
    pub source: AppInstallSource,
    pub scope: String,
    pub is_system_component: bool,
    pub can_uninstall: bool,
    #[serde(default)]
    pub drive_letter: Option<String>,
    #[serde(default)]
    pub drive_label: Option<String>,
    #[serde(default)]
    pub is_external_drive: bool,
    #[serde(default)]
    pub is_drive_offline: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledAppsSummary {
    pub apps: Vec<InstalledApp>,
    pub total_apps: usize,
    pub total_known_size_bytes: u64,
    pub is_deep_scan: bool,
    pub store_apps_count: usize,
    pub total_related_data_bytes: u64,
    pub orphaned_leftovers: Vec<AppLeftoverItem>,
    pub total_leftover_bytes: u64,
    pub cancelled: bool,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallAppResult {
    pub app_id: String,
    pub app_name: String,
    pub success: bool,
    pub launched_interactive: bool,
    pub exit_code: Option<i32>,
    pub requires_admin: bool,
    pub message: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RelocationMode {
    Junction,
    PlainMove,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RelocationCategory {
    ChatApp,
    AiDev,
    UserFolder,
    InstalledApp,
    Custom,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelocationCandidate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub category: RelocationCategory,
    pub source_path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub is_already_linked: bool,
    pub link_target: Option<String>,
    pub recommended_mode: RelocationMode,
    pub app_setting_hint: Option<String>,
    pub process_names: Vec<String>,
    pub is_process_running: bool,
    #[serde(default)]
    pub requires_admin: bool,
    #[serde(default)]
    pub is_installed_app: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelocatedRecord {
    pub id: String,
    pub name: String,
    pub source_path: String,
    pub dest_path: String,
    pub mode: RelocationMode,
    pub size_bytes: u64,
    pub file_count: u64,
    pub moved_at: String,
    pub is_active_link: bool,
    #[serde(default)]
    pub process_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelocationScanSummary {
    pub candidates: Vec<RelocationCandidate>,
    #[serde(default)]
    pub app_candidates: Vec<RelocationCandidate>,
    pub records: Vec<RelocatedRecord>,
    pub total_movable_bytes: u64,
    #[serde(default)]
    pub is_elevated: bool,
    pub duration_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelocationRequest {
    pub source_path: String,
    pub dest_path: String,
    pub mode: RelocationMode,
    pub name: String,
    #[serde(default)]
    pub process_names: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RelocationResult {
    pub success: bool,
    pub source_path: String,
    pub dest_path: String,
    pub mode: RelocationMode,
    pub bytes_moved: u64,
    pub files_moved: u64,
    pub duration_ms: u64,
    pub message: String,
    pub record: Option<RelocatedRecord>,
}
