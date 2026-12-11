import type { Lang } from "@/i18n/translations";

export type PolicyTab = "privacy" | "safety" | "license" | "third_party";

export interface PolicySection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
}

export interface PolicyDocument {
  id: PolicyTab;
  title: string;
  shortDesc: string;
  updatedAt: string;
  sections: PolicySection[];
}

export const policyDocuments: Record<Lang, Record<PolicyTab, PolicyDocument>> = {
  vi: {
    privacy: {
      id: "privacy",
      title: "Chính sách Quyền riêng tư",
      shortDesc: "100% chạy cục bộ, không thu thập dữ liệu hay telemetry.",
      updatedAt: "Hiệu lực từ phiên bản v0.1.0",
      sections: [
        {
          heading: "1. Cam kết Local-First (Không thu thập dữ liệu)",
          paragraphs: [
            "CleanDesk hoạt động hoàn toàn trên máy tính của bạn. Ứng dụng không thu thập, không lưu trữ trên máy chủ và không chia sẻ bất kỳ dữ liệu cá nhân, tên tệp tin, đường dẫn thư mục, lịch sử quét hay thông số phần cứng nào của bạn.",
          ],
          bullets: [
            "Không gắn mã theo dõi (analytics / telemetry / crash tracking ngầm).",
            "Không yêu cầu tài khoản đăng nhập hoặc kích hoạt trực tuyến.",
            "Toàn bộ quá trình quét và dọn dẹp đều thực thi cục bộ bằng lõi Rust.",
          ],
        },
        {
          heading: "2. Dữ liệu được lưu cục bộ trên máy bạn",
          paragraphs: [
            "CleanDesk chỉ lưu hai tệp tin nhỏ trong thư mục dữ liệu ứng dụng trên chính máy của bạn để phục vụ hoạt động hằng ngày:",
          ],
          bullets: [
            "config.json: Lưu ngôn ngữ, giao diện sáng/tối, thư mục dự án và danh sách Whitelist do bạn cấu hình.",
            "audit-history.jsonl: Nhật ký cục bộ ghi lại thời gian, dung lượng và đường dẫn các mục bạn đã dọn để tiện đối chiếu hoặc khôi phục từ Thùng rác.",
          ],
        },
        {
          heading: "3. Kết nối mạng duy nhất",
          paragraphs: [
            "CleanDesk chỉ tạo kết nối mạng khi bạn chủ động bấm \"Kiểm tra bản mới\" (hoặc bật kiểm tra cập nhật) để tải tệp metadata phát hành (latest.json) từ GitHub Releases. Không có dữ liệu người dùng nào được đính kèm trong yêu cầu này.",
          ],
        },
      ],
    },
    safety: {
      id: "safety",
      title: "An toàn dữ liệu & Miễn trừ trách nhiệm",
      shortDesc: "Cơ chế bảo vệ đa lớp, phân cấp rủi ro và phạm vi trách nhiệm.",
      updatedAt: "Hiệu lực từ phiên bản v0.1.0",
      sections: [
        {
          heading: "1. Cơ chế bảo vệ tích hợp trong lõi Rust",
          bullets: [
            "Mặc định chuyển vào Thùng rác (Recycle Bin / Trash): Mọi thao tác dọn dẹp mặc định đều đưa tệp vào Thùng rác của hệ điều hành để bạn có thể khôi phục nếu cần.",
            "Chặn cứng đường dẫn nhạy cảm: Hệ điều hành (Windows, Program Files, /System, /usr, /etc...), thư mục gốc người dùng, .git, .ssh và .gnupg luôn bị chặn xóa ở tầng lõi.",
            "Không đi xuyên Symlink / NTFS Junction: Tránh xóa nhầm dữ liệu liên kết từ ổ đĩa hoặc thư mục khác.",
            "Bảo vệ Whitelist hai chiều: Mọi thư mục trong Whitelist lẫn thư mục cha chứa nó đều bị từ chối xóa.",
          ],
        },
        {
          heading: "2. Phân cấp mức độ rủi ro",
          bullets: [
            "An toàn (Safe): File tạm và cache thuần túy có thể tự tạo lại ngay (Temp, Logs, cache gói npm/pip/cargo, cache giao diện ứng dụng).",
            "Xem xét (Review): Dữ liệu tạo lại tốn thời gian hoặc băng thông (node_modules, Rust target, Python .venv, mô hình AI cục bộ như Ollama/HuggingFace).",
            "Cẩn trọng (Caution): Dữ liệu ứng dụng có thể chứa tệp cá nhân (ví dụ: Zalo Received Files). Các mục này không bao giờ được tự động tích chọn.",
          ],
        },
        {
          heading: "3. Trách nhiệm người dùng & Miễn trừ",
          paragraphs: [
            "Trước khi thực thi, hãy luôn kiểm tra kỹ danh sách đường dẫn trong hộp thoại Dry-run Preview và sao lưu dữ liệu quan trọng. Chế độ \"Xóa vĩnh viễn\" (Permanent Delete) bỏ qua Thùng rác và không thể hoàn tác.",
            "CleanDesk được cung cấp theo nguyên trạng (\"AS IS\") mà không có bất kỳ bảo đảm rõ ràng hay ngầm định nào. Tác giả và cộng đồng đóng góp không chịu trách nhiệm pháp lý đối với tổn thất dữ liệu phát sinh do người dùng chủ động xác nhận xóa hoặc cấu hình sai phạm vi quét.",
          ],
        },
      ],
    },
    license: {
      id: "license",
      title: "Giấy phép Mã nguồn mở (GPL-3.0)",
      shortDesc: "Quyền tự do sử dụng, kiểm tra mã nguồn, sửa đổi và chia sẻ.",
      updatedAt: "SPDX: GPL-3.0-only",
      sections: [
        {
          heading: "1. Quyền của bạn theo GNU GPL v3.0",
          paragraphs: [
            "CleanDesk là phần mềm tự do mã nguồn mở phát hành theo giấy phép GNU General Public License v3.0 (GPL-3.0-only).",
          ],
          bullets: [
            "Tự do sử dụng cho mục đích cá nhân, học tập và công việc mà không mất phí bản quyền.",
            "Tự do đọc, kiểm toán mã nguồn để xác minh tính minh bạch và an toàn của các quy tắc dọn dẹp.",
            "Tự do sửa đổi, biên dịch lại và phân phối bản tùy biến cho cộng đồng.",
          ],
        },
        {
          heading: "2. Điều kiện phân phối lại (Copyleft)",
          bullets: [
            "Mọi bản phân phối lại hoặc sản phẩm phái sinh từ mã nguồn CleanDesk phải giữ nguyên giấy phép GPL-3.0 và công khai mã nguồn tương ứng.",
            "Phải giữ nguyên thông báo bản quyền, thông báo giấy phép và ghi chú các thay đổi đã thực hiện.",
          ],
        },
        {
          heading: "3. Không bảo hành (No Warranty)",
          paragraphs: [
            "Phần mềm được phân phối với hy vọng mang lại giá trị hữu ích nhưng KHÔNG KÈM BẤT KỲ BẢO HÀNH NÀO, kể cả bảo hành ngầm định về khả năng thương mại hay sự phù hợp cho một mục đích cụ thể.",
            "Toàn văn giấy phép GNU General Public License v3.0 đầy đủ (674 dòng) được đính kèm trong tệp LICENSE ở thư mục gốc mã nguồn và phát hành cùng bộ cài đặt.",
          ],
        },
      ],
    },
    third_party: {
      id: "third_party",
      title: "Giấy phép Thư viện Nguồn mở",
      shortDesc: "Danh sách các thư viện Rust & React mã nguồn mở được sử dụng trong CleanDesk.",
      updatedAt: "Tương thích GPL-3.0",
      sections: [
        {
          heading: "1. Các thư viện Rust (Lõi & Desktop)",
          bullets: [
            "Tauri v2 & các plugin chính thức (dialog, opener, updater) — MIT / Apache-2.0",
            "blake3 (băm siêu tốc tìm file trùng) — CC0-1.0 / Apache-2.0",
            "jwalk, rayon, trash, sysinfo, directories, serde, chrono, thiserror, tokio — MIT / Apache-2.0",
          ],
        },
        {
          heading: "2. Các thư viện Giao diện (Frontend)",
          bullets: [
            "React 19, Vite, Tailwind CSS v4, Zustand, clsx, tailwind-merge — MIT",
            "Lucide Icons — ISC",
            "TypeScript — Apache-2.0",
          ],
        },
        {
          heading: "3. Không đóng gói công cụ bên thứ 3",
          paragraphs: [
            "CleanDesk không đóng gói hay gọi công cụ đọc ổ cứng bên thứ 3 (như smartctl). Toàn bộ đọc S.M.A.R.T., USB-NVMe, USB-SATA và kiểm tra phân vùng đều gọi trực tiếp API/IOCTL gốc của hệ điều hành.",
          ],
        },
      ],
    },
  },
  en: {
    privacy: {
      id: "privacy",
      title: "Privacy Policy",
      shortDesc: "100% local-first execution with zero data collection or telemetry.",
      updatedAt: "Effective from v0.1.0",
      sections: [
        {
          heading: "1. Local-First Commitment (Zero Telemetry)",
          paragraphs: [
            "CleanDesk runs entirely on your local device. The application does not collect, transmit, store remotely, or share any personal data, file names, directory paths, scan histories, or hardware identifiers.",
          ],
          bullets: [
            "No background analytics, telemetry, or hidden crash trackers.",
            "No account sign-in or online activation required.",
            "All scanning and cleanup logic executes locally inside the Rust core.",
          ],
        },
        {
          heading: "2. Locally Stored Application Files",
          paragraphs: [
            "CleanDesk only stores two small files in your local OS application data directory:",
          ],
          bullets: [
            "config.json: Stores your language, theme, developer project roots, and custom whitelist.",
            "audit-history.jsonl: Local cleanup audit log recording timestamps, freed sizes, and paths so you can review or restore items from Trash.",
          ],
        },
        {
          heading: "3. Optional Update Network Request",
          paragraphs: [
            "CleanDesk only accesses the network when checking for updates (fetching latest.json from GitHub Releases). No user or filesystem metadata is ever sent.",
          ],
        },
      ],
    },
    safety: {
      id: "safety",
      title: "Data Safety & Disclaimer",
      shortDesc: "Multi-layer safety guards, risk tiers, and limitation of liability.",
      updatedAt: "Effective from v0.1.0",
      sections: [
        {
          heading: "1. Safety Guards Enforced in Rust Core",
          bullets: [
            "Trash by default: Cleanup operations move targets to your OS Trash / Recycle Bin unless you explicitly opt into permanent deletion.",
            "Hardcoded protected blocklist: OS system directories, user home roots, .git, .ssh, and .gnupg are strictly blocked at the core layer.",
            "No symlink or NTFS junction traversal: Symbolic links and reparse points are never followed into external paths.",
            "Bidirectional whitelist protection: Whitelisted directories and any ancestor directory containing them cannot be deleted.",
          ],
        },
        {
          heading: "2. Risk Classification Tiers",
          bullets: [
            "Safe: Disposable temp files and regenerable caches (OS Temp, logs, package manager caches, app render caches).",
            "Review: Artifacts that require time or bandwidth to rebuild/re-download (node_modules, Rust target, Python .venv, local AI models).",
            "Caution: Application folders that may contain personal documents or media (e.g., Zalo Received Files). Never auto-selected.",
          ],
        },
        {
          heading: "3. User Responsibility & Disclaimer",
          paragraphs: [
            "Always inspect the exact target list in the Dry-run Preview dialog and keep backups of important files. Permanent Delete bypasses Trash and cannot be undone.",
            "CleanDesk is provided \"AS IS\" without warranty of any kind. Authors and contributors are not liable for data loss resulting from user-confirmed deletions or misconfigured scan directories.",
          ],
        },
      ],
    },
    license: {
      id: "license",
      title: "Open-Source License (GPL-3.0)",
      shortDesc: "Your freedoms to run, audit, modify, and redistribute CleanDesk.",
      updatedAt: "SPDX: GPL-3.0-only",
      sections: [
        {
          heading: "1. Freedoms Under GNU GPL v3.0",
          paragraphs: [
            "CleanDesk is free and open-source software licensed under the GNU General Public License v3.0 (GPL-3.0-only).",
          ],
          bullets: [
            "Free to run for personal, educational, or professional use.",
            "Free to inspect and audit the complete source code and cleanup rules.",
            "Free to modify, build, and share improvements with the community.",
          ],
        },
        {
          heading: "2. Redistribution Terms (Copyleft)",
          bullets: [
            "Any redistributed or derivative version must remain licensed under GPL-3.0 with corresponding source code made available.",
            "Original copyright notices, license notices, and modification records must be preserved.",
          ],
        },
        {
          heading: "3. No Warranty",
          paragraphs: [
            "This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.",
            "The complete official text of GNU General Public License v3.0 (674 lines) is included in the repository root LICENSE file and distributed with every release.",
          ],
        },
      ],
    },
    third_party: {
      id: "third_party",
      title: "Third-Party Open-Source Licenses",
      shortDesc: "Attribution for Rust crates and frontend packages used in CleanDesk.",
      updatedAt: "GPL-3.0 Compatible",
      sections: [
        {
          heading: "1. Rust Core & Desktop Runtime",
          bullets: [
            "Tauri v2 & official plugins (dialog, opener, updater) — MIT / Apache-2.0",
            "blake3 (3-stage duplicate hashing) — CC0-1.0 / Apache-2.0",
            "jwalk, rayon, trash, sysinfo, directories, serde, chrono, thiserror, tokio — MIT / Apache-2.0",
          ],
        },
        {
          heading: "2. Frontend UI Libraries",
          bullets: [
            "React 19, Vite, Tailwind CSS v4, Zustand, clsx, tailwind-merge — MIT",
            "Lucide Icons — ISC",
            "TypeScript — Apache-2.0",
          ],
        },
        {
          heading: "3. Zero Bundled Third-Party Binaries",
          paragraphs: [
            "CleanDesk does not bundle or invoke third-party disk utilities (such as smartctl). All S.M.A.R.T., USB-NVMe, USB-SATA, and volume checks run natively through built-in OS APIs and IOCTLs.",
          ],
        },
      ],
    },
  },
};
