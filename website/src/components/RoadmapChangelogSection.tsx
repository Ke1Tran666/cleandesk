import { useState } from "react";
import { CheckCircle2, Compass, History, Rocket } from "lucide-react";
import type { SiteContent } from "../data/content";

interface RoadmapChangelogSectionProps {
  content: SiteContent["roadmap"];
}

export function RoadmapChangelogSection({ content }: RoadmapChangelogSectionProps) {
  const [tab, setTab] = useState<"changelog" | "roadmap">("changelog");

  return (
    <section id="roadmap" className="scroll-mt-20 py-14 sm:py-24">
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <div className="text-xs font-bold tracking-widest text-accent-fg uppercase">
            {content.eyebrow}
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {content.title}
          </h2>
          <p className="mt-3 text-sm text-fg-secondary sm:mt-4 sm:text-base">{content.subtitle}</p>

          {/* Toggle Pills */}
          <div className="mx-auto mt-7 grid w-full max-w-sm grid-cols-2 rounded-xl border border-border-default bg-surface-card p-1 sm:mt-8 sm:inline-flex sm:w-auto sm:max-w-none">
            <button
              type="button"
              onClick={() => setTab("changelog")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                tab === "changelog"
                  ? "bg-brand-gradient text-white shadow-sm"
                  : "text-fg-secondary hover:text-fg-primary"
              }`}
            >
              <History className="h-4 w-4 shrink-0" />
              <span className="truncate">{content.tabChangelog}</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("roadmap")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                tab === "roadmap"
                  ? "bg-brand-gradient text-white shadow-sm"
                  : "text-fg-secondary hover:text-fg-primary"
              }`}
            >
              <Compass className="h-4 w-4 shrink-0" />
              <span className="truncate">{content.tabRoadmap}</span>
            </button>
          </div>
        </div>

        {/* Content */}
        {tab === "changelog" ? (
          <div className="mt-8 space-y-4 sm:mt-10">
            {content.releases.map((rel) => (
              <div
                key={rel.version}
                className="glass-card min-w-0 rounded-2xl p-4 transition-colors hover:border-border-default sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg border border-accent-border bg-accent-soft px-2.5 py-1 font-mono text-sm font-bold text-accent-fg">
                      {rel.version}
                    </span>
                    {rel.badge && (
                      <span className="rounded-full border border-safe-border bg-safe-soft px-2.5 py-0.5 text-xs font-semibold text-safe-fg">
                        {rel.badge}
                      </span>
                    )}
                  </div>
                  <span className="font-mono text-xs text-fg-muted">{rel.date}</span>
                </div>

                <h3 className="mt-3 text-base font-bold text-fg-primary">
                  {rel.summary}
                </h3>

                <ul className="mt-3 space-y-2">
                  {rel.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-fg-secondary"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe-fg" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            {content.milestones.map((ms) => (
              <div
                key={ms.version}
                className="glass-card flex flex-col rounded-2xl p-6"
              >
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-accent-border bg-accent-soft text-accent-fg">
                    <Rocket className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-sm font-bold text-accent-fg">
                    {ms.version}
                  </span>
                </div>

                <h3 className="mt-4 text-lg font-bold text-fg-primary">
                  {ms.title}
                </h3>

                <ul className="mt-4 space-y-3">
                  {ms.items.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-sm leading-relaxed text-fg-secondary"
                    >
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-fg" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
