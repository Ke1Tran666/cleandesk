# Hướng dẫn đưa CleanDesk lên Microsoft Store (MSIX)

Tài liệu này hướng dẫn từng bước đóng gói **CleanDesk** dưới dạng gói **MSIX** và nộp lên **Microsoft Partner Center**.

---

## 1. Chuẩn bị trên Microsoft Partner Center

1. Đăng nhập [Microsoft Partner Center](https://partner.microsoft.com/dashboard) → **Apps and games** → **New product** → **MSIX or PWA app**.
2. **Reserve app name**: đăng ký tên `CleanDesk`.
3. Vào **Product management → Product Identity**, sao chép 3 giá trị:
   - `Package/Identity/Name` (ví dụ: `12345YourName.CleanDesk`)
   - `Package/Identity/Publisher` (ví dụ: `CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX`)
   - `PublisherDisplayName` (tên nhà phát hành hiển thị trên Partner Center)
   - `Store ID` (12 ký tự, dạng `9NXXXXXXXXXX`)

---

## 2. Đóng gói file `.msix` chuẩn nộp lên Store

### Cách A: Build trực tiếp trên máy Windows của bạn

```powershell
# (Tùy chọn) Gắn Store Product ID để nút cập nhật mở thẳng trang CleanDesk trên Microsoft Store
$env:CLEANDESK_MS_STORE_ID = "9NXXXXXXXXXX"

# Đóng gói MSIX (KHÔNG cần ký tay — Microsoft Store sẽ tự ký số khi duyệt)
powershell -NoProfile -ExecutionPolicy Bypass -File packaging/msix/build-msix.ps1 `
  -IdentityName "12345YourName.CleanDesk" `
  -Publisher "CN=XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" `
  -PublisherDisplayName "Your Publisher Name"
```

File kết quả sẽ nằm tại:
`target\msix\CleanDesk_<version>_x64.msix`

> Nếu bạn đã vừa chạy `pnpm tauri build` trước đó và không sửa code, có thể thêm `-SkipBuild` để đóng gói ngay trong vài giây.

### Cách B: Tự động build trên GitHub Actions

Vào GitHub Repo → **Settings → Secrets and variables → Actions → Variables** và thêm 4 Repository Variables:
- `MSIX_IDENTITY_NAME`
- `MSIX_PUBLISHER`
- `MSIX_PUBLISHER_DISPLAY_NAME`
- `CLEANDESK_MS_STORE_ID`

Mỗi lần tạo release tag `v*` (hoặc chạy tay workflow `Release CleanDesk`), GitHub Actions sẽ tự tạo artifact `cleandesk-msix-x64` chứa file `.msix` sẵn sàng upload lên Partner Center.

---

## 3. Cài thử trên máy (Sideload) & Kiểm tra bằng WACK

Để tự cài thử `.msix` trên máy Windows trước khi nộp lên Store (cần tự ký bằng chứng chỉ dev):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File packaging/msix/build-msix.ps1 -SkipBuild -SelfSign
```

Sau đó bật **Developer Mode** trong Windows Settings → **System → For developers**, hoặc cài chứng chỉ `CleanDesk MSIX Dev Test` vào `Trusted Root Certification Authorities` (Local Machine) rồi nhấp đúp file `.msix` để cài thử.

> **Lưu ý quan trọng:** Khi upload lên Partner Center, **build lại KHÔNG có cờ `-SelfSign`** với đúng `IdentityName` và `Publisher` từ Partner Center.

Để kiểm tra tự động bằng **Windows App Certification Kit (WACK)**:
- Mở ứng dụng **Windows App Cert Kit** từ Start Menu → chọn **Validate Store App** → trỏ tới file `.msix`.

---

## 4. Điền thông tin khi Submit trên Partner Center

### Privacy Policy URL (Bắt buộc)
Dùng link raw/GitHub tới file `PRIVACY.md` trong repo:
```text
https://github.com/Ke1Tran666/cleandesk/blob/main/PRIVACY.md
```

### System Requirements & Capabilities
- **Target OS:** Windows 10 version 2004 (19041) trở lên / Windows 11 (`x64`).
- **Restricted Capability:** `runFullTrust`.

### Notes for Certification (Copy-paste khi nộp duyệt)

Microsoft yêu cầu giải thích rõ khi app khai báo `runFullTrust`. Bạn có thể dán đoạn sau vào mục **Submission options → Notes for certification**:

```text
CleanDesk is a desktop disk cleanup and developer storage management utility.

1. Why `runFullTrust` is required:
CleanDesk scans local developer caches (npm, pnpm, Cargo, Docker, IDE caches, build artifacts), temporary directories, and user-selected folders across drives, and moves user-selected items to the Windows Recycle Bin. Direct filesystem enumeration and Recycle Bin operations outside the UWP app container require the `runFullTrust` capability.

2. Safety & Privacy:
- All cleanup operations move files to the Recycle Bin by default and require explicit user confirmation.
- Protected system directories and sensitive folders (.git, .ssh, .gnupg) are hardcoded as non-deletable.
- CleanDesk runs 100% locally and collects zero telemetry or personal data.

3. Updates:
When installed from the Microsoft Store, CleanDesk detects its MSIX package identity via `GetCurrentPackageFullName` and disables external installer downloads, deferring all updates to the Microsoft Store.

4. Voluntary Donations:
The optional Donate modal in Settings is strictly for voluntary open-source support and does not unlock any features, content, or functionality.
```

---

## 5. Checklist trước khi bấm Submit

- [ ] `IdentityName` và `Publisher` trong `.msix` khớp **chính xác 100%** với Partner Center → Product Identity.
- [ ] Số phiên bản 4 phần (`0.1.3.0`) cao hơn bản đã nộp trước đó (nếu là bản update).
- [ ] Đã chụp ít nhất **1–4 ảnh screenshot** (tỷ lệ 16:9, khuyến nghị `1920x1080` hoặc `1366x768`) của giao diện CleanDesk để upload lên mục Store listings.
- [ ] Đã điền **Privacy Policy URL** (`https://github.com/Ke1Tran666/cleandesk/blob/main/PRIVACY.md`).
- [ ] Đã hoàn thành bảng câu hỏi **Age ratings** (IARC — chọn Utility, không có nội dung nhạy cảm → sẽ nhận rating 3+ / Everyone).
- [ ] Đã dán **Notes for certification** giải thích `runFullTrust`.
