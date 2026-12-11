import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Info,
  SlidersHorizontal,
} from "lucide-react";
import { type Lang, translations } from "@/i18n/translations";
import type { RiskLevel } from "@/types/cleaner";

export type RiskFilterValue = "all" | RiskLevel;

interface RiskFilterDropdownProps {
  value: RiskFilterValue;
  onChange: (value: RiskFilterValue) => void;
  counts: Record<RiskFilterValue, number>;
  lang: Lang;
  isLight: boolean;
}

interface OptionMeta {
  value: RiskFilterValue;
  label: string;
  icon: typeof SlidersHorizontal;
  dotClass: string;
  iconClass: string;
  activeBgClass: string;
}

export function RiskFilterDropdown({
  value,
  onChange,
  counts,
  lang,
  isLight,
}: RiskFilterDropdownProps) {
  const [open, setOpen] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = translations[lang];

  const options: OptionMeta[] = [
    {
      value: "all",
      label: t.cleaner.allRisks,
      icon: SlidersHorizontal,
      dotClass: "bg-slate-400",
      iconClass: isLight ? "text-slate-500" : "text-slate-400",
      activeBgClass: isLight ? "bg-slate-100 text-slate-900" : "bg-slate-800/90 text-slate-100",
    },
    {
      value: "safe",
      label: t.risk.safe,
      icon: CheckCircle2,
      dotClass: "bg-emerald-500",
      iconClass: "text-emerald-500",
      activeBgClass: "bg-emerald-500/12 text-emerald-500",
    },
    {
      value: "review",
      label: t.risk.review,
      icon: Info,
      dotClass: "bg-amber-500",
      iconClass: "text-amber-500",
      activeBgClass: "bg-amber-500/12 text-amber-500",
    },
    {
      value: "caution",
      label: t.risk.caution,
      icon: AlertTriangle,
      dotClass: "bg-rose-500",
      iconClass: "text-rose-500",
      activeBgClass: "bg-rose-500/12 text-rose-500",
    },
  ];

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
        className={`inline-flex min-w-[178px] items-center justify-between gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-all outline-none ${
          open
            ? isLight
              ? "border-emerald-500 bg-white text-slate-900 ring-2 ring-emerald-500/20"
              : "border-emerald-500/70 bg-slate-900 text-slate-100 ring-2 ring-emerald-500/20"
            : isLight
            ? "border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50"
            : "border-slate-700/90 bg-slate-900/90 text-slate-100 hover:border-slate-600 hover:bg-slate-800/80"
        }`}
      >
        <span className="flex items-center gap-2">
          <SelectedIcon className={`h-3.5 w-3.5 shrink-0 ${selected.iconClass}`} />
          <span>{selected.label}</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
              isLight ? "bg-slate-100 text-slate-600" : "bg-slate-800 text-slate-300"
            }`}
          >
            {counts[selected.value]}
          </span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform duration-150 ${
            open ? "rotate-180 text-emerald-500" : ""
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute left-0 z-40 mt-1.5 w-56 overflow-hidden rounded-xl border p-1.5 shadow-xl backdrop-blur-md ${
            isLight
              ? "border-slate-200 bg-white/95 shadow-slate-900/10"
              : "border-slate-700/80 bg-slate-900/95 shadow-black/50"
          }`}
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
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                  isSelected
                    ? opt.activeBgClass
                    : isFocused
                    ? isLight
                      ? "bg-slate-100 text-slate-900"
                      : "bg-slate-800/70 text-slate-100"
                    : isLight
                    ? "text-slate-700 hover:bg-slate-50"
                    : "text-slate-300 hover:bg-slate-800/50"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${opt.iconClass}`} />
                  <span>{opt.label}</span>
                </span>

                <span className="flex items-center gap-1.5">
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                      isLight
                        ? "bg-slate-200/70 text-slate-600"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {counts[opt.value]}
                  </span>
                  {isSelected ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <span className="h-3.5 w-3.5" />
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
