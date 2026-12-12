import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone =
  | "neutral"
  | "accent"
  | "safe"
  | "review"
  | "danger"
  | "info"
  | "violet";

export interface BadgeProps {
  tone?: BadgeTone;
  shape?: "pill" | "tag";
  mono?: boolean;
  className?: string;
  children: ReactNode;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface-subtle text-fg-secondary border-border-subtle",
  accent: "bg-accent-soft text-accent-fg border-accent-border",
  safe: "bg-safe-soft text-safe-fg border-safe-border",
  review: "bg-risk-review-soft text-risk-review-fg border-risk-review-border",
  danger: "bg-risk-danger-soft text-risk-danger-fg border-risk-danger-border",
  info: "bg-info-soft text-info-fg border-info-border",
  violet: "bg-violet-soft text-violet-fg border-violet-border",
};

export function Badge({
  tone = "neutral",
  shape = "pill",
  mono = false,
  className,
  children,
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 border text-xs font-medium leading-none whitespace-nowrap",
        shape === "pill" ? "rounded-full px-2.5 py-1" : "rounded-md px-2 py-1",
        mono && "font-mono text-[11px]",
        TONE_CLASSES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}
