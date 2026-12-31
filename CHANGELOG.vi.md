<p align="center">
  <a href="CHANGELOG.md">English</a> · <b>Tiếng Việt</b>
</p>

# Nhật ký thay đổi (Changelog)

Mọi thay đổi đáng chú ý của **CleanDesk** đều được ghi nhận đầy đủ tại tệp này.

Định dạng tuân theo chuẩn [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) và đánh số phiên bản theo [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [0.1.4] - 2026-12-31

### Tính năng mới
- **Quy trình đóng gói Microsoft Store MSIX (`packaging/msix/`, `PRIVACY.md`, `docs/MICROSOFT_STORE.md`):**
  - Bổ sung bộ script tự động tạo bộ ảnh chuẩn Store (`pnpm msix:assets`) và đóng gói `.msix` (`pnpm msix:build`), tài liệu hướng dẫn phát hành lên Microsoft Store và tệp chính sách quyền riêng tư độc lập `PRIVACY.md`.

### Thay đổi
- **Nâng cấp hiệu ứng nền DWM gốc Windows 11 & Độ tương phản thanh tiêu đề (`backdrop.rs`):**
  - Chuyển sang dùng `DWMWA_SYSTEMBACKDROP_TYPE` (Mica / Acrylic gốc của Windows 11) kết hợp thiết lập rõ `DWMWA_CAPTION_COLOR`, `DWMWA_TEXT_COLOR` và vẽ lại khung cửa sổ tức thì (`SetWindowPos` / `RedrawWindow`), vẫn giữ fallback cho Windows 10.
- **Tinh gọn chuyển đổi giao diện Sáng / Tối trực tiếp (`theme.ts`, `Sidebar.tsx`, `SettingsPage.tsx`, `useCleanerStore.ts`):**
  - Chuyển nút đổi chủ đề sang chế độ **Sáng / Tối** trực tiếp để đồng bộ nền trong suốt và thanh tiêu đề tức thì, tránh lệch trạng thái.
- Nâng phiên bản lên `0.1.4` đồng bộ trên Cargo workspace, `package.json`, `tauri.conf.json`, giao diện và tài liệu.

### Sửa lỗi
- Khắc phục lỗi các nút điều khiển thanh tiêu đề Windows (`—`, `❐`, `✕`) bị mờ hoặc trùng màu trắng trên nền trắng khi chuyển qua lại giữa chế độ Tối ↔ Sáng hoặc đổi chất liệu bề mặt.

---

## [0.1.3] - 2026-12-24

### Tính năng mới
- **Kiểm tra cập nhật & Banner thông báo ngay trong ứng dụng (`updater.rs`, `UpdateBanner.tsx`, `SettingsPage.tsx`):**
  - Tự động kiểm tra bản phát hành mới nhất từ GitHub Releases (`releases/latest`) qua `reqwest` (`rustls`), so sánh SemVer và tự chọn bộ cài phù hợp nhất theo hệ điều hành & kiến trúc CPU (Windows `.exe`/`.msi`, macOS Apple Silicon / Intel `.dmg`, Linux `.AppImage`/`.deb`/`.rpm`).
  - Tự động nhận diện bản cài đặt từ **Microsoft Store (`MSIX`)** trên Windows qua `GetCurrentPackageFullName` để điều hướng cập nhật thẳng trên Store.
  - Hiển thị `UpdateBanner` gọn gàng ở đầu ứng dụng cùng ghi chú phát hành (Release Notes) và nút tải/cập nhật 1 chạm trong *Cài đặt*.
- **Tăng tốc dọn rác theo lô, xóa đa luồng & tiến độ chi tiết từng tệp (`safety.rs`, `DryRunModal.tsx`, `CleanerPage.tsx`):**
  - Gom nhóm các thao tác chuyển Thùng rác bằng `trash::delete_all` (nhanh hơn **10–40×** khi dọn file trùng lặp hoặc thư mục Temp nhiều tệp nhỏ), tự động tách đôi / xử lý lẻ khi gặp tệp đang bị khóa.
  - Xóa vĩnh viễn song song thư mục lớn bằng scoped Rayon thread pool (`build_scoped_pool`) nhưng vẫn giữ nguyên cam kết không bao giờ đi xuyên symlink hoặc NTFS junction.
  - Thêm `CleanProgressTracker` đa luồng phát tín hiệu tiến độ trực tiếp theo từng tệp (`scanned_items` / `total_items`), dung lượng đã giải phóng và đường dẫn đang xử lý.
- **Lịch sử phiên bản trong ứng dụng & Changelog song ngữ:**
  - Nâng cấp trang *Lộ trình (`RoadmapPage.tsx`)* với thẻ lịch sử các phiên bản đã phát hành kèm nhãn *Tính năng / Cải tiến / Sửa lỗi*.
  - Bổ sung bản tiếng Việt [CHANGELOG.vi.md](CHANGELOG.vi.md) đồng bộ với [CHANGELOG.md](CHANGELOG.md).

### Thay đổi
- Nâng phiên bản lên `0.1.3` đồng bộ trên Cargo workspace, `package.json`, `tauri.conf.json`, giao diện và tài liệu.

---

## [0.1.2] - 2026-12-21

### Tính năng mới
- **Chuyển lưu trữ sang ổ đĩa khác — Storage Relocator (`relocator.rs`, `StorageRelocatorPage.tsx`):**
  - Di chuyển các thư mục nặng (**ZaloPC**, **Zalo Received Files**, **Telegram Desktop**, **Ollama Models**, **HuggingFace Cache**, **LM Studio Models**, **Downloads**, **Videos**), ứng dụng đã cài hoặc thư mục tùy chọn từ ổ đĩa đầy sang ổ đĩa khác.
  - Hỗ trợ tạo **NTFS Junction / Unix Symlink** (trong suốt, ứng dụng vẫn chạy bình thường) hoặc **Di chuyển thuần**, theo quy trình *sao chép → kiểm tra toàn vẹn → hoán đổi nguyên tử* và tự động hoàn tác nếu lỗi.
  - Tích hợp sẵn các lớp bảo vệ: phát hiện ứng dụng đang chạy, kiểm tra dung lượng trống ổ đích (dự phòng tối thiểu 50 MB), chặn cứng thư mục hệ thống/nhạy cảm/runtime/antivirus, nhận diện quyền Administrator và **Hoàn tác 1 chạm** qua `relocations.json`.
  - Thêm nút **Chuyển sang ổ khác** trực tiếp trên từng thư mục trong *Phân tích dung lượng (Storage Analyzer)*.
- **Quản lý ứng dụng đa ổ đĩa & ổ cứng rời Portable (`apps.rs`, `apps_deep.rs`, `AppsPage.tsx`):**
  - Tự phát hiện ứng dụng/game Portable trên ổ phụ và ổ cứng rời USB/NVMe SSD (nhận diện bus USB chỉ đọc metadata, không cần quyền Admin hay quyền ghi).
  - Gắn nhãn ký tự ổ đĩa, tên phân vùng, huy hiệu ổ rời và phát hiện ổ đĩa đang ngắt kết nối (offline).
  - Gỡ cài đặt an toàn ứng dụng Portable qua trình gỡ tích hợp (nếu có) hoặc chuyển thư mục vào Thùng rác (Recycle Bin / Trash).

### Thay đổi
- **Gia cố tương thích Windows Security / Trình diệt virus (`health.rs`, `memory.rs`, `apps_deep.rs`):**
  - Chuyển toàn bộ truy vấn S.M.A.R.T. trên Windows trong `health.rs` sang chế độ **chỉ đọc tuyệt đối** (`GENERIC_READ` / metadata-only `0`), loại bỏ `GENERIC_WRITE` và SCSI pass-through thô để không bao giờ bị Windows Security nhận diện nhầm.
  - Gỡ bỏ `CreateToolhelp32Snapshot` / `OpenProcess` quét tiến trình chéo trong `memory.rs`, chỉ tối ưu working-set của chính tiến trình Rust và dùng API chính thức `ICoreWebView2_19` / `ICoreWebView2_3` cho WebView2.
  - Chuyển quét ứng dụng Microsoft Store (`MSIX`/`UWP`) trong `apps_deep.rs` từ gọi PowerShell sang Win32 Registry API thuần (`RegOpenKeyExW` / `RegEnumKeyExW`), giúp quét nhanh hơn và sạch cảnh báo bảo mật hơn.
- Cập nhật phiên bản lên `0.1.2` trên toàn bộ cấu hình và tài liệu.

### Sửa lỗi
- Bổ sung guard cho các trường chỉ dùng trên Windows của `ConnectedDriveMeta` trong `apps_deep.rs`, bỏ hàm stub dư `configure_hidden_command` trên non-Windows, dùng `jwalk` tuần tự tránh deadlock Rayon pool và xử lý lint `vec_init_then_push` trên Linux trong `relocator.rs`.

---

## [0.1.1] - 2026-12-19

### Tính năng mới
- **Gỡ ứng dụng nhanh & Quét tàn dư sâu (`AppsPage`, `apps.rs`, `apps_deep.rs`):**
  - Liệt kê phần mềm đã cài trên **Windows** (Registry `HKLM64`/`HKLM32`/`HKCU` + **Microsoft Store** `MSIX`/`UWP`), **macOS** (`/Applications` & `~/Applications` `.app`) và **Linux** (**Flatpak** user/system).
  - Trích xuất biểu tượng gốc của hệ điều hành (`PrivateExtractIconsW`/`ExtractIconExW` trên Windows, `sips` trên macOS, icon `hicolor` trên Linux) kèm ô chữ cái dự phòng gọn gàng.
  - Gỡ cài đặt gốc an toàn: gọi trình gỡ chính thức (hỗ trợ chế độ im lặng trên Windows), chuyển `.app` vào Thùng rác trên macOS, chạy `flatpak uninstall` trên Linux, chặn tự gỡ CleanDesk và không bao giờ nhận lệnh thô từ frontend.
  - **Quét sâu (Deep App Scan):** đo dung lượng thực tế trên ổ đĩa, ánh xạ thư mục dữ liệu/cache liên quan (`AppData`, `ProgramData`, `~/Library`, `~/.config`, `~/.cache`, `~/.local/share`, `~/.var/app`) và phát hiện **thư mục tàn dư mồ côi** (≥ 1 MB & ≥ 14 ngày không chạm) với danh sách bảo vệ hệ thống/hãng/toolchain nghiêm ngặt.
  - **Tự quét tàn dư sau khi gỡ:** tự động kiểm tra thư mục cài đặt / AppData còn sót ngay sau khi gỡ ứng dụng và cho phép dọn 1 chạm qua hộp thoại xác nhận Dry-run.
- **Hiệu ứng nền cửa sổ trong suốt gốc (`backdrop.rs`, `SettingsPage`):**
  - Hỗ trợ 4 chất liệu bề mặt (`default`, `glass`, `crystal`, `frosted`) bằng hiệu ứng gốc của HĐH: Windows Acrylic / Blur / Mica (`MicaDark` / `MicaLight`) và macOS Vibrancy (`HudWindow` / `Popover` / `Sidebar` / `UnderWindowBackground`).
  - Bật `transparent: true` trong `tauri.conf.json`, lưu `surfaceStyle` vào `AppConfig` (tương thích ngược với cấu hình cũ) và chuyển đổi trực tiếp không cần khởi động lại qua `set_window_appearance`.
- **Hộp thoại Ủng hộ phát triển (`DonateModal.tsx`):**
  - Bổ sung hộp thoại Donate và popover ở thanh bên với mã VietQR Techcombank & MoMo hỗ trợ sao chép nhanh, kèm mục Ủng hộ trong `README.md` và `README.vi.md`.
- **Nhận diện thương hiệu mới:**
  - Thêm `BrandLogo` vector, `public/favicon.svg`, làm mới bộ icon desktop (`src-tauri/icons/*`) và `cargo:rerun-if-changed` trong `src-tauri/build.rs`.
- **Tài liệu:**
  - Thêm `CHANGELOG.md`, cập nhật `README.md`, `README.vi.md`, `ROADMAP.md` và bổ sung ảnh chụp màn hình `docs/images/quickApp.png`.

### Thay đổi
- Ghi nhận lịch sử gỡ ứng dụng vào nhật ký kiểm toán cục bộ (`audit-history.jsonl`).
- Cập nhật phiên bản lên `0.1.1` trên Cargo workspace, `package.json`, `tauri.conf.json` và giao diện.

### Sửa lỗi
- Giới hạn phạm vi import chỉ dùng trên Windows trong `apps_deep.rs`, thêm quét `/opt` trên Linux để tránh cảnh báo `unused_imports` / `unused_mut` dưới cờ `cargo clippy -- -D warnings`.
- Chuyển `chunks_exact` / `chunks_exact_mut` trong `apps.rs` sang `as_chunks` / `as_chunks_mut` để tương thích Clippy Rust 1.100.

---

## [0.1.0] - 2026-12-12

### Tính năng mới
- **Lõi an toàn Safety-by-Design (`crates/cleaner-core`):**
  - Mặc định xóa vào Thùng rác (Recycle Bin / Trash); Xóa vĩnh viễn chỉ chạy khi chủ động chọn và xác nhận 2 lớp.
  - Phân cấp 3 mức rủi ro (*An toàn*, *Xem xét*, *Cẩn trọng*), hộp thoại xem trước Dry-run và lưu nhật ký cục bộ (`audit-history.jsonl`).
  - Chặn cứng đường dẫn gốc hệ điều hành, `$HOME`, `.git`, `.ssh`, `.gnupg`, từ chối đi xuyên symlink/NTFS junction và bảo vệ Whitelist hai chiều.
- **Dọn rác hệ thống, ứng dụng, lập trình & mô hình AI cục bộ:**
  - File tạm hệ điều hành, crash dumps, log chẩn đoán, cache VS Code/Cursor/Discord/Slack, cache Flatpak/Thumbnail/Mesa Shader (Linux) và Zalo (tách rõ cache *An toàn* với file đã nhận *Cẩn trọng*).
  - Thư mục build dự án (`node_modules`, Rust `target/`, `.next`/`.nuxt`/`.turbo`, Python `.venv`/`__pycache__`, Xcode `DerivedData`/Simulators) và cache gói (`npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `go`, `gradle`, `nuget`, `homebrew`, `cocoapods`, `playwright`, `cypress`, `yay`).
  - Quét mô hình AI cục bộ của **HuggingFace Hub** (tách riêng từng model), **Ollama**, **LM Studio** và **PyTorch Hub**.
- **Quét file trùng lặp 3 tầng (`BLAKE3`):**
  - Gom theo kích thước (`SizeBucket`) → băm nhanh 8 KB đầu/cuối → băm streaming toàn tệp `BLAKE3`, gợi ý giữ bản gốc và khóa an toàn luôn giữ ít nhất 1 bản sao mỗi nhóm.
- **Phân tích dung lượng (Storage Analyzer):**
  - Biểu đồ Squarified Treemap tương tác hỗ trợ đi sâu vào từng thư mục, Top 10 định dạng file, danh sách File lớn (hỗ trợ chế độ Không giới hạn) và File cũ ≥ 90 ngày.
- **Giám sát sức khỏe ổ cứng & S.M.A.R.T. gốc (không dùng công cụ bên thứ 3):**
  - Đọc trực tiếp Model, Serial, Nhiệt độ, % hao mòn SSD, Thời gian chạy và Lỗi media qua Win32 `DeviceIoControl`, macOS IOKit/`diskutil` và Linux `sysfs`/NVMe `ioctl`.
  - Hỗ trợ kiểm tra, sửa lỗi phân vùng và tối ưu SSD TRIM (`chkdsk`, `defrag /L /U`, `diskutil`, `fstrim`) kèm khung log trực tiếp.
- **Giao diện Calm Design System & Tối ưu RAM thấp:**
  - Hỗ trợ theme Tối / Sáng / Theo hệ thống, chuyển đổi chế độ **Cơ bản / Nâng cao**, song ngữ Việt/Anh và đóng gói offline font `Inter` & `JetBrains Mono`.
  - Tối ưu RAM trên Windows với WebView2 `COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW`, tạm ngưng `TrySuspend`/`Resume` khi thu nhỏ, giải phóng working-set (`ActiveTaskGuard`) và scoped Rayon pool trong `cleaner-core`.
  - Thiết lập quy trình CI & phát hành tự động đa nền tảng qua GitHub Actions cho Windows (`.exe`, `.msi`), macOS (`aarch64` & `x86_64` `.dmg`) và Linux (`.deb`, `.rpm`, `.AppImage`).

[0.1.4]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.3...v0.1.4
[0.1.3]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.2...v0.1.3
[0.1.2]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.1...v0.1.2
[0.1.1]: https://github.com/Ke1Tran666/cleandesk/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Ke1Tran666/cleandesk/releases/tag/v0.1.0
