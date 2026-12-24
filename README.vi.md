<p align="center">
  <a href="README.md">English</a> · <b>Tiếng Việt</b> · <a href="CHANGELOG.vi.md">Nhật ký phiên bản</a>
</p>

<p align="center">
  <img src="src-tauri/icons/icon.png" width="108" alt="CleanDesk">
</p>

<h1 align="center">CleanDesk</h1>

<p align="center">
  <b>Công cụ giải phóng dung lượng, gỡ ứng dụng & dọn tàn dư, phân tích ổ đĩa và giám sát sức khỏe S.M.A.R.T. đa nền tảng.</b><br>
  Xây dựng bằng Rust & Tauri v2 · 100% cục bộ · Không telemetry · Mã nguồn mở GPL-3.0.
</p>

<p align="center">
  <a href="https://github.com/Ke1Tran666/cleandesk/actions/workflows/ci.yml"><img src="https://github.com/Ke1Tran666/cleandesk/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><img src="https://img.shields.io/github/v/release/Ke1Tran666/cleandesk?label=b%E1%BA%A3n%20m%E1%BB%9Bi%20nh%E1%BA%A5t&color=10b981" alt="Bản mới nhất"></a>
  <img src="https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-1e293b" alt="Windows | macOS | Linux">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-0ea5e9" alt="License GPL-3.0"></a>
</p>

<p align="center">
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Tải cho Windows</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Tải cho macOS</b></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://github.com/Ke1Tran666/cleandesk/releases/latest"><b>⬇ Tải cho Linux</b></a>
</p>

<p align="center">
  <img src="docs/images/dashboard.png" width="880" alt="Giao diện Tổng quan CleanDesk">
</p>

---

## Ổ cứng đầy dần mà không rõ do đâu?

Mỗi dự án lập trình kéo theo hàng trăm MB `node_modules`, vài GB thư mục `target/` của Rust hay `.venv` của Python. Cộng thêm cache `npm`/`pip`/`cargo`, các mô hình AI cục bộ nặng hàng chục GB, phần mềm đã gỡ nhưng vẫn để lại thư mục tàn dư, cache Zalo và hàng loạt file trùng lặp nằm rải rác — ổ cứng đầy lúc nào không hay.

**CleanDesk** quét nhanh bằng lõi **Rust đa luồng**, phân loại rõ từng mục theo mức độ an toàn, gỡ sạch phần mềm kèm tàn dư, trực quan hóa dung lượng ổ cứng và giám sát phần cứng S.M.A.R.T. gốc trên cả **Windows, macOS và Linux** — không dùng công cụ bên thứ 3 và không thu thập dữ liệu.

---

## CleanDesk làm được gì?

### 1. Quét & Dọn dẹp thông minh
- **Rác hệ thống & ứng dụng:** File tạm hệ điều hành (OS Temp, CrashDumps, Logs), cache IDE (**VS Code, Cursor**), **Discord, Slack**, **Flatpak / Thumbnail / Mesa Shader** (Linux) và **Zalo** (tách riêng cache giao diện mức *An toàn* với thư mục *Zalo Received Files* mức *Cẩn trọng*).
- **Dự án & Cache lập trình:** Quét `node_modules` (xác thực có `package.json`), Rust `target/` (có `Cargo.toml`), `.next`/`.nuxt`/`.turbo`, Python `.venv`/`__pycache__`, Xcode `DerivedData`/Simulators (macOS) và cache của `npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `go`, `gradle`, `nuget`, `homebrew`, `cocoapods`, `playwright`, `cypress`, `yay`.
- **Mô hình AI cục bộ:** Nhận diện **HuggingFace Hub** (tách riêng từng model để chọn xóa lẻ), **Ollama**, **LM Studio** và **PyTorch Hub**.
- **Quét file trùng lặp 3 tầng (`BLAKE3`):** Lọc siêu nhanh theo *Kích thước → Hash 8 KB đầu/cuối → Full BLAKE3 streaming*, tự động gợi ý giữ bản gốc và **khóa an toàn không bao giờ cho xóa sạch tất cả bản sao trong một nhóm**.

### 2. Gỡ ứng dụng nhanh, Ứng dụng ổ rời & Quét tàn dư sâu
- **Quản lý ứng dụng đa nền tảng & đa ổ đĩa:** Liệt kê ứng dụng đã cài kèm biểu tượng gốc trên **Windows** (Registry `HKLM64`/`HKLM32`/`HKCU`, **Microsoft Store** `MSIX`/`UWP` qua Registry thuần, cùng **ứng dụng/game Portable trên ổ phụ & ổ cứng rời USB/NVMe** có gắn nhãn ổ đĩa và cảnh báo ổ ngoại tuyến), **macOS** (`/Applications` & `~/Applications` `.app`) và **Linux** (**Flatpak** user/system).
- **Gỡ cài đặt gốc an toàn:** Gọi trực tiếp trình gỡ cài đặt chính thức (hoặc trình gỡ tích hợp / Thùng rác với app Portable; trên macOS chuyển `.app` vào Thùng rác; chặn tự gỡ CleanDesk; mặc định ẩn thành phần hệ thống/driver quan trọng).
- **Quét sâu dung lượng thực & Tàn dư mồ côi:** Đo tổng dung lượng thực tế gồm thư mục cài đặt và dữ liệu liên quan (`AppData`, `ProgramData`, `~/Library`, `~/.config`, `~/.cache`, `~/.local/share`, `~/.var/app`), phát hiện thư mục tàn dư của phần mềm đã gỡ từ lâu và **tự động quét tàn dư còn sót ngay sau khi gỡ xong ứng dụng**.

<p align="center">
  <img src="docs/images/quickApp.png" width="880" alt="Gỡ ứng dụng nhanh và Quét tàn dư CleanDesk">
</p>

### 3. Chuyển lưu trữ sang ổ đĩa khác (Storage Relocator) *(Mới ở `v0.1.2`)*
- **Giải phóng ổ C mà ứng dụng vẫn chạy bình thường:** Chuyển các thư mục nặng (**ZaloPC**, **Zalo Received Files**, **Telegram Desktop**, **Ollama Models**, **HuggingFace Cache**, **LM Studio Models**, **Downloads**, **Videos**), phần mềm đã cài hoặc thư mục tùy chọn sang ổ đĩa khác bằng **NTFS Junction / Symbolic Link** hoặc **Di chuyển thuần**.
- **Quy trình nguyên tử an toàn & Hoàn tác 1 chạm:** Kiểm tra ứng dụng đang chạy và dung lượng trống ổ đích (dự phòng 50 MB), sao chép → xác thực toàn vẹn tệp trước khi hoán đổi, tự động hoàn tác nếu lỗi, chặn thư mục hệ thống/nhạy cảm và lưu nhật ký `relocations.json` để **Hoàn tác 1 chạm** (hỗ trợ bấm chuyển thẳng từ *Phân tích dung lượng*).

### 4. Phân tích ổ đĩa & Giám sát phần cứng
- **Phân tích dung lượng (Storage Analyzer):** Biểu đồ **Squarified Treemap** tương tác hỗ trợ bấm đi sâu (drill-down) vào từng thư mục, thống kê Top 10 định dạng chiếm dung lượng nhất, danh sách **File lớn** (hỗ trợ chế độ **Tất cả — Không giới hạn**) và **File cũ ≥ 90 ngày**.
- **Sức khỏe ổ cứng & S.M.A.R.T. gốc (không dùng phần mềm bên thứ 3):** Đọc trực tiếp **Model, Serial, Nhiệt độ, % hao mòn SSD, Thời gian chạy, Lỗi media** qua IOCTL/IOKit gốc cho cả:
  - **Ổ NVMe / SATA gắn trong** (Windows Win32 `DeviceIoControl`, macOS IOKit/`diskutil`, Linux `sysfs`/NVMe `ioctl`).
  - **Ổ cứng rời / USB** qua các chip cầu nối phổ biến: **ASMedia USB-NVMe (`0xE6`)** (như ASUS ROG Strix Arion `ESD-S1C`), **Realtek RTL9210 (`0xE4`)** và **USB-SATA SAT (`0x85`)**.
- **Kiểm tra, Sửa lỗi phân vùng & Bảo dưỡng SSD (TRIM):** Chạy trực tiếp tiện ích chuẩn hệ điều hành (`chkdsk /scan`, `chkdsk /f /r`, `defrag /L /U` trên Windows; `diskutil verifyVolume/repairVolume` trên macOS; `fstrim -v` trên Linux) kèm khung log trực tiếp.

| Phân tích dung lượng (Biểu đồ Treemap) | Sức khỏe ổ cứng & S.M.A.R.T. gốc |
| :---: | :---: |
| <img src="docs/images/storage.png" alt="Phân tích dung lượng CleanDesk"> | <img src="docs/images/diskhealth.png" alt="Sức khỏe ổ cứng CleanDesk"> |

---

## Các màn hình trong ứng dụng

CleanDesk hỗ trợ chuyển đổi linh hoạt giữa chế độ **Cơ bản** (gọn gàng cho nhu cầu hằng ngày) và **Nâng cao** (đầy đủ công cụ cho lập trình viên & chẩn đoán phần cứng):

| Phân mục | Màn hình | Chức năng chính |
| :--- | :--- | :--- |
| **Tổng quan** | **Tổng quan** | Thẻ dung lượng (Đã dùng / Tổng / Còn trống), nút quét nhanh 1 chạm và lịch sử dọn dẹp gần đây |
| **Quét & Dọn dẹp** | **Quét toàn bộ hệ thống** | Gộp toàn bộ rác hệ thống, ứng dụng, Zalo, lập trình & AI trên 1 màn hình có lọc theo nhóm *(Nâng cao)* |
| | **Dọn rác thông minh** | Quét nhanh riêng rác hệ thống, log, cache ứng dụng & Zalo |
| | **Dọn rác Lập trình & AI** | Quét riêng package caches, build artifacts (có lọc thư mục cũ `≥ N ngày`) và model AI *(Nâng cao)* |
| | **Quét file trùng lặp** | Chọn nhiều thư mục, chọn ngưỡng dung lượng và dọn bản sao dư thừa an toàn |
| | **Gỡ ứng dụng nhanh** | Gỡ phần mềm bằng trình gốc, quét sâu dung lượng thực, dữ liệu liên quan & dọn tàn dư mồ côi |
| **Ổ đĩa & Giám sát** | **Phân tích dung lượng** | Biểu đồ Treemap drill-down, Top định dạng file, danh sách File lớn & File cũ, nút chuyển nhanh sang ổ khác |
| | **Chuyển lưu trữ (Relocator)** | Di chuyển thư mục ứng dụng/AI/cá nhân hoặc phần mềm sang ổ đĩa khác qua Junction/Symlink & Hoàn tác 1 chạm |
| | **Sức khỏe ổ cứng & S.M.A.R.T.** | Đọc cảm biến S.M.A.R.T. gốc an toàn (read-only), nâng quyền Admin 1 chạm và kiểm tra/sửa lỗi/TRIM *(Nâng cao)* |
| **Hệ thống** | **Lộ trình & Cài đặt** | Quản lý thư mục dự án, danh sách ngoại lệ (Whitelist), Dark/Light/System, Tiếng Việt/English, Chính sách & Giấy phép |

---

## Xóa có sợ mất dữ liệu không?

Mọi lệnh xóa từ giao diện đều phải đi qua lớp kiểm tra [crates/cleaner-core/src/safety.rs](crates/cleaner-core/src/safety.rs) ở lõi Rust:

- **Mặc định chuyển vào Thùng rác (Recycle Bin / Trash):** Luôn khôi phục được nếu cần. Chế độ **Xóa vĩnh viễn** chỉ chạy khi bạn chủ động chọn và tích xác nhận cảnh báo.
- **Phân cấp 3 mức rủi ro rõ ràng:** Chỉ tự động tích chọn mục **An toàn** (cache tái tạo được). Các mục **Xem xét** (`node_modules`, model AI, tàn dư ứng dụng) và **Cẩn trọng** (file nhận từ Zalo, file trùng) luôn để bạn tự quyết định.
- **Xem trước & Chạy thử (Dry-run Preview):** Hiển thị rõ toàn bộ đường dẫn trước khi thực thi và lưu nhật ký cục bộ (`audit-history.jsonl`) cho cả tác vụ dọn rác lẫn gỡ ứng dụng.
- **Chặn cứng đường dẫn nhạy cảm:** Từ chối tuyệt đối thư mục hệ điều hành (`C:\Windows`, `Program Files`, `/System`, `/usr`, `/etc`...), thư mục gốc `$HOME`, `.git`, `.ssh`, `.gnupg`; không đi xuyên symlink / NTFS junction; và bảo vệ **Whitelist hai chiều** (chặn xóa cả thư mục ngoại lệ lẫn thư mục cha chứa nó).
- **100% Local-First:** Không cần đăng nhập, không thu thập telemetry; font chữ (`Inter` & `JetBrains Mono`) được đóng gói cục bộ hoàn toàn offline.

---

## Cài đặt & Tối ưu RAM siêu nhẹ

CleanDesk dùng **Tauri v2** (tận dụng WebView có sẵn của hệ điều hành, không đóng gói kèm cả trình duyệt Chromium như Electron) kết hợp cơ chế tối ưu bộ nhớ chủ động ([src-tauri/src/memory.rs](src-tauri/src/memory.rs)):

- **Bộ cài cực gọn:** Bản cài Windows NSIS chỉ **~2.2 MB** (`.msi` **~2.9 MB**), macOS `.dmg` **~2.6–2.8 MB**, Linux `.deb`/`.rpm` **~3.4 MB** nhờ tối ưu Rust release `LTO + opt-level="s" + strip`.
- **Tiết kiệm RAM trên Windows:** Bật chế độ `COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW` của WebView2, tự tạm ngưng render (`TrySuspend`) khi thu nhỏ cửa sổ và giải phóng working-set RAM nhàn rỗi sau khi khởi động, ẩn cửa sổ hoặc hoàn tất tác vụ nền.

| Gói phát hành (`v0.1.3`) | Hệ điều hành | Định dạng | Dung lượng tham khảo |
| :--- | :--- | :--- | :---: |
| **Windows Installer** | Windows 10, 11 (x64) | `.exe` (NSIS Việt/Anh) · `.msi` | **~2.2 MB** (`.exe`) · **~2.9 MB** (`.msi`) |
| **macOS Bundle** | macOS 11+ (Apple Silicon & Intel) | `.dmg` (`aarch64` / `x86_64`) | **~2.6 MB** (ARM64) · **~2.8 MB** (Intel) |
| **Linux Packages** | Ubuntu 22.04+ & các distro Linux x64 | `.deb` · `.rpm` · `.AppImage` | **~3.4 MB** (`.deb`/`.rpm`) · **~78 MB** (`.AppImage`) |

### Lưu ý cài đặt & cấp quyền
- **Windows:**
  - Nếu thấy cảnh báo *"Windows protected your PC"* do bản cộng đồng chưa mua chứng chỉ ký số thương mại: chọn **More info → Run anyway** (hoặc kiểm toán mã nguồn và tự build).
  - Ổ NVMe gắn trong đọc được S.M.A.R.T. ngay ở quyền user thường. Để đọc S.M.A.R.T. qua **ổ cứng rời USB** hoặc chạy **`chkdsk` / TRIM**, bấm nút **Mở lại với quyền Administrator** ngay trong trang *Sức khỏe ổ cứng*.
- **macOS:**
  - Nếu bị Gatekeeper chặn trên bản chưa Notarize: chạy `xattr -cr /Applications/CleanDesk.app`.
  - Cấp quyền **Full Disk Access** để quét đầy đủ cache ứng dụng (có nút mở thẳng *System Settings* ngay trong app).
- **Linux:**
  - Với `.AppImage`, cấp quyền thực thi bằng `chmod +x CleanDesk_*.AppImage` rồi chạy.

---

## Kiến trúc & Công nghệ

Lõi xử lý được tách thành crate Rust độc lập (`crates/cleaner-core`) khỏi giao diện (`src-tauri` + `src`), giúp kiểm thử chặt chẽ trên cả 3 hệ điều hành và sẵn sàng mở rộng sang bản CLI:

- **Backend & Core:** [Rust](https://www.rust-lang.org) + [Tauri v2](https://v2.tauri.app) (streaming tiến độ qua `Channel`, phân quyền tối thiểu `capabilities`).
- **Xử lý hệ thống tệp & Phần cứng:** [`jwalk`](https://crates.io/crates/jwalk) + [`rayon`](https://crates.io/crates/rayon), [`blake3`](https://crates.io/crates/blake3), [`trash`](https://crates.io/crates/trash), [`sysinfo`](https://crates.io/crates/sysinfo) (chỉ bật feature `disk`), [`png`](https://crates.io/crates/png) + [`base64`](https://crates.io/crates/base64), cùng Win32 Registry/Shell/`DeviceIoControl`, macOS `IOKit` và Linux `ioctl` thuần gốc.
- **Giao diện Desktop:** React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand + Lucide Icons + font cục bộ `@fontsource-variable/inter` & `jetbrains-mono`.

---

## Tự build từ mã nguồn

### Yêu cầu
- Rust (stable) & Cargo
- Node.js ≥ 20 & `pnpm` (v12)
- Trên Linux (Ubuntu/Debian):
  ```bash
  sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev
  ```

### Chạy môi trường phát triển & Kiểm thử
```bash
pnpm install
pnpm tauri dev
```

```bash
# Kiểm thử toàn workspace, kiểm tra cảnh báo Clippy và build frontend
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
pnpm run build
```

### Đóng gói
```bash
# Đóng gói cho hệ điều hành hiện tại
pnpm tauri build
```
Khi đẩy tag `v*.*.*` lên GitHub, workflow [.github/workflows/release.yml](.github/workflows/release.yml) sẽ tự động build trọn bộ cài đặt cho **Windows, macOS (`aarch64` + `x86_64`) và Linux**.

---

## Ủng hộ phát triển CleanDesk

CleanDesk hoàn toàn miễn phí, mã nguồn mở (`GPL-3.0`) và không quảng cáo. Nếu CleanDesk giúp máy tính của bạn gọn gàng hơn, bạn có thể mời tác giả một ly cà phê để tiếp thêm động lực phát triển:

| Chuyển khoản Ngân hàng (Techcombank · VietQR) | Ví MoMo (Quỹ Dự án nhỏ · VietQR) |
| :---: | :---: |
| <img src="docs/images/donates/donate-bank.jpg" width="260" alt="Techcombank VietQR - TRAN HUU HUNG"> | <img src="docs/images/donates/donate-momo.jpg" width="260" alt="MoMo VietQR - TRAN HUU HUNG"> |
| **Techcombank** · `6110 3989 89`<br/>`TRAN HUU HUNG` | **MoMo (Dự án nhỏ)** · `PSG2634812800000008`<br/>`TRAN HUU HUNG` |

---

## Tài liệu liên quan & Giấy phép

- **Lịch sử phiên bản (Changelog):** [CHANGELOG.vi.md](CHANGELOG.vi.md) · [CHANGELOG.md](CHANGELOG.md)
- **Lộ trình phát triển (`v0.2.0` & `v0.3.0`):** [ROADMAP.md](ROADMAP.md)
- **Chính sách bảo mật & an toàn dữ liệu:** [SECURITY.md](SECURITY.md)
- **Thư viện nguồn mở sử dụng:** [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
- **Giấy phép:** CleanDesk là phần mềm mã nguồn mở phát hành theo **GNU General Public License v3.0 (`GPL-3.0-only`)**. Xem toàn văn tại [LICENSE](LICENSE).
