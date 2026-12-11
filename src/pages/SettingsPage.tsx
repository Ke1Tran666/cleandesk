import { useState } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  FileText,
  FolderPlus,
  RefreshCw,
  Scale,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { PolicyModal } from "@/components/PolicyModal";
import { policyDocuments, type PolicyTab } from "@/i18n/policies";
import { translations } from "@/i18n/translations";
import { checkForAppUpdate, pickFolder } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";

export function SettingsPage() {
  const { config, saveAppConfig, platform } = useCleanerStore();
  const t = translations[config.language];
  const isLight = config.theme === "light";

  const [staleDays, setStaleDays] = useState(config.staleArtifactDays);
  const [maxDepth, setMaxDepth] = useState(config.maxProjectScanDepth);
  const [savedToast, setSavedToast] = useState(false);
  const [updateStatus, setUpdateStatus] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [openPolicy, setOpenPolicy] = useState<PolicyTab | null>(null);
  const policies = policyDocuments[config.language];

  const cardClass = isLight
    ? "border-slate-200 bg-white"
    : "border-slate-800/90 bg-slate-900/60";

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
    setCheckingUpdate(true);
    setUpdateStatus(null);
    const res = await checkForAppUpdate();
    setCheckingUpdate(false);
    setUpdateStatus(
      res.available ? `v${res.version} available on GitHub Releases` : t.settings.upToDate
    );
  };

  return (
    <div className="space-y-6 pb-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">{t.settings.title}</h2>
        <p className={`text-sm ${isLight ? "text-slate-600" : "text-slate-400"}`}>
          {t.settings.subtitle}
        </p>
      </div>

      <section className={`space-y-3 rounded-2xl border p-5 ${cardClass}`}>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{t.settings.projectRoots}</h3>
          <button
            type="button"
            onClick={() => void handleAddProjectRoot()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            {t.settings.addFolder}
          </button>
        </div>
        {config.projectRoots.length === 0 ? (
          <p className="text-xs text-slate-400">{t.settings.emptyList}</p>
        ) : (
          <div className="space-y-1.5">
            {config.projectRoots.map((root) => (
              <div
                key={root}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-800/40 px-3 py-2 text-xs"
              >
                <span className="truncate font-mono">{root}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveProjectRoot(root)}
                  className="text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`space-y-3 rounded-2xl border p-5 ${cardClass}`}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">{t.settings.whitelist}</h3>
            <p className="text-xs text-slate-400">{t.settings.whitelistDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleAddWhitelist()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-500 hover:bg-emerald-500/20"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            {t.settings.addFolder}
          </button>
        </div>
        {config.whitelistPaths.length === 0 ? (
          <p className="text-xs text-slate-400">{t.settings.emptyList}</p>
        ) : (
          <div className="space-y-1.5">
            {config.whitelistPaths.map((p) => (
              <div
                key={p}
                className="flex items-center justify-between gap-2 rounded-lg bg-slate-800/40 px-3 py-2 text-xs"
              >
                <span className="truncate font-mono">{p}</span>
                <button
                  type="button"
                  onClick={() => void handleRemoveWhitelist(p)}
                  className="text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className={`space-y-4 rounded-2xl border p-5 ${cardClass}`}>
        <h3 className="text-sm font-semibold">{t.settings.scanPrefs}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">{t.settings.staleDays}</span>
            <input
              type="number"
              min={0}
              max={365}
              value={staleDays}
              onChange={(e) => setStaleDays(Number(e.target.value))}
              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500 ${
                isLight ? "border-slate-200 bg-white" : "border-slate-700 bg-slate-950"
              }`}
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">{t.settings.maxDepth}</span>
            <input
              type="number"
              min={1}
              max={8}
              value={maxDepth}
              onChange={(e) => setMaxDepth(Number(e.target.value))}
              className={`w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-emerald-500 ${
                isLight ? "border-slate-200 bg-white" : "border-slate-700 bg-slate-950"
              }`}
            />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleSavePrefs()}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
          >
            {t.settings.save}
          </button>
          {savedToast && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
              <Check className="h-3.5 w-3.5" />
              {t.settings.saved}
            </span>
          )}
        </div>
      </section>

      <section className={`space-y-4 rounded-2xl border p-5 ${cardClass}`}>
        <div className="flex items-start gap-2.5">
          <FileText className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <div>
            <h3 className="text-sm font-semibold">{t.settings.policiesTitle}</h3>
            <p className="text-xs text-slate-400">{t.settings.policiesSubtitle}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {(
            [
              { id: "privacy" as const, icon: ShieldCheck, iconColor: "bg-emerald-500/15 text-emerald-500" },
              { id: "safety" as const, icon: ShieldAlert, iconColor: "bg-amber-500/15 text-amber-500" },
              { id: "license" as const, icon: Scale, iconColor: "bg-sky-500/15 text-sky-400" },
              { id: "third_party" as const, icon: BookOpen, iconColor: "bg-violet-500/15 text-violet-400" },
            ]
          ).map(({ id, icon: Icon, iconColor }) => {
            const doc = policies[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => setOpenPolicy(id)}
                className={`group flex flex-col justify-between rounded-xl border p-4 text-left transition-all ${
                  isLight
                    ? "border-slate-200 bg-slate-50/70 hover:border-emerald-500/50 hover:bg-white"
                    : "border-slate-800 bg-slate-950/50 hover:border-emerald-500/40 hover:bg-slate-800/50"
                }`}
              >
                <div>
                  <div className={`flex h-8 w-8 items-center justify-center rounded-lg ${iconColor}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <h4 className="mt-3 text-xs font-semibold">{doc.title}</h4>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                    {doc.shortDesc}
                  </p>
                </div>
                <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-500 group-hover:translate-x-0.5 transition-transform">
                  {t.settings.viewPolicy}
                  <ChevronRight className="h-3.5 w-3.5" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      <section className={`space-y-3 rounded-2xl border p-5 ${cardClass}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-500" />
            <h3 className="text-sm font-semibold">
              {t.settings.updates} (v{platform?.appVersion ?? "0.1.0"})
            </h3>
          </div>
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={() => void handleCheckUpdate()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingUpdate ? "animate-spin" : ""}`} />
            {checkingUpdate ? t.settings.checkingUpdate : t.settings.checkUpdate}
          </button>
        </div>
        {updateStatus && <p className="text-xs text-emerald-500">{updateStatus}</p>}
        <p className="text-xs text-slate-400">{t.settings.trustNote}</p>
      </section>

      {openPolicy && (
        <PolicyModal
          activePolicy={openPolicy}
          onSelectPolicy={setOpenPolicy}
          onClose={() => setOpenPolicy(null)}
          lang={config.language}
          isLight={isLight}
        />
      )}
    </div>
  );
}
