use crate::apps::list_installed_apps;
use crate::config::relocations_manifest_path;
use crate::health::is_elevated;
use crate::model::{
    AppInstallSource, InstalledApp, ProgressEvent, RelocatedRecord, RelocationCandidate,
    RelocationCategory, RelocationMode, RelocationRequest, RelocationResult, RelocationScanSummary,
};
use crate::safety::is_reparse_or_symlink;
use chrono::Utc;
use directories::BaseDirs;
use jwalk::WalkDir;
use std::collections::HashSet;
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};
use sysinfo::Disks;

const FREE_SPACE_MIN_MARGIN_BYTES: u64 = 50 * 1024 * 1024; // 50 MB safety buffer

#[cfg(target_os = "windows")]
fn configure_hidden_command(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

fn normalize_path_key(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    let trimmed = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    let unified = trimmed.replace('\\', "/");
    let no_trailing = if unified.len() > 1 && !unified.ends_with(":/") {
        unified.trim_end_matches('/').to_string()
    } else {
        unified
    };
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    {
        no_trailing.to_lowercase()
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        no_trailing
    }
}

fn is_same_or_child(candidate: &str, base: &str) -> bool {
    if candidate == base {
        return true;
    }
    if base.ends_with('/') {
        candidate.starts_with(base)
    } else {
        candidate.starts_with(&format!("{base}/"))
    }
}

/// Checks whether a directory is strictly forbidden from being relocated.
/// Unlike deletion protection, top-level personal folders like Downloads/Videos/Pictures
/// ARE allowed to be relocated (while system roots, $HOME, AppData root, and credentials stay blocked).
pub fn is_forbidden_relocation_source(path: &Path) -> bool {
    let norm = normalize_path_key(path);
    if norm.is_empty()
        || norm == "/"
        || (norm.len() <= 3 && norm.ends_with(":/"))
        || norm.ends_with(':')
    {
        return true;
    }

    if let Some(base) = BaseDirs::new() {
        let home_canon =
            fs::canonicalize(base.home_dir()).unwrap_or_else(|_| base.home_dir().to_path_buf());
        let home_norm = normalize_path_key(&home_canon);
        if norm == home_norm || is_same_or_child(&home_norm, &norm) {
            return true;
        }
        // Block relocating AppData / Library roots themselves
        for root_dir in [
            "appdata",
            "appdata/local",
            "appdata/roaming",
            "appdata/locallow",
            "library",
            "library/application support",
        ] {
            if norm == format!("{home_norm}/{root_dir}") {
                return true;
            }
        }
    }

    if let Some(Component::Normal(last)) = path.components().next_back() {
        let last_lower = last.to_string_lossy().to_lowercase();
        if matches!(
            last_lower.as_str(),
            ".git" | ".ssh" | ".gnupg" | ".aws" | ".kube" | ".password-store"
        ) {
            return true;
        }
    }

    #[cfg(target_os = "windows")]
    {
        let drive_prefix = norm.get(0..3).unwrap_or("");
        if drive_prefix.ends_with(":/") {
            let rel = &norm[3..];
            let protected_roots = [
                "windows",
                "program files",
                "program files (x86)",
                "programdata",
                "system volume information",
                "$recycle.bin",
                "recovery",
                "users",
            ];
            for root in protected_roots {
                if rel == root || (root == "windows" && rel.starts_with("windows/")) {
                    return true;
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let protected_roots = [
            "/system",
            "/library",
            "/applications",
            "/usr",
            "/bin",
            "/sbin",
            "/etc",
            "/var",
            "/private",
            "/users",
        ];
        for root in protected_roots {
            if norm == root || (root == "/system" && norm.starts_with("/system/")) {
                return true;
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        let protected_roots = [
            "/bin", "/boot", "/dev", "/etc", "/lib", "/lib64", "/proc", "/root", "/run", "/sbin",
            "/sys", "/usr", "/var", "/home",
        ];
        for root in protected_roots {
            if norm == root {
                return true;
            }
        }
    }

    false
}

/// Checks if any of the given process names are currently running.
fn find_running_processes(process_names: &[String]) -> Vec<String> {
    if process_names.is_empty() {
        return Vec::new();
    }

    let mut running = Vec::new();

    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("tasklist");
        cmd.args(["/FO", "CSV", "/NH"]);
        configure_hidden_command(&mut cmd);
        if let Ok(out) = cmd.output() {
            let stdout = String::from_utf8_lossy(&out.stdout).to_lowercase();
            for proc_name in process_names {
                let needle = format!("\"{}\"", proc_name.to_lowercase());
                if stdout.contains(&needle) {
                    running.push(proc_name.clone());
                }
            }
        }
    }

    #[cfg(not(target_os = "windows"))]
    {
        for proc_name in process_names {
            let mut cmd = Command::new("pgrep");
            cmd.args(["-ix", proc_name]);
            if let Ok(status) = cmd.status() {
                if status.success() {
                    running.push(proc_name.clone());
                }
            }
        }
    }

    running
}

fn measure_directory(path: &Path) -> (u64, u64) {
    if !path.exists() {
        return (0, 0);
    }
    let mut total_bytes = 0u64;
    let mut total_files = 0u64;

    for entry in WalkDir::new(path)
        .parallelism(jwalk::Parallelism::Serial)
        .follow_links(false)
        .skip_hidden(false)
        .into_iter()
        .flatten()
    {
        if entry.file_type().is_file() {
            if let Ok(meta) = entry.metadata() {
                total_bytes = total_bytes.saturating_add(meta.len());
                total_files = total_files.saturating_add(1);
            }
        }
    }

    (total_bytes, total_files)
}

fn read_link_target(path: &Path) -> Option<String> {
    if !is_reparse_or_symlink(path) {
        return None;
    }
    fs::read_link(path)
        .ok()
        .or_else(|| fs::canonicalize(path).ok())
        .map(|p| {
            let s = p.to_string_lossy().to_string();
            s.strip_prefix(r"\\?\").unwrap_or(&s).to_string()
        })
}

fn available_space_for_path(target: &Path) -> Option<u64> {
    let mut probe = target.to_path_buf();
    while !probe.exists() {
        if let Some(parent) = probe.parent() {
            probe = parent.to_path_buf();
        } else {
            break;
        }
    }
    let probe_norm = normalize_path_key(&probe);
    let disks = Disks::new_with_refreshed_list();
    let mut best_match: Option<(usize, u64)> = None;
    for disk in disks.list() {
        let mount_norm = normalize_path_key(disk.mount_point());
        if is_same_or_child(&probe_norm, &mount_norm) {
            let len = mount_norm.len();
            if best_match.is_none_or(|(best_len, _)| len > best_len) {
                best_match = Some((len, disk.available_space()));
            }
        }
    }
    best_match.map(|(_, avail)| avail)
}

fn load_manifest_records() -> Vec<RelocatedRecord> {
    let path = relocations_manifest_path();
    let Ok(raw) = fs::read_to_string(&path) else {
        return Vec::new();
    };
    let mut records: Vec<RelocatedRecord> = serde_json::from_str(&raw).unwrap_or_default();
    for rec in &mut records {
        let src = Path::new(&rec.source_path);
        let dst = Path::new(&rec.dest_path);
        rec.is_active_link = rec.mode == RelocationMode::Junction
            && is_reparse_or_symlink(src)
            && dst.is_dir();
    }
    records
}

fn save_manifest_records(records: &[RelocatedRecord]) -> Result<(), String> {
    let path = relocations_manifest_path();
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed to create manifest directory: {e}"))?;
    }
    let json = serde_json::to_string_pretty(records)
        .map_err(|e| format!("Failed to serialize relocation manifest: {e}"))?;
    fs::write(&path, json).map_err(|e| format!("Failed to write relocation manifest: {e}"))
}

pub fn remove_relocation_record(record_id: &str) -> Result<Vec<RelocatedRecord>, String> {
    let mut records = load_manifest_records();
    records.retain(|r| r.id != record_id);
    save_manifest_records(&records)?;
    Ok(records)
}

struct PresetSpec {
    id: &'static str,
    name: &'static str,
    description: &'static str,
    category: RelocationCategory,
    path: PathBuf,
    recommended_mode: RelocationMode,
    app_setting_hint: Option<&'static str>,
    process_names: &'static [&'static str],
}

#[allow(clippy::vec_init_then_push)]
fn build_presets() -> Vec<PresetSpec> {
    let Some(base) = BaseDirs::new() else {
        return Vec::new();
    };
    let home = base.home_dir().to_path_buf();
    let mut presets = Vec::new();

    #[cfg(target_os = "windows")]
    {
        let local = base.data_local_dir().to_path_buf();
        let roaming = base.data_dir().to_path_buf();

        presets.push(PresetSpec {
            id: "zalo_pc_data",
            name: "ZaloPC (Dữ liệu & Media)",
            description: "Toàn bộ dữ liệu chat, ảnh, video và bộ nhớ đệm của Zalo Desktop",
            category: RelocationCategory::ChatApp,
            path: local.join("ZaloPC"),
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: None,
            process_names: &["Zalo.exe", "ZaloCall.exe"],
        });

        presets.push(PresetSpec {
            id: "zalo_received_files",
            name: "Zalo Received Files",
            description: "Thư mục chứa tài liệu, ảnh và tệp tải về từ Zalo",
            category: RelocationCategory::ChatApp,
            path: home.join("Documents").join("Zalo Received Files"),
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: Some("zalo_received"),
            process_names: &["Zalo.exe"],
        });

        presets.push(PresetSpec {
            id: "telegram_tdata",
            name: "Telegram Desktop (tdata)",
            description: "Dữ liệu cục bộ, ảnh và video đã tải của Telegram Desktop",
            category: RelocationCategory::ChatApp,
            path: roaming.join("Telegram Desktop").join("tdata"),
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: None,
            process_names: &["Telegram.exe"],
        });
    }

    #[cfg(target_os = "macos")]
    {
        let app_support = home.join("Library").join("Application Support");
        presets.push(PresetSpec {
            id: "zalo_pc_data",
            name: "ZaloPC (Data & Media)",
            description: "Zalo Desktop chat database, cached images, and videos",
            category: RelocationCategory::ChatApp,
            path: app_support.join("ZaloPC"),
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: None,
            process_names: &["Zalo"],
        });
        presets.push(PresetSpec {
            id: "zalo_received_files",
            name: "Zalo Received Files",
            description: "Documents and media downloaded from Zalo chats",
            category: RelocationCategory::ChatApp,
            path: home.join("Documents").join("Zalo Received Files"),
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: Some("zalo_received"),
            process_names: &["Zalo"],
        });
    }

    // Cross-platform AI & Developer heavy folders
    presets.push(PresetSpec {
        id: "ollama_models",
        name: "Ollama Models",
        description: "Các mô hình AI cục bộ của Ollama (thường chiếm hàng chục GB)",
        category: RelocationCategory::AiDev,
        path: home.join(".ollama").join("models"),
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: Some("ollama_models"),
        process_names: &["ollama.exe", "ollama"],
    });

    presets.push(PresetSpec {
        id: "huggingface_cache",
        name: "HuggingFace Cache",
        description: "Kho model và dataset tải về từ HuggingFace Hub",
        category: RelocationCategory::AiDev,
        path: home.join(".cache").join("huggingface"),
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: None,
        process_names: &[],
    });

    presets.push(PresetSpec {
        id: "lmstudio_models",
        name: "LM Studio Models",
        description: "Các tệp model GGUF/MLX cục bộ của LM Studio",
        category: RelocationCategory::AiDev,
        path: home.join(".lmstudio").join("models"),
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: None,
        process_names: &["LM Studio.exe", "LM Studio"],
    });

    // User personal media/download folders
    presets.push(PresetSpec {
        id: "user_downloads",
        name: "Downloads",
        description: "Thư mục tệp tải xuống mặc định của người dùng",
        category: RelocationCategory::UserFolder,
        path: home.join("Downloads"),
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: None,
        process_names: &[],
    });

    presets.push(PresetSpec {
        id: "user_videos",
        name: "Videos",
        description: "Thư mục Video cá nhân",
        category: RelocationCategory::UserFolder,
        path: home.join("Videos"),
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: None,
        process_names: &[],
    });

    presets
}

/// Checks whether a directory requires Administrator / elevated privileges to rename and link.
pub fn path_requires_admin(path: &Path) -> bool {
    let norm = normalize_path_key(path);
    #[cfg(target_os = "windows")]
    {
        let drive_prefix = norm.get(0..3).unwrap_or("");
        if drive_prefix.ends_with(":/") {
            let rel = &norm[3..];
            return rel.starts_with("program files/")
                || rel.starts_with("program files (x86)/")
                || rel.starts_with("programdata/");
        }
        false
    }
    #[cfg(target_os = "macos")]
    {
        norm.starts_with("/applications/")
    }
    #[cfg(target_os = "linux")]
    {
        norm.starts_with("/opt/") || norm.starts_with("/usr/")
    }
}

/// Checks if an installed application is a critical system component, driver, runtime,
/// security product, or CleanDesk itself and MUST NOT be relocated.
fn is_protected_installed_app(app: &InstalledApp, install_path: &Path) -> bool {
    if app.is_system_component || app.is_drive_offline {
        return true;
    }
    let combined = format!(
        "{} {} {}",
        app.name.to_lowercase(),
        app.publisher.as_deref().unwrap_or("").to_lowercase(),
        install_path.to_string_lossy().to_lowercase()
    );
    const BLOCKED_KEYWORDS: &[&str] = &[
        "cleandesk",
        "microsoft edge",
        "webview2",
        "visual c++",
        "redistributable",
        "vcredist",
        ".net runtime",
        ".net desktop",
        "windows desktop runtime",
        "windows app runtime",
        "windows sdk",
        "windows driver",
        "nvidia",
        "geforce experience",
        "amd software",
        "radeon",
        "intel(r)",
        "realtek",
        "defender",
        "kaspersky",
        "bitdefender",
        "avast",
        "avg antivirus",
        "norton",
        "mcafee",
        "eset",
        "malwarebytes",
        "riot vanguard",
        "easyanticheat",
        "battleye",
        "faceit ac",
        "vmware",
        "virtualbox",
        "docker desktop",
        "wireguard",
        "openvpn",
        "tailscale",
        "cloudflare warp",
        "onedrive",
        "google drive",
    ];
    BLOCKED_KEYWORDS.iter().any(|kw| combined.contains(kw))
}

/// Discovers top-level executable names inside an app's install folder to warn if the app is running.
fn discover_app_executables(install_dir: &Path) -> Vec<String> {
    let Ok(entries) = fs::read_dir(install_dir) else {
        return Vec::new();
    };
    let mut exes = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let Some(ext) = p.extension() else {
            continue;
        };
        if !ext.eq_ignore_ascii_case("exe") {
            continue;
        }
        let Some(file_name) = p.file_name().map(|n| n.to_string_lossy().to_string()) else {
            continue;
        };
        let lower = file_name.to_lowercase();
        if lower.starts_with("unins")
            || lower.contains("uninstall")
            || lower.contains("setup")
            || lower.contains("update")
            || lower.contains("crash")
            || lower.contains("helper")
            || lower.contains("elevat")
        {
            continue;
        }
        exes.push(file_name);
        if exes.len() >= 4 {
            break;
        }
    }
    exes
}

fn scan_movable_installed_apps(existing_paths: &HashSet<String>) -> Vec<RelocationCandidate> {
    let summary = list_installed_apps();
    let mut results = Vec::new();
    let mut seen_paths: HashSet<String> = existing_paths.clone();

    for app in summary.apps {
        if app.source == AppInstallSource::WindowsStore {
            continue;
        }
        let Some(raw_loc) = app.install_location.as_deref() else {
            continue;
        };
        let trimmed = raw_loc.trim().trim_matches('"');
        if trimmed.is_empty() {
            continue;
        }
        let path = PathBuf::from(trimmed);
        if (!path.is_dir() && !is_reparse_or_symlink(&path))
            || is_forbidden_relocation_source(&path)
            || is_protected_installed_app(&app, &path)
        {
            continue;
        }

        let key = normalize_path_key(&path);
        if !seen_paths.insert(key) {
            continue;
        }

        let is_linked = is_reparse_or_symlink(&path);
        let link_target = if is_linked {
            read_link_target(&path)
        } else {
            None
        };

        let (size_bytes, file_count) = if let Some(est) = app.estimated_size_bytes.filter(|&s| s > 0)
        {
            (est, 0)
        } else if is_linked {
            link_target
                .as_deref()
                .map(|t| measure_directory(Path::new(t)))
                .unwrap_or((0, 0))
        } else {
            measure_directory(&path)
        };

        let proc_names = discover_app_executables(&path);
        let is_running = !find_running_processes(&proc_names).is_empty();
        let needs_admin = path_requires_admin(&path);

        let desc = match (&app.publisher, &app.version) {
            (Some(pub_name), Some(ver)) => format!("{pub_name} · v{ver}"),
            (Some(pub_name), None) => pub_name.clone(),
            (None, Some(ver)) => format!("v{ver}"),
            (None, None) => trimmed.to_string(),
        };

        results.push(RelocationCandidate {
            id: format!("app_{}", app.id),
            name: app.name,
            description: desc,
            category: RelocationCategory::InstalledApp,
            source_path: path.to_string_lossy().to_string(),
            size_bytes,
            file_count,
            is_already_linked: is_linked,
            link_target,
            recommended_mode: RelocationMode::Junction,
            app_setting_hint: None,
            process_names: proc_names,
            is_process_running: is_running,
            requires_admin: needs_admin,
            is_installed_app: true,
        });
    }

    results.sort_by(|a, b| {
        a.is_already_linked
            .cmp(&b.is_already_linked)
            .then_with(|| b.size_bytes.cmp(&a.size_bytes))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    results
}

pub fn scan_relocation_candidates() -> RelocationScanSummary {
    let start = Instant::now();
    let presets = build_presets();
    let mut candidates = Vec::new();

    for preset in presets {
        if !preset.path.exists() && !is_reparse_or_symlink(&preset.path) {
            continue;
        }
        let is_linked = is_reparse_or_symlink(&preset.path);
        let link_target = if is_linked {
            read_link_target(&preset.path)
        } else {
            None
        };

        let (size_bytes, file_count) = if is_linked {
            if let Some(ref target) = link_target {
                measure_directory(Path::new(target))
            } else {
                (0, 0)
            }
        } else {
            measure_directory(&preset.path)
        };

        let proc_names: Vec<String> = preset.process_names.iter().map(|s| s.to_string()).collect();
        let is_running = !find_running_processes(&proc_names).is_empty();

        candidates.push(RelocationCandidate {
            id: preset.id.to_string(),
            name: preset.name.to_string(),
            description: preset.description.to_string(),
            category: preset.category,
            source_path: preset.path.to_string_lossy().to_string(),
            size_bytes,
            file_count,
            is_already_linked: is_linked,
            link_target,
            recommended_mode: preset.recommended_mode,
            app_setting_hint: preset.app_setting_hint.map(|s| s.to_string()),
            process_names: proc_names,
            is_process_running: is_running,
            requires_admin: path_requires_admin(&preset.path),
            is_installed_app: false,
        });
    }

    // Sort: unlinked heavy folders first, then already linked
    candidates.sort_by(|a, b| {
        a.is_already_linked
            .cmp(&b.is_already_linked)
            .then_with(|| b.size_bytes.cmp(&a.size_bytes))
    });

    let existing_keys: HashSet<String> = candidates
        .iter()
        .map(|c| normalize_path_key(Path::new(&c.source_path)))
        .collect();
    let app_candidates = scan_movable_installed_apps(&existing_keys);

    let total_movable_bytes: u64 = candidates
        .iter()
        .chain(app_candidates.iter())
        .filter(|c| !c.is_already_linked)
        .map(|c| c.size_bytes)
        .sum();

    let records = load_manifest_records();

    RelocationScanSummary {
        candidates,
        app_candidates,
        records,
        total_movable_bytes,
        is_elevated: is_elevated(),
        duration_ms: start.elapsed().as_millis() as u64,
    }
}

pub fn inspect_custom_relocation_path(raw_path: &str) -> Result<RelocationCandidate, String> {
    let trimmed = raw_path.trim();
    if trimmed.is_empty() {
        return Err("Đường dẫn thư mục không được để trống.".to_string());
    }
    let path = PathBuf::from(trimmed);
    if !path.exists() && !is_reparse_or_symlink(&path) {
        return Err(format!("Không tìm thấy thư mục: {trimmed}"));
    }
    if !path.is_dir() && !is_reparse_or_symlink(&path) {
        return Err("Chỉ hỗ trợ chuyển thư mục (không chọn tệp đơn lẻ).".to_string());
    }
    if is_forbidden_relocation_source(&path) {
        return Err(format!(
            "Thư mục hệ thống hoặc nhạy cảm được bảo vệ, không thể chuyển: {trimmed}"
        ));
    }

    let is_linked = is_reparse_or_symlink(&path);
    let link_target = if is_linked {
        read_link_target(&path)
    } else {
        None
    };

    let (size_bytes, file_count) = if is_linked {
        link_target
            .as_deref()
            .map(|t| measure_directory(Path::new(t)))
            .unwrap_or((0, 0))
    } else {
        measure_directory(&path)
    };

    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| trimmed.to_string());

    let proc_names = discover_app_executables(&path);
    let is_running = !find_running_processes(&proc_names).is_empty();
    let needs_admin = path_requires_admin(&path);
    let looks_like_app = !proc_names.is_empty() || needs_admin;

    Ok(RelocationCandidate {
        id: format!("custom_{}", normalize_path_key(&path)),
        name,
        description: trimmed.to_string(),
        category: if looks_like_app {
            RelocationCategory::InstalledApp
        } else {
            RelocationCategory::Custom
        },
        source_path: path.to_string_lossy().to_string(),
        size_bytes,
        file_count,
        is_already_linked: is_linked,
        link_target,
        recommended_mode: RelocationMode::Junction,
        app_setting_hint: None,
        process_names: proc_names,
        is_process_running: is_running,
        requires_admin: needs_admin,
        is_installed_app: looks_like_app,
    })
}

fn validate_move_paths(source: &Path, dest: &Path) -> Result<(), String> {
    if !source.exists() {
        return Err(format!("Thư mục nguồn không tồn tại: {}", source.display()));
    }
    if is_reparse_or_symlink(source) {
        return Err(format!(
            "Thư mục nguồn đã là liên kết (Junction/Symlink): {}",
            source.display()
        ));
    }
    if !source.is_dir() {
        return Err("Đường dẫn nguồn phải là một thư mục.".to_string());
    }
    if is_forbidden_relocation_source(source) {
        return Err(format!(
            "Không được phép di chuyển thư mục hệ thống hoặc nhạy cảm: {}",
            source.display()
        ));
    }

    let src_norm = normalize_path_key(source);
    let dst_norm = normalize_path_key(dest);
    if src_norm == dst_norm {
        return Err("Thư mục đích không được trùng với thư mục nguồn.".to_string());
    }
    if is_same_or_child(&dst_norm, &src_norm) {
        return Err("Thư mục đích không được nằm bên trong thư mục nguồn.".to_string());
    }
    if is_same_or_child(&src_norm, &dst_norm) {
        return Err("Thư mục nguồn không được nằm bên trong thư mục đích.".to_string());
    }

    if dest.exists() {
        if !dest.is_dir() {
            return Err(format!(
                "Đường dẫn đích đã tồn tại dưới dạng tệp: {}",
                dest.display()
            ));
        }
        let mut entries = fs::read_dir(dest)
            .map_err(|e| format!("Không thể kiểm tra thư mục đích: {e}"))?;
        if entries.next().is_some() {
            return Err(format!(
                "Thư mục đích không trống ({}). Hãy chọn thư mục đích mới để tránh ghi đè dữ liệu.",
                dest.display()
            ));
        }
    }

    Ok(())
}

fn create_directory_link(link_path: &Path, target_path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let link_str = link_path.to_string_lossy().to_string();
        let target_str = target_path.to_string_lossy().to_string();
        let mut cmd = Command::new("cmd");
        cmd.args(["/C", "mklink", "/J", &link_str, &target_str]);
        configure_hidden_command(&mut cmd);
        let output = cmd
            .output()
            .map_err(|e| format!("Không thể gọi mklink /J: {e}"))?;
        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            let stdout = String::from_utf8_lossy(&output.stdout);
            return Err(format!(
                "Tạo NTFS Junction thất bại: {} {}",
                stderr.trim(),
                stdout.trim()
            ));
        }
        Ok(())
    }

    #[cfg(not(target_os = "windows"))]
    {
        std::os::unix::fs::symlink(target_path, link_path)
            .map_err(|e| format!("Tạo Symbolic Link thất bại: {e}"))
    }
}

fn remove_directory_link(link_path: &Path) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        // On Windows, fs::remove_dir removes an NTFS directory junction WITHOUT deleting target contents.
        fs::remove_dir(link_path).map_err(|e| format!("Không thể gỡ NTFS Junction: {e}"))
    }

    #[cfg(not(target_os = "windows"))]
    {
        fs::remove_file(link_path).map_err(|e| format!("Không thể gỡ Symbolic Link: {e}"))
    }
}

fn copy_directory_tree<F>(
    src: &Path,
    dst: &Path,
    total_bytes: u64,
    phase: &str,
    rule_label: &str,
    cancel: &AtomicBool,
    on_progress: &mut F,
) -> Result<(u64, u64), String>
where
    F: FnMut(ProgressEvent),
{
    fs::create_dir_all(dst)
        .map_err(|e| format!("Không thể tạo thư mục đích {}: {e}", dst.display()))?;

    let mut copied_bytes = 0u64;
    let mut copied_files = 0u64;
    let mut last_emit = Instant::now();

    for entry_res in WalkDir::new(src)
        .parallelism(jwalk::Parallelism::Serial)
        .follow_links(false)
        .skip_hidden(false)
        .into_iter()
    {
        if cancel.load(Ordering::Relaxed) {
            return Err("Đã hủy theo yêu cầu người dùng.".to_string());
        }

        let entry = entry_res.map_err(|e| format!("Lỗi đọc thư mục nguồn: {e}"))?;
        let entry_path = entry.path();
        let rel = entry_path
            .strip_prefix(src)
            .map_err(|e| format!("Lỗi tính đường dẫn tương đối: {e}"))?;
        if rel.as_os_str().is_empty() {
            continue;
        }
        let target_path = dst.join(rel);
        let ft = entry.file_type();

        if ft.is_dir() {
            fs::create_dir_all(&target_path).map_err(|e| {
                format!("Không thể tạo thư mục con {}: {e}", target_path.display())
            })?;
        } else if ft.is_file() {
            if let Some(parent) = target_path.parent() {
                fs::create_dir_all(parent)
                    .map_err(|e| format!("Không thể tạo thư mục cha {}: {e}", parent.display()))?;
            }
            let bytes = fs::copy(&entry_path, &target_path).map_err(|e| {
                format!(
                    "Không thể sao chép tệp {} (có thể đang được ứng dụng sử dụng): {e}",
                    entry_path.display()
                )
            })?;
            copied_bytes = copied_bytes.saturating_add(bytes);
            copied_files = copied_files.saturating_add(1);

            if last_emit.elapsed().as_millis() >= 80 {
                let pct = if total_bytes > 0 {
                    (((copied_bytes as f64 / total_bytes as f64) * 80.0).min(80.0) as u8) + 10
                } else {
                    50
                };
                on_progress(ProgressEvent {
                    phase: phase.to_string(),
                    current_rule: rule_label.to_string(),
                    current_path: entry_path.to_string_lossy().to_string(),
                    scanned_items: copied_files as usize,
                    total_items: None,
                    found_bytes: copied_bytes,
                    percent: pct,
                });
                last_emit = Instant::now();
            }
        }
    }

    Ok((copied_bytes, copied_files))
}

fn make_backup_sibling(path: &Path, tag: &str) -> Result<PathBuf, String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("Không xác định được thư mục cha của {}", path.display()))?;
    let name = path
        .file_name()
        .ok_or_else(|| format!("Không xác định được tên thư mục {}", path.display()))?
        .to_string_lossy();
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    Ok(parent.join(format!(".{name}.cleandesk_{tag}_{ts}")))
}

pub fn execute_relocation<F>(
    req: &RelocationRequest,
    cancel: &AtomicBool,
    mut on_progress: F,
) -> Result<RelocationResult, String>
where
    F: FnMut(ProgressEvent),
{
    let start = Instant::now();
    let source = PathBuf::from(req.source_path.trim());
    let dest = PathBuf::from(req.dest_path.trim());

    validate_move_paths(&source, &dest)?;

    if path_requires_admin(&source) && !is_elevated() {
        return Err(
            "Thư mục này nằm trong vùng hệ thống (Program Files) nên cần quyền Administrator. Hãy bấm nút \"Khởi chạy với quyền Admin\" rồi thử lại."
                .to_string(),
        );
    }

    // Check running processes before touching any files
    let running = find_running_processes(&req.process_names);
    if !running.is_empty() {
        return Err(format!(
            "Ứng dụng đang chạy ({}). Vui lòng thoát hoàn toàn ứng dụng (kể cả biểu tượng dưới khay hệ thống) rồi thử lại.",
            running.join(", ")
        ));
    }

    on_progress(ProgressEvent {
        phase: "relocate_scan".to_string(),
        current_rule: req.name.clone(),
        current_path: source.to_string_lossy().to_string(),
        scanned_items: 0,
        total_items: None,
        found_bytes: 0,
        percent: 5,
    });

    let (source_bytes, source_files) = measure_directory(&source);
    if cancel.load(Ordering::Relaxed) {
        return Err("Đã hủy theo yêu cầu người dùng.".to_string());
    }

    // Check free space on destination drive
    let required_bytes = source_bytes.saturating_add(FREE_SPACE_MIN_MARGIN_BYTES);
    if let Some(avail) = available_space_for_path(&dest) {
        if avail < required_bytes {
            return Err(format!(
                "Ổ đĩa đích không đủ dung lượng trống (cần tối thiểu {} MB, hiện còn {} MB).",
                required_bytes / (1024 * 1024),
                avail / (1024 * 1024)
            ));
        }
    }

    // Step 1: Copy tree to destination
    let copy_res = copy_directory_tree(
        &source,
        &dest,
        source_bytes,
        "relocate_copy",
        &req.name,
        cancel,
        &mut on_progress,
    );
    let (copied_bytes, copied_files) = match copy_res {
        Ok(stats) => stats,
        Err(err) => {
            let _ = fs::remove_dir_all(&dest);
            return Err(err);
        }
    };

    // Step 2: Verify destination integrity
    on_progress(ProgressEvent {
        phase: "relocate_verify".to_string(),
        current_rule: req.name.clone(),
        current_path: dest.to_string_lossy().to_string(),
        scanned_items: copied_files as usize,
        total_items: None,
        found_bytes: copied_bytes,
        percent: 92,
    });

    let (verify_bytes, verify_files) = measure_directory(&dest);
    if verify_files < source_files || verify_bytes < source_bytes {
        let _ = fs::remove_dir_all(&dest);
        return Err(format!(
            "Kiểm tra toàn vẹn thất bại (nguồn: {source_files} tệp / {source_bytes} B, đích: {verify_files} tệp / {verify_bytes} B). Thư mục gốc vẫn an toàn."
        ));
    }

    // Step 3: Atomic swap (rename source -> backup, create junction if requested, remove backup)
    on_progress(ProgressEvent {
        phase: "relocate_link".to_string(),
        current_rule: req.name.clone(),
        current_path: source.to_string_lossy().to_string(),
        scanned_items: verify_files as usize,
        total_items: None,
        found_bytes: verify_bytes,
        percent: 96,
    });

    let backup_path = make_backup_sibling(&source, "bak")?;
    if let Err(e) = fs::rename(&source, &backup_path) {
        let _ = fs::remove_dir_all(&dest);
        return Err(format!(
            "Không thể khóa thư mục nguồn để chuyển (có thể tệp đang mở bởi ứng dụng khác): {e}. Dữ liệu gốc vẫn nguyên vẹn."
        ));
    }

    if req.mode == RelocationMode::Junction {
        if let Err(link_err) = create_directory_link(&source, &dest) {
            // Rollback immediately!
            let _ = fs::rename(&backup_path, &source);
            let _ = fs::remove_dir_all(&dest);
            return Err(format!("{link_err}. Đã tự động hoàn tác, dữ liệu gốc vẫn nguyên vẹn."));
        }
    }

    // Clean up backup directory
    if let Err(rm_err) = fs::remove_dir_all(&backup_path) {
        // The move/junction already succeeded; inform user about leftover backup folder
        let record = build_and_save_record(req, &source, &dest, verify_bytes, verify_files);
        return Ok(RelocationResult {
            success: true,
            source_path: source.to_string_lossy().to_string(),
            dest_path: dest.to_string_lossy().to_string(),
            mode: req.mode,
            bytes_moved: verify_bytes,
            files_moved: verify_files,
            duration_ms: start.elapsed().as_millis() as u64,
            message: format!(
                "Chuyển hoàn tất nhưng chưa thể xóa bản sao lưu tạm {} ({rm_err}). Bạn có thể xóa thủ công sau khi kiểm tra.",
                backup_path.display()
            ),
            record: Some(record),
        });
    }

    let record = build_and_save_record(req, &source, &dest, verify_bytes, verify_files);

    on_progress(ProgressEvent {
        phase: "relocate_done".to_string(),
        current_rule: req.name.clone(),
        current_path: dest.to_string_lossy().to_string(),
        scanned_items: verify_files as usize,
        total_items: None,
        found_bytes: verify_bytes,
        percent: 100,
    });

    Ok(RelocationResult {
        success: true,
        source_path: source.to_string_lossy().to_string(),
        dest_path: dest.to_string_lossy().to_string(),
        mode: req.mode,
        bytes_moved: verify_bytes,
        files_moved: verify_files,
        duration_ms: start.elapsed().as_millis() as u64,
        message: if req.mode == RelocationMode::Junction {
            "Đã chuyển dữ liệu sang ổ đĩa mới và tạo liên kết Junction thành công.".to_string()
        } else {
            "Đã di chuyển thư mục sang ổ đĩa mới thành công.".to_string()
        },
        record: Some(record),
    })
}

fn build_and_save_record(
    req: &RelocationRequest,
    source: &Path,
    dest: &Path,
    size_bytes: u64,
    file_count: u64,
) -> RelocatedRecord {
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let record = RelocatedRecord {
        id: format!("reloc_{ts}"),
        name: req.name.clone(),
        source_path: source.to_string_lossy().to_string(),
        dest_path: dest.to_string_lossy().to_string(),
        mode: req.mode,
        size_bytes,
        file_count,
        moved_at: Utc::now().to_rfc3339(),
        is_active_link: req.mode == RelocationMode::Junction,
        process_names: req.process_names.clone(),
    };

    let mut records = load_manifest_records();
    let src_key = normalize_path_key(source);
    records.retain(|r| normalize_path_key(Path::new(&r.source_path)) != src_key);
    records.insert(0, record.clone());
    let _ = save_manifest_records(&records);
    record
}

pub fn restore_relocation<F>(
    record_id: &str,
    cancel: &AtomicBool,
    mut on_progress: F,
) -> Result<RelocationResult, String>
where
    F: FnMut(ProgressEvent),
{
    let start = Instant::now();
    let records = load_manifest_records();
    let record = records
        .iter()
        .find(|r| r.id == record_id)
        .cloned()
        .ok_or_else(|| "Không tìm thấy bản ghi chuyển lưu trữ để hoàn tác.".to_string())?;

    let source = PathBuf::from(&record.source_path);
    let dest = PathBuf::from(&record.dest_path);

    if !dest.is_dir() {
        return Err(format!(
            "Thư mục đích không còn tồn tại để hoàn tác: {}",
            dest.display()
        ));
    }

    if record.mode == RelocationMode::Junction && !is_reparse_or_symlink(&source) {
        return Err(format!(
            "Đường dẫn gốc không còn là liên kết Junction/Symlink: {}",
            source.display()
        ));
    }
    if record.mode == RelocationMode::PlainMove && source.exists() {
        return Err(format!(
            "Đường dẫn gốc đã tồn tại thư mục khác ({}), không thể ghi đè khi hoàn tác.",
            source.display()
        ));
    }

    if path_requires_admin(&source) && !is_elevated() {
        return Err(
            "Đường dẫn gốc nằm trong vùng hệ thống (Program Files) nên cần quyền Administrator để hoàn tác."
                .to_string(),
        );
    }

    let running = find_running_processes(&record.process_names);
    if !running.is_empty() {
        return Err(format!(
            "Ứng dụng đang chạy ({}). Vui lòng đóng hoàn toàn trước khi hoàn tác.",
            running.join(", ")
        ));
    }

    on_progress(ProgressEvent {
        phase: "relocate_scan".to_string(),
        current_rule: record.name.clone(),
        current_path: dest.to_string_lossy().to_string(),
        scanned_items: 0,
        total_items: None,
        found_bytes: 0,
        percent: 5,
    });

    let (dest_bytes, dest_files) = measure_directory(&dest);
    let required_bytes = dest_bytes.saturating_add(FREE_SPACE_MIN_MARGIN_BYTES);
    if let Some(avail) = available_space_for_path(&source) {
        if avail < required_bytes {
            return Err(format!(
                "Ổ đĩa gốc không đủ dung lượng trống để hoàn tác (cần tối thiểu {} MB, hiện còn {} MB).",
                required_bytes / (1024 * 1024),
                avail / (1024 * 1024)
            ));
        }
    }

    // Copy back to a sibling staging directory on the original drive FIRST
    let staging = make_backup_sibling(&source, "restore")?;
    let copy_res = copy_directory_tree(
        &dest,
        &staging,
        dest_bytes,
        "relocate_copy",
        &record.name,
        cancel,
        &mut on_progress,
    );
    let (copied_bytes, copied_files) = match copy_res {
        Ok(stats) => stats,
        Err(err) => {
            let _ = fs::remove_dir_all(&staging);
            return Err(err);
        }
    };

    on_progress(ProgressEvent {
        phase: "relocate_verify".to_string(),
        current_rule: record.name.clone(),
        current_path: staging.to_string_lossy().to_string(),
        scanned_items: copied_files as usize,
        total_items: None,
        found_bytes: copied_bytes,
        percent: 92,
    });

    let (verify_bytes, verify_files) = measure_directory(&staging);
    if verify_files < dest_files || verify_bytes < dest_bytes {
        let _ = fs::remove_dir_all(&staging);
        return Err("Kiểm tra toàn vẹn khi hoàn tác thất bại. Liên kết cũ vẫn được giữ nguyên.".to_string());
    }

    // Swap: remove link (if junction) -> rename staging to source
    if record.mode == RelocationMode::Junction {
        remove_directory_link(&source).inspect_err(|_| {
            let _ = fs::remove_dir_all(&staging);
        })?;
    }

    if let Err(rename_err) = fs::rename(&staging, &source) {
        if record.mode == RelocationMode::Junction {
            let _ = create_directory_link(&source, &dest);
        }
        let _ = fs::remove_dir_all(&staging);
        return Err(format!(
            "Không thể khôi phục về đường dẫn gốc ({rename_err}). Liên kết cũ đã được giữ nguyên."
        ));
    }

    // Remove the relocated folder on destination drive
    let _ = fs::remove_dir_all(&dest);

    let mut updated = load_manifest_records();
    updated.retain(|r| r.id != record_id);
    let _ = save_manifest_records(&updated);

    on_progress(ProgressEvent {
        phase: "relocate_done".to_string(),
        current_rule: record.name.clone(),
        current_path: source.to_string_lossy().to_string(),
        scanned_items: verify_files as usize,
        total_items: None,
        found_bytes: verify_bytes,
        percent: 100,
    });

    Ok(RelocationResult {
        success: true,
        source_path: source.to_string_lossy().to_string(),
        dest_path: dest.to_string_lossy().to_string(),
        mode: record.mode,
        bytes_moved: verify_bytes,
        files_moved: verify_files,
        duration_ms: start.elapsed().as_millis() as u64,
        message: "Đã hoàn tác và đưa dữ liệu về lại ổ đĩa gốc thành công.".to_string(),
        record: None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn blocks_protected_and_nested_relocation_paths() {
        let tmp = tempdir().unwrap();
        let src = tmp.path().join("ZaloPC");
        fs::create_dir_all(&src).unwrap();
        let nested_dst = src.join("sub_dest");

        assert!(validate_move_paths(&src, &nested_dst).is_err());
        assert!(validate_move_paths(&src, &src).is_err());

        #[cfg(target_os = "windows")]
        assert!(is_forbidden_relocation_source(Path::new(r"C:\Windows")));
        #[cfg(not(target_os = "windows"))]
        assert!(is_forbidden_relocation_source(Path::new("/etc")));
    }

    #[test]
    fn plain_move_and_junction_roundtrip() {
        let tmp = tempdir().unwrap();
        let src = tmp.path().join("AppDataSample");
        let dst = tmp.path().join("TargetDrive").join("AppDataSample");
        fs::create_dir_all(src.join("media")).unwrap();
        fs::write(src.join("media").join("photo.bin"), b"hello-cleandesk").unwrap();

        let cancel = AtomicBool::new(false);
        let req = RelocationRequest {
            source_path: src.to_string_lossy().to_string(),
            dest_path: dst.to_string_lossy().to_string(),
            mode: RelocationMode::Junction,
            name: "Sample".to_string(),
            process_names: Vec::new(),
        };

        let result = execute_relocation(&req, &cancel, |_| {}).expect("junction move should succeed");
        assert!(result.success);
        assert_eq!(result.files_moved, 1);
        assert!(is_reparse_or_symlink(&src));
        assert_eq!(
            fs::read(src.join("media").join("photo.bin")).unwrap(),
            b"hello-cleandesk"
        );

        let rec = result.record.expect("record should be created");
        let restored = restore_relocation(&rec.id, &cancel, |_| {}).expect("restore should succeed");
        assert!(restored.success);
        assert!(!is_reparse_or_symlink(&src));
        assert!(!dst.exists());
        assert_eq!(
            fs::read(src.join("media").join("photo.bin")).unwrap(),
            b"hello-cleandesk"
        );
    }
}
