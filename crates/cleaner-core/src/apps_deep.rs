use crate::apps::AppRecord;
#[cfg(target_os = "windows")]
use crate::apps::{is_self_app, is_system_or_runtime_component};
use crate::model::{
    AppInstallSource, AppLeftoverItem, AppRelatedPath, InstalledApp, InstalledAppsSummary,
    ProgressEvent, RiskLevel,
};
#[cfg(target_os = "windows")]
use crate::model::UninstallAppResult;
use crate::safety::{is_protected_path, is_reparse_or_symlink, NormalizedWhitelist};
use directories::BaseDirs;
use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Instant, SystemTime};

const MIN_ORPHAN_BYTES: u64 = 1_048_576; // 1 MB
const MIN_ORPHAN_STALE_DAYS: u64 = 14;
const MAX_ORPHAN_ITEMS: usize = 100;

/// Runs a comprehensive deep application scan:
/// 1. Collects Win32/macOS/Linux apps + (on Windows) removable Microsoft Store apps
/// 2. Measures real on-disk installation footprints (skipping symlinks/protected roots)
/// 3. Maps associated AppData / LocalAppData / ProgramData / Library folders per app
/// 4. Detects stale orphaned leftover folders from previously uninstalled apps
pub fn run_deep_app_scan_impl<F>(
    mut base_records: Vec<AppRecord>,
    whitelist: &[String],
    cancel: &AtomicBool,
    on_progress: F,
) -> InstalledAppsSummary
where
    F: Fn(ProgressEvent),
{
    let started = Instant::now();
    let wl = NormalizedWhitelist::new(whitelist);

    on_progress(ProgressEvent {
        phase: "apps_deep_catalog".to_string(),
        current_rule: "catalog".to_string(),
        current_path: String::new(),
        scanned_items: base_records.len(),
        total_items: None,
        found_bytes: 0,
        percent: 8,
    });

    // 1. Add Windows Microsoft Store (MSIX/UWP) apps if on Windows
    let store_records = if cancel.load(Ordering::Relaxed) {
        Vec::new()
    } else {
        collect_windows_store_records()
    };
    let store_apps_count = store_records.len();
    if !store_records.is_empty() {
        base_records.extend(store_records);
    }

    // 1b. Discover standalone / portable / game apps on all connected data & external drives
    // (including removable USB/NVMe enclosures such as external ROG SSDs).
    let connected_drives = discover_connected_drives();
    if !cancel.load(Ordering::Relaxed) {
        let external_records =
            collect_external_and_data_drive_apps(&base_records, &connected_drives, &wl, cancel);
        if !external_records.is_empty() {
            base_records.extend(external_records);
        }
    }
    annotate_records_drive_info(&mut base_records, &connected_drives);

    // Build complete matching index of ALL installed apps (including system components)
    // BEFORE filtering so orphaned-leftover detection never false-positives on active apps.
    let mut active_keys: HashSet<String> = HashSet::with_capacity(base_records.len() * 4);
    let mut app_keys_list: Vec<HashSet<String>> = Vec::with_capacity(base_records.len());

    for rec in &base_records {
        let keys = build_app_match_keys(
            &rec.public.name,
            rec.public.install_location.as_deref(),
            rec.public.publisher.as_deref(),
            rec.public.source,
        );
        for k in &keys {
            active_keys.insert(k.clone());
        }
        // Also protect publisher normalized key from being flagged as orphaned
        if let Some(pub_str) = rec.public.publisher.as_deref() {
            if let Some(pk) = normalize_strict_key(pub_str) {
                active_keys.insert(pk);
            }
        }
        app_keys_list.push(keys);
    }

    // Also include top-level directories from Program Files / LocalAppData\Programs and
    // connected data/external drives so portable apps are never flagged as orphaned.
    for dir_key in collect_installed_program_dir_keys(&connected_drives) {
        active_keys.insert(dir_key);
    }

    // 2. Index candidate user/app data directories once (depth 1)
    let data_roots = get_app_data_roots();
    let mut data_entries: Vec<CandidateDataDir> = Vec::new();
    for (root_path, label, kind, default_risk) in &data_roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let Ok(rd) = fs::read_dir(root_path) else {
            continue;
        };
        for entry in rd.flatten() {
            let path = entry.path();
            if !path.is_dir() || is_reparse_or_symlink(&path) || is_protected_path(&path) {
                continue;
            }
            if wl.is_inside(&path) {
                continue;
            }
            let Some(dir_name) = path
                .file_name()
                .and_then(|s| s.to_str())
                .map(str::to_string)
            else {
                continue;
            };
            let Some(norm_key) = normalize_strict_key(&dir_name) else {
                continue;
            };
            data_entries.push(CandidateDataDir {
                path,
                dir_name,
                norm_key,
                location_label: (*label).to_string(),
                kind: (*kind).to_string(),
                risk: *default_risk,
            });
        }
    }

    // Map each app -> matching candidate data folders (without double-counting across apps)
    let mut claimed_data_paths: HashSet<String> = HashSet::new();
    let mut app_candidate_dirs: Vec<Vec<usize>> = vec![Vec::new(); base_records.len()];

    for (entry_idx, entry) in data_entries.iter().enumerate() {
        if is_generic_vendor_or_os_folder(&entry.norm_key) {
            continue;
        }
        for (app_idx, rec) in base_records.iter().enumerate() {
            if rec.public.is_system_component {
                continue;
            }
            if folder_matches_app_keys(&entry.norm_key, &app_keys_list[app_idx]) {
                app_candidate_dirs[app_idx].push(entry_idx);
                claimed_data_paths.insert(entry.path.to_string_lossy().to_lowercase());
                break;
            }
        }
    }

    // 3. Measure real install footprints & related data sizes per app
    let non_sys_total = base_records
        .iter()
        .filter(|r| !r.public.is_system_component)
        .count()
        .max(1);
    let mut processed_apps = 0usize;
    let mut running_bytes = 0u64;
    let mut total_related_data_bytes = 0u64;

    let mut apps: Vec<InstalledApp> = Vec::with_capacity(base_records.len());

    for (idx, mut rec) in base_records.into_iter().enumerate() {
        if !rec.public.is_system_component {
            processed_apps += 1;
            let pct = 15 + (((processed_apps * 55) / non_sys_total).min(55) as u8);
            on_progress(ProgressEvent {
                phase: "apps_deep_measure".to_string(),
                current_rule: rec.public.name.clone(),
                current_path: rec.public.install_location.clone().unwrap_or_default(),
                scanned_items: processed_apps,
                total_items: None,
                found_bytes: running_bytes,
                percent: pct,
            });

            if !cancel.load(Ordering::Relaxed) {
                // Measure real install location size if safe app-specific folder
                if let Some(loc) = rec.public.install_location.as_deref() {
                    let loc_path = Path::new(loc);
                    if loc_path.is_dir() && is_safe_app_install_dir(loc_path) && !wl.is_inside(loc_path)
                    {
                        let (bytes, _files, _days) = measure_dir_stats(loc_path, cancel);
                        if bytes > 0 {
                            rec.public.measured_install_bytes = Some(bytes);
                        }
                    }
                }

                // Measure matched related AppData / Cache / ProgramData directories
                let mut related_paths = Vec::new();
                let mut related_sum = 0u64;
                for &entry_idx in &app_candidate_dirs[idx] {
                    if cancel.load(Ordering::Relaxed) {
                        break;
                    }
                    let entry = &data_entries[entry_idx];
                    let (bytes, files, _days) = measure_dir_stats(&entry.path, cancel);
                    if bytes == 0 {
                        continue;
                    }
                    related_sum = related_sum.saturating_add(bytes);
                    related_paths.push(AppRelatedPath {
                        path: entry.path.to_string_lossy().to_string(),
                        label: entry.location_label.clone(),
                        kind: entry.kind.clone(),
                        size_bytes: bytes,
                        file_count: files,
                        risk: entry.risk,
                    });
                }

                related_paths.sort_by_key(|b| std::cmp::Reverse(b.size_bytes));
                rec.public.related_data_bytes = related_sum;
                rec.public.related_paths = related_paths;
                total_related_data_bytes = total_related_data_bytes.saturating_add(related_sum);

                let install_best = match (
                    rec.public.measured_install_bytes,
                    rec.public.estimated_size_bytes,
                ) {
                    (Some(m), Some(e)) => Some(m.max(e)),
                    (Some(m), None) => Some(m),
                    (None, Some(e)) => Some(e),
                    (None, None) => None,
                };
                let footprint = match install_best {
                    Some(b) => Some(b.saturating_add(related_sum)),
                    None if related_sum > 0 => Some(related_sum),
                    None => None,
                };
                rec.public.total_footprint_bytes = footprint;
                running_bytes = running_bytes.saturating_add(footprint.unwrap_or(0));
            }
        }
        apps.push(rec.public);
    }

    // 4. Detect orphaned app leftover folders (not matching any installed app or protected vendor)
    let mut orphaned_leftovers: Vec<AppLeftoverItem> = Vec::new();
    let orphan_candidates: Vec<&CandidateDataDir> = data_entries
        .iter()
        .filter(|e| {
            let path_key = e.path.to_string_lossy().to_lowercase();
            !claimed_data_paths.contains(&path_key)
                && !is_protected_orphan_folder(&e.norm_key)
                && !folder_matches_any_active(&e.norm_key, &active_keys)
        })
        .collect();

    let orphan_total = orphan_candidates.len().max(1);
    for (i, entry) in orphan_candidates.iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let pct = 72 + (((i * 25) / orphan_total).min(25) as u8);
        on_progress(ProgressEvent {
            phase: "apps_deep_leftovers".to_string(),
            current_rule: entry.dir_name.clone(),
            current_path: entry.path.to_string_lossy().to_string(),
            scanned_items: orphaned_leftovers.len(),
            total_items: None,
            found_bytes: running_bytes,
            percent: pct,
        });

        let (bytes, files, stale_days) = measure_dir_stats(&entry.path, cancel);
        if bytes < MIN_ORPHAN_BYTES {
            continue;
        }
        let days = stale_days.unwrap_or(0);
        if days < MIN_ORPHAN_STALE_DAYS {
            continue;
        }

        let path_str = entry.path.to_string_lossy().to_string();
        let id = format!(
            "leftover:{}",
            &blake3::hash(path_str.as_bytes()).to_hex().as_str()[..16]
        );
        orphaned_leftovers.push(AppLeftoverItem {
            id,
            app_name: entry.dir_name.clone(),
            path: path_str,
            location_label: entry.location_label.clone(),
            size_bytes: bytes,
            file_count: files,
            last_modified_days: Some(days),
            reason: format!(
                "No matching installed app found in {}; untouched for {} days",
                entry.location_label, days
            ),
            risk: RiskLevel::Review,
        });
    }

    orphaned_leftovers.sort_by_key(|b| std::cmp::Reverse(b.size_bytes));
    orphaned_leftovers.truncate(MAX_ORPHAN_ITEMS);
    let total_leftover_bytes = orphaned_leftovers.iter().map(|l| l.size_bytes).sum();

    apps.sort_by(|a, b| {
        b.total_footprint_bytes
            .or(b.estimated_size_bytes)
            .unwrap_or(0)
            .cmp(&a.total_footprint_bytes.or(a.estimated_size_bytes).unwrap_or(0))
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    let total_known_size_bytes = apps
        .iter()
        .filter(|a| !a.is_system_component)
        .filter_map(|a| a.total_footprint_bytes.or(a.estimated_size_bytes))
        .sum();
    let total_apps = apps.len();
    let cancelled = cancel.load(Ordering::Relaxed);

    on_progress(ProgressEvent {
        phase: "apps_deep_done".to_string(),
        current_rule: String::new(),
        current_path: String::new(),
        scanned_items: total_apps,
        total_items: None,
        found_bytes: total_known_size_bytes,
        percent: 100,
    });

    InstalledAppsSummary {
        apps,
        total_apps,
        total_known_size_bytes,
        is_deep_scan: true,
        store_apps_count,
        total_related_data_bytes,
        orphaned_leftovers,
        total_leftover_bytes,
        cancelled,
        duration_ms: started.elapsed().as_millis() as u64,
    }
}

/// Scans for remaining leftover folders of a specific application (typically run right
/// after its native uninstaller finishes).
pub fn scan_app_leftovers_impl(
    app_name: &str,
    publisher: Option<&str>,
    install_location: Option<&str>,
    whitelist: &[String],
) -> Vec<AppLeftoverItem> {
    let wl = NormalizedWhitelist::new(whitelist);
    let cancel = AtomicBool::new(false);
    let mut results = Vec::new();
    let mut seen_paths: HashSet<String> = HashSet::new();

    // 1. Check if the original InstallLocation still exists and has leftover files
    if let Some(loc) = install_location {
        let loc_path = Path::new(loc);
        if loc_path.is_dir()
            && is_safe_app_install_dir(loc_path)
            && !is_reparse_or_symlink(loc_path)
            && !is_protected_path(loc_path)
            && !wl.is_inside(loc_path)
        {
            let (bytes, files, days) = measure_dir_stats(loc_path, &cancel);
            if bytes > 0 {
                let path_str = loc_path.to_string_lossy().to_string();
                seen_paths.insert(path_str.to_lowercase());
                results.push(AppLeftoverItem {
                    id: format!(
                        "leftover:{}",
                        &blake3::hash(path_str.as_bytes()).to_hex().as_str()[..16]
                    ),
                    app_name: app_name.to_string(),
                    path: path_str,
                    location_label: "Install Folder".to_string(),
                    size_bytes: bytes,
                    file_count: files,
                    last_modified_days: days,
                    reason: "Install folder still exists after uninstall".to_string(),
                    risk: RiskLevel::Review,
                });
            }
        }
    }

    // 2. Check OS AppData / Cache / ProgramData / Library folders strictly matching this app
    let keys = build_app_match_keys(
        app_name,
        install_location,
        publisher,
        AppInstallSource::WindowsRegistry,
    );
    if !keys.is_empty() {
        for (root_path, label, _kind, risk) in get_app_data_roots() {
            let Ok(rd) = fs::read_dir(&root_path) else {
                continue;
            };
            for entry in rd.flatten() {
                let path = entry.path();
                if !path.is_dir()
                    || is_reparse_or_symlink(&path)
                    || is_protected_path(&path)
                    || wl.is_inside(&path)
                {
                    continue;
                }
                let Some(dir_name) = path.file_name().and_then(|s| s.to_str()) else {
                    continue;
                };
                let Some(norm_key) = normalize_strict_key(dir_name) else {
                    continue;
                };
                if is_generic_vendor_or_os_folder(&norm_key)
                    || !folder_matches_app_keys(&norm_key, &keys)
                {
                    continue;
                }
                let path_str = path.to_string_lossy().to_string();
                if !seen_paths.insert(path_str.to_lowercase()) {
                    continue;
                }
                let (bytes, files, days) = measure_dir_stats(&path, &cancel);
                if bytes == 0 {
                    continue;
                }
                results.push(AppLeftoverItem {
                    id: format!(
                        "leftover:{}",
                        &blake3::hash(path_str.as_bytes()).to_hex().as_str()[..16]
                    ),
                    app_name: app_name.to_string(),
                    path: path_str,
                    location_label: label.to_string(),
                    size_bytes: bytes,
                    file_count: files,
                    last_modified_days: days,
                    reason: format!("Remaining {} data folder for {}", label, app_name),
                    risk,
                });
            }
        }
    }

    results.sort_by_key(|b| std::cmp::Reverse(b.size_bytes));
    results
}

struct CandidateDataDir {
    path: PathBuf,
    dir_name: String,
    norm_key: String,
    location_label: String,
    kind: String,
    risk: RiskLevel,
}

fn get_app_data_roots() -> Vec<(PathBuf, &'static str, &'static str, RiskLevel)> {
    let mut roots = Vec::new();
    #[cfg(target_os = "windows")]
    {
        if let Ok(roaming) = std::env::var("APPDATA") {
            let p = PathBuf::from(roaming);
            if p.is_dir() {
                roots.push((p, "AppData (Roaming)", "app_data", RiskLevel::Review));
            }
        }
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            let p = PathBuf::from(local);
            if p.is_dir() {
                roots.push((p, "AppData (Local)", "cache", RiskLevel::Review));
            }
        }
        if let Ok(progdata) = std::env::var("PROGRAMDATA") {
            let p = PathBuf::from(progdata);
            if p.is_dir() {
                roots.push((p, "ProgramData", "program_data", RiskLevel::Review));
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Some(base) = BaseDirs::new() {
            let lib = base.home_dir().join("Library");
            for (sub, label, kind, risk) in [
                ("Application Support", "Library / Application Support", "app_data", RiskLevel::Review),
                ("Caches", "Library / Caches", "cache", RiskLevel::Safe),
                ("Logs", "Library / Logs", "cache", RiskLevel::Safe),
                ("Saved Application State", "Saved App State", "cache", RiskLevel::Safe),
            ] {
                let p = lib.join(sub);
                if p.is_dir() {
                    roots.push((p, label, kind, risk));
                }
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(base) = BaseDirs::new() {
            let home = base.home_dir();
            for (sub, label, kind, risk) in [
                (".config", "Config (~/.config)", "app_data", RiskLevel::Review),
                (".cache", "Cache (~/.cache)", "cache", RiskLevel::Safe),
                (".local/share", "Local Share (~/.local/share)", "app_data", RiskLevel::Review),
                (".var/app", "Flatpak Data (~/.var/app)", "app_data", RiskLevel::Review),
            ] {
                let p = home.join(sub);
                if p.is_dir() {
                    roots.push((p, label, kind, risk));
                }
            }
        }
    }
    roots
}

fn collect_installed_program_dir_keys(drives: &[ConnectedDriveMeta]) -> Vec<String> {
    let mut keys = Vec::new();
    let mut dirs_to_scan: Vec<PathBuf> = Vec::new();

    #[cfg(target_os = "windows")]
    {
        for var in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Ok(val) = std::env::var(var) {
                dirs_to_scan.push(PathBuf::from(val));
            }
        }
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            dirs_to_scan.push(PathBuf::from(local).join("Programs"));
        }
        for drive in drives {
            if drive.is_system_drive {
                continue;
            }
            for rel in EXTERNAL_APP_CONTAINERS {
                let candidate = drive.mount_path.join(rel);
                if candidate.is_dir() {
                    dirs_to_scan.push(candidate);
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        let _ = drives;
        dirs_to_scan.push(PathBuf::from("/Applications"));
        if let Some(base) = BaseDirs::new() {
            dirs_to_scan.push(base.home_dir().join("Applications"));
        }
    }
    #[cfg(target_os = "linux")]
    {
        let _ = drives;
        dirs_to_scan.push(PathBuf::from("/opt"));
    }

    for dir in dirs_to_scan {
        let Ok(rd) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in rd.flatten() {
            if let Some(name) = entry.file_name().to_str() {
                let stripped = name.strip_suffix(".app").unwrap_or(name);
                if let Some(k) = normalize_strict_key(stripped) {
                    keys.push(k);
                }
            }
        }
    }
    keys
}

pub(crate) fn is_safe_app_install_dir(path: &Path) -> bool {
    if is_protected_path(path) || is_reparse_or_symlink(path) {
        return false;
    }

    let norm = path
        .to_string_lossy()
        .replace('\\', "/")
        .trim_end_matches('/')
        .to_lowercase();

    // Never measure or treat shared container roots themselves as a single app's folder
    // (on ANY drive letter, including secondary / external drives).
    let relative_to_drive = if norm.len() >= 2 && norm.as_bytes()[1] == b':' {
        norm[2..].trim_start_matches('/')
    } else {
        norm.trim_start_matches('/')
    };

    if relative_to_drive.is_empty() {
        return false;
    }

    let forbidden_relative = [
        "program files",
        "program files (x86)",
        "programdata",
        "windows",
        "users",
        "apps",
        "applications",
        "programs",
        "software",
        "tools",
        "portable",
        "portableapps",
        "games",
        "game",
        "xboxgames",
        "epic games",
        "riot games",
        "ea games",
        "steam",
        "steamlibrary",
        "steamlibrary/steamapps",
        "steamlibrary/steamapps/common",
        "steam/steamapps",
        "steam/steamapps/common",
        "ubisoft game launcher",
        "ubisoft game launcher/games",
        "windowsapps",
        "system/applications",
        "usr",
        "usr/local",
        "opt",
    ];
    if forbidden_relative.contains(&relative_to_drive) {
        return false;
    }

    if let Some(base) = BaseDirs::new() {
        let home = base
            .home_dir()
            .to_string_lossy()
            .replace('\\', "/")
            .trim_end_matches('/')
            .to_lowercase();
        if norm == home
            || norm == format!("{home}/appdata")
            || norm == format!("{home}/appdata/local")
            || norm == format!("{home}/appdata/local/programs")
            || norm == format!("{home}/appdata/roaming")
            || norm == format!("{home}/applications")
            || norm == format!("{home}/desktop")
            || norm == format!("{home}/documents")
            || norm == format!("{home}/downloads")
        {
            return false;
        }
    }

    // Require at least 2 path components below root (e.g. C:\Program Files\AppName)
    path.components().count() >= 3
}

fn measure_dir_stats(path: &Path, cancel: &AtomicBool) -> (u64, u64, Option<u64>) {
    if is_reparse_or_symlink(path) || is_protected_path(path) {
        return (0, 0, None);
    }

    let mut total_bytes = 0u64;
    let mut file_count = 0u64;
    let mut latest_modified: Option<SystemTime> = fs::metadata(path).ok().and_then(|m| m.modified().ok());
    let mut seen = 0usize;

    for entry in jwalk::WalkDir::new(path)
        .skip_hidden(false)
        .follow_links(false)
        .into_iter()
        .filter_map(|e| e.ok())
    {
        seen += 1;
        if seen.is_multiple_of(256) && cancel.load(Ordering::Relaxed) {
            break;
        }
        if entry.file_type().is_symlink() {
            continue;
        }
        if entry.file_type().is_file() {
            if let Ok(meta) = entry.metadata() {
                total_bytes = total_bytes.saturating_add(meta.len());
                file_count += 1;
                if let Ok(modified) = meta.modified() {
                    if latest_modified.is_none_or(|prev| modified > prev) {
                        latest_modified = Some(modified);
                    }
                }
            }
        }
    }

    let last_modified_days = latest_modified
        .and_then(|t| SystemTime::now().duration_since(t).ok())
        .map(|d| d.as_secs() / 86_400);

    (total_bytes, file_count, last_modified_days)
}

pub(crate) fn normalize_strict_key(raw: &str) -> Option<String> {
    let mut cleaned = raw.trim().to_lowercase();
    // Strip common architecture/edition/version suffixes in parentheses or trailing words
    for suffix in [
        "(64-bit)",
        "(32-bit)",
        "(x64)",
        "(x86)",
        "(user)",
        "(machine)",
        "x64",
        "x86",
        "64-bit",
        "32-bit",
    ] {
        cleaned = cleaned.replace(suffix, " ");
    }

    // Keep only alphanumeric characters
    let alnum: String = cleaned
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect();

    if alnum.len() < 3 {
        return None;
    }
    Some(alnum)
}

pub(crate) fn build_app_match_keys(
    name: &str,
    install_location: Option<&str>,
    publisher: Option<&str>,
    source: AppInstallSource,
) -> HashSet<String> {
    let mut keys = HashSet::new();

    // Strip trailing version numbers like "Node.js 22.14.0" or "7-Zip 24.09"
    let base_name = strip_trailing_version(name);
    if let Some(k) = normalize_strict_key(&base_name) {
        if !is_generic_vendor_or_os_folder(&k) {
            keys.insert(k);
        }
    }
    if let Some(k) = normalize_strict_key(name) {
        if !is_generic_vendor_or_os_folder(&k) {
            keys.insert(k);
        }
    }

    // If app name has a vendor prefix separated by space/dash (e.g. "Google Chrome"),
    // also add the trailing product token when specific enough (>= 5 chars).
    let words: Vec<&str> = base_name
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|w| !w.is_empty())
        .collect();
    if words.len() >= 2 {
        if let Some(last) = words.last() {
            let last_l = last.to_lowercase();
            if last_l.len() >= 5 && !is_generic_vendor_or_os_folder(&last_l) {
                keys.insert(last_l);
            }
        }
    }

    // Leaf folder of InstallLocation (e.g., `C:\Program Files\Notion` -> `notion`)
    if let Some(loc) = install_location {
        let p = Path::new(loc);
        if is_safe_app_install_dir(p) {
            if let Some(leaf) = p.file_name().and_then(|s| s.to_str()) {
                let leaf_clean = leaf.strip_suffix(".app").unwrap_or(leaf);
                if let Some(k) = normalize_strict_key(leaf_clean) {
                    if !is_generic_vendor_or_os_folder(&k) {
                        keys.insert(k);
                    }
                }
            }
        }
    }

    // Bundle ID / Flatpak ID (stored in publisher for macOS & Flatpak)
    if matches!(
        source,
        AppInstallSource::MacosBundle | AppInstallSource::LinuxFlatpak
    ) {
        if let Some(id_str) = publisher {
            if let Some(k) = normalize_strict_key(id_str) {
                keys.insert(k);
            }
        }
    }

    keys
}

fn strip_trailing_version(name: &str) -> String {
    let mut parts: Vec<&str> = name.split_whitespace().collect();
    while let Some(&last) = parts.last() {
        let trimmed = last.trim_start_matches(['v', 'V']);
        let looks_like_version = !trimmed.is_empty()
            && trimmed.chars().next().is_some_and(|c| c.is_ascii_digit())
            && trimmed
                .chars()
                .all(|c| c.is_ascii_digit() || c == '.' || c == '-' || c == '_');
        let looks_like_arch = matches!(
            last.to_lowercase().as_str(),
            "(64-bit)" | "(32-bit)" | "(x64)" | "(x86)" | "(user)" | "x64" | "x86"
        );
        if looks_like_version || looks_like_arch {
            parts.pop();
        } else {
            break;
        }
    }
    parts.join(" ")
}

fn folder_matches_app_keys(folder_key: &str, app_keys: &HashSet<String>) -> bool {
    if app_keys.contains(folder_key) {
        return true;
    }
    for key in app_keys {
        if key.len() >= 5
            && (folder_key == format!("{key}cache")
                || folder_key == format!("{key}updater")
                || folder_key == format!("{key}data"))
        {
            return true;
        }
    }
    false
}

fn folder_matches_any_active(folder_key: &str, active_keys: &HashSet<String>) -> bool {
    if active_keys.contains(folder_key) {
        return true;
    }
    for key in active_keys {
        if key.len() >= 5
            && folder_key.len() >= 5
            && (folder_key.contains(key.as_str()) || key.contains(folder_key))
        {
            return true;
        }
    }
    false
}

fn is_generic_vendor_or_os_folder(norm_key: &str) -> bool {
    matches!(
        norm_key,
        "microsoft"
            | "windows"
            | "windowsapps"
            | "google"
            | "mozilla"
            | "apple"
            | "applecomputer"
            | "intel"
            | "nvidia"
            | "amd"
            | "realtek"
            | "adobe"
            | "jetbrains"
            | "oracle"
            | "common"
            | "system"
            | "runtime"
            | "driver"
            | "drivers"
            | "update"
            | "updater"
            | "installer"
            | "setup"
            | "client"
            | "desktop"
            | "studio"
            | "helper"
            | "service"
            | "launcher"
            | "packages"
            | "programs"
            | "program"
            | "cache"
            | "caches"
            | "temp"
            | "tmp"
            | "logs"
            | "data"
            | "config"
            | "local"
            | "roaming"
            | "default"
            | "shared"
            | "public"
            | "users"
            | "app"
            | "apps"
            | "application"
            | "applications"
            | "cleandesk"
            | "comcleandeskdesktop"
    )
}

/// Conservative safelist so OS internals, runtimes, dev toolchains, and critical folders
/// are NEVER surfaced as "orphaned app leftovers".
pub(crate) fn is_protected_orphan_folder(norm_key: &str) -> bool {
    if is_generic_vendor_or_os_folder(norm_key) {
        return true;
    }

    const PROTECTED: &[&str] = &[
        "crashdumps",
        "d3dscache",
        "elevateddiagnostics",
        "iconcache",
        "squirreltemp",
        "publishers",
        "connecteddevicesplatform",
        "comms",
        "fontcache",
        "history",
        "inetcache",
        "low",
        "toastnotification",
        "virtualstore",
        "isolatedstorage",
        "identitycrl",
        "speech",
        "diagnostics",
        "peerdistrepub",
        "placeholderTileLogoFolder",
        "placeholdertilelogofolder",
        "packagecache",
        "assembly",
        "cefsharp",
        "chromium",
        "edge",
        "msedge",
        "webview2",
        "ebwebview",
        "dotnet",
        "nuget",
        "npm",
        "npmcache",
        "pnpm",
        "pnpmstore",
        "yarn",
        "bun",
        "node",
        "nodejs",
        "nvm",
        "fnm",
        "volta",
        "cargo",
        "rustup",
        "python",
        "pip",
        "uv",
        "pyenv",
        "conda",
        "anaconda",
        "miniconda",
        "gradle",
        "maven",
        "golang",
        "gobuild",
        "docker",
        "wsl",
        "git",
        "github",
        "ssh",
        "gnupg",
        "gpg",
        "code",
        "vscode",
        "cursor",
        "windsurf",
        "antigravity",
        "gemini",
        "claude",
        "openai",
        "ollama",
        "huggingface",
        "lmstudio",
        "pytorch",
        "torch",
        "steam",
        "epicgames",
        "riotgames",
        "battlenet",
        "blizzard",
        "ubisoft",
        "electronicarts",
        "discord",
        "zalo",
        "zaloapp",
        "telegram",
        "telegramdesktop",
        "spotify",
        "whatsapp",
        "slack",
        "notion",
        "figma",
        "obsidian",
        "1password",
        "bitwarden",
        "keepass",
        "cloudflare",
        "tailscale",
        "wireguard",
        "openvpn",
        "vmware",
        "virtualbox",
        "android",
        "flutter",
        "dart",
        "pubcache",
        "deno",
        "scoop",
        "chocolatey",
        "winget",
        "homebrew",
        "fontconfig",
        "gtk",
        "qt",
        "mesa",
        "vulkan",
        "dxvk",
        "nvidia",
        "amd",
        "intel",
        "realtek",
        "dell",
        "hp",
        "lenovo",
        "asus",
        "acer",
        "msi",
        "logitech",
        "razer",
        "corsair",
        "steelseries",
        "elgato",
        "usoshared",
        "usoprivate",
        "defender",
        "windowsdefender",
        "windowssecurity",
        "softwareprotectionplatform",
        "cryptneturlcache",
        "systemcertificates",
        "credentials",
        "protect",
        "vault",
        "windowspowershell",
        "powershell",
    ];

    if PROTECTED.contains(&norm_key) {
        return true;
    }

    // Protect prefixes commonly owned by OS / system services
    norm_key.starts_with("microsoft")
        || norm_key.starts_with("windows")
        || norm_key.starts_with("comapple")
        || norm_key.starts_with("comcleandesk")
        || norm_key.starts_with("nvidia")
        || norm_key.starts_with("intel")
        || norm_key.starts_with("amd")
        || norm_key.starts_with("realtek")
}

// ============================================================================
// Windows Microsoft Store (MSIX / UWP) Support
// ============================================================================

#[cfg(target_os = "windows")]
pub(crate) fn collect_windows_store_records() -> Vec<AppRecord> {
    use std::ffi::c_void;

    type HKey = *mut c_void;
    const HKEY_CURRENT_USER: HKey = 0x8000_0001usize as HKey;
    const KEY_READ: u32 = 0x0002_0019;
    const ERROR_SUCCESS: i32 = 0;
    const ERROR_NO_MORE_ITEMS: i32 = 259;
    const REG_SZ: u32 = 1;
    const REG_EXPAND_SZ: u32 = 2;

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

    // Read installed MSIX/Store packages natively from the Windows AppModel registry
    // instead of spawning hidden PowerShell (which triggers Windows Security heuristics
    // when running elevated).
    let root_path = to_wide(
        r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages",
    );
    let mut root_key: HKey = std::ptr::null_mut();
    let rc = unsafe {
        RegOpenKeyExW(
            HKEY_CURRENT_USER,
            root_path.as_ptr(),
            0,
            KEY_READ,
            &mut root_key,
        )
    };
    if rc != ERROR_SUCCESS || root_key.is_null() {
        return Vec::new();
    }

    let mut records = Vec::new();
    let mut seen_pkg = HashSet::new();
    let mut index: u32 = 0;

    loop {
        let mut name_buf = [0u16; 512];
        let mut name_len: u32 = name_buf.len() as u32;
        let enum_rc = unsafe {
            RegEnumKeyExW(
                root_key,
                index,
                name_buf.as_mut_ptr(),
                &mut name_len,
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
                std::ptr::null_mut(),
            )
        };
        index += 1;

        if enum_rc == ERROR_NO_MORE_ITEMS {
            break;
        }
        if enum_rc != ERROR_SUCCESS {
            continue;
        }

        let pkg_full = String::from_utf16_lossy(&name_buf[..name_len as usize]);
        if pkg_full.is_empty() || !seen_pkg.insert(pkg_full.clone()) {
            continue;
        }

        let sub_wide = to_wide(&pkg_full);
        let mut sub_key: HKey = std::ptr::null_mut();
        let open_rc = unsafe {
            RegOpenKeyExW(root_key, sub_wide.as_ptr(), 0, KEY_READ, &mut sub_key)
        };
        if open_rc != ERROR_SUCCESS || sub_key.is_null() {
            continue;
        }

        let install_loc = unsafe { read_reg_string(sub_key, "PackageRootFolder") };
        unsafe {
            RegCloseKey(sub_key);
        }

        let Some(install_loc) = install_loc.filter(|s| !s.is_empty()) else {
            continue;
        };

        // Keep only Store/WindowsApps packages; skip inbox OS SystemApps & ImmersiveControlPanel
        let loc_lower = install_loc.to_ascii_lowercase();
        if !loc_lower.contains(r"\windowsapps\") {
            continue;
        }

        let details = parse_appx_manifest_details(&install_loc);
        if details.is_framework || details.is_resource {
            continue;
        }

        // PackageFullName format: <Name>_<Version>_<Arch>_<ResourceId>_<PublisherId>
        let mut parts = pkg_full.split('_');
        let fallback_name = parts.next().unwrap_or(&pkg_full);
        let fallback_version = parts.next().filter(|s| !s.is_empty()).map(str::to_string);

        let raw_name = details.identity_name.as_deref().unwrap_or(fallback_name);
        let version = details.version.or(fallback_version);
        let display_name = details
            .display_name
            .unwrap_or_else(|| humanize_store_pkg_name(raw_name));
        let publisher = details.publisher_display.or_else(|| {
            details
                .identity_publisher
                .as_deref()
                .and_then(parse_cn_from_publisher)
        });

        let is_self = is_self_app(&display_name, publisher.as_deref());
        let is_sys = is_system_or_runtime_component(&display_name, publisher.as_deref())
            || raw_name.starts_with("Microsoft.VCLibs")
            || raw_name.starts_with("Microsoft.UI.Xaml")
            || raw_name.starts_with("Microsoft.NET.")
            || raw_name.starts_with("Microsoft.DirectX")
            || raw_name.starts_with("Microsoft.Services.Store")
            || raw_name.starts_with("Microsoft.WindowsAppRuntime");

        let install_date = fs::metadata(&install_loc)
            .ok()
            .and_then(|m| m.modified().ok())
            .map(|st| {
                let dt: chrono::DateTime<chrono::Utc> = st.into();
                dt.format("%Y-%m-%d").to_string()
            });

        records.push(AppRecord {
            public: InstalledApp {
                id: format!("msix:{pkg_full}"),
                name: display_name,
                publisher,
                version,
                install_date,
                estimated_size_bytes: None,
                measured_install_bytes: None,
                related_data_bytes: 0,
                total_footprint_bytes: None,
                install_location: Some(install_loc),
                icon_data_url: details.icon_data_url,
                related_paths: Vec::new(),
                has_quiet_uninstall: true,
                source: AppInstallSource::WindowsStore,
                scope: "user".to_string(),
                is_system_component: is_sys,
                can_uninstall: !is_self,
                drive_letter: None,
                drive_label: None,
                is_external_drive: false,
                is_drive_offline: false,
            },
            display_icon: None,
            uninstall_command: Some(pkg_full.clone()),
            quiet_uninstall_command: Some(pkg_full),
        });
    }

    unsafe {
        RegCloseKey(root_key);
    }

    records
}

#[cfg(not(target_os = "windows"))]
pub(crate) fn collect_windows_store_records() -> Vec<AppRecord> {
    Vec::new()
}

#[cfg(target_os = "windows")]
pub(crate) fn uninstall_windows_store_app(
    app_id: &str,
) -> Result<UninstallAppResult, String> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    const CREATE_NO_WINDOW: u32 = 0x0800_0000;

    let store_records = collect_windows_store_records();
    let record = store_records
        .into_iter()
        .find(|r| r.public.id == app_id)
        .ok_or_else(|| format!("Microsoft Store app not found or already removed: {app_id}"))?;

    let pkg_full = record
        .uninstall_command
        .as_deref()
        .ok_or_else(|| "Missing MSIX PackageFullName".to_string())?;

    // Pass PackageFullName strictly via environment variable so PowerShell never interpolates untrusted text
    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-Command",
            "Remove-AppxPackage -Package $env:CLEANDESK_APPX_PKG",
        ])
        .env("CLEANDESK_APPX_PKG", pkg_full)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Failed to invoke PowerShell Remove-AppxPackage: {e}"))?;

    let success = output.status.success();
    let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();

    Ok(UninstallAppResult {
        app_id: record.public.id,
        app_name: record.public.name.clone(),
        success,
        launched_interactive: false,
        exit_code: output.status.code(),
        requires_admin: !success
            && (stderr.to_lowercase().contains("access is denied")
                || stderr.to_lowercase().contains("0x80070005")),
        message: if success {
            format!("Uninstalled Microsoft Store app '{}'.", record.public.name)
        } else if !stderr.is_empty() {
            stderr
        } else {
            format!("Failed to uninstall '{}'.", record.public.name)
        },
    })
}

#[cfg(target_os = "windows")]
#[derive(Default)]
struct AppxManifestDetails {
    identity_name: Option<String>,
    identity_publisher: Option<String>,
    version: Option<String>,
    display_name: Option<String>,
    publisher_display: Option<String>,
    icon_data_url: Option<String>,
    is_framework: bool,
    is_resource: bool,
}

#[cfg(target_os = "windows")]
fn parse_appx_manifest_details(install_dir: &str) -> AppxManifestDetails {
    let manifest_path = Path::new(install_dir).join("AppxManifest.xml");
    let Ok(xml) = fs::read_to_string(&manifest_path) else {
        return AppxManifestDetails::default();
    };

    let identity_tag = extract_xml_open_tag(&xml, "Identity");
    let identity_name = identity_tag.and_then(|t| extract_xml_attr(t, "Name"));
    let identity_publisher = identity_tag.and_then(|t| extract_xml_attr(t, "Publisher"));
    let version = identity_tag.and_then(|t| extract_xml_attr(t, "Version"));

    let is_framework = extract_xml_tag(&xml, "Framework")
        .map(|s| s.eq_ignore_ascii_case("true"))
        .unwrap_or(false);
    let is_resource = extract_xml_tag(&xml, "ResourcePackage")
        .map(|s| s.eq_ignore_ascii_case("true"))
        .unwrap_or(false);

    let display_name = extract_xml_tag(&xml, "DisplayName")
        .filter(|s| !s.starts_with("ms-resource:") && !s.is_empty());
    let publisher_display = extract_xml_tag(&xml, "PublisherDisplayName")
        .filter(|s| !s.starts_with("ms-resource:") && !s.is_empty());
    let logo_rel = extract_xml_tag(&xml, "Logo");

    let icon_data_url = logo_rel
        .as_deref()
        .and_then(|rel| load_appx_logo_png(Path::new(install_dir), rel));

    AppxManifestDetails {
        identity_name,
        identity_publisher,
        version,
        display_name,
        publisher_display,
        icon_data_url,
        is_framework,
        is_resource,
    }
}

#[cfg(target_os = "windows")]
fn extract_xml_open_tag<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    let needle = format!("<{tag}");
    let start = xml.find(&needle)?;
    let rest = &xml[start..];
    let end = rest.find('>')?;
    Some(&rest[..=end])
}

#[cfg(target_os = "windows")]
fn extract_xml_attr(tag_text: &str, attr: &str) -> Option<String> {
    let needle = format!("{attr}=\"");
    let start = tag_text.find(&needle)? + needle.len();
    let end = tag_text[start..].find('"')? + start;
    let val = tag_text[start..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

#[cfg(target_os = "windows")]
fn extract_xml_tag(xml: &str, tag: &str) -> Option<String> {
    let open = format!("<{tag}>");
    let close = format!("</{tag}>");
    let start = xml.find(&open)? + open.len();
    let end = xml[start..].find(&close)? + start;
    let text = xml[start..end].trim();
    if text.is_empty() {
        None
    } else {
        Some(text.to_string())
    }
}

#[cfg(target_os = "windows")]
fn load_appx_logo_png(install_dir: &Path, logo_rel: &str) -> Option<String> {
    use base64::Engine as _;
    let rel_clean = logo_rel.replace('\\', "/");
    let exact = install_dir.join(&rel_clean);
    let mut candidates = vec![exact.clone()];

    if let (Some(parent), Some(stem), Some(ext)) = (
        exact.parent(),
        exact.file_stem().and_then(|s| s.to_str()),
        exact.extension().and_then(|s| s.to_str()),
    ) {
        for suffix in [
            ".scale-200",
            ".scale-150",
            ".scale-125",
            ".scale-100",
            ".targetsize-48",
            ".targetsize-48_altform-unplated",
        ] {
            candidates.push(parent.join(format!("{stem}{suffix}.{ext}")));
        }
    }

    for path in candidates {
        if let Ok(meta) = fs::metadata(&path) {
            if meta.is_file() && meta.len() <= 262_144 {
                if let Ok(bytes) = fs::read(&path) {
                    if bytes.len() >= 8 && &bytes[..8] == b"\x89PNG\r\n\x1a\n" {
                        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                        return Some(format!("data:image/png;base64,{b64}"));
                    }
                }
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn humanize_store_pkg_name(raw: &str) -> String {
    let tail = raw.rsplit('.').next().unwrap_or(raw);
    if tail.len() >= 3 {
        tail.to_string()
    } else {
        raw.to_string()
    }
}

#[cfg(target_os = "windows")]
fn parse_cn_from_publisher(raw: &str) -> Option<String> {
    for part in raw.split(',') {
        let t = part.trim();
        if let Some(cn) = t.strip_prefix("CN=") {
            let clean = cn.trim_matches('"').trim();
            if !clean.is_empty() {
                return Some(clean.to_string());
            }
        }
    }
    None
}

// ============================================================================
// Multi-Drive & External / Removable Drive App Discovery (incl. USB/NVMe SSDs)
// ============================================================================

#[cfg(target_os = "windows")]
const EXTERNAL_APP_CONTAINERS: &[&str] = &[
    "Program Files",
    "Program Files (x86)",
    "Apps",
    "Applications",
    "Programs",
    "Software",
    "Tools",
    "Portable",
    "PortableApps",
    "Games",
    "Game",
    "XboxGames",
    "Epic Games",
    "Riot Games",
    "EA Games",
    "Battle.net",
    r"SteamLibrary\steamapps\common",
    r"Steam\steamapps\common",
    r"Ubisoft Game Launcher\games",
];

#[cfg(target_os = "windows")]
const SYSTEM_DRIVE_EXTRA_CONTAINERS: &[&str] = &[
    "Games",
    "Portable",
    "PortableApps",
    "XboxGames",
    r"SteamLibrary\steamapps\common",
    r"Program Files (x86)\Steam\steamapps\common",
    r"Program Files\Epic Games",
];

#[derive(Debug, Clone)]
#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
struct ConnectedDriveMeta {
    /// Uppercase drive letter like `"C:"`, `"D:"`, `"E:"` on Windows, or mount path on Unix.
    letter: String,
    label: Option<String>,
    mount_path: PathBuf,
    is_external: bool,
    is_system_drive: bool,
}

#[cfg(target_os = "windows")]
fn system_drive_letter() -> String {
    std::env::var("SystemDrive")
        .unwrap_or_else(|_| "C:".to_string())
        .trim()
        .trim_end_matches(['\\', '/'])
        .to_ascii_uppercase()
}

/// Checks whether a Windows volume (e.g. `"E:"`) sits on a USB bus (0x07) using
/// metadata-only `CreateFileW(0)` + `IOCTL_STORAGE_QUERY_PROPERTY`.
/// This accurately identifies external USB-to-NVMe enclosures (such as ASUS ROG Strix Arion)
/// that report themselves as fixed disks rather than removable media, without requiring Admin
/// or write access.
#[cfg(target_os = "windows")]
fn is_usb_bus_volume(drive_letter: &str) -> bool {
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::{null, null_mut};

    type Handle = *mut c_void;
    const INVALID_HANDLE_VALUE: Handle = -1isize as Handle;
    const FILE_SHARE_READ: u32 = 0x0000_0001;
    const FILE_SHARE_WRITE: u32 = 0x0000_0002;
    const OPEN_EXISTING: u32 = 3;
    const IOCTL_STORAGE_QUERY_PROPERTY: u32 = 0x002D_1400;
    const STORAGE_DEVICE_PROPERTY: u32 = 0;
    const BUS_TYPE_USB: u32 = 0x07;

    #[repr(C)]
    struct StoragePropertyQuery {
        property_id: u32,
        query_type: u32,
        additional_parameters: [u8; 4],
    }

    #[repr(C)]
    struct StorageDeviceDescriptorHeader {
        version: u32,
        size: u32,
        device_type: u8,
        device_type_modifier: u8,
        removable_media: u8,
        command_queueing: u8,
        vendor_id_offset: u32,
        product_id_offset: u32,
        product_revision_offset: u32,
        serial_number_offset: u32,
        bus_type: u32,
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn CreateFileW(
            lp_file_name: *const u16,
            dw_desired_access: u32,
            dw_share_mode: u32,
            lp_security_attributes: *const c_void,
            dw_creation_disposition: u32,
            dw_flags_and_attributes: u32,
            h_template_file: Handle,
        ) -> Handle;
        fn DeviceIoControl(
            h_device: Handle,
            dw_io_control_code: u32,
            lp_in_buffer: *const c_void,
            n_in_buffer_size: u32,
            lp_out_buffer: *mut c_void,
            n_out_buffer_size: u32,
            lp_bytes_returned: *mut u32,
            lp_overlapped: *mut c_void,
        ) -> i32;
        fn CloseHandle(h_object: Handle) -> i32;
    }

    let letter = drive_letter.trim_end_matches(['\\', '/']);
    let dev_path: Vec<u16> = format!(r"\\.\{letter}")
        .encode_utf16()
        .chain(std::iter::once(0))
        .collect();

    let handle = unsafe {
        CreateFileW(
            dev_path.as_ptr(),
            0, // metadata-only: no Admin, no write access
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            null(),
            OPEN_EXISTING,
            0,
            null_mut(),
        )
    };
    if handle.is_null() || handle == INVALID_HANDLE_VALUE {
        return false;
    }

    let query = StoragePropertyQuery {
        property_id: STORAGE_DEVICE_PROPERTY,
        query_type: 0,
        additional_parameters: [0; 4],
    };
    let mut out = [0u8; 512];
    let mut returned: u32 = 0;

    let ok = unsafe {
        DeviceIoControl(
            handle,
            IOCTL_STORAGE_QUERY_PROPERTY,
            (&query as *const StoragePropertyQuery).cast::<c_void>(),
            size_of::<StoragePropertyQuery>() as u32,
            out.as_mut_ptr().cast::<c_void>(),
            out.len() as u32,
            &mut returned,
            null_mut(),
        )
    };
    unsafe {
        CloseHandle(handle);
    }

    if ok == 0 || (returned as usize) < size_of::<StorageDeviceDescriptorHeader>() {
        return false;
    }
    let header = unsafe { &*(out.as_ptr().cast::<StorageDeviceDescriptorHeader>()) };
    header.bus_type == BUS_TYPE_USB || header.removable_media != 0
}

fn discover_connected_drives() -> Vec<ConnectedDriveMeta> {
    let disks = crate::scanner::list_disks();
    let mut result = Vec::new();
    let mut seen = HashSet::new();

    #[cfg(target_os = "windows")]
    let sys_letter = system_drive_letter();

    for disk in disks {
        let mount = disk.mount_point.trim();
        if mount.is_empty() {
            continue;
        }
        #[cfg(target_os = "windows")]
        let (letter, is_system_drive, is_external) = {
            let trimmed = mount.trim_end_matches(['\\', '/']).to_ascii_uppercase();
            if trimmed.len() != 2 || !trimmed.ends_with(':') {
                continue;
            }
            let is_sys = trimmed == sys_letter;
            let is_ext = !is_sys && (disk.is_removable || is_usb_bus_volume(&trimmed));
            (trimmed, is_sys, is_ext)
        };

        #[cfg(not(target_os = "windows"))]
        let (letter, is_system_drive, is_external) = {
            let is_sys = mount == "/";
            (mount.to_string(), is_sys, disk.is_removable)
        };

        if !seen.insert(letter.clone()) {
            continue;
        }

        let label = {
            let n = disk.name.trim();
            if n.is_empty() {
                None
            } else {
                Some(n.to_string())
            }
        };

        result.push(ConnectedDriveMeta {
            letter,
            label,
            mount_path: PathBuf::from(mount),
            is_external,
            is_system_drive,
        });
    }

    result
}

#[cfg(target_os = "windows")]
fn extract_drive_letter_from_path(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_matches('"');
    let bytes = trimmed.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        Some(format!("{}:", (bytes[0] as char).to_ascii_uppercase()))
    } else {
        None
    }
}

pub(crate) fn annotate_apps_drive_info(apps: &mut [InstalledApp]) {
    let drives = discover_connected_drives();
    annotate_installed_apps_with_drives(apps, &drives);
}

fn annotate_records_drive_info(records: &mut [AppRecord], drives: &[ConnectedDriveMeta]) {
    #[cfg(target_os = "windows")]
    let sys_letter = system_drive_letter();

    for rec in records.iter_mut() {
        apply_drive_meta_to_app(
            &mut rec.public,
            drives,
            #[cfg(target_os = "windows")]
            &sys_letter,
        );
    }
}

fn annotate_installed_apps_with_drives(apps: &mut [InstalledApp], drives: &[ConnectedDriveMeta]) {
    #[cfg(target_os = "windows")]
    let sys_letter = system_drive_letter();

    for app in apps.iter_mut() {
        apply_drive_meta_to_app(
            app,
            drives,
            #[cfg(target_os = "windows")]
            &sys_letter,
        );
    }
}

fn apply_drive_meta_to_app(
    app: &mut InstalledApp,
    drives: &[ConnectedDriveMeta],
    #[cfg(target_os = "windows")] sys_letter: &str,
) {
    #[cfg(target_os = "windows")]
    {
        let Some(loc) = app.install_location.as_deref() else {
            return;
        };
        let Some(letter) = extract_drive_letter_from_path(loc) else {
            return;
        };
        if let Some(drive) = drives.iter().find(|d| d.letter == letter) {
            app.drive_letter = Some(drive.letter.clone());
            app.drive_label = drive.label.clone();
            app.is_external_drive = drive.is_external;
            app.is_drive_offline = false;
        } else {
            // The drive letter referenced by this app (e.g. a detached external ROG SSD)
            // is currently disconnected.
            app.drive_letter = Some(letter.clone());
            app.drive_label = None;
            app.is_external_drive = letter != sys_letter;
            app.is_drive_offline = true;
            app.can_uninstall = false;
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, drives);
    }
}

#[cfg(target_os = "windows")]
pub(crate) fn find_bundled_uninstaller_in_dir(dir: &Path) -> Option<String> {
    let Ok(rd) = fs::read_dir(dir) else {
        return None;
    };
    for entry in rd.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        let lower = name.to_ascii_lowercase();
        if !lower.ends_with(".exe") {
            continue;
        }
        if lower == "uninstall.exe"
            || lower == "uninst.exe"
            || lower == "uninstaller.exe"
            || (lower.starts_with("unins") && lower.ends_with(".exe"))
        {
            return Some(path.to_string_lossy().to_string());
        }
    }
    None
}

#[cfg(target_os = "windows")]
fn is_ignored_external_root_folder(name_lower: &str) -> bool {
    if name_lower.starts_with('.') || name_lower.starts_with('$') {
        return true;
    }
    matches!(
        name_lower,
        "system volume information"
            | "windows"
            | "users"
            | "programdata"
            | "recovery"
            | "perflogs"
            | "msocache"
            | "boot"
            | "efi"
            | "documents"
            | "downloads"
            | "pictures"
            | "photos"
            | "videos"
            | "movies"
            | "music"
            | "audio"
            | "desktop"
            | "backup"
            | "backups"
            | "archive"
            | "archives"
            | "projects"
            | "project"
            | "workspace"
            | "workspaces"
            | "code"
            | "dev"
            | "work"
            | "job"
            | "personal"
            | "private"
            | "data"
            | "temp"
            | "tmp"
            | "cache"
            | "caches"
            | "logs"
            | "iso"
            | "isos"
            | "drivers"
            | "driver"
            | "setup"
            | "installers"
            | "installer"
            | "onedrive"
            | "dropbox"
            | "google drive"
            | "icloud"
            | "windowsapps"
            | "wpsystem"
            | "wudownloadcache"
            | "deliveryoptimization"
            | "found.000"
    )
}

#[cfg(target_os = "windows")]
fn normalize_win_path_key(raw: &str) -> String {
    raw.trim()
        .trim_matches('"')
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_ascii_lowercase()
}

/// Checks whether a directory looks like a real installed / portable application or game
/// (contains a non-installer `.exe` at depth 1 or inside a `bin`/`x64`/`game` subfolder,
/// and for root-level folders also requires companion runtime files or an uninstaller so
/// plain personal folders with a stray setup `.exe` are never misclassified).
#[cfg(target_os = "windows")]
fn inspect_app_directory(dir: &Path, is_root_level: bool) -> Option<(String, Option<String>)> {
    let dir_str = dir.to_string_lossy().to_string();
    let dir_name = dir.file_name().and_then(|s| s.to_str()).unwrap_or("");
    let uninstaller = find_bundled_uninstaller_in_dir(dir);

    let mut main_exe = crate::apps::find_exe_in_install_location(&dir_str, dir_name);
    let mut has_companion_files = uninstaller.is_some();

    if let Ok(rd) = fs::read_dir(dir) {
        let mut subdirs_to_check: Vec<PathBuf> = Vec::new();
        for entry in rd.flatten().take(80) {
            let p = entry.path();
            if p.is_file() {
                if let Some(ext) = p.extension().and_then(|e| e.to_str()) {
                    let ext_l = ext.to_ascii_lowercase();
                    if matches!(
                        ext_l.as_str(),
                        "dll" | "pak" | "pck" | "dat" | "asar" | "vpk" | "bin" | "ini" | "cfg"
                    ) {
                        has_companion_files = true;
                    }
                }
            } else if p.is_dir() && main_exe.is_none() {
                if let Some(sub_name) = p.file_name().and_then(|s| s.to_str()) {
                    let sl = sub_name.to_ascii_lowercase();
                    if matches!(
                        sl.as_str(),
                        "bin" | "bin64" | "x64" | "win64" | "app" | "application" | "game"
                    ) {
                        subdirs_to_check.push(p);
                    }
                }
            }
        }
        if main_exe.is_none() {
            for sub in subdirs_to_check {
                let sub_str = sub.to_string_lossy().to_string();
                if let Some(exe) = crate::apps::find_exe_in_install_location(&sub_str, dir_name) {
                    main_exe = Some(exe);
                    has_companion_files = true;
                    break;
                }
            }
        }
    }

    let exe = main_exe?;
    if is_root_level && !has_companion_files {
        return None;
    }

    Some((exe, uninstaller))
}

#[cfg(target_os = "windows")]
fn collect_external_and_data_drive_apps(
    existing_records: &[AppRecord],
    drives: &[ConnectedDriveMeta],
    whitelist: &NormalizedWhitelist,
    cancel: &AtomicBool,
) -> Vec<AppRecord> {
    let mut existing_paths: HashSet<String> = HashSet::with_capacity(existing_records.len() * 2);
    for rec in existing_records {
        if let Some(loc) = rec.public.install_location.as_deref() {
            let norm = normalize_win_path_key(loc);
            if !norm.is_empty() {
                existing_paths.insert(norm);
            }
        }
    }

    let mut discovered: Vec<AppRecord> = Vec::new();
    let mut seen_paths: HashSet<String> = HashSet::new();
    const MAX_EXTERNAL_APPS: usize = 250;

    let mut register_candidate = |dir: PathBuf,
                                  drive: &ConnectedDriveMeta,
                                  container_label: &str,
                                  is_root_level: bool| {
        if discovered.len() >= MAX_EXTERNAL_APPS {
            return;
        }
        if !dir.is_dir()
            || is_reparse_or_symlink(&dir)
            || !is_safe_app_install_dir(&dir)
            || whitelist.is_inside(&dir)
        {
            return;
        }

        let dir_str = dir.to_string_lossy().to_string();
        let norm_key = normalize_win_path_key(&dir_str);
        if existing_paths.contains(&norm_key) || !seen_paths.insert(norm_key) {
            return;
        }

        let Some(folder_name) = dir
            .file_name()
            .and_then(|s| s.to_str())
            .map(str::trim)
            .filter(|s| !s.is_empty())
        else {
            return;
        };

        if is_self_app(folder_name, None) {
            return;
        }

        let Some((main_exe, uninstaller)) = inspect_app_directory(&dir, is_root_level) else {
            return;
        };

        let icon_data_url = crate::apps::extract_windows_icon_png(&main_exe, 0);
        let install_date = fs::metadata(&dir)
            .ok()
            .and_then(|m| m.modified().ok())
            .map(|st| {
                let dt: chrono::DateTime<chrono::Utc> = st.into();
                dt.format("%Y-%m-%d").to_string()
            });

        let publisher = match drive.label.as_deref() {
            Some(lbl) if !container_label.is_empty() => {
                Some(format!("{} ({}) • {}", drive.letter, lbl, container_label))
            }
            Some(lbl) => Some(format!("{} ({})", drive.letter, lbl)),
            None if !container_label.is_empty() => {
                Some(format!("{} • {}", drive.letter, container_label))
            }
            None => Some(drive.letter.clone()),
        };

        discovered.push(AppRecord {
            public: InstalledApp {
                id: format!("portable:{dir_str}"),
                name: folder_name.to_string(),
                publisher,
                version: None,
                install_date,
                estimated_size_bytes: None,
                measured_install_bytes: None,
                related_data_bytes: 0,
                total_footprint_bytes: None,
                install_location: Some(dir_str),
                icon_data_url,
                related_paths: Vec::new(),
                has_quiet_uninstall: false,
                source: AppInstallSource::ExternalPortable,
                scope: if drive.is_external {
                    "external".to_string()
                } else {
                    "portable".to_string()
                },
                is_system_component: false,
                can_uninstall: true,
                drive_letter: Some(drive.letter.clone()),
                drive_label: drive.label.clone(),
                is_external_drive: drive.is_external,
                is_drive_offline: false,
            },
            display_icon: Some(main_exe),
            uninstall_command: uninstaller,
            quiet_uninstall_command: None,
        });
    };

    for drive in drives {
        if cancel.load(Ordering::Relaxed) {
            break;
        }

        if drive.is_system_drive {
            // On the OS drive, only scan well-known game/portable libraries
            // (Program Files is already covered by Registry).
            for rel in SYSTEM_DRIVE_EXTRA_CONTAINERS {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                let container = drive.mount_path.join(rel);
                if !container.is_dir() || is_reparse_or_symlink(&container) {
                    continue;
                }
                let Ok(rd) = fs::read_dir(&container) else {
                    continue;
                };
                for entry in rd.flatten() {
                    if cancel.load(Ordering::Relaxed) {
                        break;
                    }
                    register_candidate(entry.path(), drive, rel, false);
                }
            }
            continue;
        }

        // Non-system data drives & external drives (e.g. external ROG SSD):
        // 1. Scan known app/game containers first
        let mut container_names_lower: HashSet<String> = HashSet::new();
        for rel in EXTERNAL_APP_CONTAINERS {
            if let Some(top) = rel.split(['\\', '/']).next() {
                container_names_lower.insert(top.to_ascii_lowercase());
            }
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            let container = drive.mount_path.join(rel);
            if !container.is_dir() || is_reparse_or_symlink(&container) {
                continue;
            }
            let Ok(rd) = fs::read_dir(&container) else {
                continue;
            };
            for entry in rd.flatten() {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                register_candidate(entry.path(), drive, rel, false);
            }
        }

        // 2. Also scan top-level app folders directly on the drive root (e.g. E:\Blender, E:\GameName)
        let Ok(root_rd) = fs::read_dir(&drive.mount_path) else {
            continue;
        };
        for entry in root_rd.flatten() {
            if cancel.load(Ordering::Relaxed) {
                break;
            }
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let Some(name) = path.file_name().and_then(|s| s.to_str()) else {
                continue;
            };
            let lower = name.to_ascii_lowercase();
            if container_names_lower.contains(&lower) || is_ignored_external_root_folder(&lower) {
                continue;
            }
            register_candidate(path, drive, "", true);
        }
    }

    discovered
}

#[cfg(not(target_os = "windows"))]
fn collect_external_and_data_drive_apps(
    _existing_records: &[AppRecord],
    _drives: &[ConnectedDriveMeta],
    _whitelist: &NormalizedWhitelist,
    _cancel: &AtomicBool,
) -> Vec<AppRecord> {
    Vec::new()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn normalizes_and_strips_app_versions_cleanly() {
        assert_eq!(strip_trailing_version("Node.js 22.14.0"), "Node.js");
        assert_eq!(strip_trailing_version("7-Zip 24.09 (x64)"), "7-Zip");
        assert_eq!(strip_trailing_version("Discord"), "Discord");

        let keys = build_app_match_keys(
            "Notion 3.12.0 (64-bit)",
            Some(r"C:\Users\demo\AppData\Local\Programs\Notion"),
            Some("Notion Labs"),
            AppInstallSource::WindowsRegistry,
        );
        assert!(keys.contains("notion"));
    }

    #[test]
    fn protects_critical_and_vendor_folders_from_orphan_detection() {
        assert!(is_protected_orphan_folder("microsoft"));
        assert!(is_protected_orphan_folder("windows"));
        assert!(is_protected_orphan_folder("crashdumps"));
        assert!(is_protected_orphan_folder("pnpmstore"));
        assert!(is_protected_orphan_folder("cleandesk"));
        assert!(is_protected_orphan_folder("comcleandeskdesktop"));
        assert!(!is_protected_orphan_folder("olduninstalledappxyz"));
    }

    #[test]
    fn rejects_shared_roots_as_install_dirs() {
        assert!(!is_safe_app_install_dir(Path::new(r"C:\Program Files")));
        assert!(!is_safe_app_install_dir(Path::new(r"C:\Program Files (x86)")));
        assert!(!is_safe_app_install_dir(Path::new(r"C:\Windows")));
        assert!(!is_safe_app_install_dir(Path::new("/Applications")));
    }

    #[test]
    fn measures_temp_dir_and_finds_leftover_install_dir() {
        let temp = TempDir::new().unwrap();
        let app_dir = temp.path().join("FakeAppCleanDeskTest");
        fs::create_dir_all(&app_dir).unwrap();
        fs::write(app_dir.join("payload.bin"), vec![7u8; 4096]).unwrap();

        let leftovers = scan_app_leftovers_impl(
            "FakeAppCleanDeskTest",
            Some("Test Vendor"),
            Some(app_dir.to_string_lossy().as_ref()),
            &[],
        );
        assert_eq!(leftovers.len(), 1);
        assert_eq!(leftovers[0].size_bytes, 4096);
        assert_eq!(leftovers[0].location_label, "Install Folder");
    }
}
