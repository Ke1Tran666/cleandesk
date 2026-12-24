use crate::config::AppConfig;
use crate::model::{DiskInfo, ProgressEvent, ScanItem, ScanSummary};
use crate::rules::{collect_candidates, RuleCandidate};
use crate::safety::{is_protected_path, is_reparse_or_symlink, NormalizedWhitelist};
use jwalk::{Parallelism, WalkDir};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant, SystemTime};
use sysinfo::{DiskKind, Disks};

const PROGRESS_THROTTLE_MS: u64 = 80;

/// Builds a small, temporary Rayon thread pool (2..=4 threads, 512 KB stacks)
/// that exits and frees all worker stacks/arenas as soon as the scan completes.
pub(crate) fn build_scoped_pool() -> Option<Arc<rayon::ThreadPool>> {
    let threads = std::thread::available_parallelism()
        .map(|n| n.get())
        .unwrap_or(2)
        .clamp(2, 4);
    rayon::ThreadPoolBuilder::new()
        .num_threads(threads)
        .stack_size(512 * 1024)
        .thread_name(|idx| format!("cd-scan-{idx}"))
        .build()
        .ok()
        .map(Arc::new)
}

pub(crate) fn walk_parallelism(pool: &Option<Arc<rayon::ThreadPool>>) -> Parallelism {
    match pool {
        Some(p) => Parallelism::RayonExistingPool {
            pool: Arc::clone(p),
            busy_timeout: None,
        },
        None => Parallelism::Serial,
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanScope {
    All,
    Smart,
    DevAi,
}

#[derive(Debug, Default)]
pub struct DirStats {
    pub size_bytes: u64,
    pub file_count: u64,
    pub skipped_entries: u64,
    pub last_modified_days: Option<u64>,
}

fn system_time_to_age_days(modified: SystemTime) -> u64 {
    SystemTime::now()
        .duration_since(modified)
        .unwrap_or(Duration::ZERO)
        .as_secs()
        / 86_400
}

/// Computes size, file count, and most recent modification age of a file or directory
/// without ever descending into symbolic links or NTFS junctions.
pub fn compute_path_stats(path: &Path, cancel: &AtomicBool) -> DirStats {
    compute_path_stats_with_pool(path, cancel, &None)
}

fn compute_path_stats_with_pool(
    path: &Path,
    cancel: &AtomicBool,
    pool: &Option<Arc<rayon::ThreadPool>>,
) -> DirStats {
    let mut stats = DirStats::default();
    if cancel.load(Ordering::Relaxed) || is_reparse_or_symlink(path) {
        return stats;
    }

    let Ok(root_meta) = fs::symlink_metadata(path) else {
        stats.skipped_entries += 1;
        return stats;
    };

    if root_meta.is_file() {
        stats.size_bytes = root_meta.len();
        stats.file_count = 1;
        if let Ok(mtime) = root_meta.modified() {
            stats.last_modified_days = Some(system_time_to_age_days(mtime));
        }
        return stats;
    }

    let mut newest_mtime: Option<SystemTime> = root_meta.modified().ok();

    let walker = WalkDir::new(path)
        .parallelism(walk_parallelism(pool))
        .follow_links(false)
        .skip_hidden(false)
        .process_read_dir(|_depth, _path, _state, children| {
            for entry in children.iter_mut().flatten() {
                if entry.file_type.is_symlink() || is_reparse_or_symlink(&entry.path()) {
                    entry.read_children_path = None;
                }
            }
        });

    for entry in walker {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        match entry {
            Ok(dir_entry) => {
                if dir_entry.file_type.is_symlink() {
                    continue;
                }
                if dir_entry.file_type.is_file() {
                    match dir_entry.metadata() {
                        Ok(meta) => {
                            stats.size_bytes = stats.size_bytes.saturating_add(meta.len());
                            stats.file_count = stats.file_count.saturating_add(1);
                            if let Ok(mtime) = meta.modified() {
                                newest_mtime = match newest_mtime {
                                    Some(prev) if prev >= mtime => Some(prev),
                                    _ => Some(mtime),
                                };
                            }
                        }
                        Err(_) => {
                            stats.skipped_entries = stats.skipped_entries.saturating_add(1);
                        }
                    }
                }
            }
            Err(_) => {
                stats.skipped_entries = stats.skipped_entries.saturating_add(1);
            }
        }
    }

    stats.last_modified_days = newest_mtime.map(system_time_to_age_days);
    stats
}

pub fn run_scan<F>(
    scope: ScanScope,
    config: &AppConfig,
    cancel: &AtomicBool,
    on_progress: F,
) -> ScanSummary
where
    F: Fn(ProgressEvent),
{
    let start = Instant::now();
    let pool = build_scoped_pool();
    let whitelist = NormalizedWhitelist::new(&config.whitelist_paths);
    let candidates: Vec<RuleCandidate> = collect_candidates(scope, config, cancel);

    let total_candidates = candidates.len().max(1);
    let mut items = Vec::new();
    let total_size = AtomicU64::new(0);
    let mut total_files = 0u64;
    let mut skipped_entries = 0u64;
    let mut last_emit = Instant::now() - Duration::from_millis(PROGRESS_THROTTLE_MS);

    for (idx, candidate) in candidates.into_iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }

        let percent = (((idx + 1) * 100) / total_candidates).min(99) as u8;
        if last_emit.elapsed().as_millis() as u64 >= PROGRESS_THROTTLE_MS {
            last_emit = Instant::now();
            on_progress(ProgressEvent {
                phase: "scanning".to_string(),
                current_rule: candidate.name.clone(),
                current_path: candidate.path.to_string_lossy().to_string(),
                scanned_items: items.len(),
                total_items: None,
                found_bytes: total_size.load(Ordering::Relaxed),
                percent,
            });
        }

        if is_reparse_or_symlink(&candidate.path)
            || is_protected_path(&candidate.path)
            || whitelist.blocks_target(&candidate.path)
        {
            continue;
        }

        let stats = compute_path_stats_with_pool(&candidate.path, cancel, &pool);
        skipped_entries = skipped_entries.saturating_add(stats.skipped_entries);

        if stats.size_bytes == 0 && stats.file_count == 0 {
            continue;
        }

        if let Some(min_age) = candidate.min_age_days {
            if let Some(age) = stats.last_modified_days {
                if age < min_age {
                    continue;
                }
            }
        }

        let current_total = total_size.fetch_add(stats.size_bytes, Ordering::Relaxed) + stats.size_bytes;
        total_files = total_files.saturating_add(stats.file_count);

        let path_str = candidate.path.to_string_lossy().to_string();
        items.push(ScanItem {
            id: format!("{}::{}", candidate.rule_id, path_str),
            rule_id: candidate.rule_id,
            name: candidate.name,
            description: candidate.description,
            category: candidate.category,
            risk: candidate.risk,
            path: path_str,
            size_bytes: stats.size_bytes,
            file_count: stats.file_count,
            last_modified_days: stats.last_modified_days,
            default_selected: candidate.default_selected,
            contents_only: candidate.contents_only,
            notes: candidate.notes,
        });

        if last_emit.elapsed().as_millis() as u64 >= PROGRESS_THROTTLE_MS {
            last_emit = Instant::now();
            on_progress(ProgressEvent {
                phase: "scanning".to_string(),
                current_rule: items.last().map(|i| i.name.clone()).unwrap_or_default(),
                current_path: items.last().map(|i| i.path.clone()).unwrap_or_default(),
                scanned_items: items.len(),
                total_items: None,
                found_bytes: current_total,
                percent,
            });
        }
    }

    drop(pool);
    items.sort_by_key(|b| std::cmp::Reverse(b.size_bytes));
    items.shrink_to_fit();

    let final_total = total_size.load(Ordering::Relaxed);
    on_progress(ProgressEvent {
        phase: "done".to_string(),
        current_rule: String::new(),
        current_path: String::new(),
        scanned_items: items.len(),
        total_items: None,
        found_bytes: final_total,
        percent: 100,
    });

    ScanSummary {
        items,
        total_size_bytes: final_total,
        total_files,
        skipped_entries,
        duration_ms: start.elapsed().as_millis() as u64,
        cancelled: cancel.load(Ordering::Relaxed),
    }
}

pub fn list_disks() -> Vec<DiskInfo> {
    let disks = Disks::new_with_refreshed_list();
    let mut result = Vec::new();
    for disk in disks.list() {
        let total = disk.total_space();
        if total == 0 {
            continue;
        }
        let available = disk.available_space();
        let kind = match disk.kind() {
            DiskKind::SSD => "SSD".to_string(),
            DiskKind::HDD => "HDD".to_string(),
            DiskKind::Unknown(_) => "Disk".to_string(),
        };
        result.push(DiskInfo {
            name: disk.name().to_string_lossy().to_string(),
            mount_point: disk.mount_point().to_string_lossy().to_string(),
            file_system: disk.file_system().to_string_lossy().to_string(),
            kind,
            total_bytes: total,
            available_bytes: available,
            used_bytes: total.saturating_sub(available),
            is_removable: disk.is_removable(),
        });
    }
    result
}
