import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import { RiskBadge } from "@/components/RiskBadge";
import { Banner, ProgressBar } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog } from "@/components/ui/Dialog";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { CleanReport, DeleteMode, ScanItem } from "@/types/cleaner";

interface DryRunModalProps {
  items: ScanItem[];
  onClose: () => void;
  onClean?: (mode: DeleteMode, dryRun: boolean) => Promise<CleanReport | null>;
}

export function DryRunModal({ items, onClose, onClean }: DryRunModalProps) {
  const { uiMode, language, isCleaning, progress, runCleanSelected, cancelActiveTask } =
    useCleanerStore(
      useShallow((s) => ({
        uiMode: s.uiMode,
        language: s.config.language,
        isCleaning: s.isCleaning,
        progress: s.progress,
        runCleanSelected: s.runCleanSelected,
        cancelActiveTask: s.cancelActiveTask,
      }))
    );
  const cleanFn = onClean ?? runCleanSelected;
  const t = translations[language];
  const isAdvanced = uiMode === "advanced";

  const [mode, setMode] = useState<DeleteMode>("trash");
  const [confirmPermanent, setConfirmPermanent] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<CleanReport | null>(null);

  const effectiveMode: DeleteMode = isAdvanced ? mode : "trash";
  const totalBytes = items.reduce((sum, i) => sum + i.sizeBytes, 0);
  const totalEstimatedFiles = items.reduce((sum, i) => sum + Math.max(1, i.fileCount), 0);
  const canExecute =
    items.length > 0 && !isCleaning && (effectiveMode === "trash" || confirmPermanent);

  const progressTotalFiles = Math.max(1, progress?.totalItems ?? totalEstimatedFiles);
  const progressDoneFiles = Math.min(progress?.scannedItems ?? 0, progressTotalFiles);
  const progressRemainingFiles = Math.max(0, progressTotalFiles - progressDoneFiles);
  const progressPercent = Math.min(100, Math.max(0, progress?.percent ?? 0));

  const handleDryRun = async () => {
    const res = await cleanFn(effectiveMode, true);
    setDryRunResult(res);
  };

  const handleExecute = async () => {
    const res = await cleanFn(effectiveMode, false);
    if (res) {
      onClose();
    }
  };

  return (
    <Dialog
      title={isAdvanced ? t.modal.title : t.common.basicCleanBtn}
      subtitle={t.modal.subtitle}
      closeLabel={t.modal.close}
      onClose={onClose}
      footer={
        <>
          <div>
            {isAdvanced && (
              <Button
                variant="secondary"
                disabled={isCleaning}
                onClick={() => void handleDryRun()}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                {t.modal.dryRunBtn}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isCleaning ? (
              <Button variant="danger" onClick={() => void cancelActiveTask()}>
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {t.cleaner.cancelClean}
              </Button>
            ) : (
              <Button variant="ghost" onClick={onClose}>
                {t.modal.close}
              </Button>
            )}
            <Button
              variant={effectiveMode === "permanent" ? "danger" : "primary"}
              disabled={!canExecute}
              onClick={() => void handleExecute()}
            >
              {isCleaning ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              {isCleaning
                ? `${t.cleaner.cleaning} ${progressPercent}%`
                : isAdvanced
                ? t.modal.executeBtn
                : t.common.basicCleanBtn}
            </Button>
          </div>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between rounded-2xl border border-accent-border bg-accent-soft px-4.5 py-3.5">
          <span className="text-sm font-medium text-fg-primary">
            {items.length} {t.cleaner.selected.toLowerCase()} ·{" "}
            <span className="tabular-nums text-fg-secondary">
              {totalEstimatedFiles.toLocaleString()} {t.cleaner.files}
            </span>
          </span>
          <span className="text-lg font-bold tabular-nums text-accent-fg">
            {formatBytes(totalBytes)}
          </span>
        </div>

        {isCleaning && progress && (
          <div className="rounded-2xl border border-accent-border bg-surface-card bg-hero-aura px-4.5 py-4 shadow-card">
            <div className="flex items-center justify-between gap-2 text-sm font-semibold">
              <div className="flex min-w-0 items-center gap-2 text-accent-fg">
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
                <span className="truncate">
                  {t.cleaner.cleaning}
                  {progress.currentRule ? ` ${progress.currentRule}` : ""}
                </span>
              </div>
              <span className="shrink-0 text-base font-bold tabular-nums text-accent-fg">
                {progressPercent}%
              </span>
            </div>

            <ProgressBar
              percent={progressPercent}
              tone="accent"
              size="md"
              className="mt-2.5"
            />

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs text-fg-secondary tabular-nums">
              <span>
                {t.cleaner.cleanedFiles}:{" "}
                <strong className="font-semibold text-fg-primary">
                  {progressDoneFiles.toLocaleString()} / {progressTotalFiles.toLocaleString()}
                </strong>{" "}
                {t.cleaner.files} · {t.cleaner.remainingFiles}:{" "}
                <strong className="font-semibold text-accent-fg">
                  {progressRemainingFiles.toLocaleString()}
                </strong>
              </span>
              <span className="font-medium text-fg-primary">
                {formatBytes(progress.foundBytes)} / {formatBytes(totalBytes)}
              </span>
            </div>

            {progress.currentPath && (
              <p
                className="mt-1.5 truncate font-mono text-[11px] text-fg-muted"
                title={progress.currentPath}
              >
                {progress.currentPath}
              </p>
            )}
          </div>
        )}

        {!isAdvanced ? (
          <Banner
            tone="safe"
            icon={<ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />}
            description={t.common.trashSafeNote}
          />
        ) : (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-fg-secondary">{t.modal.modeLabel}</p>
            <div
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
              role="radiogroup"
              aria-label={t.modal.modeLabel}
            >
              <button
                type="button"
                role="radio"
                aria-checked={mode === "trash"}
                onClick={() => setMode("trash")}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-[13.5px] font-medium transition-colors duration-150",
                  mode === "trash"
                    ? "border-safe-border bg-safe-soft text-safe-fg"
                    : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                )}
              >
                <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.modal.trashMode}</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={mode === "permanent"}
                onClick={() => setMode("permanent")}
                className={cn(
                  "flex items-center gap-2.5 rounded-xl border p-3.5 text-left text-[13.5px] font-medium transition-colors duration-150",
                  mode === "permanent"
                    ? "border-risk-danger-border bg-risk-danger-soft text-risk-danger-fg"
                    : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
                )}
              >
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.modal.permanentMode}</span>
              </button>
            </div>
          </div>
        )}

        {isAdvanced && mode === "permanent" && (
          <Banner
            tone="danger"
            icon={<AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />}
          >
            <p className="text-[13px] font-medium text-risk-danger-fg">
              {t.modal.permanentWarn}
            </p>
            <div className="mt-2.5 flex items-center gap-2.5">
              <Checkbox
                checked={confirmPermanent}
                onChange={() => setConfirmPermanent((prev) => !prev)}
                ariaLabel={t.modal.permanentConfirm}
                tone="danger"
              />
              <button
                type="button"
                onClick={() => setConfirmPermanent((prev) => !prev)}
                className="text-left text-[13px] font-semibold text-fg-primary"
              >
                {t.modal.permanentConfirm}
              </button>
            </div>
          </Banner>
        )}

        {isAdvanced && dryRunResult && (
          <Banner
            tone="safe"
            icon={<CheckCircle2 className="h-4.5 w-4.5" aria-hidden="true" />}
            title={
              <span>
                {t.modal.dryRunPassed} ({dryRunResult.succeeded}/{items.length} OK
                {dryRunResult.failed > 0 ? `, ${dryRunResult.failed} blocked` : ""})
              </span>
            }
          >
            {dryRunResult.outcomes
              .filter((o) => !o.success)
              .map((o) => (
                <p key={o.path} className="mt-1 text-risk-danger-fg">
                  • {o.name}: {o.error}
                </p>
              ))}
          </Banner>
        )}

        <div className="max-h-56 divide-y divide-border-subtle overflow-y-auto rounded-2xl border border-border-subtle bg-surface-card">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold text-fg-primary">{item.name}</span>
                  {isAdvanced && <RiskBadge risk={item.risk} lang={language} />}
                </div>
                {isAdvanced && (
                  <p
                    className="mt-0.5 truncate font-mono text-xs text-fg-muted"
                    title={item.path}
                  >
                    {item.path}
                  </p>
                )}
              </div>
              <span className="shrink-0 font-semibold tabular-nums text-fg-primary">
                {formatBytes(item.sizeBytes)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </Dialog>
  );
}
