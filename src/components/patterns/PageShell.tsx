import type { ReactNode } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { formatBytes } from "@/lib/format";
import type { CleanReport } from "@/types/cleaner";
import { Banner, ProgressBar } from "@/components/ui/Banner";

export interface PageHeaderProps {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}

export function PageHeader({ title, subtitle, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0 flex-1">
        <h2 className="text-[24px] font-bold tracking-tight text-fg-primary">{title}</h2>
        <p className="mt-1 text-sm text-fg-secondary">{subtitle}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2.5">{actions}</div>}
    </header>
  );
}

export interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-1 flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface-card bg-hero-aura px-8 py-14 text-center shadow-card",
        className
      )}
    >
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-accent-on-solid shadow-cta">
        {icon}
      </div>
      <h3 className="mt-5 text-lg font-semibold tracking-tight text-fg-primary">{title}</h3>
      {description && (
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-fg-secondary">
          {description}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export interface TaskProgressBannerProps {
  label: string;
  meta: string;
  percent?: number;
  indeterminate?: boolean;
  currentPath?: string;
}

export function TaskProgressBanner({
  label,
  meta,
  percent,
  indeterminate = false,
  currentPath,
}: TaskProgressBannerProps) {
  return (
    <div className="rounded-2xl border border-accent-border bg-surface-card bg-hero-aura px-5 py-4 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
        <div className="flex min-w-0 items-center gap-2.5 text-accent-fg">
          <Loader2 className="h-4.5 w-4.5 shrink-0 animate-spin" aria-hidden="true" />
          <span className="truncate font-semibold">{label}</span>
        </div>
        <span className="shrink-0 font-bold tabular-nums text-accent-fg">{meta}</span>
      </div>
      <ProgressBar
        percent={percent}
        indeterminate={indeterminate}
        tone="accent"
        size="md"
        className="mt-3"
      />
      {currentPath && (
        <p className="mt-2 truncate font-mono text-xs text-fg-muted">{currentPath}</p>
      )}
    </div>
  );
}

export interface CleanReportBannerProps {
  report: CleanReport;
  successLabel: string;
  freedLabel: string;
  skippedLabel: string;
  trashHint: string;
  closeLabel: string;
  onDismiss: () => void;
}

export function CleanReportBanner({
  report,
  successLabel,
  freedLabel,
  skippedLabel,
  trashHint,
  closeLabel,
  onDismiss,
}: CleanReportBannerProps) {
  return (
    <Banner
      tone="safe"
      icon={<CheckCircle2 className="h-5 w-5" aria-hidden="true" />}
      title={
        <span>
          {successLabel} — {freedLabel}{" "}
          <span className="tabular-nums">{formatBytes(report.totalFreedBytes)}</span> (
          {report.succeeded} OK
          {report.failed > 0 ? `, ${report.failed} ${skippedLabel}` : ""})
        </span>
      }
      description={report.mode === "trash" ? trashHint : undefined}
      onDismiss={onDismiss}
      dismissLabel={closeLabel}
    />
  );
}

export interface StickyActionBarProps {
  left: ReactNode;
  right: ReactNode;
  className?: string;
}

export function StickyActionBar({ left, right, className }: StickyActionBarProps) {
  return (
    <div
      className={cn(
        "sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-default bg-surface-elevated px-5 py-3.5 shadow-popover backdrop-blur-xl",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13.5px] text-fg-secondary">
        {left}
      </div>
      <div className="flex shrink-0 items-center gap-2.5">{right}</div>
    </div>
  );
}
