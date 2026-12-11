import { useEffect } from "react";
import { BookOpen, ExternalLink, FileText, Scale, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { policyDocuments, type PolicyTab } from "@/i18n/policies";
import { type Lang, translations } from "@/i18n/translations";

interface PolicyModalProps {
  activePolicy: PolicyTab;
  onSelectPolicy: (tab: PolicyTab) => void;
  onClose: () => void;
  lang: Lang;
  isLight: boolean;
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
  isLight,
}: PolicyModalProps) {
  const docs = policyDocuments[lang];
  const current = docs[activePolicy];
  const t = translations[lang];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="policy-modal-title"
        className={`flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isLight
            ? "border-slate-200 bg-white text-slate-900"
            : "border-slate-700/80 bg-slate-900 text-slate-100"
        }`}
      >
        <div
          className={`flex items-start justify-between gap-4 border-b px-6 py-4 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h2 id="policy-modal-title" className="text-base font-bold">
                {t.settings.policiesTitle}
              </h2>
              <p className={`text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
                {current.updatedAt}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className={`rounded-lg p-1.5 transition-colors ${
              isLight
                ? "text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                : "text-slate-400 hover:bg-slate-800 hover:text-slate-100"
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div
          className={`flex flex-wrap gap-2 border-b px-6 py-3 ${
            isLight ? "border-slate-200 bg-slate-50/70" : "border-slate-800 bg-slate-950/40"
          }`}
        >
          {(["privacy", "safety", "license", "third_party"] as PolicyTab[]).map((tab) => {
            const Icon = TAB_ICONS[tab];
            const active = tab === activePolicy;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => onSelectPolicy(tab)}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/35"
                    : isLight
                    ? "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
                    : "text-slate-400 hover:bg-slate-800/80 hover:text-slate-100"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {docs[tab].title}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          <div>
            <h3 className="text-lg font-bold tracking-tight">{current.title}</h3>
            <p className={`mt-1 text-xs ${isLight ? "text-slate-600" : "text-slate-400"}`}>
              {current.shortDesc}
            </p>
          </div>

          {current.sections.map((sec) => (
            <div
              key={sec.heading}
              className={`space-y-2.5 rounded-xl border p-4 ${
                isLight
                  ? "border-slate-200 bg-slate-50/60"
                  : "border-slate-800/80 bg-slate-950/40"
              }`}
            >
              <h4 className="text-sm font-semibold">{sec.heading}</h4>

              {sec.paragraphs?.map((p) => (
                <p
                  key={p}
                  className={`text-xs leading-relaxed ${
                    isLight ? "text-slate-600" : "text-slate-300"
                  }`}
                >
                  {p}
                </p>
              ))}

              {sec.bullets && (
                <ul className="space-y-1.5 pl-1">
                  {sec.bullets.map((b) => (
                    <li
                      key={b}
                      className={`flex items-start gap-2 text-xs leading-relaxed ${
                        isLight ? "text-slate-600" : "text-slate-300"
                      }`}
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>

        <div
          className={`flex items-center justify-between gap-2 border-t px-6 py-3.5 ${
            isLight ? "border-slate-200" : "border-slate-800"
          }`}
        >
          <div>
            {activePolicy === "license" && (
              <button
                type="button"
                onClick={() => void openUrl("https://www.gnu.org/licenses/gpl-3.0.html")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-500 hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                {lang === "vi" ? "Đọc toàn văn GNU GPL v3.0 (gnu.org)" : "Read full GNU GPL v3.0 (gnu.org)"}
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            {t.modal.close}
          </button>
        </div>
      </div>
    </div>
  );
}
