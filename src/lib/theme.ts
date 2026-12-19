import { setWindowAppearance } from "@/lib/tauri";
import type { SurfaceStyle, ThemePreference } from "@/types/cleaner";

export type ResolvedTheme = "dark" | "light";

const THEME_STORAGE_KEY = "cleandesk-theme";
const SURFACE_STORAGE_KEY = "cleandesk-surface";

export function isDesktopRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function normalizeSurfaceStyle(raw: unknown): SurfaceStyle {
  if (raw === "glass" || raw === "crystal" || raw === "frosted") return raw;
  return "default";
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === "light") return "light";
  if (pref === "dark") return "dark";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

export function applyThemeToDocument(pref: ThemePreference): ResolvedTheme {
  const resolved = resolveTheme(pref);
  let currentSurface: SurfaceStyle = "default";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = resolved;
    document.documentElement.style.colorScheme = resolved;
    currentSurface = normalizeSurfaceStyle(document.documentElement.dataset.surface);
    if (isDesktopRuntime()) {
      document.documentElement.dataset.desktop = "true";
    }
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, pref);
  } catch {
    // ignore storage restriction
  }
  if (isDesktopRuntime()) {
    void setWindowAppearance(resolved, currentSurface);
  }
  return resolved;
}

export function applySurfaceStyleToDocument(style: SurfaceStyle): SurfaceStyle {
  const normalized = normalizeSurfaceStyle(style);
  let resolvedTheme: ResolvedTheme = "dark";
  if (typeof document !== "undefined") {
    document.documentElement.dataset.surface = normalized;
    resolvedTheme = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    if (isDesktopRuntime()) {
      document.documentElement.dataset.desktop = "true";
    }
  }
  try {
    localStorage.setItem(SURFACE_STORAGE_KEY, normalized);
  } catch {
    // ignore storage restriction
  }
  if (isDesktopRuntime()) {
    void setWindowAppearance(resolvedTheme, normalized);
  }
  return normalized;
}

export function getInitialStoredTheme(): ThemePreference {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === "light" || raw === "dark" || raw === "system") return raw;
  } catch {
    // ignore storage restriction
  }
  return "dark";
}

export function getInitialStoredSurfaceStyle(): SurfaceStyle {
  try {
    return normalizeSurfaceStyle(localStorage.getItem(SURFACE_STORAGE_KEY));
  } catch {
    // ignore storage restriction
  }
  return "default";
}
