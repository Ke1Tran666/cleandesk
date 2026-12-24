<p align="center">
  <b>English</b> · <a href="README.vi.md">Tiếng Việt</a> · <a href="CHANGELOG.md">Changelog</a>
</p>

<p align="center">
  <img src="src-tauri/icons/icon.png" width="108" alt="CleanDesk">
</p>

<h1 align="center">CleanDesk</h1>

<p align="center">
  <b>Cross-platform disk cleaner, app uninstaller & leftover cleaner, storage analyzer, and native S.M.A.R.T. health monitor.</b><br>
  Built with Rust & Tauri v2 · 100% local-first · Zero telemetry · Open source under GPL-3.0.
</p>

<p align="center">
  <a href="https://github.com/Ke1Tran666/cleandesk/actions/workflows/ci.yml"><img src="https://github.com/Ke1Tran666/cleandesk/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><img src="https://img.shields.io/github/v/release/Ke1Tran666/cleandesk?label=latest%20release&color=10b981" alt="Latest Release"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-1e293b" alt="Windows | macOS | Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-0ea5e9" alt="License GPL-3.0"></a>
</p>

<p align="center">
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Download for Windows</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Download for macOS</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Download for Linux</b></a>
</p>

<p align="center">
  <img src="docs/images/dashboard.png" width="880" alt="CleanDesk Dashboard">
</p>

---

## Disk full again, with no idea where the space went?

Every coding project leaves behind hundreds of megabytes of `node_modules`, gigabytes of Rust `target/` builds, or Python `.venv` environments. Add `npm`/`pip`/`cargo` caches, multi-gigabyte local AI models, bloated installed software with forgotten leftover folders, chat app caches, and scattered duplicate files — and your drive fills up silently.

**CleanDesk** scans fast with a **multi-threaded Rust engine**, classifies every item by safety risk, cleanly uninstalls apps along with their leftovers, visualizes what is eating your storage, and monitors physical drive health across **Windows, macOS, and Linux** — all without bundled third-party binaries or cloud telemetry.

---

## Key Features

### 1. Scan & Cleanup
- **System & App Junk:** OS temp files, crash dumps, diagnostic logs, IDE caches (**VS Code, Cursor**), **Discord, Slack**, **Flatpak / Thumbnail / Mesa Shader** caches (Linux), and **Zalo** (strictly separating *Safe* render/log caches from *Caution* received files).
- **Developer Projects & Package Caches:** Detects `node_modules` (verified sibling `package.json`), Rust `target/` (verified `Cargo.toml`), `.next`/`.nuxt`/`.turbo`, Python `.venv`/`__pycache__`, Xcode `DerivedData`/Simulators (macOS), plus `npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `go`, `gradle`, `nuget`, `homebrew`, `cocoapods`, `playwright`, `cypress`, and `yay` caches.
- **Local AI Models:** Inspects **HuggingFace Hub** (listed per model so you can remove individual unused weights), **Ollama**, **LM Studio**, and **PyTorch Hub**.
- **3-Stage Duplicate File Finder (`BLAKE3`):** Ultra-fast *File Size → 8 KB Partial Hash → Streaming Full BLAKE3* pipeline with smart original-keep recommendations and a **mandatory keep-at-least-1-copy guard**.

### 2. Quick App Uninstaller, Multi-Drive Apps & Leftover Cleaner
- **Cross-Platform & Multi-Drive App Inventory:** Lists installed software with native OS icons across **Windows** (Registry `HKLM64`/`HKLM32`/`HKCU`, native Registry **Microsoft Store** `MSIX`/`UWP`, plus **secondary & external USB/NVMe portable/game apps** with drive badges and offline-drive detection), **macOS** (`/Applications` & `~/Applications` `.app` bundles), and **Linux** (**Flatpak** user/system apps).
- **Safe Native Uninstall:** Launches each app's official native uninstaller (or bundled uninstaller / OS Trash for portable apps; macOS `.app` bundles move safely to Trash; blocks self-uninstalling CleanDesk; hides critical OS/driver runtimes by default).
- **Deep Footprint & Orphaned Leftovers:** Measures actual on-disk install sizes plus associated user data/cache folders (`AppData`, `ProgramData`, `~/Library`, `~/.config`, `~/.cache`, `~/.local/share`, `~/.var/app`), detects stale orphaned leftover folders from previously removed software, and automatically scans for remaining leftovers right after an uninstall finishes.

<p align="center">
  <img src="docs/images/quickApp.png" width="880" alt="CleanDesk Quick App Uninstaller and Deep Leftover Cleaner">
</p>

### 3. Storage Relocator — Move Heavy Folders & Apps Across Drives *(New in `v0.1.2`)*
- **Relocate Without Breaking Apps:** Safely move heavy folders (**ZaloPC**, **Zalo Received Files**, **Telegram Desktop**, **Ollama Models**, **HuggingFace Cache**, **LM Studio Models**, **Downloads**, **Videos**), movable installed apps, or any custom folder from a full system drive to another drive via **NTFS Junction / Unix Symlink** or **Plain Move**.
- **Safe Atomic Workflow & 1-Click Restore:** Verifies running processes and destination free space (50 MB safety buffer), copies and verifies byte/file integrity before swapping, auto-rolls back on error, blocks protected OS/sensitive/runtime folders, and tracks all moves in `relocations.json` for **1-click Restore** (also accessible directly from *Storage Analyzer*).

### 4. Storage Analysis & Drive Health
- **Storage Analyzer:** Interactive **Squarified Treemap** with click-to-drill-down navigation, Top 10 file-extension breakdown, **Large Files** explorer (including an **All / No Size Limit** mode), and **Stale Files (≥ 90 days)** detection.
- **Native Disk Health & S.M.A.R.T. (Zero Third-Party Tools):** Reads **Model, Serial Number, Temperature, SSD Wear %, Power-On Hours, and Media Errors** directly through native OS APIs and IOCTLs (no `smartctl` required):
  - **Internal NVMe & SATA drives** via Win32 `DeviceIoControl`, macOS IOKit/`diskutil`, and Linux `sysfs`/NVMe `ioctl`.
  - **External USB SSDs & HDDs** via native SCSI Pass-Through for **ASMedia USB-NVMe (`0xE6`)** (e.g. ASUS ROG Strix Arion `ESD-S1C`), **Realtek RTL9210 (`0xE4`)**, and **USB-SATA SAT (`0x85`)**.
- **Volume Verification, Repair & SSD TRIM:** Runs built-in OS utilities (`chkdsk /scan`, `chkdsk /f /r`, `defrag /L /U` on Windows; `diskutil verifyVolume/repairVolume` on macOS; `fstrim -v` on Linux) with live streaming logs.

| Storage Analyzer (Interactive Treemap) | Disk Health & Native S.M.A.R.T. |
| :---: | :---: |
| <img src="docs/images/storage.png" alt="CleanDesk Storage Analyzer"> | <img src="docs/images/diskhealth.png" alt="CleanDesk Disk Health and S.M.A.R.T."> |

---

## Application Views

CleanDesk offers both **Basic** (clean everyday workflow) and **Advanced** (full developer & hardware diagnostics) UI modes in the sidebar:

| Section | View | Purpose |
| :--- | :--- | :--- |
| **Overview** | **Dashboard** | Drive usage cards (Used / Total / Free), one-click Quick Scans, and recent cleanup audit history |
| **Scan & Cleanup** | **Full System Scan** | Unified view of system, app, Zalo, developer, and AI items with instant category filtering *(Advanced)* |
| | **Smart Cleaner** | Fast scan focused on OS temp, logs, app caches, and Zalo caches |
| | **Dev & AI Cleaner** | Package caches, project build artifacts (with stale `≥ N days` filter), and local AI models *(Advanced)* |
| | **Duplicate Finder** | Multi-folder 3-stage `BLAKE3` deduplication with safe original protection |
| | **Quick App Uninstaller** | Native app removal, Deep Footprint measurement, related AppData inspection, and orphaned leftover cleanup |
| **Storage & Diagnostics** | **Storage Analyzer** | Interactive Treemap drill-down, extension breakdown, Large & Stale file views, and 1-click jump to Relocator |
| | **Storage Relocator** | Move heavy app/AI/media folders or installed apps to another drive via Junction/Symlink with 1-click Restore |
| | **Disk Health & S.M.A.R.T.** | Native read-only S.M.A.R.T. sensors, 1-click Admin relaunch, Verify / Repair / SSD TRIM *(Advanced)* |
| **System** | **Roadmap & Settings** | Project roots, protected Whitelist, Dark/Light/System themes, English/Vietnamese UI, Policies & Licenses |

---

## Safety-by-Design

Every deletion request from the UI passes through strict validation in [crates/cleaner-core/src/safety.rs](crates/cleaner-core/src/safety.rs):

- **Trash by default:** All cleanups move items to the OS Trash / Recycle Bin so you can restore them anytime. **Permanent Delete** is opt-in only and requires explicit double confirmation.
- **3-tier risk classification:** Only **Safe** regenerable caches are pre-selected. **Review** (`node_modules`, AI weights, app leftovers) and **Caution** (Zalo received files, duplicates) always require your explicit selection.
- **Dry-run Preview & Local Audit Log:** Inspect exact target paths before executing; every cleanup and app uninstall session is logged locally to `audit-history.jsonl`.
- **Hardcoded protection & bidirectional whitelist:** OS roots (`C:\Windows`, `Program Files`, `/System`, `/usr`, `/etc`, etc.), `$HOME`, `.git`, `.ssh`, and `.gnupg` are blocked at the core layer; symbolic links and NTFS junctions are never traversed; whitelisted folders and their ancestors cannot be deleted.
- **100% Local-First:** No account, no analytics, no telemetry — fonts (`Inter` & `JetBrains Mono`) are self-hosted and bundled directly in the app.

---

## Lightweight & Low-Memory Footprint

Built with **Tauri v2** (using the OS native WebView instead of bundling Chromium) plus active memory optimization ([src-tauri/src/memory.rs](src-tauri/src/memory.rs)):

- **Tiny installers:** Windows NSIS setup is **~2.2 MB** (`.msi` **~2.9 MB**), macOS `.dmg` is **~2.6–2.8 MB**, and Linux `.deb`/`.rpm` are **~3.4 MB**, compiled with Rust release `LTO + opt-level="s" + strip`.
- **Low-memory runtime on Windows:** Enables official WebView2 `COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW`, suspends rendering (`TrySuspend`) when minimized and idle, and trims unused OS working-set pages on startup, focus loss, and background task completion.

| Package (`v0.1.3`) | Supported OS | Formats | Size |
| :--- | :--- | :--- | :---: |
| **Windows** | Windows 10, 11 (x64) | `.exe` (NSIS EN/VI) · `.msi` | **~2.2 MB** (`.exe`) · **~2.9 MB** (`.msi`) |
| **macOS** | macOS 11+ (Apple Silicon & Intel) | `.dmg` (`aarch64` / `x86_64`) | **~2.6 MB** (ARM64) · **~2.8 MB** (Intel) |
| **Linux** | Ubuntu 22.04+ & x64 distros | `.deb` · `.rpm` · `.AppImage` | **~3.4 MB** (`.deb`/`.rpm`) · **~78 MB** (`.AppImage`) |

### Installation & Permission Notes
- **Windows:**
  - If SmartScreen shows *"Windows protected your PC"* on unsigned community builds, click **More info → Run anyway** (or inspect the source and build locally).
  - Internal NVMe drives report full S.M.A.R.T. telemetry without Administrator rights. For **external USB S.M.A.R.T.** or **`chkdsk` / TRIM**, click **Restart as Administrator** inside *Disk Health*.
- **macOS:**
  - On unsigned builds blocked by Gatekeeper, run `xattr -cr /Applications/CleanDesk.app`.
  - Grant **Full Disk Access** to scan protected app caches (one-click shortcut included in the dashboard banner).
- **Linux:**
  - Make `.AppImage` executable with `chmod +x CleanDesk_*.AppImage`.

---

## Architecture & Tech Stack

The core engine lives in an independent pure-Rust crate (`crates/cleaner-core`) decoupled from the Tauri UI (`src-tauri` + `src`), making it easy to test across all 3 operating systems:

- **Core & Desktop Runtime:** [Rust](https://www.rust-lang.org) + [Tauri v2](https://v2.tauri.app) (streaming progress over `Channel`, least-privilege `capabilities`).
- **Filesystem & Hardware Crates:** [`jwalk`](https://crates.io/crates/jwalk) + [`rayon`](https://crates.io/crates/rayon), [`blake3`](https://crates.io/crates/blake3), [`trash`](https://crates.io/crates/trash), [`sysinfo`](https://crates.io/crates/sysinfo) (`disk`-only feature), [`png`](https://crates.io/crates/png) + [`base64`](https://crates.io/crates/base64), plus native Win32 Registry/Shell/`DeviceIoControl`, macOS `IOKit`, and Linux `ioctl` FFI.
- **Frontend UI:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Lucide Icons + self-hosted `@fontsource-variable/inter` & `jetbrains-mono`.

---

## Build from Source

### Prerequisites
- Rust (stable) & Cargo
- Node.js ≥ 20 & `pnpm` (v12)
- Linux (Ubuntu/Debian) system libraries:
  ```bash
  sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
  ```

### Development & Testing
```bash
pnpm install
pnpm tauri dev
```

```bash
# Run full workspace tests, strict Clippy lints, and frontend build
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
pnpm run build
```

### Packaging
```bash
# Build native installers for the current OS
pnpm tauri build
```
Pushing a `v*.*.*` tag triggers [.github/workflows/release.yml](.github/workflows/release.yml) to automatically build installers for **Windows, macOS (`aarch64` + `x86_64`), and Linux**.

---

## Support CleanDesk

CleanDesk is 100% free, open-source (`GPL-3.0`), and ad-free. If it helps keep your computer clean and fast, you can support ongoing development with a coffee:

| Bank Transfer (Techcombank · VietQR) | MoMo Wallet (Fund · VietQR) |
| :---: | :---: |
| <img src="docs/images/donates/donate-bank.jpg" width="260" alt="Techcombank VietQR - TRAN HUU HUNG"> | <img src="docs/images/donates/donate-momo.jpg" width="260" alt="MoMo VietQR - TRAN HUU HUNG"> |
| **Techcombank** · `6110 3989 89`<br/>`TRAN HUU HUNG` | **MoMo (Dự án nhỏ)** · `PSG2634812800000008`<br/>`TRAN HUU HUNG` |

---

## Documentation & License

- **Release History:** [CHANGELOG.md](CHANGELOG.md) · [CHANGELOG.vi.md](CHANGELOG.vi.md)
- **Roadmap (`v0.2.0` & `v0.3.0`):** [ROADMAP.md](ROADMAP.md)
- **Security & Data Safety Policy:** [SECURITY.md](SECURITY.md)
- **Third-Party Open-Source Licenses:** [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
- **License:** Free and open-source software licensed under **GNU General Public License v3.0 (`GPL-3.0-only`)**. See [LICENSE](LICENSE).
