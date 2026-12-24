import { create } from "zustand";
import {
  applySurfaceStyleToDocument,
  applyThemeToDocument,
  getInitialStoredSurfaceStyle,
  getInitialStoredTheme,
  normalizeSurfaceStyle,
} from "@/lib/theme";
import {
  cancelOperation,
  checkForAppUpdate,
  executeRelocation,
  getAuditLogs,
  getConfig,
  getDiskHealth,
  getDisks,
  getInstalledApps,
  getPlatformInfo,
  installPendingAppUpdate,
  removeRelocationRecord,
  restoreRelocation,
  scanAppLeftovers,
  scanRelocationCandidates,
  startClean,
  startDeepAppScan,
  startDuplicateScan,
  startScan,
  startStorageAnalysis,
  uninstallApp,
  updateConfig,
} from "@/lib/tauri";
import type {
  AppConfig,
  AppLeftoverItem,
  AppUpdateInfo,
  AuditEntry,
  CleanReport,
  DeleteMode,
  DiskHealthReport,
  DiskInfo,
  DuplicateScanSummary,
  InstalledAppsSummary,
  PlatformInfo,
  ProgressEvent,
  RelocationRequest,
  RelocationResult,
  RelocationScanSummary,
  ScanItem,
  ScanScope,
  ScanSummary,
  StorageAnalysisSummary,
  UiMode,
  UninstallAppResult,
} from "@/types/cleaner";

export type NavTab =
  | "dashboard"
  | "full_scan"
  | "smart"
  | "dev_ai"
  | "duplicates"
  | "apps"
  | "analyzer"
  | "relocator"
  | "health"
  | "roadmap"
  | "settings";

const SMART_CATEGORY_SET = new Set(["system_temp", "app_cache", "chat_media"]);
const UI_MODE_STORAGE_KEY = "cleandesk-ui-mode";

const ADVANCED_ONLY_TABS: NavTab[] = ["full_scan", "dev_ai", "relocator", "health", "roadmap"];

function getInitialUiMode(): UiMode {
  try {
    return localStorage.getItem(UI_MODE_STORAGE_KEY) === "advanced" ? "advanced" : "basic";
  } catch {
    return "basic";
  }
}

interface CleanerState {
  activeTab: NavTab;
  uiMode: UiMode;
  platform: PlatformInfo | null;
  disks: DiskInfo[];
  config: AppConfig;
  auditLogs: AuditEntry[];
  scanSummary: ScanSummary | null;
  scannedScopes: Set<ScanScope>;
  lastScanScope: ScanScope | null;
  selectedIds: Set<string>;
  dupRoots: string[];
  dupMinSizeBytes: number;
  dupSummary: DuplicateScanSummary | null;
  dupSelectedPaths: Set<string>;
  analyzerRoot: string;
  analyzerLargeMinBytes: number;
  analyzerSummary: StorageAnalysisSummary | null;
  diskHealth: DiskHealthReport | null;
  isLoadingHealth: boolean;
  installedApps: InstalledAppsSummary | null;
  isLoadingApps: boolean;
  isDeepScanningApps: boolean;
  uninstallingAppId: string | null;
  lastUninstallResult: UninstallAppResult | null;
  postUninstallLeftovers: { appName: string; items: AppLeftoverItem[] } | null;
  relocationSummary: RelocationScanSummary | null;
  isLoadingRelocations: boolean;
  isRelocating: boolean;
  lastRelocationResult: RelocationResult | null;
  pendingRelocationPath: string | null;
  isScanning: boolean;
  isCleaning: boolean;
  progress: ProgressEvent | null;
  lastReport: CleanReport | null;
  error: string | null;
  updateInfo: AppUpdateInfo | null;
  isCheckingUpdate: boolean;
  isInstallingUpdate: boolean;
  updateDownloadPercent: number | null;
  updateInstalled: boolean;
  updateError: string | null;
  updateBannerDismissed: boolean;

  setActiveTab: (tab: NavTab) => void;
  setUiMode: (mode: UiMode) => void;
  bootstrap: () => Promise<void>;
  refreshSystem: () => Promise<void>;
  saveAppConfig: (next: AppConfig) => Promise<void>;
  addWhitelistPath: (path: string) => Promise<void>;
  checkForUpdates: (opts?: { silent?: boolean }) => Promise<AppUpdateInfo | null>;
  installAvailableUpdate: () => Promise<boolean>;
  dismissUpdateBanner: () => void;
  runScanScope: (scope: ScanScope) => Promise<void>;
  runCleanSelected: (mode: DeleteMode, dryRun: boolean) => Promise<CleanReport | null>;
  addDupRoot: (path: string) => void;
  removeDupRoot: (path: string) => void;
  setDupMinSizeBytes: (bytes: number) => void;
  runDuplicateScanAction: () => Promise<void>;
  toggleDupSelect: (groupHash: string, path: string) => boolean;
  autoSelectDuplicates: () => void;
  clearDupSelection: () => void;
  runCleanDuplicates: (mode: DeleteMode, dryRun: boolean) => Promise<CleanReport | null>;
  setAnalyzerRoot: (path: string) => void;
  setAnalyzerLargeMinBytes: (bytes: number) => void;
  runStorageAnalysisAction: (overrideRoot?: string, overrideMinBytes?: number) => Promise<void>;
  runCleanCustomItems: (
    items: ScanItem[],
    mode: DeleteMode,
    dryRun: boolean
  ) => Promise<CleanReport | null>;
  loadDiskHealth: () => Promise<void>;
  loadInstalledApps: () => Promise<void>;
  runDeepAppScanAction: () => Promise<void>;
  runUninstallApp: (appId: string, quiet: boolean) => Promise<UninstallAppResult | null>;
  dismissUninstallResult: () => void;
  dismissPostUninstallLeftovers: () => void;
  removeCleanedAppPaths: (cleanedPaths: Set<string>) => void;
  loadRelocationCandidates: () => Promise<void>;
  runRelocationAction: (request: RelocationRequest) => Promise<RelocationResult | null>;
  runRestoreRelocationAction: (recordId: string) => Promise<RelocationResult | null>;
  removeRelocationRecordAction: (recordId: string) => Promise<void>;
  openRelocatorWithPath: (path: string) => void;
  clearPendingRelocationPath: () => void;
  dismissRelocationResult: () => void;
  cancelActiveTask: () => Promise<void>;
  toggleSelect: (id: string) => void;
  selectSafeOnly: (items: ScanItem[]) => void;
  selectAllVisible: (items: ScanItem[]) => void;
  clearSelection: () => void;
  dismissReport: () => void;
}

const fallbackConfig: AppConfig = {
  language: "vi",
  theme: getInitialStoredTheme(),
  surfaceStyle: getInitialStoredSurfaceStyle(),
  projectRoots: [],
  whitelistPaths: [],
  staleArtifactDays: 14,
  maxProjectScanDepth: 5,
  checkUpdatesOnStart: true,
};

export const useCleanerStore = create<CleanerState>((set, get) => ({
  activeTab: "dashboard",
  uiMode: getInitialUiMode(),
  platform: null,
  disks: [],
  config: fallbackConfig,
  auditLogs: [],
  scanSummary: null,
  scannedScopes: new Set(),
  lastScanScope: null,
  selectedIds: new Set(),
  dupRoots: [],
  dupMinSizeBytes: 100 * 1024,
  dupSummary: null,
  dupSelectedPaths: new Set(),
  analyzerRoot: "",
  analyzerLargeMinBytes: 50 * 1024 * 1024,
  analyzerSummary: null,
  diskHealth: null,
  isLoadingHealth: false,
  installedApps: null,
  isLoadingApps: false,
  isDeepScanningApps: false,
  uninstallingAppId: null,
  lastUninstallResult: null,
  postUninstallLeftovers: null,
  relocationSummary: null,
  isLoadingRelocations: false,
  isRelocating: false,
  lastRelocationResult: null,
  pendingRelocationPath: null,
  isScanning: false,
  isCleaning: false,
  progress: null,
  lastReport: null,
  error: null,
  updateInfo: null,
  isCheckingUpdate: false,
  isInstallingUpdate: false,
  updateDownloadPercent: null,
  updateInstalled: false,
  updateError: null,
  updateBannerDismissed: false,

  setActiveTab: (tab) => set({ activeTab: tab }),

  setUiMode: (mode) => {
    try {
      localStorage.setItem(UI_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage restriction
    }
    const { activeTab } = get();
    const shouldResetTab = mode === "basic" && ADVANCED_ONLY_TABS.includes(activeTab);
    set({
      uiMode: mode,
      ...(shouldResetTab ? { activeTab: "dashboard" } : {}),
    });
  },

  bootstrap: async () => {
    try {
      const [platform, disks, cfg, auditLogs] = await Promise.all([
        getPlatformInfo(),
        getDisks(),
        getConfig(),
        getAuditLogs(15),
      ]);
      const normalizedTheme =
        cfg.theme === "light" || cfg.theme === "system" ? cfg.theme : "dark";
      const normalizedSurface = normalizeSurfaceStyle(cfg.surfaceStyle);
      applyThemeToDocument(normalizedTheme);
      applySurfaceStyleToDocument(normalizedSurface);
      set({
        platform,
        disks,
        config: {
          ...fallbackConfig,
          ...cfg,
          language: cfg.language === "en" ? "en" : "vi",
          theme: normalizedTheme,
          surfaceStyle: normalizedSurface,
        },
        auditLogs,
        error: null,
      });

      const shouldAutoCheck = cfg.checkUpdatesOnStart ?? true;
      if (shouldAutoCheck) {
        setTimeout(() => {
          void get().checkForUpdates({ silent: true });
        }, 2000);
      }
    } catch (e) {
      set({ error: String(e) });
    }
  },

  checkForUpdates: async (opts) => {
    if (get().isCheckingUpdate) return get().updateInfo;
    set({
      isCheckingUpdate: true,
      updateError: null,
      ...(opts?.silent ? {} : { updateBannerDismissed: false }),
    });
    try {
      const info = await checkForAppUpdate();
      set({
        updateInfo: info,
        isCheckingUpdate: false,
        updateError: null,
      });
      return info;
    } catch (e) {
      set({
        isCheckingUpdate: false,
        updateError: opts?.silent ? null : String(e),
      });
      return null;
    }
  },

  installAvailableUpdate: async () => {
    if (get().isInstallingUpdate) return false;
    set({ isInstallingUpdate: true, updateDownloadPercent: 0, updateError: null });
    try {
      const ok = await installPendingAppUpdate((pct) => {
        set({ updateDownloadPercent: pct });
      });
      set({
        isInstallingUpdate: false,
        updateDownloadPercent: ok ? 100 : null,
        updateInstalled: ok,
      });
      return ok;
    } catch (e) {
      set({
        isInstallingUpdate: false,
        updateDownloadPercent: null,
        updateError: String(e),
      });
      return false;
    }
  },

  dismissUpdateBanner: () => set({ updateBannerDismissed: true }),

  refreshSystem: async () => {
    try {
      const [disks, auditLogs] = await Promise.all([getDisks(), getAuditLogs(15)]);
      set({ disks, auditLogs });
    } catch {
      // ignore transient refresh error
    }
  },

  saveAppConfig: async (next) => {
    const normalizedSurface = normalizeSurfaceStyle(next.surfaceStyle);
    const sanitized: AppConfig = { ...next, surfaceStyle: normalizedSurface };
    applyThemeToDocument(sanitized.theme);
    applySurfaceStyleToDocument(normalizedSurface);
    set({ config: sanitized });
    await updateConfig(sanitized);
  },

  addWhitelistPath: async (path) => {
    const { config, scanSummary, selectedIds } = get();
    if (config.whitelistPaths.includes(path)) return;
    const nextConfig: AppConfig = {
      ...config,
      whitelistPaths: [...config.whitelistPaths, path],
    };
    await updateConfig(nextConfig);
    const nextSelected = new Set(selectedIds);
    const nextSummary = scanSummary
      ? {
          ...scanSummary,
          items: scanSummary.items.filter((item) => {
            if (item.path === path) {
              nextSelected.delete(item.id);
              return false;
            }
            return true;
          }),
        }
      : null;
    set({ config: nextConfig, scanSummary: nextSummary, selectedIds: nextSelected });
  },

  runScanScope: async (scope) => {
    set({
      isScanning: true,
      progress: {
        phase: "scanning",
        currentRule: "",
        currentPath: "",
        scannedItems: 0,
        foundBytes: 0,
        percent: 5,
      },
      lastReport: null,
      error: null,
      lastScanScope: scope,
    });

    try {
      const incoming = await startScan(scope, (ev) => set({ progress: ev }));
      const prevSummary = get().scanSummary;
      const prevSelected = get().selectedIds;
      const prevScopes = new Set(get().scannedScopes);

      let mergedItems: ScanItem[];
      let nextSelected: Set<string>;

      if (scope === "all" || !prevSummary) {
        mergedItems = incoming.items;
        nextSelected = new Set(
          mergedItems.filter((item) => item.defaultSelected).map((item) => item.id)
        );
        if (scope === "all") {
          prevScopes.add("all");
          prevScopes.add("smart");
          prevScopes.add("dev_ai");
        } else {
          prevScopes.add(scope);
        }
      } else {
        // Keep items belonging to the other scope, replace only the rescanned scope
        const keepItem = (item: ScanItem) =>
          scope === "smart"
            ? !SMART_CATEGORY_SET.has(item.category)
            : SMART_CATEGORY_SET.has(item.category);

        const keptItems = prevSummary.items.filter(keepItem);
        mergedItems = [...keptItems, ...incoming.items].sort(
          (a, b) => b.sizeBytes - a.sizeBytes
        );

        nextSelected = new Set<string>();
        for (const item of keptItems) {
          if (prevSelected.has(item.id)) nextSelected.add(item.id);
        }
        for (const item of incoming.items) {
          if (item.defaultSelected) nextSelected.add(item.id);
        }
        prevScopes.add(scope);
        if (prevScopes.has("smart") && prevScopes.has("dev_ai")) {
          prevScopes.add("all");
        }
      }

      const mergedSummary: ScanSummary = {
        ...incoming,
        items: mergedItems,
        totalSizeBytes: mergedItems.reduce((sum, i) => sum + i.sizeBytes, 0),
        totalFiles: mergedItems.reduce((sum, i) => sum + i.fileCount, 0),
      };

      set({
        scanSummary: mergedSummary,
        scannedScopes: prevScopes,
        selectedIds: nextSelected,
        isScanning: false,
        progress: null,
      });
    } catch (e) {
      set({ isScanning: false, progress: null, error: String(e) });
    }
  },

  runCleanSelected: async (mode, dryRun) => {
    const { scanSummary, selectedIds } = get();
    if (!scanSummary) return null;

    const chosen = scanSummary.items.filter((i) => selectedIds.has(i.id));
    if (chosen.length === 0) return null;

    const targets = chosen.map((item) => ({
      path: item.path,
      sizeBytes: item.sizeBytes,
      fileCount: Math.max(1, item.fileCount),
      ruleId: item.ruleId,
      name: item.name,
      contentsOnly: item.contentsOnly,
    }));
    const totalFiles = targets.reduce((sum, t) => sum + t.fileCount, 0);

    set({
      isCleaning: true,
      progress: {
        phase: dryRun ? "dry_run" : "cleaning",
        currentRule: targets[0]?.name ?? "",
        currentPath: targets[0]?.path ?? "",
        scannedItems: 0,
        totalItems: totalFiles,
        foundBytes: 0,
        percent: 0,
      },
      error: null,
    });
    try {
      const report = await startClean(targets, mode, dryRun, (ev) => set({ progress: ev }));
      if (!dryRun) {
        const cleanedPaths = new Set(
          report.outcomes.filter((o) => o.success).map((o) => o.path)
        );
        const remaining = scanSummary.items.filter((i) => !cleanedPaths.has(i.path));
        const nextSelected = new Set(
          Array.from(selectedIds).filter((id) => remaining.some((r) => r.id === id))
        );
        set({
          scanSummary: {
            ...scanSummary,
            items: remaining,
            totalSizeBytes: remaining.reduce((acc, i) => acc + i.sizeBytes, 0),
          },
          selectedIds: nextSelected,
          lastReport: report,
        });
        await get().refreshSystem();
      }
      set({ isCleaning: false, progress: null });
      return report;
    } catch (e) {
      set({ isCleaning: false, progress: null, error: String(e) });
      return null;
    }
  },

  cancelActiveTask: async () => {
    await cancelOperation();
  },

  addDupRoot: (path) => {
    const { dupRoots } = get();
    if (!path || dupRoots.includes(path)) return;
    set({ dupRoots: [...dupRoots, path] });
  },

  removeDupRoot: (path) => {
    set({ dupRoots: get().dupRoots.filter((p) => p !== path) });
  },

  setDupMinSizeBytes: (bytes) => set({ dupMinSizeBytes: Math.max(1, bytes) }),

  runDuplicateScanAction: async () => {
    const { dupRoots, dupMinSizeBytes } = get();
    if (dupRoots.length === 0) return;

    set({
      isScanning: true,
      progress: {
        phase: "dup_stage_1",
        currentRule: "",
        currentPath: "",
        scannedItems: 0,
        foundBytes: 0,
        percent: 5,
      },
      lastReport: null,
      error: null,
    });

    try {
      const summary = await startDuplicateScan(dupRoots, dupMinSizeBytes, (ev) =>
        set({ progress: ev })
      );
      set({
        dupSummary: summary,
        dupSelectedPaths: new Set(),
        isScanning: false,
        progress: null,
      });
    } catch (e) {
      set({ isScanning: false, progress: null, error: String(e) });
    }
  },

  toggleDupSelect: (groupHash, path) => {
    const { dupSummary, dupSelectedPaths } = get();
    if (!dupSummary) return false;

    const next = new Set(dupSelectedPaths);
    if (next.has(path)) {
      next.delete(path);
      set({ dupSelectedPaths: next });
      return true;
    }

    // Safety invariant: always keep at least 1 unselected copy in every group
    const group = dupSummary.groups.find((g) => g.hash === groupHash);
    if (!group) return false;

    const unselectedCount = group.files.filter((f) => !next.has(f.path)).length;
    if (unselectedCount <= 1) {
      return false;
    }

    next.add(path);
    set({ dupSelectedPaths: next });
    return true;
  },

  autoSelectDuplicates: () => {
    const { dupSummary } = get();
    if (!dupSummary) return;
    const next = new Set<string>();
    for (const group of dupSummary.groups) {
      for (const file of group.files) {
        if (!file.isRecommendedKeep) {
          next.add(file.path);
        }
      }
    }
    set({ dupSelectedPaths: next });
  },

  clearDupSelection: () => set({ dupSelectedPaths: new Set() }),

  runCleanDuplicates: async (mode, dryRun) => {
    const { dupSummary, dupSelectedPaths } = get();
    if (!dupSummary || dupSelectedPaths.size === 0) return null;

    const targets = dupSummary.groups.flatMap((g) =>
      g.files
        .filter((f) => dupSelectedPaths.has(f.path))
        .map((f) => ({
          path: f.path,
          sizeBytes: f.sizeBytes,
          fileCount: 1,
          ruleId: "duplicate_file",
          name: f.fileName,
          contentsOnly: false,
        }))
    );
    if (targets.length === 0) return null;

    set({
      isCleaning: true,
      progress: {
        phase: dryRun ? "dry_run" : "cleaning",
        currentRule: targets[0]?.name ?? "",
        currentPath: targets[0]?.path ?? "",
        scannedItems: 0,
        totalItems: targets.length,
        foundBytes: 0,
        percent: 0,
      },
      error: null,
    });
    try {
      const report = await startClean(targets, mode, dryRun, (ev) => set({ progress: ev }));
      if (!dryRun) {
        const cleaned = new Set(report.outcomes.filter((o) => o.success).map((o) => o.path));
        const nextGroups = dupSummary.groups
          .map((g) => {
            const remainingFiles = g.files.filter((f) => !cleaned.has(f.path));
            const dupCount = Math.max(0, remainingFiles.length - 1);
            return {
              ...g,
              files: remainingFiles,
              wastedBytes: g.sizeBytes * dupCount,
            };
          })
          .filter((g) => g.files.length >= 2);

        const nextSelected = new Set(
          Array.from(dupSelectedPaths).filter((p) => !cleaned.has(p))
        );

        set({
          dupSummary: {
            ...dupSummary,
            groups: nextGroups,
            totalDuplicateFiles: nextGroups.reduce(
              (sum, g) => sum + Math.max(0, g.files.length - 1),
              0
            ),
            totalWastedBytes: nextGroups.reduce((sum, g) => sum + g.wastedBytes, 0),
          },
          dupSelectedPaths: nextSelected,
          lastReport: report,
        });
        await get().refreshSystem();
      }
      set({ isCleaning: false, progress: null });
      return report;
    } catch (e) {
      set({ isCleaning: false, progress: null, error: String(e) });
      return null;
    }
  },

  setAnalyzerRoot: (path) => set({ analyzerRoot: path }),

  setAnalyzerLargeMinBytes: (bytes) => set({ analyzerLargeMinBytes: Math.max(0, bytes) }),

  runStorageAnalysisAction: async (overrideRoot, overrideMinBytes) => {
    const targetRoot = overrideRoot ?? get().analyzerRoot;
    if (!targetRoot) return;
    const minBytes =
      overrideMinBytes !== undefined ? Math.max(0, overrideMinBytes) : get().analyzerLargeMinBytes;
    if (overrideRoot || overrideMinBytes !== undefined) {
      set({
        analyzerRoot: targetRoot,
        analyzerLargeMinBytes: minBytes,
      });
    }

    set({
      isScanning: true,
      progress: {
        phase: "analyzing",
        currentRule: targetRoot,
        currentPath: targetRoot,
        scannedItems: 0,
        foundBytes: 0,
        percent: 10,
      },
      lastReport: null,
      error: null,
    });

    try {
      const summary = await startStorageAnalysis(targetRoot, minBytes, 90, (ev) =>
        set({ progress: ev })
      );
      set({
        analyzerSummary: summary,
        isScanning: false,
        progress: null,
      });
    } catch (e) {
      set({ isScanning: false, progress: null, error: String(e) });
    }
  },

  runCleanCustomItems: async (items, mode, dryRun) => {
    if (items.length === 0) return null;
    const targets = items.map((item) => ({
      path: item.path,
      sizeBytes: item.sizeBytes,
      fileCount: Math.max(1, item.fileCount),
      ruleId: item.ruleId,
      name: item.name,
      contentsOnly: item.contentsOnly,
    }));
    const totalFiles = targets.reduce((sum, t) => sum + t.fileCount, 0);

    set({
      isCleaning: true,
      progress: {
        phase: dryRun ? "dry_run" : "cleaning",
        currentRule: targets[0]?.name ?? "",
        currentPath: targets[0]?.path ?? "",
        scannedItems: 0,
        totalItems: totalFiles,
        foundBytes: 0,
        percent: 0,
      },
      error: null,
    });
    try {
      const report = await startClean(targets, mode, dryRun, (ev) => set({ progress: ev }));
      if (!dryRun) {
        const cleaned = new Set(report.outcomes.filter((o) => o.success).map((o) => o.path));
        const prev = get().analyzerSummary;
        if (prev && cleaned.size > 0) {
          set({
            analyzerSummary: {
              ...prev,
              largeFiles: prev.largeFiles.filter((f) => !cleaned.has(f.path)),
              staleLargeFiles: prev.staleLargeFiles.filter((f) => !cleaned.has(f.path)),
            },
            lastReport: report,
          });
        } else {
          set({ lastReport: report });
        }
        await get().refreshSystem();
      }
      set({ isCleaning: false, progress: null });
      return report;
    } catch (e) {
      set({ isCleaning: false, progress: null, error: String(e) });
      return null;
    }
  },

  loadDiskHealth: async () => {
    set({ isLoadingHealth: true, error: null });
    try {
      const report = await getDiskHealth();
      set({
        diskHealth: report,
        disks: report.volumes,
        isLoadingHealth: false,
      });
    } catch (e) {
      set({ isLoadingHealth: false, error: String(e) });
    }
  },

  loadInstalledApps: async () => {
    set({ isLoadingApps: true, error: null });
    try {
      const summary = await getInstalledApps();
      set({ installedApps: summary, isLoadingApps: false });
    } catch (e) {
      set({ isLoadingApps: false, error: String(e) });
    }
  },

  runDeepAppScanAction: async () => {
    set({
      isDeepScanningApps: true,
      isScanning: true,
      progress: {
        phase: "apps_deep_catalog",
        currentRule: "",
        currentPath: "",
        scannedItems: 0,
        foundBytes: 0,
        percent: 5,
      },
      error: null,
    });
    try {
      const summary = await startDeepAppScan((ev) => set({ progress: ev }));
      set({
        installedApps: summary,
        isDeepScanningApps: false,
        isScanning: false,
        progress: null,
      });
    } catch (e) {
      set({
        isDeepScanningApps: false,
        isScanning: false,
        progress: null,
        error: String(e),
      });
    }
  },

  runUninstallApp: async (appId, quiet) => {
    const prevSummary = get().installedApps;
    const targetApp = prevSummary?.apps.find((a) => a.id === appId) ?? null;

    set({
      uninstallingAppId: appId,
      lastUninstallResult: null,
      postUninstallLeftovers: null,
      error: null,
    });
    try {
      const result = await uninstallApp(appId, quiet);
      set({ uninstallingAppId: null, lastUninstallResult: result });

      // Check for remaining leftovers of the uninstalled app
      let leftoverItems: AppLeftoverItem[] = [];
      if (result.success && targetApp) {
        try {
          leftoverItems = await scanAppLeftovers(
            targetApp.name,
            targetApp.publisher,
            targetApp.installLocation
          );
        } catch {
          // non-fatal
        }
      }

      if (leftoverItems.length > 0 && targetApp) {
        set({
          postUninstallLeftovers: {
            appName: targetApp.name,
            items: leftoverItems,
          },
        });
      }

      // Refresh app catalog and disk/audit stats after uninstaller finishes
      const [freshQuick] = await Promise.all([
        getInstalledApps().catch(() => null),
        get().refreshSystem(),
      ]);

      if (freshQuick) {
        const current = get().installedApps;
        if (current?.isDeepScan) {
          // Preserve deep-scan metadata for surviving apps and remove the uninstalled app
          const freshIds = new Set(freshQuick.apps.map((a) => a.id));
          const updatedApps = current.apps.filter((a) => {
            if (a.id === appId && result.success) return false;
            if (a.source === "windows_store") return true;
            return freshIds.has(a.id);
          });
          set({
            installedApps: {
              ...current,
              apps: updatedApps,
              totalApps: updatedApps.length,
              totalKnownSizeBytes: updatedApps
                .filter((a) => !a.isSystemComponent)
                .reduce((sum, a) => sum + (a.totalFootprintBytes ?? a.estimatedSizeBytes ?? 0), 0),
            },
          });
        } else {
          set({ installedApps: freshQuick });
        }
      }
      return result;
    } catch (e) {
      set({ uninstallingAppId: null, error: String(e) });
      return null;
    }
  },

  dismissUninstallResult: () => set({ lastUninstallResult: null }),
  dismissPostUninstallLeftovers: () => set({ postUninstallLeftovers: null }),

  removeCleanedAppPaths: (cleanedPaths) => {
    if (cleanedPaths.size === 0) return;
    const prev = get().installedApps;
    if (prev) {
      const nextOrphans = prev.orphanedLeftovers.filter((l) => !cleanedPaths.has(l.path));
      const nextApps = prev.apps.map((app) => {
        if (app.relatedPaths.length === 0) return app;
        const kept = app.relatedPaths.filter((rp) => !cleanedPaths.has(rp.path));
        if (kept.length === app.relatedPaths.length) return app;
        const relatedDataBytes = kept.reduce((s, r) => s + r.sizeBytes, 0);
        const installBase =
          app.measuredInstallBytes !== null && app.estimatedSizeBytes !== null
            ? Math.max(app.measuredInstallBytes, app.estimatedSizeBytes)
            : app.measuredInstallBytes ?? app.estimatedSizeBytes;
        const totalFootprintBytes =
          installBase !== null
            ? installBase + relatedDataBytes
            : relatedDataBytes > 0
            ? relatedDataBytes
            : null;
        return {
          ...app,
          relatedPaths: kept,
          relatedDataBytes,
          totalFootprintBytes,
        };
      });
      set({
        installedApps: {
          ...prev,
          apps: nextApps,
          orphanedLeftovers: nextOrphans,
          totalLeftoverBytes: nextOrphans.reduce((s, l) => s + l.sizeBytes, 0),
          totalRelatedDataBytes: nextApps.reduce((s, a) => s + a.relatedDataBytes, 0),
          totalKnownSizeBytes: nextApps
            .filter((a) => !a.isSystemComponent)
            .reduce((s, a) => s + (a.totalFootprintBytes ?? a.estimatedSizeBytes ?? 0), 0),
        },
      });
    }

    const prevPost = get().postUninstallLeftovers;
    if (prevPost) {
      const remaining = prevPost.items.filter((i) => !cleanedPaths.has(i.path));
      set({
        postUninstallLeftovers:
          remaining.length > 0 ? { ...prevPost, items: remaining } : null,
      });
    }
  },

  toggleSelect: (id) => {
    const next = new Set(get().selectedIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    set({ selectedIds: next });
  },

  selectSafeOnly: (items) => {
    const next = new Set(get().selectedIds);
    for (const item of items) {
      if (item.risk === "safe") next.add(item.id);
      else next.delete(item.id);
    }
    set({ selectedIds: next });
  },

  selectAllVisible: (items) => {
    const next = new Set(get().selectedIds);
    for (const item of items) next.add(item.id);
    set({ selectedIds: next });
  },

  clearSelection: () => set({ selectedIds: new Set() }),
  dismissReport: () => set({ lastReport: null }),

  loadRelocationCandidates: async () => {
    set({ isLoadingRelocations: true, error: null });
    try {
      const summary = await scanRelocationCandidates();
      set({ relocationSummary: summary, isLoadingRelocations: false });
    } catch (e) {
      set({ isLoadingRelocations: false, error: String(e) });
    }
  },

  runRelocationAction: async (request) => {
    set({ isRelocating: true, error: null, progress: null, lastRelocationResult: null });
    try {
      const result = await executeRelocation(request, (event) => set({ progress: event }));
      set({ isRelocating: false, progress: null, lastRelocationResult: result });
      await Promise.all([get().loadRelocationCandidates(), get().refreshSystem()]);
      return result;
    } catch (e) {
      set({ isRelocating: false, progress: null, error: String(e) });
      return null;
    }
  },

  runRestoreRelocationAction: async (recordId) => {
    set({ isRelocating: true, error: null, progress: null, lastRelocationResult: null });
    try {
      const result = await restoreRelocation(recordId, (event) => set({ progress: event }));
      set({ isRelocating: false, progress: null, lastRelocationResult: result });
      await Promise.all([get().loadRelocationCandidates(), get().refreshSystem()]);
      return result;
    } catch (e) {
      set({ isRelocating: false, progress: null, error: String(e) });
      return null;
    }
  },

  removeRelocationRecordAction: async (recordId) => {
    try {
      const updated = await removeRelocationRecord(recordId);
      const prev = get().relocationSummary;
      if (prev) {
        set({ relocationSummary: { ...prev, records: updated } });
      }
    } catch (e) {
      set({ error: String(e) });
    }
  },

  openRelocatorWithPath: (path) => {
    try {
      localStorage.setItem(UI_MODE_STORAGE_KEY, "advanced");
    } catch {
      // Ignore storage errors
    }
    set({
      uiMode: "advanced",
      activeTab: "relocator",
      pendingRelocationPath: path,
    });
  },

  clearPendingRelocationPath: () => set({ pendingRelocationPath: null }),
  dismissRelocationResult: () => set({ lastRelocationResult: null }),
}));
