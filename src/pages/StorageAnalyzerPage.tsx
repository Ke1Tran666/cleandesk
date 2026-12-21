import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronRight,
  Clock,
  File,
  FileWarning,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  PieChart,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";

const DryRunModal = lazy(() =>
  import("@/components/DryRunModal").then((m) => ({ default: m.DryRunModal }))
);
const StorageTreemap = lazy(() =>
  import("@/components/StorageTreemap").then((m) => ({ default: m.StorageTreemap }))
);
import {
  CleanReportBanner,
  EmptyState,
  PageHeader,
  StickyActionBar,
  TaskProgressBanner,
} from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/Banner";
import { Button, IconButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { SearchInput } from "@/components/ui/SearchInput";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes, formatDuration } from "@/lib/format";
import { pickFolder, revealInFileManager } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { LargeFileEntry, ScanItem, StorageNode } from "@/types/cleaner";

type AnalyzerTab = "map" | "large" | "stale";

const LARGE_THRESHOLDS = [
  { label: null, bytes: 0 },
  { label: "10 MB", bytes: 10 * 1024 * 1024 },
  { label: "50 MB", bytes: 50 * 1024 * 1024 },
  { label: "100 MB", bytes: 100 * 1024 * 1024 },
  { label: "500 MB", bytes: 500 * 1024 * 1024 },
];

const EXT_COLORS = [
  "bg-violet-600",
  "bg-blue-600",
  "bg-indigo-600",
  "bg-emerald-600",
  "bg-amber-600",
  "bg-rose-600",
];

function findNodeByTrail(root: StorageNode, trail: string[]): StorageNode {
  let current = root;
  for (const path of trail) {
    const child = current.children.find((c) => c.path === path && c.isDir);
    if (!child) break;
    current = child;
  }
  return current;
}

export function StorageAnalyzerPage() {
  const {
    uiMode,
    language,
    disks,
    analyzerRoot,
    analyzerLargeMinBytes,
    analyzerSummary,
    isScanning,
    isCleaning,
    progress,
    lastReport,
    setAnalyzerRoot,
    setAnalyzerLargeMinBytes,
    runStorageAnalysisAction,
    runCleanCustomItems,
    openRelocatorWithPath,
    cancelActiveTask,
    dismissReport,
  } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      language: s.config.language,
      disks: s.disks,
      analyzerRoot: s.analyzerRoot,
      analyzerLargeMinBytes: s.analyzerLargeMinBytes,
      analyzerSummary: s.analyzerSummary,
      isScanning: s.isScanning,
      isCleaning: s.isCleaning,
      progress: s.progress,
      lastReport: s.lastReport,
      setAnalyzerRoot: s.setAnalyzerRoot,
      setAnalyzerLargeMinBytes: s.setAnalyzerLargeMinBytes,
      runStorageAnalysisAction: s.runStorageAnalysisAction,
      runCleanCustomItems: s.runCleanCustomItems,
      openRelocatorWithPath: s.openRelocatorWithPath,
      cancelActiveTask: s.cancelActiveTask,
      dismissReport: s.dismissReport,
    }))
  );

  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const [subTab, setSubTab] = useState<AnalyzerTab>("map");
  const [trail, setTrail] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [modalItems, setModalItems] = useState<ScanItem[] | null>(null);
  const [targetExpanded, setTargetExpanded] = useState(true);

  const isCompactTarget = Boolean(analyzerSummary) && !isScanning && !targetExpanded;

  useEffect(() => {
    setTrail([]);
    setSelectedPaths(new Set());
    setVisibleLimit(100);
  }, [analyzerSummary?.root.path]);

  const handleRunAnalysis = (overrideRoot?: string) => {
    setTargetExpanded(false);
    void runStorageAnalysisAction(overrideRoot);
  };

  const handleSelectThreshold = (bytes: number) => {
    setAnalyzerLargeMinBytes(bytes);
    setVisibleLimit(100);
    if (analyzerSummary && analyzerRoot && !isScanning) {
      void runStorageAnalysisAction(analyzerRoot, bytes);
    }
  };

  const handlePickFolder = async () => {
    const folder = await pickFolder();
    if (folder) {
      setAnalyzerRoot(folder);
    }
  };

  const currentNode = useMemo(() => {
    if (!analyzerSummary) return null;
    return findNodeByTrail(analyzerSummary.root, trail);
  }, [analyzerSummary, trail]);

  const breadcrumbNodes = useMemo(() => {
    if (!analyzerSummary) return [];
    const list: StorageNode[] = [analyzerSummary.root];
    let cur = analyzerSummary.root;
    for (const p of trail) {
      const next = cur.children.find((c) => c.path === p && c.isDir);
      if (!next) break;
      list.push(next);
      cur = next;
    }
    return list;
  }, [analyzerSummary, trail]);

  const handleDrillInto = (node: StorageNode) => {
    if (!node.isDir || node.isVirtualOther) return;
    if (node.children.length > 0) {
      setTrail((prev) => [...prev, node.path]);
    } else {
      void runStorageAnalysisAction(node.path);
    }
  };

  const toggleFileSelect = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const activeFileList: LargeFileEntry[] = useMemo(() => {
    if (!analyzerSummary) return [];
    const base =
      subTab === "large" ? analyzerSummary.largeFiles : analyzerSummary.staleLargeFiles;
    const q = query.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.extension.toLowerCase().includes(q)
    );
  }, [analyzerSummary, subTab, query]);

  const selectedFileScanItems: ScanItem[] = useMemo(() => {
    if (!analyzerSummary || selectedPaths.size === 0) return [];
    const allEntries = new Map<string, LargeFileEntry>();
    for (const f of analyzerSummary.largeFiles) allEntries.set(f.path, f);
    for (const f of analyzerSummary.staleLargeFiles) allEntries.set(f.path, f);

    return Array.from(selectedPaths)
      .map((p) => allEntries.get(p))
      .filter((f): f is LargeFileEntry => Boolean(f))
      .map((f) => ({
        id: `analyzer::${f.path}`,
        ruleId: "storage_analyzer_file",
        name: f.name,
        description: `${f.extension} • ${f.parentDir}`,
        category: "app_cache" as const,
        risk: "caution" as const,
        path: f.path,
        sizeBytes: f.sizeBytes,
        fileCount: 1,
        lastModifiedDays: f.lastModifiedDays,
        defaultSelected: false,
        contentsOnly: false,
        notes: null,
      }));
  }, [analyzerSummary, selectedPaths]);

  const selectedFileBytes = selectedFileScanItems.reduce((s, i) => s + i.sizeBytes, 0);

  const openCleanSingleNode = (node: StorageNode) => {
    if (node.isVirtualOther) return;
    setModalItems([
      {
        id: `node::${node.path}`,
        ruleId: "storage_analyzer_node",
        name: node.name,
        description: node.isDir
          ? `${node.fileCount.toLocaleString()} ${t.cleaner.files}`
          : node.path,
        category: "app_cache",
        risk: "caution",
        path: node.path,
        sizeBytes: node.sizeBytes,
        fileCount: node.fileCount,
        lastModifiedDays: null,
        defaultSelected: false,
        contentsOnly: false,
        notes: null,
      },
    ]);
  };

  const activeThresholdLabel =
    LARGE_THRESHOLDS.find((p) => p.bytes === analyzerLargeMinBytes)?.label ?? null;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-4">
      <PageHeader
        title={isAdvanced ? t.analyzer.title : t.nav.analyzer}
        subtitle={t.analyzer.subtitle}
        actions={
          isScanning ? (
            <Button variant="danger" size="lg" onClick={() => void cancelActiveTask()}>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {t.cleaner.cancel}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              disabled={!analyzerRoot || isCleaning}
              onClick={() => handleRunAnalysis()}
            >
              <PieChart className="h-4.5 w-4.5" aria-hidden="true" />
              {analyzerSummary ? t.analyzer.reanalyzeBtn : t.analyzer.analyzeBtn}
            </Button>
          )
        }
      />

      {/* Drive / Folder Selector Bar */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
        {isCompactTarget ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <HardDrive className="h-4 w-4 shrink-0 text-accent-fg" aria-hidden="true" />
              <span className="truncate font-semibold text-fg-primary">{analyzerRoot}</span>
              {isAdvanced && (
                <Badge tone="neutral" shape="tag">
                  {activeThresholdLabel === null
                    ? t.analyzer.allNoLimit
                    : `≥ ${activeThresholdLabel}`}
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setTargetExpanded(true)}>
              {t.common.changeTarget}
            </Button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-fg-primary">
                {t.analyzer.targetLabel}
              </span>
              <div className="flex items-center gap-2">
                {analyzerSummary && (
                  <Button variant="ghost" size="sm" onClick={() => setTargetExpanded(false)}>
                    {t.common.hideTarget}
                  </Button>
                )}
                <Button
                  variant="soft-accent"
                  size="sm"
                  disabled={isScanning}
                  onClick={() => void handlePickFolder()}
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.analyzer.pickFolder}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {disks.map((disk) => {
                const active = analyzerRoot === disk.mountPoint;
                return (
                  <button
                    key={disk.mountPoint}
                    type="button"
                    disabled={isScanning}
                    onClick={() => setAnalyzerRoot(disk.mountPoint)}
                    className={cn(
                      "inline-flex h-9.5 items-center gap-2.5 rounded-xl border px-3.5 text-[13px] font-medium transition-colors duration-150 disabled:opacity-50",
                      active
                        ? "border-accent-border bg-accent-soft text-accent-fg font-semibold"
                        : "border-border-subtle bg-surface-subtle text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                    )}
                  >
                    <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="font-semibold">
                      {disk.name ? `${disk.name} (${disk.mountPoint})` : disk.mountPoint}
                    </span>
                    <span className="text-xs tabular-nums text-fg-muted">
                      {formatBytes(disk.usedBytes)} / {formatBytes(disk.totalBytes)}
                    </span>
                  </button>
                );
              })}

              {analyzerRoot && !disks.some((d) => d.mountPoint === analyzerRoot) && (
                <span className="inline-flex max-w-full items-center gap-2 rounded-xl border border-accent-border bg-accent-soft px-3.5 py-2 text-[13px] font-medium text-accent-fg">
                  <Folder className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{analyzerRoot}</span>
                </span>
              )}
            </div>

            {isAdvanced && (
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <span className="text-[13px] text-fg-secondary">{t.analyzer.thresholdLabel}</span>
                <div className="flex flex-wrap gap-1.5">
                  {LARGE_THRESHOLDS.map((preset) => {
                    const active = analyzerLargeMinBytes === preset.bytes;
                    const pillLabel =
                      preset.label === null ? t.analyzer.allNoLimit : `≥ ${preset.label}`;
                    return (
                      <button
                        key={preset.bytes}
                        type="button"
                        disabled={isScanning}
                        onClick={() => handleSelectThreshold(preset.bytes)}
                        className={cn(
                          "h-7.5 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 disabled:opacity-50",
                          active
                            ? "border-accent-border bg-accent-soft font-semibold text-accent-fg"
                            : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                        )}
                      >
                        {pillLabel}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {isScanning && progress && (
        <TaskProgressBanner
          label={t.analyzer.analyzing}
          meta={`${formatBytes(progress.foundBytes)} • ${progress.scannedItems.toLocaleString()} ${t.cleaner.files}`}
          indeterminate
          currentPath={isAdvanced ? progress.currentPath : undefined}
        />
      )}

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

      {!analyzerSummary && !isScanning ? (
        <EmptyState
          icon={<Sparkles className="h-6.5 w-6.5" aria-hidden="true" />}
          title={t.analyzer.emptyTitle}
          description={t.analyzer.emptyDesc}
        />
      ) : analyzerSummary && currentNode ? (
        <div className="flex flex-col gap-5">
          {/* Summary strip */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
              <p className="text-[13px] text-fg-secondary">{t.analyzer.totalScanned}</p>
              <p className="mt-1 text-2xl font-bold tabular-nums text-accent-fg">
                {formatBytes(analyzerSummary.totalSizeBytes)}
              </p>
              <p className="mt-1 text-xs tabular-nums text-fg-muted">
                {analyzerSummary.totalFiles.toLocaleString()} {t.cleaner.files} ·{" "}
                {analyzerSummary.totalDirs.toLocaleString()} {t.analyzer.folders}
                {isAdvanced ? ` · ${formatDuration(analyzerSummary.durationMs)}` : ""}
              </p>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
              <p className="text-[13px] text-fg-secondary">{t.analyzer.topExtensions}</p>
              <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-track">
                {analyzerSummary.topExtensions.slice(0, 6).map((ext, i) => {
                  const pct =
                    analyzerSummary.totalSizeBytes > 0
                      ? (ext.sizeBytes / analyzerSummary.totalSizeBytes) * 100
                      : 0;
                  return (
                    <div
                      key={ext.extension}
                      className={EXT_COLORS[i % EXT_COLORS.length]}
                      style={{ width: `${Math.max(pct, 1.5)}%` }}
                      title={`${ext.extension}: ${formatBytes(ext.sizeBytes)}`}
                    />
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {analyzerSummary.topExtensions.slice(0, 4).map((ext, i) => (
                  <span
                    key={ext.extension}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-surface-subtle px-2 py-1 text-xs font-medium text-fg-primary"
                  >
                    <span
                      className={cn("h-2 w-2 rounded-full", EXT_COLORS[i % EXT_COLORS.length])}
                      aria-hidden="true"
                    />
                    <span>{ext.extension}</span>
                    <span className="tabular-nums text-fg-muted">
                      {formatBytes(ext.sizeBytes)}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
              <p className="text-[13px] text-fg-secondary">{t.analyzer.largeAndStale}</p>
              <div className="mt-2.5 flex items-center gap-6">
                <div>
                  <p className="text-xl font-bold tabular-nums text-fg-primary">
                    {analyzerSummary.largeFiles.length.toLocaleString()}
                  </p>
                  <p className="text-xs text-fg-muted">{t.analyzer.tabLarge}</p>
                </div>
                <div className="h-9 w-px bg-border-subtle" aria-hidden="true" />
                <div>
                  <p className="text-xl font-bold tabular-nums text-risk-review-fg">
                    {analyzerSummary.staleLargeFiles.length.toLocaleString()}
                  </p>
                  <p className="text-xs text-fg-muted">{t.analyzer.tabStale}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-view segmented tabs */}
          <div
            className="inline-flex w-fit flex-wrap items-center gap-1 rounded-xl bg-surface-subtle p-1"
            role="tablist"
          >
            {(
              [
                { id: "map" as const, label: t.analyzer.tabMap, icon: PieChart },
                {
                  id: "large" as const,
                  label: `${t.analyzer.tabLarge} (${analyzerSummary.totalMatchingLargeFiles.toLocaleString()})`,
                  icon: FileWarning,
                },
                {
                  id: "stale" as const,
                  label: `${t.analyzer.tabStale} (${analyzerSummary.staleLargeFiles.length})`,
                  icon: Clock,
                },
              ]
            ).map(({ id, label, icon: Icon }) => {
              const active = subTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSubTab(id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-[13px] font-medium transition-all duration-150",
                    active
                      ? "bg-surface-card font-semibold text-accent-fg shadow-card"
                      : "text-fg-secondary hover:text-fg-primary"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab 1: Treemap + Folder Drill-Down */}
          {subTab === "map" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <nav
                  aria-label="Breadcrumb"
                  className="flex flex-wrap items-center gap-1 text-[13px]"
                >
                  {trail.length > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      className="mr-1.5"
                      onClick={() => setTrail((prev) => prev.slice(0, -1))}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      {t.analyzer.backUp}
                    </Button>
                  )}

                  {breadcrumbNodes.map((bNode, idx) => (
                    <span key={bNode.path} className="inline-flex items-center gap-1">
                      {idx > 0 && (
                        <ChevronRight className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        onClick={() => setTrail(trail.slice(0, idx))}
                        className={cn(
                          "rounded-lg px-2.5 py-1 font-medium transition-colors duration-150",
                          idx === breadcrumbNodes.length - 1
                            ? "bg-accent-soft font-semibold text-accent-fg"
                            : "text-fg-secondary hover:bg-surface-hover hover:text-fg-primary"
                        )}
                      >
                        {bNode.name}
                      </button>
                    </span>
                  ))}
                </nav>

                {isAdvanced && trail.length > 0 && (
                  <Button
                    variant="soft-accent"
                    size="sm"
                    disabled={isScanning}
                    onClick={() => handleRunAnalysis(currentNode.path)}
                  >
                    <PieChart className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.analyzer.deepScanHere}
                  </Button>
                )}
              </div>

              <Suspense fallback={<div className="h-72 rounded-xl bg-surface-subtle" />}>
                <StorageTreemap
                  nodes={currentNode.children}
                  onSelectFolder={handleDrillInto}
                  hoverHint={t.analyzer.hoverHint}
                  otherLabel={t.common.otherGroup}
                  filesLabel={t.cleaner.files}
                />
              </Suspense>

              <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
                {currentNode.children.length === 0 ? (
                  <div className="p-8 text-center text-sm text-fg-secondary">
                    {t.analyzer.depthLimitHint}
                  </div>
                ) : (
                  <div className="divide-y divide-border-subtle">
                    {currentNode.children.map((child) => (
                      <div
                        key={`${child.path}-${child.name}`}
                        className="flex items-center gap-3.5 px-5 py-3.5 text-[13.5px] transition-colors duration-150 hover:bg-surface-hover/50"
                      >
                        <button
                          type="button"
                          disabled={!child.isDir || child.isVirtualOther}
                          onClick={() => handleDrillInto(child)}
                          className={cn(
                            "flex min-w-0 flex-1 items-center gap-3.5 text-left",
                            child.isDir && !child.isVirtualOther
                              ? "cursor-pointer"
                              : "cursor-default"
                          )}
                        >
                          <div
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                              child.isVirtualOther
                                ? "bg-surface-subtle text-fg-muted"
                                : child.isDir
                                ? "bg-accent-soft text-accent-fg"
                                : "bg-info-soft text-info-fg"
                            )}
                          >
                            {child.isDir ? (
                              <Folder className="h-4.5 w-4.5" aria-hidden="true" />
                            ) : (
                              <File className="h-4.5 w-4.5" aria-hidden="true" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold text-fg-primary">
                                {child.name}
                              </span>
                              <span className="shrink-0 font-bold tabular-nums text-fg-primary">
                                {formatBytes(child.sizeBytes)}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2.5">
                              <ProgressBar
                                percent={Math.min(100, Math.max(child.percentage, 1))}
                                size="sm"
                                className="flex-1"
                              />
                              <span className="w-12 shrink-0 text-right text-xs tabular-nums text-fg-muted">
                                {child.percentage.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </button>

                        {!child.isVirtualOther && (
                          <div className="flex shrink-0 items-center gap-1">
                            {child.isDir && (
                              <IconButton
                                ariaLabel={`${t.analyzer.moveToDrive}: ${child.name}`}
                                title={t.analyzer.moveToDrive}
                                onClick={() => openRelocatorWithPath(child.path)}
                              >
                                <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                              </IconButton>
                            )}
                            <IconButton
                              ariaLabel={`${t.cleaner.reveal}: ${child.name}`}
                              title={t.cleaner.reveal}
                              onClick={() => void revealInFileManager(child.path)}
                            >
                              <FolderOpen className="h-4 w-4" aria-hidden="true" />
                            </IconButton>
                            <IconButton
                              ariaLabel={`${t.analyzer.moveTrash}: ${child.name}`}
                              title={t.analyzer.moveTrash}
                              tone="danger"
                              onClick={() => openCleanSingleNode(child)}
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </IconButton>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 2 & 3: Large Files / Stale Large Files */}
          {subTab !== "map" && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <SearchInput
                    value={query}
                    onChange={(val) => {
                      setQuery(val);
                      setVisibleLimit(100);
                    }}
                    placeholder={t.analyzer.searchPlaceholder}
                    clearLabel={t.common.clearSearch}
                    className="w-72"
                  />

                  {isAdvanced && subTab === "large" && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {LARGE_THRESHOLDS.map((preset) => {
                        const active = analyzerLargeMinBytes === preset.bytes;
                        const pillLabel =
                          preset.label === null ? t.analyzer.allNoLimit : `≥ ${preset.label}`;
                        return (
                          <button
                            key={preset.bytes}
                            type="button"
                            disabled={isScanning}
                            onClick={() => handleSelectThreshold(preset.bytes)}
                            className={cn(
                              "h-8.5 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 disabled:opacity-50",
                              active
                                ? "border-accent-border bg-accent-soft font-semibold text-accent-fg"
                                : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                            )}
                          >
                            {pillLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {subTab === "large" && analyzerSummary.totalMatchingLargeFiles > 0 && (
                  <span className="text-[13px] tabular-nums text-fg-secondary">
                    {t.analyzer.showingFiles}{" "}
                    <strong className="font-semibold text-fg-primary">
                      {Math.min(visibleLimit, activeFileList.length).toLocaleString()}
                    </strong>{" "}
                    {t.analyzer.ofFiles}{" "}
                    <strong className="font-semibold text-fg-primary">
                      {(query.trim()
                        ? activeFileList.length
                        : analyzerSummary.totalMatchingLargeFiles
                      ).toLocaleString()}
                    </strong>{" "}
                    {t.cleaner.files}
                  </span>
                )}
              </div>

              <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
                {activeFileList.length === 0 ? (
                  <div className="p-12 text-center text-sm text-fg-secondary">
                    {subTab === "large" ? t.analyzer.noLargeFiles : t.analyzer.noStaleFiles}
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-border-subtle">
                      {activeFileList.slice(0, visibleLimit).map((file) => {
                        const checked = selectedPaths.has(file.path);
                        return (
                          <div
                            key={file.path}
                            className={cn(
                              "flex items-center gap-3.5 px-5 py-3.5 text-[13.5px] transition-colors duration-150",
                              checked ? "bg-accent-soft/70" : "hover:bg-surface-hover/50"
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              ariaLabel={file.path}
                              onChange={() => toggleFileSelect(file.path)}
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-semibold text-fg-primary">
                                  {file.name}
                                </span>
                                <Badge tone="neutral" shape="tag" mono={isAdvanced}>
                                  {file.extension}
                                </Badge>
                                {file.lastModifiedDays !== null && (
                                  <span className="text-xs font-medium tabular-nums text-risk-review-fg">
                                    ·{" "}
                                    {file.lastModifiedDays === 0
                                      ? t.cleaner.today
                                      : `${file.lastModifiedDays} ${t.cleaner.ageDays}`}
                                  </span>
                                )}
                              </div>
                              <p
                                className={cn(
                                  "mt-0.5 truncate text-xs text-fg-muted",
                                  isAdvanced && "font-mono"
                                )}
                                title={file.path}
                              >
                                {isAdvanced ? file.path : file.parentDir}
                              </p>
                            </div>

                            <span className="shrink-0 font-bold tabular-nums text-fg-primary">
                              {formatBytes(file.sizeBytes)}
                            </span>

                            <IconButton
                              ariaLabel={`${t.cleaner.reveal}: ${file.name}`}
                              title={t.cleaner.reveal}
                              onClick={() => void revealInFileManager(file.path)}
                            >
                              <FolderOpen className="h-4 w-4" aria-hidden="true" />
                            </IconButton>
                          </div>
                        );
                      })}
                    </div>

                    {activeFileList.length > visibleLimit && (
                      <div className="border-t border-border-subtle p-3.5 text-center">
                        <Button
                          variant="soft-accent"
                          size="sm"
                          onClick={() => setVisibleLimit((prev) => prev + 100)}
                        >
                          {t.analyzer.loadMore} (
                          {(activeFileList.length - visibleLimit).toLocaleString()}{" "}
                          {t.common.remaining})
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </div>

              {selectedFileScanItems.length > 0 && (
                <StickyActionBar
                  left={
                    <span className="font-medium tabular-nums text-accent-fg">
                      {t.cleaner.selected}: <strong>{formatBytes(selectedFileBytes)}</strong> (
                      {selectedFileScanItems.length})
                    </span>
                  }
                  right={
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedPaths(new Set())}
                      >
                        {t.cleaner.clearSelection}
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => setModalItems(selectedFileScanItems)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                        {isAdvanced ? t.cleaner.previewClean : t.common.basicCleanBtn} (
                        {formatBytes(selectedFileBytes)})
                      </Button>
                    </>
                  }
                />
              )}
            </div>
          )}
        </div>
      ) : null}

      {modalItems && (
        <Suspense fallback={null}>
          <DryRunModal
            items={modalItems}
            onClean={async (mode, dryRun) => {
              const res = await runCleanCustomItems(modalItems, mode, dryRun);
              if (res && !dryRun) {
                setSelectedPaths(new Set());
              }
              return res;
            }}
            onClose={() => setModalItems(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
