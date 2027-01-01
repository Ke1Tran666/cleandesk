import { useState } from "react";
import {
  CheckCircle2,
  HardDrive,
  Layers,
  PackageX,
  Sparkles,
  X,
  ZoomIn,
} from "lucide-react";
import type { SiteContent } from "../data/content";

interface FeaturesShowcaseProps {
  content: SiteContent["features"];
}

const PILLAR_ICONS = {
  cleaner: Sparkles,
  uninstaller: PackageX,
  analyzer: Layers,
  health: HardDrive,
} as const;

export function FeaturesShowcase({ content }: FeaturesShowcaseProps) {
  const [activeId, setActiveId] = useState(content.pillars[0].id);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  const active = content.pillars.find((p) => p.id === activeId) ?? content.pillars[0];

  return (
    <section id="features" className="scroll-mt-20 py-14 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {/* Header */}
        <div className="mx-auto max-w-2xl text-center">
          <div className="text-xs font-bold tracking-widest text-accent-fg uppercase">
            {content.eyebrow}
          </div>
          <h2 className="mt-3 text-2xl font-bold tracking-tight text-fg-primary sm:text-4xl">
            {content.title}
          </h2>
          <p className="mt-3 text-sm text-fg-secondary sm:mt-4 sm:text-base">{content.subtitle}</p>
        </div>

        {/* Interactive Feature Tabs */}
        <div
          role="tablist"
          aria-label="CleanDesk Features"
          className="mt-8 grid grid-cols-2 gap-2 sm:mt-10 sm:flex sm:flex-wrap sm:justify-center"
        >
          {content.pillars.map((pillar) => {
            const Icon =
              PILLAR_ICONS[pillar.id as keyof typeof PILLAR_ICONS] ?? Sparkles;
            const isActive = pillar.id === active.id;
            return (
              <button
                key={pillar.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveId(pillar.id)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-center text-xs font-semibold transition-all sm:gap-2 sm:px-4 sm:text-sm ${
                  isActive
                    ? "border-accent-border bg-brand-gradient text-white cta-glow"
                    : "border-border-subtle bg-surface-card text-fg-secondary hover:border-border-default hover:text-fg-primary"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{pillar.tabLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Active Feature Showcase Card */}
        <div className="glass-card mt-6 overflow-hidden rounded-2xl p-4 sm:mt-8 sm:rounded-3xl sm:p-8 lg:p-10">
          <div className="grid grid-cols-1 items-center gap-6 sm:gap-8 lg:grid-cols-12">
            {/* Details */}
            <div className="min-w-0 lg:col-span-5">
              <span className="inline-flex max-w-full items-center rounded-full border border-accent-border bg-accent-soft px-3 py-1 font-mono text-[11px] font-medium text-accent-fg sm:text-xs">
                {active.badge}
              </span>

              <h3 className="mt-3.5 text-xl font-bold tracking-tight text-fg-primary sm:mt-4 sm:text-2xl">
                {active.title}
              </h3>

              <p className="mt-2.5 text-sm leading-relaxed text-fg-secondary sm:mt-3">
                {active.description}
              </p>

              <ul className="mt-5 space-y-3.5 sm:mt-6 sm:space-y-4">
                {active.highlights.map((item) => (
                  <li key={item.label} className="flex items-start gap-2.5 sm:gap-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-safe-fg" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-fg-primary">
                        {item.label}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-fg-secondary">
                        {item.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="mt-5 flex flex-wrap gap-1.5 sm:mt-6 sm:gap-2">
                {active.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-lg border border-border-subtle bg-surface-subtle px-2.5 py-1 font-mono text-[11px] text-fg-muted sm:text-xs"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            {/* Screenshot Preview */}
            <div className="min-w-0 lg:col-span-7">
              <button
                type="button"
                onClick={() =>
                  setLightbox({ src: active.screenshot, alt: active.screenshotAlt })
                }
                className="group relative block w-full overflow-hidden rounded-xl border border-border-default bg-surface-page text-left window-frame transition-transform duration-200 hover:scale-[1.01] sm:rounded-2xl"
                aria-label={content.zoomHint}
              >
                <img
                  src={active.screenshot}
                  alt={active.screenshotAlt}
                  className="block h-auto w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute right-2 bottom-2 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/75 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md transition-opacity group-hover:bg-black/90 sm:right-3 sm:bottom-3 sm:px-3 sm:py-1.5 sm:text-xs">
                  <ZoomIn className="h-3.5 w-3.5 shrink-0" />
                  <span>{content.zoomHint}</span>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Basic vs Advanced Views Matrix */}
        <div className="mt-14">
          <div className="text-center">
            <h3 className="text-xl font-bold text-fg-primary sm:text-2xl">
              {content.viewsHeading}
            </h3>
            <p className="mt-2 text-sm text-fg-secondary">{content.viewsSubheading}</p>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {content.views.map((view) => (
              <div
                key={view.name}
                className="glass-card flex flex-col justify-between rounded-2xl p-4 transition-colors hover:border-border-default"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-fg-primary">
                      {view.name}
                    </h4>
                    <span
                      className={`shrink-0 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium ${
                        view.mode === "Advanced"
                          ? "border-accent-border bg-accent-soft text-accent-fg"
                          : "border-safe-border bg-safe-soft text-safe-fg"
                      }`}
                    >
                      {view.mode}
                    </span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-fg-secondary">
                    {view.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 backdrop-blur-sm sm:p-4"
        >
          <div
            className="relative max-h-[92vh] w-full max-w-6xl overflow-hidden rounded-xl border border-white/15 bg-surface-elevated shadow-2xl sm:w-auto sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightbox(null)}
              className="absolute top-2.5 right-2.5 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-black sm:top-3 sm:right-3"
              aria-label="Close preview"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={lightbox.src}
              alt={lightbox.alt}
              className="max-h-[88vh] w-full object-contain sm:max-h-[90vh] sm:w-auto"
            />
          </div>
        </div>
      )}
    </section>
  );
}
