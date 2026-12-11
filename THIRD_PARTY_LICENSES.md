# Third-Party Open-Source Licenses

CleanDesk is licensed under **GNU General Public License v3.0 (GPL-3.0-only)** and builds upon the following open-source libraries (all GPL-3.0 compatible):

## Rust Core & Desktop Runtime

| Crate | License | Purpose |
| :--- | :--- | :--- |
| `tauri` v2 & official Tauri plugins (`dialog`, `opener`, `updater`) | MIT OR Apache-2.0 | Cross-platform desktop application shell |
| `blake3` | CC0-1.0 OR Apache-2.0 OR Apache-2.0 WITH LLVM-exception | Fast 3-stage duplicate file hashing |
| `jwalk` | MIT | Parallel directory traversal |
| `rayon` | MIT OR Apache-2.0 | Data-parallelism worker pool |
| `trash` | MIT | Safe OS Trash / Recycle Bin deletion |
| `sysinfo` | MIT | Cross-platform mounted disk & volume stats |
| `directories` | MIT OR Apache-2.0 | OS-standard home/cache/config paths |
| `serde` & `serde_json` | MIT OR Apache-2.0 | IPC & config serialization |
| `chrono` | MIT OR Apache-2.0 | Audit log & health check timestamps |
| `thiserror` | MIT OR Apache-2.0 | Structured Rust error definitions |
| `tokio` | MIT | Async runtime for Tauri commands |

## Frontend UI

| Package | License | Purpose |
| :--- | :--- | :--- |
| `react` & `react-dom` | MIT | Desktop user interface |
| `tailwindcss` & `@tailwindcss/vite` | MIT | Utility-first styling |
| `lucide-react` | ISC | Vector icon library |
| `zustand` | MIT | Lightweight state management |
| `clsx` & `tailwind-merge` | MIT | Conditional CSS class merging |
| `vite` & `@vitejs/plugin-react` | MIT | Frontend bundler & dev server |
| `typescript` | Apache-2.0 | Static type checking |

> CleanDesk does **not** bundle or invoke any third-party external executables (such as `smartctl`). All S.M.A.R.T. and storage diagnostics are implemented natively using built-in OS APIs and IOCTLs.
