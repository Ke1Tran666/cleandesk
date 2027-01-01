import { ArrowRight, Download, Github, Sparkles } from "lucide-react";
import type { SiteContent } from "../data/content";
import { GITHUB_REPO, type DetectedOS } from "../hooks/useLatestRelease";

interface HeroSectionProps {
  content: SiteContent["hero"];
  os: DetectedOS;
  version: string;
  primaryDownloadUrl: string;
  winInstallerSize: string | null;
}

export function HeroSection({
  content,
  os,
  version,
  primaryDownloadUrl,
  winInstallerSize,
}: HeroSectionProps) {
  return (
    <section className="relative overflow-hidden pt-10 pb-14 sm:pt-20 sm:pb-28">
      {/* Subtle architectural grid behind hero */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-grid-pattern opacity-45 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_18%,#000_25%,transparent_100%)]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          {/* Version Pill */}
          <a
            href="#roadmap"
            className="inline-flex max-w-full flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-2xl border border-accent-border bg-accent-soft px-3 py-1.5 text-center text-[11px] font-semibold text-accent-fg transition-colors hover:brightness-110 sm:rounded-full sm:px-3.5 sm:text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span>
              {content.pillPrefix} <span className="font-mono">{version}</span>
            </span>
            <span className="hidden opacity-50 sm:inline">·</span>
            <span className="text-fg-secondary">{content.pillSuffix}</span>
          </a>

          {/* Headline */}
          <h1 className="mt-5 text-3xl leading-[1.15] font-extrabold tracking-tight text-fg-primary sm:mt-6 sm:text-5xl lg:text-6xl lg:leading-[1.1]">
            {content.headlineLine1}
            <br />
            <span className="text-brand-gradient">{content.headlineHighlight}</span>
          </h1>

          {/* Subtitle */}
          <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-fg-secondary sm:mt-6 sm:text-lg">
            {content.subtitle}
          </p>

          {/* CTA Buttons */}
          <div className="mt-7 flex flex-col items-stretch justify-center gap-2.5 sm:mt-8 sm:flex-row sm:items-center sm:gap-3">
            <a
              href={primaryDownloadUrl}
              target={primaryDownloadUrl.startsWith("http") ? "_blank" : undefined}
              rel={primaryDownloadUrl.startsWith("http") ? "noreferrer" : undefined}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-6 py-3.5 text-sm font-semibold text-white cta-glow transition-all hover:-translate-y-0.5 sm:w-auto"
            >
              <Download className="h-4 w-4" />
              <span>{content.downloadFor[os]}</span>
              <span className="rounded-md bg-white/15 px-1.5 py-0.5 font-mono text-xs">
                {version}
              </span>
            </a>

            <a
              href="#download"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border-default bg-surface-card px-5 py-3.5 text-sm font-semibold text-fg-primary transition-colors hover:bg-surface-hover sm:w-auto"
            >
              <span>{content.allPlatforms}</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <a
              href={`https://github.com/${GITHUB_REPO}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle px-5 py-3.5 text-sm font-medium text-fg-secondary transition-colors hover:border-border-default hover:text-fg-primary sm:w-auto"
            >
              <Github className="h-4 w-4" />
              <span>{content.viewSource}</span>
            </a>
          </div>
        </div>

        {/* Trust Metrics Strip */}
        <div className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-2.5 sm:mt-12 sm:grid-cols-4 sm:gap-3">
          {content.trustMetrics.map((metric, idx) => (
            <div
              key={metric.label}
              className="glass-card min-w-0 rounded-2xl px-3 py-3 text-center sm:px-4 sm:py-3.5"
            >
              <div className="font-mono text-sm font-bold text-fg-primary sm:text-lg">
                {idx === 0 && winInstallerSize ? winInstallerSize : metric.value}
              </div>
              <div className="mt-0.5 text-[11px] text-fg-muted sm:text-xs">{metric.label}</div>
            </div>
          ))}
        </div>

        {/* Hero Desktop App Preview */}
        <div className="mx-auto mt-10 max-w-5xl sm:mt-12">
          <div className="window-frame overflow-hidden rounded-xl border border-border-default bg-surface-elevated sm:rounded-2xl">
            {/* Native-style window chrome */}
            <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface-canvas/90 px-3 py-2 sm:px-4 sm:py-2.5">
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-500/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/80" />
              </div>
              <div className="min-w-0 truncate font-mono text-[11px] text-fg-muted sm:text-xs">
                {content.windowCaption}
              </div>
              <div className="hidden w-12 shrink-0 sm:block" />
            </div>

            <div className="bg-surface-page">
              <img
                src="./images/dashboard.png"
                alt={content.windowCaption}
                className="block h-auto w-full object-cover"
                loading="eager"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
