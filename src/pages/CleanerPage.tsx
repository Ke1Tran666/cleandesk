import { lazy, Suspense, useMemo, useState } from "react";
import { Radar, Sparkles, Square, Trash2 } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { FilterToggle } from "@/components/FilterToggle";
import { RiskFilterDropdown, type RiskFilterValue } from "@/components/RiskFilterDropdown";
import { ScanItemTable } from "@/components/ScanItemTable";

const DryRunModal = lazy(() =>
  import("@/components/DryRunModal").then((m) => ({ default: m.DryRunModal }))
);
import {
  CleanReportBanner,
  EmptyState,
  PageHeader,
  StickyActionBar,
  TaskProgressBanner,
} from "@/components/patterns/PageShell";
import { Button } from "@/components/ui/Button";
import { SearchInput } from "@/components/ui/SearchInput";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes, formatDuration } from "@/lib/format";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanCategory } from "@/types/cleaner";

interface CleanerPageProps {
  mode: "all" | "smart" | "dev_ai";
}

const SMART_CATEGORIES: ScanCategory[] = ["system_temp", "app_cache", "chat_media"];
const DEV_AI_CATEGORIES: ScanCategory[] = [
  "dev_package_cache",
  "dev_build_artifact",
  "ai_model",
  "container_cache",
];
const ALL_CATEGORIES: ScanCategory[] = [...SMART_CATEGORIES, ...DEV_AI_CATEGORIES];

export function CleanerPage({ mode }: CleanerPageProps) {
  const {
    uiMode,
    language,
    staleArtifactDays,
    scanSummary,
    scannedScopes,
    selectedIds,
    isScanning,
    isCleaning,
    progress,
    lastReport,
    runScanScope,
    cancelActiveTask,
    selectSafeOnly,
    selectAllVisible,
    clearSelection,
    dismissReport,
  } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      language: s.config.language,
      staleArtifactDays: s.config.staleArtifactDays,
      scanSummary: s.scanSummary,
      scannedScopes: s.scannedScopes,
      selectedIds: s.selectedIds,
      isScanning: s.isScanning,
      isCleaning: s.isCleaning,
      progress: s.progress,
      lastReport: s.lastReport,
      runScanScope: s.runScanScope,
      cancelActiveTask: s.cancelActiveTask,
      selectSafeOnly: s.selectSafeOnly,
      selectAllVisible: s.selectAllVisible,
      clearSelection: s.clearSelection,
      dismissReport: s.dismissReport,
    }))
  );

  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const [query, setQuery] = useState("");
  const [riskFilter, setRiskFilter] = useState<RiskFilterValue>("all");
  const [groupFilter, setGroupFilter] = useState<"all" | "smart" | "dev_ai">("all");
  const [staleOnly, setStaleOnly] = useState(false);
  const [showModal, setShowModal] = useState(false);

  const hasScannedThisScope =
    scannedScopes.has(mode) || (mode !== "all" && scannedScopes.has("all"));

  const allowedCategories =
    mode === "all"
      ? ALL_CATEGORIES
      : mode === "smart"
      ? SMART_CATEGORIES
      : DEV_AI_CATEGORIES;

  const scopedItems = useMemo(() => {
    if (!scanSummary || !hasScannedThisScope) return [];
    return scanSummary.items.filter((item) => allowedCategories.includes(item.category));
  }, [scanSummary, hasScannedThisScope, allowedCategories]);

  const groupCounts = useMemo(
    () => ({
      all: scopedItems.length,
      smart: scopedItems.filter((i) => SMART_CATEGORIES.includes(i.category)).length,
      dev_ai: scopedItems.filter((i) => DEV_AI_CATEGORIES.includes(i.category)).length,
    }),
    [scopedItems]
  );

  const riskCounts = useMemo<Record<RiskFilterValue, number>>(() => {
    const counts: Record<RiskFilterValue, number> = {
      all: scopedItems.length,
      safe: 0,
      review: 0,
      caution: 0,
    };
    for (const item of scopedItems) {
      counts[item.risk] += 1;
    }
    return counts;
  }, [scopedItems]);

  const staleCount = useMemo(
    () =>
      scopedItems.filter(
        (item) =>
          item.lastModifiedDays !== null && item.lastModifiedDays >= staleArtifactDays
      ).length,
    [scopedItems, staleArtifactDays]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (isAdvanced && mode === "all") {
        if (groupFilter === "smart" && !SMART_CATEGORIES.includes(item.category)) return false;
        if (groupFilter === "dev_ai" && !DEV_AI_CATEGORIES.includes(item.category)) return false;
      }
      if (riskFilter !== "all" && item.risk !== riskFilter) return false;
      if (
        isAdvanced &&
        (mode === "dev_ai" || mode === "all") &&
        staleOnly &&
        (item.lastModifiedDays === null || item.lastModifiedDays < staleArtifactDays)
      ) {
        return false;
      }
      if (q && !item.name.toLowerCase().includes(q) && !item.path.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [
    scopedItems,
    query,
    riskFilter,
    groupFilter,
    staleOnly,
    mode,
    isAdvanced,
    staleArtifactDays,
  ]);

  const selectedItems = useMemo(
    () => scopedItems.filter((item) => selectedIds.has(item.id)),
    [scopedItems, selectedIds]
  );

  const selectedBytes = selectedItems.reduce((sum, i) => sum + i.sizeBytes, 0);
  const totalScopedBytes = scopedItems.reduce((sum, i) => sum + i.sizeBytes, 0);

  const pageTitle =
    mode === "all"
      ? t.cleaner.allTitle
      : mode === "smart"
      ? t.cleaner.smartTitle
      : t.cleaner.devAiTitle;

  const pageSubtitle =
    mode === "all"
      ? t.cleaner.allSubtitle
      : mode === "smart"
      ? t.cleaner.smartSubtitle
      : t.cleaner.devAiSubtitle;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-4">
      <PageHeader
        title={pageTitle}
        subtitle={pageSubtitle}
        actions={
          isScanning || isCleaning ? (
            <Button variant="danger" size="lg" onClick={() => void cancelActiveTask()}>
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              {isCleaning ? t.cleaner.cancelClean : t.cleaner.cancel}
            </Button>
          ) : (
            <Button
              variant="primary"
              size="lg"
              disabled={isCleaning}
              onClick={() => void runScanScope(mode)}
            >
              <Radar className="h-4.5 w-4.5" aria-hidden="true" />
              {hasScannedThisScope ? t.cleaner.rescan : t.cleaner.scanNow}
            </Button>
          )
        }
      />

      {isScanning && progress && (
        <TaskProgressBanner
          label={`${t.cleaner.scanning} ${progress.currentRule}`}
          meta={`${progress.percent}% • ${formatBytes(progress.foundBytes)}`}
          percent={progress.percent}
          currentPath={isAdvanced ? progress.currentPath : undefined}
        />
      )}

      {isCleaning && progress && (
        <TaskProgressBanner
          label={`${t.cleaner.cleaning} ${progress.currentRule}`}
          meta={
            progress.totalItems
              ? `${progress.percent}% • ${progress.scannedItems.toLocaleString()}/${progress.totalItems.toLocaleString()} ${t.cleaner.files} (${t.cleaner.remainingFiles} ${Math.max(0, progress.totalItems - progress.scannedItems).toLocaleString()}) • ${formatBytes(progress.foundBytes)}`
              : `${progress.percent}% • ${formatBytes(progress.foundBytes)}`
          }
          percent={progress.percent}
          currentPath={progress.currentPath || undefined}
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

      {!hasScannedThisScope && !isScanning ? (
        <EmptyState
          icon={<Sparkles className="h-6.5 w-6.5" aria-hidden="true" />}
          title={t.cleaner.emptyTitle}
          description={t.cleaner.emptyDesc}
          action={
            <Button variant="primary" size="lg" onClick={() => void runScanScope(mode)}>
              <Radar className="h-4.5 w-4.5" aria-hidden="true" />
              {t.cleaner.scanNow}
            </Button>
          }
        />
      ) : (
        <>
          {isAdvanced && mode === "all" && (
            <div className="flex flex-wrap items-center gap-2" role="tablist">
              {(
                [
                  { id: "all" as const, label: t.cleaner.groupAll, count: groupCounts.all },
                  { id: "smart" as const, label: t.cleaner.groupSmart, count: groupCounts.smart },
                  { id: "dev_ai" as const, label: t.cleaner.groupDevAi, count: groupCounts.dev_ai },
                ]
              ).map((tab) => {
                const active = groupFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setGroupFilter(tab.id)}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition-colors duration-150",
                      active
                        ? "border-accent-border bg-accent-soft text-accent-fg"
                        : "border-border-subtle bg-surface-card text-fg-secondary shadow-card hover:bg-surface-hover hover:text-fg-primary"
                    )}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs tabular-nums leading-none",
                        active
                          ? "bg-accent-solid/15 text-accent-fg"
                          : "bg-surface-subtle text-fg-secondary"
                      )}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Filter Toolbar — Simple in Basic mode, Rich in Advanced mode */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <SearchInput
                value={query}
                onChange={setQuery}
                placeholder={t.cleaner.searchPlaceholder}
                clearLabel={t.common.clearSearch}
                className="w-68"
              />

              {!isAdvanced ? (
                <div className="inline-flex items-center gap-1 rounded-xl bg-surface-subtle p-1">
                  <button
                    type="button"
                    onClick={() => setRiskFilter("all")}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all",
                      riskFilter === "all"
                        ? "bg-surface-card font-semibold text-fg-primary shadow-card"
                        : "text-fg-secondary hover:text-fg-primary"
                    )}
                  >
                    {t.common.allItems} ({riskCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRiskFilter("safe")}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all",
                      riskFilter === "safe"
                        ? "bg-surface-card font-semibold text-safe-fg shadow-card"
                        : "text-fg-secondary hover:text-fg-primary"
                    )}
                  >
                    {t.common.safeOnly} ({riskCounts.safe})
                  </button>
                </div>
              ) : (
                <>
                  <RiskFilterDropdown
                    value={riskFilter}
                    onChange={setRiskFilter}
                    counts={riskCounts}
                    lang={language}
                  />

                  {(mode === "dev_ai" || mode === "all") && (
                    <FilterToggle
                      checked={staleOnly}
                      onChange={setStaleOnly}
                      label={`${t.cleaner.staleOnly} ${staleArtifactDays} ${t.cleaner.days}`}
                      count={staleCount}
                    />
                  )}
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="soft-accent" size="sm" onClick={() => selectSafeOnly(filteredItems)}>
                {t.cleaner.selectSafe}
              </Button>
              {isAdvanced && (
                <Button variant="secondary" size="sm" onClick={() => selectAllVisible(filteredItems)}>
                  {t.cleaner.selectAll}
                </Button>
              )}
              {selectedItems.length > 0 && (
                <Button variant="ghost" size="sm" onClick={clearSelection}>
                  {t.cleaner.clearSelection}
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1">
            <ScanItemTable items={filteredItems} />
          </div>

          <StickyActionBar
            left={
              <>
                <span className="tabular-nums">
                  {t.cleaner.found}:{" "}
                  <strong className="font-semibold text-fg-primary">
                    {formatBytes(totalScopedBytes)}
                  </strong>{" "}
                  ({scopedItems.length})
                </span>
                {isAdvanced && scanSummary && (
                  <span className="tabular-nums text-fg-muted">
                    · {formatDuration(scanSummary.durationMs)}
                  </span>
                )}
                <span className="font-medium tabular-nums text-accent-fg">
                  {t.cleaner.selected}: <strong>{formatBytes(selectedBytes)}</strong> (
                  {selectedItems.length})
                </span>
              </>
            }
            right={
              <Button
                variant="primary"
                size="md"
                disabled={selectedItems.length === 0 || isScanning || isCleaning}
                onClick={() => setShowModal(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                {isAdvanced ? t.cleaner.previewClean : t.common.basicCleanBtn} (
                {formatBytes(selectedBytes)})
              </Button>
            }
          />
        </>
      )}

      {showModal && (
        <Suspense fallback={null}>
          <DryRunModal items={selectedItems} onClose={() => setShowModal(false)} />
        </Suspense>
      )}
    </div>
  );
}
