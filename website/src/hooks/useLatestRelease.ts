import { useEffect, useState } from "react";

export type DetectedOS = "windows" | "macos" | "linux";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseInfo {
  version: string;
  releaseUrl: string;
  publishedAt: string | null;
  assets: {
    winExe?: string;
    winMsi?: string;
    macArm?: string;
    macIntel?: string;
    linuxDeb?: string;
    linuxRpm?: string;
    linuxAppImage?: string;
  };
}

export const GITHUB_REPO = "Ke1Tran666/cleandesk";
export const RELEASES_LATEST_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;
const FALLBACK_VERSION = "v0.1.4";

export function detectUserOS(): DetectedOS {
  if (typeof navigator === "undefined") return "windows";
  const ua = navigator.userAgent.toLowerCase();
  const platform = (navigator.platform || "").toLowerCase();
  if (platform.includes("mac") || ua.includes("mac os")) return "macos";
  if (platform.includes("linux") || ua.includes("linux")) return "linux";
  return "windows";
}

function matchAssets(assets: ReleaseAsset[]): ReleaseInfo["assets"] {
  const result: ReleaseInfo["assets"] = {};
  for (const asset of assets) {
    const lower = asset.name.toLowerCase();
    if (lower.endsWith(".exe") && !result.winExe) {
      result.winExe = asset.browser_download_url;
    } else if (lower.endsWith(".msi") && !result.winMsi) {
      result.winMsi = asset.browser_download_url;
    } else if (lower.endsWith(".dmg")) {
      if (lower.includes("aarch64") || lower.includes("arm64")) {
        result.macArm = asset.browser_download_url;
      } else {
        result.macIntel = asset.browser_download_url;
      }
    } else if (lower.endsWith(".deb") && !result.linuxDeb) {
      result.linuxDeb = asset.browser_download_url;
    } else if (lower.endsWith(".rpm") && !result.linuxRpm) {
      result.linuxRpm = asset.browser_download_url;
    } else if (lower.endsWith(".appimage") && !result.linuxAppImage) {
      result.linuxAppImage = asset.browser_download_url;
    }
  }
  return result;
}

export function useLatestRelease() {
  const [os] = useState<DetectedOS>(() => detectUserOS());
  const [release, setRelease] = useState<ReleaseInfo>({
    version: FALLBACK_VERSION,
    releaseUrl: RELEASES_LATEST_URL,
    publishedAt: null,
    assets: {},
  });

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch(
          `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
          { headers: { Accept: "application/vnd.github+json" } }
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          tag_name?: string;
          html_url?: string;
          published_at?: string;
          assets?: ReleaseAsset[];
        };
        if (cancelled) return;
        setRelease({
          version: data.tag_name || FALLBACK_VERSION,
          releaseUrl: data.html_url || RELEASES_LATEST_URL,
          publishedAt: data.published_at ?? null,
          assets: matchAssets(data.assets ?? []),
        });
      } catch {
        // Offline or rate-limited — fallback stays valid.
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const primaryDownloadUrl =
    os === "windows"
      ? release.assets.winExe || release.releaseUrl
      : os === "macos"
        ? release.assets.macArm || release.assets.macIntel || release.releaseUrl
        : release.assets.linuxDeb || release.assets.linuxAppImage || release.releaseUrl;

  return { os, release, primaryDownloadUrl };
}
