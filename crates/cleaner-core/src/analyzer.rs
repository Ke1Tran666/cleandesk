use crate::model::{
    ExtensionStat, LargeFileEntry, ProgressEvent, StorageAnalysisSummary, StorageNode,
};
use crate::safety::is_reparse_or_symlink;
use crate::scanner::{build_scoped_pool, walk_parallelism};
use jwalk::WalkDir;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant, SystemTime};

const MAX_TREE_DEPTH: usize = 4;
const MAX_CHILDREN_PER_NODE: usize = 30;
const MAX_LARGE_FILES: usize = 500;
const MAX_ALL_FILES_RETURNED: usize = 2_000;
const MAX_STALE_FILES: usize = 100;
const STALE_MIN_BYTES: u64 = 10 * 1024 * 1024; // 10 MB
const PROGRESS_THROTTLE_MS: u64 = 80;

#[derive(Default)]
struct DirAggregate {
    size_bytes: u64,
    file_count: u64,
    dir_count: u64,
    child_dirs: Vec<PathBuf>,
    direct_files: Vec<(PathBuf, u64)>,
}

fn clean_display_path(path: &Path) -> String {
    let raw = path.to_string_lossy().to_string();
    raw.strip_prefix(r"\\?\").unwrap_or(&raw).to_string()
}

fn display_name(path: &Path) -> String {
    path.file_name()
        .map(|s| s.to_string_lossy().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| clean_display_path(path))
}

fn age_days_from_system_time(mtime: SystemTime) -> u64 {
    SystemTime::now()
        .duration_since(mtime)
        .unwrap_or(Duration::ZERO)
        .as_secs()
        / 86_400
}

fn is_virtual_system_dir(name: &str) -> bool {
    matches!(
        name,
        "$RECYCLE.BIN"
            | "System Volume Information"
            | "proc"
            | "sys"
            | "dev"
            | "run"
            | "Volumes"
            | "snap"
    )
}

fn normalize_extension(path: &Path) -> String {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e.to_lowercase()))
        .filter(|e| e.len() <= 16)
        .unwrap_or_else(|| "(no ext)".to_string())
}

fn build_tree_node(
    dir_path: &Path,
    depth: usize,
    parent_total: u64,
    aggs: &HashMap<PathBuf, DirAggregate>,
) -> StorageNode {
    let agg = aggs.get(dir_path);
    let size_bytes = agg.map(|a| a.size_bytes).unwrap_or(0);
    let file_count = agg.map(|a| a.file_count).unwrap_or(0);
    let dir_count = agg.map(|a| a.dir_count).unwrap_or(0);
    let percentage = if parent_total > 0 {
        (size_bytes as f64 / parent_total as f64) * 100.0
    } else {
        100.0
    };

    let mut children = Vec::new();
    if depth < MAX_TREE_DEPTH {
        if let Some(a) = agg {
            // Child directories
            for child_dir in &a.child_dirs {
                let child_node = build_tree_node(child_dir, depth + 1, size_bytes, aggs);
                if child_node.size_bytes > 0 || child_node.file_count > 0 {
                    children.push(child_node);
                }
            }
            // Direct files in this folder
            for (file_path, fsize) in &a.direct_files {
                if *fsize == 0 {
                    continue;
                }
                let pct = if size_bytes > 0 {
                    (*fsize as f64 / size_bytes as f64) * 100.0
                } else {
                    0.0
                };
                children.push(StorageNode {
                    name: display_name(file_path),
                    path: clean_display_path(file_path),
                    size_bytes: *fsize,
                    file_count: 1,
                    dir_count: 0,
                    is_dir: false,
                    is_virtual_other: false,
                    percentage: pct,
                    children: Vec::new(),
                });
            }
        }
    }

    children.sort_by_key(|c| std::cmp::Reverse(c.size_bytes));

    if children.len() > MAX_CHILDREN_PER_NODE {
        let overflow = children.split_off(MAX_CHILDREN_PER_NODE);
        let other_size: u64 = overflow.iter().map(|c| c.size_bytes).sum();
        let other_files: u64 = overflow.iter().map(|c| c.file_count).sum();
        let other_dirs: u64 = overflow
            .iter()
            .map(|c| if c.is_dir { c.dir_count + 1 } else { 0 })
            .sum();
        if other_size > 0 {
            let pct = if size_bytes > 0 {
                (other_size as f64 / size_bytes as f64) * 100.0
            } else {
                0.0
            };
            children.push(StorageNode {
                name: format!("Other ({} items)", overflow.len()),
                path: clean_display_path(dir_path),
                size_bytes: other_size,
                file_count: other_files,
                dir_count: other_dirs,
                is_dir: false,
                is_virtual_other: true,
                percentage: pct,
                children: Vec::new(),
            });
        }
    }

    StorageNode {
        name: display_name(dir_path),
        path: clean_display_path(dir_path),
        size_bytes,
        file_count,
        dir_count,
        is_dir: true,
        is_virtual_other: false,
        percentage,
        children,
    }
}

pub fn run_storage_analysis<F>(
    root_str: &str,
    large_file_min_bytes: u64,
    stale_days: u64,
    cancel: &AtomicBool,
    on_progress: F,
) -> Result<StorageAnalysisSummary, String>
where
    F: Fn(ProgressEvent),
{
    let start = Instant::now();
    let input_path = PathBuf::from(root_str);
    if !input_path.is_dir() {
        return Err(format!("Directory does not exist: {root_str}"));
    }

    let root = fs::canonicalize(&input_path).unwrap_or(input_path);
    let root_components_len = root.components().count();

    let mut aggs: HashMap<PathBuf, DirAggregate> = HashMap::new();
    aggs.insert(root.clone(), DirAggregate::default());

    let mut large_files: Vec<LargeFileEntry> = Vec::new();
    let mut total_matching_large_files = 0u64;
    let max_large_cap = if large_file_min_bytes == 0 {
        MAX_ALL_FILES_RETURNED
    } else {
        MAX_LARGE_FILES
    };
    let mut stale_large_files: Vec<LargeFileEntry> = Vec::new();
    let mut ext_stats: HashMap<String, (u64, u64)> = HashMap::new();

    let mut total_size_bytes = 0u64;
    let mut total_files = 0u64;
    let mut total_dirs = 0u64;
    let mut skipped_entries = 0u64;

    on_progress(ProgressEvent {
        phase: "analyzing".to_string(),
        current_rule: display_name(&root),
        current_path: clean_display_path(&root),
        scanned_items: 0,
        total_items: None,
        found_bytes: 0,
        percent: 5,
    });

    let pool = build_scoped_pool();
    let mut last_emit = Instant::now();

    let walker = WalkDir::new(&root)
        .parallelism(walk_parallelism(&pool))
        .follow_links(false)
        .skip_hidden(false)
        .process_read_dir(|depth, _path, _state, children| {
            for entry in children.iter_mut().flatten() {
                let p = entry.path();
                let name = entry.file_name.to_string_lossy();
                if entry.file_type.is_symlink()
                    || is_reparse_or_symlink(&p)
                    || (depth.unwrap_or(usize::MAX) <= 1
                        && entry.file_type.is_dir()
                        && is_virtual_system_dir(&name))
                {
                    entry.read_children_path = None;
                }
            }
        });

    for entry in walker {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let dir_entry = match entry {
            Ok(e) => e,
            Err(_) => {
                skipped_entries = skipped_entries.saturating_add(1);
                continue;
            }
        };

        if dir_entry.depth == 0 || dir_entry.file_type.is_symlink() {
            continue;
        }

        let path = dir_entry.path();
        if is_reparse_or_symlink(&path) {
            continue;
        }

        let rel_depth = path.components().count().saturating_sub(root_components_len);

        if dir_entry.file_type.is_dir() {
            total_dirs = total_dirs.saturating_add(1);
            if rel_depth <= MAX_TREE_DEPTH {
                aggs.entry(path.clone()).or_default();
                if let Some(parent) = path.parent() {
                    if let Some(p_agg) = aggs.get_mut(parent) {
                        p_agg.child_dirs.push(path.clone());
                    }
                }
            }
            // Propagate dir_count up to tracked ancestors
            let mut cur = path.parent();
            while let Some(ancestor) = cur {
                if let Some(a) = aggs.get_mut(ancestor) {
                    a.dir_count = a.dir_count.saturating_add(1);
                }
                if ancestor == root {
                    break;
                }
                cur = ancestor.parent();
            }
            continue;
        }

        if dir_entry.file_type.is_file() {
            match dir_entry.metadata() {
                Ok(meta) => {
                    let size = meta.len();
                    total_files = total_files.saturating_add(1);
                    total_size_bytes = total_size_bytes.saturating_add(size);

                    // Extension breakdown
                    let ext = normalize_extension(&path);
                    let e_entry = ext_stats.entry(ext.clone()).or_insert((0, 0));
                    e_entry.0 = e_entry.0.saturating_add(size);
                    e_entry.1 = e_entry.1.saturating_add(1);

                    // Record direct file if parent is inside tracked tree depth
                    if rel_depth <= MAX_TREE_DEPTH {
                        if let Some(parent) = path.parent() {
                            if let Some(p_agg) = aggs.get_mut(parent) {
                                p_agg.direct_files.push((path.clone(), size));
                                // Periodically prune direct_files to keep memory bounded in huge folders
                                if p_agg.direct_files.len() > MAX_CHILDREN_PER_NODE * 4 {
                                    p_agg.direct_files.sort_by_key(|f| std::cmp::Reverse(f.1));
                                    p_agg.direct_files.truncate(MAX_CHILDREN_PER_NODE * 2);
                                }
                            }
                        }
                    }

                    // Roll up size & file_count to tracked ancestors (up to depth MAX_TREE_DEPTH)
                    let mut cur = path.parent();
                    while let Some(ancestor) = cur {
                        if let Some(a) = aggs.get_mut(ancestor) {
                            a.size_bytes = a.size_bytes.saturating_add(size);
                            a.file_count = a.file_count.saturating_add(1);
                        }
                        if ancestor == root {
                            break;
                        }
                        cur = ancestor.parent();
                    }

                    // Large & Stale file tracking
                    let qualifies_large = size >= large_file_min_bytes;
                    let qualifies_stale_size = size >= STALE_MIN_BYTES;
                    if qualifies_large || qualifies_stale_size {
                        let age_days = meta.modified().ok().map(age_days_from_system_time);
                        let clean_p = clean_display_path(&path);
                        let parent_str = path
                            .parent()
                            .map(clean_display_path)
                            .unwrap_or_default();
                        let fname = display_name(&path);

                        if qualifies_large {
                            total_matching_large_files = total_matching_large_files.saturating_add(1);
                            large_files.push(LargeFileEntry {
                                name: fname.clone(),
                                path: clean_p.clone(),
                                parent_dir: parent_str.clone(),
                                size_bytes: size,
                                extension: ext.clone(),
                                last_modified_days: age_days,
                            });
                            if large_files.len() > max_large_cap + 256 {
                                large_files.sort_by_key(|f| std::cmp::Reverse(f.size_bytes));
                                large_files.truncate(max_large_cap);
                            }
                        }

                        if qualifies_stale_size {
                            if let Some(age) = age_days {
                                if age >= stale_days {
                                    stale_large_files.push(LargeFileEntry {
                                        name: fname,
                                        path: clean_p,
                                        parent_dir: parent_str,
                                        size_bytes: size,
                                        extension: ext,
                                        last_modified_days: Some(age),
                                    });
                                    if stale_large_files.len() > MAX_STALE_FILES * 3 {
                                        stale_large_files
                                            .sort_by_key(|f| std::cmp::Reverse(f.size_bytes));
                                        stale_large_files.truncate(MAX_STALE_FILES);
                                    }
                                }
                            }
                        }
                    }

                    if total_files.is_multiple_of(800)
                        && last_emit.elapsed().as_millis() as u64 >= PROGRESS_THROTTLE_MS
                    {
                        last_emit = Instant::now();
                        on_progress(ProgressEvent {
                            phase: "analyzing".to_string(),
                            current_rule: display_name(&root),
                            current_path: clean_display_path(&path),
                            scanned_items: total_files as usize,
                            total_items: None,
                            found_bytes: total_size_bytes,
                            percent: 55,
                        });
                    }
                }
                Err(_) => {
                    skipped_entries = skipped_entries.saturating_add(1);
                }
            }
        }
    }

    drop(pool);

    large_files.sort_by_key(|f| std::cmp::Reverse(f.size_bytes));
    large_files.truncate(max_large_cap);
    large_files.shrink_to_fit();

    stale_large_files.sort_by_key(|f| std::cmp::Reverse(f.size_bytes));
    stale_large_files.truncate(MAX_STALE_FILES);
    stale_large_files.shrink_to_fit();

    let mut top_extensions: Vec<ExtensionStat> = ext_stats
        .into_iter()
        .map(|(extension, (size_bytes, file_count))| ExtensionStat {
            extension,
            size_bytes,
            file_count,
        })
        .collect();
    top_extensions.sort_by_key(|e| std::cmp::Reverse(e.size_bytes));
    top_extensions.truncate(10);
    top_extensions.shrink_to_fit();

    let root_node = build_tree_node(&root, 0, total_size_bytes, &aggs);
    drop(aggs);

    on_progress(ProgressEvent {
        phase: "done".to_string(),
        current_rule: String::new(),
        current_path: String::new(),
        scanned_items: total_files as usize,
        total_items: None,
        found_bytes: total_size_bytes,
        percent: 100,
    });

    Ok(StorageAnalysisSummary {
        root: root_node,
        large_files,
        total_matching_large_files,
        stale_large_files,
        top_extensions,
        total_size_bytes,
        total_files,
        total_dirs,
        skipped_entries,
        duration_ms: start.elapsed().as_millis() as u64,
        cancelled: cancel.load(Ordering::Relaxed),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn builds_accurate_storage_tree_and_extension_stats() {
        let temp = TempDir::new().unwrap();
        let media = temp.path().join("media");
        let docs = temp.path().join("docs");
        fs::create_dir_all(&media).unwrap();
        fs::create_dir_all(&docs).unwrap();

        fs::write(media.join("clip.mp4"), vec![1u8; 60_000]).unwrap();
        fs::write(media.join("thumb.jpg"), vec![2u8; 5_000]).unwrap();
        fs::write(docs.join("report.pdf"), vec![3u8; 25_000]).unwrap();

        let cancel = AtomicBool::new(false);
        let summary = run_storage_analysis(
            &temp.path().to_string_lossy(),
            20_000,
            90,
            &cancel,
            |_| {},
        )
        .unwrap();

        assert_eq!(summary.total_size_bytes, 90_000);
        assert_eq!(summary.total_files, 3);
        assert_eq!(summary.root.children.len(), 2);
        // Heaviest folder ("media", 65 KB) must come first
        assert_eq!(summary.root.children[0].name, "media");
        assert_eq!(summary.root.children[0].size_bytes, 65_000);
        // Large files >= 20 KB: clip.mp4 (60 KB) and report.pdf (25 KB)
        assert_eq!(summary.large_files.len(), 2);
        assert_eq!(summary.large_files[0].name, "clip.mp4");
        // Top extension must be .mp4
        assert_eq!(summary.top_extensions[0].extension, ".mp4");
        assert_eq!(summary.total_matching_large_files, 2);

        // No-limit mode (0 bytes) must include ALL files including 0-byte files
        fs::write(docs.join("empty.txt"), b"").unwrap();
        let all_summary = run_storage_analysis(
            &temp.path().to_string_lossy(),
            0,
            90,
            &cancel,
            |_| {},
        )
        .unwrap();
        assert_eq!(all_summary.large_files.len(), 4);
        assert_eq!(all_summary.total_matching_large_files, 4);
    }
}
