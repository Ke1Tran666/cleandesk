import { useEffect, useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  AppWindow,
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  FolderInput,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Info,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import {
  EmptyState,
  PageHeader,
  TaskProgressBanner,
} from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { Banner } from "@/components/ui/Banner";
import { Button, IconButton } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { SearchInput } from "@/components/ui/SearchInput";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes, formatDuration } from "@/lib/format";
import {
  inspectRelocationPath,
  pickFolder,
  relaunchAsAdmin,
  revealInFileManager,
} from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type {
  DiskInfo,
  RelocatedRecord,
  RelocationCandidate,
  RelocationCategory,
  RelocationMode,
} from "@/types/cleaner";

function extractDrivePrefix(path: string): string {
  const m = path.match(/^([A-Za-z]:)/);
  return m ? m[1].toUpperCase() : "";
}

function extractFolderName(path: string): string {
  const clean = path.replace(/[\\/]+$/, "");
  const parts = clean.split(/[\\/]/);
  return parts[parts.length - 1] || "MovedFolder";
}

function buildDefaultDestPath(mountPoint: string, folderName: string): string {
  const sep = mountPoint.includes("\\") || /^[A-Za-z]:/.test(mountPoint) ? "\\" : "/";
  const base = mountPoint.replace(/[\\/]+$/, "");
  return `${base}${sep}CleanDesk_Moved${sep}${folderName}`;
}

export function StorageRelocatorPage() {
  const {
    language,
    disks,
    relocationSummary,
    isLoadingRelocations,
    isRelocating,
    progress,
    lastRelocationResult,
    pendingRelocationPath,
    loadRelocationCandidates,
    runRelocationAction,
    runRestoreRelocationAction,
    removeRelocationRecordAction,
    clearPendingRelocationPath,
    dismissRelocationResult,
    cancelActiveTask,
  } = useCleanerStore(
    useShallow((s) => ({
      language: s.config.language,
      disks: s.disks,
      relocationSummary: s.relocationSummary,
      isLoadingRelocations: s.isLoadingRelocations,
      isRelocating: s.isRelocating,
      progress: s.progress,
      lastRelocationResult: s.lastRelocationResult,
      pendingRelocationPath: s.pendingRelocationPath,
      loadRelocationCandidates: s.loadRelocationCandidates,
      runRelocationAction: s.runRelocationAction,
      runRestoreRelocationAction: s.runRestoreRelocationAction,
      removeRelocationRecordAction: s.removeRelocationRecordAction,
      clearPendingRelocationPath: s.clearPendingRelocationPath,
      dismissRelocationResult: s.dismissRelocationResult,
      cancelActiveTask: s.cancelActiveTask,
    }))
  );

  const t = translations[language];
  const tr = t.relocator;

  const [selectedCandidate, setSelectedCandidate] = useState<RelocationCandidate | null>(null);
  const [destPath, setDestPath] = useState("");
  const [mode, setMode] = useState<RelocationMode>("junction");
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [isInspecting, setIsInspecting] = useState(false);
  const [restoreConfirm, setRestoreConfirm] = useState<RelocatedRecord | null>(null);
  const [viewTab, setViewTab] = useState<"folders" | "apps">("folders");
  const [appQuery, setAppQuery] = useState("");

  useEffect(() => {
    if (!relocationSummary && !isLoadingRelocations) {
      void loadRelocationCandidates();
    }
  }, [relocationSummary, isLoadingRelocations, loadRelocationCandidates]);

  const openMoveDialog = (candidate: RelocationCandidate) => {
    setInspectError(null);
    setSelectedCandidate(candidate);
    setMode(candidate.recommendedMode);

    const srcDrive = extractDrivePrefix(candidate.sourcePath);
    const otherDrives = disks.filter(
      (d) => extractDrivePrefix(d.mountPoint) !== srcDrive || !srcDrive
    );
    const bestDrive = [...otherDrives].sort((a, b) => b.availableBytes - a.availableBytes)[0];
    const folderName = extractFolderName(candidate.sourcePath);
    if (bestDrive) {
      setDestPath(buildDefaultDestPath(bestDrive.mountPoint, folderName));
    } else {
      setDestPath("");
    }
  };

  useEffect(() => {
    if (!pendingRelocationPath) return;
    const pathToInspect = pendingRelocationPath;
    clearPendingRelocationPath();
    setIsInspecting(true);
    setInspectError(null);
    void inspectRelocationPath(pathToInspect)
      .then((cand) => {
        openMoveDialog(cand);
      })
      .catch((err) => {
        setInspectError(String(err));
      })
      .finally(() => {
        setIsInspecting(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRelocationPath]);

  const handlePickCustomSource = async () => {
    const folder = await pickFolder();
    if (!folder) return;
    setIsInspecting(true);
    setInspectError(null);
    try {
      const cand = await inspectRelocationPath(folder);
      openMoveDialog(cand);
    } catch (err) {
      setInspectError(String(err));
    } finally {
      setIsInspecting(false);
    }
  };

  const handlePickDestParent = async () => {
    const folder = await pickFolder();
    if (!folder || !selectedCandidate) return;
    const folderName = extractFolderName(selectedCandidate.sourcePath);
    const sep = folder.includes("\\") || /^[A-Za-z]:/.test(folder) ? "\\" : "/";
    const trimmed = folder.replace(/[\\/]+$/, "");
    setDestPath(`${trimmed}${sep}${folderName}`);
  };

  const handleConfirmMove = async () => {
    if (!selectedCandidate || !destPath.trim()) return;
    const req = {
      sourcePath: selectedCandidate.sourcePath,
      destPath: destPath.trim(),
      mode,
      name: selectedCandidate.name,
      processNames: selectedCandidate.processNames,
    };
    setSelectedCandidate(null);
    await runRelocationAction(req);
  };

  const handleConfirmRestore = async () => {
    if (!restoreConfirm) return;
    const id = restoreConfirm.id;
    setRestoreConfirm(null);
    await runRestoreRelocationAction(id);
  };

  const categoryLabel = (cat: RelocationCategory) => {
    switch (cat) {
      case "chat_app":
        return tr.catChat;
      case "ai_dev":
        return tr.catAiDev;
      case "user_folder":
        return tr.catUserFolder;
      case "installed_app":
        return tr.catInstalledApp;
      default:
        return tr.catCustom;
    }
  };

  const progressPhaseLabel = (phase: string | undefined) => {
    switch (phase) {
      case "relocate_scan":
        return tr.phaseScan;
      case "relocate_copy":
        return tr.phaseCopy;
      case "relocate_verify":
        return tr.phaseVerify;
      case "relocate_link":
        return tr.phaseLink;
      default:
        return tr.movingInProgress;
    }
  };

  const targetDrives: DiskInfo[] = useMemo(() => {
    if (!selectedCandidate) return disks;
    const srcDrive = extractDrivePrefix(selectedCandidate.sourcePath);
    return disks.filter((d) => !srcDrive || extractDrivePrefix(d.mountPoint) !== srcDrive);
  }, [disks, selectedCandidate]);

  const candidates = relocationSummary?.candidates ?? [];
  const appCandidates = relocationSummary?.appCandidates ?? [];
  const records = relocationSummary?.records ?? [];
  const isElevated = relocationSummary?.isElevated ?? false;

  const filteredAppCandidates = useMemo(() => {
    const q = appQuery.trim().toLowerCase();
    if (!q) return appCandidates;
    return appCandidates.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.sourcePath.toLowerCase().includes(q)
    );
  }, [appCandidates, appQuery]);

  const activeList = viewTab === "folders" ? candidates : filteredAppCandidates;

  return (
    <div className="flex flex-1 flex-col gap-5 pb-8">
      <PageHeader
        title={tr.title}
        subtitle={tr.subtitle}
        actions={
          <>
            <Button
              variant="secondary"
              size="md"
              disabled={isRelocating || isInspecting}
              onClick={() => void handlePickCustomSource()}
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              {tr.pickCustomFolder}
            </Button>
            {isRelocating ? (
              <Button variant="danger" size="md" onClick={() => void cancelActiveTask()}>
                <Square className="h-4 w-4" aria-hidden="true" />
                {t.cleaner.cancel}
              </Button>
            ) : (
              <Button
                variant="primary"
                size="md"
                disabled={isLoadingRelocations}
                onClick={() => void loadRelocationCandidates()}
              >
                <RefreshCw
                  className={cn("h-4 w-4", isLoadingRelocations && "animate-spin")}
                  aria-hidden="true"
                />
                {tr.rescan}
              </Button>
            )}
          </>
        }
      />

      {inspectError && (
        <Banner
          tone="danger"
          icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
          title={inspectError}
          onDismiss={() => setInspectError(null)}
          dismissLabel={t.common.close}
        />
      )}

      {isRelocating && (
        <TaskProgressBanner
          label={
            progress?.currentRule
              ? `${progressPhaseLabel(progress.phase)} · ${progress.currentRule}`
              : tr.movingInProgress
          }
          meta={
            progress
              ? `${progress.percent}% · ${formatBytes(progress.foundBytes)} (${progress.scannedItems.toLocaleString()} ${t.cleaner.files})`
              : "..."
          }
          percent={progress?.percent ?? 10}
          currentPath={progress?.currentPath}
        />
      )}

      {lastRelocationResult && (
        <Banner
          tone={lastRelocationResult.success ? "safe" : "danger"}
          icon={
            lastRelocationResult.success ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            )
          }
          title={lastRelocationResult.message}
          description={`${formatBytes(lastRelocationResult.bytesMoved)} · ${lastRelocationResult.filesMoved.toLocaleString()} ${t.cleaner.files} · ${formatDuration(lastRelocationResult.durationMs)}`}
          onDismiss={dismissRelocationResult}
          dismissLabel={t.common.close}
        />
      )}

      {/* How it works / Safety overview */}
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg">
              <Link2 className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[13.5px] font-semibold text-fg-primary">{tr.howItWorksTitle}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-fg-secondary">
                {tr.howItWorksDesc}
              </p>
            </div>
          </div>

          {disks.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {disks.map((d) => (
                <div
                  key={d.mountPoint}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border-default bg-surface-subtle px-2.5 py-1 text-xs"
                >
                  <HardDrive className="h-3.5 w-3.5 text-fg-muted" aria-hidden="true" />
                  <span className="font-semibold text-fg-primary">{d.mountPoint}</span>
                  <span className="tabular-nums text-fg-secondary">
                    {formatBytes(d.availableBytes)} {t.dashboard.free}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 1: Suggested heavy app folders & Installed Apps */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-border-default bg-surface-card p-1 shadow-card">
            <button
              type="button"
              onClick={() => setViewTab("folders")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                viewTab === "folders"
                  ? "bg-accent-soft font-semibold text-accent-fg"
                  : "text-fg-secondary hover:text-fg-primary"
              )}
            >
              <FolderInput className="h-4 w-4" aria-hidden="true" />
              {tr.tabFolders}
              <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] tabular-nums text-fg-muted">
                {candidates.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setViewTab("apps")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors",
                viewTab === "apps"
                  ? "bg-accent-soft font-semibold text-accent-fg"
                  : "text-fg-secondary hover:text-fg-primary"
              )}
            >
              <AppWindow className="h-4 w-4" aria-hidden="true" />
              {tr.tabApps}
              <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] tabular-nums text-fg-muted">
                {appCandidates.length}
              </span>
            </button>
          </div>

          {viewTab === "apps" && appCandidates.length > 0 && (
            <SearchInput
              value={appQuery}
              onChange={setAppQuery}
              placeholder={tr.searchAppsPlaceholder}
              clearLabel={t.common.clearSearch}
              className="w-64"
            />
          )}
        </div>

        {isLoadingRelocations && !relocationSummary ? (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-border-subtle bg-surface-card py-14 text-sm text-fg-secondary shadow-card">
            <Loader2 className="h-4.5 w-4.5 animate-spin text-accent-fg" aria-hidden="true" />
            {tr.scanningCandidates}
          </div>
        ) : activeList.length === 0 ? (
          <EmptyState
            icon={
              viewTab === "apps" ? (
                <AppWindow className="h-6 w-6" aria-hidden="true" />
              ) : (
                <FolderInput className="h-6 w-6" aria-hidden="true" />
              )
            }
            title={viewTab === "apps" ? tr.emptyAppsTitle : tr.emptyCandidatesTitle}
            description={viewTab === "apps" ? tr.emptyAppsDesc : tr.emptyCandidatesDesc}
            action={
              <Button variant="primary" size="md" onClick={() => void handlePickCustomSource()}>
                <FolderPlus className="h-4 w-4" aria-hidden="true" />
                {tr.pickCustomFolder}
              </Button>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
            <div className="divide-y divide-border-subtle">
              {activeList.map((cand) => (
                <div
                  key={cand.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors duration-150 hover:bg-surface-hover/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-fg-primary">
                        {cand.name}
                      </span>
                      <Badge tone="neutral">{categoryLabel(cand.category)}</Badge>
                      {cand.requiresAdmin && !isElevated && (
                        <Badge tone="review">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          {tr.adminRequiredBadge}
                        </Badge>
                      )}
                      {cand.isAlreadyLinked && (
                        <Badge tone="safe">
                          <Link2 className="h-3 w-3" aria-hidden="true" />
                          {tr.alreadyLinked}
                        </Badge>
                      )}
                      {cand.isProcessRunning && (
                        <Badge tone="review">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {tr.appRunning}: {cand.processNames.join(", ")}
                        </Badge>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-fg-secondary">{cand.description}</p>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-fg-muted">
                      <span className="truncate">{cand.sourcePath}</span>
                      {cand.linkTarget && (
                        <>
                          <ArrowRight className="h-3 w-3 shrink-0 text-safe-fg" aria-hidden="true" />
                          <span className="truncate text-safe-fg">{cand.linkTarget}</span>
                        </>
                      )}
                    </div>

                    {cand.appSettingHint === "zalo_received" && !cand.isAlreadyLinked && (
                      <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11.5px] text-info-fg">
                        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {tr.zaloSettingTip}
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    <div className="text-right">
                      <div className="text-[14px] font-bold tabular-nums text-fg-primary">
                        {formatBytes(cand.sizeBytes)}
                      </div>
                      {cand.fileCount > 0 && (
                        <div className="text-[11.5px] tabular-nums text-fg-muted">
                          {cand.fileCount.toLocaleString()} {t.cleaner.files}
                        </div>
                      )}
                    </div>

                    <IconButton
                      ariaLabel={`${t.cleaner.reveal}: ${cand.name}`}
                      title={t.cleaner.reveal}
                      onClick={() => void revealInFileManager(cand.linkTarget ?? cand.sourcePath)}
                    >
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    </IconButton>

                    {!cand.isAlreadyLinked && (
                      <Button
                        variant="soft-accent"
                        size="sm"
                        disabled={isRelocating || disks.length < 1}
                        onClick={() => openMoveDialog(cand)}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr.moveButton}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Section 2: Relocated History & Restore */}
      <section className="space-y-3">
        <h3 className="text-[15px] font-semibold text-fg-primary">
          {tr.historyTitle}
          {records.length > 0 && (
            <span className="ml-2 text-xs font-normal text-fg-muted">({records.length})</span>
          )}
        </h3>

        {records.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border-default bg-surface-card/60 px-6 py-8 text-center text-sm text-fg-secondary">
            {tr.emptyHistory}
          </div>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
            <div className="divide-y divide-border-subtle">
              {records.map((rec) => (
                <div
                  key={rec.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[14px] font-semibold text-fg-primary">{rec.name}</span>
                      <Badge tone={rec.mode === "junction" ? "accent" : "neutral"}>
                        {rec.mode === "junction" ? tr.modeJunctionShort : tr.modePlainShort}
                      </Badge>
                      {rec.mode === "junction" && (
                        <Badge tone={rec.isActiveLink ? "safe" : "review"}>
                          {rec.isActiveLink ? tr.linkActive : tr.linkInactive}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11.5px] text-fg-muted">
                      <span className="truncate">{rec.sourcePath}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-accent-fg" aria-hidden="true" />
                      <span className="truncate text-fg-secondary">{rec.destPath}</span>
                    </div>
                    <div className="mt-1 text-[11.5px] text-fg-muted">
                      {formatBytes(rec.sizeBytes)} · {rec.fileCount.toLocaleString()}{" "}
                      {t.cleaner.files} · {new Date(rec.movedAt).toLocaleString()}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <IconButton
                      ariaLabel={`${t.cleaner.reveal}: ${rec.name}`}
                      title={t.cleaner.reveal}
                      onClick={() => void revealInFileManager(rec.destPath)}
                    >
                      <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    </IconButton>

                    {(rec.isActiveLink || rec.mode === "plain_move") && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isRelocating}
                        onClick={() => setRestoreConfirm(rec)}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr.restoreButton}
                      </Button>
                    )}

                    {!rec.isActiveLink && (
                      <IconButton
                        ariaLabel={tr.removeRecord}
                        title={tr.removeRecord}
                        tone="danger"
                        onClick={() => void removeRelocationRecordAction(rec.id)}
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Move Configuration Dialog */}
      {selectedCandidate && (
        <Dialog
          title={`${tr.dialogTitle}: ${selectedCandidate.name}`}
          subtitle={tr.dialogSubtitle}
          icon={<ArrowRightLeft className="h-5 w-5" aria-hidden="true" />}
          closeLabel={t.common.close}
          onClose={() => setSelectedCandidate(null)}
          footer={
            <>
              <Button variant="secondary" size="md" onClick={() => setSelectedCandidate(null)}>
                {t.cleaner.cancel}
              </Button>
              {selectedCandidate.requiresAdmin && !isElevated ? (
                <Button variant="primary" size="md" onClick={() => void relaunchAsAdmin()}>
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  {tr.relaunchAdminBtn}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="md"
                  disabled={!destPath.trim() || selectedCandidate.isAlreadyLinked}
                  onClick={() => void handleConfirmMove()}
                >
                  <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
                  {tr.startMove}
                </Button>
              )}
            </>
          }
        >
          <div className="space-y-4">
            {selectedCandidate.requiresAdmin && !isElevated && (
              <Banner
                tone="review"
                icon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
                title={tr.adminRequiredTitle}
                description={tr.adminRequiredDesc}
              />
            )}

            {selectedCandidate.isProcessRunning && (
              <Banner
                tone="review"
                icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
                title={`${tr.closeAppWarningTitle} (${selectedCandidate.processNames.join(", ")})`}
                description={tr.closeAppWarningDesc}
              />
            )}

            {/* Source Summary */}
            <div className="rounded-xl border border-border-default bg-surface-subtle p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-fg-muted">
                  {tr.sourceLabel}
                </span>
                <span className="text-xs font-bold tabular-nums text-fg-primary">
                  {formatBytes(selectedCandidate.sizeBytes)} ·{" "}
                  {selectedCandidate.fileCount.toLocaleString()} {t.cleaner.files}
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-xs text-fg-secondary">
                {selectedCandidate.sourcePath}
              </p>
            </div>

            {/* Target Drive Quick Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {tr.targetDriveLabel}
              </label>
              <div className="flex flex-wrap gap-2">
                {targetDrives.map((d) => {
                  const defaultForDrive = buildDefaultDestPath(
                    d.mountPoint,
                    extractFolderName(selectedCandidate.sourcePath)
                  );
                  const active = destPath
                    .toLowerCase()
                    .startsWith(d.mountPoint.toLowerCase());
                  const hasEnoughSpace =
                    d.availableBytes >= selectedCandidate.sizeBytes + 50 * 1024 * 1024;
                  return (
                    <button
                      key={d.mountPoint}
                      type="button"
                      onClick={() => setDestPath(defaultForDrive)}
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-colors",
                        active
                          ? "border-accent-border bg-accent-soft text-accent-fg"
                          : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover"
                      )}
                    >
                      <HardDrive className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-fg-primary">
                          {d.mountPoint} {d.name ? `(${d.name})` : ""}
                        </div>
                        <div
                          className={cn(
                            "tabular-nums",
                            hasEnoughSpace ? "text-fg-muted" : "text-risk-danger-fg"
                          )}
                        >
                          {formatBytes(d.availableBytes)} {t.dashboard.free}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={destPath}
                  onChange={(e) => setDestPath(e.target.value)}
                  placeholder={tr.destPathPlaceholder}
                  className="h-9.5 flex-1 rounded-xl border border-border-default bg-surface-card px-3 font-mono text-xs text-fg-primary outline-none focus:border-accent-border"
                />
                <Button variant="secondary" size="sm" onClick={() => void handlePickDestParent()}>
                  <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {tr.browseDest}
                </Button>
              </div>
            </div>

            {/* Mode Selector */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {tr.modeLabel}
              </label>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode("junction")}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-colors",
                    mode === "junction"
                      ? "border-accent-border bg-accent-soft/70 ring-1 ring-accent-border"
                      : "border-border-default bg-surface-card hover:bg-surface-hover/50"
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-semibold text-fg-primary">
                      {tr.modeJunctionTitle}
                    </span>
                    <Badge tone="accent">{tr.recommendedBadge}</Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary">
                    {tr.modeJunctionDesc}
                  </p>
                </button>

                <button
                  type="button"
                  disabled={selectedCandidate.isInstalledApp}
                  onClick={() => setMode("plain_move")}
                  className={cn(
                    "rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                    mode === "plain_move"
                      ? "border-accent-border bg-accent-soft/70 ring-1 ring-accent-border"
                      : "border-border-default bg-surface-card hover:bg-surface-hover/50"
                  )}
                >
                  <span className="text-[13px] font-semibold text-fg-primary">
                    {tr.modePlainTitle}
                  </span>
                  <p className="mt-1.5 text-xs leading-relaxed text-fg-secondary">
                    {selectedCandidate.isInstalledApp
                      ? tr.appRequiresJunctionNote
                      : tr.modePlainDesc}
                  </p>
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-fg-muted">{tr.safetyPipelineNote}</p>
          </div>
        </Dialog>
      )}

      {/* Restore Confirmation Dialog */}
      {restoreConfirm && (
        <Dialog
          title={tr.restoreDialogTitle}
          subtitle={tr.restoreDialogSubtitle}
          icon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}
          closeLabel={t.common.close}
          onClose={() => setRestoreConfirm(null)}
          maxWidthClass="max-w-lg"
          footer={
            <>
              <Button variant="secondary" size="md" onClick={() => setRestoreConfirm(null)}>
                {t.cleaner.cancel}
              </Button>
              <Button variant="primary" size="md" onClick={() => void handleConfirmRestore()}>
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                {tr.confirmRestore}
              </Button>
            </>
          }
        >
          <div className="space-y-3 text-sm text-fg-secondary">
            <div className="rounded-xl border border-border-default bg-surface-subtle p-3.5 font-mono text-xs">
              <div className="truncate text-fg-muted">{restoreConfirm.destPath}</div>
              <div className="my-1 text-accent-fg">↓</div>
              <div className="truncate font-semibold text-fg-primary">
                {restoreConfirm.sourcePath}
              </div>
            </div>
            <p className="text-xs leading-relaxed text-fg-muted">{tr.restoreSafetyNote}</p>
          </div>
        </Dialog>
      )}
    </div>
  );
}
