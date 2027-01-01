import { useEffect } from "react";
import { Shield, X } from "lucide-react";
import type { SiteContent } from "../data/content";

interface PrivacyModalProps {
  open: boolean;
  onClose: () => void;
  content: SiteContent["privacy"];
}

export function PrivacyModal({ open, onClose, content }: PrivacyModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border-default bg-surface-elevated shadow-2xl sm:rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border-subtle px-4 py-3.5 sm:px-6 sm:py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-safe-border bg-safe-soft text-safe-fg">
              <Shield className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="privacy-modal-title"
                className="text-base font-bold text-fg-primary"
              >
                {content.title}
              </h2>
              <p className="text-xs text-fg-muted">{content.updated}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={content.close}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-5 overflow-y-auto px-4 py-4 text-sm leading-relaxed break-words text-fg-secondary sm:px-6 sm:py-5">
          <p className="text-fg-primary">{content.intro}</p>
          {content.sections.map((section) => (
            <div key={section.heading}>
              <h3 className="text-sm font-bold text-fg-primary">
                {section.heading}
              </h3>
              <div className="mt-2 space-y-2">
                {section.body.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-border-subtle px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-brand-gradient px-4 py-2 text-xs font-semibold text-white"
          >
            {content.close}
          </button>
        </div>
      </div>
    </div>
  );
}
