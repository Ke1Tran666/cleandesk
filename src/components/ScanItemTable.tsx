import { FolderOpen, Info, ShieldPlus } from "lucide-react";
import { translations } from "@/i18n/translations";
import { formatBytes } from "@/lib/format";
import { revealInFileManager } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanItem } from "@/types/cleaner";
import { RiskBadge } from "@/components/RiskBadge";

interface ScanItemTableProps {
  items: ScanItem[];
}

export function ScanItemTable({ items }: ScanItemTableProps) {
  const { config, selectedIds, toggleSelect, addWhitelistPath } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";

  if (items.length === 0) {
    return (
      <div
        className={`rounded-2xl border p-10 text-center text-sm ${
          isLight
            ? "border-slate-200 bg-white text-slate-500"
            : "border-slate-800 bg-slate-900/50 text-slate-400"
        }`}
      >
        {t.cleaner.nothingFound}
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-2xl border ${
        isLight ? "border-slate-200 bg-white" : "border-slate-800/90 bg-slate-900/60"
      }`}
    >
      <div className="divide-y divide-slate-800/50">
        {items.map((item) => {
          const checked = selectedIds.has(item.id);
          return (
            <div
              key={item.id}
              className={`flex items-start gap-3 px-4 py-3.5 transition-colors ${
                checked
                  ? isLight
                    ? "bg-emerald-50/70"
                    : "bg-emerald-500/5"
                  : isLight
                  ? "hover:bg-slate-50"
                  : "hover:bg-slate-800/40"
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleSelect(item.id)}
                className="mt-1 h-4 w-4 cursor-pointer rounded accent-emerald-500"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{item.name}</span>
                  <RiskBadge risk={item.risk} lang={config.language} />
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      isLight
                        ? "bg-slate-100 text-slate-600"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {t.category[item.category]}
                  </span>
                  {item.lastModifiedDays !== null && (
                    <span className="text-[11px] text-slate-400">
                      •{" "}
                      {item.lastModifiedDays === 0
                        ? t.cleaner.today
                        : `${item.lastModifiedDays} ${t.cleaner.ageDays}`}
                    </span>
                  )}
                </div>

                <p className={`mt-0.5 text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
                  {item.description}
                </p>

                <p className="mt-1 truncate font-mono text-[11px] text-slate-500" title={item.path}>
                  {item.path}
                </p>

                {item.notes && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-amber-500/10 px-2 py-1 text-[11px] text-amber-500">
                    <Info className="h-3 w-3 shrink-0" />
                    <span>{item.notes}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <span className="text-sm font-bold tabular-nums">
                  {formatBytes(item.sizeBytes)}
                </span>
                <span className="text-[11px] text-slate-400">
                  {item.fileCount.toLocaleString()} {t.cleaner.files}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={t.cleaner.reveal}
                    onClick={() => void revealInFileManager(item.path)}
                    className={`rounded-md p-1.5 transition-colors ${
                      isLight
                        ? "text-slate-500 hover:bg-slate-200 hover:text-slate-900"
                        : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                    }`}
                  >
                    <FolderOpen className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title={t.cleaner.whitelist}
                    onClick={() => void addWhitelistPath(item.path)}
                    className={`rounded-md p-1.5 transition-colors ${
                      isLight
                        ? "text-slate-500 hover:bg-slate-200 hover:text-emerald-600"
                        : "text-slate-400 hover:bg-slate-800 hover:text-emerald-400"
                    }`}
                  >
                    <ShieldPlus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
