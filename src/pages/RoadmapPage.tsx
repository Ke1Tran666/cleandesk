import { useState } from "react";
import {
  ArrowUpRight,
  Bell,
  Box,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCode2,
  Globe,
  PackageCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { PageHeader } from "@/components/patterns/PageShell";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { translations } from "@/i18n/translations";
import { useCleanerStore } from "@/stores/useCleanerStore";

export function RoadmapPage() {
  const language = useCleanerStore((s) => s.config.language);
  const t = translations[language];
  const [showAllReleases, setShowAllReleases] = useState(false);

  const visibleReleases = showAllReleases
    ? t.roadmap.shippedReleases
    : t.roadmap.shippedReleases.slice(0, 1);
  const hiddenReleaseCount = Math.max(0, t.roadmap.shippedReleases.length - 1);

  const v02Cards = [
    {
      icon: Box,
      title: t.roadmap.v02DockerTitle,
      desc: t.roadmap.v02DockerDesc,
      badge: "v0.2.0",
      iconClass: "border-info-border bg-info-soft text-info-fg",
    },
    {
      icon: Wrench,
      title: t.roadmap.v02RepairTitle,
      desc: t.roadmap.v02RepairDesc,
      badge: "v0.2.0",
      iconClass: "border-accent-border bg-accent-soft text-accent-fg",
    },
    {
      icon: Globe,
      title: t.roadmap.v02BrowserTitle,
      desc: t.roadmap.v02BrowserDesc,
      badge: "v0.2.0",
      iconClass: "border-violet-border bg-violet-soft text-violet-fg",
    },
    {
      icon: Bell,
      title: t.roadmap.v02TrayTitle,
      desc: t.roadmap.v02TrayDesc,
      badge: "v0.2.0",
      iconClass: "border-risk-review-border bg-risk-review-soft text-risk-review-fg",
    },
  ];

  const v03Cards = [
    {
      icon: Terminal,
      title: t.roadmap.v03CliTitle,
      desc: t.roadmap.v03CliDesc,
      badge: "v0.3.0",
      iconClass: "border-accent-border bg-accent-soft text-accent-fg",
    },
    {
      icon: FileCode2,
      title: t.roadmap.v03RulesTitle,
      desc: t.roadmap.v03RulesDesc,
      badge: "v0.3.0",
      iconClass: "border-violet-border bg-violet-soft text-violet-fg",
    },
    {
      icon: PackageCheck,
      title: t.roadmap.v03DistTitle,
      desc: t.roadmap.v03DistDesc,
      badge: "v0.3.0",
      iconClass: "border-risk-danger-border bg-risk-danger-soft text-risk-danger-fg",
    },
  ];

  return (
    <div className="space-y-5 pb-4">
      <PageHeader title={t.roadmap.title} subtitle={t.roadmap.subtitle} />

      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-accent-fg">
          {t.roadmap.sectionV02}
        </h3>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {v02Cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-border-subtle bg-surface-card p-4.5 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${card.iconClass}`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <Badge tone="accent" mono>
                    {card.badge}
                  </Badge>
                </div>
                <h4 className="mt-3.5 text-sm font-semibold text-fg-primary">{card.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-2.5">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
          {t.roadmap.sectionV03}
        </h3>
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {v03Cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-xl border border-border-subtle bg-surface-card p-4.5 shadow-card"
              >
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={`flex h-9 w-9 items-center justify-center rounded-lg border ${card.iconClass}`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <Badge tone="neutral" mono>
                    {card.badge}
                  </Badge>
                </div>
                <h4 className="mt-3.5 text-sm font-semibold text-fg-primary">{card.title}</h4>
                <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
            {t.roadmap.sectionShipped}
          </h3>
          {hiddenReleaseCount > 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAllReleases((prev) => !prev)}
            >
              {showAllReleases ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.roadmap.collapseReleases}
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.roadmap.showAllReleases} ({hiddenReleaseCount} {t.roadmap.olderReleasesSuffix})
                </>
              )}
            </Button>
          )}
        </div>

        <div className="space-y-3.5">
          {visibleReleases.map((release) => (
            <div
              key={release.version}
              className="rounded-xl border border-border-subtle bg-surface-card p-4.5 shadow-card"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3">
                <div className="flex items-center gap-2">
                  <Badge tone={release.isLatest ? "accent" : "neutral"} mono>
                    {release.version}
                  </Badge>
                  {release.isLatest && (
                    <Badge tone="safe">{t.roadmap.releaseLatestBadge}</Badge>
                  )}
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs tabular-nums text-fg-muted">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {release.date}
                </span>
              </div>

              <ul className="mt-3 space-y-2.5">
                {release.items.map((item) => {
                  const isFeat = item.kind === "feat";
                  const isImproved = item.kind === "improved";
                  const badgeTone = isFeat ? "safe" : isImproved ? "info" : "review";
                  const badgeLabel = isFeat
                    ? t.roadmap.kindFeat
                    : isImproved
                    ? t.roadmap.kindImproved
                    : t.roadmap.kindFix;
                  const Icon = isFeat
                    ? CheckCircle2
                    : isImproved
                    ? ArrowUpRight
                    : Wrench;
                  const iconColor = isFeat
                    ? "text-safe-fg"
                    : isImproved
                    ? "text-info-fg"
                    : "text-risk-review-fg";

                  return (
                    <li
                      key={`${release.version}-${item.text}`}
                      className="flex items-start gap-2.5 text-[13px] leading-relaxed text-fg-primary"
                    >
                      <Icon
                        className={`mt-0.5 h-4 w-4 shrink-0 ${iconColor}`}
                        aria-hidden="true"
                      />
                      <Badge
                        tone={badgeTone}
                        className="mt-0.5 shrink-0 px-2 py-0.5 text-[11px]"
                      >
                        {badgeLabel}
                      </Badge>
                      <span className="min-w-0 flex-1">{item.text}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
