import {
  AlertTriangle,
  Clock,
  Cpu,
  HardDrive,
  Radar,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { translations } from "@/i18n/translations";
import { formatBytes, formatTimestamp } from "@/lib/format";
import { openMacOsFdaSettings } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanScope } from "@/types/cleaner";

export function DashboardPage() {
  const {
    config,
    disks,
    platform,
    auditLogs,
    setActiveTab,
    runScanScope,
    refreshSystem,
    isScanning,
  } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";

  const launchScan = (scope: ScanScope, targetTab: "full_scan" | "smart" | "dev_ai") => {
    setActiveTab(targetTab);
    void runScanScope(scope);
  };

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.dashboard.title}</h2>
          <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {t.dashboard.subtitle}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refreshSystem()}
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
            isLight
              ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
              : "border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-800"
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {platform?.needsFullDiskAccessHint && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div>
              <h3 className="text-sm font-semibold text-amber-500">{t.dashboard.fdaTitle}</h3>
              <p className="text-xs text-amber-400/90">{t.dashboard.fdaDesc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void openMacOsFdaSettings()}
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            {t.dashboard.fdaAction}
          </button>
        </div>
      )}

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t.dashboard.disksTitle}
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {disks.map((disk) => {
            const pct =
              disk.totalBytes > 0
                ? Math.min(100, Math.round((disk.usedBytes / disk.totalBytes) * 100))
                : 0;
            const barColor =
              pct >= 90 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
            return (
              <div key={disk.mountPoint} className={`rounded-2xl border p-4 ${cardClass}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                      <HardDrive className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {disk.mountPoint} {disk.name ? `(${disk.name})` : ""}
                      </p>
                      <p className="text-xs text-slate-400">
                        {disk.kind} • {disk.fileSystem || "FS"} • {formatBytes(disk.totalBytes)}
                      </p>
                    </div>
                  </div>
                  <span className="text-sm font-bold tabular-nums">{pct}%</span>
                </div>

                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800/50">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>

                <div className="mt-2.5 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {t.dashboard.used}: <strong className="text-slate-200">{formatBytes(disk.usedBytes)}</strong>
                  </span>
                  <span>
                    {t.dashboard.free}: <strong className="text-emerald-500">{formatBytes(disk.availableBytes)}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t.dashboard.quickActions}
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <button
            type="button"
            disabled={isScanning}
            onClick={() => launchScan("all", "full_scan")}
            className="group rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 to-teal-500/5 p-5 text-left transition-all hover:border-emerald-400/60 hover:shadow-lg hover:shadow-emerald-500/10"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500 text-slate-950">
              <Radar className="h-5 w-5" />
            </div>
            <h4 className="mt-3 text-base font-semibold">{t.dashboard.scanAll}</h4>
            <p className="mt-1 text-xs text-slate-400">{t.dashboard.scanAllDesc}</p>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => launchScan("smart", "smart")}
            className={`group rounded-2xl border p-5 text-left transition-all hover:border-emerald-500/40 ${cardClass}`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <Sparkles className="h-5 w-5" />
            </div>
            <h4 className="mt-3 text-base font-semibold">{t.dashboard.scanSmart}</h4>
            <p className="mt-1 text-xs text-slate-400">{t.dashboard.scanSmartDesc}</p>
          </button>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => launchScan("dev_ai", "dev_ai")}
            className={`group rounded-2xl border p-5 text-left transition-all hover:border-emerald-500/40 ${cardClass}`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400">
              <Cpu className="h-5 w-5" />
            </div>
            <h4 className="mt-3 text-base font-semibold">{t.dashboard.scanDevAi}</h4>
            <p className="mt-1 text-xs text-slate-400">{t.dashboard.scanDevAiDesc}</p>
          </button>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {t.dashboard.recentHistory}
        </h3>
        <div className={`rounded-2xl border ${cardClass}`}>
          {auditLogs.length === 0 ? (
            <div className="flex items-center gap-3 p-5 text-sm text-slate-400">
              <Clock className="h-4 w-4" />
              <span>{t.dashboard.noHistory}</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-800/50">
              {auditLogs.slice(0, 6).map((entry) => (
                <div
                  key={entry.timestamp}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-medium text-emerald-500">
                      {entry.mode === "trash" ? "Trash" : "Permanent"}
                    </span>
                    <span className="text-slate-400">{formatTimestamp(entry.timestamp)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-slate-400">
                      {entry.succeeded} {t.dashboard.itemsCleaned}
                    </span>
                    <span className="font-bold text-emerald-500">
                      +{formatBytes(entry.totalFreedBytes)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
