import { Channel, invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl, revealItemInDir } from "@tauri-apps/plugin-opener";
import { check, type Update } from "@tauri-apps/plugin-updater";
import type {
  AppConfig,
  AppLeftoverItem,
  AppUpdateInfo,
  AuditEntry,
  CleanReport,
  CleanTargetRequest,
  DeleteMode,
  DiskHealthReport,
  DiskInfo,
  DiskMaintenanceAction,
  DiskMaintenanceResult,
  DuplicateScanSummary,
  InstalledAppsSummary,
  MaintenanceLogEvent,
  PlatformInfo,
  ProgressEvent,
  RelocatedRecord,
  RelocationCandidate,
  RelocationRequest,
  RelocationResult,
  RelocationScanSummary,
  ScanScope,
  ScanSummary,
  StorageAnalysisSummary,
  UninstallAppResult,
} from "@/types/cleaner";

export async function getPlatformInfo(): Promise<PlatformInfo> {
  return invoke<PlatformInfo>("get_platform_info");
}

export async function getDisks(): Promise<DiskInfo[]> {
  return invoke<DiskInfo[]>("get_disks");
}

export async function getDiskHealth(): Promise<DiskHealthReport> {
  return invoke<DiskHealthReport>("get_disk_health");
}

export async function runDiskMaintenance(
  mountPoint: string,
  action: DiskMaintenanceAction,
  onLog: (event: MaintenanceLogEvent) => void
): Promise<DiskMaintenanceResult> {
  const channel = new Channel<MaintenanceLogEvent>();
  channel.onmessage = onLog;
  return invoke<DiskMaintenanceResult>("run_disk_maintenance_cmd", {
    mountPoint,
    action,
    onLog: channel,
  });
}

export async function getConfig(): Promise<AppConfig> {
  return invoke<AppConfig>("get_config");
}

export async function updateConfig(config: AppConfig): Promise<void> {
  return invoke<void>("update_config", { config });
}

export async function getAuditLogs(limit = 15): Promise<AuditEntry[]> {
  return invoke<AuditEntry[]>("get_audit_logs", { limit });
}

export async function startScan(
  scope: ScanScope,
  onProgress: (event: ProgressEvent) => void
): Promise<ScanSummary> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<ScanSummary>("start_scan", { scope, onProgress: channel });
}

export async function startDuplicateScan(
  roots: string[],
  minSizeBytes: number,
  onProgress: (event: ProgressEvent) => void
): Promise<DuplicateScanSummary> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<DuplicateScanSummary>("start_duplicate_scan", {
    roots,
    minSizeBytes,
    onProgress: channel,
  });
}

export async function startStorageAnalysis(
  rootPath: string,
  largeFileMinBytes: number,
  staleDays: number,
  onProgress: (event: ProgressEvent) => void
): Promise<StorageAnalysisSummary> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<StorageAnalysisSummary>("start_storage_analysis", {
    rootPath,
    largeFileMinBytes,
    staleDays,
    onProgress: channel,
  });
}

export async function startClean(
  targets: CleanTargetRequest[],
  mode: DeleteMode,
  dryRun: boolean,
  onProgress: (event: ProgressEvent) => void
): Promise<CleanReport> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<CleanReport>("start_clean", {
    targets,
    mode,
    dryRun,
    onProgress: channel,
  });
}

export async function cancelOperation(): Promise<void> {
  return invoke<void>("cancel_operation");
}

export async function openMacOsFdaSettings(): Promise<void> {
  return invoke<void>("open_macos_fda_settings");
}

export async function relaunchAsAdmin(): Promise<boolean> {
  return invoke<boolean>("relaunch_as_admin");
}

export async function getInstalledApps(): Promise<InstalledAppsSummary> {
  return invoke<InstalledAppsSummary>("get_installed_apps");
}

export async function startDeepAppScan(
  onProgress: (event: ProgressEvent) => void
): Promise<InstalledAppsSummary> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<InstalledAppsSummary>("start_deep_app_scan", { onProgress: channel });
}

export async function scanAppLeftovers(
  appName: string,
  publisher: string | null,
  installLocation: string | null
): Promise<AppLeftoverItem[]> {
  return invoke<AppLeftoverItem[]>("scan_app_leftovers_cmd", {
    appName,
    publisher,
    installLocation,
  });
}

export async function uninstallApp(appId: string, quiet: boolean): Promise<UninstallAppResult> {
  return invoke<UninstallAppResult>("uninstall_app_cmd", { appId, quiet });
}

export async function scanRelocationCandidates(): Promise<RelocationScanSummary> {
  return invoke<RelocationScanSummary>("scan_relocation_candidates_cmd");
}

export async function inspectRelocationPath(path: string): Promise<RelocationCandidate> {
  return invoke<RelocationCandidate>("inspect_relocation_path_cmd", { path });
}

export async function executeRelocation(
  request: RelocationRequest,
  onProgress: (event: ProgressEvent) => void
): Promise<RelocationResult> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<RelocationResult>("execute_relocation_cmd", {
    request,
    onProgress: channel,
  });
}

export async function restoreRelocation(
  recordId: string,
  onProgress: (event: ProgressEvent) => void
): Promise<RelocationResult> {
  const channel = new Channel<ProgressEvent>();
  channel.onmessage = onProgress;
  return invoke<RelocationResult>("restore_relocation_cmd", {
    recordId,
    onProgress: channel,
  });
}

export async function removeRelocationRecord(recordId: string): Promise<RelocatedRecord[]> {
  return invoke<RelocatedRecord[]>("remove_relocation_record_cmd", { recordId });
}

export async function setWindowAppearance(
  theme: "dark" | "light",
  surfaceStyle?: string
): Promise<void> {
  try {
    await invoke<void>("set_window_appearance", {
      theme,
      surfaceStyle: surfaceStyle ?? "default",
    });
  } catch {
    // Ignore when running outside Tauri desktop runtime (e.g. Vite browser preview)
  }
}

export async function pickFolder(): Promise<string | null> {
  const result = await open({ directory: true, multiple: false });
  return typeof result === "string" ? result : null;
}

export async function revealInFileManager(path: string): Promise<void> {
  await revealItemInDir(path);
}

export async function openExternalUrl(url: string): Promise<void> {
  await openUrl(url);
}

let cachedPendingUpdate: Update | null = null;

export async function checkForAppUpdate(): Promise<AppUpdateInfo> {
  cachedPendingUpdate = null;

  // Run both GitHub Releases check (always works without signing keys) and
  // Tauri native signed updater check in parallel.
  const [githubRes, tauriRes] = await Promise.allSettled([
    invoke<AppUpdateInfo>("check_latest_release"),
    check(),
  ]);

  const ghInfo = githubRes.status === "fulfilled" ? githubRes.value : null;
  const nativeUpdate = tauriRes.status === "fulfilled" ? tauriRes.value : null;

  if (nativeUpdate?.available) {
    cachedPendingUpdate = nativeUpdate;
    const isStoreInstall = ghInfo?.isStoreInstall ?? false;
    return {
      available: true,
      currentVersion: ghInfo?.currentVersion ?? nativeUpdate.currentVersion,
      latestVersion: nativeUpdate.version,
      releaseName: ghInfo?.releaseName || `CleanDesk v${nativeUpdate.version}`,
      releaseNotes: nativeUpdate.body || ghInfo?.releaseNotes || "",
      publishedAt: nativeUpdate.date ?? ghInfo?.publishedAt ?? null,
      releaseUrl:
        ghInfo?.releaseUrl || "https://github.com/Ke1Tran666/cleandesk/releases/latest",
      downloadUrl: ghInfo?.downloadUrl ?? null,
      storeUrl: ghInfo?.storeUrl ?? null,
      isStoreInstall,
      canAutoInstall: !isStoreInstall,
      checkedAt: new Date().toISOString(),
    };
  }

  if (ghInfo) {
    return ghInfo;
  }

  const errMsg =
    githubRes.status === "rejected"
      ? String(githubRes.reason)
      : tauriRes.status === "rejected"
      ? String(tauriRes.reason)
      : "Unable to check for updates";
  throw new Error(errMsg);
}

export async function installPendingAppUpdate(
  onProgress?: (percent: number) => void
): Promise<boolean> {
  if (!cachedPendingUpdate) return false;
  let totalBytes = 0;
  let downloadedBytes = 0;

  await cachedPendingUpdate.downloadAndInstall((event) => {
    if (event.event === "Started") {
      totalBytes = event.data.contentLength ?? 0;
      downloadedBytes = 0;
      onProgress?.(0);
    } else if (event.event === "Progress") {
      downloadedBytes += event.data.chunkLength;
      if (totalBytes > 0) {
        onProgress?.(Math.min(99, Math.round((downloadedBytes / totalBytes) * 100)));
      }
    } else if (event.event === "Finished") {
      onProgress?.(100);
    }
  });
  cachedPendingUpdate = null;
  return true;
}
