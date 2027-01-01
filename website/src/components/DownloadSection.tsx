import { useState } from "react";
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Info,
  Laptop,
  Monitor,
  Terminal,
} from "lucide-react";
import type { SiteContent } from "../data/content";
import {
  formatFileSize,
  type DetectedOS,
  type ReleaseInfo,
} from "../hooks/useLatestRelease";

interface DownloadSectionProps {
  content: SiteContent["download"];
  os: DetectedOS;
  release: ReleaseInfo;
}

const OS_ICONS = {
  windows: Monitor,
  macos: Laptop,
  linux: Terminal,
} as const;

const BUILD_COMMANDS = `git clone https://github.com/Ke1Tran666/cleandesk.git
cd cleandesk
pnpm install
pnpm tauri build`;

export function DownloadSection({ content, os, release }: DownloadSectionProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const getCardAssets = (id: "windows" | "macos" | "linux") => {
    if (id === "windows") {
      return {
        primaryUrl: release.assets.winExe?.url || release.releaseUrl,
        primarySize: formatFileSize(release.assets.winExe?.size),
        secondaryUrl: release.assets.winMsi?.url || release.releaseUrl,
        secondarySize: formatFileSize(release.assets.winMsi?.size),
      };
    }
    if (id === "macos") {
      return {
        primaryUrl: release.assets.macArm?.url || release.releaseUrl,
        primarySize: formatFileSize(release.assets.macArm?.size),
        secondaryUrl: release.assets.macIntel?.url || release.releaseUrl,
        secondarySize: formatFileSize(release.assets.macIntel?.size),
      };
    }
    return {
      primaryUrl: release.assets.linuxDeb?.url || release.releaseUrl,
      primarySize: formatFileSize(release.assets.linuxDeb?.size),
      secondaryUrl: release.assets.linuxAppImage?.url || release.releaseUrl,
      secondarySize: formatFileSize(release.assets.linuxAppImage?.size),
    };
  };

  const handleCopyBuild = async () => {
    try {
      await navigator.clipboard.writeText(BUILD_COMMANDS);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <section id="download" className="scroll-mt-20 py-14 sm:py-24">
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

        {/* OS Download Cards */}
        <div className="mt-8 grid gap-4 sm:mt-10 sm:gap-5 lg:grid-cols-3">
          {content.osCards.map((card) => {
            const Icon = OS_ICONS[card.id];
            const isDetected = card.id === os;
            const cardAssets = getCardAssets(card.id);

            return (
              <div
                key={card.id}
                className={`glass-card relative flex min-w-0 flex-col justify-between rounded-2xl p-5 transition-all sm:rounded-3xl sm:p-6 ${
                  isDetected
                    ? "border-accent-border ring-1 ring-accent-border"
                    : "hover:border-border-default"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-border-default bg-surface-subtle text-fg-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    {isDetected && (
                      <span className="rounded-full border border-accent-border bg-accent-soft px-2.5 py-1 text-[11px] font-semibold text-accent-fg">
                        {content.recommended}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex items-baseline justify-between gap-2">
                    <h3 className="text-xl font-bold text-fg-primary">{card.name}</h3>
                    <span className="font-mono text-xs text-fg-muted">
                      {release.version}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-fg-secondary">{card.requirement}</p>

                  {/* Primary & Secondary Downloads */}
                  <div className="mt-5 space-y-2.5 sm:mt-6">
                    <a
                      href={cardAssets.primaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className={`flex w-full items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-xs font-semibold transition-all sm:px-4 sm:text-sm ${
                        isDetected
                          ? "bg-brand-gradient text-white cta-glow hover:brightness-105"
                          : "border border-border-default bg-surface-elevated text-fg-primary hover:bg-surface-hover"
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-left">
                        <Download className="h-4 w-4 shrink-0" />
                        <span className="break-words">{card.primaryLabel}</span>
                      </span>
                      <span
                        className={`shrink-0 font-mono text-xs ${
                          isDetected ? "text-white/85" : "text-fg-muted"
                        }`}
                      >
                        {cardAssets.primarySize ?? card.primarySize}
                      </span>
                    </a>

                    <a
                      href={cardAssets.secondaryUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs font-medium text-fg-primary transition-colors hover:border-border-default hover:bg-surface-hover sm:px-4"
                    >
                      <span className="inline-flex min-w-0 items-center gap-2 text-left">
                        <Download className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                        <span className="break-words">{card.secondaryLabel}</span>
                      </span>
                      <span className="shrink-0 font-mono text-fg-muted">
                        {cardAssets.secondarySize ?? card.secondarySize}
                      </span>
                    </a>
                  </div>
                </div>

                {card.extraNote && (
                  <p className="mt-5 border-t border-border-subtle pt-4 text-xs leading-relaxed text-fg-muted">
                    {card.extraNote}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* All Releases Link */}
        <div className="mt-6 text-center">
          <a
            href={release.releaseUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-accent-fg transition-opacity hover:opacity-80"
          >
            <span>{content.latestReleaseLink}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Collapsible Installation & Permission Notes */}
        <div className="glass-card mt-8 overflow-hidden rounded-2xl">
          <button
            type="button"
            onClick={() => setNotesOpen((prev) => !prev)}
            aria-expanded={notesOpen}
            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-hover"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-fg-primary">
              <Info className="h-4 w-4 shrink-0 text-info-fg" />
              <span>{content.notesTitle}</span>
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-fg-muted transition-transform duration-200 ${
                notesOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {notesOpen && (
            <div className="grid gap-4 border-t border-border-subtle px-5 py-5 md:grid-cols-3">
              {content.notes.map((group) => (
                <div key={group.os}>
                  <div className="font-mono text-xs font-bold text-fg-primary uppercase">
                    {group.os}
                  </div>
                  <ul className="mt-2 space-y-2 text-xs leading-relaxed text-fg-secondary">
                    {group.items.map((item) => (
                      <li key={item} className="flex gap-2">
                        <span className="text-accent-fg">•</span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Build from Source Box */}
        <div className="glass-card mt-6 flex min-w-0 flex-col justify-between gap-4 rounded-2xl p-4 sm:gap-5 sm:p-6 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-fg-primary">
              {content.buildSourceTitle}
            </h3>
            <p className="mt-1 text-xs text-fg-secondary">
              {content.buildSourceSubtitle}
            </p>
          </div>

          <div className="relative w-full min-w-0 flex-1 lg:max-w-xl">
            <pre className="w-full max-w-full overflow-x-auto rounded-xl border border-border-default bg-[#0b0d14] px-3.5 py-3 pr-12 font-mono text-[11px] leading-relaxed text-slate-200 sm:px-4 sm:py-3.5 sm:text-xs">
              <code>{BUILD_COMMANDS}</code>
            </pre>
            <button
              type="button"
              onClick={handleCopyBuild}
              aria-label="Copy build commands"
              className="absolute top-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
            >
              {copiedCmd ? (
                <Check className="h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
