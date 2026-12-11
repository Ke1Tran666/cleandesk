import { useState } from "react";
import {
  Activity,
  ChevronDown,
  CopyCheck,
  Cpu,
  HardDrive,
  Languages,
  Moon,
  PieChart,
  Radar,
  Rocket,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { translations } from "@/i18n/translations";
import { type NavTab, useCleanerStore } from "@/stores/useCleanerStore";

interface NavItem {
  id: NavTab;
  label: string;
  icon: typeof HardDrive;
}

interface NavGroup {
  key: string;
  title: string;
  items: NavItem[];
}

export function Sidebar() {
  const { activeTab, setActiveTab, config, saveAppConfig, platform } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";

  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups: NavGroup[] = [
    {
      key: "cleanup",
      title: t.nav.groupCleanup,
      items: [
        { id: "full_scan", label: t.nav.fullScan, icon: Radar },
        { id: "smart", label: t.nav.smart, icon: Sparkles },
        { id: "dev_ai", label: t.nav.devAi, icon: Cpu },
        { id: "duplicates", label: t.nav.duplicates, icon: CopyCheck },
      ],
    },
    {
      key: "storage",
      title: t.nav.groupStorage,
      items: [
        { id: "analyzer", label: t.nav.analyzer, icon: PieChart },
        { id: "health", label: t.nav.health, icon: Activity },
      ],
    },
    {
      key: "system",
      title: t.nav.groupSystem,
      items: [
        { id: "roadmap", label: t.nav.roadmap, icon: Rocket },
        { id: "settings", label: t.nav.settings, icon: Settings },
      ],
    },
  ];

  const toggleGroup = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleLanguage = () => {
    void saveAppConfig({
      ...config,
      language: config.language === "vi" ? "en" : "vi",
    });
  };

  const toggleTheme = () => {
    void saveAppConfig({
      ...config,
      theme: config.theme === "dark" ? "light" : "dark",
    });
  };

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setActiveTab(item.id)}
        className={`flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px] font-medium transition-all ${
          active
            ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-500"
            : isLight
            ? "border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900"
            : "border-transparent text-slate-400 hover:bg-slate-800/70 hover:text-slate-100"
        }`}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  return (
    <aside
      className={`flex h-full w-64 shrink-0 flex-col border-r px-3 py-4 transition-colors ${
        isLight
          ? "border-slate-200 bg-slate-50 text-slate-900"
          : "border-slate-800/80 bg-slate-900/70 text-slate-100"
      }`}
    >
      <div className="mb-5 flex items-center gap-3 px-2">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 text-slate-950 shadow-lg shadow-emerald-500/20">
          <ShieldCheck className="h-6 w-6 stroke-[2.2]" />
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-bold tracking-tight">CleanDesk</h1>
          <p className={`truncate text-xs ${isLight ? "text-slate-500" : "text-slate-400"}`}>
            {t.appTagline}
          </p>
        </div>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-0.5 py-0.5">
        <div>
          {renderNavButton({
            id: "dashboard",
            label: t.nav.dashboard,
            icon: HardDrive,
          })}
        </div>

        {groups.map((group) => {
          const isCollapsed = Boolean(collapsed[group.key]);
          return (
            <div key={group.key} className="space-y-1">
              <button
                type="button"
                onClick={() => toggleGroup(group.key)}
                className={`flex w-full items-center justify-between px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  isLight
                    ? "text-slate-400 hover:text-slate-600"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                <span>{group.title}</span>
                <ChevronDown
                  className={`h-3 w-3 transition-transform duration-150 ${
                    isCollapsed ? "-rotate-90" : ""
                  }`}
                />
              </button>

              {!isCollapsed && (
                <div className="space-y-0.5">
                  {group.items.map(renderNavButton)}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div
        className={`mt-4 space-y-2 border-t pt-3 ${
          isLight ? "border-slate-200" : "border-slate-800/80"
        }`}
      >
        <div className="flex gap-2">
          <button
            type="button"
            onClick={toggleLanguage}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isLight
                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                : "border-slate-700/80 bg-slate-800/60 text-slate-300 hover:bg-slate-800"
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
            {config.language === "vi" ? "VI" : "EN"}
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              isLight
                ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                : "border-slate-700/80 bg-slate-800/60 text-slate-300 hover:bg-slate-800"
            }`}
          >
            {isLight ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
            {isLight ? "Dark" : "Light"}
          </button>
        </div>

        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500">
          <span>{platform ? `${platform.os} (${platform.arch})` : "desktop"}</span>
          <span>v{platform?.appVersion ?? "0.1.0"}</span>
        </div>
      </div>
    </aside>
  );
}
