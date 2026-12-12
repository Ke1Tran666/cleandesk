import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "@/components/ui/Button";

export type BannerTone = "accent" | "safe" | "review" | "danger" | "info";

const BANNER_TONES: Record<BannerTone, string> = {
  accent: "border-accent-border bg-accent-soft text-accent-fg",
  safe: "border-safe-border bg-safe-soft text-safe-fg",
  review: "border-risk-review-border bg-risk-review-soft text-risk-review-fg",
  danger: "border-risk-danger-border bg-risk-danger-soft text-risk-danger-fg",
  info: "border-info-border bg-info-soft text-info-fg",
};

export interface BannerProps {
  tone: BannerTone;
  icon?: ReactNode;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
  children?: ReactNode;
}

export function Banner({
  tone,
  icon,
  title,
  description,
  action,
  onDismiss,
  dismissLabel = "Close",
  className,
  children,
}: BannerProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-3 rounded-2xl border px-4.5 py-3.5 text-[13px]",
        BANNER_TONES[tone],
        className
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
        <div className="min-w-0 flex-1 space-y-0.5">
          {title && <div className="text-sm font-semibold">{title}</div>}
          {description && <div className="text-[13px] text-fg-secondary">{description}</div>}
          {children}
        </div>
      </div>

      {(action || onDismiss) && (
        <div className="flex shrink-0 items-center gap-2">
          {action}
          {onDismiss && (
            <IconButton ariaLabel={dismissLabel} onClick={onDismiss}>
              <X className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          )}
        </div>
      )}
    </div>
  );
}

export interface ProgressBarProps {
  percent?: number;
  indeterminate?: boolean;
  tone?: "accent" | "safe" | "review" | "danger";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const BAR_FILL: Record<NonNullable<ProgressBarProps["tone"]>, string> = {
  accent: "bg-brand-gradient",
  safe: "bg-safe-solid",
  review: "bg-risk-review-solid",
  danger: "bg-risk-danger-solid",
};

export function ProgressBar({
  percent = 0,
  indeterminate = false,
  tone = "accent",
  size = "md",
  className,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div
      className={cn(
        "w-full overflow-hidden rounded-full bg-track",
        size === "sm" ? "h-1.5" : size === "lg" ? "h-2.5" : "h-2",
        className
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-250",
          BAR_FILL[tone],
          indeterminate && "w-2/3 animate-pulse"
        )}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </div>
  );
}
