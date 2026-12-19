import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "soft-accent"
  | "ghost"
  | "danger"
  | "warning";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-brand-gradient text-accent-on-solid font-semibold shadow-cta",
  secondary:
    "border border-border-default bg-surface-card text-fg-primary font-medium shadow-card hover:border-border-strong hover:bg-surface-hover",
  "soft-accent":
    "border border-accent-border bg-accent-soft text-accent-fg font-semibold hover:bg-accent-soft-hover",
  ghost:
    "border border-transparent bg-transparent text-fg-secondary font-medium hover:bg-surface-hover hover:text-fg-primary",
  danger:
    "border border-transparent bg-risk-danger-solid text-risk-danger-on-solid font-semibold hover:bg-risk-danger-solid-hover",
  warning:
    "border border-transparent bg-risk-review-solid text-risk-review-on-solid font-semibold hover:bg-risk-review-solid-hover",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 rounded-[9px] px-3 text-[13px] gap-1.5",
  md: "h-9 rounded-[10px] px-3.5 text-[13.5px] gap-2",
  lg: "h-10.5 rounded-[11px] px-4.5 text-sm gap-2",
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap transition-all duration-150 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ariaLabel: string;
  tone?: "default" | "accent" | "danger";
  size?: "sm" | "md";
  children: ReactNode;
}

const ICON_TONE_CLASSES: Record<NonNullable<IconButtonProps["tone"]>, string> = {
  default: "text-fg-muted hover:bg-surface-hover hover:text-fg-primary",
  accent: "text-fg-muted hover:bg-accent-soft hover:text-accent-fg",
  danger: "text-fg-muted hover:bg-risk-danger-soft hover:text-risk-danger-fg",
};

const ICON_SIZE_CLASSES: Record<NonNullable<IconButtonProps["size"]>, string> = {
  sm: "h-8 w-8 rounded-lg",
  md: "h-9 w-9 rounded-xl",
};

export function IconButton({
  ariaLabel,
  title,
  tone = "default",
  size = "sm",
  className,
  type = "button",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={cn(
        "inline-flex shrink-0 items-center justify-center transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40",
        ICON_TONE_CLASSES[tone],
        ICON_SIZE_CLASSES[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
