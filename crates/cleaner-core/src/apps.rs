use crate::apps_deep;
use crate::model::{
    AppInstallSource, AppLeftoverItem, AuditEntry, DeleteMode, InstalledApp, InstalledAppsSummary,
    ProgressEvent, UninstallAppResult,
};
use crate::safety::append_audit_entry;
use base64::Engine as _;
use chrono::Utc;
use std::collections::HashMap;
use std::sync::atomic::AtomicBool;
use std::time::Instant;

#[derive(Debug, Clone)]
pub(crate) struct AppRecord {
    pub(crate) public: InstalledApp,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub(crate) display_icon: Option<String>,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub(crate) uninstall_command: Option<String>,
    #[cfg_attr(not(target_os = "windows"), allow(dead_code))]
    pub(crate) quiet_uninstall_command: Option<String>,
}

/// Lists installed applications on the current OS, sorted by estimated size (largest first)
/// and then alphabetically by name.
pub fn list_installed_apps() -> InstalledAppsSummary {
    let started = Instant::now();
    let records = collect_app_records(true);
    let mut apps: Vec<InstalledApp> = records.into_iter().map(|r| r.public).collect();
    apps_deep::annotate_apps_drive_info(&mut apps);

    apps.sort_by(|a, b| {
        b.estimated_size_bytes
            .unwrap_or(0)
            .cmp(&a.estimated_size_bytes.unwrap_or(0))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total_known_size_bytes = apps
        .iter()
        .filter(|a| !a.is_system_component)
        .filter_map(|a| a.estimated_size_bytes)
        .sum();
    let total_apps = apps.len();

    InstalledAppsSummary {
        apps,
        total_apps,
        total_known_size_bytes,
        is_deep_scan: false,
        store_apps_count: 0,
        total_related_data_bytes: 0,
        orphaned_leftovers: Vec::new(),
        total_leftover_bytes: 0,
        cancelled: false,
        duration_ms: started.elapsed().as_millis() as u64,
    }
}

/// Performs a deep application scan:
/// - Collects native + Microsoft Store (Windows) apps with icons
/// - Measures actual on-disk install sizes & related AppData/Cache/ProgramData folders
/// - Detects stale orphaned leftover folders from previously uninstalled apps
pub fn run_deep_app_scan<F>(
    whitelist: &[String],
    cancel: &AtomicBool,
    on_progress: F,
) -> InstalledAppsSummary
where
    F: Fn(ProgressEvent),
{
    let records = collect_app_records(true);
    apps_deep::run_deep_app_scan_impl(records, whitelist, cancel, on_progress)
}

/// Scans for remaining leftover folders belonging to a specific application (e.g. after uninstall).
pub fn scan_app_leftovers(
    app_name: &str,
    publisher: Option<&str>,
    install_location: Option<&str>,
    whitelist: &[String],
) -> Vec<AppLeftoverItem> {
    apps_deep::scan_app_leftovers_impl(app_name, publisher, install_location, whitelist)
}

/// Launches the OS-native uninstaller for an application looked up by `app_id`.
///
/// Security invariant: uninstall commands are never accepted from the frontend; the backend
/// always resolves `app_id` directly against the live OS app registry/catalog.
pub fn uninstall_app(app_id: &str, quiet: bool) -> Result<UninstallAppResult, String> {
    #[cfg(target_os = "windows")]
    if app_id.starts_with("msix:") {
        let result = apps_deep::uninstall_windows_store_app(app_id)?;
        if result.success {
            append_audit_entry(&AuditEntry {
                timestamp: Utc::now().to_rfc3339(),
                mode: DeleteMode::Permanent,
                total_freed_bytes: 0,
                succeeded: 1,
                failed: 0,
                paths: vec![format!("uninstall:{}", result.app_name)],
            });
        }
        return Ok(result);
    }

    if let Some(raw_path) = app_id.strip_prefix("portable:") {
        return uninstall_external_portable_app(app_id, raw_path, quiet);
    }

    let records = collect_app_records(false);
    let record = records
        .into_iter()
        .find(|r| r.public.id == app_id)
        .ok_or_else(|| format!("Application not found or already removed: {app_id}"))?;

    if is_self_app(&record.public.name, record.public.publisher.as_deref()) {
        return Err("Refused to uninstall CleanDesk while it is running.".to_string());
    }

    if !record.public.can_uninstall {
        return Err(format!(
            "Application '{}' does not expose a supported native uninstaller.",
            record.public.name
        ));
    }

    let result = execute_native_uninstall(&record, quiet)?;

    if result.success {
        append_audit_entry(&AuditEntry {
            timestamp: Utc::now().to_rfc3339(),
            mode: if record.public.source == AppInstallSource::MacosBundle {
                DeleteMode::Trash
            } else {
                DeleteMode::Permanent
            },
            total_freed_bytes: record.public.estimated_size_bytes.unwrap_or(0),
            succeeded: 1,
            failed: 0,
            paths: vec![format!("uninstall:{}", record.public.name)],
        });
    }

    Ok(result)
}

fn uninstall_external_portable_app(
    app_id: &str,
    raw_path: &str,
    quiet: bool,
) -> Result<UninstallAppResult, String> {
    let path = std::path::PathBuf::from(raw_path);
    if !path.is_dir() {
        return Err(format!(
            "Application folder is unavailable or its drive is disconnected: {raw_path}"
        ));
    }

    let app_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("Portable App")
        .to_string();

    if is_self_app(&app_name, None) {
        return Err("Refused to uninstall CleanDesk while it is running.".to_string());
    }

    if !apps_deep::is_safe_app_install_dir(&path) || crate::safety::is_protected_path(&path) {
        return Err(format!(
            "Refused to remove protected or shared directory: {raw_path}"
        ));
    }

    // If the folder bundles a native uninstaller (e.g. unins000.exe / uninstall.exe), run it first.
    #[cfg(target_os = "windows")]
    if let Some(uninstaller_exe) = apps_deep::find_bundled_uninstaller_in_dir(&path) {
        let quoted = format!("\"{uninstaller_exe}\"");
        let synthetic = AppRecord {
            public: InstalledApp {
                id: app_id.to_string(),
                name: app_name.clone(),
                publisher: None,
                version: None,
                install_date: None,
                estimated_size_bytes: None,
                measured_install_bytes: None,
                related_data_bytes: 0,
                total_footprint_bytes: None,
                install_location: Some(raw_path.to_string()),
                icon_data_url: None,
                related_paths: Vec::new(),
                has_quiet_uninstall: false,
                source: AppInstallSource::ExternalPortable,
                scope: "external".to_string(),
                is_system_component: false,
                can_uninstall: true,
                drive_letter: None,
                drive_label: None,
                is_external_drive: true,
                is_drive_offline: false,
            },
            display_icon: None,
            uninstall_command: Some(quoted),
            quiet_uninstall_command: None,
        };
        let result = execute_native_uninstall(&synthetic, quiet)?;
        if result.success {
            append_audit_entry(&AuditEntry {
                timestamp: Utc::now().to_rfc3339(),
                mode: DeleteMode::Permanent,
                total_freed_bytes: 0,
                succeeded: 1,
                failed: 0,
                paths: vec![format!("uninstall:{app_name}")],
            });
        }
        return Ok(result);
    }

    let _ = quiet;
    // Portable app without a dedicated uninstaller: safely move folder to OS Trash / Recycle Bin.
    trash::delete(&path)
        .map_err(|e| format!("Failed to move '{}' to Recycle Bin: {e}", path.display()))?;

    append_audit_entry(&AuditEntry {
        timestamp: Utc::now().to_rfc3339(),
        mode: DeleteMode::Trash,
        total_freed_bytes: 0,
        succeeded: 1,
        failed: 0,
        paths: vec![raw_path.to_string()],
    });

    Ok(UninstallAppResult {
        app_id: app_id.to_string(),
        app_name: app_name.clone(),
        success: true,
        launched_interactive: false,
        exit_code: Some(0),
        requires_admin: false,
        message: format!("Moved '{app_name}' to Recycle Bin."),
    })
}

pub(crate) fn is_self_app(name: &str, publisher: Option<&str>) -> bool {
    let n = name.trim().to_lowercase();
    if n == "cleandesk" || n.starts_with("cleandesk ") {
        return true;
    }
    if let Some(p) = publisher {
        if n.contains("cleandesk") && p.to_lowercase().contains("cleandesk") {
            return true;
        }
    }
    false
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub(crate) fn is_system_or_runtime_component(name: &str, publisher: Option<&str>) -> bool {
    let n = name.trim().to_lowercase();
    let p = publisher.unwrap_or("").trim().to_lowercase();

    let name_patterns = [
        "microsoft visual c++",
        "visual c++ ",
        "microsoft .net",
        ".net runtime",
        ".net desktop runtime",
        "asp.net core",
        "microsoft edge webview2",
        "windows software development kit",
        "windows sdk",
        "windows driver kit",
        "microsoft windows desktop runtime",
        "vulkan run time",
        "vulkan runtime",
        "openal",
        "physx system software",
        "nvidia graphics driver",
        "nvidia audio driver",
        "nvidia hd audio",
        "nvidia usbc driver",
        "amd chipset software",
        "amd software",
        "intel(r) management engine",
        "intel(r) chipset",
        "intel(r) graphics driver",
        "intel(r) wireless",
        "intel(r) serial io",
        "realtek high definition audio",
        "realtek audio",
        "realtek ethernet",
        "realtek pcie",
        "microsoft update health tools",
        "update for windows",
        "security update for",
        "hotfix for",
    ];

    if name_patterns.iter().any(|pat| n.contains(pat)) {
        return true;
    }

    if n.contains("redistributable") && (p.contains("microsoft") || n.contains("c++")) {
        return true;
    }

    if n.ends_with(" driver") || n.ends_with(" drivers") {
        return true;
    }

    false
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub(crate) fn normalize_install_date(raw: &str) -> Option<String> {
    let s = raw.trim();
    if s.is_empty() {
        return None;
    }

    // Standard Windows Registry format: YYYYMMDD
    if s.len() == 8 && s.chars().all(|c| c.is_ascii_digit()) {
        let year: u32 = s[0..4].parse().ok()?;
        let month: u32 = s[4..6].parse().ok()?;
        let day: u32 = s[6..8].parse().ok()?;
        if (1990..=2100).contains(&year) && (1..=12).contains(&month) && (1..=31).contains(&day) {
            return Some(format!("{year:04}-{month:02}-{day:02}"));
        }
    }

    // ISO YYYY-MM-DD or YYYY/MM/DD
    if s.len() >= 10 {
        let prefix = &s[..10];
        let sep = prefix.as_bytes()[4];
        if (sep == b'-' || sep == b'/') && prefix.as_bytes()[7] == sep {
            let year: u32 = prefix[0..4].parse().ok()?;
            let month: u32 = prefix[5..7].parse().ok()?;
            let day: u32 = prefix[8..10].parse().ok()?;
            if (1990..=2100).contains(&year) && (1..=12).contains(&month) && (1..=31).contains(&day)
            {
                return Some(format!("{year:04}-{month:02}-{day:02}"));
            }
        }
    }

    // US MM/DD/YYYY
    let parts: Vec<&str> = s.split('/').collect();
    if parts.len() == 3 {
        let month: u32 = parts[0].parse().ok()?;
        let day: u32 = parts[1].parse().ok()?;
        let year: u32 = parts[2].parse().ok()?;
        if (1990..=2100).contains(&year) && (1..=12).contains(&month) && (1..=31).contains(&day) {
            return Some(format!("{year:04}-{month:02}-{day:02}"));
        }
    }

    None
}

/// Parses a Windows `UninstallString` / `QuietUninstallString` into `(executable, arguments_line)`.
///
/// Handles:
/// - Quoted executable paths: `"C:\Program Files\App\unins000.exe" /SILENT`
/// - Unquoted paths containing spaces: `C:\Program Files\App\uninstall.exe /S`
/// - `MsiExec.exe /I{GUID}` → normalized to `/X{GUID}` so uninstall runs instead of repair
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub(crate) fn parse_windows_uninstall_command(
    raw: &str,
    prefer_msi_uninstall: bool,
) -> Option<(String, String)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let (exe, mut args) = if let Some(rest) = trimmed.strip_prefix('"') {
        let end_quote = rest.find('"')?;
        let exe_part = rest[..end_quote].trim().to_string();
        let args_part = rest[end_quote + 1..].trim().to_string();
        (exe_part, args_part)
    } else {
        // Unquoted path: try splitting after a known executable extension first so paths
        // with spaces like `C:\Program Files\Foo\uninstall.exe /S` stay intact.
        let lower = trimmed.to_lowercase();
        let mut split_idx: Option<usize> = None;
        for ext in [".exe", ".msi", ".bat", ".cmd", ".com"] {
            if let Some(pos) = lower.find(ext) {
                let after = pos + ext.len();
                if after == trimmed.len()
                    || trimmed.as_bytes()[after].is_ascii_whitespace()
                {
                    split_idx = Some(after);
                    break;
                }
            }
        }

        if let Some(idx) = split_idx {
            let exe_part = trimmed[..idx].trim().to_string();
            let args_part = trimmed[idx..].trim().to_string();
            (exe_part, args_part)
        } else if let Some(space) = trimmed.find(char::is_whitespace) {
            (
                trimmed[..space].trim().to_string(),
                trimmed[space + 1..].trim().to_string(),
            )
        } else {
            (trimmed.to_string(), String::new())
        }
    };

    if exe.is_empty() {
        return None;
    }

    if prefer_msi_uninstall
        && (exe.eq_ignore_ascii_case("msiexec") || exe.to_lowercase().ends_with("msiexec.exe"))
    {
        args = normalize_msi_uninstall_args(&args);
    }

    Some((exe, args))
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn normalize_msi_uninstall_args(args: &str) -> String {
    let mut out = args.to_string();
    for needle in ["/I{", "/i{", "/I {", "/i {", "-I{", "-i{"] {
        if let Some(pos) = out.find(needle) {
            let replacement = if needle.contains(' ') { "/X {" } else { "/X{" };
            out.replace_range(pos..pos + needle.len(), replacement);
            break;
        }
    }
    out
}

/// Parses a Windows `DisplayIcon` string into `(file_path, icon_index)`.
///
/// Examples:
/// - `"C:\Program Files\App\app.exe",0` -> `("C:\Program Files\App\app.exe", 0)`
/// - `C:\App\app.exe,-101` -> `("C:\App\app.exe", -101)`
/// - `"C:\App\icon.ico"` -> `("C:\App\icon.ico", 0)`
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
pub(crate) fn parse_windows_icon_spec(raw: &str) -> Option<(String, i32)> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return None;
    }

    let (path_part, index) = if let Some(rest) = trimmed.strip_prefix('"') {
        let end_quote = rest.find('"')?;
        let p = rest[..end_quote].trim();
        let after = rest[end_quote + 1..].trim();
        let idx = after
            .strip_prefix(',')
            .and_then(|s| s.trim().parse::<i32>().ok())
            .unwrap_or(0);
        (p, idx)
    } else if let Some(comma_pos) = trimmed.rfind(',') {
        let maybe_idx = trimmed[comma_pos + 1..].trim();
        if let Ok(idx) = maybe_idx.parse::<i32>() {
            (trimmed[..comma_pos].trim(), idx)
        } else {
            (trimmed, 0)
        }
    } else {
        (trimmed, 0)
    };

    let clean = path_part.trim_matches('"').trim();
    if clean.is_empty() {
        return None;
    }
    Some((clean.to_string(), index))
}

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
fn encode_rgba_png_data_url(width: u32, height: u32, rgba: &[u8]) -> Option<String> {
    let mut png_bytes = Vec::with_capacity(2048);
    {
        let mut encoder = png::Encoder::new(&mut png_bytes, width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut writer = encoder.write_header().ok()?;
        writer.write_image_data(rgba).ok()?;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(&png_bytes);
    Some(format!("data:image/png;base64,{b64}"))
}

#[cfg_attr(target_os = "windows", allow(dead_code))]
fn encode_png_bytes_data_url(png_bytes: &[u8]) -> Option<String> {
    if png_bytes.len() < 8 || &png_bytes[..8] != b"\x89PNG\r\n\x1a\n" {
        return None;
    }
    let b64 = base64::engine::general_purpose::STANDARD.encode(png_bytes);
    Some(format!("data:image/png;base64,{b64}"))
}

fn deduplicate_records(records: Vec<AppRecord>) -> Vec<AppRecord> {
    let mut map: HashMap<String, AppRecord> = HashMap::with_capacity(records.len());

    for rec in records {
        let key = format!(
            "{}::{}",
            rec.public.name.trim().to_lowercase(),
            rec.public
                .version
                .as_deref()
                .unwrap_or("")
                .trim()
                .to_lowercase()
        );
        match map.get(&key) {
            None => {
                map.insert(key, rec);
            }
            Some(existing) => {
                // Prefer record with size info, quiet uninstall, or non-empty install location
                let existing_score = record_richness_score(existing);
                let incoming_score = record_richness_score(&rec);
                if incoming_score > existing_score {
                    map.insert(key, rec);
                }
            }
        }
    }

    map.into_values().collect()
}

fn record_richness_score(rec: &AppRecord) -> u8 {
    let mut score = 0u8;
    if rec.public.estimated_size_bytes.unwrap_or(0) > 0 {
        score += 3;
    }
    if rec.public.install_location.is_some() {
        score += 2;
    }
    if rec.public.has_quiet_uninstall {
        score += 1;
    }
    if rec.public.publisher.is_some() {
        score += 1;
    }
    if rec.public.install_date.is_some() {
        score += 1;
    }
    score
}

// ============================================================================
// Windows Implementation (Native Win32 Registry + ShellExecuteExW)
// ============================================================================

#[cfg(target_os = "windows")]
fn collect_app_records(include_icons: bool) -> Vec<AppRecord> {
    use std::ffi::c_void;

    type HKey = *mut c_void;
    const HKEY_CURRENT_USER: HKey = 0x8000_0001usize as HKey;
    const HKEY_LOCAL_MACHINE: HKey = 0x8000_0002usize as HKey;
    const KEY_READ: u32 = 0x0002_0019;
    const KEY_WOW64_64KEY: u32 = 0x0100;
    const KEY_WOW64_32KEY: u32 = 0x0200;
    const ERROR_SUCCESS: i32 = 0;
    const ERROR_NO_MORE_ITEMS: i32 = 259;
    const REG_SZ: u32 = 1;
    const REG_EXPAND_SZ: u32 = 2;
    const REG_DWORD: u32 = 4;

    #[link(name = "advapi32")]
    extern "system" {
        fn RegOpenKeyExW(
            h_key: HKey,
            lp_sub_key: *const u16,
            ul_options: u32,
            sam_desired: u32,
            phk_result: *mut HKey,
        ) -> i32;
        fn RegEnumKeyExW(
            h_key: HKey,
            dw_index: u32,
            lp_name: *mut u16,
            lpcch_name: *mut u32,
            lp_reserved: *mut u32,
            lp_class: *mut u16,
            lpcch_class: *mut u32,
            lpft_last_write_time: *mut c_void,
        ) -> i32;
        fn RegQueryValueExW(
            h_key: HKey,
            lp_value_name: *const u16,
            lp_reserved: *mut u32,
            lp_type: *mut u32,
            lp_data: *mut u8,
            lpcb_data: *mut u32,
        ) -> i32;
        fn RegCloseKey(h_key: HKey) -> i32;
    }

    fn to_wide(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    unsafe fn read_reg_string(key: HKey, value_name: &str) -> Option<String> {
        let wide_name = to_wide(value_name);
        let mut val_type: u32 = 0;
        let mut byte_len: u32 = 0;

        let rc = RegQueryValueExW(
            key,
            wide_name.as_ptr(),
            std::ptr::null_mut(),
            &mut val_type,
            std::ptr::null_mut(),
            &mut byte_len,
        );
        if rc != ERROR_SUCCESS || (val_type != REG_SZ && val_type != REG_EXPAND_SZ) || byte_len < 2
        {
            return None;
        }

        let mut buf = vec![0u8; byte_len as usize];
        let mut actual_len = byte_len;
        let rc = RegQueryValueExW(
            key,
            wide_name.as_ptr(),
            std::ptr::null_mut(),
            &mut val_type,
            buf.as_mut_ptr(),
            &mut actual_len,
        );
        if rc != ERROR_SUCCESS {
            return None;
        }

        let u16_count = (actual_len as usize) / 2;
        let mut wide = Vec::with_capacity(u16_count);
        for chunk in buf[..u16_count * 2].as_chunks::<2>().0 {
            let unit = u16::from_le_bytes(*chunk);
            if unit == 0 {
                break;
            }
            wide.push(unit);
        }
        let decoded = String::from_utf16_lossy(&wide).trim().to_string();
        if decoded.is_empty() {
            None
        } else {
            Some(decoded)
        }
    }

    unsafe fn read_reg_dword(key: HKey, value_name: &str) -> Option<u32> {
        let wide_name = to_wide(value_name);
        let mut val_type: u32 = 0;
        let mut data = [0u8; 4];
        let mut byte_len: u32 = 4;

        let rc = RegQueryValueExW(
            key,
            wide_name.as_ptr(),
            std::ptr::null_mut(),
            &mut val_type,
            data.as_mut_ptr(),
            &mut byte_len,
        );
        if rc == ERROR_SUCCESS && val_type == REG_DWORD && byte_len == 4 {
            Some(u32::from_le_bytes(data))
        } else {
            None
        }
    }

    let roots: &[(HKey, u32, &str, &str)] = &[
        (
            HKEY_LOCAL_MACHINE,
            KEY_READ | KEY_WOW64_64KEY,
            "hklm64",
            "system",
        ),
        (
            HKEY_LOCAL_MACHINE,
            KEY_READ | KEY_WOW64_32KEY,
            "hklm32",
            "system",
        ),
        (HKEY_CURRENT_USER, KEY_READ, "hkcu", "user"),
    ];

    let uninstall_subkey = to_wide(r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall");
    let mut records = Vec::new();

    for &(hive, flags, hive_tag, scope) in roots {
        unsafe {
            let mut root_key: HKey = std::ptr::null_mut();
            if RegOpenKeyExW(hive, uninstall_subkey.as_ptr(), 0, flags, &mut root_key)
                != ERROR_SUCCESS
            {
                continue;
            }

            let mut index: u32 = 0;
            let mut name_buf = [0u16; 512];
            loop {
                let mut name_len: u32 = name_buf.len() as u32;
                let rc = RegEnumKeyExW(
                    root_key,
                    index,
                    name_buf.as_mut_ptr(),
                    &mut name_len,
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                    std::ptr::null_mut(),
                );
                index += 1;
                if rc == ERROR_NO_MORE_ITEMS {
                    break;
                }
                if rc != ERROR_SUCCESS {
                    continue;
                }

                let subkey_name = String::from_utf16_lossy(&name_buf[..name_len as usize]);
                let subkey_wide = to_wide(&subkey_name);
                let mut app_key: HKey = std::ptr::null_mut();
                if RegOpenKeyExW(root_key, subkey_wide.as_ptr(), 0, flags, &mut app_key)
                    != ERROR_SUCCESS
                {
                    continue;
                }

                let entry = (|| -> Option<AppRecord> {
                    if read_reg_dword(app_key, "SystemComponent") == Some(1) {
                        return None;
                    }
                    if read_reg_string(app_key, "ParentKeyName").is_some()
                        || read_reg_string(app_key, "ParentDisplayName").is_some()
                    {
                        return None;
                    }
                    if let Some(rel) = read_reg_string(app_key, "ReleaseType") {
                        let rel_l = rel.to_lowercase();
                        if rel_l.contains("update") || rel_l.contains("hotfix") {
                            return None;
                        }
                    }

                    let name = read_reg_string(app_key, "DisplayName")?;
                    let publisher = read_reg_string(app_key, "Publisher");
                    let version = read_reg_string(app_key, "DisplayVersion");
                    let install_location = read_reg_string(app_key, "InstallLocation")
                        .map(|p| p.trim_matches('"').trim().to_string())
                        .filter(|p| !p.is_empty());
                    let install_date = read_reg_string(app_key, "InstallDate")
                        .and_then(|d| normalize_install_date(&d));
                    let estimated_size_bytes = read_reg_dword(app_key, "EstimatedSize")
                        .filter(|&kb| kb > 0)
                        .map(|kb| (kb as u64) * 1024);

                    let uninstall_command = read_reg_string(app_key, "UninstallString");
                    let quiet_uninstall_command = read_reg_string(app_key, "QuietUninstallString");
                    let display_icon = read_reg_string(app_key, "DisplayIcon");
                    let no_remove = read_reg_dword(app_key, "NoRemove") == Some(1);

                    if uninstall_command.is_none() && quiet_uninstall_command.is_none() {
                        return None;
                    }
                    if no_remove && quiet_uninstall_command.is_none() {
                        return None;
                    }

                    let is_self = is_self_app(&name, publisher.as_deref());
                    let is_sys = is_system_or_runtime_component(&name, publisher.as_deref());
                    let has_quiet = quiet_uninstall_command.is_some();

                    Some(AppRecord {
                        public: InstalledApp {
                            id: format!("win:{hive_tag}:{subkey_name}"),
                            name,
                            publisher,
                            version,
                            install_date,
                            estimated_size_bytes,
                            measured_install_bytes: None,
                            related_data_bytes: 0,
                            total_footprint_bytes: estimated_size_bytes,
                            install_location,
                            icon_data_url: None,
                            related_paths: Vec::new(),
                            has_quiet_uninstall: has_quiet,
                            source: AppInstallSource::WindowsRegistry,
                            scope: scope.to_string(),
                            is_system_component: is_sys,
                            can_uninstall: !is_self,
                            drive_letter: None,
                            drive_label: None,
                            is_external_drive: false,
                            is_drive_offline: false,
                        },
                        display_icon,
                        uninstall_command,
                        quiet_uninstall_command,
                    })
                })();

                RegCloseKey(app_key);

                if let Some(rec) = entry {
                    records.push(rec);
                }
            }

            RegCloseKey(root_key);
        }
    }

    let mut deduped = deduplicate_records(records);
    if include_icons {
        let mut icon_cache: HashMap<(String, i32), Option<String>> = HashMap::new();
        for rec in &mut deduped {
            rec.public.icon_data_url = resolve_windows_app_icon(rec, &mut icon_cache);
        }
    }
    deduped
}

#[cfg(target_os = "windows")]
fn expand_windows_env_vars(raw: &str) -> String {
    if !raw.contains('%') {
        return raw.to_string();
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn ExpandEnvironmentStringsW(lp_src: *const u16, lp_dst: *mut u16, n_size: u32) -> u32;
    }

    let wide_src: Vec<u16> = raw.encode_utf16().chain(std::iter::once(0)).collect();
    let mut buf = vec![0u16; 1024];
    let len = unsafe {
        ExpandEnvironmentStringsW(wide_src.as_ptr(), buf.as_mut_ptr(), buf.len() as u32)
    };
    if len == 0 || (len as usize) > buf.len() {
        return raw.to_string();
    }
    String::from_utf16_lossy(&buf[..(len as usize).saturating_sub(1)])
}

#[cfg(target_os = "windows")]
fn is_generic_windows_runner(path_str: &str) -> bool {
    let lower = path_str.to_lowercase();
    let file_name = std::path::Path::new(&lower)
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or(&lower);
    matches!(
        file_name,
        "msiexec.exe"
            | "msiexec"
            | "rundll32.exe"
            | "rundll32"
            | "cmd.exe"
            | "powershell.exe"
            | "pwsh.exe"
            | "wscript.exe"
            | "cscript.exe"
    )
}

#[cfg(target_os = "windows")]
pub(crate) fn find_exe_in_install_location(dir: &str, app_name: &str) -> Option<String> {
    let dir_path = std::path::Path::new(dir);
    if !dir_path.is_dir() {
        return None;
    }

    let name_tokens: Vec<String> = app_name
        .to_lowercase()
        .split(|c: char| !c.is_alphanumeric())
        .filter(|tok| tok.len() >= 3)
        .map(str::to_string)
        .collect();

    let entries = std::fs::read_dir(dir_path).ok()?;
    let mut best_match: Option<(u8, String)> = None;

    for entry in entries.flatten() {
        let p = entry.path();
        if !p.is_file() {
            continue;
        }
        let is_exe = p
            .extension()
            .and_then(|e| e.to_str())
            .is_some_and(|e| e.eq_ignore_ascii_case("exe"));
        if !is_exe {
            continue;
        }
        let stem = p
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_lowercase();

        let is_helper = stem.contains("unins")
            || stem.contains("setup")
            || stem.contains("update")
            || stem.contains("crash")
            || stem.contains("helper")
            || stem.contains("elevat");

        let score = if !is_helper && name_tokens.iter().any(|tok| stem.contains(tok)) {
            3
        } else if !is_helper {
            2
        } else {
            1
        };

        let path_str = p.to_string_lossy().to_string();
        if best_match.as_ref().is_none_or(|(best_s, _)| score > *best_s) {
            best_match = Some((score, path_str));
            if score == 3 {
                break;
            }
        }
    }

    best_match.map(|(_, path)| path)
}

#[cfg(target_os = "windows")]
fn resolve_windows_app_icon(
    rec: &AppRecord,
    cache: &mut HashMap<(String, i32), Option<String>>,
) -> Option<String> {
    let mut candidates: Vec<(String, i32)> = Vec::with_capacity(3);

    if let Some(raw_icon) = rec.display_icon.as_deref() {
        if let Some((path, idx)) = parse_windows_icon_spec(raw_icon) {
            let expanded = expand_windows_env_vars(&path);
            if !is_generic_windows_runner(&expanded) && std::path::Path::new(&expanded).is_file() {
                candidates.push((expanded, idx));
            }
        }
    }

    if let Some(loc) = rec.public.install_location.as_deref() {
        let expanded_loc = expand_windows_env_vars(loc);
        if let Some(exe) = find_exe_in_install_location(&expanded_loc, &rec.public.name) {
            candidates.push((exe, 0));
        }
    }

    if let Some(raw_cmd) = rec.uninstall_command.as_deref() {
        if let Some((exe, _)) = parse_windows_uninstall_command(raw_cmd, false) {
            let expanded = expand_windows_env_vars(&exe);
            if !is_generic_windows_runner(&expanded) && std::path::Path::new(&expanded).is_file() {
                candidates.push((expanded, 0));
            }
        }
    }

    for (path, idx) in candidates {
        let cache_key = (path.to_lowercase(), idx);
        if let Some(cached) = cache.get(&cache_key) {
            if cached.is_some() {
                return cached.clone();
            }
            continue;
        }
        let extracted = extract_windows_icon_png(&path, idx);
        cache.insert(cache_key, extracted.clone());
        if extracted.is_some() {
            return extracted;
        }
    }

    None
}

#[cfg(target_os = "windows")]
pub(crate) fn extract_windows_icon_png(path: &str, index: i32) -> Option<String> {
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::{null_mut, slice_from_raw_parts};

    type Handle = *mut c_void;
    const ICON_SIZE: i32 = 48;
    const BI_RGB: u32 = 0;
    const DIB_RGB_COLORS: u32 = 0;
    const DI_MASK: u32 = 0x0001;
    const DI_NORMAL: u32 = 0x0003;

    #[repr(C)]
    struct BitmapInfoHeader {
        bi_size: u32,
        bi_width: i32,
        bi_height: i32,
        bi_planes: u16,
        bi_bit_count: u16,
        bi_compression: u32,
        bi_size_image: u32,
        bi_x_pels_per_meter: i32,
        bi_y_pels_per_meter: i32,
        bi_clr_used: u32,
        bi_clr_important: u32,
    }

    #[repr(C)]
    struct BitmapInfo {
        bmi_header: BitmapInfoHeader,
        bmi_colors: [u32; 1],
    }

    #[link(name = "user32")]
    extern "system" {
        fn PrivateExtractIconsW(
            sz_file_name: *const u16,
            n_icon_index: i32,
            cx_icon: i32,
            cy_icon: i32,
            phicon: *mut Handle,
            piconid: *mut u32,
            n_icons: u32,
            flags: u32,
        ) -> u32;
        fn DrawIconEx(
            hdc: Handle,
            x_left: i32,
            y_top: i32,
            h_icon: Handle,
            cx_width: i32,
            cy_width: i32,
            istep_if_ani_cur: u32,
            hbr_flicker_free_draw: Handle,
            di_flags: u32,
        ) -> i32;
        fn DestroyIcon(h_icon: Handle) -> i32;
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ExtractIconExW(
            lpsz_file: *const u16,
            n_icon_index: i32,
            phicon_large: *mut Handle,
            phicon_small: *mut Handle,
            n_icons: u32,
        ) -> u32;
    }

    #[link(name = "gdi32")]
    extern "system" {
        fn CreateCompatibleDC(hdc: Handle) -> Handle;
        fn DeleteDC(hdc: Handle) -> i32;
        fn CreateDIBSection(
            hdc: Handle,
            pbmi: *const BitmapInfo,
            usage: u32,
            ppv_bits: *mut *mut c_void,
            h_section: Handle,
            offset: u32,
        ) -> Handle;
        fn SelectObject(hdc: Handle, h: Handle) -> Handle;
        fn DeleteObject(ho: Handle) -> i32;
    }

    let wide_path: Vec<u16> = path.encode_utf16().chain(std::iter::once(0)).collect();

    unsafe {
        let mut hicon: Handle = null_mut();
        let mut icon_id: u32 = 0;
        let extracted = PrivateExtractIconsW(
            wide_path.as_ptr(),
            index,
            ICON_SIZE,
            ICON_SIZE,
            &mut hicon,
            &mut icon_id,
            1,
            0,
        );
        if extracted == 0 || extracted == u32::MAX || hicon.is_null() {
            hicon = null_mut();
            let fallback_count =
                ExtractIconExW(wide_path.as_ptr(), index, &mut hicon, null_mut(), 1);
            if fallback_count == 0 || hicon.is_null() {
                return None;
            }
        }

        let mem_dc = CreateCompatibleDC(null_mut());
        if mem_dc.is_null() {
            DestroyIcon(hicon);
            return None;
        }

        let bmi = BitmapInfo {
            bmi_header: BitmapInfoHeader {
                bi_size: size_of::<BitmapInfoHeader>() as u32,
                bi_width: ICON_SIZE,
                bi_height: -ICON_SIZE, // top-down DIB
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: BI_RGB,
                bi_size_image: 0,
                bi_x_pels_per_meter: 0,
                bi_y_pels_per_meter: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            bmi_colors: [0],
        };

        let mut bits_ptr: *mut c_void = null_mut();
        let dib = CreateDIBSection(
            mem_dc,
            &bmi,
            DIB_RGB_COLORS,
            &mut bits_ptr,
            null_mut(),
            0,
        );
        if dib.is_null() || bits_ptr.is_null() {
            DeleteDC(mem_dc);
            DestroyIcon(hicon);
            return None;
        }

        let prev_obj = SelectObject(mem_dc, dib);
        let pixel_count = (ICON_SIZE as usize) * (ICON_SIZE as usize);
        let byte_len = pixel_count * 4;

        // Zero buffer so background starts fully transparent
        std::ptr::write_bytes(bits_ptr as *mut u8, 0, byte_len);

        let drawn = DrawIconEx(
            mem_dc,
            0,
            0,
            hicon,
            ICON_SIZE,
            ICON_SIZE,
            0,
            null_mut(),
            DI_NORMAL,
        );

        let mut rgba = if drawn != 0 {
            let slice = &*slice_from_raw_parts(bits_ptr as *const u8, byte_len);
            slice.to_vec()
        } else {
            Vec::new()
        };

        // Handle legacy 24-bit / masked icons where DI_NORMAL leaves alpha channel zeroed
        if !rgba.is_empty() && !rgba.as_chunks::<4>().0.iter().any(|px| px[3] != 0) {
            std::ptr::write_bytes(bits_ptr as *mut u8, 0xFF, byte_len);
            if DrawIconEx(
                mem_dc,
                0,
                0,
                hicon,
                ICON_SIZE,
                ICON_SIZE,
                0,
                null_mut(),
                DI_MASK,
            ) != 0
            {
                let mask = &*slice_from_raw_parts(bits_ptr as *const u8, byte_len);
                for (px, m) in rgba
                    .as_chunks_mut::<4>()
                    .0
                    .iter_mut()
                    .zip(mask.as_chunks::<4>().0.iter())
                {
                    if m[0] == 0 && m[1] == 0 && m[2] == 0 {
                        px[3] = 255;
                    } else {
                        px[0] = 0;
                        px[1] = 0;
                        px[2] = 0;
                        px[3] = 0;
                    }
                }
            }
        }

        SelectObject(mem_dc, prev_obj);
        DeleteObject(dib);
        DeleteDC(mem_dc);
        DestroyIcon(hicon);

        if rgba.is_empty() || !rgba.as_chunks::<4>().0.iter().any(|px| px[3] != 0) {
            return None;
        }

        // Convert BGRA -> RGBA
        for px in rgba.as_chunks_mut::<4>().0 {
            px.swap(0, 2);
        }

        encode_rgba_png_data_url(ICON_SIZE as u32, ICON_SIZE as u32, &rgba)
    }
}

#[cfg(target_os = "windows")]
fn execute_native_uninstall(record: &AppRecord, quiet: bool) -> Result<UninstallAppResult, String> {
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::{null, null_mut};

    const SEE_MASK_NOCLOSEPROCESS: u32 = 0x0000_0040;
    const SEE_MASK_NOASYNC: u32 = 0x0000_0100;
    const SW_SHOWNORMAL: i32 = 1;
    const INFINITE: u32 = 0xFFFF_FFFF;
    const ERROR_CANCELLED: u32 = 1223;
    const ERROR_ELEVATION_REQUIRED: u32 = 740;

    #[repr(C)]
    struct ShellExecuteInfoW {
        cb_size: u32,
        f_mask: u32,
        hwnd: *mut c_void,
        lp_verb: *const u16,
        lp_file: *const u16,
        lp_parameters: *const u16,
        lp_directory: *const u16,
        n_show: i32,
        h_inst_app: *mut c_void,
        lp_id_list: *mut c_void,
        lp_class: *const u16,
        hkey_class: *mut c_void,
        dw_hot_key: u32,
        h_icon_or_monitor: *mut c_void,
        h_process: *mut c_void,
    }

    #[link(name = "shell32")]
    extern "system" {
        fn ShellExecuteExW(p_exec_info: *mut ShellExecuteInfoW) -> i32;
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetLastError() -> u32;
        fn WaitForSingleObject(h_handle: *mut c_void, dw_milliseconds: u32) -> u32;
        fn GetExitCodeProcess(h_process: *mut c_void, lp_exit_code: *mut u32) -> i32;
        fn CloseHandle(h_object: *mut c_void) -> i32;
    }

    let raw_cmd = if quiet {
        record
            .quiet_uninstall_command
            .as_deref()
            .or(record.uninstall_command.as_deref())
    } else {
        record
            .uninstall_command
            .as_deref()
            .or(record.quiet_uninstall_command.as_deref())
    }
    .ok_or_else(|| "Missing uninstall command in Windows Registry".to_string())?;

    let (exe, params) = parse_windows_uninstall_command(raw_cmd, true)
        .ok_or_else(|| format!("Could not parse uninstall command: {raw_cmd}"))?;

    let wide_file: Vec<u16> = exe.encode_utf16().chain(std::iter::once(0)).collect();
    let wide_params: Vec<u16> = params.encode_utf16().chain(std::iter::once(0)).collect();

    let mut info = ShellExecuteInfoW {
        cb_size: size_of::<ShellExecuteInfoW>() as u32,
        f_mask: SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC,
        hwnd: null_mut(),
        lp_verb: null(),
        lp_file: wide_file.as_ptr(),
        lp_parameters: if params.is_empty() {
            null()
        } else {
            wide_params.as_ptr()
        },
        lp_directory: null(),
        n_show: SW_SHOWNORMAL,
        h_inst_app: null_mut(),
        lp_id_list: null_mut(),
        lp_class: null(),
        hkey_class: null_mut(),
        dw_hot_key: 0,
        h_icon_or_monitor: null_mut(),
        h_process: null_mut(),
    };

    let ok = unsafe { ShellExecuteExW(&mut info) };
    if ok == 0 {
        let err = unsafe { GetLastError() };
        if err == ERROR_CANCELLED {
            return Ok(UninstallAppResult {
                app_id: record.public.id.clone(),
                app_name: record.public.name.clone(),
                success: false,
                launched_interactive: !quiet,
                exit_code: Some(ERROR_CANCELLED as i32),
                requires_admin: false,
                message: "Uninstall was cancelled at the UAC prompt.".to_string(),
            });
        }
        return Ok(UninstallAppResult {
            app_id: record.public.id.clone(),
            app_name: record.public.name.clone(),
            success: false,
            launched_interactive: !quiet,
            exit_code: Some(err as i32),
            requires_admin: err == ERROR_ELEVATION_REQUIRED || err == 5,
            message: format!("Failed to start uninstaller (Win32 error {err})."),
        });
    }

    let mut exit_code: Option<i32> = None;
    if !info.h_process.is_null() {
        unsafe {
            WaitForSingleObject(info.h_process, INFINITE);
            let mut raw_code: u32 = 0;
            if GetExitCodeProcess(info.h_process, &mut raw_code) != 0 {
                exit_code = Some(raw_code as i32);
            }
            CloseHandle(info.h_process);
        }
    }

    // Standard exit codes:
    // 0 = success, 3010 = success (reboot required), 1602 = user cancelled MSI, 1223 = UAC cancelled
    let (success, message) = match exit_code {
        Some(0) | None => (
            true,
            format!("Uninstaller finished for '{}'.", record.public.name),
        ),
        Some(3010) => (
            true,
            format!(
                "Uninstaller finished for '{}' (a system restart may be required).",
                record.public.name
            ),
        ),
        Some(1602) | Some(1223) => (
            false,
            format!("Uninstall was cancelled for '{}'.", record.public.name),
        ),
        Some(code) => (
            false,
            format!(
                "Uninstaller for '{}' exited with code {code}.",
                record.public.name
            ),
        ),
    };

    Ok(UninstallAppResult {
        app_id: record.public.id.clone(),
        app_name: record.public.name.clone(),
        success,
        launched_interactive: !quiet,
        exit_code,
        requires_admin: false,
        message,
    })
}

// ============================================================================
// macOS Implementation (/Applications & ~/Applications → Move to Trash)
// ============================================================================

#[cfg(target_os = "macos")]
fn collect_app_records(include_icons: bool) -> Vec<AppRecord> {
    use directories::BaseDirs;
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;

    let mut roots: Vec<(PathBuf, &str)> = vec![(PathBuf::from("/Applications"), "system")];
    if let Some(base) = BaseDirs::new() {
        roots.push((base.home_dir().join("Applications"), "user"));
    }

    let mut records = Vec::new();
    for (dir, scope) in roots {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|e| e.to_str()) != Some("app") || !path.is_dir() {
                continue;
            }

            let file_stem = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Unknown")
                .to_string();

            let plist_path = path.join("Contents").join("Info.plist");
            let mut display_name = file_stem.clone();
            let mut version: Option<String> = None;
            let mut bundle_id: Option<String> = None;
            let mut icon_file: Option<String> = None;

            if plist_path.is_file() {
                if let Ok(output) = Command::new("plutil")
                    .args(["-convert", "json", "-o", "-"])
                    .arg(&plist_path)
                    .output()
                {
                    if output.status.success() {
                        if let Ok(val) = serde_json::from_slice::<serde_json::Value>(&output.stdout)
                        {
                            if let Some(n) = val
                                .get("CFBundleDisplayName")
                                .or_else(|| val.get("CFBundleName"))
                                .and_then(|v| v.as_str())
                            {
                                if !n.trim().is_empty() {
                                    display_name = n.trim().to_string();
                                }
                            }
                            version = val
                                .get("CFBundleShortVersionString")
                                .or_else(|| val.get("CFBundleVersion"))
                                .and_then(|v| v.as_str())
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty());
                            bundle_id = val
                                .get("CFBundleIdentifier")
                                .and_then(|v| v.as_str())
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty());
                            icon_file = val
                                .get("CFBundleIconFile")
                                .or_else(|| val.get("CFBundleIconName"))
                                .and_then(|v| v.as_str())
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty());
                        }
                    }
                }
            }

            let is_apple_system = bundle_id
                .as_deref()
                .is_some_and(|id| id.starts_with("com.apple."));
            let is_self = is_self_app(&display_name, None)
                || bundle_id.as_deref() == Some("com.cleandesk.desktop");

            let size_bytes = jwalk::WalkDir::new(&path)
                .skip_hidden(false)
                .follow_links(false)
                .into_iter()
                .filter_map(|e| e.ok())
                .filter(|e| e.file_type().is_file())
                .filter_map(|e| e.metadata().ok())
                .map(|m| m.len())
                .sum::<u64>();

            let install_date = fs::metadata(&path)
                .ok()
                .and_then(|m| m.modified().ok())
                .map(|st| {
                    let dt: chrono::DateTime<Utc> = st.into();
                    dt.format("%Y-%m-%d").to_string()
                });

            let path_str = path.to_string_lossy().to_string();
            let icon_data_url = if include_icons {
                extract_macos_bundle_icon(&path, icon_file.as_deref())
            } else {
                None
            };

            records.push(AppRecord {
                public: InstalledApp {
                    id: format!("macos:{path_str}"),
                    name: display_name,
                    publisher: bundle_id,
                    version,
                    install_date,
                    estimated_size_bytes: if size_bytes > 0 {
                        Some(size_bytes)
                    } else {
                        None
                    },
                    measured_install_bytes: if size_bytes > 0 {
                        Some(size_bytes)
                    } else {
                        None
                    },
                    related_data_bytes: 0,
                    total_footprint_bytes: if size_bytes > 0 {
                        Some(size_bytes)
                    } else {
                        None
                    },
                    install_location: Some(path_str.clone()),
                    icon_data_url,
                    related_paths: Vec::new(),
                    has_quiet_uninstall: false,
                    source: AppInstallSource::MacosBundle,
                    scope: scope.to_string(),
                    is_system_component: is_apple_system,
                    can_uninstall: !is_self && !is_apple_system,
                    drive_letter: None,
                    drive_label: None,
                    is_external_drive: false,
                    is_drive_offline: false,
                },
                display_icon: icon_file,
                uninstall_command: Some(path_str),
                quiet_uninstall_command: None,
            });
        }
    }

    deduplicate_records(records)
}

#[cfg(target_os = "macos")]
fn extract_macos_bundle_icon(
    bundle_path: &std::path::Path,
    icon_name: Option<&str>,
) -> Option<String> {
    use std::fs;
    use std::process::Command;

    let resources = bundle_path.join("Contents").join("Resources");
    let icns_path = if let Some(name) = icon_name {
        let candidate = if name.ends_with(".icns") {
            resources.join(name)
        } else {
            resources.join(format!("{name}.icns"))
        };
        if candidate.is_file() {
            Some(candidate)
        } else {
            None
        }
    } else {
        None
    }
    .or_else(|| {
        fs::read_dir(&resources).ok()?.flatten().find_map(|entry| {
            let p = entry.path();
            if p.extension().and_then(|e| e.to_str()) == Some("icns") {
                Some(p)
            } else {
                None
            }
        })
    })?;

    let tmp_name = format!(
        "cleandesk-icon-{}-{}.png",
        std::process::id(),
        blake3::hash(bundle_path.to_string_lossy().as_bytes()).to_hex()
    );
    let tmp_png = std::env::temp_dir().join(tmp_name);
    let status = Command::new("sips")
        .args(["-s", "format", "png", "-z", "64", "64"])
        .arg(&icns_path)
        .arg("--out")
        .arg(&tmp_png)
        .output()
        .ok()?;

    let result = if status.status.success() {
        fs::read(&tmp_png)
            .ok()
            .and_then(|bytes| encode_png_bytes_data_url(&bytes))
    } else {
        None
    };
    let _ = fs::remove_file(&tmp_png);
    result
}

#[cfg(target_os = "macos")]
fn execute_native_uninstall(record: &AppRecord, _quiet: bool) -> Result<UninstallAppResult, String> {
    use crate::safety::is_reparse_or_symlink;
    use std::path::PathBuf;

    let path_str = record
        .public
        .install_location
        .as_deref()
        .ok_or_else(|| "Missing application bundle path.".to_string())?;
    let path = PathBuf::from(path_str);

    if is_reparse_or_symlink(&path) {
        return Err("Refused to move a symbolic link to Trash.".to_string());
    }
    if path.extension().and_then(|e| e.to_str()) != Some("app") {
        return Err("Target is not a valid macOS .app bundle.".to_string());
    }

    match trash::delete(&path) {
        Ok(()) => Ok(UninstallAppResult {
            app_id: record.public.id.clone(),
            app_name: record.public.name.clone(),
            success: true,
            launched_interactive: false,
            exit_code: Some(0),
            requires_admin: false,
            message: format!("Moved '{}' to Trash.", record.public.name),
        }),
        Err(e) => {
            let err_str = e.to_string();
            let needs_admin = err_str.to_lowercase().contains("permission")
                || err_str.to_lowercase().contains("denied");
            Ok(UninstallAppResult {
                app_id: record.public.id.clone(),
                app_name: record.public.name.clone(),
                success: false,
                launched_interactive: false,
                exit_code: Some(1),
                requires_admin: needs_admin,
                message: format!("Failed to move '{}' to Trash: {err_str}", record.public.name),
            })
        }
    }
}

// ============================================================================
// Linux Implementation (Flatpak apps)
// ============================================================================

#[cfg(target_os = "linux")]
fn collect_app_records(include_icons: bool) -> Vec<AppRecord> {
    use std::process::Command;

    let mut records = Vec::new();

    if let Ok(output) = Command::new("flatpak")
        .args([
            "list",
            "--app",
            "--columns=application,name,version,installation",
        ])
        .output()
    {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            for line in stdout.lines() {
                let cols: Vec<&str> = line.split('\t').collect();
                if cols.len() < 2 {
                    continue;
                }
                let app_id = cols[0].trim();
                let name = cols[1].trim();
                if app_id.is_empty() || name.is_empty() {
                    continue;
                }
                let version = cols
                    .get(2)
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty());
                let scope = cols
                    .get(3)
                    .map(|s| {
                        if s.trim().eq_ignore_ascii_case("user") {
                            "user"
                        } else {
                            "system"
                        }
                    })
                    .unwrap_or("system");

                let is_self = is_self_app(name, None) || app_id == "com.cleandesk.desktop";
                let icon_data_url = if include_icons {
                    extract_linux_flatpak_icon(app_id)
                } else {
                    None
                };

                records.push(AppRecord {
                    public: InstalledApp {
                        id: format!("flatpak:{scope}:{app_id}"),
                        name: name.to_string(),
                        publisher: Some(app_id.to_string()),
                        version,
                        install_date: None,
                        estimated_size_bytes: None,
                        measured_install_bytes: None,
                        related_data_bytes: 0,
                        total_footprint_bytes: None,
                        install_location: None,
                        icon_data_url,
                        related_paths: Vec::new(),
                        has_quiet_uninstall: true,
                        source: AppInstallSource::LinuxFlatpak,
                        scope: scope.to_string(),
                        is_system_component: false,
                        can_uninstall: !is_self,
                        drive_letter: None,
                        drive_label: None,
                        is_external_drive: false,
                        is_drive_offline: false,
                    },
                    display_icon: None,
                    uninstall_command: Some(app_id.to_string()),
                    quiet_uninstall_command: Some(app_id.to_string()),
                });
            }
        }
    }

    deduplicate_records(records)
}

#[cfg(target_os = "linux")]
fn extract_linux_flatpak_icon(app_id: &str) -> Option<String> {
    use directories::BaseDirs;
    use std::path::PathBuf;

    let mut bases = vec![PathBuf::from("/var/lib/flatpak/exports/share/icons/hicolor")];
    if let Some(base) = BaseDirs::new() {
        bases.push(
            base.home_dir()
                .join(".local/share/flatpak/exports/share/icons/hicolor"),
        );
    }

    for base in bases {
        for size in ["64x64", "48x48", "128x128"] {
            let p = base.join(size).join("apps").join(format!("{app_id}.png"));
            if let Ok(meta) = std::fs::metadata(&p) {
                if meta.is_file() && meta.len() <= 131_072 {
                    if let Ok(bytes) = std::fs::read(&p) {
                        if let Some(url) = encode_png_bytes_data_url(&bytes) {
                            return Some(url);
                        }
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "linux")]
fn execute_native_uninstall(record: &AppRecord, _quiet: bool) -> Result<UninstallAppResult, String> {
    use std::process::Command;

    if record.public.source != AppInstallSource::LinuxFlatpak {
        return Err("Only Flatpak app removal is currently supported on Linux.".to_string());
    }

    let flatpak_id = record
        .public
        .publisher
        .as_deref()
        .ok_or_else(|| "Missing Flatpak application ID.".to_string())?;

    let scope_arg = if record.public.scope == "user" {
        "--user"
    } else {
        "--system"
    };

    let output = Command::new("flatpak")
        .args(["uninstall", "-y", scope_arg, flatpak_id])
        .output()
        .map_err(|e| format!("Failed to invoke flatpak: {e}"))?;

    let success = output.status.success();
    let code = output.status.code();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
    let requires_admin = !success
        && (stderr.to_lowercase().contains("permission")
            || stderr.to_lowercase().contains("not authorized"));

    Ok(UninstallAppResult {
        app_id: record.public.id.clone(),
        app_name: record.public.name.clone(),
        success,
        launched_interactive: false,
        exit_code: code,
        requires_admin,
        message: if success {
            format!("Uninstalled Flatpak app '{}'.", record.public.name)
        } else if !stderr.is_empty() {
            stderr
        } else {
            format!(
                "Failed to uninstall '{}' (exit code {:?}).",
                record.public.name, code
            )
        },
    })
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
fn collect_app_records(_include_icons: bool) -> Vec<AppRecord> {
    Vec::new()
}

#[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
fn execute_native_uninstall(record: &AppRecord, _quiet: bool) -> Result<UninstallAppResult, String> {
    Err(format!(
        "Uninstalling '{}' is not supported on this operating system.",
        record.public.name
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_windows_and_iso_install_dates() {
        assert_eq!(
            normalize_install_date("20261215"),
            Some("2026-12-15".to_string())
        );
        assert_eq!(
            normalize_install_date("2025-04-09"),
            Some("2025-04-09".to_string())
        );
        assert_eq!(
            normalize_install_date("03/21/2026"),
            Some("2026-03-21".to_string())
        );
        assert_eq!(normalize_install_date(""), None);
        assert_eq!(normalize_install_date("invalid"), None);
    }

    #[test]
    fn parses_quoted_unquoted_and_msi_uninstall_commands() {
        assert_eq!(
            parse_windows_uninstall_command(
                r#""C:\Program Files\Demo App\unins000.exe" /SILENT /NORESTART"#,
                true
            ),
            Some((
                r"C:\Program Files\Demo App\unins000.exe".to_string(),
                "/SILENT /NORESTART".to_string()
            ))
        );

        assert_eq!(
            parse_windows_uninstall_command(
                r"C:\Program Files\Space App\uninstall.exe --force",
                true
            ),
            Some((
                r"C:\Program Files\Space App\uninstall.exe".to_string(),
                "--force".to_string()
            ))
        );

        assert_eq!(
            parse_windows_uninstall_command(
                "MsiExec.exe /I{12345678-ABCD-1234-5678-1234567890AB}",
                true
            ),
            Some((
                "MsiExec.exe".to_string(),
                "/X{12345678-ABCD-1234-5678-1234567890AB}".to_string()
            ))
        );

        assert_eq!(parse_windows_uninstall_command("   ", true), None);
    }

    #[test]
    fn classifies_system_runtimes_and_protects_self() {
        assert!(is_system_or_runtime_component(
            "Microsoft Visual C++ 2022 X64 Minimum Runtime",
            Some("Microsoft Corporation")
        ));
        assert!(is_system_or_runtime_component(
            "Microsoft Edge WebView2 Runtime",
            Some("Microsoft Corporation")
        ));
        assert!(is_system_or_runtime_component(
            "NVIDIA Graphics Driver 566.14",
            Some("NVIDIA Corporation")
        ));
        assert!(!is_system_or_runtime_component("Notion", Some("Notion Labs")));
        assert!(!is_system_or_runtime_component(
            "Visual Studio Code",
            Some("Microsoft Corporation")
        ));

        assert!(is_self_app("CleanDesk", Some("CleanDesk Contributors")));
        assert!(is_self_app("CleanDesk 0.1.0", None));
        assert!(!is_self_app("Discord", Some("Discord Inc.")));
    }

    #[test]
    fn deduplicates_preferring_richer_record() {
        let sparse = AppRecord {
            public: InstalledApp {
                id: "win:hklm32:demo".to_string(),
                name: "Demo App".to_string(),
                publisher: None,
                version: Some("1.0.0".to_string()),
                install_date: None,
                estimated_size_bytes: None,
                measured_install_bytes: None,
                related_data_bytes: 0,
                total_footprint_bytes: None,
                install_location: None,
                icon_data_url: None,
                related_paths: Vec::new(),
                has_quiet_uninstall: false,
                source: AppInstallSource::WindowsRegistry,
                scope: "system".to_string(),
                is_system_component: false,
                can_uninstall: true,
                drive_letter: None,
                drive_label: None,
                is_external_drive: false,
                is_drive_offline: false,
            },
            display_icon: None,
            uninstall_command: Some("demo.exe".to_string()),
            quiet_uninstall_command: None,
        };

        let rich = AppRecord {
            public: InstalledApp {
                id: "win:hklm64:demo".to_string(),
                name: "Demo App".to_string(),
                publisher: Some("Demo Inc".to_string()),
                version: Some("1.0.0".to_string()),
                install_date: Some("2026-01-10".to_string()),
                estimated_size_bytes: Some(50_000_000),
                measured_install_bytes: None,
                related_data_bytes: 0,
                total_footprint_bytes: Some(50_000_000),
                install_location: Some(r"C:\Program Files\Demo".to_string()),
                icon_data_url: None,
                related_paths: Vec::new(),
                has_quiet_uninstall: true,
                source: AppInstallSource::WindowsRegistry,
                scope: "system".to_string(),
                is_system_component: false,
                can_uninstall: true,
                drive_letter: None,
                drive_label: None,
                is_external_drive: false,
                is_drive_offline: false,
            },
            display_icon: None,
            uninstall_command: Some("demo.exe".to_string()),
            quiet_uninstall_command: Some("demo.exe /S".to_string()),
        };

        let result = deduplicate_records(vec![sparse, rich]);
        assert_eq!(result.len(), 1);
        assert_eq!(result[0].public.id, "win:hklm64:demo");
        assert_eq!(result[0].public.estimated_size_bytes, Some(50_000_000));
    }

    #[test]
    fn parses_windows_display_icon_specs() {
        assert_eq!(
            parse_windows_icon_spec(r#""C:\Program Files\App\app.exe",0"#),
            Some((r"C:\Program Files\App\app.exe".to_string(), 0))
        );
        assert_eq!(
            parse_windows_icon_spec(r"C:\Tools\demo.exe,-101"),
            Some((r"C:\Tools\demo.exe".to_string(), -101))
        );
        assert_eq!(
            parse_windows_icon_spec(r#""C:\Apps\My, App\icon.ico""#),
            Some((r"C:\Apps\My, App\icon.ico".to_string(), 0))
        );
        assert_eq!(parse_windows_icon_spec(""), None);
    }

    #[test]
    fn list_installed_apps_smoke_test() {
        let summary = list_installed_apps();
        assert_eq!(summary.total_apps, summary.apps.len());
    }
}
