import { useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CopyCheck,
  FolderOpen,
  FolderPlus,
  Loader2,
  Search,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { DryRunModal } from "@/components/DryRunModal";
import { translations } from "@/i18n/translations";
import { formatBytes, formatDuration } from "@/lib/format";
import { pickFolder, revealInFileManager } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanItem } from "@/types/cleaner";

const SIZE_PRESETS = [
  { label: "10 KB", bytes: 10 * 1024 },
  { label: "100 KB", bytes: 100 * 1024 },
  { label: "1 MB", bytes: 1024 * 1024 },
  { label: "10 MB", bytes: 10 * 1024 * 1024 },
  { label: "100 MB", bytes: 100 * 1024 * 1024 },
];

export function DuplicateFinderPage() {
  const {
    config,
    dupRoots,
    dupMinSizeBytes,
    dupSummary,
    dupSelectedPaths,
    isScanning,
    isCleaning,
    progress,
    lastReport,
    addDupRoot,
    removeDupRoot,
    setDupMinSizeBytes,
    runDuplicateScanAction,
    toggleDupSelect,
    autoSelectDuplicates,
    clearDupSelection,
    runCleanDuplicates,
    cancelActiveTask,
    addWhitelistPath,
    dismissReport,
  } = useCleanerStore();

  const t = translations[config.language];
  const isLight = config.theme === "light";

  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [guardNotice, setGuardNotice] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

  const handleAddFolder = async () => {
    const folder = await pickFolder();
    if (folder) addDupRoot(folder);
  };

  const toggleGroupCollapse = (hash: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });
  };

  const handleToggleFile = (hash: string, path: string) => {
    const ok = toggleDupSelect(hash, path);
    if (!ok) {
      setGuardNotice(true);
      setTimeout(() => setGuardNotice(false), 2600);
    }
  };

  const filteredGroups = useMemo(() => {
    if (!dupSummary) return [];
    const q = query.trim().toLowerCase();
    if (!q) return dupSummary.groups;
    return dupSummary.groups.filter((g) =>
      g.files.some(
        (f) => f.fileName.toLowerCase().includes(q) || f.path.toLowerCase().includes(q)
      )
    );
  }, [dupSummary, query]);

  const selectedScanItems: ScanItem[] = useMemo(() => {
    if (!dupSummary || dupSelectedPaths.size === 0) return [];
    return dupSummary.groups.flatMap((g) =>
      g.files
        .filter((f) => dupSelectedPaths.has(f.path))
        .map((f) => ({
          id: `dup::${f.path}`,
          ruleId: "duplicate_file",
          name: f.fileName,
          description: `Duplicate copy (BLAKE3 ${g.hash.slice(0, 10)})`,
          category: "app_cache" as const,
          risk: "caution" as const,
          path: f.path,
          sizeBytes: f.sizeBytes,
          fileCount: 1,
          lastModifiedDays: null,
          defaultSelected: false,
          contentsOnly: false,
          notes: null,
        }))
    );
  }, [dupSummary, dupSelectedPaths]);

  const selectedBytes = selectedScanItems.reduce((sum, i) => sum + i.sizeBytes, 0);

  const stageLabel =
    progress?.phase === "dup_stage_1"
      ? t.duplicates.stage1
      : progress?.phase === "dup_stage_2"
      ? t.duplicates.stage2
      : progress?.phase === "dup_stage_3"
      ? t.duplicates.stage3
      : progress?.currentRule ?? t.cleaner.scanning;

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.duplicates.title}</h2>
          <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {t.duplicates.subtitle}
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
              disabled={dupRoots.length === 0 || isCleaning}
              onClick={() => void runDuplicateScanAction()}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <CopyCheck className="h-4 w-4" />
              {dupSummary ? t.duplicates.rescanBtn : t.duplicates.scanBtn}
            </button>
          )}
        </div>
      </div>

      {/* Folder selection & min size bar */}
      <div className={`space-y-3 rounded-2xl border p-4 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t.duplicates.foldersTitle}
          </span>
          <button
            type="button"
            disabled={isScanning}
            onClick={() => void handleAddFolder()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20 disabled:opacity-50"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            {t.duplicates.addFolder}
          </button>
        </div>

        {dupRoots.length === 0 ? (
          <p className="text-xs text-slate-400">{t.duplicates.noFolders}</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {dupRoots.map((root) => (
              <span
                key={root}
                className={`inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 font-mono text-xs ${
                  isLight
                    ? "border-slate-200 bg-slate-50 text-slate-700"
                    : "border-slate-700/80 bg-slate-950/60 text-slate-200"
                }`}
              >
                <span className="truncate">{root}</span>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => removeDupRoot(root)}
                  className="text-slate-400 hover:text-rose-400"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-slate-400">{t.duplicates.minSizeLabel}</span>
          <div className="flex flex-wrap gap-1.5">
            {SIZE_PRESETS.map((preset) => {
              const active = dupMinSizeBytes === preset.bytes;
              return (
                <button
                  key={preset.label}
                  type="button"
                  disabled={isScanning}
                  onClick={() => setDupMinSizeBytes(preset.bytes)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-all ${
                    active
                      ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                      : isLight
                      ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      : "border-slate-700/80 bg-slate-900 text-slate-400 hover:border-slate-600 hover:text-slate-200"
                  }`}
                >
                  ≥ {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Live 3-stage progress */}
      {isScanning && progress && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-medium">
            <div className="flex items-center gap-2 text-emerald-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{stageLabel}</span>
            </div>
            <span className="font-bold tabular-nums text-emerald-500">
              {progress.percent}% • {progress.scannedItems.toLocaleString()} {t.duplicates.filesScanned}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800/70">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-150"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>
      )}

      {guardNotice && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-500">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>{t.duplicates.keepGuardHint}</span>
        </div>
      )}

      {lastReport && !lastReport.dryRun && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-500" />
            <div className="text-xs">
              <p className="text-sm font-semibold text-emerald-500">
                {t.cleaner.reportSuccess} — {t.cleaner.reportFreed}{" "}
                {formatBytes(lastReport.totalFreedBytes)} ({lastReport.succeeded} OK
                {lastReport.failed > 0 ? `, ${lastReport.failed} ${t.cleaner.reportSkipped}` : ""})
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

      {!dupSummary && !isScanning ? (
        <div
          className={`flex flex-1 flex-col items-center justify-center rounded-2xl border p-12 text-center ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">{t.duplicates.emptyIdleTitle}</h3>
          <p className="mt-1 max-w-md text-sm text-slate-400">{t.duplicates.emptyIdleDesc}</p>
        </div>
      ) : dupSummary && dupSummary.groups.length === 0 && !isScanning ? (
        <div
          className={`flex flex-1 flex-col items-center justify-center rounded-2xl border p-12 text-center ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <CheckCircle2 className="h-10 w-10 text-emerald-500" />
          <p className="mt-3 text-sm font-medium">{t.duplicates.emptyNoDuplicates}</p>
          <p className="mt-1 text-xs text-slate-400">
            {dupSummary.totalFilesScanned.toLocaleString()} {t.duplicates.filesScanned} •{" "}
            {formatDuration(dupSummary.durationMs)}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.duplicates.searchPlaceholder}
                className={`w-72 rounded-lg border py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 ${
                  isLight
                    ? "border-slate-200 bg-white text-slate-900"
                    : "border-slate-700 bg-slate-900 text-slate-100"
                }`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={autoSelectDuplicates}
                className="rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-3 py-1.5 font-semibold text-emerald-500 hover:bg-emerald-500/20"
              >
                {t.duplicates.autoSelect}
              </button>
              <button
                type="button"
                onClick={clearDupSelection}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 font-medium text-slate-400 hover:text-slate-200"
              >
                {t.duplicates.clearSelection}
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto pr-1">
            {filteredGroups.map((group) => {
              const isCollapsed = collapsed.has(group.hash);
              const unselectedInGroup = group.files.filter(
                (f) => !dupSelectedPaths.has(f.path)
              ).length;

              return (
                <div key={group.hash} className={`overflow-hidden rounded-2xl border ${cardClass}`}>
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapse(group.hash)}
                    className={`flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      isLight ? "bg-slate-50/80 hover:bg-slate-100/80" : "bg-slate-950/40 hover:bg-slate-800/40"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          isCollapsed ? "-rotate-90" : ""
                        }`}
                      />
                      <span className="truncate text-sm font-semibold">
                        {group.files[0]?.fileName}
                      </span>
                      <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-400">
                        ×{group.files.length} {t.duplicates.copies}
                      </span>
                      <span className="hidden font-mono text-[10px] text-slate-500 sm:inline">
                        #{group.hash.slice(0, 10)}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-xs">
                      <span className="text-slate-400">{formatBytes(group.sizeBytes)} / file</span>
                      <span className="font-bold text-amber-500">
                        {t.duplicates.wasted}: {formatBytes(group.wastedBytes)}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-slate-800/40">
                      {group.files.map((file) => {
                        const checked = dupSelectedPaths.has(file.path);
                        const isLastUnselected = !checked && unselectedInGroup <= 1;
                        return (
                          <div
                            key={file.path}
                            className={`flex items-center gap-3 px-4 py-2.5 text-xs transition-colors ${
                              checked
                                ? isLight
                                  ? "bg-rose-50/70"
                                  : "bg-rose-500/8"
                                : isLight
                                ? "hover:bg-slate-50"
                                : "hover:bg-slate-800/30"
                            }`}
                          >
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              disabled={isLastUnselected}
                              title={isLastUnselected ? t.duplicates.keepGuardHint : undefined}
                              onClick={() => handleToggleFile(group.hash, file.path)}
                              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-all ${
                                checked
                                  ? "border-rose-500 bg-rose-500 text-white"
                                  : isLastUnselected
                                  ? "cursor-not-allowed border-emerald-500/40 bg-emerald-500/10 opacity-60"
                                  : isLight
                                  ? "border-slate-300 bg-white hover:border-emerald-500"
                                  : "border-slate-600 bg-slate-950 hover:border-emerald-500"
                              }`}
                            >
                              {checked && <Check className="h-3 w-3 stroke-[3]" />}
                            </button>

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-medium">{file.fileName}</span>
                                {file.isRecommendedKeep && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-500 ring-1 ring-emerald-500/30">
                                    <ShieldCheck className="h-3 w-3" />
                                    {t.duplicates.keepBadge}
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

                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                title={t.cleaner.reveal}
                                onClick={() => void revealInFileManager(file.path)}
                                className={`rounded-md p-1.5 transition-colors ${
                                  isLight
                                    ? "text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                                }`}
                              >
                                <FolderOpen className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                title={t.cleaner.whitelist}
                                onClick={() => void addWhitelistPath(file.parentDir)}
                                className={`rounded-md p-1.5 transition-colors ${
                                  isLight
                                    ? "text-slate-500 hover:bg-slate-200 hover:text-emerald-600"
                                    : "text-slate-400 hover:bg-slate-800 hover:text-emerald-400"
                                }`}
                              >
                                <ShieldPlus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {dupSummary && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
                isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/90"
              }`}
            >
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span>
                  <strong>{dupSummary.groups.length}</strong> {t.duplicates.groupsFound} •{" "}
                  {t.duplicates.wasted}: <strong>{formatBytes(dupSummary.totalWastedBytes)}</strong>
                </span>
                <span className="text-slate-400">
                  • {dupSummary.totalFilesScanned.toLocaleString()} {t.duplicates.filesScanned} (
                  {formatDuration(dupSummary.durationMs)})
                </span>
                <span className="text-emerald-500">
                  {t.cleaner.selected}: <strong>{formatBytes(selectedBytes)}</strong> (
                  {selectedScanItems.length})
                </span>
              </div>

              <button
                type="button"
                disabled={selectedScanItems.length === 0 || isScanning || isCleaning}
                onClick={() => setShowModal(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Trash2 className="h-4 w-4" />
                {t.cleaner.previewClean} ({formatBytes(selectedBytes)})
              </button>
            </div>
          )}
        </>
      )}

      {showModal && (
        <DryRunModal
          items={selectedScanItems}
          onClean={runCleanDuplicates}
          onClose={() => setShowModal(false)}
        />
      )}
    </div>
  );
}
