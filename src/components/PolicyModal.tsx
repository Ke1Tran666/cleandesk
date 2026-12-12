import { BookOpen, ExternalLink, FileText, Scale, ShieldAlert, ShieldCheck } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { policyDocuments, type PolicyTab } from "@/i18n/policies";
import { type Lang, translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";

interface PolicyModalProps {
  activePolicy: PolicyTab;
  onSelectPolicy: (tab: PolicyTab) => void;
  onClose: () => void;
  lang: Lang;
}

const TAB_ICONS: Record<PolicyTab, typeof ShieldCheck> = {
  privacy: ShieldCheck,
  safety: ShieldAlert,
  license: Scale,
  third_party: BookOpen,
};

export function PolicyModal({
  activePolicy,
  onSelectPolicy,
  onClose,
  lang,
}: PolicyModalProps) {
  const docs = policyDocuments[lang];
  const current = docs[activePolicy];
  const t = translations[lang];

  return (
    <Dialog
      title={t.settings.policiesTitle}
      subtitle={current.updatedAt}
      closeLabel={t.modal.close}
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      icon={
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent-fg">
          <FileText className="h-4.5 w-4.5" aria-hidden="true" />
        </div>
      }
      headerExtra={
        <div
          role="tablist"
          aria-label={t.settings.policiesTitle}
          className="flex flex-wrap gap-1.5 border-b border-border-subtle bg-surface-subtle/60 px-5 py-2.5"
        >
          {(["privacy", "safety", "license", "third_party"] as PolicyTab[]).map((tab) => {
            const Icon = TAB_ICONS[tab];
            const active = tab === activePolicy;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectPolicy(tab)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors duration-120",
                  active
                    ? "border-accent-border bg-accent-soft text-accent-fg"
                    : "border-transparent text-fg-secondary hover:bg-surface-hover hover:text-fg-primary"
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{docs[tab].title}</span>
              </button>
            );
          })}
        </div>
      }
      footer={
        <>
          <div>
            {activePolicy === "license" && (
              <button
                type="button"
                onClick={() => void openUrl("https://www.gnu.org/licenses/gpl-3.0.html")}
                className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 text-xs font-semibold text-accent-fg hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {lang === "vi"
                  ? "Đọc toàn văn GNU GPL v3.0 (gnu.org)"
                  : "Read full GNU GPL v3.0 (gnu.org)"}
              </button>
            )}
          </div>
          <Button variant="primary" onClick={onClose}>
            {t.modal.close}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-bold tracking-tight text-fg-primary">{current.title}</h3>
          <p className="mt-1 text-xs text-fg-secondary">{current.shortDesc}</p>
        </div>

        {current.sections.map((sec) => (
          <div
            key={sec.heading}
            className="space-y-2 rounded-xl border border-border-subtle bg-surface-subtle/50 p-4"
          >
            <h4 className="text-[13px] font-semibold text-fg-primary">{sec.heading}</h4>

            {sec.paragraphs?.map((p) => (
              <p key={p} className="text-xs leading-relaxed text-fg-secondary">
                {p}
              </p>
            ))}

            {sec.bullets && (
              <ul className="space-y-1.5 pl-1">
                {sec.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-xs leading-relaxed text-fg-secondary">
                    <span
                      className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-solid"
                      aria-hidden="true"
                    />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </Dialog>
  );
}
