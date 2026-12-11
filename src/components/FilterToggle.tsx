import { Clock } from "lucide-react";

interface FilterToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  count: number;
  isLight: boolean;
}

export function FilterToggle({
  checked,
  onChange,
  label,
  count,
  isLight,
}: FilterToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`group inline-flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs font-medium transition-all outline-none ${
        checked
          ? isLight
            ? "border-emerald-500/70 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500/15"
            : "border-emerald-500/60 bg-emerald-500/12 text-emerald-400 ring-2 ring-emerald-500/15"
          : isLight
          ? "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
          : "border-slate-700/90 bg-slate-900/90 text-slate-300 hover:border-slate-600 hover:bg-slate-800/80 hover:text-slate-100"
      }`}
    >
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-200 ${
          checked
            ? "bg-emerald-500"
            : isLight
            ? "bg-slate-300 group-hover:bg-slate-400/80"
            : "bg-slate-700 group-hover:bg-slate-600"
        }`}
      >
        <span
          className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? "translate-x-3.5" : "translate-x-0.5"
          }`}
        />
      </span>

      <Clock
        className={`h-3.5 w-3.5 shrink-0 transition-colors ${
          checked ? "text-emerald-500" : "text-slate-400"
        }`}
      />

      <span>{label}</span>

      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums transition-colors ${
          checked
            ? isLight
              ? "bg-emerald-500/15 text-emerald-700"
              : "bg-emerald-500/20 text-emerald-300"
            : isLight
            ? "bg-slate-100 text-slate-600"
            : "bg-slate-800 text-slate-400"
        }`}
      >
        {count}
      </span>
    </button>
  );
}
