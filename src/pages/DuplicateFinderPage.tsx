import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  CheckCircle2,
  ChevronDown,
  CopyCheck,
  Folder,
  FolderOpen,
  FolderPlus,
  ShieldCheck,
  ShieldPlus,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";

const DryRunModal = lazy(() =>
  import("@/components/DryRunModal").then((m) => ({ default: m.DryRunModal }))
);
const INITIAL_VISIBLE_GROUPS = 40;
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
import { SearchInput } from "@/components/ui/SearchInput";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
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
    uiMode,
    language,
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
  } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      language: s.config.language,
      dupRoots: s.dupRoots,
      dupMinSizeBytes: s.dupMinSizeBytes,
      dupSummary: s.dupSummary,
      dupSelectedPaths: s.dupSelectedPaths,
      isScanning: s.isScanning,
      isCleaning: s.isCleaning,
      progress: s.progress,
      lastReport: s.lastReport,
      addDupRoot: s.addDupRoot,
      removeDupRoot: s.removeDupRoot,
      setDupMinSizeBytes: s.setDupMinSizeBytes,
      runDuplicateScanAction: s.runDuplicateScanAction,
      toggleDupSelect: s.toggleDupSelect,
      autoSelectDuplicates: s.autoSelectDuplicates,
      clearDupSelection: s.clearDupSelection,
      runCleanDuplicates: s.runCleanDuplicates,
      cancelActiveTask: s.cancelActiveTask,
      addWhitelistPath: s.addWhitelistPath,
      dismissReport: s.dismissReport,
    }))
  );

  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const [query, setQuery] = useState("");
  const [visibleGroups, setVisibleGroups] = useState(INITIAL_VISIBLE_GROUPS);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [guardNotice, setGuardNotice] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [configExpanded, setConfigExpanded] = useState(true);

  useEffect(() => {
    setVisibleGroups(INITIAL_VISIBLE_GROUPS);
  }, [dupSummary, query]);

  const isCompactConfig = Boolean(dupSummary) && !isScanning && !configExpanded;

  const handleAddFolder = async () => {
    const folder = await pickFolder();
    if (folder) addDupRoot(folder);
  };

  const handleStartScan = () => {
    setConfigExpanded(false);
    void runDuplicateScanAction();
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

  const activePresetLabel =
    SIZE_PRESETS.find((p) => p.bytes === dupMinSizeBytes)?.label ??
    formatBytes(dupMinSizeBytes);

  return (
    <div className="flex flex-1 flex-col gap-5 pb-4">
      <PageHeader
        title={isAdvanced ? t.duplicates.title : t.nav.duplicates}
        subtitle={isAdvanced ? t.duplicates.subtitle : t.duplicates.emptyIdleDesc}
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
              disabled={dupRoots.length === 0 || isCleaning}
              onClick={handleStartScan}
            >
              <CopyCheck className="h-4.5 w-4.5" aria-hidden="true" />
              {dupSummary ? t.duplicates.rescanBtn : t.duplicates.scanBtn}
            </Button>
          )
        }
      />

      {/* Folder selection bar */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
        {isCompactConfig ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5">
              <Folder className="h-4 w-4 shrink-0 text-accent-fg" aria-hidden="true" />
              <span className="font-semibold text-fg-primary">
                {dupRoots.length} {t.analyzer.folders}
              </span>
              <span className="truncate text-fg-muted">{dupRoots.join(", ")}</span>
              {isAdvanced && (
                <Badge tone="neutral" shape="tag">
                  ≥ {activePresetLabel}
                </Badge>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setConfigExpanded(true)}>
              {t.common.changeTarget}
            </Button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-fg-primary">
                {t.duplicates.foldersTitle}
              </span>
              <div className="flex items-center gap-2">
                {dupSummary && (
                  <Button variant="ghost" size="sm" onClick={() => setConfigExpanded(false)}>
                    {t.common.hideTarget}
                  </Button>
                )}
                <Button
                  variant="soft-accent"
                  size="sm"
                  disabled={isScanning}
                  onClick={() => void handleAddFolder()}
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.duplicates.addFolder}
                </Button>
              </div>
            </div>

            {dupRoots.length === 0 ? (
              <p className="text-[13px] text-fg-secondary">{t.duplicates.noFolders}</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {dupRoots.map((root) => (
                  <span
                    key={root}
                    className="inline-flex max-w-full items-center gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-1.5 text-[13px] text-fg-primary"
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-accent-fg" aria-hidden="true" />
                    <span className={cn("truncate", isAdvanced && "font-mono text-xs")}>{root}</span>
                    <button
                      type="button"
                      disabled={isScanning}
                      aria-label={`${t.common.removeFolder}: ${root}`}
                      onClick={() => removeDupRoot(root)}
                      className="rounded-md p-0.5 text-fg-muted transition-colors hover:bg-risk-danger-soft hover:text-risk-danger-fg disabled:opacity-40"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {isAdvanced && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="text-[13px] text-fg-secondary">{t.duplicates.minSizeLabel}</span>
                <div className="flex flex-wrap gap-1.5">
                  {SIZE_PRESETS.map((preset) => {
                    const active = dupMinSizeBytes === preset.bytes;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={isScanning}
                        onClick={() => setDupMinSizeBytes(preset.bytes)}
                        className={cn(
                          "h-7.5 rounded-lg border px-2.5 text-xs font-medium tabular-nums transition-colors duration-150 disabled:opacity-50",
                          active
                            ? "border-accent-border bg-accent-soft font-semibold text-accent-fg"
                            : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                        )}
                      >
                        ≥ {preset.label}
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
          label={stageLabel}
          meta={`${progress.percent}% • ${progress.scannedItems.toLocaleString()} ${t.duplicates.filesScanned}`}
          percent={progress.percent}
        />
      )}

      {guardNotice && (
        <Banner
          tone="review"
          icon={<ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />}
          title={t.duplicates.keepGuardHint}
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

      {!dupSummary && !isScanning ? (
        <EmptyState
          icon={<Sparkles className="h-6.5 w-6.5" aria-hidden="true" />}
          title={t.duplicates.emptyIdleTitle}
          description={t.duplicates.emptyIdleDesc}
          action={
            <Button variant="soft-accent" onClick={() => void handleAddFolder()}>
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              {t.duplicates.addFolder}
            </Button>
          }
        />
      ) : dupSummary && dupSummary.groups.length === 0 && !isScanning ? (
        <EmptyState
          icon={<CheckCircle2 className="h-6.5 w-6.5" aria-hidden="true" />}
          title={t.duplicates.emptyNoDuplicates}
          description={`${dupSummary.totalFilesScanned.toLocaleString()} ${t.duplicates.filesScanned} • ${formatDuration(dupSummary.durationMs)}`}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder={t.duplicates.searchPlaceholder}
              clearLabel={t.common.clearSearch}
              className="w-72"
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="soft-accent" size="sm" onClick={autoSelectDuplicates}>
                {t.duplicates.autoSelect}
              </Button>
              {selectedScanItems.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearDupSelection}>
                  {t.duplicates.clearSelection}
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1 space-y-3.5">
            {filteredGroups.slice(0, visibleGroups).map((group) => {
              const isCollapsed = collapsed.has(group.hash);
              const unselectedInGroup = group.files.filter(
                (f) => !dupSelectedPaths.has(f.path)
              ).length;

              return (
                <div
                  key={group.hash}
                  className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card"
                >
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => toggleGroupCollapse(group.hash)}
                    className="flex w-full items-center justify-between gap-3 bg-surface-subtle/60 px-5 py-3.5 text-left transition-colors duration-150 hover:bg-surface-hover/70"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "h-4 w-4 shrink-0 text-fg-muted transition-transform duration-150",
                          isCollapsed && "-rotate-90"
                        )}
                      />
                      <span className="truncate text-sm font-semibold text-fg-primary">
                        {group.files[0]?.fileName}
                      </span>
                      <Badge tone="violet">
                        ×{group.files.length} {t.duplicates.copies}
                      </Badge>
                      {isAdvanced && (
                        <span className="hidden font-mono text-xs text-fg-muted sm:inline">
                          #{group.hash.slice(0, 10)}
                        </span>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-3 text-[13px] tabular-nums">
                      <span className="text-fg-secondary">{formatBytes(group.sizeBytes)}</span>
                      <span className="font-semibold text-risk-review-fg">
                        {t.duplicates.wasted}: {formatBytes(group.wastedBytes)}
                      </span>
                    </div>
                  </button>

                  {!isCollapsed && (
                    <div className="divide-y divide-border-subtle">
                      {group.files.map((file) => {
                        const checked = dupSelectedPaths.has(file.path);
                        const isLastUnselected = !checked && unselectedInGroup <= 1;
                        return (
                          <div
                            key={file.path}
                            className={cn(
                              "flex items-center gap-3.5 px-5 py-3.5 text-[13.5px] transition-colors duration-150",
                              checked ? "bg-risk-danger-soft/75" : "hover:bg-surface-hover/50"
                            )}
                          >
                            <Checkbox
                              checked={checked}
                              disabled={isLastUnselected}
                              protectedLock={isLastUnselected}
                              tone="danger"
                              title={isLastUnselected ? t.duplicates.keepGuardHint : undefined}
                              ariaLabel={file.path}
                              onChange={() => handleToggleFile(group.hash, file.path)}
                            />

                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate font-medium text-fg-primary">
                                  {file.fileName}
                                </span>
                                {file.isRecommendedKeep && (
                                  <Badge tone="safe">
                                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t.duplicates.keepBadge}
                                  </Badge>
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

                            <div className="flex shrink-0 items-center gap-1">
                              <IconButton
                                ariaLabel={`${t.cleaner.reveal}: ${file.fileName}`}
                                title={t.cleaner.reveal}
                                onClick={() => void revealInFileManager(file.path)}
                              >
                                <FolderOpen className="h-4 w-4" aria-hidden="true" />
                              </IconButton>
                              {isAdvanced && (
                                <IconButton
                                  ariaLabel={`${t.cleaner.whitelist}: ${file.parentDir}`}
                                  title={t.cleaner.whitelist}
                                  tone="accent"
                                  onClick={() => void addWhitelistPath(file.parentDir)}
                                >
                                  <ShieldPlus className="h-4 w-4" aria-hidden="true" />
                                </IconButton>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {filteredGroups.length > visibleGroups && (
              <div className="pt-1 text-center">
                <Button
                  variant="soft-accent"
                  size="sm"
                  onClick={() => setVisibleGroups((prev) => prev + INITIAL_VISIBLE_GROUPS)}
                >
                  {t.analyzer.loadMore} ({(filteredGroups.length - visibleGroups).toLocaleString()}{" "}
                  {t.common.remaining})
                </Button>
              </div>
            )}
          </div>

          {dupSummary && (
            <StickyActionBar
              left={
                <>
                  <span className="tabular-nums">
                    <strong className="font-semibold text-fg-primary">
                      {dupSummary.groups.length}
                    </strong>{" "}
                    {t.duplicates.groupsFound} · {t.duplicates.wasted}:{" "}
                    <strong className="font-semibold text-fg-primary">
                      {formatBytes(dupSummary.totalWastedBytes)}
                    </strong>
                  </span>
                  {isAdvanced && (
                    <span className="tabular-nums text-fg-muted">
                      · {dupSummary.totalFilesScanned.toLocaleString()} {t.duplicates.filesScanned} (
                      {formatDuration(dupSummary.durationMs)})
                    </span>
                  )}
                  <span className="font-medium tabular-nums text-accent-fg">
                    {t.cleaner.selected}: <strong>{formatBytes(selectedBytes)}</strong> (
                    {selectedScanItems.length})
                  </span>
                </>
              }
              right={
                <Button
                  variant="primary"
                  disabled={selectedScanItems.length === 0 || isScanning || isCleaning}
                  onClick={() => setShowModal(true)}
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  {isAdvanced ? t.cleaner.previewClean : t.common.basicCleanBtn} (
                  {formatBytes(selectedBytes)})
                </Button>
              }
            />
          )}
        </>
      )}

      {showModal && (
        <Suspense fallback={null}>
          <DryRunModal
            items={selectedScanItems}
            onClean={runCleanDuplicates}
            onClose={() => setShowModal(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
