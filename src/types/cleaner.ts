export type ScanCategory =
  | "system_temp"
  | "app_cache"
  | "chat_media"
  | "dev_package_cache"
  | "dev_build_artifact"
  | "ai_model"
  | "container_cache";

export type RiskLevel = "safe" | "review" | "caution";

export type DeleteMode = "trash" | "permanent";

export type ScanScope = "all" | "smart" | "dev_ai";

export interface ScanItem {
  id: string;
  ruleId: string;
  name: string;
  description: string;
  category: ScanCategory;
  risk: RiskLevel;
  path: string;
  sizeBytes: number;
  fileCount: number;
  lastModifiedDays: number | null;
  defaultSelected: boolean;
  contentsOnly: boolean;
  notes: string | null;
}

export interface ScanSummary {
  items: ScanItem[];
  totalSizeBytes: number;
  totalFiles: number;
  skippedEntries: number;
  durationMs: number;
  cancelled: boolean;
}

export interface ProgressEvent {
  phase: string;
  currentRule: string;
  currentPath: string;
  scannedItems: number;
  totalItems?: number;
  foundBytes: number;
  percent: number;
}

export interface CleanTargetRequest {
  path: string;
  sizeBytes: number;
  fileCount?: number;
  ruleId: string;
  name: string;
  contentsOnly: boolean;
}

export interface CleanItemOutcome {
  path: string;
  name: string;
  freedBytes: number;
  success: boolean;
  dryRun: boolean;
  error: string | null;
}

export interface CleanReport {
  mode: DeleteMode;
  dryRun: boolean;
  totalFreedBytes: number;
  succeeded: number;
  failed: number;
  outcomes: CleanItemOutcome[];
  timestamp: string;
}

export interface AuditEntry {
  timestamp: string;
  mode: DeleteMode;
  totalFreedBytes: number;
  succeeded: number;
  failed: number;
  paths: string[];
}

export interface DiskInfo {
  name: string;
  mountPoint: string;
  fileSystem: string;
  kind: string;
  totalBytes: number;
  availableBytes: number;
  usedBytes: number;
  isRemovable: boolean;
}

export interface PlatformInfo {
  os: string;
  arch: string;
  appVersion: string;
  hasFullDiskAccess: boolean;
  needsFullDiskAccessHint: boolean;
}

export interface AppUpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  publishedAt: string | null;
  releaseUrl: string;
  downloadUrl: string | null;
  storeUrl: string | null;
  isStoreInstall: boolean;
  canAutoInstall: boolean;
  checkedAt: string;
}

export type ThemePreference = "dark" | "light" | "system";
export type SurfaceStyle = "default" | "glass" | "crystal" | "frosted";
export type UiMode = "basic" | "advanced";

export interface AppConfig {
  language: "vi" | "en";
  theme: ThemePreference;
  surfaceStyle: SurfaceStyle;
  projectRoots: string[];
  whitelistPaths: string[];
  staleArtifactDays: number;
  maxProjectScanDepth: number;
  checkUpdatesOnStart: boolean;
}

export interface DuplicateFile {
  path: string;
  fileName: string;
  parentDir: string;
  sizeBytes: number;
  modifiedTimestamp: number | null;
  isRecommendedKeep: boolean;
}

export interface DuplicateGroup {
  hash: string;
  sizeBytes: number;
  wastedBytes: number;
  files: DuplicateFile[];
}

export interface DuplicateScanSummary {
  groups: DuplicateGroup[];
  totalFilesScanned: number;
  totalDuplicateFiles: number;
  totalWastedBytes: number;
  skippedEntries: number;
  durationMs: number;
  cancelled: boolean;
}

export interface StorageNode {
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  dirCount: number;
  isDir: boolean;
  isVirtualOther: boolean;
  percentage: number;
  children: StorageNode[];
}

export interface LargeFileEntry {
  name: string;
  path: string;
  parentDir: string;
  sizeBytes: number;
  extension: string;
  lastModifiedDays: number | null;
}

export interface ExtensionStat {
  extension: string;
  sizeBytes: number;
  fileCount: number;
}

export interface StorageAnalysisSummary {
  root: StorageNode;
  largeFiles: LargeFileEntry[];
  totalMatchingLargeFiles: number;
  staleLargeFiles: LargeFileEntry[];
  topExtensions: ExtensionStat[];
  totalSizeBytes: number;
  totalFiles: number;
  totalDirs: number;
  skippedEntries: number;
  durationMs: number;
  cancelled: boolean;
}

export type HealthStatus = "healthy" | "warning" | "critical" | "unknown";

export interface PhysicalDriveHealth {
  id: string;
  model: string;
  serialNumber: string | null;
  mediaType: string;
  busType: string | null;
  sizeBytes: number;
  healthStatus: HealthStatus;
  smartStatusRaw: string;
  temperatureC: number | null;
  wearPercent: number | null;
  powerOnHours: number | null;
  readErrors: number | null;
  writeErrors: number | null;
  source: string;
}

export interface DiskHealthReport {
  drives: PhysicalDriveHealth[];
  volumes: DiskInfo[];
  isElevated: boolean;
  elevatedHint: string | null;
  checkedAt: string;
}

export type DiskMaintenanceAction = "verify" | "repair" | "trim";

export interface MaintenanceLogEvent {
  line: string;
  isError: boolean;
}

export interface DiskMaintenanceResult {
  action: DiskMaintenanceAction;
  mountPoint: string;
  success: boolean;
  requiresAdmin: boolean;
  exitCode: number | null;
  summary: string;
  logs: string[];
  durationMs: number;
}

export type AppInstallSource =
  | "windows_registry"
  | "windows_store"
  | "external_portable"
  | "macos_bundle"
  | "linux_package"
  | "linux_flatpak";

export interface AppRelatedPath {
  path: string;
  label: string;
  kind: string;
  sizeBytes: number;
  fileCount: number;
  risk: RiskLevel;
}

export interface AppLeftoverItem {
  id: string;
  appName: string;
  path: string;
  locationLabel: string;
  sizeBytes: number;
  fileCount: number;
  lastModifiedDays: number | null;
  reason: string;
  risk: RiskLevel;
}

export interface InstalledApp {
  id: string;
  name: string;
  publisher: string | null;
  version: string | null;
  installDate: string | null;
  estimatedSizeBytes: number | null;
  measuredInstallBytes: number | null;
  relatedDataBytes: number;
  totalFootprintBytes: number | null;
  installLocation: string | null;
  iconDataUrl: string | null;
  relatedPaths: AppRelatedPath[];
  hasQuietUninstall: boolean;
  source: AppInstallSource;
  scope: "user" | "system" | string;
  isSystemComponent: boolean;
  canUninstall: boolean;
  driveLetter?: string | null;
  driveLabel?: string | null;
  isExternalDrive?: boolean;
  isDriveOffline?: boolean;
}

export interface InstalledAppsSummary {
  apps: InstalledApp[];
  totalApps: number;
  totalKnownSizeBytes: number;
  isDeepScan: boolean;
  storeAppsCount: number;
  totalRelatedDataBytes: number;
  orphanedLeftovers: AppLeftoverItem[];
  totalLeftoverBytes: number;
  cancelled: boolean;
  durationMs: number;
}

export interface UninstallAppResult {
  appId: string;
  appName: string;
  success: boolean;
  launchedInteractive: boolean;
  exitCode: number | null;
  requiresAdmin: boolean;
  message: string;
}

export type RelocationMode = "junction" | "plain_move";

export type RelocationCategory = "chat_app" | "ai_dev" | "user_folder" | "installed_app" | "custom";

export interface RelocationCandidate {
  id: string;
  name: string;
  description: string;
  category: RelocationCategory;
  sourcePath: string;
  sizeBytes: number;
  fileCount: number;
  isAlreadyLinked: boolean;
  linkTarget: string | null;
  recommendedMode: RelocationMode;
  appSettingHint: string | null;
  processNames: string[];
  isProcessRunning: boolean;
  requiresAdmin: boolean;
  isInstalledApp: boolean;
}

export interface RelocatedRecord {
  id: string;
  name: string;
  sourcePath: string;
  destPath: string;
  mode: RelocationMode;
  sizeBytes: number;
  fileCount: number;
  movedAt: string;
  isActiveLink: boolean;
  processNames: string[];
}

export interface RelocationScanSummary {
  candidates: RelocationCandidate[];
  appCandidates: RelocationCandidate[];
  records: RelocatedRecord[];
  totalMovableBytes: number;
  isElevated: boolean;
  durationMs: number;
}

export interface RelocationRequest {
  sourcePath: string;
  destPath: string;
  mode: RelocationMode;
  name: string;
  processNames: string[];
}

export interface RelocationResult {
  success: boolean;
  sourcePath: string;
  destPath: string;
  mode: RelocationMode;
  bytesMoved: number;
  filesMoved: number;
  durationMs: number;
  message: string;
  record: RelocatedRecord | null;
}
