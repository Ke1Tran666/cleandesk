# CleanDesk

Công cụ dọn dẹp và quản lý dung lượng ổ cứng đa nền tảng (**Windows, macOS, Linux**) dành cho lập trình viên, người dùng AI (vibe coder) và người dùng phổ thông — xây dựng bằng **Tauri v2 (Rust + React/TypeScript)**.

## Tính năng chính (`v0.1.0`)

- **Smart Cleaner:** Quét rác hệ thống và ứng dụng (OS Temp, Logs, cache trình duyệt/IDE, cache Zalo tách rõ mức độ an toàn).
- **Dev & AI Cleaner:** Phát hiện `node_modules` cũ, Rust `target/`, Python `.venv`/`__pycache__`, cache trình quản lý gói (`npm`, `pnpm`, `yarn`, `bun`, `pip`, `uv`, `cargo`, `gradle`, `nuget`, `homebrew`), và các mô hình AI cục bộ (**Ollama**, **HuggingFace**, **LM Studio**).
- **An toàn tuyệt đối (Safety-by-Design):**
  - Mặc định chuyển vào **Thùng rác (Recycle Bin / Trash)** để có thể khôi phục.
  - Phân cấp 3 mức rủi ro: **An toàn** / **Xem xét** / **Cẩn trọng**.
  - Chế độ xem trước (**Dry-run Preview**), danh sách chặn cứng đường dẫn hệ thống, không đi xuyên symlink/NTFS junction, hỗ trợ Whitelist tùy chỉnh và Audit Log cục bộ.
- **100% Local-First:** Không telemetry, không gửi dữ liệu ra ngoài.

## Lộ trình tiếp theo (`v0.2.0`)

- **Storage Analyzer:** Biểu đồ Treemap phân tích thư mục chiếm dung lượng lớn & tìm file cũ.
- **Duplicate Finder:** Tìm file trùng lặp 3 tầng siêu nhanh với `blake3`.
- **Disk Health:** Đọc thông số S.M.A.R.T. chi tiết đa nền tảng.

## Phát triển cục bộ

### Yêu cầu
- Rust (stable) & Cargo
- Node.js >= 20 & `pnpm`
- Trên Linux (Ubuntu/Debian): `libwebkit2gtk-4.1-dev build-essential curl wget file libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev`

### Chạy dự án
```bash
pnpm install
pnpm tauri dev
```

### Chạy kiểm thử lõi Rust
```bash
cargo test --workspace
cargo clippy --workspace --all-targets
```

## Đóng gói & Phát hành

Dự án tích hợp sẵn GitHub Actions tại `.github/workflows/release.yml` để tự động build bộ cài cho **Windows** (`.exe`/`.msi`), **macOS** (`.dmg`) và **Linux** (`.AppImage`/`.deb`/`.rpm`) khi đẩy tag `v*.*.*`.

> **Lưu ý cài đặt khi chưa ký số thương mại:**
> - **Windows:** Nếu thấy cảnh báo *Windows protected your PC*, chọn **More info -> Run anyway** (hoặc kiểm tra mã nguồn / tự build).
> - **macOS:** Nếu bị Gatekeeper chặn trên bản chưa Notarize, chạy `xattr -cr /Applications/CleanDesk.app`.

## Giấy phép

Phát hành theo giấy phép **GPL-3.0-only**. Xem thêm tệp [LICENSE](./LICENSE).
