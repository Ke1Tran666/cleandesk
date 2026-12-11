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
    pub found_bytes: u64,
    pub percent: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanTargetRequest {
    pub path: String,
    pub size_bytes: u64,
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
