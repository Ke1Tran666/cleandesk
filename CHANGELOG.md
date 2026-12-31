<p align="center">
  <b>English</b> · <a href="CHANGELOG.vi.md">Tiếng Việt</a>
</p>

# Changelog

All notable changes to **CleanDesk** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.4] - 2026-12-31

### Added
- **Microsoft Store MSIX Packaging Pipeline (`packaging/msix/`, `PRIVACY.md`, `docs/MICROSOFT_STORE.md`):**
  - Added automated MSIX asset generation (`pnpm msix:assets`) and packaging (`pnpm msix:build`) scripts, Microsoft Store visual assets, submission documentation, and a standalone `PRIVACY.md` policy.

### Changed
- **Windows 11 Native DWM Backdrop & Titlebar Contrast (`backdrop.rs`):**
  - Switched Windows 11 translucent surface styles to native `DWMWA_SYSTEMBACKDROP_TYPE` (Mica / Acrylic) with explicit `DWMWA_CAPTION_COLOR` and `DWMWA_TEXT_COLOR` plus immediate non-client frame repaint (`SetWindowPos` / `RedrawWindow`), keeping legacy Windows 10 fallback intact.
- **Direct Light / Dark Theme Switching (`theme.ts`, `Sidebar.tsx`, `SettingsPage.tsx`, `useCleanerStore.ts`):**
  - Simplified theme preference to direct **Light** and **Dark** modes for immediate, predictable window backdrop and titlebar synchronization.
- Updated version metadata to `0.1.4` across Cargo workspace, `package.json`, `tauri.conf.json`, UI fallbacks, and documentation.

### Fixed
- Fixed Windows titlebar caption controls (`—`, `❐`, `✕`) rendering with low contrast or white-on-white artifacts when toggling between Dark and Light themes or switching surface materials.

---

## [0.1.3] - 2026-12-24

### Added
- **In-App Update Checker & Banner (`updater.rs`, `UpdateBanner.tsx`, `SettingsPage.tsx`):**
  - Checks GitHub Releases (`releases/latest`) asynchronously via `reqwest` (`rustls`), compares SemVer, and automatically selects the best installer for the current OS & CPU architecture (Windows `.exe`/`.msi`, macOS Apple Silicon vs Intel `.dmg`, Linux `.AppImage`/`.deb`/`.rpm`).
  - Detects Microsoft Store (`MSIX`) installs on Windows via `GetCurrentPackageFullName` and routes users directly to Store updates when applicable.
  - Displays a non-intrusive `UpdateBanner` at the top of the app and detailed release notes + one-click download/update controls in *Settings*.
- **High-Speed Batched Trash, Parallel Permanent Delete & Granular Progress (`safety.rs`, `DryRunModal.tsx`, `CleanerPage.tsx`):**
  - Batched consecutive single-file Trash deletions and container-directory cleanups via `trash::delete_all` (10–40× faster on Duplicate Finder and OS Temp cleanups) with automatic binary-split / per-item error fallback for locked files.
  - Parallelized permanent deletion of large root directories using a scoped Rayon thread pool (`build_scoped_pool`) while strictly refusing to follow symlinks or NTFS junctions.
  - Added thread-safe `CleanProgressTracker` emitting throttled live file counts (`scanned_items` / `total_items`), freed bytes, and active target paths.
- **In-App Release History & Bilingual Changelog:**
  - Added structured collapsible release history cards in `RoadmapPage.tsx` (with feature/improvement/fix badges).
  - Added Vietnamese changelog [CHANGELOG.vi.md](CHANGELOG.vi.md) synced with [CHANGELOG.md](CHANGELOG.md).

### Changed
- Updated version metadata to `0.1.3` across Cargo workspace, `package.json`, `tauri.conf.json`, UI fallbacks, and documentation.

---

## [0.1.2] - 2026-12-21

### Added
- **Storage Relocator (`relocator.rs`, `StorageRelocatorPage.tsx`):**
  - Move heavy app/data folders (**ZaloPC**, **Zalo Received Files**, **Telegram Desktop**, **Ollama Models**, **HuggingFace Cache**, **LM Studio Models**, **Downloads**, **Videos**), movable installed apps, or any custom folder from a full drive to another drive.
  - Supports **NTFS Junction / Unix Symlink** (transparent to applications) and **Plain Move**, with copy → integrity verification → atomic swap & automatic rollback on failure.
  - Built-in safety checks: running-process detection, destination free-space margin check (50 MB buffer), strict protection against system/sensitive paths & critical runtimes/antivirus/drivers, Administrator elevation detection for protected install roots, and **1-click Restore** tracked in `relocations.json`.
  - Direct **Move to another drive** action button from *Storage Analyzer* directory rows.
- **Multi-Drive & External Portable App Discovery (`apps.rs`, `apps_deep.rs`, `AppsPage.tsx`):**
  - Discovers standalone/portable apps and game libraries across secondary data drives and external USB/NVMe SSDs (using metadata-only USB bus detection without requiring Admin or write access).
  - Annotates installed apps with drive letter, volume label, external-drive badge, and disconnected/offline drive detection.
  - Safely uninstalls portable apps by invoking bundled uninstallers (when present) or moving folders to OS Trash / Recycle Bin.

### Changed
- **Windows Security / AV Hardening (`health.rs`, `memory.rs`, `apps_deep.rs`):**
  - Switched Windows raw-disk S.M.A.R.T. probes in `health.rs` to strictly **read-only** handles (`GENERIC_READ` / metadata-only `0`), removing `GENERIC_WRITE` and raw SCSI pass-through calls so Windows Security behavior monitoring never misclassifies CleanDesk.
  - Removed cross-process `CreateToolhelp32Snapshot` / `OpenProcess` enumeration from `memory.rs`, trimming only the current Rust host process and relying on official WebView2 `ICoreWebView2_19` / `ICoreWebView2_3` memory APIs.
  - Migrated Windows Microsoft Store (`MSIX`/`UWP`) app discovery in `apps_deep.rs` from spawning PowerShell to native Win32 Registry API (`RegOpenKeyExW` / `RegEnumKeyExW`) for faster scans and cleaner security telemetry.
- Updated version metadata to `0.1.2` across Cargo workspace, `package.json`, `tauri.conf.json`, UI fallbacks, and documentation.

### Fixed
- Guarded Windows-only `ConnectedDriveMeta` fields in `apps_deep.rs` and removed unused non-Windows `configure_hidden_command` stub in `relocator.rs` to keep macOS and Linux CI builds warning-free under `cargo clippy -- -D warnings`.

---

## [0.1.1] - 2026-12-19

### Added
- **Quick App Uninstaller & Deep Leftover Cleaner (`AppsPage`, `apps.rs`, `apps_deep.rs`):**
  - Browse installed software across **Windows** (Registry `HKLM64`/`HKLM32`/`HKCU` + **Microsoft Store** `MSIX`/`UWP`), **macOS** (`/Applications` & `~/Applications` `.app` bundles), and **Linux** (**Flatpak** user/system apps).
  - Native OS icon extraction (`PrivateExtractIconsW`/`ExtractIconExW` on Windows, `sips` on macOS, `hicolor` icons on Linux) with clean fallback tiles.
  - Safe native uninstall flow: launches native OS uninstallers (with optional quiet mode on Windows), moves macOS `.app` bundles safely to Trash, runs `flatpak uninstall` on Linux, and strictly refuses to uninstall CleanDesk itself or accept raw commands from the frontend.
  - **Deep App Scan:** measures true on-disk install footprints, maps per-app related data/cache folders (`AppData`, `ProgramData`, `~/Library`, `~/.config`, `~/.cache`, `~/.local/share`, `~/.var/app`), and detects stale **orphaned leftover folders** (≥ 1 MB & ≥ 14 days untouched) protected by a conservative OS/vendor/toolchain safelist.
  - **Post-Uninstall Leftover Detection:** automatically scans for remaining install/AppData folders immediately after an app finishes uninstalling and offers one-click cleanup through the Dry-run confirmation modal.
- **Native Translucent Window Backdrops & Surface Styles (`backdrop.rs`, `SettingsPage`):**
  - Added 4 customizable surface materials (`default`, `glass`, `crystal`, `frosted`) backed by native OS window effects: Windows Acrylic / Blur / Mica (`MicaDark` / `MicaLight`) and macOS vibrancy (`HudWindow` / `Popover` / `Sidebar` / `UnderWindowBackground`).
  - Enabled transparent window compositing in `tauri.conf.json`, added `surfaceStyle` persistence in `AppConfig` (with backward-compatible defaults for legacy configs), and wired live switching via `set_window_appearance`.
- **Support / Donate Modal & Popover (`DonateModal.tsx`):**
  - Added optional in-app Donate Modal and Sidebar Popover with copyable Techcombank & MoMo VietQR cards, plus matching Support sections in `README.md` and `README.vi.md`.
- **Refreshed Brand Identity:**
  - Added vector `BrandLogo` component, SVG web favicon (`public/favicon.svg`), updated desktop icons (`src-tauri/icons/*`), and `cargo:rerun-if-changed` triggers in `src-tauri/build.rs`.
- **Documentation:**
  - Added `CHANGELOG.md` tracking release history.
  - Updated `README.md`, `README.vi.md`, and `ROADMAP.md` with Quick App Uninstaller coverage and `docs/images/quickApp.png` screenshot.

### Changed
- Recorded completed application uninstall actions in the local cleanup audit log (`audit-history.jsonl`).
- Updated version metadata to `0.1.1` across Cargo workspace, `package.json`, `tauri.conf.json`, and in-app Roadmap/Settings UI.

### Fixed
- Scoped Windows-only imports (`is_self_app`, `is_system_or_runtime_component`, `UninstallAppResult`) in `crates/cleaner-core/src/apps_deep.rs` and added Linux `/opt` directory indexing to prevent cross-platform `unused_imports` / `unused_mut` warnings under `cargo clippy -- -D warnings`.
- Migrated `chunks_exact` / `chunks_exact_mut` calls in `crates/cleaner-core/src/apps.rs` to `as_chunks` / `as_chunks_mut` for Rust 1.100 Clippy compatibility.

---

## [0.1.0] - 2026-12-12

### Added
- **Core Safety-by-Design Engine (`crates/cleaner-core`):**
  - Trash / Recycle Bin deletion by default; Permanent Delete is opt-in with explicit double confirmation.
  - 3-tier risk classification (*Safe*, *Review*, *Caution*), Dry-run preview modal, and local audit logging (`audit-history.jsonl`).
  - Hardcoded protection for OS roots, `$HOME`, `.git`, `.ssh`, `.gnupg`, strict symlink/NTFS junction refusal, and bidirectional user Whitelist protection.
- **System, App, Developer & Local AI Cleaners:**
  - OS temp files, crash dumps, diagnostic logs, VS Code/Cursor/Discord/Slack caches, Linux Flatpak/Thumbnail/Mesa Shader caches, and Zalo (separating *Safe* caches from *Caution* received files).
  - Developer artifacts (`node_modules`, Rust `target/`, `.next`/`.nuxt`/`.turbo`, Python `.venv`/`__pycache__`, Xcode `DerivedData`/Simulators) and package caches (`npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `go`, `gradle`, `nuget`, `homebrew`, `cocoapods`, `playwright`, `cypress`, `yay`).
  - Local AI model inspection for **HuggingFace Hub** (per-model granularity), **Ollama**, **LM Studio**, and **PyTorch Hub**.
- **3-Stage Duplicate File Finder (`BLAKE3`):**
  - Size grouping (`SizeBucket`) → 8 KB partial hash → streaming full `BLAKE3` with smart original-keep recommendations and mandatory keep-at-least-1-copy guard.
- **Storage Analyzer:**
  - Interactive Squarified Treemap with click-to-drill-down navigation, Top 10 file extensions, Large Files explorer (including Unlimited mode), and Stale Files (≥ 90 days) view.
- **Native Disk Health & S.M.A.R.T. Monitor (Zero Third-Party Binaries):**
  - Reads Model, Serial, Temperature, SSD Wear %, Power-On Hours, and Media Errors natively via Win32 `DeviceIoControl`, macOS IOKit/`diskutil`, and Linux `sysfs`/NVMe `ioctl`.
  - External USB bridge support for **ASMedia USB-NVMe (`0xE6`)**, **Realtek RTL9210 (`0xE4`)**, and **USB-SATA SAT (`0x85`)**, plus one-click Administrator relaunch on Windows.
  - Volume verification, repair, and SSD TRIM (`chkdsk`, `defrag /L /U`, `diskutil`, `fstrim`) with live streaming console output.
- **Calm Design System & Low-Memory Desktop Runtime:**
  - Dark / Light / System themes, **Basic / Advanced** UI mode toggle, English & Vietnamese i18n, and bundled offline `Inter` & `JetBrains Mono` fonts.
  - Windows WebView2 low-memory mode (`COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW`), idle/minimized `TrySuspend`/`Resume`, working-set trimming (`ActiveTaskGuard`), and scoped Rayon pools in `cleaner-core`.
  - Cross-platform GitHub Actions CI and Release pipeline for Windows (`.exe`, `.msi`), macOS (`aarch64` & `x86_64` `.dmg`), and Linux (`.deb`, `.rpm`, `.AppImage`).

[0.1.4]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Ke1Tran666/cleandesk/releases/tag/v0.1.0
