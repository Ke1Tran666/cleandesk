import { useState } from "react";
import { Check, Coffee, Copy } from "lucide-react";
import type { SiteContent } from "../data/content";

interface SupportSectionProps {
  content: SiteContent["support"];
}

export function SupportSection({ content }: SupportSectionProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, account: string) => {
    try {
      await navigator.clipboard.writeText(account);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section id="support" className="scroll-mt-20 py-14 sm:py-24">
      <div className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold tracking-widest text-accent-fg uppercase">
            <Coffee className="h-4 w-4" />
            <span>{content.eyebrow}</span>
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {content.title}
          </h2>
          <p className="mt-3 text-sm text-fg-secondary sm:mt-4 sm:text-base">{content.subtitle}</p>
        </div>

        <div className="mt-8 grid gap-5 sm:mt-10 sm:grid-cols-2 sm:gap-6">
          {content.cards.map((card) => {
            const isCopied = copiedId === card.id;
            return (
              <div
                key={card.id}
                className="glass-card flex min-w-0 flex-col items-center rounded-2xl p-5 text-center sm:rounded-3xl sm:p-6"
              >
                <div className="text-base font-bold text-fg-primary">{card.title}</div>
                <div className="mt-0.5 text-xs font-medium text-fg-muted">
                  {card.subtitle}
                </div>

                <div className="mt-4 max-w-full overflow-hidden rounded-2xl border border-border-default bg-white p-2 shadow-sm sm:mt-5">
                  <img
                    src={card.qrImage}
                    alt={card.qrAlt}
                    className="h-48 w-48 max-w-full rounded-xl object-contain sm:h-56 sm:w-56"
                    loading="lazy"
                  />
                </div>

                <div className="mt-4 w-full rounded-xl border border-border-subtle bg-surface-subtle px-3 py-3 sm:mt-5 sm:px-4">
                  <div className="break-all font-mono text-xs font-bold text-fg-primary sm:text-sm">
                    {card.account}
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-fg-muted">
                    {card.owner}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleCopy(card.id, card.account)}
                  className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border-default bg-surface-elevated px-4 py-2.5 text-xs font-semibold text-fg-primary transition-colors hover:bg-surface-hover"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-safe-fg" />
                      <span className="text-safe-fg">{content.copiedBtn}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-fg-muted" />
                      <span>{content.copyBtn}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
