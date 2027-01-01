import { BrandLogo } from "./BrandLogo";
import type { Lang, SiteContent } from "../data/content";
import { GITHUB_REPO } from "../hooks/useLatestRelease";

interface FooterProps {
  content: SiteContent["footer"];
  lang: Lang;
  onOpenPrivacy: () => void;
}

export function Footer({ content, lang, onOpenPrivacy }: FooterProps) {
  const repoUrl = `https://github.com/${GITHUB_REPO}`;
  const changelogFile = lang === "vi" ? "CHANGELOG.vi.md" : "CHANGELOG.md";

  return (
    <footer className="border-t border-border-subtle bg-surface-canvas/70 py-12 backdrop-blur-md">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 md:grid-cols-12">
          {/* Brand column */}
          <div className="sm:col-span-2 md:col-span-6">
            <div className="flex items-center gap-2.5">
              <BrandLogo className="h-8 w-8" />
              <span className="text-base font-bold text-fg-primary">CleanDesk</span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-fg-secondary">
              {content.tagline}
            </p>
            <p className="mt-2 font-mono text-xs text-fg-muted">{content.license}</p>
          </div>

          {/* Links */}
          <div className="md:col-span-3">
            <div className="text-xs font-bold tracking-wider text-fg-primary uppercase">
              {content.linksTitle}
            </div>
            <ul className="mt-3 space-y-2 text-sm text-fg-secondary">
              <li>
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-fg-primary"
                >
                  GitHub Repository
                </a>
              </li>
              <li>
                <a
                  href={`${repoUrl}/releases`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-fg-primary"
                >
                  {content.releases}
                </a>
              </li>
              <li>
                <a
                  href={`${repoUrl}/issues`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-fg-primary"
                >
                  {content.issues}
                </a>
              </li>
            </ul>
          </div>

          {/* Docs & Policies */}
          <div className="md:col-span-3">
            <div className="text-xs font-bold tracking-wider text-fg-primary uppercase">
              {content.resourcesTitle}
            </div>
            <ul className="mt-3 space-y-2 text-sm text-fg-secondary">
              <li>
                <button
                  type="button"
                  onClick={onOpenPrivacy}
                  className="transition-colors hover:text-fg-primary"
                >
                  {content.privacyPolicy}
                </button>
              </li>
              <li>
                <a
                  href={`${repoUrl}/blob/main/SECURITY.md`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-fg-primary"
                >
                  {content.securityPolicy}
                </a>
              </li>
              <li>
                <a
                  href={`${repoUrl}/blob/main/${changelogFile}`}
                  target="_blank"
                  rel="noreferrer"
                  className="transition-colors hover:text-fg-primary"
                >
                  {content.changelog}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-border-subtle pt-6 text-xs text-fg-muted">
          © {new Date().getFullYear()} CleanDesk · {content.copyright}
        </div>
      </div>
    </footer>
  );
}
