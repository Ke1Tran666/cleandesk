import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  AppWindow,
  ArrowDownWideNarrow,
  ArrowRightLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  FolderOpen,
  FolderX,
  HardDrive,
  Info,
  Layers,
  Loader2,
  PackageMinus,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Store,
  Trash2,
  Unplug,
  Usb,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { DryRunModal } from "@/components/DryRunModal";
import {
  CleanReportBanner,
  EmptyState,
  PageHeader,
  StickyActionBar,
  TaskProgressBanner,
} from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Banner";
import { Button, IconButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { SearchInput } from "@/components/ui/SearchInput";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { relaunchAsAdmin, revealInFileManager } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type {
  AppLeftoverItem,
  AppRelatedPath,
  DeleteMode,
  InstalledApp,
  ScanItem,
} from "@/types/cleaner";

type SortMode = "size" | "name" | "date";
type AppsViewMode = "installed" | "leftovers";

const FALLBACK_TONES = [
  "bg-accent-soft text-accent-fg border-accent-border",
  "bg-info-soft text-info-fg border-info-border",
  "bg-safe-soft text-safe-fg border-safe-border",
  "bg-violet-soft text-violet-fg border-violet-border",
  "bg-surface-subtle text-fg-secondary border-border-subtle",
] as const;

function getAppInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-_.()]+/)
    .filter((w) => /[a-zA-Z0-9\p{L}]/u.test(w));
  if (words.length === 0) return "";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

function getToneIndex(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % FALLBACK_TONES.length;
}

function getEffectiveAppSize(app: InstalledApp): number | null {
  return app.totalFootprintBytes ?? app.measuredInstallBytes ?? app.estimatedSizeBytes;
}

function leftoverToScanItem(item: AppLeftoverItem): ScanItem {
  return {
    id: item.id,
    ruleId: "app_leftover",
    name: `${item.appName} (${item.locationLabel})`,
    description: item.reason,
    category: "app_cache",
    risk: item.risk,
    path: item.path,
    sizeBytes: item.sizeBytes,
    fileCount: item.fileCount,
    lastModifiedDays: item.lastModifiedDays,
    defaultSelected: false,
    contentsOnly: false,
    notes: item.reason,
  };
}

function relatedPathToScanItem(appName: string, rp: AppRelatedPath): ScanItem {
  return {
    id: `related:${rp.path}`,
    ruleId: "app_related_data",
    name: `${appName} — ${rp.label}`,
    description: rp.label,
    category: "app_cache",
    risk: rp.risk,
    path: rp.path,
    sizeBytes: rp.sizeBytes,
    fileCount: rp.fileCount,
    lastModifiedDays: null,
    defaultSelected: false,
    contentsOnly: false,
    notes: rp.kind,
  };
}

function AppIconTile({ app, size = "md" }: { app: InstalledApp; size?: "md" | "lg" }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const imgFailed = failedUrl !== null && failedUrl === app.iconDataUrl;

  const boxClass = size === "lg" ? "h-10 w-10 rounded-xl" : "h-9.5 w-9.5 rounded-xl";
  const imgClass = size === "lg" ? "h-7 w-7" : "h-6.5 w-6.5";

  if (app.iconDataUrl && !imgFailed) {
    return (
      <div
        className={cn(
          "flex shrink-0 items-center justify-center border border-border-subtle bg-surface-subtle/75 shadow-card",
          boxClass
        )}
      >
        <img
          src={app.iconDataUrl}
          alt=""
          aria-hidden="true"
          decoding="async"
          onError={() => setFailedUrl(app.iconDataUrl)}
          className={cn("object-contain", imgClass)}
        />
      </div>
    );
  }

  const initials = getAppInitials(app.name);
  const toneClass = app.isSystemComponent
    ? "bg-risk-review-soft text-risk-review-fg border-risk-review-border"
    : FALLBACK_TONES[getToneIndex(app.name)];

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center border text-xs font-bold tracking-tight select-none",
        boxClass,
        toneClass
      )}
    >
      {initials || <AppWindow className="h-4.5 w-4.5" />}
    </div>
  );
}

export function AppsPage() {
  const {
    language,
    uiMode,
    platform,
    installedApps,
    isLoadingApps,
    isDeepScanningApps,
    uninstallingAppId,
    lastUninstallResult,
    postUninstallLeftovers,
    progress,
    lastReport,
    loadInstalledApps,
    runDeepAppScanAction,
    runUninstallApp,
    runCleanCustomItems,
    removeCleanedAppPaths,
    cancelActiveTask,
    dismissUninstallResult,
    dismissPostUninstallLeftovers,
    dismissReport,
    openRelocatorWithPath,
  } = useCleanerStore(
    useShallow((s) => ({
      language: s.config.language,
      uiMode: s.uiMode,
      platform: s.platform,
      installedApps: s.installedApps,
      isLoadingApps: s.isLoadingApps,
      isDeepScanningApps: s.isDeepScanningApps,
      uninstallingAppId: s.uninstallingAppId,
      lastUninstallResult: s.lastUninstallResult,
      postUninstallLeftovers: s.postUninstallLeftovers,
      progress: s.progress,
      lastReport: s.lastReport,
      loadInstalledApps: s.loadInstalledApps,
      runDeepAppScanAction: s.runDeepAppScanAction,
      runUninstallApp: s.runUninstallApp,
      runCleanCustomItems: s.runCleanCustomItems,
      removeCleanedAppPaths: s.removeCleanedAppPaths,
      cancelActiveTask: s.cancelActiveTask,
      dismissUninstallResult: s.dismissUninstallResult,
      dismissPostUninstallLeftovers: s.dismissPostUninstallLeftovers,
      dismissReport: s.dismissReport,
      openRelocatorWithPath: s.openRelocatorWithPath,
    }))
  );

  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const [viewMode, setViewMode] = useState<AppsViewMode>("installed");
  const [query, setQuery] = useState("");
  const [driveFilter, setDriveFilter] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("size");
  const [showSystem, setShowSystem] = useState(false);
  const [expandedAppIds, setExpandedAppIds] = useState<Set<string>>(new Set());
  const [selectedLeftoverIds, setSelectedLeftoverIds] = useState<Set<string>>(new Set());
  const [confirmApp, setConfirmApp] = useState<InstalledApp | null>(null);
  const [preferQuiet, setPreferQuiet] = useState(false);
  const [cleanModalItems, setCleanModalItems] = useState<ScanItem[] | null>(null);

  useEffect(() => {
    if (!installedApps && !isLoadingApps && !isDeepScanningApps) {
      void loadInstalledApps();
    }
  }, [installedApps, isLoadingApps, isDeepScanningApps, loadInstalledApps]);

  const activeUninstallingApp = useMemo(() => {
    if (!uninstallingAppId || !installedApps) return null;
    return installedApps.apps.find((a) => a.id === uninstallingAppId) ?? null;
  }, [uninstallingAppId, installedApps]);

  const hiddenSystemCount = useMemo(() => {
    if (!installedApps) return 0;
    return installedApps.apps.filter((a) => a.isSystemComponent).length;
  }, [installedApps]);

  const driveOptions = useMemo(() => {
    if (!installedApps) return [];
    const allowSystem = isAdvanced && showSystem;
    const map = new Map<
      string,
      {
        letter: string;
        label: string | null;
        isExternal: boolean;
        isOffline: boolean;
        count: number;
      }
    >();

    for (const app of installedApps.apps) {
      if (!allowSystem && app.isSystemComponent) continue;
      const letter = app.driveLetter;
      if (!letter) continue;
      const existing = map.get(letter);
      if (existing) {
        existing.count += 1;
        if (app.driveLabel && !existing.label) existing.label = app.driveLabel;
        if (app.isExternalDrive) existing.isExternal = true;
        if (app.isDriveOffline) existing.isOffline = true;
      } else {
        map.set(letter, {
          letter,
          label: app.driveLabel ?? null,
          isExternal: Boolean(app.isExternalDrive),
          isOffline: Boolean(app.isDriveOffline),
          count: 1,
        });
      }
    }

    return [...map.values()].sort((a, b) => a.letter.localeCompare(b.letter));
  }, [installedApps, showSystem, isAdvanced]);

  const effectiveDriveFilter = useMemo(() => {
    if (driveFilter === "all") return "all";
    return driveOptions.some((d) => d.letter === driveFilter) ? driveFilter : "all";
  }, [driveFilter, driveOptions]);

  const filteredApps = useMemo(() => {
    if (!installedApps) return [];
    const q = query.trim().toLowerCase();
    const allowSystem = isAdvanced && showSystem;

    const list = installedApps.apps.filter((app) => {
      if (!allowSystem && app.isSystemComponent) return false;
      if (effectiveDriveFilter !== "all" && app.driveLetter !== effectiveDriveFilter) {
        return false;
      }
      if (!q) return true;
      const inName = app.name.toLowerCase().includes(q);
      const inPub = app.publisher?.toLowerCase().includes(q) ?? false;
      const inPath = app.installLocation?.toLowerCase().includes(q) ?? false;
      return inName || inPub || inPath;
    });

    return [...list].sort((a, b) => {
      if (sortMode === "name") {
        return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
      }
      if (sortMode === "date") {
        const da = a.installDate ?? "";
        const db = b.installDate ?? "";
        return db.localeCompare(da) || a.name.localeCompare(b.name);
      }
      return (
        (getEffectiveAppSize(b) ?? -1) - (getEffectiveAppSize(a) ?? -1) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
      );
    });
  }, [installedApps, query, sortMode, showSystem, isAdvanced, effectiveDriveFilter]);

  const filteredLeftovers = useMemo(() => {
    if (!installedApps) return [];
    const q = query.trim().toLowerCase();
    if (!q) return installedApps.orphanedLeftovers;
    return installedApps.orphanedLeftovers.filter(
      (item) =>
        item.appName.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.locationLabel.toLowerCase().includes(q)
    );
  }, [installedApps, query]);

  const visibleKnownBytes = useMemo(
    () => filteredApps.reduce((sum, app) => sum + (getEffectiveAppSize(app) ?? 0), 0),
    [filteredApps]
  );

  const visibleRelatedBytes = useMemo(
    () => filteredApps.reduce((sum, app) => sum + app.relatedDataBytes, 0),
    [filteredApps]
  );

  const selectedLeftoverItems = useMemo(() => {
    if (!installedApps) return [];
    return installedApps.orphanedLeftovers.filter((l) => selectedLeftoverIds.has(l.id));
  }, [installedApps, selectedLeftoverIds]);

  const selectedLeftoverBytes = useMemo(
    () => selectedLeftoverItems.reduce((sum, l) => sum + l.sizeBytes, 0),
    [selectedLeftoverItems]
  );

  const toggleExpandedApp = (id: string) => {
    setExpandedAppIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleLeftoverSelect = (id: string) => {
    setSelectedLeftoverIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllLeftovers = () => {
    setSelectedLeftoverIds(new Set(filteredLeftovers.map((l) => l.id)));
  };

  const clearLeftoverSelection = () => {
    setSelectedLeftoverIds(new Set());
  };

  const openConfirmModal = (app: InstalledApp) => {
    setPreferQuiet(false);
    setConfirmApp(app);
  };

  const handleConfirmUninstall = async () => {
    if (!confirmApp) return;
    const target = confirmApp;
    const quiet = target.hasQuietUninstall && preferQuiet;
    setConfirmApp(null);
    await runUninstallApp(target.id, quiet);
  };

  const handleExecuteCleanModal = async (mode: DeleteMode, dryRun: boolean) => {
    if (!cleanModalItems || cleanModalItems.length === 0) return null;
    const report = await runCleanCustomItems(cleanModalItems, mode, dryRun);
    if (report && !dryRun) {
      const cleanedPaths = new Set(
        report.outcomes.filter((o) => o.success).map((o) => o.path)
      );
      removeCleanedAppPaths(cleanedPaths);
      setSelectedLeftoverIds((prev) => {
        if (!installedApps) return prev;
        const next = new Set(prev);
        for (const item of installedApps.orphanedLeftovers) {
          if (cleanedPaths.has(item.path)) {
            next.delete(item.id);
          }
        }
        return next;
      });
    }
    return report;
  };

  const deepPhaseLabel = useMemo(() => {
    switch (progress?.phase) {
      case "apps_deep_measure":
        return t.apps.deepPhaseMeasure;
      case "apps_deep_leftovers":
        return t.apps.deepPhaseLeftovers;
      case "apps_deep_done":
        return t.apps.deepPhaseDone;
      default:
        return t.apps.deepPhaseCatalog;
    }
  }, [progress?.phase, t.apps]);

  const safetyNote =
    platform?.os === "macos"
      ? t.apps.confirmSafetyNoteMac
      : platform?.os === "linux"
      ? t.apps.confirmSafetyNoteLinux
      : t.apps.confirmSafetyNoteWin;

  const isBusy = isLoadingApps || isDeepScanningApps || Boolean(uninstallingAppId);

  return (
    <div className="flex flex-1 flex-col space-y-5 pb-6">
      <PageHeader
        title={t.apps.title}
        subtitle={t.apps.subtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isDeepScanningApps ? (
              <Button variant="danger" size="sm" onClick={() => void cancelActiveTask()}>
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                {t.apps.stopDeepScan}
              </Button>
            ) : (
              <>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void loadInstalledApps()}
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", isLoadingApps && "animate-spin")}
                    aria-hidden="true"
                  />
                  {t.apps.refresh}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void runDeepAppScanAction()}
                >
                  <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                  {installedApps?.isDeepScan ? t.apps.deepRescanBtn : t.apps.deepScanBtn}
                </Button>
              </>
            )}
          </div>
        }
      />

      {/* Deep Scan Progress Banner */}
      {isDeepScanningApps && (
        <TaskProgressBanner
          label={deepPhaseLabel}
          meta={`${progress?.percent ?? 10}%`}
          percent={progress?.percent ?? 10}
          currentPath={
            progress?.currentRule
              ? `${progress.currentRule}${progress.currentPath ? ` — ${progress.currentPath}` : ""}`
              : progress?.currentPath
          }
        />
      )}

      {/* Active Uninstaller Banner */}
      {activeUninstallingApp && (
        <Banner
          tone="accent"
          icon={<Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />}
          title={`${t.apps.runningTitle} "${activeUninstallingApp.name}"...`}
          description={t.apps.runningDesc}
        />
      )}

      {/* Uninstall Outcome Banner */}
      {lastUninstallResult && !activeUninstallingApp && (
        <Banner
          tone={lastUninstallResult.success ? "safe" : "review"}
          icon={
            lastUninstallResult.success ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            )
          }
          title={
            lastUninstallResult.success
              ? `${t.apps.resultSuccessTitle}: ${lastUninstallResult.appName}`
              : `${t.apps.resultWarnTitle}: ${lastUninstallResult.appName}`
          }
          description={lastUninstallResult.message}
          action={
            lastUninstallResult.requiresAdmin && platform?.os === "windows" ? (
              <Button variant="warning" size="sm" onClick={() => void relaunchAsAdmin()}>
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                {t.apps.relaunchAdmin}
              </Button>
            ) : undefined
          }
          onDismiss={dismissUninstallResult}
          dismissLabel={t.common.close}
        />
      )}

      {/* Post-Uninstall Leftover Detection Banner */}
      {postUninstallLeftovers && !activeUninstallingApp && (
        <Banner
          tone="review"
          icon={<FolderX className="h-5 w-5" aria-hidden="true" />}
          title={`${t.apps.postUninstallTitle} "${postUninstallLeftovers.appName}" (${formatBytes(
            postUninstallLeftovers.items.reduce((s, i) => s + i.sizeBytes, 0)
          )})`}
          description={`${postUninstallLeftovers.items.length} ${t.apps.postUninstallDesc}`}
          action={
            <Button
              variant="warning"
              size="sm"
              onClick={() =>
                setCleanModalItems(postUninstallLeftovers.items.map(leftoverToScanItem))
              }
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t.apps.postUninstallAction}
            </Button>
          }
          onDismiss={dismissPostUninstallLeftovers}
          dismissLabel={t.common.close}
        />
      )}

      {/* Clean Report Banner (after cleaning leftovers / related data) */}
      {lastReport && !lastReport.dryRun && (
        <CleanReportBanner
          report={lastReport}
          successLabel={t.cleaner.reportSuccess}
          freedLabel={t.cleaner.reportFreed}
          skippedLabel={t.cleaner.reportSkipped}
          trashHint={t.cleaner.trashHint}
          closeLabel={t.common.close}
          onDismiss={dismissReport}
        />
      )}

      {/* Cancelled Deep Scan Notice */}
      {installedApps?.isDeepScan && installedApps.cancelled && !isDeepScanningApps && (
        <Banner
          tone="info"
          icon={<Info className="h-4.5 w-4.5" aria-hidden="true" />}
          description={t.apps.cancelledNotice}
        />
      )}

      {isLoadingApps && !installedApps ? (
        <EmptyState
          icon={<Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />}
          title={t.apps.loading}
        />
      ) : !installedApps ? (
        <EmptyState
          icon={<PackageMinus className="h-6 w-6" aria-hidden="true" />}
          title={t.apps.emptyTitle}
          description={t.apps.emptyDesc}
          action={
            <Button variant="primary" size="lg" onClick={() => void loadInstalledApps()}>
              <PackageMinus className="h-4 w-4" aria-hidden="true" />
              {t.apps.scanBtn}
            </Button>
          }
        />
      ) : (
        <>
          {/* Compact Summary Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border-subtle bg-surface-card px-4.5 py-3.5 shadow-card">
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-fg-muted">
                <span className="flex items-center gap-2">
                  <PackageMinus className="h-3.5 w-3.5 text-accent-fg" aria-hidden="true" />
                  <span>{t.apps.statApps}</span>
                </span>
                {installedApps.isDeepScan && (
                  <Badge tone="accent" shape="pill">
                    {t.apps.deepBadge}
                  </Badge>
                )}
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <p className="text-2xl font-bold tracking-tight tabular-nums text-fg-primary">
                  {filteredApps.length}
                </p>
                {installedApps.storeAppsCount > 0 && (
                  <span className="text-xs text-fg-muted">
                    ({installedApps.storeAppsCount} {t.apps.statStoreIncluded})
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card px-4.5 py-3.5 shadow-card">
              <div className="flex items-center gap-2 text-xs font-medium text-fg-muted">
                <HardDrive className="h-3.5 w-3.5 text-info-fg" aria-hidden="true" />
                <span>
                  {installedApps.isDeepScan ? t.apps.statTotalFootprint : t.apps.statKnownSize}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <p className="text-2xl font-bold tracking-tight tabular-nums text-fg-primary">
                  {formatBytes(visibleKnownBytes)}
                </p>
                {installedApps.isDeepScan && visibleRelatedBytes > 0 && (
                  <span className="text-xs text-fg-muted tabular-nums">
                    + {formatBytes(visibleRelatedBytes)} {t.apps.statRelatedData}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card px-4.5 py-3.5 shadow-card">
              {installedApps.isDeepScan ? (
                <>
                  <div className="flex items-center gap-2 text-xs font-medium text-fg-muted">
                    <FolderX className="h-3.5 w-3.5 text-risk-review-fg" aria-hidden="true" />
                    <span>{t.apps.statOrphanedLeftovers}</span>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <p className="text-2xl font-bold tracking-tight tabular-nums text-fg-primary">
                      {installedApps.orphanedLeftovers.length}
                    </p>
                    {installedApps.totalLeftoverBytes > 0 && (
                      <span className="text-xs font-semibold tabular-nums text-risk-review-fg">
                        {formatBytes(installedApps.totalLeftoverBytes)}
                      </span>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-2 text-xs font-medium text-fg-muted">
                    <ShieldCheck className="h-3.5 w-3.5 text-safe-fg" aria-hidden="true" />
                    <span>{t.apps.statHiddenSystem}</span>
                  </div>
                  <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums text-fg-primary">
                    {isAdvanced && showSystem ? 0 : hiddenSystemCount}
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Subtle Deep Scan Callout when only Quick Scan has run */}
          {!installedApps.isDeepScan && !isDeepScanningApps && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-border/70 bg-accent-soft/60 px-4.5 py-3 text-[13px]">
              <div className="flex min-w-0 flex-1 items-center gap-2.5 text-fg-secondary">
                <Radar className="h-4 w-4 shrink-0 text-accent-fg" aria-hidden="true" />
                <span>{t.apps.leftoversPromptDeep}</span>
              </div>
              <Button
                variant="soft-accent"
                size="sm"
                disabled={isBusy}
                onClick={() => void runDeepAppScanAction()}
              >
                <Radar className="h-3.5 w-3.5" aria-hidden="true" />
                {t.apps.deepScanBtn}
              </Button>
            </div>
          )}

          {/* View Switcher (Installed vs Orphaned Leftovers) after Deep Scan */}
          {installedApps.isDeepScan && (
            <div
              role="tablist"
              aria-label="Apps views"
              className="inline-flex w-fit items-center gap-1 rounded-xl border border-border-subtle bg-surface-subtle p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "installed"}
                onClick={() => setViewMode("installed")}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all duration-150",
                  viewMode === "installed"
                    ? "bg-surface-card text-fg-primary shadow-card"
                    : "text-fg-secondary hover:text-fg-primary"
                )}
              >
                <PackageMinus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.apps.tabInstalled}</span>
                <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] tabular-nums text-fg-muted">
                  {filteredApps.length}
                </span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={viewMode === "leftovers"}
                onClick={() => setViewMode("leftovers")}
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all duration-150",
                  viewMode === "leftovers"
                    ? "bg-surface-card text-fg-primary shadow-card"
                    : "text-fg-secondary hover:text-fg-primary"
                )}
              >
                <FolderX className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.apps.tabLeftovers}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] tabular-nums",
                    installedApps.orphanedLeftovers.length > 0
                      ? "bg-risk-review-soft text-risk-review-fg"
                      : "bg-surface-subtle text-fg-muted"
                  )}
                >
                  {installedApps.orphanedLeftovers.length}
                </span>
              </button>
            </div>
          )}

          {/* Drive Filter Strip (when multiple drives or external/offline drives are present) */}
          {viewMode === "installed" &&
            (driveOptions.length > 1 ||
              driveOptions.some((d) => d.isExternal || d.isOffline)) && (
              <div
                role="group"
                aria-label="Filter by drive"
                className="flex flex-wrap items-center gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => setDriveFilter("all")}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150",
                    effectiveDriveFilter === "all"
                      ? "border-accent-border bg-accent-soft text-accent-fg"
                      : "border-border-subtle bg-surface-card text-fg-secondary hover:text-fg-primary"
                  )}
                >
                  <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.apps.allDrivesFilter}</span>
                </button>

                {driveOptions.map((drv) => {
                  const active = effectiveDriveFilter === drv.letter;
                  return (
                    <button
                      key={drv.letter}
                      type="button"
                      onClick={() => setDriveFilter(drv.letter)}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-all duration-150",
                        active
                          ? "border-accent-border bg-accent-soft text-accent-fg"
                          : "border-border-subtle bg-surface-card text-fg-secondary hover:text-fg-primary"
                      )}
                    >
                      {drv.isOffline ? (
                        <Unplug className="h-3.5 w-3.5 text-risk-review-fg" aria-hidden="true" />
                      ) : drv.isExternal ? (
                        <Usb className="h-3.5 w-3.5 text-info-fg" aria-hidden="true" />
                      ) : (
                        <HardDrive className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span className="font-mono">{drv.letter}</span>
                      {drv.label && <span className="max-w-[100px] truncate">{drv.label}</span>}
                      {drv.isExternal && !drv.isOffline && (
                        <span className="rounded bg-info-soft px-1 py-0.2 text-[10px] font-semibold text-info-fg">
                          {t.apps.externalDriveTag}
                        </span>
                      )}
                      {drv.isOffline && (
                        <span className="rounded bg-risk-review-soft px-1 py-0.2 text-[10px] font-semibold text-risk-review-fg">
                          {t.apps.offlineDriveBadge}
                        </span>
                      )}
                      <span className="rounded-full bg-surface-subtle px-1.5 py-0.2 text-[10px] tabular-nums text-fg-muted">
                        {drv.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

          {/* Search & Controls Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t.apps.searchPlaceholder}
              clearLabel={t.common.clearSearch}
              className="min-w-[240px] flex-1 max-w-md"
            />

            {viewMode === "installed" ? (
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Sort applications"
                  className="inline-flex items-center rounded-xl border border-border-subtle bg-surface-subtle p-1"
                >
                  {(
                    [
                      { id: "size", label: t.apps.sortSize, icon: ArrowDownWideNarrow },
                      { id: "name", label: t.apps.sortName, icon: null },
                      { id: "date", label: t.apps.sortDate, icon: Calendar },
                    ] as const
                  ).map((opt) => {
                    const active = sortMode === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSortMode(opt.id)}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-all duration-150",
                          active
                            ? "bg-surface-card text-fg-primary shadow-card"
                            : "text-fg-secondary hover:text-fg-primary"
                        )}
                      >
                        {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {isAdvanced && hiddenSystemCount > 0 && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showSystem}
                    onClick={() => setShowSystem((prev) => !prev)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-medium transition-colors",
                      showSystem
                        ? "border-risk-review-border bg-risk-review-soft text-risk-review-fg"
                        : "border-border-default bg-surface-card text-fg-secondary hover:text-fg-primary"
                    )}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.apps.showSystemToggle}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={filteredLeftovers.length === 0}
                  onClick={selectAllLeftovers}
                >
                  {t.apps.selectAll}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={selectedLeftoverIds.size === 0}
                  onClick={clearLeftoverSelection}
                >
                  {t.apps.clearSelection}
                </Button>
              </div>
            )}
          </div>

          {/* VIEW 1: Installed Apps */}
          {viewMode === "installed" && (
            <>
              {filteredApps.length === 0 ? (
                <div className="rounded-2xl border border-border-subtle bg-surface-card px-6 py-12 text-center text-sm text-fg-secondary shadow-card">
                  {t.apps.noResults}
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
                  <div className="divide-y divide-border-subtle">
                    {filteredApps.map((app) => {
                      const isThisRunning = uninstallingAppId === app.id;
                      const disabled = Boolean(uninstallingAppId) || !app.canUninstall;
                      const effectiveSize = getEffectiveAppSize(app);
                      const hasRelated = app.relatedPaths.length > 0;
                      const isExpanded = expandedAppIds.has(app.id);

                      return (
                        <div key={app.id} className="transition-colors hover:bg-surface-hover/35">
                          <div className="flex flex-wrap items-center justify-between gap-3 px-4.5 py-3.5">
                            <div className="flex min-w-0 flex-1 items-center gap-3.5">
                              <AppIconTile app={app} size="md" />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="truncate text-[14px] font-semibold text-fg-primary">
                                    {app.name}
                                  </span>

                                  {app.version && (
                                    <Badge tone="neutral" shape="tag" mono>
                                      v{app.version}
                                    </Badge>
                                  )}

                                  {app.source === "windows_store" && (
                                    <Badge tone="violet" shape="pill">
                                      <Store className="h-3 w-3" aria-hidden="true" />
                                      {t.apps.storeBadge}
                                    </Badge>
                                  )}

                                  {app.source === "external_portable" && (
                                    <Badge tone="info" shape="pill">
                                      <Usb className="h-3 w-3" aria-hidden="true" />
                                      {t.apps.externalBadge}
                                    </Badge>
                                  )}

                                  {app.driveLetter && (app.isExternalDrive || app.isDriveOffline || driveOptions.length > 1) && (
                                    <Badge
                                      tone={
                                        app.isDriveOffline
                                          ? "review"
                                          : app.isExternalDrive
                                            ? "accent"
                                            : "neutral"
                                      }
                                      shape="tag"
                                      mono
                                    >
                                      {app.isDriveOffline ? (
                                        <Unplug className="h-3 w-3" aria-hidden="true" />
                                      ) : app.isExternalDrive ? (
                                        <Usb className="h-3 w-3" aria-hidden="true" />
                                      ) : (
                                        <HardDrive className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      {app.driveLetter}
                                      {app.driveLabel ? ` ${app.driveLabel}` : ""}
                                      {app.isDriveOffline ? ` • ${t.apps.offlineDriveBadge}` : ""}
                                    </Badge>
                                  )}

                                  {app.isSystemComponent && (
                                    <Badge tone="review" shape="pill">
                                      {t.apps.systemBadge}
                                    </Badge>
                                  )}

                                  {isAdvanced && (
                                    <Badge
                                      tone={app.scope === "user" ? "info" : "neutral"}
                                      shape="pill"
                                    >
                                      {app.scope === "user" ? t.apps.scopeUser : t.apps.scopeSystem}
                                    </Badge>
                                  )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-fg-muted">
                                  <span className="truncate">
                                    {app.publisher ?? t.apps.unknownPublisher}
                                  </span>
                                  {app.installDate && (
                                    <span className="shrink-0 tabular-nums">
                                      {t.apps.installedOn}: {app.installDate}
                                    </span>
                                  )}
                                  {hasRelated && (
                                    <button
                                      type="button"
                                      aria-expanded={isExpanded}
                                      onClick={() => toggleExpandedApp(app.id)}
                                      className="inline-flex items-center gap-1 rounded-md bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent-fg transition-colors hover:bg-accent-soft-hover"
                                    >
                                      <Layers className="h-3 w-3" aria-hidden="true" />
                                      <span className="tabular-nums">
                                        +{formatBytes(app.relatedDataBytes)}{" "}
                                        {t.apps.relatedDataChip} ({app.relatedPaths.length})
                                      </span>
                                      <ChevronDown
                                        className={cn(
                                          "h-3 w-3 transition-transform duration-150",
                                          isExpanded && "rotate-180"
                                        )}
                                        aria-hidden="true"
                                      />
                                    </button>
                                  )}
                                </div>

                                {isAdvanced && app.installLocation && (
                                  <p className="mt-1 truncate font-mono text-[11px] text-fg-muted/85">
                                    {app.installLocation}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-3">
                              <div className="w-24 text-right text-[13.5px] font-semibold tabular-nums text-fg-primary">
                                {effectiveSize ? (
                                  formatBytes(effectiveSize)
                                ) : (
                                  <span className="font-normal text-fg-muted">
                                    {t.apps.unknownSize}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                {app.installLocation && !app.isDriveOffline && (
                                  <>
                                    {!app.isSystemComponent &&
                                      app.source !== "windows_store" &&
                                      app.canUninstall && (
                                        <IconButton
                                          ariaLabel={`${t.analyzer.moveToDrive}: ${app.name}`}
                                          title={t.analyzer.moveToDrive}
                                          onClick={() => openRelocatorWithPath(app.installLocation!)}
                                        >
                                          <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                                        </IconButton>
                                      )}
                                    <IconButton
                                      ariaLabel={t.apps.openFolder}
                                      title={t.apps.openFolder}
                                      onClick={() => void revealInFileManager(app.installLocation!)}
                                    >
                                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                                    </IconButton>
                                  </>
                                )}

                                {app.isDriveOffline ? (
                                  <span title={t.apps.offlineDriveHint}>
                                    <Badge tone="review" shape="pill">
                                      <Unplug className="h-3 w-3" aria-hidden="true" />
                                      {t.apps.offlineDriveBadge}
                                    </Badge>
                                  </span>
                                ) : !app.canUninstall ? (
                                  <Badge tone="safe" shape="pill">
                                    {t.apps.selfProtected}
                                  </Badge>
                                ) : (
                                  <Button
                                    variant={app.isSystemComponent ? "warning" : "secondary"}
                                    size="sm"
                                    disabled={disabled}
                                    onClick={() => openConfirmModal(app)}
                                    className={
                                      !app.isSystemComponent
                                        ? "hover:border-risk-danger-border hover:bg-risk-danger-soft hover:text-risk-danger-fg"
                                        : undefined
                                    }
                                  >
                                    {isThisRunning ? (
                                      <Loader2
                                        className="h-3.5 w-3.5 animate-spin"
                                        aria-hidden="true"
                                      />
                                    ) : (
                                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                    )}
                                    <span>
                                      {isThisRunning ? t.apps.uninstallingBtn : t.apps.uninstallBtn}
                                    </span>
                                  </Button>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Expanded Deep-Scan Related Data Breakdown */}
                          {isExpanded && hasRelated && (
                            <div className="border-t border-border-subtle/70 bg-surface-subtle/55 px-4.5 py-3">
                              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-xs font-semibold text-fg-secondary">
                                  <Layers className="h-3.5 w-3.5 text-accent-fg" aria-hidden="true" />
                                  <span>{t.apps.relatedDataTitle}</span>
                                  {app.measuredInstallBytes !== null && (
                                    <span className="font-normal text-fg-muted tabular-nums">
                                      • {t.apps.installSizeLabel}:{" "}
                                      {formatBytes(app.measuredInstallBytes)}
                                    </span>
                                  )}
                                </div>

                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setCleanModalItems(
                                      app.relatedPaths.map((rp) =>
                                        relatedPathToScanItem(app.name, rp)
                                      )
                                    )
                                  }
                                  className="h-7 px-2.5 text-xs text-risk-danger-fg hover:bg-risk-danger-soft"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  {t.apps.cleanAllRelatedBtn}
                                </Button>
                              </div>

                              <div className="space-y-1.5">
                                {app.relatedPaths.map((rp) => (
                                  <div
                                    key={rp.path}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-card px-3 py-2 text-xs"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-2">
                                        <Badge tone="neutral" shape="tag">
                                          {rp.label}
                                        </Badge>
                                        <span className="tabular-nums text-fg-muted">
                                          {rp.fileCount.toLocaleString()} {t.apps.leftoversFiles}
                                        </span>
                                      </div>
                                      <p className="mt-1 truncate font-mono text-[11px] text-fg-muted">
                                        {rp.path}
                                      </p>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-2">
                                      <span className="font-semibold tabular-nums text-fg-primary">
                                        {formatBytes(rp.sizeBytes)}
                                      </span>
                                      <IconButton
                                        ariaLabel={t.apps.openFolder}
                                        size="sm"
                                        onClick={() => void revealInFileManager(rp.path)}
                                      >
                                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                      </IconButton>
                                      <IconButton
                                        ariaLabel={t.apps.cleanRelatedBtn}
                                        tone="danger"
                                        size="sm"
                                        onClick={() =>
                                          setCleanModalItems([relatedPathToScanItem(app.name, rp)])
                                        }
                                      >
                                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                      </IconButton>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <p className="flex items-center gap-2 px-1 text-xs text-fg-muted">
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t.apps.selfNotice}</span>
              </p>
            </>
          )}

          {/* VIEW 2: Orphaned App Leftovers */}
          {viewMode === "leftovers" && installedApps.isDeepScan && (
            <>
              <Banner
                tone="review"
                icon={<ShieldAlert className="h-4.5 w-4.5" aria-hidden="true" />}
                title={t.apps.leftoversIntroTitle}
                description={t.apps.leftoversIntroDesc}
              />

              {filteredLeftovers.length === 0 ? (
                <div className="rounded-2xl border border-border-subtle bg-surface-card px-6 py-12 text-center text-sm text-fg-secondary shadow-card">
                  {installedApps.orphanedLeftovers.length === 0
                    ? t.apps.leftoversEmpty
                    : t.apps.noResults}
                </div>
              ) : (
                <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
                  <div className="divide-y divide-border-subtle">
                    {filteredLeftovers.map((item) => {
                      const checked = selectedLeftoverIds.has(item.id);
                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-3 px-4.5 py-3.5 transition-colors",
                            checked ? "bg-accent-soft/35" : "hover:bg-surface-hover/40"
                          )}
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <Checkbox
                              checked={checked}
                              onChange={() => toggleLeftoverSelect(item.id)}
                              ariaLabel={item.appName}
                              className="mt-0.5"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-[14px] font-semibold text-fg-primary">
                                  {item.appName}
                                </span>
                                <Badge tone="neutral" shape="tag">
                                  {item.locationLabel}
                                </Badge>
                                {item.lastModifiedDays !== null && (
                                  <Badge tone="review" shape="pill">
                                    {t.apps.leftoversUntouched} {item.lastModifiedDays}{" "}
                                    {t.apps.leftoversDays}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-1 truncate font-mono text-[11.5px] text-fg-muted">
                                {item.path}
                              </p>
                              <p className="mt-0.5 text-xs text-fg-muted tabular-nums">
                                {item.fileCount.toLocaleString()} {t.apps.leftoversFiles}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2.5">
                            <span className="w-24 text-right text-[13.5px] font-semibold tabular-nums text-fg-primary">
                              {formatBytes(item.sizeBytes)}
                            </span>
                            <IconButton
                              ariaLabel={t.apps.openFolder}
                              onClick={() => void revealInFileManager(item.path)}
                            >
                              <FolderOpen className="h-4 w-4" aria-hidden="true" />
                            </IconButton>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {selectedLeftoverItems.length > 0 && (
                <StickyActionBar
                  left={
                    <>
                      <span>
                        <strong className="tabular-nums text-fg-primary">
                          {selectedLeftoverItems.length}
                        </strong>{" "}
                        {t.cleaner.selected.toLowerCase()}
                      </span>
                      <span className="font-bold tabular-nums text-accent-fg">
                        {formatBytes(selectedLeftoverBytes)}
                      </span>
                    </>
                  }
                  right={
                    <Button
                      variant="primary"
                      size="md"
                      onClick={() =>
                        setCleanModalItems(selectedLeftoverItems.map(leftoverToScanItem))
                      }
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                      {t.apps.cleanSelectedLeftovers}
                    </Button>
                  }
                />
              )}
            </>
          )}
        </>
      )}

      {/* Confirmation Dialog for Native App Uninstall */}
      {confirmApp && (
        <Dialog
          title={t.apps.confirmTitle}
          subtitle={t.apps.confirmSubtitle}
          icon={<AppIconTile app={confirmApp} size="lg" />}
          closeLabel={t.common.close}
          onClose={() => setConfirmApp(null)}
          maxWidthClass="max-w-lg"
          footer={
            <>
              <Button variant="ghost" size="md" onClick={() => setConfirmApp(null)}>
                {t.apps.cancel}
              </Button>
              <Button variant="danger" size="md" onClick={() => void handleConfirmUninstall()}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {t.apps.confirmAction}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-border-subtle bg-surface-subtle p-3.5">
              <div className="text-[15px] font-semibold text-fg-primary">{confirmApp.name}</div>
              <dl className="mt-2.5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
                <dt className="text-fg-muted">{t.apps.fieldPublisher}</dt>
                <dd className="truncate text-fg-secondary">
                  {confirmApp.publisher ?? t.apps.unknownPublisher}
                </dd>

                {confirmApp.version && (
                  <>
                    <dt className="text-fg-muted">{t.apps.fieldVersion}</dt>
                    <dd className="font-mono text-fg-secondary">v{confirmApp.version}</dd>
                  </>
                )}

                <dt className="text-fg-muted">{t.apps.fieldSize}</dt>
                <dd className="tabular-nums text-fg-secondary">
                  {getEffectiveAppSize(confirmApp)
                    ? formatBytes(getEffectiveAppSize(confirmApp)!)
                    : t.apps.unknownSize}
                </dd>

                {confirmApp.installLocation && (
                  <>
                    <dt className="text-fg-muted">{t.apps.fieldLocation}</dt>
                    <dd className="truncate font-mono text-[11px] text-fg-secondary">
                      {confirmApp.installLocation}
                    </dd>
                  </>
                )}
              </dl>
            </div>

            {confirmApp.isSystemComponent && (
              <Banner
                tone="review"
                icon={<AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />}
                description={t.apps.confirmSystemWarn}
              />
            )}

            <p className="text-[13px] leading-relaxed text-fg-secondary">{safetyNote}</p>

            {confirmApp.hasQuietUninstall &&
              confirmApp.source === "windows_registry" &&
              platform?.os === "windows" && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border-subtle bg-surface-card p-3">
                  <Checkbox
                    checked={preferQuiet}
                    onChange={() => setPreferQuiet((prev) => !prev)}
                    ariaLabel={t.apps.quietOptionLabel}
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-fg-primary">
                      {t.apps.quietOptionLabel}
                    </div>
                    <div className="mt-0.5 text-xs text-fg-muted">{t.apps.quietOptionHint}</div>
                  </div>
                </label>
              )}
          </div>
        </Dialog>
      )}

      {/* Dry-run / Safe Trash Cleanup Modal for App Leftovers & Related Data */}
      {cleanModalItems && (
        <DryRunModal
          items={cleanModalItems}
          onClose={() => setCleanModalItems(null)}
          onClean={handleExecuteCleanModal}
        />
      )}
    </div>
  );
}
