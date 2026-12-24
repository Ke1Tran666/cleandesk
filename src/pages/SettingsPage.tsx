import { lazy, Suspense, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
  AlertTriangle,
  ArrowUpCircle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  CloudFog,
  Download,
  Droplets,
  ExternalLink,
  FileText,
  FolderPlus,
  Gem,
  Heart,
  Layers,
  Loader2,
  Monitor,
  Moon,
  QrCode,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/patterns/PageShell";
import { ProgressBar } from "@/components/ui/Banner";
import { Button, IconButton } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { policyDocuments, type PolicyTab } from "@/i18n/policies";
import { translations } from "@/i18n/translations";
import { cn } from "@/lib/cn";
import { openExternalUrl, pickFolder } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";
import type { SurfaceStyle, ThemePreference } from "@/types/cleaner";

const PolicyModal = lazy(() =>
  import("@/components/PolicyModal").then((m) => ({ default: m.PolicyModal }))
);
const DonateModal = lazy(() =>
  import("@/components/DonateModal").then((m) => ({ default: m.DonateModal }))
);

export function SettingsPage() {
  const {
    uiMode,
    setUiMode,
    config,
    saveAppConfig,
    platform,
    updateInfo,
    isCheckingUpdate,
    isInstallingUpdate,
    updateDownloadPercent,
    updateInstalled,
    updateError,
    checkForUpdates,
    installAvailableUpdate,
  } = useCleanerStore(
    useShallow((s) => ({
      uiMode: s.uiMode,
      setUiMode: s.setUiMode,
      config: s.config,
      saveAppConfig: s.saveAppConfig,
      platform: s.platform,
      updateInfo: s.updateInfo,
      isCheckingUpdate: s.isCheckingUpdate,
      isInstallingUpdate: s.isInstallingUpdate,
      updateDownloadPercent: s.updateDownloadPercent,
      updateInstalled: s.updateInstalled,
      updateError: s.updateError,
      checkForUpdates: s.checkForUpdates,
      installAvailableUpdate: s.installAvailableUpdate,
    }))
  );
  const t = translations[config.language];
  const isAdvanced = uiMode === "advanced";

  const [staleDays, setStaleDays] = useState(config.staleArtifactDays);
  const [maxDepth, setMaxDepth] = useState(config.maxProjectScanDepth);
  const [savedToast, setSavedToast] = useState(false);
  const [openPolicy, setOpenPolicy] = useState<PolicyTab | null>(null);
  const [donateMethod, setDonateMethod] = useState<"bank" | "momo" | null>(null);
  const policies = policyDocuments[config.language];

  const handleAddProjectRoot = async () => {
    const folder = await pickFolder();
    if (!folder || config.projectRoots.includes(folder)) return;
    await saveAppConfig({
      ...config,
      projectRoots: [...config.projectRoots, folder],
    });
  };

  const handleRemoveProjectRoot = async (target: string) => {
    await saveAppConfig({
      ...config,
      projectRoots: config.projectRoots.filter((p) => p !== target),
    });
  };

  const handleAddWhitelist = async () => {
    const folder = await pickFolder();
    if (!folder || config.whitelistPaths.includes(folder)) return;
    await saveAppConfig({
      ...config,
      whitelistPaths: [...config.whitelistPaths, folder],
    });
  };

  const handleRemoveWhitelist = async (target: string) => {
    await saveAppConfig({
      ...config,
      whitelistPaths: config.whitelistPaths.filter((p) => p !== target),
    });
  };

  const handleSavePrefs = async () => {
    await saveAppConfig({
      ...config,
      staleArtifactDays: Math.max(0, Number(staleDays) || 0),
      maxProjectScanDepth: Math.min(8, Math.max(1, Number(maxDepth) || 5)),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2000);
  };

  const handleCheckUpdate = async () => {
    await checkForUpdates({ silent: false });
  };

  const handleToggleAutoCheck = async () => {
    await saveAppConfig({
      ...config,
      checkUpdatesOnStart: !config.checkUpdatesOnStart,
    });
  };

  const themeOptions: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
    { value: "light", label: t.common.themeLight, icon: Sun },
    { value: "dark", label: t.common.themeDark, icon: Moon },
    { value: "system", label: t.common.themeSystem, icon: Monitor },
  ];

  const surfaceOptions: {
    value: SurfaceStyle;
    label: string;
    desc: string;
    icon: typeof Layers;
    previewBg: string;
    previewPanel: string;
  }[] = [
    {
      value: "default",
      label: t.common.surfaceDefault,
      desc: t.common.surfaceDefaultDesc,
      icon: Layers,
      previewBg:
        "bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950",
      previewPanel:
        "bg-slate-800/90 border-white/15 shadow-sm",
    },
    {
      value: "glass",
      label: t.common.surfaceGlass,
      desc: t.common.surfaceGlassDesc,
      icon: Droplets,
      previewBg:
        "bg-gradient-to-br from-violet-600/80 via-blue-600/70 to-cyan-500/75",
      previewPanel:
        "bg-white/20 border-white/45 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.6)]",
    },
    {
      value: "crystal",
      label: t.common.surfaceCrystal,
      desc: t.common.surfaceCrystalDesc,
      icon: Gem,
      previewBg:
        "bg-gradient-to-tr from-sky-500/80 via-indigo-500/75 to-fuchsia-500/75",
      previewPanel:
        "bg-gradient-to-br from-white/35 via-sky-200/15 to-violet-300/25 border-sky-100/70 backdrop-blur-sm shadow-[inset_1px_1px_0_rgba(255,255,255,0.85),inset_-1px_-1px_0_rgba(125,211,252,0.45)]",
    },
    {
      value: "frosted",
      label: t.common.surfaceFrosted,
      desc: t.common.surfaceFrostedDesc,
      icon: CloudFog,
      previewBg:
        "bg-gradient-to-br from-slate-500/70 via-slate-600/70 to-indigo-800/70",
      previewPanel:
        "bg-slate-900/55 border-white/20 backdrop-blur-xl shadow-inner",
    },
  ];

  return (
    <div className="space-y-6 pb-6">
      <PageHeader title={t.settings.title} subtitle={t.settings.subtitle} />

      {/* Apple Settings Style: Appearance & Experience Card */}
      <section className="overflow-hidden rounded-2xl border border-border-subtle bg-surface-card shadow-card">
        <div className="border-b border-border-subtle px-5 py-4">
          <h3 className="text-[15px] font-semibold text-fg-primary">{t.common.appearanceTitle}</h3>
          <p className="mt-0.5 text-[13px] text-fg-secondary">{t.common.appearanceDesc}</p>
        </div>

        <div className="divide-y divide-border-subtle">
          {/* Basic / Advanced Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-fg-primary">{t.common.modeSwitchLabel}</p>
              <p className="mt-0.5 text-[13px] text-fg-secondary">
                {isAdvanced ? t.common.modeAdvancedDesc : t.common.modeBasicDesc}
              </p>
            </div>
            <div
              role="radiogroup"
              aria-label={t.common.modeSwitchLabel}
              className="inline-flex shrink-0 gap-1 rounded-xl bg-surface-subtle p-1"
            >
              <button
                type="button"
                role="radio"
                aria-checked={!isAdvanced}
                onClick={() => setUiMode("basic")}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all",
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
                  "rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-all",
                  isAdvanced
                    ? "bg-surface-card text-accent-fg shadow-card"
                    : "text-fg-secondary hover:text-fg-primary"
                )}
              >
                {t.common.modeAdvanced}
              </button>
            </div>
          </div>

          {/* Theme Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="text-sm font-medium text-fg-primary">{t.common.themeLabel}</p>
            <div
              role="radiogroup"
              aria-label={t.common.themeLabel}
              className="inline-flex shrink-0 gap-1 rounded-xl bg-surface-subtle p-1"
            >
              {themeOptions.map(({ value, label, icon: Icon }) => {
                const active = config.theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void saveAppConfig({ ...config, theme: value })}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-all",
                      active
                        ? "bg-surface-card font-semibold text-fg-primary shadow-card"
                        : "text-fg-secondary hover:text-fg-primary"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Surface Material Row (Default / Glass / Crystal / Frosted) */}
          <div className="space-y-3 px-5 py-4">
            <div>
              <p className="text-sm font-medium text-fg-primary">{t.common.surfaceLabel}</p>
              <p className="mt-0.5 text-[13px] text-fg-secondary">{t.common.surfaceDesc}</p>
            </div>
            <div
              role="radiogroup"
              aria-label={t.common.surfaceLabel}
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4"
            >
              {surfaceOptions.map(
                ({ value, label, desc, icon: Icon, previewBg, previewPanel }) => {
                  const active = (config.surfaceStyle ?? "default") === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => void saveAppConfig({ ...config, surfaceStyle: value })}
                      className={cn(
                        "group flex flex-col rounded-xl border p-2.5 text-left transition-all duration-150",
                        active
                          ? "border-accent-fg bg-accent-soft/60 ring-1 ring-accent-fg/40 shadow-card"
                          : "border-border-subtle bg-surface-subtle/60 hover:border-border-strong hover:bg-surface-hover/70"
                      )}
                    >
                      {/* Mini visual material swatch */}
                      <div
                        aria-hidden="true"
                        className={cn(
                          "relative mb-2.5 flex h-14 w-full items-center gap-1.5 overflow-hidden rounded-lg p-2",
                          previewBg
                        )}
                      >
                        <div
                          className={cn(
                            "h-full w-5 shrink-0 rounded-md border",
                            previewPanel
                          )}
                        />
                        <div
                          className={cn(
                            "flex h-full flex-1 flex-col justify-between rounded-md border p-1.5",
                            previewPanel
                          )}
                        >
                          <div className="h-1.5 w-10 rounded-full bg-white/70" />
                          <div className="space-y-1">
                            <div className="h-1 w-full rounded-full bg-white/35" />
                            <div className="h-1 w-2/3 rounded-full bg-white/25" />
                          </div>
                        </div>
                        {active && (
                          <span className="absolute right-1.5 top-1.5 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-accent-solid text-accent-on-solid shadow">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Icon
                          className={cn(
                            "h-3.5 w-3.5 shrink-0",
                            active ? "text-accent-fg" : "text-fg-muted group-hover:text-fg-primary"
                          )}
                          aria-hidden="true"
                        />
                        <span
                          className={cn(
                            "text-[13px] font-semibold",
                            active ? "text-accent-fg" : "text-fg-primary"
                          )}
                        >
                          {label}
                        </span>
                      </div>
                      <span className="mt-0.5 text-[11.5px] leading-snug text-fg-muted">
                        {desc}
                      </span>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Language Row */}
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <p className="text-sm font-medium text-fg-primary">{t.common.languageLabel}</p>
            <div
              role="radiogroup"
              aria-label={t.common.languageLabel}
              className="inline-flex shrink-0 gap-1 rounded-xl bg-surface-subtle p-1"
            >
              {(
                [
                  { value: "vi" as const, label: "Tiếng Việt" },
                  { value: "en" as const, label: "English" },
                ]
              ).map((opt) => {
                const active = config.language === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => void saveAppConfig({ ...config, language: opt.value })}
                    className={cn(
                      "rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-all",
                      active
                        ? "bg-surface-card font-semibold text-fg-primary shadow-card"
                        : "text-fg-secondary hover:text-fg-primary"
                    )}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Advanced Developer & Whitelist Settings */}
      {isAdvanced && (
        <>
          <section className="space-y-3.5 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[15px] font-semibold text-fg-primary">
                {t.settings.projectRoots}
              </h3>
              <Button variant="primary" size="sm" onClick={() => void handleAddProjectRoot()}>
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                {t.settings.addFolder}
              </Button>
            </div>
            {config.projectRoots.length === 0 ? (
              <p className="text-[13px] text-fg-muted">{t.settings.emptyList}</p>
            ) : (
              <div className="space-y-2">
                {config.projectRoots.map((root) => (
                  <div
                    key={root}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs"
                  >
                    <span className="truncate font-mono text-xs text-fg-primary">{root}</span>
                    <IconButton
                      ariaLabel={`${t.common.removeFolder}: ${root}`}
                      tone="danger"
                      onClick={() => void handleRemoveProjectRoot(root)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-3.5 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-fg-primary">
                  {t.settings.whitelist}
                </h3>
                <p className="mt-0.5 text-[13px] text-fg-secondary">{t.settings.whitelistDesc}</p>
              </div>
              <Button variant="soft-accent" size="sm" onClick={() => void handleAddWhitelist()}>
                <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                {t.settings.addFolder}
              </Button>
            </div>
            {config.whitelistPaths.length === 0 ? (
              <p className="text-[13px] text-fg-muted">{t.settings.emptyList}</p>
            ) : (
              <div className="space-y-2">
                {config.whitelistPaths.map((p) => (
                  <div
                    key={p}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-subtle px-3.5 py-2.5 text-xs"
                  >
                    <span className="truncate font-mono text-xs text-fg-primary">{p}</span>
                    <IconButton
                      ariaLabel={`${t.common.removeFolder}: ${p}`}
                      tone="danger"
                      onClick={() => void handleRemoveWhitelist(p)}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
            <h3 className="text-[15px] font-semibold text-fg-primary">{t.settings.scanPrefs}</h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-[13px]">
                <span className="block font-medium text-fg-secondary">{t.settings.staleDays}</span>
                <input
                  type="number"
                  min={0}
                  max={365}
                  value={staleDays}
                  onChange={(e) => setStaleDays(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-border-default bg-surface-subtle px-3.5 text-sm tabular-nums text-fg-primary transition-colors hover:border-border-strong focus:border-accent-fg"
                />
              </label>
              <label className="space-y-1.5 text-[13px]">
                <span className="block font-medium text-fg-secondary">{t.settings.maxDepth}</span>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={maxDepth}
                  onChange={(e) => setMaxDepth(Number(e.target.value))}
                  className="h-10 w-full rounded-xl border border-border-default bg-surface-subtle px-3.5 text-sm tabular-nums text-fg-primary transition-colors hover:border-border-strong focus:border-accent-fg"
                />
              </label>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="primary" onClick={() => void handleSavePrefs()}>
                {t.settings.save}
              </Button>
              {savedToast && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-safe-fg"
                >
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t.settings.saved}
                </span>
              )}
            </div>
          </section>
        </>
      )}

      {/* Policies & Legal */}
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
        <div className="flex items-start gap-2.5">
          <FileText className="mt-0.5 h-4.5 w-4.5 shrink-0 text-accent-fg" aria-hidden="true" />
          <div>
            <h3 className="text-[15px] font-semibold text-fg-primary">
              {t.settings.policiesTitle}
            </h3>
            <p className="mt-0.5 text-[13px] text-fg-secondary">{t.settings.policiesSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(
            [
              {
                id: "privacy" as const,
                icon: ShieldCheck,
                iconClass: "bg-safe-soft text-safe-fg",
              },
              {
                id: "safety" as const,
                icon: ShieldAlert,
                iconClass: "bg-risk-review-soft text-risk-review-fg",
              },
              {
                id: "license" as const,
                icon: Scale,
                iconClass: "bg-info-soft text-info-fg",
              },
              {
                id: "third_party" as const,
                icon: BookOpen,
                iconClass: "bg-violet-soft text-violet-fg",
              },
            ]
          ).map(({ id, icon: Icon, iconClass }) => {
            const doc = policies[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => setOpenPolicy(id)}
                className="group flex flex-col justify-between rounded-xl border border-border-subtle bg-surface-subtle/60 p-4 text-left transition-colors duration-150 hover:border-accent-border hover:bg-surface-hover/70"
              >
                <div>
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconClass}`}>
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </div>
                  <h4 className="mt-3 text-[13.5px] font-semibold text-fg-primary">{doc.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-fg-secondary">{doc.shortDesc}</p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-accent-fg transition-transform group-hover:translate-x-0.5">
                  {t.settings.viewPolicy}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Support / Donate */}
      <section className="space-y-3.5 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-risk-danger-soft text-risk-danger-fg ring-1 ring-risk-danger-border">
              <Heart className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 className="text-[15px] font-semibold text-fg-primary">
                {t.donate.settingsTitle}
              </h3>
              <p className="mt-0.5 text-[13px] font-medium text-fg-secondary">
                {t.donate.settingsSubtitle}
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">
                {t.donate.settingsDesc}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary" size="sm" onClick={() => setDonateMethod("bank")}>
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
              {t.donate.settingsAction}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setDonateMethod("momo")}>
              {t.donate.tabMomo}
            </Button>
          </div>
        </div>
      </section>

      {/* Updates & About */}
      <section className="space-y-4 rounded-2xl border border-border-subtle bg-surface-card p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4.5 w-4.5 text-accent-fg" aria-hidden="true" />
            <div>
              <h3 className="text-[15px] font-semibold text-fg-primary">
                {t.settings.updates} (v{platform?.appVersion ?? "0.1.3"})
              </h3>
              <p className="mt-0.5 text-xs text-fg-muted">
                {t.settings.updateChannelLabel}:{" "}
                <span className="font-medium text-fg-secondary">
                  {updateInfo?.isStoreInstall ? "Microsoft Store" : "GitHub Releases"}
                </span>
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            disabled={isCheckingUpdate || isInstallingUpdate}
            onClick={() => void handleCheckUpdate()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isCheckingUpdate ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {isCheckingUpdate ? t.settings.checkingUpdate : t.settings.checkUpdate}
          </Button>
        </div>

        {/* Auto-check on startup toggle */}
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border-subtle bg-surface-subtle/60 px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-medium text-fg-primary">
              {t.settings.autoCheckUpdates}
            </p>
            <p className="mt-0.5 text-xs text-fg-secondary">
              {t.settings.autoCheckUpdatesDesc}
            </p>
          </div>
          <Checkbox
            checked={config.checkUpdatesOnStart}
            onChange={() => void handleToggleAutoCheck()}
            ariaLabel={t.settings.autoCheckUpdates}
          />
        </div>

        {/* Update check error */}
        {updateError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-risk-danger-border bg-risk-danger-soft px-4 py-3 text-[13px] text-risk-danger-fg"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{t.settings.updateCheckFailed}</p>
              <p className="mt-0.5 break-words text-xs opacity-90">{updateError}</p>
            </div>
          </div>
        )}

        {/* New version available card */}
        {updateInfo?.available && (
          <div
            role="status"
            className="space-y-3 rounded-xl border border-accent-border bg-accent-soft/50 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ArrowUpCircle className="mt-0.5 h-5 w-5 shrink-0 text-accent-fg" aria-hidden="true" />
                <div>
                  <p className="text-sm font-bold text-fg-primary">
                    {updateInstalled
                      ? t.settings.updateInstalledBanner
                      : `${t.settings.updateAvailableTitle} v${updateInfo.latestVersion}`}
                  </p>
                  <p className="mt-0.5 text-xs text-fg-secondary">
                    {t.settings.currentVersionLabel} v{updateInfo.currentVersion} → v
                    {updateInfo.latestVersion}
                    {updateInfo.publishedAt
                      ? ` · ${new Date(updateInfo.publishedAt).toLocaleDateString(
                          config.language === "vi" ? "vi-VN" : "en-US"
                        )}`
                      : ""}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {updateInfo.canAutoInstall && !updateInstalled && (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={isInstallingUpdate}
                    onClick={() => void installAvailableUpdate()}
                  >
                    {isInstallingUpdate ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {isInstallingUpdate
                      ? `${t.settings.downloadingUpdate} ${updateDownloadPercent ?? 0}%`
                      : t.settings.installNow}
                  </Button>
                )}

                {updateInfo.storeUrl && (
                  <Button
                    variant={updateInfo.isStoreInstall ? "primary" : "secondary"}
                    size="sm"
                    onClick={() => void openExternalUrl(updateInfo.storeUrl!)}
                  >
                    <Store className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.settings.openMicrosoftStore}
                  </Button>
                )}

                {!updateInfo.isStoreInstall && updateInfo.downloadUrl && (
                  <Button
                    variant={updateInfo.canAutoInstall ? "secondary" : "primary"}
                    size="sm"
                    onClick={() => void openExternalUrl(updateInfo.downloadUrl!)}
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    {t.settings.downloadUpdate}
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void openExternalUrl(updateInfo.releaseUrl)}
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.settings.openGithubReleases}
                </Button>
              </div>
            </div>

            {isInstallingUpdate && (
              <ProgressBar
                percent={updateDownloadPercent ?? 0}
                tone="accent"
                size="md"
              />
            )}

            {updateInstalled && (
              <p className="text-xs font-medium text-safe-fg">{t.settings.updateRestartHint}</p>
            )}

            {updateInfo.releaseNotes.trim() && (
              <div className="max-h-40 overflow-y-auto rounded-lg border border-border-subtle bg-surface-card/80 p-3 text-xs leading-relaxed text-fg-secondary whitespace-pre-wrap">
                {updateInfo.releaseNotes.trim()}
              </div>
            )}
          </div>
        )}

        {/* Up-to-date status */}
        {updateInfo && !updateInfo.available && !updateError && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-safe-border bg-safe-soft px-4 py-3 text-[13px] text-safe-fg"
          >
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {t.settings.upToDate} (v{updateInfo.currentVersion})
              </span>
            </div>
            <button
              type="button"
              onClick={() => void openExternalUrl(updateInfo.releaseUrl)}
              className="inline-flex items-center gap-1 text-xs font-semibold underline-offset-2 hover:underline"
            >
              {t.settings.openGithubReleases}
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}

        <p className="text-[13px] text-fg-secondary">{t.settings.trustNote}</p>
      </section>

      {openPolicy && (
        <Suspense fallback={null}>
          <PolicyModal
            activePolicy={openPolicy}
            onSelectPolicy={setOpenPolicy}
            onClose={() => setOpenPolicy(null)}
            lang={config.language}
          />
        </Suspense>
      )}

      {donateMethod && (
        <Suspense fallback={null}>
          <DonateModal
            lang={config.language}
            initialMethod={donateMethod}
            onClose={() => setDonateMethod(null)}
          />
        </Suspense>
      )}
    </div>
  );
}
