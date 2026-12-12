import {
  AlertTriangle,
  Clock,
  Cpu,
  HardDrive,
  PieChart,
  Radar,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { PageHeader } from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { Banner, ProgressBar } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { translations } from "@/i18n/translations";
import { formatBytes, formatTimestamp } from "@/lib/format";
import { openMacOsFdaSettings } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanScope } from "@/types/cleaner";

export function DashboardPage() {
  const {
    uiMode,
    language,
    disks,
    platform,
    auditLogs,
    setActiveTab,
    runScanScope,
    refreshSystem,
    isScanning,
  } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      language: s.config.language,
      disks: s.disks,
      platform: s.platform,
      auditLogs: s.auditLogs,
      setActiveTab: s.setActiveTab,
      runScanScope: s.runScanScope,
      refreshSystem: s.refreshSystem,
      isScanning: s.isScanning,
    }))
  );
  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const launchScan = (scope: ScanScope, targetTab: "full_scan" | "smart" | "dev_ai") => {
    setActiveTab(targetTab);
    void runScanScope(scope);
  };

  const totalBytes = disks.reduce((sum, d) => sum + d.totalBytes, 0);
  const usedBytes = disks.reduce((sum, d) => sum + d.usedBytes, 0);
  const freeBytes = disks.reduce((sum, d) => sum + d.availableBytes, 0);
  const usedPct = totalBytes > 0 ? Math.min(100, Math.round((usedBytes / totalBytes) * 100)) : 0;

  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - usedPct / 100);

  return (
    <div className="space-y-7 pb-6">
      <PageHeader
        title={t.dashboard.title}
        subtitle={t.dashboard.subtitle}
        actions={
          <Button variant="secondary" size="sm" onClick={() => void refreshSystem()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {t.common.refresh}
          </Button>
        }
      />

      {platform?.needsFullDiskAccessHint && (
        <Banner
          tone="review"
          icon={<AlertTriangle className="h-5 w-5" aria-hidden="true" />}
          title={t.dashboard.fdaTitle}
          description={t.dashboard.fdaDesc}
          action={
            <Button variant="warning" size="sm" onClick={() => void openMacOsFdaSettings()}>
              {t.dashboard.fdaAction}
            </Button>
          }
        />
      )}

      {/* Friendly Calm Hero Card */}
      <section className="rounded-2xl border border-border-subtle bg-surface-card bg-hero-aura p-6 shadow-card sm:p-7">
        <div className="flex flex-col items-start gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-6">
            {/* Circular Storage Gauge */}
            <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
              <svg className="h-28 w-28 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
                <defs>
                  <linearGradient id="cleandesk-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#7c3aed" />
                    <stop offset="100%" stopColor="#3b82f6" />
                  </linearGradient>
                </defs>
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="var(--track-bg)"
                  strokeWidth="9"
                />
                <circle
                  cx="56"
                  cy="56"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#cleandesk-ring-grad)"
                  strokeWidth="9"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-300"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-bold tabular-nums text-fg-primary">{usedPct}%</span>
                <span className="text-[11px] text-fg-muted">{t.dashboard.used}</span>
              </div>
            </div>

            <div className="min-w-0 space-y-1.5">
              <h3 className="text-lg font-bold tracking-tight text-fg-primary">
                {t.common.heroHeadline}
              </h3>
              <p className="text-sm text-fg-secondary tabular-nums">
                <strong className="font-semibold text-safe-fg">{formatBytes(freeBytes)}</strong>{" "}
                {t.common.heroSummaryFree}{" "}
                <strong className="font-semibold text-fg-primary">
                  {formatBytes(totalBytes)}
                </strong>
                {disks.length > 0 && (
                  <span className="text-fg-muted">
                    {" "}
                    · {disks.length} {t.common.heroTotalDrives}
                  </span>
                )}
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-2.5">
                <Button
                  variant="primary"
                  size="lg"
                  disabled={isScanning}
                  onClick={() => launchScan(isAdvanced ? "all" : "smart", isAdvanced ? "full_scan" : "smart")}
                >
                  <Sparkles className="h-4.5 w-4.5" aria-hidden="true" />
                  {t.common.heroPrimaryCta}
                </Button>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={() => setActiveTab("analyzer")}
                >
                  <PieChart className="h-4 w-4" aria-hidden="true" />
                  {t.common.heroSecondaryCta}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Drives — Apple Settings Grouped Card */}
      <section className="space-y-3">
        <h3 className="px-1 text-sm font-semibold text-fg-primary">{t.dashboard.disksTitle}</h3>
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
          <div className="divide-y divide-border-subtle">
            {disks.map((disk) => {
              const pct =
                disk.totalBytes > 0
                  ? Math.min(100, Math.round((disk.usedBytes / disk.totalBytes) * 100))
                  : 0;
              const barTone = pct >= 90 ? "danger" : pct >= 75 ? "review" : "accent";
              return (
                <div
                  key={disk.mountPoint}
                  className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:gap-5"
                >
                  <div className="flex min-w-[200px] items-center gap-3.5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
                      <HardDrive className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-fg-primary">
                        {disk.name ? `${disk.name} (${disk.mountPoint})` : disk.mountPoint}
                      </p>
                      <p className="truncate text-[13px] text-fg-muted tabular-nums">
                        {isAdvanced
                          ? `${disk.kind} · ${disk.fileSystem || "FS"} · ${formatBytes(disk.totalBytes)}`
                          : `${formatBytes(disk.usedBytes)} / ${formatBytes(disk.totalBytes)}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-1 items-center gap-3">
                    <ProgressBar percent={pct} tone={barTone} size="md" className="flex-1" />
                    <span className="w-10 text-right text-[13px] font-semibold tabular-nums text-fg-secondary">
                      {pct}%
                    </span>
                  </div>

                  <div className="shrink-0 text-right text-[13px] tabular-nums">
                    <span className="text-fg-muted">{t.dashboard.free}: </span>
                    <strong className="font-semibold text-safe-fg">
                      {formatBytes(disk.availableBytes)}
                    </strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Advanced Quick Scan Matrix (shown in Advanced mode) */}
      {isAdvanced && (
        <section className="space-y-3">
          <h3 className="px-1 text-sm font-semibold text-fg-primary">
            {t.dashboard.quickActions}
          </h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => launchScan("all", "full_scan")}
              className="group rounded-2xl border border-accent-border bg-surface-card bg-hero-aura p-5 text-left shadow-card transition-all duration-150 hover:border-accent-fg/50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-gradient text-accent-on-solid shadow-cta">
                <Radar className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="mt-3.5 text-[15px] font-semibold text-fg-primary">
                {t.dashboard.scanAll}
              </h4>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-secondary">
                {t.dashboard.scanAllDesc}
              </p>
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => launchScan("smart", "smart")}
              className="group rounded-2xl border border-border-subtle bg-surface-card p-5 text-left shadow-card transition-all duration-150 hover:border-border-strong hover:bg-surface-hover/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-info-soft text-info-fg">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="mt-3.5 text-[15px] font-semibold text-fg-primary">
                {t.dashboard.scanSmart}
              </h4>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-secondary">
                {t.dashboard.scanSmartDesc}
              </p>
            </button>

            <button
              type="button"
              disabled={isScanning}
              onClick={() => launchScan("dev_ai", "dev_ai")}
              className="group rounded-2xl border border-border-subtle bg-surface-card p-5 text-left shadow-card transition-all duration-150 hover:border-border-strong hover:bg-surface-hover/40 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-soft text-violet-fg">
                <Cpu className="h-5 w-5" aria-hidden="true" />
              </div>
              <h4 className="mt-3.5 text-[15px] font-semibold text-fg-primary">
                {t.dashboard.scanDevAi}
              </h4>
              <p className="mt-1 text-[13px] leading-relaxed text-fg-secondary">
                {t.dashboard.scanDevAiDesc}
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Recent Cleanup History */}
      <section className="space-y-3">
        <h3 className="px-1 text-sm font-semibold text-fg-primary">
          {t.dashboard.recentHistory}
        </h3>
        <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
          {auditLogs.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-5 text-sm text-fg-secondary">
              <Clock className="h-4.5 w-4.5 text-fg-muted" aria-hidden="true" />
              <span>{t.dashboard.noHistory}</span>
            </div>
          ) : (
            <div className="divide-y divide-border-subtle">
              {auditLogs.slice(0, isAdvanced ? 6 : 4).map((entry) => (
                <div
                  key={entry.timestamp}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 text-[13.5px]"
                >
                  <div className="flex items-center gap-3">
                    <Badge tone={entry.mode === "trash" ? "safe" : "danger"} shape="pill">
                      {entry.mode === "trash"
                        ? t.common.trashShort
                        : t.common.permanentShort}
                    </Badge>
                    <span className="tabular-nums text-fg-secondary">
                      {formatTimestamp(entry.timestamp)}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 tabular-nums">
                    <span className="text-fg-muted">
                      {entry.succeeded} {t.dashboard.itemsCleaned}
                    </span>
                    <span className="font-semibold text-safe-fg">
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
