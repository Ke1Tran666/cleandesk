import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  File,
  FileWarning,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  PieChart,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { DryRunModal } from "@/components/DryRunModal";
import { StorageTreemap } from "@/components/StorageTreemap";
import { translations } from "@/i18n/translations";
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
  "bg-emerald-500",
  "bg-sky-500",
  "bg-violet-500",
  "bg-amber-500",
  "bg-rose-500",
  "bg-teal-500",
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
    config,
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
    cancelActiveTask,
    dismissReport,
  } = useCleanerStore();

  const t = translations[config.language];
  const isLight = config.theme === "light";

  const [subTab, setSubTab] = useState<AnalyzerTab>("map");
  const [trail, setTrail] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [visibleLimit, setVisibleLimit] = useState(100);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(new Set());
  const [modalItems, setModalItems] = useState<ScanItem[] | null>(null);

  useEffect(() => {
    setTrail([]);
    setSelectedPaths(new Set());
    setVisibleLimit(100);
  }, [analyzerSummary?.root.path]);

  const handleSelectThreshold = (bytes: number) => {
    setAnalyzerLargeMinBytes(bytes);
    setVisibleLimit(100);
    if (analyzerSummary && analyzerRoot && !isScanning) {
      void runStorageAnalysisAction(analyzerRoot, bytes);
    }
  };

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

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
      // At preview depth limit -> deep scan directly into this folder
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

  const openCleanSingleNode = (node: StorageNode) => {
    if (node.isVirtualOther) return;
    setModalItems([
      {
        id: `node::${node.path}`,
        ruleId: "storage_analyzer_node",
        name: node.name,
        description: node.isDir
          ? `${node.fileCount.toLocaleString()} files`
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

  return (
    <div className="flex h-full flex-col gap-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.analyzer.title}</h2>
          <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {t.analyzer.subtitle}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isScanning ? (
            <button
              type="button"
              onClick={() => void cancelActiveTask()}
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-rose-500"
            >
              <Square className="h-4 w-4 fill-current" />
              {t.cleaner.cancel}
            </button>
          ) : (
            <button
              type="button"
              disabled={!analyzerRoot || isCleaning}
              onClick={() => void runStorageAnalysisAction()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <PieChart className="h-4 w-4" />
              {analyzerSummary ? t.analyzer.reanalyzeBtn : t.analyzer.analyzeBtn}
            </button>
          )}
        </div>
      </div>

      {/* Drive / Folder Selector Bar */}
      <div className={`space-y-3 rounded-2xl border p-4 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t.analyzer.targetLabel}
          </span>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void handlePickFolder()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            {t.analyzer.pickFolder}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {disks.map((disk) => {
            const active = analyzerRoot === disk.mountPoint;
            return (
              <button
                key={disk.mountPoint}
                type="button"
                disabled={isScanning}
                onClick={() => setAnalyzerRoot(disk.mountPoint)}
                className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                  active
                    ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                    : isLight
                    ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    : "border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                }`}
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span className="font-semibold">{disk.mountPoint}</span>
                <span className="text-[11px] text-slate-400">
                  {formatBytes(disk.usedBytes)} / {formatBytes(disk.totalBytes)}
                </span>
              </button>
            );
          })}

          {analyzerRoot && !disks.some((d) => d.mountPoint === analyzerRoot) && (
            <span
              className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs text-emerald-500`}
            >
              <Folder className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{analyzerRoot}</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="text-xs text-slate-400">{t.analyzer.thresholdLabel}</span>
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
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                      : isLight
                      ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      : "border-slate-700/80 bg-slate-900 text-slate-400 hover:border-slate-600"
                  }`}
                >
                  {pillLabel}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Progress */}
      {isScanning && progress && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-medium">
            <div className="flex items-center gap-2 text-emerald-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{t.analyzer.analyzing}</span>
            </div>
            <span className="font-bold tabular-nums text-emerald-500">
              {formatBytes(progress.foundBytes)} • {progress.scannedItems.toLocaleString()}{" "}
              {t.cleaner.files}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800/70">
            <div className="h-full w-2/3 animate-pulse rounded-full bg-emerald-500" />
          </div>
          {progress.currentPath && (
            <p className="mt-1.5 truncate font-mono text-[11px] text-slate-400">
              {progress.currentPath}
            </p>
          )}
        </div>
      )}

      {lastReport && !lastReport.dryRun && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            <div className="text-xs">
              <p className="text-sm font-semibold text-emerald-500">
                {t.cleaner.reportSuccess} — {t.cleaner.reportFreed}{" "}
                {formatBytes(lastReport.totalFreedBytes)} ({lastReport.succeeded} OK)
              </p>
              {lastReport.mode === "trash" && (
                <p className="mt-0.5 text-slate-400">{t.cleaner.trashHint}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={dismissReport}
            className="rounded-md p-1 text-slate-400 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main Content */}
      {!analyzerSummary && !isScanning ? (
        <div
          className={`flex flex-1 flex-col items-center justify-center rounded-2xl border p-12 text-center ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">{t.analyzer.emptyTitle}</h3>
          <p className="mt-1 max-w-md text-sm text-slate-400">{t.analyzer.emptyDesc}</p>
        </div>
      ) : analyzerSummary && currentNode ? (
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pr-1">
          {/* Summary strip */}
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            <div className={`rounded-2xl border p-4 ${cardClass}`}>
              <p className="text-xs text-slate-400">{t.analyzer.totalScanned}</p>
              <p className="mt-1 text-2xl font-bold text-emerald-500">
                {formatBytes(analyzerSummary.totalSizeBytes)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {analyzerSummary.totalFiles.toLocaleString()} {t.cleaner.files} •{" "}
                {analyzerSummary.totalDirs.toLocaleString()} {t.analyzer.folders} •{" "}
                {formatDuration(analyzerSummary.durationMs)}
              </p>
            </div>

            <div className={`rounded-2xl border p-4 ${cardClass}`}>
              <p className="text-xs text-slate-400">{t.analyzer.topExtensions}</p>
              <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-800/60">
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
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {analyzerSummary.topExtensions.slice(0, 5).map((ext, i) => (
                  <span
                    key={ext.extension}
                    className="inline-flex items-center gap-1 rounded-md bg-slate-800/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-300"
                  >
                    <span className={`h-2 w-2 rounded-full ${EXT_COLORS[i % EXT_COLORS.length]}`} />
                    <span>{ext.extension}</span>
                    <span className="text-slate-400">{formatBytes(ext.sizeBytes)}</span>
                  </span>
                ))}
              </div>
            </div>

            <div className={`rounded-2xl border p-4 ${cardClass}`}>
              <p className="text-xs text-slate-400">{t.analyzer.largeAndStale}</p>
              <div className="mt-2 flex items-center gap-5">
                <div>
                  <p className="text-xl font-bold">{analyzerSummary.largeFiles.length}</p>
                  <p className="text-[11px] text-slate-400">{t.analyzer.tabLarge}</p>
                </div>
                <div className="h-8 w-px bg-slate-800" />
                <div>
                  <p className="text-xl font-bold text-amber-500">
                    {analyzerSummary.staleLargeFiles.length}
                  </p>
                  <p className="text-[11px] text-slate-400">{t.analyzer.tabStale}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Sub-view tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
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
                    onClick={() => setSubTab(id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-500"
                        : isLight
                        ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {subTab !== "map" && selectedFileScanItems.length > 0 && (
              <button
                type="button"
                onClick={() => setModalItems(selectedFileScanItems)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {t.cleaner.previewClean} ({selectedFileScanItems.length} •{" "}
                {formatBytes(selectedFileScanItems.reduce((s, i) => s + i.sizeBytes, 0))})
              </button>
            )}
          </div>

          {/* Tab 1: Treemap + Folder Drill-Down */}
          {subTab === "map" && (
            <div className="space-y-4">
              {/* Breadcrumb bar */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  {trail.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTrail((prev) => prev.slice(0, -1))}
                      className={`mr-1 inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium ${
                        isLight
                          ? "border-slate-200 bg-white hover:bg-slate-50"
                          : "border-slate-700 bg-slate-900 hover:bg-slate-800"
                      }`}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      {t.analyzer.backUp}
                    </button>
                  )}

                  {breadcrumbNodes.map((bNode, idx) => (
                    <span key={bNode.path} className="inline-flex items-center gap-1">
                      {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-slate-500" />}
                      <button
                        type="button"
                        onClick={() => setTrail(trail.slice(0, idx))}
                        className={`rounded-md px-2 py-1 font-medium transition-colors ${
                          idx === breadcrumbNodes.length - 1
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {bNode.name}
                      </button>
                    </span>
                  ))}
                </div>

                {trail.length > 0 && (
                  <button
                    type="button"
                    disabled={isScanning}
                    onClick={() => void runStorageAnalysisAction(currentNode.path)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20"
                  >
                    <PieChart className="h-3.5 w-3.5" />
                    {t.analyzer.deepScanHere}
                  </button>
                )}
              </div>

              <StorageTreemap
                nodes={currentNode.children}
                onSelectFolder={handleDrillInto}
                hoverHint={t.analyzer.hoverHint}
                isLight={isLight}
              />

              {/* Ranked children list */}
              <div className={`overflow-hidden rounded-2xl border ${cardClass}`}>
                {currentNode.children.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400">
                    {t.analyzer.depthLimitHint}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/40">
                    {currentNode.children.map((child) => (
                      <div
                        key={`${child.path}-${child.name}`}
                        className={`flex items-center gap-3 px-4 py-3 text-xs transition-colors ${
                          isLight ? "hover:bg-slate-50" : "hover:bg-slate-800/40"
                        }`}
                      >
                        <button
                          type="button"
                          disabled={!child.isDir || child.isVirtualOther}
                          onClick={() => handleDrillInto(child)}
                          className={`flex min-w-0 flex-1 items-center gap-3 text-left ${
                            child.isDir && !child.isVirtualOther ? "cursor-pointer" : "cursor-default"
                          }`}
                        >
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              child.isVirtualOther
                                ? "bg-slate-700/40 text-slate-400"
                                : child.isDir
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-sky-500/15 text-sky-400"
                            }`}
                          >
                            {child.isDir ? (
                              <Folder className="h-4 w-4" />
                            ) : (
                              <File className="h-4 w-4" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate font-semibold">{child.name}</span>
                              <span className="shrink-0 font-bold tabular-nums">
                                {formatBytes(child.sizeBytes)}
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-2">
                              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-800/50">
                                <div
                                  className="h-full rounded-full bg-emerald-500/80"
                                  style={{ width: `${Math.min(100, Math.max(child.percentage, 1))}%` }}
                                />
                              </div>
                              <span className="w-12 shrink-0 text-right text-[11px] tabular-nums text-slate-400">
                                {child.percentage.toFixed(1)}%
                              </span>
                            </div>
                          </div>
                        </button>

                        {!child.isVirtualOther && (
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              title={t.cleaner.reveal}
                              onClick={() => void revealInFileManager(child.path)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              title={t.analyzer.moveTrash}
                              onClick={() => openCleanSingleNode(child)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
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
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-72">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setVisibleLimit(100);
                      }}
                      placeholder={t.analyzer.searchPlaceholder}
                      className={`w-full rounded-lg border py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 ${
                        isLight
                          ? "border-slate-200 bg-white text-slate-900"
                          : "border-slate-700 bg-slate-900 text-slate-100"
                      }`}
                    />
                  </div>

                  {subTab === "large" && (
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
                            className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                              active
                                ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                                : isLight
                                ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                : "border-slate-700/80 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                            }`}
                          >
                            {pillLabel}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {subTab === "large" && analyzerSummary.totalMatchingLargeFiles > 0 && (
                  <span className="text-xs text-slate-400">
                    {t.analyzer.showingFiles}{" "}
                    <strong>{Math.min(visibleLimit, activeFileList.length).toLocaleString()}</strong>{" "}
                    {t.analyzer.ofFiles}{" "}
                    <strong>
                      {(query.trim()
                        ? activeFileList.length
                        : analyzerSummary.totalMatchingLargeFiles
                      ).toLocaleString()}
                    </strong>{" "}
                    {t.cleaner.files}
                  </span>
                )}
              </div>

              <div className={`overflow-hidden rounded-2xl border ${cardClass}`}>
                {activeFileList.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-400">
                    {subTab === "large" ? t.analyzer.noLargeFiles : t.analyzer.noStaleFiles}
                  </div>
                ) : (
                  <>
                    <div className="divide-y divide-slate-800/40">
                      {activeFileList.slice(0, visibleLimit).map((file) => {
                        const checked = selectedPaths.has(file.path);
                        return (
                          <div
                            key={file.path}
                            className={`flex items-center gap-3 px-4 py-3 text-xs transition-colors ${
                              checked
                                ? isLight
                                  ? "bg-emerald-50/70"
                                  : "bg-emerald-500/8"
                                : isLight
                                ? "hover:bg-slate-50"
                                : "hover:bg-slate-800/40"
                            }`}
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              onClick={() => toggleFileSelect(file.path)}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${
                                checked
                                  ? "border-emerald-500 bg-emerald-500 text-white"
                                  : isLight
                                  ? "border-slate-300 bg-white hover:border-emerald-500"
                                  : "border-slate-600 bg-slate-950 hover:border-emerald-500"
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-semibold">{file.name}</span>
                                <span className="rounded bg-slate-800/70 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                                  {file.extension}
                                </span>
                                {file.lastModifiedDays !== null && (
                                  <span className="text-[11px] text-amber-500">
                                    •{" "}
                                    {file.lastModifiedDays === 0
                                      ? t.cleaner.today
                                      : `${file.lastModifiedDays} ${t.cleaner.ageDays}`}
                                  </span>
                                )}
                              </div>
                              <p
                                className="mt-0.5 truncate font-mono text-[11px] text-slate-400"
                                title={file.path}
                              >
                                {file.path}
                              </p>
                            </div>

                            <span className="shrink-0 font-bold tabular-nums">
                              {formatBytes(file.sizeBytes)}
                            </span>

                            <button
                              type="button"
                              title={t.cleaner.reveal}
                              onClick={() => void revealInFileManager(file.path)}
                              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                            >
                              <FolderOpen className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {activeFileList.length > visibleLimit && (
                      <div className="border-t border-slate-800/50 p-3 text-center">
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((prev) => prev + 100)}
                          className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-4 py-1.5 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20"
                        >
                          {t.analyzer.loadMore} (
                          {(activeFileList.length - visibleLimit).toLocaleString()} còn lại)
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {modalItems && (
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
      )}
    </div>
  );
}
