import { useEffect, useState } from "react";
import { FolderOpen, Info, ShieldPlus } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { RiskBadge } from "@/components/RiskBadge";
import { Badge } from "@/components/ui/Badge";
import { Button, IconButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import { revealInFileManager } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { ScanItem } from "@/types/cleaner";

const INITIAL_VISIBLE_ROWS = 80;

interface ScanItemTableProps {
  items: ScanItem[];
}

export function ScanItemTable({ items }: ScanItemTableProps) {
  const { uiMode, language, selectedIds, toggleSelect, addWhitelistPath } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      language: s.config.language,
      selectedIds: s.selectedIds,
      toggleSelect: s.toggleSelect,
      addWhitelistPath: s.addWhitelistPath,
    }))
  );
  const t = translations[language];
  const isAdvanced = uiMode === "advanced";
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_ROWS);

  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_ROWS);
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-border-subtle bg-surface-card p-12 text-center text-sm text-fg-secondary shadow-card">
        {t.cleaner.nothingFound}
      </div>
    );
  }

  const visibleItems = items.length > visibleLimit ? items.slice(0, visibleLimit) : items;

  return (
    <div className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
      <div className="divide-y divide-border-subtle">
        {visibleItems.map((item) => {
          const checked = selectedIds.has(item.id);
          return (
            <div
              key={item.id}
              className={cn(
                "flex items-start gap-3.5 px-5 py-4 transition-colors duration-150",
                checked ? "bg-accent-soft/75" : "hover:bg-surface-hover/50"
              )}
            >
              <Checkbox
                checked={checked}
                onChange={() => toggleSelect(item.id)}
                ariaLabel={`${item.name} (${formatBytes(item.sizeBytes)})`}
                className="mt-1"
              />

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-fg-primary">{item.name}</span>
                  <RiskBadge risk={item.risk} lang={language} />
                  {isAdvanced && (
                    <Badge tone="neutral" shape="tag">
                      {t.category[item.category]}
                    </Badge>
                  )}
                  {isAdvanced && item.lastModifiedDays !== null && (
                    <span className="text-xs tabular-nums text-fg-muted">
                      ·{" "}
                      {item.lastModifiedDays === 0
                        ? t.cleaner.today
                        : `${item.lastModifiedDays} ${t.cleaner.ageDays}`}
                    </span>
                  )}
                </div>

                <p className="mt-1 text-[13px] leading-relaxed text-fg-secondary">
                  {item.description}
                </p>

                {isAdvanced && (
                  <p
                    className="mt-1 truncate font-mono text-xs text-fg-muted"
                    title={item.path}
                  >
                    {item.path}
                  </p>
                )}

                {item.notes && (
                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-risk-review-border bg-risk-review-soft px-2.5 py-1 text-xs font-medium text-risk-review-fg">
                    <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{item.notes}</span>
                  </div>
                )}
              </div>

              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-sm font-bold tabular-nums text-fg-primary">
                  {formatBytes(item.sizeBytes)}
                </span>
                {isAdvanced && (
                  <span className="text-xs tabular-nums text-fg-muted">
                    {item.fileCount.toLocaleString()} {t.cleaner.files}
                  </span>
                )}
                <div className="mt-0.5 flex items-center gap-1">
                  <IconButton
                    ariaLabel={`${t.cleaner.reveal}: ${item.name}`}
                    title={t.cleaner.reveal}
                    onClick={() => void revealInFileManager(item.path)}
                  >
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  {isAdvanced && (
                    <IconButton
                      ariaLabel={`${t.cleaner.whitelist}: ${item.name}`}
                      title={t.cleaner.whitelist}
                      tone="accent"
                      onClick={() => void addWhitelistPath(item.path)}
                    >
                      <ShieldPlus className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {items.length > visibleLimit && (
        <div className="border-t border-border-subtle p-3.5 text-center">
          <Button
            variant="soft-accent"
            size="sm"
            onClick={() => setVisibleLimit((prev) => prev + INITIAL_VISIBLE_ROWS)}
          >
            {t.analyzer.loadMore} ({(items.length - visibleLimit).toLocaleString()}{" "}
            {t.common.remaining})
          </Button>
        </div>
      )}
    </div>
  );
}
