export type Lang = "vi" | "en";

export interface FeaturePillar {
  id: string;
  tabLabel: string;
  badge: string;
  title: string;
  description: string;
  screenshot: string;
  screenshotAlt: string;
  highlights: {
    label: string;
    detail: string;
  }[];
  tags: string[];
}

export interface ReleaseEntry {
  version: string;
  date: string;
  badge?: string;
  summary: string;
  items: string[];
}

export interface RoadmapMilestone {
  version: string;
  title: string;
  items: string[];
}

export interface SiteContent {
  nav: {
    features: string;
    safety: string;
    download: string;
    roadmap: string;
    support: string;
    github: string;
    downloadCta: string;
    switchLang: string;
    toggleTheme: string;
  };
  hero: {
    pillPrefix: string;
    pillSuffix: string;
    headlineLine1: string;
    headlineHighlight: string;
    subtitle: string;
    downloadFor: {
      windows: string;
      macos: string;
      linux: string;
    };
    allPlatforms: string;
    viewSource: string;
    trustMetrics: {
      value: string;
      label: string;
    }[];
    windowCaption: string;
  };
  features: {
    eyebrow: string;
    title: string;
    subtitle: string;
    zoomHint: string;
    pillars: FeaturePillar[];
    viewsHeading: string;
    viewsSubheading: string;
    views: {
      name: string;
      mode: "Basic" | "Advanced";
      desc: string;
    }[];
  };
  safety: {
    eyebrow: string;
    title: string;
    subtitle: string;
    riskTitle: string;
    riskLevels: {
      level: "safe" | "review" | "caution";
      label: string;
      defaultState: string;
      examples: string;
    }[];
    pillars: {
      title: string;
      desc: string;
    }[];
  };
  download: {
    eyebrow: string;
    title: string;
    subtitle: string;
    recommended: string;
    latestReleaseLink: string;
    osCards: {
      id: "windows" | "macos" | "linux";
      name: string;
      requirement: string;
      primaryLabel: string;
      primarySize: string;
      secondaryLabel: string;
      secondarySize: string;
      extraNote?: string;
    }[];
    notesTitle: string;
    notes: {
      os: string;
      items: string[];
    }[];
    buildSourceTitle: string;
    buildSourceSubtitle: string;
  };
  roadmap: {
    eyebrow: string;
    title: string;
    subtitle: string;
    tabChangelog: string;
    tabRoadmap: string;
    releases: ReleaseEntry[];
    milestones: RoadmapMilestone[];
  };
  support: {
    eyebrow: string;
    title: string;
    subtitle: string;
    copyBtn: string;
    copiedBtn: string;
    cards: {
      id: string;
      title: string;
      subtitle: string;
      account: string;
      owner: string;
      qrImage: string;
      qrAlt: string;
    }[];
  };
  privacy: {
    title: string;
    updated: string;
    intro: string;
    sections: {
      heading: string;
      body: string[];
    }[];
    close: string;
  };
  footer: {
    tagline: string;
    license: string;
    linksTitle: string;
    resourcesTitle: string;
    privacyPolicy: string;
    securityPolicy: string;
    changelog: string;
    issues: string;
    releases: string;
    copyright: string;
  };
}

export const CONTENT: Record<Lang, SiteContent> = {
  vi: {
    nav: {
      features: "Tính năng",
      safety: "An toàn",
      download: "Tải xuống",
      roadmap: "Lộ trình",
      support: "Ủng hộ",
      github: "GitHub",
      downloadCta: "Tải miễn phí",
      switchLang: "EN",
      toggleTheme: "Đổi giao diện Sáng/Tối",
    },
    hero: {
      pillPrefix: "Phát hành",
      pillSuffix: "Mã nguồn mở GPL-3.0 · Không Telemetry",
      headlineLine1: "Giải phóng ổ đĩa siêu nhanh,",
      headlineHighlight: "an toàn tuyệt đối & 100% cục bộ.",
      subtitle:
        "CleanDesk quét sạch rác hệ thống, cache lập trình & model AI, gỡ ứng dụng kèm tàn dư, chuyển thư mục nặng sang ổ khác và giám sát S.M.A.R.T. gốc — xây dựng bằng Rust & Tauri v2 cho Windows, macOS và Linux.",
      downloadFor: {
        windows: "Tải cho Windows",
        macos: "Tải cho macOS",
        linux: "Tải cho Linux",
      },
      allPlatforms: "Tất cả nền tảng",
      viewSource: "Xem mã nguồn",
      trustMetrics: [
        { value: "~2.2 MB", label: "Bộ cài Windows siêu nhẹ" },
        { value: "Rust + Tauri v2", label: "Đa luồng, cực ít RAM" },
        { value: "0 Telemetry", label: "100% chạy offline cục bộ" },
        { value: "Win · Mac · Linux", label: "Hỗ trợ trọn bộ đa nền tảng" },
      ],
      windowCaption: "CleanDesk v0.1.4 — Giao diện Tổng quan (Dashboard)",
    },
    features: {
      eyebrow: "TÍNH NĂNG CỐT LÕI",
      title: "Mọi công cụ quản lý dung lượng bạn cần — trong một ứng dụng duy nhất",
      subtitle:
        "Thiết kế cho cả người dùng phổ thông (chế độ Cơ bản) lẫn lập trình viên & người dùng chuyên sâu (chế độ Nâng cao).",
      zoomHint: "Bấm ảnh để phóng to",
      pillars: [
        {
          id: "cleaner",
          tabLabel: "Quét & Dọn rác",
          badge: "Smart · Dev & AI · BLAKE3",
          title: "Quét rác thông minh, Lập trình/AI & File trùng lặp 3 tầng",
          description:
            "Lõi Rust đa luồng (jwalk + rayon) quét hàng trăm nghìn tệp trong vài giây, tách biệt rõ cache an toàn và dữ liệu cần xem xét trước khi xóa.",
          screenshot: "./images/dashboard.png",
          screenshotAlt: "Giao diện Tổng quan và Quét nhanh CleanDesk",
          highlights: [
            {
              label: "Rác hệ thống & Ứng dụng",
              detail:
                "OS Temp, CrashDumps, Logs, VS Code, Cursor, Discord, Slack, Flatpak/Mesa và Zalo (tách riêng cache an toàn khỏi Zalo Received Files).",
            },
            {
              label: "Dự án & Package Caches",
              detail:
                "node_modules (xác thực package.json), Rust target/, .next / .nuxt / .turbo, .venv, Xcode DerivedData, npm, pnpm, yarn, bun, pip, uv, cargo, go, gradle, homebrew.",
            },
            {
              label: "Mô hình AI cục bộ & File trùng lặp",
              detail:
                "Tách lẻ từng model HuggingFace Hub, Ollama, LM Studio, PyTorch; quét trùng lặp 3 tầng BLAKE3 với khóa luôn giữ ít nhất 1 bản gốc.",
            },
          ],
          tags: ["jwalk + rayon", "BLAKE3", "Zalo Safe Split", "AI Models"],
        },
        {
          id: "uninstaller",
          tabLabel: "Gỡ ứng dụng & Tàn dư",
          badge: "Multi-Drive · Deep Footprint",
          title: "Gỡ ứng dụng gốc, Ứng dụng ổ rời & Quét tàn dư mồ côi",
          description:
            "Quản lý toàn bộ phần mềm trên mọi ổ đĩa (kể cả USB/NVMe rời), đo dung lượng thực tế gồm AppData và tự động quét sạch thư mục tàn dư sau khi gỡ.",
          screenshot: "./images/quickApp.png",
          screenshotAlt: "Màn hình Gỡ ứng dụng nhanh và Quét tàn dư CleanDesk",
          highlights: [
            {
              label: "Đa nền tảng & Đa ổ đĩa",
              detail:
                "Windows (Registry HKLM/HKCU, Microsoft Store MSIX/UWP thuần Registry, app/game Portable trên ổ phụ & USB), macOS (.app) và Linux (Flatpak).",
            },
            {
              label: "Gỡ cài đặt gốc an toàn",
              detail:
                "Gọi đúng trình gỡ chính thức của ứng dụng (hoặc chuyển vào Thùng rác với .app/Portable), tự chặn tự gỡ CleanDesk và ẩn thành phần hệ thống.",
            },
            {
              label: "Tàn dư mồ côi (Orphaned Leftovers)",
              detail:
                "Quét AppData, ProgramData, ~/Library, ~/.config, ~/.var/app để phát hiện thư mục cũ còn sót lại của phần mềm đã gỡ và tự quét ngay sau khi gỡ xong.",
            },
          ],
          tags: ["Win32 Registry", "MSIX / UWP", "Portable USB", "Auto Leftover Scan"],
        },
        {
          id: "analyzer",
          tabLabel: "Phân tích & Chuyển ổ đĩa",
          badge: "Treemap · Storage Relocator",
          title: "Biểu đồ Treemap trực quan & Chuyển lưu trữ sang ổ đĩa khác",
          description:
            "Nhìn rõ ngay thư mục nào đang ngốn hàng chục GB và chuyển thẳng chúng sang ổ D/E bằng NTFS Junction / Symlink mà ứng dụng vẫn chạy bình thường.",
          screenshot: "./images/storage.png",
          screenshotAlt: "Màn hình Phân tích dung lượng Treemap CleanDesk",
          highlights: [
            {
              label: "Squarified Treemap tương tác",
              detail:
                "Bấm drill-down vào từng thư mục, xem Top 10 định dạng file, danh sách File lớn (có chế độ Không giới hạn) và File cũ ≥ 90 ngày.",
            },
            {
              label: "Storage Relocator (NTFS Junction / Symlink)",
              detail:
                "Di chuyển ZaloPC, Zalo Received Files, Telegram, Ollama, HuggingFace, LM Studio, Downloads, Videos hoặc phần mềm đã cài ra khỏi ổ C.",
            },
            {
              label: "Quy trình nguyên tử & Hoàn tác 1 chạm",
              detail:
                "Kiểm tra tiến trình đang chạy và dung lượng trống (dự phòng 50 MB), sao chép → xác thực toàn vẹn trước khi hoán đổi và lưu relocations.json để hoàn tác bất kỳ lúc nào.",
            },
          ],
          tags: ["Squarified Treemap", "NTFS Junction", "Atomic Swap", "1-Click Restore"],
        },
        {
          id: "health",
          tabLabel: "Sức khỏe ổ cứng S.M.A.R.T.",
          badge: "Native IOCTL · Zero 3rd-Party",
          title: "Giám sát S.M.A.R.T. gốc & Kiểm tra, Sửa lỗi, TRIM ổ đĩa",
          description:
            "Đọc trực tiếp cảm biến phần cứng qua API gốc của hệ điều hành — không cần cài thêm smartctl hay phần mềm bên thứ 3.",
          screenshot: "./images/diskhealth.png",
          screenshotAlt: "Màn hình Sức khỏe ổ cứng và S.M.A.R.T. CleanDesk",
          highlights: [
            {
              label: "Đọc S.M.A.R.T. chỉ-đọc (Read-only) an toàn",
              detail:
                "Hiển thị Model, Serial, Nhiệt độ, % hao mòn SSD, Thời gian chạy và Lỗi media cho ổ NVMe/SATA nội bộ qua Win32 DeviceIoControl, macOS IOKit và Linux ioctl.",
            },
            {
              label: "Hỗ trợ ổ cứng rời / Box SSD USB",
              detail:
                "Tương thích chip cầu nối ASMedia USB-NVMe (0xE6 — như ASUS ROG Strix Arion ESD-S1C), Realtek RTL9210 (0xE4) và USB-SATA SAT (0x85).",
            },
            {
              label: "Kiểm tra, Sửa lỗi & SSD TRIM",
              detail:
                "Chạy chkdsk /scan, chkdsk /f /r, defrag /L /U (Windows), diskutil verify/repair (macOS), fstrim -v (Linux) kèm log trực tiếp và nâng quyền Admin 1 chạm.",
            },
          ],
          tags: ["NVMe & SATA", "USB Enclosures", "chkdsk / TRIM", "1-Click Admin"],
        },
      ],
      viewsHeading: "Chế độ Cơ bản & Nâng cao linh hoạt",
      viewsSubheading:
        "Chuyển đổi ngay trên thanh điều hướng giữa giao diện gọn gàng hằng ngày và bộ công cụ đầy đủ cho lập trình viên.",
      views: [
        { name: "Tổng quan (Dashboard)", mode: "Basic", desc: "Thẻ dung lượng từng ổ, nút quét nhanh 1 chạm và lịch sử dọn dẹp." },
        { name: "Dọn rác thông minh", mode: "Basic", desc: "Rác hệ thống, log, cache ứng dụng và cache Zalo an toàn." },
        { name: "Quét file trùng lặp", mode: "Basic", desc: "Chọn nhiều thư mục, băm BLAKE3 3 tầng và giữ bản gốc tự động." },
        { name: "Gỡ ứng dụng nhanh", mode: "Basic", desc: "Gỡ bằng trình gốc, đo Deep Footprint và dọn tàn dư mồ côi." },
        { name: "Phân tích dung lượng", mode: "Basic", desc: "Biểu đồ Treemap drill-down, File lớn, File cũ ≥ 90 ngày." },
        { name: "Chuyển lưu trữ (Relocator)", mode: "Basic", desc: "Chuyển thư mục/app sang ổ khác qua Junction/Symlink & Hoàn tác." },
        { name: "Quét toàn bộ hệ thống", mode: "Advanced", desc: "Gộp hệ thống, app, Zalo, lập trình & AI trên cùng một bảng lọc." },
        { name: "Dọn rác Lập trình & AI", mode: "Advanced", desc: "Package caches, build artifacts (lọc cũ ≥ N ngày) và AI weights." },
        { name: "Sức khỏe ổ cứng S.M.A.R.T.", mode: "Advanced", desc: "Cảm biến S.M.A.R.T. gốc, kiểm tra lỗi phân vùng và SSD TRIM." },
      ],
    },
    safety: {
      eyebrow: "AN TOÀN LÀ NGUYÊN TẮC CỐT LÕI",
      title: "Xóa rác tự tin — không bao giờ sợ mất dữ liệu quan trọng",
      subtitle:
        "Mọi yêu cầu xóa từ giao diện đều phải vượt qua lớp kiểm duyệt nghiêm ngặt trong lõi Rust (crates/cleaner-core/src/safety.rs).",
      riskTitle: "Phân cấp 3 mức độ rủi ro minh bạch",
      riskLevels: [
        {
          level: "safe",
          label: "An toàn (Safe)",
          defaultState: "Tự động chọn sẵn",
          examples: "OS Temp, crash dumps, log hệ thống, cache trình biên dịch/IDE & cache giao diện Zalo tái tạo được.",
        },
        {
          level: "review",
          label: "Xem xét (Review)",
          defaultState: "Bỏ chọn mặc định",
          examples: "node_modules, Rust target/, .venv, trọng số model AI cục bộ, thư mục tàn dư ứng dụng cũ.",
        },
        {
          level: "caution",
          label: "Cẩn trọng (Caution)",
          defaultState: "Luôn yêu cầu bạn tự chọn",
          examples: "Zalo Received Files (tệp đã nhận), bản sao trùng lặp (khóa luôn giữ lại tối thiểu 1 bản gốc).",
        },
      ],
      pillars: [
        {
          title: "Mặc định chuyển vào Thùng rác",
          desc: "Tất cả thao tác dọn dẹp đều đưa vào Recycle Bin / Trash (tối ưu xóa lô nhanh gấp 10–40×) để bạn khôi phục bất kỳ lúc nào. Xóa vĩnh viễn cần xác nhận kép.",
        },
        {
          title: "Xem trước Dry-run & Nhật ký cục bộ",
          desc: "Hiển thị đầy đủ danh sách đường dẫn chính xác trước khi thực thi và ghi lại lịch sử vào tệp cục bộ audit-history.jsonl.",
        },
        {
          title: "Chặn cứng hệ thống & Whitelist hai chiều",
          desc: "Từ chối tuyệt đối C:\\Windows, Program Files, /System, /usr, $HOME, .git, .ssh, .gnupg; không đi xuyên symlink/junction; bảo vệ cả thư mục Whitelist lẫn thư mục cha.",
        },
        {
          title: "100% Local-First & Mã nguồn mở",
          desc: "Không tài khoản, không quảng cáo, không thu thập dữ liệu hay phân tích hành vi. Toàn bộ mã nguồn công khai theo giấy phép GPL-3.0 để bất kỳ ai cũng kiểm chứng được.",
        },
      ],
    },
    download: {
      eyebrow: "TẢI XUỐNG MIỄN PHÍ",
      title: "Cài đặt siêu gọn trên Windows, macOS và Linux",
      subtitle:
        "Tận dụng WebView gốc của hệ điều hành thay vì đóng gói cả Chromium như Electron — tải xong trong nháy mắt và tiết kiệm RAM tối đa.",
      recommended: "Phù hợp máy của bạn",
      latestReleaseLink: "Xem toàn bộ bản phát hành & checksum trên GitHub Releases",
      osCards: [
        {
          id: "windows",
          name: "Windows",
          requirement: "Windows 10 / 11 (x64) · DWM Mica/Acrylic gốc",
          primaryLabel: "Trình cài đặt NSIS (.exe)",
          primarySize: "~2.2 MB",
          secondaryLabel: "Gói Windows Installer (.msi)",
          secondarySize: "~2.9 MB",
          extraNote: "Hỗ trợ cài đặt song ngữ Việt/Anh · Có sẵn pipeline đóng gói Microsoft Store (MSIX).",
        },
        {
          id: "macos",
          name: "macOS",
          requirement: "macOS 11+ (Apple Silicon & Intel) · Vibrancy gốc",
          primaryLabel: "Apple Silicon — M1/M2/M3/M4 (.dmg)",
          primarySize: "~2.6 MB",
          secondaryLabel: "Intel x86_64 (.dmg)",
          secondarySize: "~2.8 MB",
          extraNote: "Gỡ .app bằng cách chuyển an toàn vào Trash · Hỗ trợ lối tắt cấp Full Disk Access.",
        },
        {
          id: "linux",
          name: "Linux",
          requirement: "Ubuntu 22.04+, Fedora, Arch & distro x64",
          primaryLabel: "Gói Debian / Ubuntu (.deb)",
          primarySize: "~3.4 MB",
          secondaryLabel: "Gói AppImage (.AppImage)",
          secondarySize: "~78 MB",
          extraNote: "Cũng có sẵn gói .rpm (~3.4 MB) trên GitHub Releases · Hỗ trợ quét & gỡ Flatpak.",
        },
      ],
      notesTitle: "Lưu ý cài đặt & cấp quyền (bản cộng đồng mã nguồn mở)",
      notes: [
        {
          os: "Windows",
          items: [
            "Nếu Windows SmartScreen hiện cảnh báo do bản cộng đồng chưa ký chứng chỉ thương mại: bấm More info → Run anyway (hoặc tự build từ mã nguồn).",
            "Ổ NVMe gắn trong đọc được S.M.A.R.T. ngay ở quyền thường. Với ổ cứng rời USB hoặc chkdsk / TRIM, bấm «Mở lại với quyền Administrator» trong trang Sức khỏe ổ cứng.",
          ],
        },
        {
          os: "macOS",
          items: [
            "Nếu Gatekeeper chặn bản chưa Notarize: mở Terminal và chạy xattr -cr /Applications/CleanDesk.app.",
            "Cấp quyền Full Disk Access trong System Settings để quét đầy đủ cache của ứng dụng.",
          ],
        },
        {
          os: "Linux",
          items: [
            "Với tệp .AppImage, cấp quyền thực thi bằng lệnh chmod +x CleanDesk_*.AppImage trước khi mở.",
          ],
        },
      ],
      buildSourceTitle: "Thích tự kiểm chứng & biên dịch từ mã nguồn?",
      buildSourceSubtitle: "Yêu cầu Rust (stable), Node.js ≥ 20 và pnpm.",
    },
    roadmap: {
      eyebrow: "LỊCH SỬ & TẦM NHÌN",
      title: "Phát triển minh bạch theo từng phiên bản",
      subtitle:
        "Theo dõi các nâng cấp mới nhất đã phát hành và những tính năng lớn sắp ra mắt trên CleanDesk.",
      tabChangelog: "Nhật ký phiên bản",
      tabRoadmap: "Lộ trình sắp tới",
      releases: [
        {
          version: "v0.1.4",
          date: "31/12/2026",
          badge: "Mới nhất",
          summary: "Pipeline đóng gói Microsoft Store (MSIX) & Nâng cấp nền DWM Windows 11",
          items: [
            "Bổ sung pipeline tự động tạo tài nguyên & đóng gói .msix cùng chính sách quyền riêng tư PRIVACY.md.",
            "Chuyển nền trong suốt Windows 11 sang DWMWA_SYSTEMBACKDROP_TYPE (Mica/Acrylic) gốc và sửa triệt để tương phản nút thanh tiêu đề (—, ❐, ✕).",
            "Tinh gọn chuyển đổi Sáng/Tối trực tiếp, đồng bộ tức thì với thanh tiêu đề hệ thống.",
          ],
        },
        {
          version: "v0.1.3",
          date: "24/12/2026",
          summary: "Kiểm tra cập nhật trong app & Tăng tốc dọn rác 10–40×",
          items: [
            "Tự kiểm tra bản mới từ GitHub Releases, chọn đúng bộ cài theo HĐH/CPU và nhận diện bản Microsoft Store.",
            "Xóa Thùng rác theo lô (trash::delete_all) và xóa vĩnh viễn song song bằng Rayon pool kèm tiến độ trực tiếp từng tệp.",
            "Bổ sung nhật ký phiên bản song ngữ ngay trong trang Lộ trình.",
          ],
        },
        {
          version: "v0.1.2",
          date: "21/12/2026",
          summary: "Storage Relocator & Quản lý ứng dụng đa ổ đĩa / ổ rời USB",
          items: [
            "Ra mắt Storage Relocator chuyển ZaloPC, Telegram, Ollama, HuggingFace, LM Studio, Downloads/Videos hoặc phần mềm sang ổ khác qua NTFS Junction / Symlink với hoàn tác 1 chạm.",
            "Phát hiện phần mềm/game Portable trên ổ phụ & ổ rời USB/NVMe, gắn nhãn ổ đĩa & trạng thái ngoại tuyến.",
            "Tăng cường tương thích Windows Security / AV: chuyển S.M.A.R.T. sang hoàn toàn chỉ-đọc và bỏ quét tiến trình chéo.",
          ],
        },
        {
          version: "v0.1.1",
          date: "19/12/2026",
          summary: "Gỡ ứng dụng nhanh, Quét tàn dư sâu & Hiệu ứng bề mặt trong suốt",
          items: [
            "Gỡ ứng dụng đa nền tảng kèm icon gốc, đo Deep Footprint (AppData/Library/Config) và tự quét tàn dư sau khi gỡ.",
            "Hỗ trợ 4 chất liệu bề mặt (Mặc định, Thủy tinh, Pha lê, Bóng mờ) cùng nhận diện thương hiệu mới.",
          ],
        },
        {
          version: "v0.1.0",
          date: "Phát hành đầu tiên",
          summary: "Lõi Rust cleaner-core, Quét Dev/AI, BLAKE3 Duplicate, Treemap & S.M.A.R.T. gốc",
          items: [
            "Ra mắt lõi an toàn dữ liệu, quét rác hệ thống/lập trình/AI, quét file trùng lặp 3 tầng, biểu đồ Treemap và đọc S.M.A.R.T. gốc không cần bên thứ 3.",
          ],
        },
      ],
      milestones: [
        {
          version: "v0.2.0",
          title: "Docker, WSL2, Cache Trình duyệt & Chẩn đoán nâng cao",
          items: [
            "Quét & dọn Docker unused images, build cache, dangling volumes và thu gọn đĩa ảo WSL2 (ext4.vhdx).",
            "Quét cache Android SDK/AVD, Adobe Media Cache và Steam/Epic Shader Cache.",
            "Dọn riêng Cache trình duyệt (Chrome, Edge, Brave, Firefox, Arc) — cam kết không đụng Cookie, Mật khẩu hay Bookmark.",
            "Hiển thị thanh tiến độ % & ETA thời gian thực cho chkdsk, bổ sung S.M.A.R.T. Short Self-Test (~2 phút) và tùy chọn System Tray cảnh báo nhiệt độ / đầy ổ.",
          ],
        },
        {
          version: "v0.3.0",
          title: "CLI đa nền tảng, Custom Rules & Phân phối chính thức",
          items: [
            "Xuất bản cleandesk-cli dùng chung lõi cleaner-core cho terminal, CI và máy chủ Linux qua SSH.",
            "Custom Rules Engine (JSON/YAML) cho phép tự định nghĩa và chia sẻ quy tắc dọn rác.",
            "Ký số Windows miễn phí cho mã nguồn mở (SignPath.io), bật Auto-Updater ed25519 và phân phối qua Winget, Homebrew Cask, Flathub / AUR.",
          ],
        },
      ],
    },
    support: {
      eyebrow: "ỦNG HỘ MÃ NGUỒN MỞ",
      title: "Miễn phí 100%, không quảng cáo — duy trì nhờ cộng đồng",
      subtitle:
        "CleanDesk phát hành miễn phí theo giấy phép GPL-3.0. Nếu ứng dụng giúp máy tính của bạn gọn gàng và nhanh hơn, bạn có thể mời tác giả một ly cà phê!",
      copyBtn: "Sao chép STK",
      copiedBtn: "Đã sao chép!",
      cards: [
        {
          id: "bank",
          title: "Chuyển khoản Ngân hàng",
          subtitle: "Techcombank · VietQR",
          account: "6110398989",
          owner: "TRAN HUU HUNG",
          qrImage: "./images/donate-bank.jpg",
          qrAlt: "Mã VietQR Techcombank - TRAN HUU HUNG",
        },
        {
          id: "momo",
          title: "Ví MoMo (Quỹ Dự án nhỏ)",
          subtitle: "MoMo · VietQR",
          account: "PSG2634812800000008",
          owner: "TRAN HUU HUNG",
          qrImage: "./images/donate-momo.jpg",
          qrAlt: "Mã VietQR MoMo - TRAN HUU HUNG",
        },
      ],
    },
    privacy: {
      title: "Chính sách quyền riêng tư — CleanDesk",
      updated: "Cập nhật lần cuối: Tháng 12/2026",
      intro:
        "CleanDesk là tiện ích mã nguồn mở ưu tiên chạy cục bộ (local-first). Quyền riêng tư của bạn là nguyên tắc thiết kế cốt lõi.",
      sections: [
        {
          heading: "1. Thu thập dữ liệu",
          body: [
            "CleanDesk KHÔNG thu thập, lưu trữ, truyền tải hay bán bất kỳ thông tin cá nhân, telemetry, phân tích hành vi, báo cáo lỗi hay metadata tệp/thư mục nào.",
            "Toàn bộ quá trình quét ổ đĩa, tìm file trùng lặp, chuyển lưu trữ và dọn dẹp đều chạy 100% cục bộ trên thiết bị của bạn.",
          ],
        },
        {
          heading: "2. Yêu cầu mạng (Network Requests)",
          body: [
            "CleanDesk chỉ thực hiện duy nhất một yêu cầu mạng chỉ-đọc tùy chọn: kiểm tra bản cập nhật mới nhất qua GitHub Releases API (api.github.com/repos/Ke1Tran666/cleandesk/releases/latest). Không có dữ liệu cá nhân, định danh thiết bị hay thông tin tệp nào được gửi kèm.",
            "Khi cài qua Microsoft Store, việc cập nhật do Microsoft Store quản lý trực tiếp.",
          ],
        },
        {
          heading: "3. Quyền truy cập hệ thống tệp",
          body: [
            "CleanDesk chỉ yêu cầu quyền đọc/ghi hệ thống tệp cục bộ để kiểm tra cache lập trình, thư mục tạm, thư mục do người dùng chọn và chuyển các mục đã chọn vào Thùng rác (hoặc xóa vĩnh viễn khi bạn chủ động yêu cầu).",
          ],
        },
        {
          heading: "4. Dịch vụ bên thứ ba",
          body: [
            "CleanDesk không tích hợp bất kỳ SDK quảng cáo, trình theo dõi phân tích hay dịch vụ lưu trữ đám mây nào của bên thứ ba.",
          ],
        },
      ],
      close: "Đóng",
    },
    footer: {
      tagline:
        "Công cụ dọn dẹp ổ đĩa, gỡ ứng dụng & giám sát S.M.A.R.T. đa nền tảng xây dựng bằng Rust & Tauri v2.",
      license: "Mã nguồn mở theo giấy phép GNU GPL-3.0-only.",
      linksTitle: "Dự án",
      resourcesTitle: "Tài liệu & Chính sách",
      privacyPolicy: "Chính sách quyền riêng tư",
      securityPolicy: "Chính sách bảo mật",
      changelog: "Nhật ký phiên bản",
      issues: "Báo lỗi / Góp ý",
      releases: "Tất cả bản phát hành",
      copyright: "Phát triển bởi Trần Hữu Hùng & cộng đồng mã nguồn mở CleanDesk.",
    },
  },
  en: {
    nav: {
      features: "Features",
      safety: "Safety",
      download: "Download",
      roadmap: "Roadmap",
      support: "Support",
      github: "GitHub",
      downloadCta: "Download Free",
      switchLang: "VI",
      toggleTheme: "Toggle Light/Dark theme",
    },
    hero: {
      pillPrefix: "Release",
      pillSuffix: "Open Source GPL-3.0 · Zero Telemetry",
      headlineLine1: "Reclaim disk space fast,",
      headlineHighlight: "safely & 100% local-first.",
      subtitle:
        "CleanDesk sweeps OS junk, dev & local AI caches, cleanly uninstalls apps with orphaned leftovers, relocates heavy folders across drives, and monitors native S.M.A.R.T. health — built with Rust & Tauri v2 for Windows, macOS, and Linux.",
      downloadFor: {
        windows: "Download for Windows",
        macos: "Download for macOS",
        linux: "Download for Linux",
      },
      allPlatforms: "All platforms",
      viewSource: "View Source",
      trustMetrics: [
        { value: "~2.2 MB", label: "Tiny Windows installer" },
        { value: "Rust + Tauri v2", label: "Multi-threaded, low RAM" },
        { value: "0 Telemetry", label: "100% local-first offline" },
        { value: "Win · Mac · Linux", label: "True cross-platform native" },
      ],
      windowCaption: "CleanDesk v0.1.4 — Overview Dashboard",
    },
    features: {
      eyebrow: "CORE CAPABILITIES",
      title: "Everything you need to keep your drives fast and clean",
      subtitle:
        "Switch seamlessly between Basic mode for everyday cleanup and Advanced mode for developer caches and hardware diagnostics.",
      zoomHint: "Click image to zoom",
      pillars: [
        {
          id: "cleaner",
          tabLabel: "Scan & Cleanup",
          badge: "Smart · Dev & AI · BLAKE3",
          title: "Smart Cleaner, Dev/AI Caches & 3-Stage Duplicate Finder",
          description:
            "A multi-threaded Rust engine (jwalk + rayon) scans hundreds of thousands of files in seconds while strictly separating safe regenerable caches from user data.",
          screenshot: "./images/dashboard.png",
          screenshotAlt: "CleanDesk Dashboard and Quick Scan interface",
          highlights: [
            {
              label: "System & App Junk",
              detail:
                "OS temp files, crash dumps, diagnostic logs, VS Code, Cursor, Discord, Slack, Flatpak/Mesa caches, and Zalo (strictly separating Safe UI caches from Caution received files).",
            },
            {
              label: "Developer Projects & Package Caches",
              detail:
                "node_modules (verified package.json), Rust target/, .next / .nuxt / .turbo, Python .venv, Xcode DerivedData, plus npm, pnpm, yarn, bun, pip, uv, cargo, go, gradle & homebrew caches.",
            },
            {
              label: "Local AI Models & BLAKE3 Deduplication",
              detail:
                "Inspect individual HuggingFace Hub models, Ollama, LM Studio & PyTorch Hub; 3-stage BLAKE3 duplicate finder with a mandatory keep-at-least-1-copy guard.",
            },
          ],
          tags: ["jwalk + rayon", "BLAKE3", "Zalo Safe Split", "AI Models"],
        },
        {
          id: "uninstaller",
          tabLabel: "App Uninstaller",
          badge: "Multi-Drive · Deep Footprint",
          title: "Quick App Uninstaller, Multi-Drive Portable Apps & Leftovers",
          description:
            "Inventory software across internal and external USB/NVMe drives, measure real on-disk footprints including AppData, and automatically sweep leftover folders right after uninstall.",
          screenshot: "./images/quickApp.png",
          screenshotAlt: "CleanDesk Quick App Uninstaller and Deep Leftover Cleaner",
          highlights: [
            {
              label: "Cross-Platform & Multi-Drive Inventory",
              detail:
                "Windows (Registry HKLM/HKCU, native Registry Microsoft Store MSIX/UWP, secondary & USB portable/game apps), macOS (.app bundles), and Linux (Flatpak).",
            },
            {
              label: "Safe Native Uninstall Flow",
              detail:
                "Invokes each app's official native uninstaller (or OS Trash for macOS .app & portable apps), blocks self-uninstalling CleanDesk, and hides critical OS/driver runtimes by default.",
            },
            {
              label: "Orphaned Leftover Detection",
              detail:
                "Measures real footprints across AppData, ProgramData, ~/Library, ~/.config & ~/.var/app, flags stale leftovers from previously removed apps, and auto-scans post-uninstall.",
            },
          ],
          tags: ["Win32 Registry", "MSIX / UWP", "Portable USB", "Auto Leftover Scan"],
        },
        {
          id: "analyzer",
          tabLabel: "Analyzer & Relocator",
          badge: "Treemap · Storage Relocator",
          title: "Interactive Treemap Analyzer & Cross-Drive Storage Relocator",
          description:
            "Pinpoint what is eating your drive in seconds, then move heavy folders or installed apps to another drive via NTFS Junction / Symlink without breaking anything.",
          screenshot: "./images/storage.png",
          screenshotAlt: "CleanDesk Storage Analyzer Squarified Treemap",
          highlights: [
            {
              label: "Interactive Squarified Treemap",
              detail:
                "Click to drill down into any folder, inspect Top 10 file extensions, explore Large Files (including an All / No Size Limit mode), and spot Stale Files (≥ 90 days).",
            },
            {
              label: "Storage Relocator (Junction / Symlink)",
              detail:
                "Relocate ZaloPC, Zalo Received Files, Telegram, Ollama Models, HuggingFace Cache, LM Studio, Downloads, Videos, or installed apps off a full system drive.",
            },
            {
              label: "Atomic Workflow & 1-Click Restore",
              detail:
                "Checks running processes and destination free space (50 MB safety buffer), copies & verifies byte/file integrity before swapping, auto-rolls back on error, and tracks moves in relocations.json.",
            },
          ],
          tags: ["Squarified Treemap", "NTFS Junction", "Atomic Swap", "1-Click Restore"],
        },
        {
          id: "health",
          tabLabel: "S.M.A.R.T. Disk Health",
          badge: "Native IOCTL · Zero 3rd-Party",
          title: "Native S.M.A.R.T. Health Monitor, Volume Repair & SSD TRIM",
          description:
            "Read physical drive sensors directly through native OS APIs and IOCTLs — zero bundled third-party tools like smartctl required.",
          screenshot: "./images/diskhealth.png",
          screenshotAlt: "CleanDesk Native Disk Health and S.M.A.R.T. Monitor",
          highlights: [
            {
              label: "Strictly Read-Only Native S.M.A.R.T.",
              detail:
                "Reads Model, Serial, Temperature, SSD Wear %, Power-On Hours, and Media Errors for internal NVMe & SATA drives via Win32 DeviceIoControl, macOS IOKit, and Linux ioctl.",
            },
            {
              label: "External USB SSD & HDD Enclosures",
              detail:
                "Supports ASMedia USB-NVMe (0xE6 — e.g. ASUS ROG Strix Arion ESD-S1C), Realtek RTL9210 (0xE4), and USB-SATA SAT (0x85) bridge chips.",
            },
            {
              label: "Verify, Repair & SSD TRIM",
              detail:
                "Runs built-in chkdsk /scan, chkdsk /f /r, defrag /L /U (Windows), diskutil verify/repair (macOS), and fstrim -v (Linux) with live streaming logs and 1-click Admin relaunch.",
            },
          ],
          tags: ["NVMe & SATA", "USB Enclosures", "chkdsk / TRIM", "1-Click Admin"],
        },
      ],
      viewsHeading: "Basic & Advanced UI Modes",
      viewsSubheading:
        "Toggle anytime in the sidebar between a calm everyday workflow and full developer & hardware diagnostics.",
      views: [
        { name: "Dashboard", mode: "Basic", desc: "Drive usage cards, one-click Quick Scans, and recent cleanup audit history." },
        { name: "Smart Cleaner", mode: "Basic", desc: "Fast sweep of OS temp, logs, app caches, and safe Zalo caches." },
        { name: "Duplicate Finder", mode: "Basic", desc: "Multi-folder 3-stage BLAKE3 deduplication with original protection." },
        { name: "Quick App Uninstaller", mode: "Basic", desc: "Native uninstall, Deep Footprint measurement, and orphaned leftovers." },
        { name: "Storage Analyzer", mode: "Basic", desc: "Interactive Treemap drill-down, Large Files, and Stale Files (≥ 90d)." },
        { name: "Storage Relocator", mode: "Basic", desc: "Move heavy folders or apps across drives via Junction/Symlink & 1-click Restore." },
        { name: "Full System Scan", mode: "Advanced", desc: "Unified view of system, app, Zalo, dev, and AI items with instant filters." },
        { name: "Dev & AI Cleaner", mode: "Advanced", desc: "Package caches, stale build artifacts (≥ N days), and local AI weights." },
        { name: "Disk Health & S.M.A.R.T.", mode: "Advanced", desc: "Native read-only S.M.A.R.T. sensors, volume verify/repair, and SSD TRIM." },
      ],
    },
    safety: {
      eyebrow: "SAFETY BY DESIGN",
      title: "Clean with confidence — never risk losing important files",
      subtitle:
        "Every deletion request from the UI passes through strict core-level validation in crates/cleaner-core/src/safety.rs.",
      riskTitle: "Transparent 3-Tier Risk Classification",
      riskLevels: [
        {
          level: "safe",
          label: "Safe",
          defaultState: "Pre-selected by default",
          examples: "OS temp, crash dumps, diagnostic logs, regenerable IDE/package caches, and Zalo UI render caches.",
        },
        {
          level: "review",
          label: "Review",
          defaultState: "Unchecked by default",
          examples: "node_modules, Rust target/, Python .venv, local AI model weights, and orphaned app leftover folders.",
        },
        {
          level: "caution",
          label: "Caution",
          defaultState: "Always requires explicit opt-in",
          examples: "Zalo Received Files and duplicate file groups (hard-locked to always keep at least 1 original copy).",
        },
      ],
      pillars: [
        {
          title: "Trash / Recycle Bin by Default",
          desc: "All cleanups move items to the OS Trash using batched deletion (10–40× faster) so you can restore anything anytime. Permanent Delete requires explicit double confirmation.",
        },
        {
          title: "Dry-Run Preview & Local Audit Log",
          desc: "Inspect exact target paths before executing any action; every cleanup and uninstall session is logged locally to audit-history.jsonl.",
        },
        {
          title: "Hardcoded Guards & Bidirectional Whitelist",
          desc: "Blocks OS roots (C:\\Windows, Program Files, /System, /usr), $HOME, .git, .ssh, and .gnupg; never traverses symlinks/junctions; protects whitelisted folders and their ancestors.",
        },
        {
          title: "100% Local-First & Open Source",
          desc: "No account, no ads, no analytics or telemetry. Fully open-source under GPL-3.0 with self-hosted bundled fonts so every line is auditable.",
        },
      ],
    },
    download: {
      eyebrow: "FREE DOWNLOAD",
      title: "Tiny native installers for Windows, macOS & Linux",
      subtitle:
        "Powered by Tauri v2 using your OS native WebView instead of bundling Chromium — downloads in seconds and uses minimal RAM.",
      recommended: "Detected for your OS",
      latestReleaseLink: "View all releases & assets on GitHub Releases",
      osCards: [
        {
          id: "windows",
          name: "Windows",
          requirement: "Windows 10 / 11 (x64) · Native DWM Mica/Acrylic",
          primaryLabel: "NSIS Installer (.exe)",
          primarySize: "~2.2 MB",
          secondaryLabel: "Windows Installer (.msi)",
          secondarySize: "~2.9 MB",
          extraNote: "Bilingual EN/VI installer · Includes Microsoft Store (MSIX) packaging pipeline.",
        },
        {
          id: "macos",
          name: "macOS",
          requirement: "macOS 11+ (Apple Silicon & Intel) · Native Vibrancy",
          primaryLabel: "Apple Silicon — M1/M2/M3/M4 (.dmg)",
          primarySize: "~2.6 MB",
          secondaryLabel: "Intel x86_64 (.dmg)",
          secondarySize: "~2.8 MB",
          extraNote: "Moves .app bundles safely to Trash · Built-in Full Disk Access shortcut.",
        },
        {
          id: "linux",
          name: "Linux",
          requirement: "Ubuntu 22.04+, Fedora, Arch & x64 distros",
          primaryLabel: "Debian / Ubuntu Package (.deb)",
          primarySize: "~3.4 MB",
          secondaryLabel: "Portable AppImage (.AppImage)",
          secondarySize: "~78 MB",
          extraNote: ".rpm package (~3.4 MB) also available on GitHub Releases · Supports Flatpak apps.",
        },
      ],
      notesTitle: "Installation & Permission Notes (Unsigned Community Builds)",
      notes: [
        {
          os: "Windows",
          items: [
            "If SmartScreen shows \"Windows protected your PC\" on unsigned community builds: click More info → Run anyway (or audit the source and build locally).",
            "Internal NVMe drives report S.M.A.R.T. without Admin rights. For external USB S.M.A.R.T. or chkdsk / TRIM, click Restart as Administrator inside Disk Health.",
          ],
        },
        {
          os: "macOS",
          items: [
            "On unsigned builds blocked by Gatekeeper, run xattr -cr /Applications/CleanDesk.app in Terminal.",
            "Grant Full Disk Access in System Settings to scan protected app caches.",
          ],
        },
        {
          os: "Linux",
          items: [
            "Make .AppImage executable with chmod +x CleanDesk_*.AppImage before launching.",
          ],
        },
      ],
      buildSourceTitle: "Prefer to audit & build from source?",
      buildSourceSubtitle: "Requires Rust (stable), Node.js ≥ 20, and pnpm.",
    },
    roadmap: {
      eyebrow: "RELEASES & ROADMAP",
      title: "Transparent, version-by-version progress",
      subtitle:
        "Explore what shipped in recent releases and what is coming next for CleanDesk.",
      tabChangelog: "Release History",
      tabRoadmap: "Upcoming Roadmap",
      releases: [
        {
          version: "v0.1.4",
          date: "2026-12-31",
          badge: "Latest",
          summary: "Microsoft Store MSIX Pipeline & Windows 11 Native DWM Backdrop",
          items: [
            "Added automated MSIX asset generation & packaging scripts (msix:assets, msix:build), store submission docs, and standalone PRIVACY.md.",
            "Upgraded Windows 11 translucent surfaces to native DWMWA_SYSTEMBACKDROP_TYPE (Mica/Acrylic) with crisp titlebar caption contrast in both Light and Dark themes.",
            "Simplified theme toggle to direct Light / Dark modes for instant window backdrop synchronization.",
          ],
        },
        {
          version: "v0.1.3",
          date: "2026-12-24",
          summary: "In-App Update Checker & 10–40× Faster Batched Cleanup",
          items: [
            "Asynchronous GitHub Releases update checker with OS/arch installer auto-matching and Microsoft Store MSIX detection.",
            "Batched Trash deletion (trash::delete_all) and parallel Rayon permanent delete with live per-file progress tracking.",
            "Added bilingual Release History cards in-app and synced CHANGELOG.vi.md.",
          ],
        },
        {
          version: "v0.1.2",
          date: "2026-12-21",
          summary: "Storage Relocator & Multi-Drive / External USB App Discovery",
          items: [
            "Introduced Storage Relocator to move ZaloPC, Telegram, Ollama, HuggingFace, LM Studio, Downloads/Videos or installed apps across drives via NTFS Junction / Symlink with 1-click Restore.",
            "Added discovery for portable apps & game libraries on secondary and external USB/NVMe drives with offline-drive badges.",
            "Hardened Windows Security / AV compatibility with strictly read-only S.M.A.R.T. handles and pure Win32 Registry MSIX discovery.",
          ],
        },
        {
          version: "v0.1.1",
          date: "2026-12-19",
          summary: "Quick App Uninstaller, Deep Leftover Cleaner & Translucent Surfaces",
          items: [
            "Cross-platform app uninstaller with native icons, Deep Footprint measurement, orphaned leftover detection, and post-uninstall auto-scan.",
            "Added 4 translucent surface styles (Default, Glass, Crystal, Frosted) and refreshed CleanDesk brand identity.",
          ],
        },
        {
          version: "v0.1.0",
          date: "Initial Release",
          summary: "Pure-Rust cleaner-core, Dev/AI Scan, BLAKE3 Duplicates, Treemap & Native S.M.A.R.T.",
          items: [
            "Launched core safety engine, system/dev/AI cleaners, 3-stage BLAKE3 duplicate finder, interactive Squarified Treemap, and native zero-dependency S.M.A.R.T. monitoring.",
          ],
        },
      ],
      milestones: [
        {
          version: "v0.2.0",
          title: "Docker, WSL2, Browser Cache & Advanced Diagnostics",
          items: [
            "Clean Docker unused images, build cache, dangling volumes, and safely compact bloated Windows WSL2 ext4.vhdx virtual disks.",
            "Detect Android SDK/AVD Emulator caches, Adobe Media Cache, and Steam/Epic Shader Cache.",
            "Browser cache-only cleaner (Chrome, Edge, Brave, Firefox, Arc) — strictly untouched Cookies, Passwords, History & Bookmarks.",
            "Real-time % & ETA progress for chkdsk, native S.M.A.R.T. Short Self-Test (~2 min), and opt-in System Tray alerts for full drives / high SSD temps.",
          ],
        },
        {
          version: "v0.3.0",
          title: "Cross-Platform CLI, Custom Rules & Official Distribution",
          items: [
            "Release cleandesk-cli sharing cleaner-core for terminals, CI pipelines, and remote Linux servers over SSH.",
            "Custom Rules Engine (JSON/YAML) to define and share cleanup rules without recompiling Rust.",
            "Open-source Windows code signing via SignPath.io Foundation, ed25519 signed Auto-Updater, and Winget / Homebrew Cask / Flathub / AUR distribution.",
          ],
        },
      ],
    },
    support: {
      eyebrow: "SUPPORT OPEN SOURCE",
      title: "100% free, ad-free & community-supported",
      subtitle:
        "CleanDesk is free open-source software under GPL-3.0. If it helps keep your computer clean and fast, you can support ongoing development with a coffee!",
      copyBtn: "Copy Number",
      copiedBtn: "Copied!",
      cards: [
        {
          id: "bank",
          title: "Bank Transfer (Vietnam)",
          subtitle: "Techcombank · VietQR",
          account: "6110398989",
          owner: "TRAN HUU HUNG",
          qrImage: "./images/donate-bank.jpg",
          qrAlt: "Techcombank VietQR - TRAN HUU HUNG",
        },
        {
          id: "momo",
          title: "MoMo Wallet (Project Fund)",
          subtitle: "MoMo · VietQR",
          account: "PSG2634812800000008",
          owner: "TRAN HUU HUNG",
          qrImage: "./images/donate-momo.jpg",
          qrAlt: "MoMo VietQR - TRAN HUU HUNG",
        },
      ],
    },
    privacy: {
      title: "Privacy Policy — CleanDesk",
      updated: "Last updated: December 2026",
      intro:
        "CleanDesk is a local-first, open-source desktop utility for scanning and reclaiming disk space. Your privacy is a core design principle.",
      sections: [
        {
          heading: "1. Data Collection",
          body: [
            "CleanDesk does NOT collect, store, transmit, or sell any personal information, telemetry, analytics, crash reports, or file/directory metadata.",
            "All disk scanning, duplicate analysis, storage relocation, and cleanup operations run 100% locally on your device.",
          ],
        },
        {
          heading: "2. Network Requests",
          body: [
            "CleanDesk makes only one optional, read-only network request: checking the public GitHub Releases API (api.github.com/repos/Ke1Tran666/cleandesk/releases/latest) for newer versions. No personal data, device ID, or file metadata is sent.",
            "When installed via the Microsoft Store, updates are managed directly by the Microsoft Store.",
          ],
        },
        {
          heading: "3. Permissions & Filesystem Access",
          body: [
            "CleanDesk requires local filesystem access solely to inspect developer caches, temporary folders, and user-selected directories, and to move selected items to the Recycle Bin / Trash (or permanently delete them only when explicitly requested).",
          ],
        },
        {
          heading: "4. Third-Party Services",
          body: [
            "CleanDesk does not integrate any third-party advertising SDKs, analytics trackers, or cloud storage services.",
          ],
        },
      ],
      close: "Close",
    },
    footer: {
      tagline:
        "Cross-platform disk cleaner, app uninstaller & native S.M.A.R.T. health monitor built with Rust & Tauri v2.",
      license: "Free and open-source software under GNU GPL-3.0-only.",
      linksTitle: "Project",
      resourcesTitle: "Docs & Policies",
      privacyPolicy: "Privacy Policy",
      securityPolicy: "Security Policy",
      changelog: "Changelog",
      issues: "Report an Issue",
      releases: "All Releases",
      copyright: "Built by Tran Huu Hung & the CleanDesk open-source community.",
    },
  },
};
