use crate::config::AppConfig;
use crate::model::{DuplicateFile, DuplicateGroup, DuplicateScanSummary, ProgressEvent};
use crate::safety::{is_inside_whitelist, is_protected_path, is_reparse_or_symlink};
use jwalk::WalkDir;
use rayon::prelude::*;
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::time::{Instant, UNIX_EPOCH};

const PARTIAL_CHUNK_BYTES: usize = 4096;
const FULL_HASH_BUF_BYTES: usize = 65_536;

type PartialKey = (u64, [u8; 32]);

#[derive(Debug, Clone)]
struct FileEntryMeta {
    path: PathBuf,
    size_bytes: u64,
    modified_timestamp: Option<i64>,
}

fn is_ignored_dir_name(name: &str) -> bool {
    matches!(
        name,
        ".git" | ".hg" | ".svn" | ".ssh" | ".gnupg" | "$RECYCLE.BIN" | "System Volume Information"
    )
}

/// Computes a fast partial BLAKE3 hash over the first 4 KB + last 4 KB of a file
/// (or the entire file if size <= 8 KB).
fn compute_partial_hash(path: &Path, size_bytes: u64) -> Result<[u8; 32], std::io::Error> {
    let mut file = File::open(path)?;
    let mut hasher = blake3::Hasher::new();

    if size_bytes <= (PARTIAL_CHUNK_BYTES * 2) as u64 {
        let mut buf = Vec::with_capacity(size_bytes as usize);
        file.read_to_end(&mut buf)?;
        hasher.update(&buf);
    } else {
        let mut head = [0u8; PARTIAL_CHUNK_BYTES];
        file.read_exact(&mut head)?;
        hasher.update(&head);

        file.seek(SeekFrom::End(-(PARTIAL_CHUNK_BYTES as i64)))?;
        let mut tail = [0u8; PARTIAL_CHUNK_BYTES];
        file.read_exact(&mut tail)?;
        hasher.update(&tail);
    }

    Ok(*hasher.finalize().as_bytes())
}

/// Computes the full-file streaming BLAKE3 hash in 64 KB chunks.
fn compute_full_hash(path: &Path, cancel: &AtomicBool) -> Result<Option<String>, std::io::Error> {
    let mut file = File::open(path)?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = [0u8; FULL_HASH_BUF_BYTES];

    loop {
        if cancel.load(Ordering::Relaxed) {
            return Ok(None);
        }
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }

    Ok(Some(hasher.finalize().to_hex().to_string()))
}

/// 3-Stage Duplicate File Finder:
/// 1. Group files by exact byte size (skipping 0-byte, symlinks, protected, and whitelisted paths)
/// 2. Compute 8 KB partial BLAKE3 hash (4 KB head + 4 KB tail) in parallel to prune non-matches
/// 3. Compute full-file streaming BLAKE3 hash in parallel for remaining candidates
pub fn run_duplicate_scan<F>(
    roots: &[String],
    min_size_bytes: u64,
    config: &AppConfig,
    cancel: &AtomicBool,
    on_progress: F,
) -> DuplicateScanSummary
where
    F: Fn(ProgressEvent) + Sync,
{
    let start = Instant::now();
    let effective_min = min_size_bytes.max(1);
    let mut total_files_scanned = 0u64;
    let mut skipped_entries = 0u64;
    let mut by_size: HashMap<u64, Vec<FileEntryMeta>> = HashMap::new();

    on_progress(ProgressEvent {
        phase: "dup_stage_1".to_string(),
        current_rule: "Stage 1/3: Grouping files by size".to_string(),
        current_path: String::new(),
        scanned_items: 0,
        found_bytes: 0,
        percent: 5,
    });

    // Stage 1: Walk target roots and bucket by exact size
    for root_str in roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let root_path = PathBuf::from(root_str);
        if !root_path.is_dir()
            || is_reparse_or_symlink(&root_path)
            || is_inside_whitelist(&root_path, &config.whitelist_paths)
        {
            continue;
        }

        let whitelist = config.whitelist_paths.clone();
        let walker = WalkDir::new(&root_path)
            .follow_links(false)
            .skip_hidden(false)
            .process_read_dir(move |_depth, _path, _state, children| {
                for entry in children.iter_mut().flatten() {
                    let p = entry.path();
                    let name = entry.file_name.to_string_lossy();
                    if entry.file_type.is_symlink()
                        || is_reparse_or_symlink(&p)
                        || (entry.file_type.is_dir() && is_ignored_dir_name(&name))
                        || is_inside_whitelist(&p, &whitelist)
                    {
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
                    if !dir_entry.file_type.is_file() || dir_entry.file_type.is_symlink() {
                        continue;
                    }
                    let path = dir_entry.path();
                    if is_reparse_or_symlink(&path) || is_protected_path(&path) {
                        continue;
                    }
                    match dir_entry.metadata() {
                        Ok(meta) => {
                            total_files_scanned = total_files_scanned.saturating_add(1);
                            let size = meta.len();
                            if size < effective_min {
                                continue;
                            }
                            let modified_timestamp = meta
                                .modified()
                                .ok()
                                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                                .map(|d| d.as_secs() as i64);

                            by_size.entry(size).or_default().push(FileEntryMeta {
                                path: fs::canonicalize(&path).unwrap_or(path),
                                size_bytes: size,
                                modified_timestamp,
                            });

                            if total_files_scanned.is_multiple_of(500) {
                                on_progress(ProgressEvent {
                                    phase: "dup_stage_1".to_string(),
                                    current_rule: "Stage 1/3: Grouping files by size".to_string(),
                                    current_path: root_str.clone(),
                                    scanned_items: total_files_scanned as usize,
                                    found_bytes: 0,
                                    percent: 25,
                                });
                            }
                        }
                        Err(_) => {
                            skipped_entries = skipped_entries.saturating_add(1);
                        }
                    }
                }
                Err(_) => {
                    skipped_entries = skipped_entries.saturating_add(1);
                }
            }
        }
    }

    // Deduplicate paths within each size bucket (e.g., if overlapping roots were chosen)
    let size_candidates: Vec<FileEntryMeta> = by_size
        .into_values()
        .filter_map(|mut list| {
            list.sort_by(|a, b| a.path.cmp(&b.path));
            list.dedup_by(|a, b| a.path == b.path);
            if list.len() >= 2 {
                Some(list)
            } else {
                None
            }
        })
        .flatten()
        .collect();

    if cancel.load(Ordering::Relaxed) || size_candidates.is_empty() {
        return DuplicateScanSummary {
            groups: Vec::new(),
            total_files_scanned,
            total_duplicate_files: 0,
            total_wasted_bytes: 0,
            skipped_entries,
            duration_ms: start.elapsed().as_millis() as u64,
            cancelled: cancel.load(Ordering::Relaxed),
        };
    }

    // Stage 2: Partial 8 KB BLAKE3 hash in parallel
    let total_stage2 = size_candidates.len().max(1);
    let done_stage2 = AtomicUsize::new(0);
    on_progress(ProgressEvent {
        phase: "dup_stage_2".to_string(),
        current_rule: "Stage 2/3: Fast 8KB partial hashing (BLAKE3)".to_string(),
        current_path: String::new(),
        scanned_items: total_files_scanned as usize,
        found_bytes: 0,
        percent: 35,
    });

    let partial_hashed: Vec<Option<(PartialKey, FileEntryMeta)>> = size_candidates
        .into_par_iter()
        .map(|meta| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let res = compute_partial_hash(&meta.path, meta.size_bytes)
                .ok()
                .map(|h| ((meta.size_bytes, h), meta));
            let n = done_stage2.fetch_add(1, Ordering::Relaxed) + 1;
            if n.is_multiple_of(64) || n == total_stage2 {
                let pct = 35 + ((n * 25) / total_stage2).min(25) as u8;
                on_progress(ProgressEvent {
                    phase: "dup_stage_2".to_string(),
                    current_rule: "Stage 2/3: Fast 8KB partial hashing (BLAKE3)".to_string(),
                    current_path: String::new(),
                    scanned_items: total_files_scanned as usize,
                    found_bytes: 0,
                    percent: pct,
                });
            }
            res
        })
        .collect();

    let mut by_partial: HashMap<PartialKey, Vec<FileEntryMeta>> = HashMap::new();
    for item in partial_hashed {
        match item {
            Some((key, meta)) => by_partial.entry(key).or_default().push(meta),
            None => skipped_entries = skipped_entries.saturating_add(1),
        }
    }

    let full_candidates: Vec<FileEntryMeta> = by_partial
        .into_values()
        .filter(|list| list.len() >= 2)
        .flatten()
        .collect();

    if cancel.load(Ordering::Relaxed) || full_candidates.is_empty() {
        return DuplicateScanSummary {
            groups: Vec::new(),
            total_files_scanned,
            total_duplicate_files: 0,
            total_wasted_bytes: 0,
            skipped_entries,
            duration_ms: start.elapsed().as_millis() as u64,
            cancelled: cancel.load(Ordering::Relaxed),
        };
    }

    // Stage 3: Full-file streaming BLAKE3 hash in parallel
    let total_stage3 = full_candidates.len().max(1);
    let done_stage3 = AtomicUsize::new(0);
    on_progress(ProgressEvent {
        phase: "dup_stage_3".to_string(),
        current_rule: "Stage 3/3: Full-file verification (BLAKE3)".to_string(),
        current_path: String::new(),
        scanned_items: total_files_scanned as usize,
        found_bytes: 0,
        percent: 65,
    });

    let full_hashed: Vec<Option<(String, FileEntryMeta)>> = full_candidates
        .into_par_iter()
        .map(|meta| {
            if cancel.load(Ordering::Relaxed) {
                return None;
            }
            let res = match compute_full_hash(&meta.path, cancel) {
                Ok(Some(hash)) => Some((hash, meta)),
                _ => None,
            };
            let n = done_stage3.fetch_add(1, Ordering::Relaxed) + 1;
            if n.is_multiple_of(16) || n == total_stage3 {
                let pct = 65 + ((n * 33) / total_stage3).min(33) as u8;
                on_progress(ProgressEvent {
                    phase: "dup_stage_3".to_string(),
                    current_rule: "Stage 3/3: Full-file verification (BLAKE3)".to_string(),
                    current_path: String::new(),
                    scanned_items: total_files_scanned as usize,
                    found_bytes: 0,
                    percent: pct,
                });
            }
            res
        })
        .collect();

    let mut by_full: HashMap<String, Vec<FileEntryMeta>> = HashMap::new();
    for item in full_hashed.into_iter().flatten() {
        by_full.entry(item.0).or_default().push(item.1);
    }

    let mut groups = Vec::new();
    let mut total_duplicate_files = 0u64;
    let mut total_wasted_bytes = 0u64;

    for (hash, mut list) in by_full {
        if list.len() < 2 {
            continue;
        }
        // Recommend keeping the oldest copy (or shortest path on tie)
        list.sort_by(|a, b| {
            let ta = a.modified_timestamp.unwrap_or(i64::MAX);
            let tb = b.modified_timestamp.unwrap_or(i64::MAX);
            ta.cmp(&tb)
                .then_with(|| a.path.as_os_str().len().cmp(&b.path.as_os_str().len()))
                .then_with(|| a.path.cmp(&b.path))
        });

        let size_bytes = list[0].size_bytes;
        let dup_count = (list.len() - 1) as u64;
        let wasted_bytes = size_bytes.saturating_mul(dup_count);
        total_duplicate_files = total_duplicate_files.saturating_add(dup_count);
        total_wasted_bytes = total_wasted_bytes.saturating_add(wasted_bytes);

        let files: Vec<DuplicateFile> = list
            .into_iter()
            .enumerate()
            .map(|(idx, meta)| {
                let raw_path = meta.path.to_string_lossy().to_string();
                let clean_path = raw_path
                    .strip_prefix(r"\\?\")
                    .unwrap_or(&raw_path)
                    .to_string();
                let clean_pb = PathBuf::from(&clean_path);
                let file_name = clean_pb
                    .file_name()
                    .map(|s| s.to_string_lossy().to_string())
                    .unwrap_or_else(|| clean_path.clone());
                let parent_dir = clean_pb
                    .parent()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();

                DuplicateFile {
                    path: clean_path,
                    file_name,
                    parent_dir,
                    size_bytes: meta.size_bytes,
                    modified_timestamp: meta.modified_timestamp,
                    is_recommended_keep: idx == 0,
                }
            })
            .collect();

        groups.push(DuplicateGroup {
            hash,
            size_bytes,
            wasted_bytes,
            files,
        });
    }

    groups.sort_by_key(|g| std::cmp::Reverse(g.wasted_bytes));

    on_progress(ProgressEvent {
        phase: "done".to_string(),
        current_rule: String::new(),
        current_path: String::new(),
        scanned_items: total_files_scanned as usize,
        found_bytes: total_wasted_bytes,
        percent: 100,
    });

    DuplicateScanSummary {
        groups,
        total_files_scanned,
        total_duplicate_files,
        total_wasted_bytes,
        skipped_entries,
        duration_ms: start.elapsed().as_millis() as u64,
        cancelled: cancel.load(Ordering::Relaxed),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn finds_true_duplicates_and_rejects_partial_collisions() {
        let temp = TempDir::new().unwrap();
        let dir_a = temp.path().join("a");
        let dir_b = temp.path().join("b");
        let dir_whitelisted = temp.path().join("protected");
        fs::create_dir_all(&dir_a).unwrap();
        fs::create_dir_all(&dir_b).unwrap();
        fs::create_dir_all(&dir_whitelisted).unwrap();

        // Two identical 20 KB files across folders
        let payload = vec![0x5Au8; 20_000];
        fs::write(dir_a.join("photo.jpg"), &payload).unwrap();
        fs::write(dir_b.join("photo-copy.jpg"), &payload).unwrap();

        // Same head & tail 4KB, different middle bytes (tests Stage 3 full hash!)
        let mut altered = payload.clone();
        altered[10_000] = 0xFF;
        fs::write(dir_b.join("almost-same.jpg"), &altered).unwrap();

        // Copy inside whitelisted folder should be ignored
        fs::write(dir_whitelisted.join("photo-safe.jpg"), &payload).unwrap();

        // Empty files should be ignored
        fs::write(dir_a.join("empty1.txt"), b"").unwrap();
        fs::write(dir_b.join("empty2.txt"), b"").unwrap();

        let config = AppConfig {
            whitelist_paths: vec![dir_whitelisted.to_string_lossy().to_string()],
            ..AppConfig::default()
        };
        let cancel = AtomicBool::new(false);
        let roots = vec![temp.path().to_string_lossy().to_string()];

        let summary = run_duplicate_scan(&roots, 1024, &config, &cancel, |_| {});

        assert_eq!(summary.groups.len(), 1);
        assert_eq!(summary.groups[0].files.len(), 2);
        assert_eq!(summary.total_duplicate_files, 1);
        assert_eq!(summary.total_wasted_bytes, 20_000);
        assert_eq!(
            summary.groups[0]
                .files
                .iter()
                .filter(|f| f.is_recommended_keep)
                .count(),
            1
        );
    }
}
