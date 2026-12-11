import { useState } from "react";
import { AlertTriangle, CheckCircle2, Play, ShieldAlert, Trash2, X } from "lucide-react";
import { translations } from "@/i18n/translations";
import { formatBytes } from "@/lib/format";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { CleanReport, DeleteMode, ScanItem } from "@/types/cleaner";
import { RiskBadge } from "@/components/RiskBadge";

interface DryRunModalProps {
  items: ScanItem[];
  onClose: () => void;
  onClean?: (mode: DeleteMode, dryRun: boolean) => Promise<CleanReport | null>;
}

export function DryRunModal({ items, onClose, onClean }: DryRunModalProps) {
  const { config, isCleaning, runCleanSelected } = useCleanerStore();
  const cleanFn = onClean ?? runCleanSelected;
  const t = translations[config.language];
  const isLight = config.theme === "light";

  const [mode, setMode] = useState<DeleteMode>("trash");
  const [confirmPermanent, setConfirmPermanent] = useState(false);
  const [dryRunResult, setDryRunResult] = useState<CleanReport | null>(null);

  const totalBytes = items.reduce((sum, i) => sum + i.sizeBytes, 0);
  const canExecute =
    items.length > 0 && !isCleaning && (mode === "trash" || confirmPermanent);

  const handleDryRun = async () => {
    const res = await cleanFn(mode, true);
    setDryRunResult(res);
  };

  const handleExecute = async () => {
    const res = await cleanFn(mode, false);
    if (res) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
      <div
        className={`flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border shadow-2xl ${
          isLight
            ? "border-slate-200 bg-white text-slate-900"
            : "border-slate-700/80 bg-slate-900 text-slate-100"
        }`}
      >
        <div
          className={`flex items-start justify-between border-b px-6 py-4 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div>
            <h2 className="text-lg font-semibold">{t.modal.title}</h2>
            <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
              {t.modal.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 px-4 py-3 ring-1 ring-emerald-500/25">
            <span className="text-sm font-medium">
              {items.length} {t.cleaner.selected.toLowerCase()}
            </span>
            <span className="text-base font-bold text-emerald-500">
              {formatBytes(totalBytes)}
            </span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t.modal.modeLabel}
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("trash")}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-sm transition-all ${
                  mode === "trash"
                    ? "border-emerald-500 bg-emerald-500/10 text-emerald-500"
                    : isLight
                    ? "border-slate-200 hover:bg-slate-50"
                    : "border-slate-700/80 hover:bg-slate-800/60"
                }`}
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                <span className="font-medium">{t.modal.trashMode}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("permanent")}
                className={`flex items-center gap-2.5 rounded-xl border p-3 text-left text-sm transition-all ${
                  mode === "permanent"
                    ? "border-rose-500 bg-rose-500/10 text-rose-500"
                    : isLight
                    ? "border-slate-200 hover:bg-slate-50"
                    : "border-slate-700/80 hover:bg-slate-800/60"
                }`}
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span className="font-medium">{t.modal.permanentMode}</span>
              </button>
            </div>
          </div>

          {mode === "permanent" && (
            <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-400">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{t.modal.permanentWarn}</p>
              </div>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-rose-300">
                <input
                  type="checkbox"
                  checked={confirmPermanent}
                  onChange={(e) => setConfirmPermanent(e.target.checked)}
                  className="h-4 w-4 rounded accent-rose-500"
                />
                <span>{t.modal.permanentConfirm}</span>
              </label>
            </div>
          )}

          {dryRunResult && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
              <div className="flex items-center gap-2 font-medium text-emerald-500">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>
                  {t.modal.dryRunPassed} ({dryRunResult.succeeded}/{items.length} OK
                  {dryRunResult.failed > 0 ? `, ${dryRunResult.failed} blocked` : ""})
                </span>
              </div>
              {dryRunResult.outcomes
                .filter((o) => !o.success)
                .map((o) => (
                  <p key={o.path} className="mt-1 text-rose-400">
                    • {o.name}: {o.error}
                  </p>
                ))}
            </div>
          )}

          <div
            className={`max-h-56 divide-y overflow-y-auto rounded-xl border ${
              isLight ? "divide-slate-100 border-slate-200" : "divide-slate-800 border-slate-800"
            }`}
          >
            {items.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-medium">{item.name}</span>
                    <RiskBadge risk={item.risk} lang={config.language} />
                  </div>
                  <p className="truncate font-mono text-[11px] text-slate-400">{item.path}</p>
                </div>
                <span className="shrink-0 font-semibold">{formatBytes(item.sizeBytes)}</span>
              </div>
            ))}
          </div>
        </div>

        <div
          className={`flex items-center justify-between gap-2 border-t px-6 py-4 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <button
            type="button"
            disabled={isCleaning}
            onClick={handleDryRun}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isLight
                ? "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                : "border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700"
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            {t.modal.dryRunBtn}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 text-xs font-medium text-slate-400 hover:text-slate-200"
            >
              {t.modal.close}
            </button>
            <button
              type="button"
              disabled={!canExecute}
              onClick={handleExecute}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                mode === "permanent"
                  ? "bg-rose-600 hover:bg-rose-500"
                  : "bg-emerald-600 hover:bg-emerald-500"
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isCleaning ? t.cleaner.cleaning : t.modal.executeBtn}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
