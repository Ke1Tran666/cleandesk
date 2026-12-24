import { ArrowUpCircle, CheckCircle2, Download, ExternalLink, Loader2, Store, X } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { ProgressBar } from "@/components/ui/Banner";
import { Button } from "@/components/ui/Button";
import { translations } from "@/i18n/translations";
import { openExternalUrl } from "@/lib/tauri";
import { useCleanerStore } from "@/stores/useCleanerStore";

export function UpdateBanner() {
  const {
    language,
    updateInfo,
    updateBannerDismissed,
    isInstallingUpdate,
    updateDownloadPercent,
    updateInstalled,
    installAvailableUpdate,
    dismissUpdateBanner,
    setActiveTab,
  } = useCleanerStore(
    useShallow((s) => ({
      language: s.config.language,
      updateInfo: s.updateInfo,
      updateBannerDismissed: s.updateBannerDismissed,
      isInstallingUpdate: s.isInstallingUpdate,
      updateDownloadPercent: s.updateDownloadPercent,
      updateInstalled: s.updateInstalled,
      installAvailableUpdate: s.installAvailableUpdate,
      dismissUpdateBanner: s.dismissUpdateBanner,
      setActiveTab: s.setActiveTab,
    }))
  );

  if (!updateInfo?.available || updateBannerDismissed) {
    return null;
  }

  const t = translations[language].settings;

  const handlePrimaryAction = async () => {
    if (updateInfo.canAutoInstall) {
      await installAvailableUpdate();
      return;
    }
    if (updateInfo.isStoreInstall && updateInfo.storeUrl) {
      await openExternalUrl(updateInfo.storeUrl);
      return;
    }
    await openExternalUrl(updateInfo.downloadUrl || updateInfo.releaseUrl);
  };

  return (
    <div
      role="status"
      className="mb-5 rounded-2xl border border-accent-border bg-surface-card bg-hero-aura px-4.5 py-3.5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-fg ring-1 ring-accent-border">
            {updateInstalled ? (
              <CheckCircle2 className="h-4.5 w-4.5 text-safe-fg" aria-hidden="true" />
            ) : (
              <ArrowUpCircle className="h-4.5 w-4.5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="truncate text-[13.5px] font-semibold text-fg-primary">
              {updateInstalled
                ? t.updateInstalledBanner
                : `${t.updateAvailableTitle} v${updateInfo.latestVersion}`}
            </p>
            <p className="mt-0.5 truncate text-xs text-fg-secondary">
              {updateInstalled
                ? t.updateRestartHint
                : `${t.currentVersionLabel} v${updateInfo.currentVersion} → v${updateInfo.latestVersion}`}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {!updateInstalled && (
            <>
              <Button
                variant="primary"
                size="sm"
                disabled={isInstallingUpdate}
                onClick={() => void handlePrimaryAction()}
              >
                {isInstallingUpdate ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : updateInfo.isStoreInstall ? (
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {isInstallingUpdate
                  ? `${t.downloadingUpdate} ${updateDownloadPercent ?? 0}%`
                  : updateInfo.canAutoInstall
                  ? t.installNow
                  : updateInfo.isStoreInstall
                  ? t.openMicrosoftStore
                  : t.downloadUpdate}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setActiveTab("settings")}
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {t.viewReleaseNotes}
              </Button>
            </>
          )}
          <button
            type="button"
            onClick={dismissUpdateBanner}
            aria-label={translations[language].common.close}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg-primary"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {isInstallingUpdate && (
        <ProgressBar
          percent={updateDownloadPercent ?? 0}
          tone="accent"
          size="sm"
          className="mt-3"
        />
      )}
    </div>
  );
}
