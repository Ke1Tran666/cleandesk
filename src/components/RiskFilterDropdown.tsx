import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  SlidersHorizontal,
} from "lucide-react";
import { type Lang, translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import type { RiskLevel } from "@/types/cleaner";

export type RiskFilterValue = "all" | RiskLevel;

interface RiskFilterDropdownProps {
  value: RiskFilterValue;
  onChange: (value: RiskFilterValue) => void;
  counts: Record<RiskFilterValue, number>;
  lang: Lang;
}

interface OptionMeta {
  value: RiskFilterValue;
  label: string;
  icon: typeof SlidersHorizontal;
  iconClass: string;
  activeClass: string;
}

export function RiskFilterDropdown({
  value,
  onChange,
  counts,
  lang,
}: RiskFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = translations[lang];

  const options = useMemo<OptionMeta[]>(
    () => [
      {
        value: "all",
        label: t.cleaner.allRisks,
        icon: SlidersHorizontal,
        iconClass: "text-fg-muted",
        activeClass: "bg-surface-subtle text-fg-primary",
      },
      {
        value: "safe",
        label: t.risk.safe,
        icon: CheckCircle2,
        iconClass: "text-safe-fg",
        activeClass: "bg-safe-soft text-safe-fg",
      },
      {
        value: "review",
        label: t.risk.review,
        icon: Info,
        iconClass: "text-risk-review-fg",
        activeClass: "bg-risk-review-soft text-risk-review-fg",
      },
      {
        value: "caution",
        label: t.risk.caution,
        icon: AlertTriangle,
        iconClass: "text-risk-danger-fg",
        activeClass: "bg-risk-danger-soft text-risk-danger-fg",
      },
    ],
    [t.cleaner.allRisks, t.risk.safe, t.risk.review, t.risk.caution]
  );

  const selected = options.find((o) => o.value === value) ?? options[0];
  const SelectedIcon = selected.icon;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setFocusedIdx((prev) => (prev + 1) % options.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setFocusedIdx((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
      } else if (e.key === "Enter" && focusedIdx >= 0) {
        e.preventDefault();
        onChange(options[focusedIdx].value);
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, focusedIdx, onChange, options]);

  const handleToggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setFocusedIdx(options.findIndex((o) => o.value === value));
      }
      return next;
    });
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={handleToggle}
        className={cn(
          "inline-flex h-9.5 min-w-[188px] items-center justify-between gap-2.5 rounded-xl border px-3.5 text-[13px] font-medium shadow-card transition-colors duration-150",
          open
            ? "border-accent-fg bg-surface-card text-fg-primary"
            : "border-border-default bg-surface-card text-fg-primary hover:border-border-strong hover:bg-surface-hover"
        )}
      >
        <span className="flex items-center gap-2">
          <SelectedIcon className={cn("h-3.5 w-3.5 shrink-0", selected.iconClass)} aria-hidden="true" />
          <span>{selected.label}</span>
          <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none text-fg-secondary">
            {counts[selected.value]}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-fg-muted transition-transform duration-150",
            open && "rotate-180 text-accent-fg"
          )}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 z-40 mt-1.5 w-56 overflow-hidden rounded-xl border border-border-default bg-surface-elevated p-1.5 shadow-popover backdrop-blur-xl"
        >
          {options.map((opt, idx) => {
            const Icon = opt.icon;
            const isSelected = opt.value === value;
            const isFocused = idx === focusedIdx;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setFocusedIdx(idx)}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors duration-120",
                  isSelected
                    ? opt.activeClass
                    : isFocused
                    ? "bg-surface-hover text-fg-primary"
                    : "text-fg-secondary hover:bg-surface-hover hover:text-fg-primary"
                )}
              >
                <span className="flex items-center gap-2">
                  <Icon className={cn("h-3.5 w-3.5 shrink-0", opt.iconClass)} aria-hidden="true" />
                  <span>{opt.label}</span>
                </span>

                <span className="flex items-center gap-1.5">
                  <span className="rounded-full bg-surface-subtle px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none text-fg-secondary">
                    {counts[opt.value]}
                  </span>
                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 text-accent-fg" aria-hidden="true" />
                  ) : (
                    <span className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
