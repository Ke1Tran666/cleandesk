import {
  Bell,
  Box,
  CheckCircle2,
  FileCode2,
  Globe,
  PackageCheck,
  Terminal,
  Wrench,
} from "lucide-react";
import { translations } from "@/i18n/translations";
import { useCleanerStore } from "@/stores/useCleanerStore";

export function RoadmapPage() {
  const { config } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

  const v02Cards = [
    {
      icon: Box,
      title: t.roadmap.v02DockerTitle,
      desc: t.roadmap.v02DockerDesc,
      badge: "v0.2.0",
      color: "bg-sky-500/15 text-sky-400",
    },
    {
      icon: Wrench,
      title: t.roadmap.v02RepairTitle,
      desc: t.roadmap.v02RepairDesc,
      badge: "v0.2.0",
      color: "bg-emerald-500/15 text-emerald-500",
    },
    {
      icon: Globe,
      title: t.roadmap.v02BrowserTitle,
      desc: t.roadmap.v02BrowserDesc,
      badge: "v0.2.0",
      color: "bg-violet-500/15 text-violet-400",
    },
    {
      icon: Bell,
      title: t.roadmap.v02TrayTitle,
      desc: t.roadmap.v02TrayDesc,
      badge: "v0.2.0",
      color: "bg-amber-500/15 text-amber-500",
    },
  ];

  const v03Cards = [
    {
      icon: Terminal,
      title: t.roadmap.v03CliTitle,
      desc: t.roadmap.v03CliDesc,
      badge: "v0.3.0",
      color: "bg-teal-500/15 text-teal-400",
    },
    {
      icon: FileCode2,
      title: t.roadmap.v03RulesTitle,
      desc: t.roadmap.v03RulesDesc,
      badge: "v0.3.0",
      color: "bg-indigo-500/15 text-indigo-400",
    },
    {
      icon: PackageCheck,
      title: t.roadmap.v03DistTitle,
      desc: t.roadmap.v03DistDesc,
      badge: "v0.3.0",
      color: "bg-rose-500/15 text-rose-400",
    },
  ];

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t.roadmap.title}</h2>
        <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
          {t.roadmap.subtitle}
        </p>
      </div>

      {/* Upcoming v0.2.0 */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-500">
            {t.roadmap.sectionV02}
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {v02Cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className={`rounded-2xl border p-5 ${cardClass}`}>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500 ring-1 ring-emerald-500/30">
                    {card.badge}
                  </span>
                </div>
                <h4 className="mt-4 text-sm font-bold">{card.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Future v0.3.0 */}
      <section className="space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {t.roadmap.sectionV03}
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {v03Cards.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className={`rounded-2xl border p-5 ${cardClass}`}>
                <div className="flex items-center justify-between">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${card.color}`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                    {card.badge}
                  </span>
                </div>
                <h4 className="mt-4 text-sm font-bold">{card.title}</h4>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Shipped v0.1.0 summary */}
      <section className={`space-y-3 rounded-2xl border p-5 ${cardClass}`}>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
          {t.roadmap.sectionShipped}
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {t.roadmap.shippedItems.map((item) => (
            <div key={item} className="flex items-center gap-2 text-xs">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span className={isLight ? "text-slate-700" : "text-slate-300"}>{item}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
