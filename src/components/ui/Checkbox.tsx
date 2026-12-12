import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export interface CheckboxProps {
  checked: boolean;
  onChange: () => void;
  ariaLabel: string;
  disabled?: boolean;
  title?: string;
  tone?: "accent" | "danger";
  protectedLock?: boolean;
  className?: string;
}

export function Checkbox({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
  title,
  tone = "accent",
  protectedLock = false,
  className,
}: CheckboxProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      title={title}
      onClick={onChange}
      className={cn(
        "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors duration-150",
        checked
          ? tone === "danger"
            ? "border-risk-danger-solid bg-risk-danger-solid text-risk-danger-on-solid"
            : "border-transparent bg-brand-gradient text-accent-on-solid"
          : protectedLock
          ? "cursor-not-allowed border-safe-border bg-safe-soft opacity-70"
          : "border-border-strong bg-surface-card hover:border-accent-fg",
        disabled && !protectedLock && "cursor-not-allowed opacity-45",
        className
      )}
    >
      {checked && <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />}
    </button>
  );
}
