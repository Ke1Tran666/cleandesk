import { useEffect, useState } from "react";
import { CONTENT, type Lang } from "./data/content";
import { formatFileSize, useLatestRelease } from "./hooks/useLatestRelease";
import { Navbar } from "./components/Navbar";
import { HeroSection } from "./components/HeroSection";
import { FeaturesShowcase } from "./components/FeaturesShowcase";
import { SafetySection } from "./components/SafetySection";
import { DownloadSection } from "./components/DownloadSection";
import { RoadmapChangelogSection } from "./components/RoadmapChangelogSection";
import { SupportSection } from "./components/SupportSection";
import { PrivacyModal } from "./components/PrivacyModal";
import { Footer } from "./components/Footer";

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem("cleandesk-web-lang");
    if (saved === "vi" || saved === "en") return saved;
    if (typeof navigator !== "undefined" && navigator.language.toLowerCase().startsWith("vi")) {
      return "vi";
    }
  } catch {
    // ignore storage errors
  }
  return "vi";
}

function getInitialTheme(): "dark" | "light" {
  try {
    const current = document.documentElement.getAttribute("data-theme");
    if (current === "light" || current === "dark") return current;
  } catch {
    // ignore
  }
  return "dark";
}

export default function App() {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [theme, setTheme] = useState<"dark" | "light">(getInitialTheme);
  const [privacyOpen, setPrivacyOpen] = useState(false);

  const { os, release, primaryDownloadUrl } = useLatestRelease();
  const content = CONTENT[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("cleandesk-web-lang", lang);
    } catch {
      // ignore
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", theme === "dark" ? "#090c15" : "#f5f7fc");
    }
    try {
      localStorage.setItem("cleandesk-web-theme", theme);
    } catch {
      // ignore
    }
  }, [theme]);

  return (
    <div className="min-h-screen">
      <Navbar
        content={content.nav}
        lang={lang}
        onToggleLang={() => setLang((prev) => (prev === "vi" ? "en" : "vi"))}
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === "dark" ? "light" : "dark"))}
      />

      <main>
        <HeroSection
          content={content.hero}
          os={os}
          version={release.version}
          primaryDownloadUrl={primaryDownloadUrl}
          winInstallerSize={formatFileSize(release.assets.winExe?.size)}
        />
        <FeaturesShowcase content={content.features} />
        <SafetySection content={content.safety} />
        <DownloadSection content={content.download} os={os} release={release} />
        <RoadmapChangelogSection content={content.roadmap} />
        <SupportSection content={content.support} />
      </main>

      <Footer
        content={content.footer}
        lang={lang}
        onOpenPrivacy={() => setPrivacyOpen(true)}
      />

      <PrivacyModal
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        content={content.privacy}
      />
    </div>
  );
}
