import { useEffect } from "react";
import { Sidebar } from "@/components/Sidebar";
import { CleanerPage } from "@/pages/CleanerPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DiskHealthPage } from "@/pages/DiskHealthPage";
import { DuplicateFinderPage } from "@/pages/DuplicateFinderPage";
import { RoadmapPage } from "@/pages/RoadmapPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StorageAnalyzerPage } from "@/pages/StorageAnalyzerPage";
import { useCleanerStore } from "@/stores/useCleanerStore";

export default function App() {
  const { activeTab, config, bootstrap, error } = useCleanerStore();
  const isLight = config.theme === "light";

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  return (
    <div
      className={`flex h-screen w-screen overflow-hidden transition-colors ${
        isLight ? "bg-slate-100 text-slate-900" : "bg-slate-950 text-slate-100"
      }`}
    >
      <Sidebar />
      <main className="flex-1 overflow-y-auto px-7 py-6">
        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-400">
            {error}
          </div>
        )}
        {activeTab === "dashboard" && <DashboardPage />}
        {activeTab === "full_scan" && <CleanerPage mode="all" />}
        {activeTab === "smart" && <CleanerPage mode="smart" />}
        {activeTab === "dev_ai" && <CleanerPage mode="dev_ai" />}
        {activeTab === "duplicates" && <DuplicateFinderPage />}
        {activeTab === "analyzer" && <StorageAnalyzerPage />}
        {activeTab === "health" && <DiskHealthPage />}
        {activeTab === "roadmap" && <RoadmapPage />}
        {activeTab === "settings" && <SettingsPage />}
      </main>
    </div>
  );
}
