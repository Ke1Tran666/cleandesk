import {
  AlertTriangle,
  Eye,
  Lock,
  ShieldCheck,
  Trash2,
  WifiOff,
} from "lucide-react";
import type { SiteContent } from "../data/content";

interface SafetySectionProps {
  content: SiteContent["safety"];
}

const PILLAR_ICONS = [Trash2, Eye, Lock, WifiOff];

export function SafetySection({ content }: SafetySectionProps) {
  return (
    <section id="safety" className="scroll-mt-20 py-14 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-safe-fg uppercase">
            <ShieldCheck className="h-4 w-4" />
            <span>{content.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {content.title}
          </h2>
          <p className="mt-3 text-sm text-fg-secondary sm:mt-4 sm:text-base">{content.subtitle}</p>
        </div>

        {/* 3-Tier Risk Classification Banner */}
        <div className="glass-card mt-8 rounded-2xl p-4 sm:mt-10 sm:rounded-3xl sm:p-8">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 sm:mb-5">
            <h3 className="text-base font-bold text-fg-primary sm:text-lg">
              {content.riskTitle}
            </h3>
            <span className="hidden font-mono text-xs text-fg-muted sm:inline">
              crates/cleaner-core/src/safety.rs
            </span>
          </div>

          <div className="grid gap-3 sm:gap-4 md:grid-cols-3">
            {content.riskLevels.map((tier) => {
              const badgeStyles =
                tier.level === "safe"
                  ? "border-safe-border bg-safe-soft text-safe-fg"
                  : tier.level === "review"
                    ? "border-review-border bg-review-soft text-review-fg"
                    : "border-caution-border bg-caution-soft text-caution-fg";

              return (
                <div
                  key={tier.level}
                  className="min-w-0 rounded-2xl border border-border-subtle bg-surface-subtle p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${badgeStyles}`}
                    >
                      {tier.level === "safe" ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      {tier.label}
                    </span>
                    <span className="text-[11px] font-medium text-fg-muted">
                      {tier.defaultState}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-fg-secondary">
                    {tier.examples}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4 Core Safety Pillars */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {content.pillars.map((pillar, index) => {
            const Icon = PILLAR_ICONS[index] ?? ShieldCheck;
            return (
              <div
                key={pillar.title}
                className="glass-card rounded-2xl p-6 transition-colors hover:border-border-default"
              >
                <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-safe-border bg-safe-soft text-safe-fg">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-bold text-fg-primary">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-fg-secondary">
                  {pillar.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
