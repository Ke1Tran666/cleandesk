import { lazy, Suspense, useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { useShallow } from "zustand/react/shallow";
import { Sidebar } from "@/components/Sidebar";
import { UpdateBanner } from "@/components/UpdateBanner";
import { Banner } from "@/components/ui/Banner";
import { applySurfaceStyleToDocument, applyThemeToDocument } from "@/lib/theme";
import { DashboardPage } from "@/pages/DashboardPage";
import { useCleanerStore } from "@/stores/useCleanerStore";

const CleanerPage = lazy(() =>
  import("@/pages/CleanerPage").then((m) => ({ default: m.CleanerPage }))
);
const DuplicateFinderPage = lazy(() =>
  import("@/pages/DuplicateFinderPage").then((m) => ({ default: m.DuplicateFinderPage }))
);
const AppsPage = lazy(() =>
  import("@/pages/AppsPage").then((m) => ({ default: m.AppsPage }))
);
const StorageAnalyzerPage = lazy(() =>
  import("@/pages/StorageAnalyzerPage").then((m) => ({ default: m.StorageAnalyzerPage }))
);
const StorageRelocatorPage = lazy(() =>
  import("@/pages/StorageRelocatorPage").then((m) => ({ default: m.StorageRelocatorPage }))
);
const DiskHealthPage = lazy(() =>
  import("@/pages/DiskHealthPage").then((m) => ({ default: m.DiskHealthPage }))
);
const RoadmapPage = lazy(() =>
  import("@/pages/RoadmapPage").then((m) => ({ default: m.RoadmapPage }))
);
const SettingsPage = lazy(() =>
  import("@/pages/SettingsPage").then((m) => ({ default: m.SettingsPage }))
);

export default function App() {
  const { activeTab, uiMode, theme, surfaceStyle, bootstrap, error } = useCleanerStore(
    useShallow((s) => ({
      activeTab: s.activeTab,
      uiMode: s.uiMode,
      theme: s.config.theme,
      surfaceStyle: s.config.surfaceStyle,
      bootstrap: s.bootstrap,
      error: s.error,
    }))
  );

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    applyThemeToDocument(theme);
    if (theme !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const onChange = () => applyThemeToDocument("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  useEffect(() => {
    applySurfaceStyleToDocument(surfaceStyle);
  }, [surfaceStyle]);

  return (
    <div className="app-shell-canvas flex h-screen w-screen overflow-hidden bg-surface-canvas text-fg-primary transition-colors duration-200">
      <Sidebar />
      <main className="flex-1 overflow-y-auto px-8 py-7">
        <div
          className={`mx-auto flex min-h-full flex-col ${
            uiMode === "basic" ? "max-w-[980px]" : "max-w-[1220px]"
          }`}
        >
          <UpdateBanner />
          {error && (
            <Banner
              tone="danger"
              icon={<AlertTriangle className="h-4 w-4" aria-hidden="true" />}
              title={error}
              className="mb-4"
            />
          )}
          {activeTab === "dashboard" ? (
            <DashboardPage />
          ) : (
            <Suspense fallback={<div className="flex-1" />}>
              {activeTab === "full_scan" && <CleanerPage mode="all" />}
              {activeTab === "smart" && <CleanerPage mode="smart" />}
              {activeTab === "dev_ai" && <CleanerPage mode="dev_ai" />}
              {activeTab === "duplicates" && <DuplicateFinderPage />}
              {activeTab === "apps" && <AppsPage />}
              {activeTab === "analyzer" && <StorageAnalyzerPage />}
              {activeTab === "relocator" && <StorageRelocatorPage />}
              {activeTab === "health" && <DiskHealthPage />}
              {activeTab === "roadmap" && <RoadmapPage />}
              {activeTab === "settings" && <SettingsPage />}
            </Suspense>
          )}
        </div>
      </main>
    </div>
  );
}
