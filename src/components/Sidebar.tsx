import { lazy, Suspense, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  Activity,
  ArrowRightLeft,
  ChevronDown,
  CopyCheck,
  Cpu,
  HardDrive,
  Heart,
  Languages,
  Monitor,
  Moon,
  PackageMinus,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  Radar,
  Rocket,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Sun,
} from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { type NavTab, useCleanerStore } from "@/stores/useCleanerStore";
import type { ThemePreference } from "@/types/cleaner";

const DonatePopover = lazy(() =>
  import("@/components/DonateModal").then((m) => ({ default: m.DonatePopover }))
);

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

const NEXT_THEME: Record<ThemePreference, ThemePreference> = {
  dark: "light",
  light: "system",
  system: "dark",
};

export function Sidebar() {
  const {
    activeTab,
    setActiveTab,
    uiMode,
    setUiMode,
    config,
    saveAppConfig,
    platform,
    isScanning,
    isCleaning,
    isRelocating,
    uninstallingAppId,
    lastScanScope,
    progressPhase,
  } = useCleanerStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      setActiveTab: s.setActiveTab,
      uiMode: s.uiMode,
      setUiMode: s.setUiMode,
      config: s.config,
      saveAppConfig: s.saveAppConfig,
      platform: s.platform,
      isScanning: s.isScanning,
      isCleaning: s.isCleaning,
      isRelocating: s.isRelocating,
      uninstallingAppId: s.uninstallingAppId,
      lastScanScope: s.lastScanScope,
      progressPhase: s.progress?.phase ?? null,
    }))
  );
  const t = translations[config.language];

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [rail, setRail] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);

  const isAdvanced = uiMode === "advanced";

  const basicItems: NavItem[] = [
    { id: "dashboard", label: t.nav.dashboard, icon: HardDrive },
    { id: "smart", label: t.nav.smart, icon: Sparkles },
    { id: "duplicates", label: t.nav.duplicates, icon: CopyCheck },
    { id: "apps", label: t.nav.apps, icon: PackageMinus },
    { id: "analyzer", label: t.nav.analyzer, icon: PieChart },
    { id: "settings", label: t.nav.settings, icon: Settings },
  ];

  const advancedGroups: NavGroup[] = [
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
      key: "apps",
      title: t.nav.groupApps,
      items: [{ id: "apps", label: t.nav.apps, icon: PackageMinus }],
    },
    {
      key: "storage",
      title: t.nav.groupStorage,
      items: [
        { id: "analyzer", label: t.nav.analyzer, icon: PieChart },
        { id: "relocator", label: t.nav.relocator, icon: ArrowRightLeft },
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

  const isBusy = isScanning || isCleaning || isRelocating || Boolean(uninstallingAppId);
  const busyTab: NavTab | null = !isBusy
    ? null
    : isRelocating
    ? "relocator"
    : uninstallingAppId
    ? "apps"
    : progressPhase?.startsWith("dup_")
    ? "duplicates"
    : progressPhase === "analyzing"
    ? "analyzer"
    : lastScanScope === "smart"
    ? "smart"
    : lastScanScope === "dev_ai"
    ? "dev_ai"
    : "full_scan";

  const toggleGroup = (key: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleLanguage = () => {
    void saveAppConfig({
      ...config,
      language: config.language === "vi" ? "en" : "vi",
    });
  };

  const cycleTheme = () => {
    void saveAppConfig({
      ...config,
      theme: NEXT_THEME[config.theme],
    });
  };

  const themeLabel =
    config.theme === "light"
      ? t.common.themeLight
      : config.theme === "system"
      ? t.common.themeSystem
      : t.common.themeDark;

  const ThemeIcon =
    config.theme === "light" ? Sun : config.theme === "system" ? Monitor : Moon;

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    const showBusyDot = busyTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        title={rail ? item.label : undefined}
        aria-label={rail ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        onClick={() => setActiveTab(item.id)}
        className={cn(
          "relative flex w-full items-center rounded-xl text-[14px] transition-all duration-150",
          rail ? "justify-center px-2 py-2.5" : "gap-3 px-3.5 py-2.5",
          active
            ? "bg-surface-card font-semibold text-accent-fg shadow-card ring-1 ring-border-subtle"
            : "font-medium text-fg-secondary hover:bg-surface-hover/80 hover:text-fg-primary"
        )}
      >
        <Icon
          className={cn(
            "h-4.5 w-4.5 shrink-0",
            active ? "text-accent-fg" : "text-fg-muted"
          )}
          aria-hidden="true"
        />
        {!rail && <span className="truncate">{item.label}</span>}
        {showBusyDot && (
          <span
            aria-label={t.common.scanningActive}
            title={t.common.scanningActive}
            className={cn(
              "h-2 w-2 shrink-0 rounded-full bg-brand-gradient animate-pulse",
              rail ? "absolute right-1.5 top-1.5" : "ml-auto"
            )}
          />
        )}
      </button>
    );
  };

  return (
    <aside
      className={cn(
        "relative z-30 flex h-full shrink-0 flex-col border-r border-border-subtle bg-surface-sidebar py-5 backdrop-blur-xl transition-[width] duration-180 select-none",
        rail ? "w-18 px-2.5" : "w-66 px-4"
      )}
    >
      {/* Brand + Collapse Toggle */}
      <div
        className={cn(
          "mb-5 flex items-center",
          rail ? "flex-col gap-2.5" : "justify-between gap-2 px-1"
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <BrandLogo className="h-9.5 w-9.5 rounded-xl shadow-cta" />
          {!rail && (
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight text-fg-primary">
                CleanDesk
              </h1>
              <p className="truncate text-xs text-fg-muted">
                {isAdvanced ? t.common.modeAdvanced : t.common.modeBasic}
              </p>
            </div>
          )}
        </div>

        <button
          type="button"
          aria-label={rail ? t.common.expandSidebar : t.common.collapseSidebar}
          title={rail ? t.common.expandSidebar : t.common.collapseSidebar}
          onClick={() => setRail((prev) => !prev)}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg-primary"
        >
          {rail ? (
            <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
          ) : (
            <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Basic / Advanced Segmented Mode Switcher */}
      <div className="mb-5">
        {rail ? (
          <button
            type="button"
            onClick={() => setUiMode(isAdvanced ? "basic" : "advanced")}
            aria-label={`${t.common.modeSwitchLabel}: ${
              isAdvanced ? t.common.modeAdvanced : t.common.modeBasic
            }`}
            title={`${t.common.modeSwitchLabel}: ${
              isAdvanced ? t.common.modeAdvanced : t.common.modeBasic
            }`}
            className={cn(
              "flex h-9 w-full items-center justify-center rounded-xl border transition-colors",
              isAdvanced
                ? "border-accent-border bg-accent-soft text-accent-fg"
                : "border-border-subtle bg-surface-card text-fg-secondary hover:text-fg-primary"
            )}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>
        ) : (
          <div
            role="radiogroup"
            aria-label={t.common.modeSwitchLabel}
            className="grid grid-cols-2 gap-1 rounded-xl bg-surface-subtle p-1"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isAdvanced}
              onClick={() => setUiMode("basic")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold transition-all duration-150",
                !isAdvanced
                  ? "bg-surface-card text-fg-primary shadow-card"
                  : "text-fg-secondary hover:text-fg-primary"
              )}
            >
              {t.common.modeBasic}
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={isAdvanced}
              onClick={() => setUiMode("advanced")}
              className={cn(
                "rounded-lg py-1.5 text-xs font-semibold transition-all duration-150",
                isAdvanced
                  ? "bg-surface-card text-accent-fg shadow-card"
                  : "text-fg-secondary hover:text-fg-primary"
              )}
            >
              {t.common.modeAdvanced}
            </button>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary" className="flex-1 space-y-4 overflow-y-auto px-0.5 py-0.5">
        {!isAdvanced ? (
          <div className="space-y-1">{basicItems.map(renderNavButton)}</div>
        ) : (
          <>
            <div>
              {renderNavButton({
                id: "dashboard",
                label: t.nav.dashboard,
                icon: HardDrive,
              })}
            </div>

            {advancedGroups.map((group) => {
              const isCollapsed = !rail && Boolean(collapsedGroups[group.key]);
              return (
                <div key={group.key} className="space-y-1">
                  {rail ? (
                    <div className="mx-2 my-1.5 h-px bg-border-subtle" aria-hidden="true" />
                  ) : (
                    <button
                      type="button"
                      aria-expanded={!isCollapsed}
                      onClick={() => toggleGroup(group.key)}
                      className="flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-fg-muted transition-colors hover:text-fg-primary"
                    >
                      <span>{group.title}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "h-3.5 w-3.5 transition-transform duration-150",
                          isCollapsed && "-rotate-90"
                        )}
                      />
                    </button>
                  )}

                  {!isCollapsed && (
                    <div className="space-y-1">{group.items.map(renderNavButton)}</div>
                  )}
                </div>
              );
            })}
          </>
        )}
      </nav>

      {/* Footer Controls */}
      <div className="mt-4 space-y-2.5 border-t border-border-subtle pt-3.5">
        <button
          type="button"
          onClick={() => setDonateOpen((prev) => !prev)}
          aria-expanded={donateOpen}
          aria-label={t.donate.sidebarCta}
          title={t.donate.sidebarCta}
          className={cn(
            "flex h-9 w-full items-center justify-center gap-2 rounded-xl border text-xs font-semibold shadow-card transition-colors",
            donateOpen
              ? "border-risk-danger-border bg-risk-danger-soft text-risk-danger-fg ring-1 ring-risk-danger-border/60"
              : "border-risk-danger-border/70 bg-risk-danger-soft/60 text-risk-danger-fg hover:border-risk-danger-border hover:bg-risk-danger-soft",
            rail ? "px-2" : "px-3"
          )}
        >
          <Heart className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {!rail && <span className="truncate">{t.donate.sidebarCta}</span>}
        </button>

        <div className={cn("flex gap-2", rail && "flex-col")}>
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t.common.switchLanguage}
            title={`${t.common.switchLanguage}: ${config.language.toUpperCase()}`}
            className="flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-card px-2.5 text-xs font-medium text-fg-secondary shadow-card transition-colors hover:bg-surface-hover hover:text-fg-primary"
          >
            <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!rail && <span>{config.language === "vi" ? "VI" : "EN"}</span>}
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            aria-label={`${t.common.switchTheme}: ${themeLabel}`}
            title={`${t.common.switchTheme}: ${themeLabel}`}
            className="flex h-8.5 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border-subtle bg-surface-card px-2.5 text-xs font-medium text-fg-secondary shadow-card transition-colors hover:bg-surface-hover hover:text-fg-primary"
          >
            <ThemeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!rail && <span className="truncate">{themeLabel}</span>}
          </button>
        </div>

        {!rail && isAdvanced && (
          <div className="flex items-center justify-between px-1 font-mono text-[11px] text-fg-muted">
            <span className="truncate">
              {platform ? `${platform.os} (${platform.arch})` : "desktop"}
            </span>
            <span className="shrink-0">v{platform?.appVersion ?? "0.1.3"}</span>
          </div>
        )}
      </div>

      {donateOpen && (
        <Suspense fallback={null}>
          <DonatePopover lang={config.language} leftOffset={rail ? 84 : 276} />
        </Suspense>
      )}
    </aside>
  );
}
