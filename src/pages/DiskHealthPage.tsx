import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Cpu,
  Gauge,
  HardDrive,
  Info,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Thermometer,
  Wrench,
} from "lucide-react";
import { PageHeader } from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { Banner, ProgressBar } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes, formatDuration, formatTimestamp } from "@/lib/format";
import { relaunchAsAdmin, runDiskMaintenance } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type {
  DiskMaintenanceAction,
  DiskMaintenanceResult,
  HealthStatus,
  MaintenanceLogEvent,
  PhysicalDriveHealth,
} from "@/types/cleaner";

function aggregateStatus(drives: PhysicalDriveHealth[]): HealthStatus {
  if (drives.length === 0) return "unknown";
  if (drives.some((d) => d.healthStatus === "critical")) return "critical";
  if (drives.some((d) => d.healthStatus === "warning")) return "warning";
  if (drives.some((d) => d.healthStatus === "healthy")) return "healthy";
  return "unknown";
}

const MAX_MAINT_LOG_LINES = 500;

export function DiskHealthPage() {
  const { language, platform, diskHealth, isLoadingHealth, loadDiskHealth } = useCleanerStore(
    useShallow((s) => ({
      language: s.config.language,
      platform: s.platform,
      diskHealth: s.diskHealth,
      isLoadingHealth: s.isLoadingHealth,
      loadDiskHealth: s.loadDiskHealth,
    }))
  );
  const t = translations[language];
  const currentOs = platform?.os ?? "windows";

  const verifyDesc =
    currentOs === "macos"
      ? t.health.verifyDescMac
      : currentOs === "linux"
      ? t.health.verifyDescLinux
      : t.health.verifyDescWin;

  const repairDesc =
    currentOs === "macos"
      ? t.health.repairDescMac
      : currentOs === "linux"
      ? t.health.repairDescLinux
      : t.health.repairDescWin;

  const trimDesc =
    currentOs === "macos"
      ? t.health.trimDescMac
      : currentOs === "linux"
      ? t.health.trimDescLinux
      : t.health.trimDescWin;

  const [selectedVolume, setSelectedVolume] = useState<string>("");
  const [confirmRepair, setConfirmRepair] = useState(false);
  const [isRunningMaint, setIsRunningMaint] = useState(false);
  const [maintLogs, setMaintLogs] = useState<MaintenanceLogEvent[]>([]);
  const [maintResult, setMaintResult] = useState<DiskMaintenanceResult | null>(null);

  useEffect(() => {
    if (!diskHealth && !isLoadingHealth) {
      void loadDiskHealth();
    }
  }, [diskHealth, isLoadingHealth, loadDiskHealth]);

  useEffect(() => {
    if (!selectedVolume && diskHealth && diskHealth.volumes.length > 0) {
      setSelectedVolume(diskHealth.volumes[0].mountPoint);
    }
  }, [diskHealth, selectedVolume]);

  const executeMaintenance = async (action: DiskMaintenanceAction) => {
    if (!selectedVolume || isRunningMaint) return;
    setConfirmRepair(false);
    setIsRunningMaint(true);
    setMaintResult(null);
    setMaintLogs([]);

    try {
      const res = await runDiskMaintenance(selectedVolume, action, (ev) => {
        setMaintLogs((prev) =>
          prev.length >= MAX_MAINT_LOG_LINES ? [...prev.slice(-(MAX_MAINT_LOG_LINES - 1)), ev] : [...prev, ev]
        );
      });
      setMaintResult(res);
      if (res.success) {
        void loadDiskHealth();
      }
    } catch (e) {
      setMaintLogs((prev) => {
        const next = { line: String(e), isError: true };
        return prev.length >= MAX_MAINT_LOG_LINES
          ? [...prev.slice(-(MAX_MAINT_LOG_LINES - 1)), next]
          : [...prev, next];
      });
    } finally {
      setIsRunningMaint(false);
    }
  };

  const overall = diskHealth ? aggregateStatus(diskHealth.drives) : "unknown";

  const renderStatusPill = (status: HealthStatus) => {
    if (status === "healthy") {
      return (
        <Badge tone="safe">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          {t.health.statusHealthy}
        </Badge>
      );
    }
    if (status === "warning") {
      return (
        <Badge tone="review">
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          {t.health.statusWarning}
        </Badge>
      );
    }
    if (status === "critical") {
      return (
        <Badge tone="danger">
          <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
          {t.health.statusCritical}
        </Badge>
      );
    }
    return (
      <Badge tone="neutral">
        <Info className="h-3.5 w-3.5" aria-hidden="true" />
        {t.health.statusUnknown}
      </Badge>
    );
  };

  const bannerToneMap = {
    healthy: "safe",
    warning: "review",
    critical: "danger",
    unknown: "info",
  } as const;

  const bannerText: Record<HealthStatus, string> = {
    healthy: t.health.overallHealthy,
    warning: t.health.overallWarning,
    critical: t.health.overallCritical,
    unknown: t.health.overallUnknown,
  };

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title={t.health.title}
        subtitle={t.health.subtitle}
        actions={
          <Button
            variant="primary"
            size="lg"
            disabled={isLoadingHealth}
            onClick={() => void loadDiskHealth()}
          >
            <RefreshCw
              className={cn("h-4 w-4", isLoadingHealth && "animate-spin")}
              aria-hidden="true"
            />
            {isLoadingHealth ? t.health.checking : t.health.refreshBtn}
          </Button>
        }
      />

      {isLoadingHealth && !diskHealth ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-border-subtle bg-surface-card p-12 text-center shadow-card">
          <Loader2 className="h-7 w-7 animate-spin text-accent-fg" aria-hidden="true" />
          <p className="mt-3 text-[13px] font-medium text-fg-secondary">{t.health.checking}</p>
        </div>
      ) : diskHealth ? (
        <>
          <Banner
            tone={bannerToneMap[overall]}
            icon={
              overall === "critical" ? (
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              ) : overall === "warning" ? (
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              ) : overall === "healthy" ? (
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Activity className="h-5 w-5" aria-hidden="true" />
              )
            }
            title={bannerText[overall]}
            description={`${t.health.lastChecked}: ${formatTimestamp(diskHealth.checkedAt)}`}
            action={
              <Badge tone="accent" shape="tag" mono>
                {diskHealth.isElevated ? t.health.elevatedBadge : t.health.nativeBadge}
              </Badge>
            }
          />

          {/* Physical Drives Section */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {t.health.physicalDrives} ({diskHealth.drives.length})
            </h3>

            {diskHealth.drives.length === 0 ? (
              <div className="rounded-xl border border-border-subtle bg-surface-card p-6 text-[13px] text-fg-secondary shadow-card">
                {t.health.noPhysicalDrives}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {diskHealth.drives.map((drive, idx) => {
                  const isLoneLast =
                    idx === diskHealth.drives.length - 1 && diskHealth.drives.length % 2 === 1;
                  const lifeRemaining =
                    drive.wearPercent !== null ? Math.max(0, 100 - drive.wearPercent) : null;

                  const tempColor =
                    drive.temperatureC === null
                      ? "text-fg-muted"
                      : drive.temperatureC >= 65
                      ? "text-risk-danger-fg"
                      : drive.temperatureC >= 50
                      ? "text-risk-review-fg"
                      : "text-safe-fg";

                  const lifeBarTone =
                    lifeRemaining === null
                      ? "safe"
                      : lifeRemaining <= 15
                      ? "danger"
                      : lifeRemaining <= 40
                      ? "review"
                      : "safe";

                  return (
                    <div
                      key={drive.id}
                      className={cn(
                        "space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card",
                        isLoneLast && "xl:col-span-2"
                      )}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-fg">
                            <HardDrive className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="truncate text-[15px] font-bold text-fg-primary">
                              {drive.model}
                            </h4>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              <Badge tone="info" shape="tag">
                                {drive.mediaType}
                              </Badge>
                              {drive.busType === "USB" && (
                                <Badge tone="violet" shape="tag">
                                  {t.health.externalDrive}
                                </Badge>
                              )}
                              {drive.busType && drive.busType !== drive.mediaType && (
                                <Badge tone="neutral" shape="tag">
                                  {drive.busType}
                                </Badge>
                              )}
                              {drive.sizeBytes > 0 && (
                                <span className="text-[11.5px] font-semibold tabular-nums text-fg-secondary">
                                  • {formatBytes(drive.sizeBytes)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {renderStatusPill(drive.healthStatus)}
                      </div>

                      {/* 4 Telemetry Mini-Tiles */}
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
                            <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.health.temperature}</span>
                          </div>
                          <p className={cn("mt-1.5 text-base font-bold tabular-nums", tempColor)}>
                            {drive.temperatureC !== null
                              ? `${drive.temperatureC} °C`
                              : t.health.unavailable}
                          </p>
                        </div>

                        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
                            <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.health.wearRemaining}</span>
                          </div>
                          {lifeRemaining !== null ? (
                            <div className="mt-1.5 space-y-1.5">
                              <p className="text-base font-bold tabular-nums text-fg-primary">
                                {lifeRemaining}%
                              </p>
                              <ProgressBar percent={lifeRemaining} tone={lifeBarTone} size="sm" />
                            </div>
                          ) : (
                            <p className="mt-1.5 text-base font-bold text-fg-muted">
                              {t.health.unavailable}
                            </p>
                          )}
                        </div>

                        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.health.powerOnHours}</span>
                          </div>
                          {drive.powerOnHours !== null ? (
                            <div className="mt-1.5">
                              <p className="text-base font-bold tabular-nums text-fg-primary">
                                {drive.powerOnHours.toLocaleString()} {t.health.hoursUnit}
                              </p>
                              <p className="text-[11px] tabular-nums text-fg-muted">
                                ~{Math.round(drive.powerOnHours / 24).toLocaleString()}{" "}
                                {t.health.daysApprox}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-base font-bold text-fg-muted">
                              {t.health.unavailable}
                            </p>
                          )}
                        </div>

                        <div className="rounded-lg border border-border-subtle bg-surface-subtle p-3">
                          <div className="flex items-center gap-1.5 text-[11px] text-fg-muted">
                            <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t.health.smartStatus}</span>
                          </div>
                          <p className="mt-1.5 truncate text-sm font-bold text-fg-primary">
                            {drive.smartStatusRaw}
                          </p>
                          {drive.readErrors !== null && (
                            <p
                              className={cn(
                                "text-[11px] font-medium tabular-nums",
                                drive.readErrors > 0 ? "text-risk-danger-fg" : "text-fg-muted"
                              )}
                            >
                              {t.health.mediaErrors}: {drive.readErrors.toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-3 text-[11.5px] text-fg-muted">
                        <span className="font-mono">
                          {drive.serialNumber ? `${t.health.serial}: ${drive.serialNumber}` : ""}
                        </span>
                        <span>
                          {t.health.source}:{" "}
                          <strong className="font-semibold text-fg-secondary">
                            {drive.source}
                          </strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {diskHealth.elevatedHint && (
            <Banner
              tone="review"
              icon={<ShieldAlert className="h-4.5 w-4.5" aria-hidden="true" />}
              title={t.health.elevatedNoticeTitle}
              description={
                diskHealth.elevatedHint === "elevate_linux"
                  ? t.health.elevatedNoticeLinux
                  : t.health.elevatedNoticeVi
              }
              action={
                diskHealth.elevatedHint === "elevate_windows" ? (
                  <Button variant="warning" size="sm" onClick={() => void relaunchAsAdmin()}>
                    {t.health.relaunchAdminBtn}
                  </Button>
                ) : undefined
              }
            />
          )}

          {/* Disk Maintenance Section */}
          <section className="space-y-4 rounded-xl border border-border-subtle bg-surface-card p-4.5 shadow-card">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-fg">
                <Wrench className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-fg-primary">{t.health.maintTitle}</h3>
                <p className="mt-0.5 text-xs text-fg-secondary">{t.health.maintSubtitle}</p>
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs text-fg-secondary">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-info-fg" aria-hidden="true" />
              <span>{t.health.maintHonesty}</span>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-fg-secondary">{t.health.selectVolume}</p>
              <div className="flex flex-wrap gap-2">
                {diskHealth.volumes.map((vol) => {
                  const active = selectedVolume === vol.mountPoint;
                  return (
                    <button
                      key={vol.mountPoint}
                      type="button"
                      disabled={isRunningMaint}
                      onClick={() => {
                        setSelectedVolume(vol.mountPoint);
                        setConfirmRepair(false);
                      }}
                      className={cn(
                        "inline-flex h-8 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors duration-120 disabled:opacity-50",
                        active
                          ? "border-accent-border bg-accent-soft text-accent-fg"
                          : "border-border-default bg-surface-subtle text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                      )}
                    >
                      <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="font-semibold">{vol.mountPoint}</span>
                      {vol.name && <span className="text-fg-muted">({vol.name})</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => void executeMaintenance("verify")}
                className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 text-left transition-colors duration-120 hover:border-accent-border hover:bg-surface-hover/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex items-center gap-2 text-accent-fg">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold">{t.health.verifyTitle}</span>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg-secondary">
                  {verifyDesc}
                </p>
              </button>

              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => setConfirmRepair(true)}
                className={cn(
                  "rounded-xl border p-3.5 text-left transition-colors duration-120 disabled:cursor-not-allowed disabled:opacity-50",
                  confirmRepair
                    ? "border-risk-review-border bg-risk-review-soft"
                    : "border-border-subtle bg-surface-subtle/60 hover:border-risk-review-border hover:bg-surface-hover/60"
                )}
              >
                <div className="flex items-center gap-2 text-risk-review-fg">
                  <Wrench className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold">{t.health.repairTitle}</span>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg-secondary">
                  {repairDesc}
                </p>
              </button>

              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => void executeMaintenance("trim")}
                className="rounded-xl border border-border-subtle bg-surface-subtle/60 p-3.5 text-left transition-colors duration-120 hover:border-info-border hover:bg-surface-hover/60 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <div className="flex items-center gap-2 text-info-fg">
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold">{t.health.trimTitle}</span>
                </div>
                <p className="mt-1.5 text-[11.5px] leading-relaxed text-fg-secondary">
                  {trimDesc}
                </p>
              </button>
            </div>

            {confirmRepair && !isRunningMaint && (
              <Banner
                tone="review"
                title={`${t.health.confirmRepairTitle} ${selectedVolume}`}
                description={t.health.confirmRepairDesc}
                action={
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" onClick={() => setConfirmRepair(false)}>
                      {t.health.cancel}
                    </Button>
                    <Button
                      variant="warning"
                      size="sm"
                      onClick={() => void executeMaintenance("repair")}
                    >
                      {t.health.confirmRun}
                    </Button>
                  </div>
                }
              />
            )}

            {(isRunningMaint || maintLogs.length > 0 || maintResult) && (
              <div className="overflow-hidden rounded-xl border border-console-border bg-console-bg text-console-fg">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-console-border px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-200">
                    {isRunningMaint ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" aria-hidden="true" />
                    ) : (
                      <Terminal className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    )}
                    <span>
                      {isRunningMaint ? t.health.runningMaint : t.health.outputLog}
                    </span>
                    {maintResult && (
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
                          maintResult.success
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-amber-500/20 text-amber-300"
                        )}
                      >
                        {maintResult.success ? t.health.doneSuccess : t.health.doneWarning} •{" "}
                        {formatDuration(maintResult.durationMs)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {maintResult?.requiresAdmin && (
                      <Button variant="warning" size="sm" onClick={() => void relaunchAsAdmin()}>
                        {t.health.relaunchAdminBtn}
                      </Button>
                    )}
                    {!isRunningMaint && (
                      <button
                        type="button"
                        onClick={() => {
                          setMaintLogs([]);
                          setMaintResult(null);
                        }}
                        className="rounded px-2 py-1 text-[11px] font-medium text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
                      >
                        {t.health.clearLog}
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-52 space-y-1 overflow-y-auto p-3.5 font-mono text-[11.5px] leading-relaxed">
                  {maintLogs.map((entry, idx) => (
                    <div
                      key={`${idx}-${entry.line.slice(0, 20)}`}
                      className={entry.isError ? "text-amber-300" : "text-slate-300"}
                    >
                      {entry.line}
                    </div>
                  ))}
                  {maintResult && (
                    <div
                      className={cn(
                        "mt-2 border-t border-console-border pt-2 font-sans text-xs font-medium",
                        maintResult.success ? "text-emerald-300" : "text-amber-300"
                      )}
                    >
                      {maintResult.summary}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Logical Volumes Table */}
          <section className="space-y-2.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
              {t.health.volumesTitle} ({diskHealth.volumes.length})
            </h3>
            <div className="overflow-hidden rounded-xl border border-border-subtle bg-surface-card shadow-card">
              <div className="divide-y divide-border-subtle">
                {diskHealth.volumes.map((vol) => {
                  const pct =
                    vol.totalBytes > 0
                      ? Math.min(100, Math.round((vol.usedBytes / vol.totalBytes) * 100))
                      : 0;
                  const barTone = pct >= 90 ? "danger" : pct >= 75 ? "review" : "accent";
                  return (
                    <div
                      key={vol.mountPoint}
                      className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 text-xs"
                    >
                      <div className="flex min-w-[180px] items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent-fg">
                          <HardDrive className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-fg-primary">
                              {vol.mountPoint} {vol.name ? `(${vol.name})` : ""}
                            </span>
                            {vol.isRemovable && (
                              <Badge tone="violet" shape="tag">
                                {t.health.externalDrive}
                              </Badge>
                            )}
                          </div>
                          <p className="text-[11.5px] text-fg-muted">
                            {vol.kind} • {vol.fileSystem || "FS"}
                          </p>
                        </div>
                      </div>

                      <div className="flex min-w-[200px] flex-1 items-center gap-3">
                        <ProgressBar percent={pct} tone={barTone} className="flex-1" />
                        <span className="w-10 text-right font-bold tabular-nums text-fg-primary">
                          {pct}%
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-4 tabular-nums">
                        <span className="text-fg-secondary">
                          {formatBytes(vol.usedBytes)} /{" "}
                          <strong className="font-semibold text-fg-primary">
                            {formatBytes(vol.totalBytes)}
                          </strong>
                        </span>
                        <span className="font-semibold text-safe-fg">
                          {t.dashboard.free}: {formatBytes(vol.availableBytes)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
