import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Radar,
  Search,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { DryRunModal } from "@/components/DryRunModal";
import { FilterToggle } from "@/components/FilterToggle";
import { RiskFilterDropdown, type RiskFilterValue } from "@/components/RiskFilterDropdown";
import { ScanItemTable } from "@/components/ScanItemTable";
import { translations } from "@/i18n/translations";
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
    config,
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
  } = useCleanerStore();

  const t = translations[config.language];
  const isLight = config.theme === "light";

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
          item.lastModifiedDays !== null && item.lastModifiedDays >= config.staleArtifactDays
      ).length,
    [scopedItems, config.staleArtifactDays]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedItems.filter((item) => {
      if (mode === "all") {
        if (groupFilter === "smart" && !SMART_CATEGORIES.includes(item.category)) return false;
        if (groupFilter === "dev_ai" && !DEV_AI_CATEGORIES.includes(item.category)) return false;
      }
      if (riskFilter !== "all" && item.risk !== riskFilter) return false;
      if (
        (mode === "dev_ai" || mode === "all") &&
        staleOnly &&
        (item.lastModifiedDays === null || item.lastModifiedDays < config.staleArtifactDays)
      ) {
        return false;
      }
      if (q && !item.name.toLowerCase().includes(q) && !item.path.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [scopedItems, query, riskFilter, groupFilter, staleOnly, mode, config.staleArtifactDays]);

  const selectedItems = useMemo(
    () => scopedItems.filter((item) => selectedIds.has(item.id)),
    [scopedItems, selectedIds]
  );

  const selectedBytes = selectedItems.reduce((sum, i) => sum + i.sizeBytes, 0);
  const totalScopedBytes = scopedItems.reduce((sum, i) => sum + i.sizeBytes, 0);

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {mode === "all"
              ? t.cleaner.allTitle
              : mode === "smart"
              ? t.cleaner.smartTitle
              : t.cleaner.devAiTitle}
          </h2>
          <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {mode === "all"
              ? t.cleaner.allSubtitle
              : mode === "smart"
              ? t.cleaner.smartSubtitle
              : t.cleaner.devAiSubtitle}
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
              disabled={isCleaning}
              onClick={() => void runScanScope(mode)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500"
            >
              <Radar className="h-4 w-4" />
              {hasScannedThisScope ? t.cleaner.rescan : t.cleaner.scanNow}
            </button>
          )}
        </div>
      </div>

      {isScanning && progress && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="flex items-center justify-between text-sm font-medium">
            <div className="flex items-center gap-2 text-emerald-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>
                {t.cleaner.scanning} {progress.currentRule}
              </span>
            </div>
            <span className="font-bold tabular-nums text-emerald-500">
              {progress.percent}% • {formatBytes(progress.foundBytes)}
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-800/70">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-150"
              style={{ width: `${progress.percent}%` }}
            />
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

      {!hasScannedThisScope && !isScanning ? (
        <div
          className={`flex flex-1 flex-col items-center justify-center rounded-2xl border p-12 text-center ${
            isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/40"
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-500">
            <Sparkles className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-lg font-semibold">{t.cleaner.emptyTitle}</h3>
          <p className="mt-1 max-w-md text-sm text-slate-400">{t.cleaner.emptyDesc}</p>
        </div>
      ) : (
        <>
          {mode === "all" && (
            <div className="flex flex-wrap items-center gap-2">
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
                    onClick={() => setGroupFilter(tab.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
                      active
                        ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-500"
                        : isLight
                        ? "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                        active
                          ? "bg-emerald-500/20 text-emerald-400"
                          : isLight
                          ? "bg-slate-100 text-slate-600"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.cleaner.searchPlaceholder}
                  className={`w-64 rounded-lg border py-2 pl-9 pr-3 text-xs outline-none focus:border-emerald-500 ${
                    isLight
                      ? "border-slate-200 bg-white text-slate-900"
                      : "border-slate-700 bg-slate-900 text-slate-100"
                  }`}
                />
              </div>

              <RiskFilterDropdown
                value={riskFilter}
                onChange={setRiskFilter}
                counts={riskCounts}
                lang={config.language}
                isLight={isLight}
              />

              {(mode === "dev_ai" || mode === "all") && (
                <FilterToggle
                  checked={staleOnly}
                  onChange={setStaleOnly}
                  label={`${t.cleaner.staleOnly} ${config.staleArtifactDays} ${t.cleaner.days}`}
                  count={staleCount}
                  isLight={isLight}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => selectSafeOnly(filteredItems)}
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 font-medium text-emerald-500 hover:bg-emerald-500/20"
              >
                {t.cleaner.selectSafe}
              </button>
              <button
                type="button"
                onClick={() => selectAllVisible(filteredItems)}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 font-medium text-slate-400 hover:text-slate-200"
              >
                {t.cleaner.selectAll}
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="rounded-lg border border-slate-700 px-2.5 py-1.5 font-medium text-slate-400 hover:text-slate-200"
              >
                {t.cleaner.clearSelection}
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pr-1">
            <ScanItemTable items={filteredItems} />
          </div>

          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
              isLight ? "border-slate-200 bg-white" : "border-slate-800 bg-slate-900/90"
            }`}
          >
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <span>
                {t.cleaner.found}: <strong>{formatBytes(totalScopedBytes)}</strong> (
                {scopedItems.length})
              </span>
              {scanSummary && (
                <span className="text-slate-400">• {formatDuration(scanSummary.durationMs)}</span>
              )}
              <span className="text-emerald-500">
                {t.cleaner.selected}: <strong>{formatBytes(selectedBytes)}</strong> (
                {selectedItems.length})
              </span>
            </div>

            <button
              type="button"
              disabled={selectedItems.length === 0 || isScanning || isCleaning}
              onClick={() => setShowModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition-all hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" />
              {t.cleaner.previewClean} ({formatBytes(selectedBytes)})
            </button>
          </div>
        </>
      )}

      {showModal && <DryRunModal items={selectedItems} onClose={() => setShowModal(false)} />}
    </div>
  );
}
