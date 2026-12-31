# Lộ Trình Phát Triển CleanDesk (Roadmap)

Tài liệu theo dõi các phiên bản đã hoàn thiện và kế hoạch tính năng tiếp theo của **CleanDesk** (Tauri v2 + Rust + React/TypeScript, giấy phép **GPL-3.0-only**).

---

## Đã hoàn thành — `v0.1.4` (Phiên bản hiện tại)

- [x] **Đóng gói Microsoft Store (`packaging/msix/`, `PRIVACY.md`):** Bổ sung pipeline tạo tài nguyên & đóng gói `.msix` (`msix:assets`, `msix:build`) cùng hướng dẫn phát hành Microsoft Store và tệp chính sách quyền riêng tư độc lập.
- [x] **Nâng cấp nền trong suốt DWM gốc Windows 11 & Sửa lỗi thanh tiêu đề (`backdrop.rs`):** Dùng `DWMWA_SYSTEMBACKDROP_TYPE` (Mica/Acrylic) kết hợp `DWMWA_CAPTION_COLOR` / `DWMWA_TEXT_COLOR` để giữ rõ nét các nút tiêu đề (`—`, `❐`, `✕`) ở cả chế độ Sáng và Tối; tinh gọn chuyển đổi trực tiếp Sáng/Tối.

## Đã hoàn thành — `v0.1.3`

- [x] **Kiểm tra cập nhật ngay trong ứng dụng (`updater.rs`, `UpdateBanner.tsx`):** Tự kiểm tra bản phát hành mới nhất từ GitHub Releases, chọn đúng bộ cài theo HĐH/CPU, nhận diện bản cài Microsoft Store (`MSIX`) và hiển thị banner + Release Notes ngay trong *Cài đặt*.
- [x] **Tăng tốc dọn rác 10–40× & Tiến độ chi tiết (`safety.rs`):** Xóa Thùng rác theo lô (`trash::delete_all`), xóa vĩnh viễn song song bằng scoped Rayon pool và phát tiến độ trực tiếp theo từng tệp (`scanned/total`).
- [x] **Nhật ký phiên bản song ngữ:** Bổ sung thẻ lịch sử phiên bản trong trang *Lộ trình* và tệp [CHANGELOG.vi.md](CHANGELOG.vi.md).

## Đã hoàn thành — `v0.1.2`

- [x] **Di chuyển dữ liệu & Ứng dụng sang ổ đĩa khác (`relocator.rs`, `StorageRelocatorPage`):** Chuyển thư mục nặng (ZaloPC, Telegram, Ollama, HuggingFace, LM Studio, Downloads, Videos), ứng dụng đã cài hoặc thư mục bất kỳ sang ổ đĩa khác bằng **NTFS Junction / Symlink** (trong suốt với ứng dụng) hoặc di chuyển thuần; tự kiểm tra tiến trình đang chạy, kiểm tra toàn vẹn tệp, chặn thư mục hệ thống/nhạy cảm và **hoàn tác 1 chạm** qua `relocations.json`.
- [x] **Quản lý ứng dụng đa ổ đĩa & ổ rời USB/Portable (`apps.rs`, `apps_deep.rs`):** Tự phát hiện phần mềm/game Portable trên ổ phụ & ổ cứng rời USB/NVMe, gắn nhãn ổ đĩa/trạng thái ngoại tuyến, chuyển quét Microsoft Store sang Win32 Registry thuần.
- [x] **Tăng cường tương thích Windows Security / AV:** Chuyển toàn bộ truy vấn S.M.A.R.T. sang chế độ chỉ đọc (read-only) và gỡ bỏ quét tiến trình chéo `OpenProcess` trong `memory.rs` để tránh cảnh báo nhầm từ trình diệt virus.

## Đã hoàn thành — `v0.1.1`

- [x] **Gỡ ứng dụng nhanh & Quét tàn dư sâu (`apps.rs`, `apps_deep.rs`, `AppsPage`):** Liệt kê phần mềm đã cài kèm icon gốc trên Windows (Registry + Microsoft Store `MSIX`/`UWP`), macOS (`.app` → Thùng rác) và Linux (Flatpak); đo dung lượng thực + dữ liệu liên quan (`AppData`/`ProgramData`/`~/Library`/`~/.config`), phát hiện thư mục mồ côi (App Leftovers) và tự quét tàn dư ngay sau khi gỡ.
- [x] **Hiệu ứng nền cửa sổ trong suốt (`backdrop.rs`) & Ủng hộ (`DonateModal`):** Hỗ trợ 4 chất liệu bề mặt (`default`, `glass`, `crystal`, `frosted`) bằng Windows Acrylic/Blur/Mica & macOS Vibrancy, cùng hộp thoại Ủng hộ VietQR (Techcombank & MoMo).
- [x] **Nhận diện thương hiệu mới:** Bộ biểu tượng Desktop mới (`icon.ico`, `icon.icns`, PNG), `BrandLogo` SVG và `favicon.svg`.
- [x] **Nhật ký phiên bản:** Bổ sung `CHANGELOG.md` theo chuẩn Keep a Changelog.

## Đã hoàn thành — `v0.1.0`

- [x] **Lõi an toàn dữ liệu (`cleaner-core`):** Xóa mặc định vào Thùng rác (Recycle Bin / Trash), chế độ xem trước Dry-run, chặn cứng đường dẫn hệ thống (`.git`, `.ssh`, `.gnupg`, `$HOME`, Windows/macOS/Linux system roots), không đi xuyên symlink/NTFS junction, bảo vệ Whitelist hai chiều và ghi Audit Log cục bộ.
- [x] **Quét toàn bộ, Dọn rác thông minh & Lập trình/AI:** Hỗ trợ Windows, macOS, Linux; quét OS Temp, Logs, Zalo (tách rõ mức an toàn), IDE caches, package caches (`npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `go`, `gradle`, `nuget`, `homebrew`), project artifacts (`node_modules`, `target`, `.venv`) và model AI cục bộ (`HuggingFace`, `Ollama`, `LM Studio`, `PyTorch`).
- [x] **Quét file trùng lặp 3 tầng (`BLAKE3`):** Gom theo kích thước → băm nhanh 8 KB đầu/cuối → băm toàn tệp streaming, khóa an toàn luôn giữ ít nhất 1 bản gốc mỗi nhóm.
- [x] **Phân tích dung lượng (Storage Analyzer):** Biểu đồ Squarified Treemap tương tác hỗ trợ drill-down, thống kê Top 10 định dạng file, danh sách File lớn (hỗ trợ chế độ *Tất cả — Không giới hạn*) và File cũ `>= 90 ngày`.
- [x] **Sức khỏe ổ cứng & S.M.A.R.T. gốc (không dùng bên thứ 3):** Đọc trực tiếp NVMe/SATA nội bộ và ổ cứng rời USB (ASMedia `0xE6` như ROG ESD-S1C, Realtek `0xE4`, SAT `0x85`) qua Win32 IOCTL / macOS IOKit / Linux ioctl + nâng quyền Administrator 1-click.
- [x] **Kiểm tra, Sửa lỗi phân vùng & Tối ưu SSD (TRIM):** Tích hợp `chkdsk /scan`, `chkdsk /f /r`, `defrag /L /U` (Windows), `diskutil` (macOS), `fstrim` (Linux) kèm log trực tiếp.
- [x] **Chính sách, Giấy phép & Đóng gói:** Tích hợp Privacy Policy, Safety Disclaimer, toàn văn GNU GPL v3.0, Third-Party Licenses, song ngữ Việt/Anh, Dark/Light mode và bộ cài Windows `.exe` (NSIS) + `.msi`.

---

## Kế hoạch tiếp theo — `v0.2.0`

### 1. Docker, WSL2 & Trình giả lập Cleaner
- [ ] Quét và dọn Docker unused images, build cache, stopped containers và dangling volumes (gọi Docker CLI cục bộ an toàn).
- [ ] Phát hiện tệp đĩa ảo **WSL2 (`ext4.vhdx`)** phình dung lượng trên Windows và hỗ trợ quy trình nén/thu gọn an toàn.
- [ ] Quét cache **Android SDK / AVD Emulator**, **Adobe Media Cache** (Premiere / After Effects) và **Steam / Epic Shader Cache**.

### 2. Nâng cấp Sửa lỗi ổ đĩa & Chẩn đoán S.M.A.R.T.
- [ ] Đọc cả ký tự `\r` trong `repair.rs` để hiển thị **thanh tiến độ `%` và `ETA` nhảy theo thời gian thực** trong `chkdsk` Stage 4 & Stage 5.
- [ ] Tách rõ 2 chế độ: **Sửa lỗi nhanh (`chkdsk /f` — vài giây)** và **Quét sâu toàn bề mặt / Bad Sector (`chkdsk /f /r` — 10–25 phút)**.
- [ ] Bổ sung **S.M.A.R.T. Short Self-Test (~2 phút)** bằng IOCTL gốc.

### 3. Dọn Cache Trình duyệt
- [ ] Quét riêng **Cache trình duyệt** (Chrome, Edge, Brave, Firefox, Arc) — cam kết **không đụng vào Cookie, Mật khẩu, Lịch sử và Bookmark**.
- [x] Phát hiện thư mục "mồ côi" (App Leftovers) còn sót lại trong `%APPDATA%` / `%LOCALAPPDATA%` / `~/Library/Application Support` sau khi gỡ phần mềm *(đã phát hành ở `v0.1.1`)*.

### 4. Cảnh báo thông minh & Khay hệ thống (System Tray)
- [ ] Tùy chọn thu gọn ứng dụng xuống System Tray (mặc định tắt để giữ nguyên tắc không chạy nền ngoài ý muốn).
- [ ] Cảnh báo nhẹ khi phân vùng đầy `>= 90%` hoặc khi nhiệt độ SSD/NVMe vượt ngưỡng cấu hình (ví dụ `>= 70 °C`).
- [ ] Nhắc lịch dọn dẹp định kỳ (hàng tuần / hàng tháng).

---

## Tầm nhìn mở rộng — `v0.3.0`

- [ ] **`cleandesk-cli`:** Xuất bản bản dòng lệnh dùng chung lõi `cleaner-core` (`cleandesk scan --dev`, `cleandesk clean --safe --dry-run`) cho terminal, CI và máy chủ Linux qua SSH.
- [ ] **Custom Rules Engine (JSON/YAML):** Cho phép người dùng tự khai báo và chia sẻ bộ quy tắc dọn rác tùy chỉnh mà không cần biên dịch lại Rust.
- [ ] **Ký số & Phân phối chính thức đa kênh:**
  - [x] Đổi `identifier` trong `tauri.conf.json` từ `com.cleandesk.app` sang `com.cleandesk.desktop` (tránh xung đột đuôi `.app` trên macOS).
  - Bật chữ ký Auto-Updater (`ed25519`) trên GitHub Releases.
  - Đăng ký chứng chỉ ký số Windows miễn phí cho mã nguồn mở GPL-3.0 qua **SignPath.io Foundation**.
  - Phát hành qua **Winget** (Windows), **Homebrew Cask** (macOS) và **Flathub / AUR** (Linux).
