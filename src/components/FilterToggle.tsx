import { Clock } from "lucide-react";
import { cn } from "@/lib/cn";

interface FilterToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  count: number;
}

export function FilterToggle({ checked, onChange, label, count }: FilterToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn(
        "group inline-flex h-9.5 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-medium shadow-card transition-colors duration-150",
        checked
          ? "border-accent-border bg-accent-soft text-accent-fg"
          : "border-border-default bg-surface-card text-fg-secondary hover:border-border-strong hover:bg-surface-hover hover:text-fg-primary"
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-150",
          checked ? "bg-accent-solid" : "bg-border-strong"
        )}
      >
        <span
          className={cn(
            "inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform duration-150",
            checked ? "translate-x-3.5" : "translate-x-0.5"
          )}
        />
      </span>

      <Clock
        aria-hidden="true"
        className={cn(
          "h-3.5 w-3.5 shrink-0 transition-colors",
          checked ? "text-accent-fg" : "text-fg-muted"
        )}
      />

      <span className="whitespace-nowrap">{label}</span>

      <span
        className={cn(
          "rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none",
          checked
            ? "bg-accent-solid/15 text-accent-fg"
            : "bg-surface-subtle text-fg-secondary"
        )}
      >
        {count}
      </span>
    </button>
  );
}
