import { useState } from "react";
import { Download, Github, Menu, Moon, Sun, X } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import type { Lang, SiteContent } from "../data/content";
import { GITHUB_REPO } from "../hooks/useLatestRelease";

interface NavbarProps {
  content: SiteContent["nav"];
  lang: Lang;
  onToggleLang: () => void;
  theme: "dark" | "light";
  onToggleTheme: () => void;
}

export function Navbar({
  content,
  lang,
  onToggleLang,
  theme,
  onToggleTheme,
}: NavbarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const links = [
    { href: "#features", label: content.features },
    { href: "#safety", label: content.safety },
    { href: "#download", label: content.download },
    { href: "#roadmap", label: content.roadmap },
    { href: "#support", label: content.support },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border-subtle bg-surface-canvas/85 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3.5 sm:px-6">
        {/* Brand */}
        <a
          href="#"
          className="flex min-w-0 items-center gap-2 rounded-lg text-fg-primary transition-opacity hover:opacity-90 sm:gap-2.5"
        >
          <BrandLogo className="h-8 w-8 shadow-sm" />
          <span className="truncate text-base font-bold tracking-tight">CleanDesk</span>
        </a>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
          {links.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-lg px-3 py-2 text-sm font-medium text-fg-secondary transition-colors hover:bg-surface-hover hover:text-fg-primary"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex h-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle px-2.5 text-xs font-semibold text-fg-primary transition-colors hover:border-border-default hover:bg-surface-hover"
            title={lang === "vi" ? "Switch to English" : "Chuyển sang Tiếng Việt"}
          >
            {content.switchLang}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle text-fg-secondary transition-colors hover:border-border-default hover:bg-surface-hover hover:text-fg-primary"
            aria-label={content.toggleTheme}
            title={content.toggleTheme}
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <a
            href={`https://github.com/${GITHUB_REPO}`}
            target="_blank"
            rel="noreferrer"
            className="hidden h-9 items-center gap-1.5 rounded-lg border border-border-subtle bg-surface-subtle px-3 text-sm font-medium text-fg-primary transition-colors hover:border-border-default hover:bg-surface-hover sm:inline-flex"
          >
            <Github className="h-4 w-4" />
            <span>{content.github}</span>
          </a>

          <a
            href="#download"
            className="hidden h-9 items-center gap-1.5 rounded-lg bg-brand-gradient px-3.5 text-sm font-semibold text-white cta-glow transition-all hover:brightness-105 sm:inline-flex"
          >
            <Download className="h-4 w-4" />
            <span>{content.downloadCta}</span>
          </a>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface-subtle text-fg-primary md:hidden"
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="border-t border-border-subtle bg-surface-elevated px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-1">
            {links.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-fg-primary hover:bg-surface-hover"
              >
                {item.label}
              </a>
            ))}
          </nav>
          <div className="mt-3 flex gap-2 border-t border-border-subtle pt-3">
            <a
              href={`https://github.com/${GITHUB_REPO}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-border-default bg-surface-subtle px-3 py-2 text-sm font-medium text-fg-primary"
            >
              <Github className="h-4 w-4" />
              <span>{content.github}</span>
            </a>
            <a
              href="#download"
              onClick={() => setMenuOpen(false)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-brand-gradient px-3 py-2 text-sm font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              <span>{content.downloadCta}</span>
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
