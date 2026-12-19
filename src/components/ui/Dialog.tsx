import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "@/components/ui/Button";

export interface DialogProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  closeLabel: string;
  onClose: () => void;
  maxWidthClass?: string;
  headerExtra?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Dialog({
  title,
  subtitle,
  icon,
  closeLabel,
  onClose,
  maxWidthClass = "max-w-2xl",
  headerExtra,
  footer,
  children,
}: DialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const panel = dialogRef.current;
    if (panel) {
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      (firstFocusable ?? panel).focus();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && panel) {
        const focusables = Array.from(
          panel.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={cn(
          "animate-dialog-in flex max-h-[85vh] w-full flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated text-fg-primary shadow-popover backdrop-blur-xl outline-none",
          maxWidthClass
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {icon}
            <div className="min-w-0">
              <h2 id={titleId} className="truncate text-base font-bold tracking-tight">
                {title}
              </h2>
              {subtitle && (
                <p className="mt-0.5 text-xs text-fg-secondary">{subtitle}</p>
              )}
            </div>
          </div>

          <IconButton ariaLabel={closeLabel} size="md" onClick={onClose}>
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </IconButton>
        </div>

        {headerExtra}

        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

        {footer && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
