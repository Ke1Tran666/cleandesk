import { useEffect, useState } from "react";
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
import { translations } from "@/i18n/translations";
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

export function DiskHealthPage() {
  const { config, platform, diskHealth, isLoadingHealth, loadDiskHealth } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";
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
        setMaintLogs((prev) => [...prev, ev]);
      });
      setMaintResult(res);
      if (res.success) {
        void loadDiskHealth();
      }
    } catch (e) {
      setMaintLogs((prev) => [...prev, { line: String(e), isError: true }]);
    } finally {
      setIsRunningMaint(false);
    }
  };

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

  const subTileClass = isLight
    ? "border-slate-200/80 bg-slate-50/80"
    : "border-slate-800 bg-slate-950/50";

  const overall = diskHealth ? aggregateStatus(diskHealth.drives) : "unknown";

  const renderStatusPill = (status: HealthStatus) => {
    if (status === "healthy") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-500 ring-1 ring-emerald-500/30">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {t.health.statusHealthy}
        </span>
      );
    }
    if (status === "warning") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-500 ring-1 ring-amber-500/30">
          <AlertTriangle className="h-3.5 w-3.5" />
          {t.health.statusWarning}
        </span>
      );
    }
    if (status === "critical") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-semibold text-rose-500 ring-1 ring-rose-500/30">
          <ShieldAlert className="h-3.5 w-3.5" />
          {t.health.statusCritical}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-500/15 px-3 py-1 text-xs font-semibold text-slate-400 ring-1 ring-slate-500/30">
        <Info className="h-3.5 w-3.5" />
        {t.health.statusUnknown}
      </span>
    );
  };

  const bannerStyles: Record<HealthStatus, string> = {
    healthy: "border-emerald-500/35 bg-emerald-500/10 text-emerald-500",
    warning: "border-amber-500/40 bg-amber-500/10 text-amber-500",
    critical: "border-rose-500/45 bg-rose-500/10 text-rose-500",
    unknown: "border-sky-500/35 bg-sky-500/10 text-sky-400",
  };

  const bannerText: Record<HealthStatus, string> = {
    healthy: t.health.overallHealthy,
    warning: t.health.overallWarning,
    critical: t.health.overallCritical,
    unknown: t.health.overallUnknown,
  };

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">{t.health.title}</h2>
          <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
            {t.health.subtitle}
          </p>
        </div>

        <button
          type="button"
          disabled={isLoadingHealth}
          onClick={() => void loadDiskHealth()}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-500 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${isLoadingHealth ? "animate-spin" : ""}`} />
          {isLoadingHealth ? t.health.checking : t.health.refreshBtn}
        </button>
      </div>

      {isLoadingHealth && !diskHealth ? (
        <div
          className={`flex flex-col items-center justify-center rounded-2xl border p-14 text-center ${cardClass}`}
        >
          <Loader2 className="h-8 w-8 animate-spin text-emerald-500" />
          <p className="mt-3 text-sm font-medium text-slate-400">{t.health.checking}</p>
        </div>
      ) : diskHealth ? (
        <>
          {/* Overall Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 ${bannerStyles[overall]}`}
          >
            <div className="flex items-center gap-3">
              {overall === "critical" ? (
                <ShieldAlert className="h-6 w-6 shrink-0" />
              ) : overall === "warning" ? (
                <AlertTriangle className="h-6 w-6 shrink-0" />
              ) : overall === "healthy" ? (
                <ShieldCheck className="h-6 w-6 shrink-0" />
              ) : (
                <Activity className="h-6 w-6 shrink-0" />
              )}
              <div>
                <p className="text-sm font-bold">{bannerText[overall]}</p>
                <p className="text-xs opacity-80">
                  {t.health.lastChecked}: {formatTimestamp(diskHealth.checkedAt)}
                </p>
              </div>
            </div>

            <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 font-mono text-[11px] font-semibold">
              {diskHealth.isElevated ? t.health.elevatedBadge : t.health.nativeBadge}
            </span>
          </div>

          {/* Physical Drives Section */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.health.physicalDrives} ({diskHealth.drives.length})
            </h3>

            {diskHealth.drives.length === 0 ? (
              <div className={`rounded-2xl border p-6 text-sm text-slate-400 ${cardClass}`}>
                {t.health.noPhysicalDrives}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                {diskHealth.drives.map((drive) => {
                  const lifeRemaining =
                    drive.wearPercent !== null ? Math.max(0, 100 - drive.wearPercent) : null;
                  const tempColor =
                    drive.temperatureC === null
                      ? "text-slate-400"
                      : drive.temperatureC >= 65
                      ? "text-rose-500"
                      : drive.temperatureC >= 50
                      ? "text-amber-500"
                      : "text-emerald-500";

                  const lifeBarColor =
                    lifeRemaining === null
                      ? "bg-slate-600"
                      : lifeRemaining <= 15
                      ? "bg-rose-500"
                      : lifeRemaining <= 40
                      ? "bg-amber-500"
                      : "bg-emerald-500";

                  return (
                    <div key={drive.id} className={`space-y-4 rounded-2xl border p-5 ${cardClass}`}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                            <HardDrive className="h-6 w-6" />
                          </div>
                          <div className="min-w-0">
                            <h4 className="truncate text-base font-bold">{drive.model}</h4>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="rounded-md bg-sky-500/15 px-2 py-0.5 font-semibold text-sky-400">
                                {drive.mediaType}
                              </span>
                              {drive.busType === "USB" && (
                                <span className="rounded-md bg-violet-500/15 px-2 py-0.5 font-semibold text-violet-400">
                                  {t.health.externalDrive}
                                </span>
                              )}
                              {drive.busType && drive.busType !== drive.mediaType && (
                                <span className="rounded-md bg-slate-800/70 px-2 py-0.5 font-medium text-slate-300">
                                  {drive.busType}
                                </span>
                              )}
                              {drive.sizeBytes > 0 && (
                                <span className="font-semibold text-slate-400">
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
                        {/* Temperature */}
                        <div className={`rounded-xl border p-3 ${subTileClass}`}>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Thermometer className="h-3.5 w-3.5" />
                            <span>{t.health.temperature}</span>
                          </div>
                          <p className={`mt-1.5 text-base font-bold tabular-nums ${tempColor}`}>
                            {drive.temperatureC !== null
                              ? `${drive.temperatureC} °C`
                              : t.health.unavailable}
                          </p>
                        </div>

                        {/* SSD Wear / Life Remaining */}
                        <div className={`rounded-xl border p-3 ${subTileClass}`}>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Gauge className="h-3.5 w-3.5" />
                            <span>{t.health.wearRemaining}</span>
                          </div>
                          {lifeRemaining !== null ? (
                            <div className="mt-1.5 space-y-1">
                              <p className="text-base font-bold tabular-nums">{lifeRemaining}%</p>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/60">
                                <div
                                  className={`h-full rounded-full ${lifeBarColor}`}
                                  style={{ width: `${lifeRemaining}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-base font-bold text-slate-400">
                              {t.health.unavailable}
                            </p>
                          )}
                        </div>

                        {/* Power-on hours */}
                        <div className={`rounded-xl border p-3 ${subTileClass}`}>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Clock className="h-3.5 w-3.5" />
                            <span>{t.health.powerOnHours}</span>
                          </div>
                          {drive.powerOnHours !== null ? (
                            <div className="mt-1.5">
                              <p className="text-base font-bold tabular-nums">
                                {drive.powerOnHours.toLocaleString()} {t.health.hoursUnit}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                ~{Math.round(drive.powerOnHours / 24).toLocaleString()}{" "}
                                {t.health.daysApprox}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-base font-bold text-slate-400">
                              {t.health.unavailable}
                            </p>
                          )}
                        </div>

                        {/* S.M.A.R.T. Raw & Errors */}
                        <div className={`rounded-xl border p-3 ${subTileClass}`}>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                            <Cpu className="h-3.5 w-3.5" />
                            <span>{t.health.smartStatus}</span>
                          </div>
                          <p className="mt-1.5 truncate text-sm font-bold">
                            {drive.smartStatusRaw}
                          </p>
                          {drive.readErrors !== null && (
                            <p
                              className={`text-[10px] font-medium ${
                                drive.readErrors > 0 ? "text-rose-400" : "text-slate-400"
                              }`}
                            >
                              {t.health.mediaErrors}: {drive.readErrors.toLocaleString()}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Metadata footer */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/40 pt-3 text-[11px] text-slate-400">
                        <span className="font-mono">
                          {drive.serialNumber ? `${t.health.serial}: ${drive.serialNumber}` : ""}
                        </span>
                        <span>
                          {t.health.source}: <strong>{drive.source}</strong>
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Native OS elevation notice (zero third-party tools) */}
          {diskHealth.elevatedHint && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 text-xs ${
                isLight
                  ? "border-amber-200 bg-amber-50 text-amber-950"
                  : "border-amber-500/35 bg-amber-500/10 text-amber-200"
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                <div className="space-y-1">
                  <p className="font-semibold">{t.health.elevatedNoticeTitle}</p>
                  <p className="opacity-85">
                    {diskHealth.elevatedHint === "elevate_linux"
                      ? t.health.elevatedNoticeLinux
                      : t.health.elevatedNoticeVi}
                  </p>
                </div>
              </div>
              {diskHealth.elevatedHint === "elevate_windows" && (
                <button
                  type="button"
                  onClick={() => void relaunchAsAdmin()}
                  className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-sm hover:bg-amber-400"
                >
                  {t.health.relaunchAdminBtn}
                </button>
              )}
            </div>
          )}

          {/* Disk Check, Repair & SSD TRIM Maintenance Section */}
          <section className={`space-y-4 rounded-2xl border p-5 ${cardClass}`}>
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <Wrench className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold">{t.health.maintTitle}</h3>
                <p className={`text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                  {t.health.maintSubtitle}
                </p>
              </div>
            </div>

            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[11px] ${
                isLight
                  ? "border-slate-200 bg-slate-50 text-slate-600"
                  : "border-slate-800 bg-slate-950/60 text-slate-400"
              }`}
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
              <span>{t.health.maintHonesty}</span>
            </div>

            {/* Volume Selector Pills */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-400">{t.health.selectVolume}</p>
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
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all ${
                        active
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-500"
                          : isLight
                          ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          : "border-slate-700/80 bg-slate-950/60 text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      <HardDrive className="h-3.5 w-3.5" />
                      <span className="font-semibold">{vol.mountPoint}</span>
                      {vol.name && <span className="text-slate-400">({vol.name})</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3 Maintenance Action Buttons */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => void executeMaintenance("verify")}
                className={`rounded-xl border p-4 text-left transition-all disabled:opacity-50 ${
                  isLight
                    ? "border-slate-200 bg-slate-50/70 hover:border-emerald-500/60 hover:bg-white"
                    : "border-slate-800 bg-slate-950/50 hover:border-emerald-500/50 hover:bg-slate-800/50"
                }`}
              >
                <div className="flex items-center gap-2 text-emerald-500">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-bold">{t.health.verifyTitle}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {verifyDesc}
                </p>
              </button>

              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => setConfirmRepair(true)}
                className={`rounded-xl border p-4 text-left transition-all disabled:opacity-50 ${
                  confirmRepair
                    ? "border-amber-500 bg-amber-500/10"
                    : isLight
                    ? "border-slate-200 bg-slate-50/70 hover:border-amber-500/60 hover:bg-white"
                    : "border-slate-800 bg-slate-950/50 hover:border-amber-500/50 hover:bg-slate-800/50"
                }`}
              >
                <div className="flex items-center gap-2 text-amber-500">
                  <Wrench className="h-4 w-4" />
                  <span className="text-xs font-bold">{t.health.repairTitle}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {repairDesc}
                </p>
              </button>

              <button
                type="button"
                disabled={!selectedVolume || isRunningMaint}
                onClick={() => void executeMaintenance("trim")}
                className={`rounded-xl border p-4 text-left transition-all disabled:opacity-50 ${
                  isLight
                    ? "border-slate-200 bg-slate-50/70 hover:border-sky-500/60 hover:bg-white"
                    : "border-slate-800 bg-slate-950/50 hover:border-sky-500/50 hover:bg-slate-800/50"
                }`}
              >
                <div className="flex items-center gap-2 text-sky-400">
                  <Sparkles className="h-4 w-4" />
                  <span className="text-xs font-bold">{t.health.trimTitle}</span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                  {trimDesc}
                </p>
              </button>
            </div>

            {/* Inline Confirmation for Repair / Bad-Sector Scan */}
            {confirmRepair && !isRunningMaint && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/45 bg-amber-500/10 p-4 text-xs">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-bold text-amber-500">
                    {t.health.confirmRepairTitle} {selectedVolume}
                  </p>
                  <p className={isLight ? "text-amber-900" : "text-amber-200/90"}>
                    {t.health.confirmRepairDesc}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRepair(false)}
                    className="rounded-lg px-3 py-1.5 font-medium text-slate-400 hover:text-slate-200"
                  >
                    {t.health.cancel}
                  </button>
                  <button
                    type="button"
                    onClick={() => void executeMaintenance("repair")}
                    className="rounded-lg bg-amber-500 px-3.5 py-1.5 font-bold text-slate-950 hover:bg-amber-400"
                  >
                    {t.health.confirmRun}
                  </button>
                </div>
              </div>
            )}

            {/* Live Console Output Viewer */}
            {(isRunningMaint || maintLogs.length > 0 || maintResult) && (
              <div className="overflow-hidden rounded-xl border border-slate-800 bg-slate-950">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3.5 py-2 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-slate-300">
                    {isRunningMaint ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-500" />
                    ) : (
                      <Terminal className="h-3.5 w-3.5 text-emerald-500" />
                    )}
                    <span>
                      {isRunningMaint ? t.health.runningMaint : t.health.outputLog}
                    </span>
                    {maintResult && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          maintResult.success
                            ? "bg-emerald-500/15 text-emerald-400"
                            : "bg-amber-500/15 text-amber-400"
                        }`}
                      >
                        {maintResult.success ? t.health.doneSuccess : t.health.doneWarning} •{" "}
                        {formatDuration(maintResult.durationMs)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {maintResult?.requiresAdmin && (
                      <button
                        type="button"
                        onClick={() => void relaunchAsAdmin()}
                        className="rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                      >
                        {t.health.relaunchAdminBtn}
                      </button>
                    )}
                    {!isRunningMaint && (
                      <button
                        type="button"
                        onClick={() => {
                          setMaintLogs([]);
                          setMaintResult(null);
                        }}
                        className="text-[11px] text-slate-400 hover:text-slate-200"
                      >
                        {t.health.clearLog}
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-52 space-y-1 overflow-y-auto p-3.5 font-mono text-[11px] leading-relaxed">
                  {maintLogs.map((entry, idx) => (
                    <div
                      key={`${idx}-${entry.line.slice(0, 20)}`}
                      className={entry.isError ? "text-amber-400" : "text-slate-300"}
                    >
                      {entry.line}
                    </div>
                  ))}
                  {maintResult && (
                    <div
                      className={`mt-2 border-t border-slate-800/80 pt-2 font-sans text-xs font-medium ${
                        maintResult.success ? "text-emerald-400" : "text-amber-400"
                      }`}
                    >
                      {maintResult.summary}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Logical Volumes Table */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {t.health.volumesTitle} ({diskHealth.volumes.length})
            </h3>
            <div className={`overflow-hidden rounded-2xl border ${cardClass}`}>
              <div className="divide-y divide-slate-800/40">
                {diskHealth.volumes.map((vol) => {
                  const pct =
                    vol.totalBytes > 0
                      ? Math.min(100, Math.round((vol.usedBytes / vol.totalBytes) * 100))
                      : 0;
                  const barColor =
                    pct >= 90 ? "bg-rose-500" : pct >= 75 ? "bg-amber-500" : "bg-emerald-500";
                  return (
                    <div
                      key={vol.mountPoint}
                      className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 text-xs"
                    >
                      <div className="flex min-w-[180px] items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                          <HardDrive className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="font-semibold">
                            {vol.mountPoint} {vol.name ? `(${vol.name})` : ""}
                            {vol.isRemovable && (
                              <span className="ml-2 rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-400">
                                {t.health.externalDrive}
                              </span>
                            )}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {vol.kind} • {vol.fileSystem || "FS"}
                          </p>
                        </div>
                      </div>

                      <div className="flex min-w-[200px] flex-1 items-center gap-3">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800/50">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="w-10 text-right font-bold tabular-nums">{pct}%</span>
                      </div>

                      <div className="flex shrink-0 items-center gap-4 tabular-nums">
                        <span className="text-slate-400">
                          {formatBytes(vol.usedBytes)} /{" "}
                          <strong className={isLight ? "text-slate-900" : "text-slate-200"}>
                            {formatBytes(vol.totalBytes)}
                          </strong>
                        </span>
                        <span className="font-semibold text-emerald-500">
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
