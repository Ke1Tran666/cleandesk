use crate::config::audit_log_path;
use crate::model::{
    AuditEntry, CleanItemOutcome, CleanReport, CleanTargetRequest, DeleteMode, ProgressEvent,
};
use crate::scanner::build_scoped_pool;
use chrono::Utc;
use directories::BaseDirs;
use rayon::prelude::*;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use thiserror::Error;

const CLEAN_PROGRESS_THROTTLE_MS: u64 = 75;
const TRASH_BATCH_SIZE: usize = 64;

#[derive(Debug, Error)]
pub enum SafetyError {
    #[error("Path does not exist: {0}")]
    NotFound(String),
    #[error("Refused to operate on symbolic link or NTFS junction: {0}")]
    SymlinkOrJunction(String),
    #[error("Refused to delete protected system or sensitive path: {0}")]
    ProtectedPath(String),
    #[error("Path is protected by user whitelist: {0}")]
    Whitelisted(String),
    #[error("Failed to canonicalize path {path}: {reason}")]
    CanonicalizeFailed { path: String, reason: String },
}

/// Checks whether a path is a symbolic link or (on Windows) an NTFS junction / reparse point.
pub fn is_reparse_or_symlink(path: &Path) -> bool {
    let Ok(meta) = fs::symlink_metadata(path) else {
        return false;
    };
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::fs::MetadataExt;
        const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x0400;
        meta.file_type().is_symlink()
            || (meta.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT) != 0
    }
    #[cfg(not(target_os = "windows"))]
    {
        meta.file_type().is_symlink()
    }
}

fn normalize_for_compare(path: &Path) -> String {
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

fn is_path_same_or_child(candidate: &str, base: &str) -> bool {
    if candidate == base {
        return true;
    }
    if base.ends_with('/') {
        candidate.starts_with(base)
    } else {
        candidate.starts_with(&format!("{base}/"))
    }
}

fn cached_home_norm() -> Option<&'static str> {
    static HOME_NORM: OnceLock<Option<String>> = OnceLock::new();
    HOME_NORM
        .get_or_init(|| {
            BaseDirs::new().map(|base| {
                let home_canon = fs::canonicalize(base.home_dir())
                    .unwrap_or_else(|_| base.home_dir().to_path_buf());
                normalize_for_compare(&home_canon)
            })
        })
        .as_deref()
}

/// Pre-normalized whitelist entries for fast O(N) path checks without repeated canonicalization.
#[derive(Debug, Clone, Default)]
pub struct NormalizedWhitelist {
    entries: Vec<String>,
}

impl NormalizedWhitelist {
    pub fn new(whitelist: &[String]) -> Self {
        let entries = whitelist
            .iter()
            .filter_map(|raw| {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    return None;
                }
                let w_path = PathBuf::from(trimmed);
                let w_canon = fs::canonicalize(&w_path).unwrap_or(w_path);
                Some(normalize_for_compare(&w_canon))
            })
            .collect();
        Self { entries }
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Fast check during directory walking: avoids canonicalizing `path` when whitelist is empty.
    pub fn is_inside(&self, path: &Path) -> bool {
        if self.entries.is_empty() {
            return false;
        }
        let target_norm = normalize_for_compare(path);
        if self
            .entries
            .iter()
            .any(|w| is_path_same_or_child(&target_norm, w))
        {
            return true;
        }
        if let Ok(canon) = fs::canonicalize(path) {
            let canon_norm = normalize_for_compare(&canon);
            if canon_norm != target_norm {
                return self
                    .entries
                    .iter()
                    .any(|w| is_path_same_or_child(&canon_norm, w));
            }
        }
        false
    }

    /// Checks if `path` is whitelisted OR is an ancestor of a whitelisted path.
    pub fn blocks_target(&self, path: &Path) -> bool {
        if self.entries.is_empty() {
            return false;
        }
        let target_canon = fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf());
        let target_norm = normalize_for_compare(&target_canon);
        self.entries.iter().any(|w| {
            is_path_same_or_child(&target_norm, w) || is_path_same_or_child(w, &target_norm)
        })
    }
}

/// Hardcoded OS-level and sensitive directory blocklist.
pub fn is_protected_path(path: &Path) -> bool {
    let norm = normalize_for_compare(path);

    // Block filesystem roots
    if norm.is_empty() || norm == "/" || (norm.len() <= 3 && norm.ends_with(":/")) || norm.ends_with(':') {
        return true;
    }

    // Block user's home directory itself or any ancestor of home directory
    if let Some(home_norm) = cached_home_norm() {
        if norm == home_norm || is_path_same_or_child(home_norm, &norm) {
            return true;
        }
        // Block deleting top-level critical user folders as a whole (Desktop, Documents, Pictures, etc.)
        for personal in ["desktop", "documents", "pictures", "music", "videos", "movies"] {
            if norm.len() == home_norm.len() + 1 + personal.len()
                && norm.starts_with(home_norm)
                && norm.as_bytes().get(home_norm.len()) == Some(&b'/')
                && &norm[home_norm.len() + 1..] == personal
            {
                return true;
            }
        }
    }

    // Block sensitive final components anywhere on disk
    if is_sensitive_component(path) {
        return true;
    }

    // Block OS critical directories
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
                "boot",
                "users",
            ];
            for root in protected_roots {
                if rel == root {
                    return true;
                }
                if root != "users" && root != "programdata" && is_path_same_or_child(rel, root) {
                    return true;
                }
            }
        }
    }

    #[cfg(target_os = "macos")]
    {
        let protected_roots = [
            "/system",
            "/applications",
            "/library",
            "/usr",
            "/bin",
            "/sbin",
            "/etc",
            "/private/etc",
            "/private/var/db",
            "/volumes",
            "/users",
        ];
        for root in protected_roots {
            if norm == root
                || (!matches!(root, "/users" | "/library" | "/volumes")
                    && is_path_same_or_child(&norm, root))
            {
                return true;
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        let protected_roots = [
            "/bin",
            "/boot",
            "/dev",
            "/etc",
            "/lib",
            "/lib64",
            "/proc",
            "/root",
            "/run",
            "/sbin",
            "/sys",
            "/usr",
            "/var",
            "/home",
        ];
        for root in protected_roots {
            if norm == root
                || (!matches!(root, "/home" | "/var") && is_path_same_or_child(&norm, root))
            {
                return true;
            }
        }
    }

    false
}

/// Checks if a path itself is whitelisted or located inside a whitelisted directory.
/// Used during scanning/walking so scanning a parent directory still visits non-whitelisted siblings.
pub fn is_inside_whitelist(path: &Path, whitelist: &[String]) -> bool {
    if whitelist.is_empty() {
        return false;
    }
    NormalizedWhitelist::new(whitelist).is_inside(path)
}

/// Checks if a target path is whitelisted OR is an ancestor of a whitelisted path.
/// Used before deletion so deleting a parent directory can never wipe a whitelisted subfolder.
pub fn is_whitelisted(path: &Path, whitelist: &[String]) -> bool {
    if whitelist.is_empty() {
        return false;
    }
    NormalizedWhitelist::new(whitelist).blocks_target(path)
}

fn is_sensitive_component(path: &Path) -> bool {
    if let Some(Component::Normal(last)) = path.components().next_back() {
        let last_lower = last.to_string_lossy().to_lowercase();
        return matches!(
            last_lower.as_str(),
            ".git" | ".ssh" | ".gnupg" | ".aws" | ".kube" | ".password-store"
        );
    }
    false
}

/// Validates that a path is safe to clean before any deletion occurs.
pub fn validate_target_path(path: &Path, whitelist: &[String]) -> Result<PathBuf, SafetyError> {
    let wl = NormalizedWhitelist::new(whitelist);
    validate_target_path_with_whitelist(path, &wl)
}

fn validate_target_path_with_whitelist(
    path: &Path,
    whitelist: &NormalizedWhitelist,
) -> Result<PathBuf, SafetyError> {
    if fs::symlink_metadata(path).is_err() {
        return Err(SafetyError::NotFound(path.to_string_lossy().to_string()));
    }

    if is_reparse_or_symlink(path) {
        return Err(SafetyError::SymlinkOrJunction(
            path.to_string_lossy().to_string(),
        ));
    }

    let canonical = fs::canonicalize(path).map_err(|e| SafetyError::CanonicalizeFailed {
        path: path.to_string_lossy().to_string(),
        reason: e.to_string(),
    })?;

    if is_protected_path(&canonical) {
        return Err(SafetyError::ProtectedPath(
            canonical.to_string_lossy().to_string(),
        ));
    }

    if whitelist.blocks_target(&canonical) {
        return Err(SafetyError::Whitelisted(
            canonical.to_string_lossy().to_string(),
        ));
    }

    Ok(canonical)
}

/// Thread-safe progress tracker for cleanup operations with throttled IPC updates.
struct CleanProgressTracker<'a, F>
where
    F: Fn(ProgressEvent) + Sync,
{
    phase: &'static str,
    total_files: AtomicU64,
    done_files: AtomicU64,
    freed_bytes: AtomicU64,
    last_emit: Mutex<Instant>,
    on_progress: &'a F,
}

impl<'a, F> CleanProgressTracker<'a, F>
where
    F: Fn(ProgressEvent) + Sync,
{
    fn new(phase: &'static str, total_files: u64, on_progress: &'a F) -> Self {
        Self {
            phase,
            total_files: AtomicU64::new(total_files.max(1)),
            done_files: AtomicU64::new(0),
            freed_bytes: AtomicU64::new(0),
            last_emit: Mutex::new(
                Instant::now() - Duration::from_millis(CLEAN_PROGRESS_THROTTLE_MS),
            ),
            on_progress,
        }
    }

    fn emit_current(&self, rule: &str, path: &str, force: bool) {
        let Ok(mut last) = self.last_emit.lock() else {
            return;
        };
        if !force && last.elapsed().as_millis() < CLEAN_PROGRESS_THROTTLE_MS as u128 {
            return;
        }
        *last = Instant::now();

        let done = self.done_files.load(Ordering::Relaxed);
        let total = self.total_files.load(Ordering::Relaxed).max(done).max(1);
        let freed = self.freed_bytes.load(Ordering::Relaxed);
        let percent = ((done.saturating_mul(100)) / total).min(99) as u8;

        (self.on_progress)(ProgressEvent {
            phase: self.phase.to_string(),
            current_rule: rule.to_string(),
            current_path: path.to_string(),
            scanned_items: done as usize,
            total_items: Some(total as usize),
            found_bytes: freed,
            percent,
        });
    }

    fn record(&self, files: u64, bytes: u64, rule: &str, path: &str, force: bool) {
        let done = if files > 0 {
            self.done_files.fetch_add(files, Ordering::Relaxed) + files
        } else {
            self.done_files.load(Ordering::Relaxed)
        };
        if bytes > 0 {
            self.freed_bytes.fetch_add(bytes, Ordering::Relaxed);
        }
        self.total_files.fetch_max(done, Ordering::Relaxed);
        self.emit_current(rule, path, force);
    }

    fn emit_done(&self) {
        let Ok(mut last) = self.last_emit.lock() else {
            return;
        };
        *last = Instant::now();

        let done = self.done_files.load(Ordering::Relaxed);
        let total = self.total_files.load(Ordering::Relaxed).max(done).max(1);
        let freed = self.freed_bytes.load(Ordering::Relaxed);

        (self.on_progress)(ProgressEvent {
            phase: "done".to_string(),
            current_rule: String::new(),
            current_path: String::new(),
            scanned_items: done as usize,
            total_items: Some(total as usize),
            found_bytes: freed,
            percent: 100,
        });
    }
}

/// Moves a batch of paths to OS Trash in a single shell transaction, falling back to
/// binary splitting only if a locked/in-use entry causes the batch call to fail.
fn trash_delete_batch(paths: &[PathBuf]) -> (usize, Option<String>) {
    if paths.is_empty() {
        return (0, None);
    }
    if trash::delete_all(paths).is_ok() {
        return (paths.len(), None);
    }
    if paths.len() == 1 {
        return match trash::delete(&paths[0]) {
            Ok(()) => (1, None),
            Err(e) => (0, Some(e.to_string())),
        };
    }
    let mid = paths.len() / 2;
    let (ok_l, err_l) = trash_delete_batch(&paths[..mid]);
    let (ok_r, err_r) = trash_delete_batch(&paths[mid..]);
    (ok_l + ok_r, err_r.or(err_l))
}

/// Permanently deletes a file or directory without ever following nested symlinks or NTFS junctions,
/// reporting per-file progress and respecting cancellation.
fn safe_remove_permanent_tracked<F>(
    path: &Path,
    cancel: &AtomicBool,
    rule_name: &str,
    tracker: &CleanProgressTracker<'_, F>,
    files_done: &AtomicU64,
    bytes_done: &AtomicU64,
) -> Result<(), String>
where
    F: Fn(ProgressEvent) + Sync,
{
    if cancel.load(Ordering::Relaxed) {
        return Ok(());
    }

    let meta = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    let is_reparse = is_reparse_or_symlink(path);
    if is_reparse {
        // Remove symlink/junction link itself without descending into its target
        fs::remove_dir(path)
            .or_else(|_| fs::remove_file(path))
            .map_err(|e| e.to_string())?;
        files_done.fetch_add(1, Ordering::Relaxed);
        tracker.record(1, 0, rule_name, &path.to_string_lossy(), false);
        return Ok(());
    }

    if meta.is_file() {
        let len = meta.len();
        fs::remove_file(path).map_err(|e| e.to_string())?;
        files_done.fetch_add(1, Ordering::Relaxed);
        bytes_done.fetch_add(len, Ordering::Relaxed);
        tracker.record(1, len, rule_name, &path.to_string_lossy(), false);
        return Ok(());
    }

    if meta.is_dir() {
        for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
            if cancel.load(Ordering::Relaxed) {
                return Ok(());
            }
            let entry = entry.map_err(|e| e.to_string())?;
            let child = entry.path();
            let ft = entry.file_type().map_err(|e| e.to_string())?;
            if ft.is_symlink() || (ft.is_dir() && is_reparse_or_symlink(&child)) {
                let _ = fs::remove_dir(&child).or_else(|_| fs::remove_file(&child));
                files_done.fetch_add(1, Ordering::Relaxed);
                tracker.record(1, 0, rule_name, &child.to_string_lossy(), false);
            } else if ft.is_dir() {
                safe_remove_permanent_tracked(
                    &child,
                    cancel,
                    rule_name,
                    tracker,
                    files_done,
                    bytes_done,
                )?;
            } else {
                let len = entry.metadata().map(|m| m.len()).unwrap_or(0);
                fs::remove_file(&child).map_err(|e| e.to_string())?;
                files_done.fetch_add(1, Ordering::Relaxed);
                bytes_done.fetch_add(len, Ordering::Relaxed);
                tracker.record(1, len, rule_name, &child.to_string_lossy(), false);
            }
        }
        if !cancel.load(Ordering::Relaxed) {
            fs::remove_dir(path).map_err(|e| e.to_string())?;
        }
    }
    Ok(())
}

/// Permanently deletes a root target directory using a scoped Rayon pool for its top-level entries
/// when it contains many children, then removes the root directory itself.
fn safe_remove_permanent_root<F>(
    path: &Path,
    cancel: &AtomicBool,
    rule_name: &str,
    tracker: &CleanProgressTracker<'_, F>,
    pool: &Option<Arc<rayon::ThreadPool>>,
) -> Result<(u64, u64), String>
where
    F: Fn(ProgressEvent) + Sync,
{
    let files_done = AtomicU64::new(0);
    let bytes_done = AtomicU64::new(0);

    let meta = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_dir() || is_reparse_or_symlink(path) {
        safe_remove_permanent_tracked(
            path,
            cancel,
            rule_name,
            tracker,
            &files_done,
            &bytes_done,
        )?;
        return Ok((
            files_done.load(Ordering::Relaxed),
            bytes_done.load(Ordering::Relaxed),
        ));
    }

    let entries: Vec<PathBuf> = fs::read_dir(path)
        .map_err(|e| e.to_string())?
        .flatten()
        .map(|e| e.path())
        .collect();

    let first_err: Mutex<Option<String>> = Mutex::new(None);
    let run_child = |child: &PathBuf| {
        if cancel.load(Ordering::Relaxed) {
            return;
        }
        if let Err(e) = safe_remove_permanent_tracked(
            child,
            cancel,
            rule_name,
            tracker,
            &files_done,
            &bytes_done,
        ) {
            if let Ok(mut slot) = first_err.lock() {
                if slot.is_none() {
                    *slot = Some(e);
                }
            }
        }
    };

    if entries.len() >= 8 {
        if let Some(p) = pool {
            p.install(|| entries.par_iter().for_each(run_child));
        } else {
            entries.iter().for_each(run_child);
        }
    } else {
        entries.iter().for_each(run_child);
    }

    if let Some(err) = first_err.into_inner().ok().flatten() {
        return Err(err);
    }

    if !cancel.load(Ordering::Relaxed) {
        fs::remove_dir(path).map_err(|e| e.to_string())?;
    }

    Ok((
        files_done.load(Ordering::Relaxed),
        bytes_done.load(Ordering::Relaxed),
    ))
}

struct ChildCandidate {
    path: PathBuf,
    is_dir: bool,
    size_bytes: u64,
}

/// Cleans child entries inside a container directory (e.g., OS Temp) without deleting the
/// container directory itself, using batched OS Trash calls or parallel permanent deletion.
/// Returns `(reported_files, reported_bytes)` already recorded to `tracker`.
#[allow(clippy::too_many_arguments)]
fn clean_directory_contents<F>(
    dir: &Path,
    mode: DeleteMode,
    whitelist: &NormalizedWhitelist,
    cancel: &AtomicBool,
    rule_name: &str,
    est_files: u64,
    est_bytes: u64,
    tracker: &CleanProgressTracker<'_, F>,
    pool: &Option<Arc<rayon::ThreadPool>>,
) -> Result<(u64, u64), String>
where
    F: Fn(ProgressEvent) + Sync,
{
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    let mut children: Vec<ChildCandidate> = Vec::new();
    let mut direct_file_count = 0u64;
    let mut direct_file_bytes = 0u64;
    let mut dir_count = 0u64;

    for entry in entries.flatten() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let child = entry.path();
        if is_reparse_or_symlink(&child) || is_sensitive_component(&child) {
            continue;
        }
        if !whitelist.is_empty() && whitelist.blocks_target(&child) {
            continue;
        }
        let is_dir = entry.file_type().map(|ft| ft.is_dir()).unwrap_or(false);
        let size_bytes = if is_dir {
            dir_count += 1;
            0
        } else {
            direct_file_count += 1;
            let len = entry.metadata().map(|m| m.len()).unwrap_or(0);
            direct_file_bytes = direct_file_bytes.saturating_add(len);
            len
        };
        children.push(ChildCandidate {
            path: child,
            is_dir,
            size_bytes,
        });
    }

    if children.is_empty() {
        return Ok((0, 0));
    }

    match mode {
        DeleteMode::Trash => {
            let rem_files = est_files.saturating_sub(direct_file_count);
            let rem_bytes = est_bytes.saturating_sub(direct_file_bytes);
            let files_per_dir = rem_files.checked_div(dir_count).unwrap_or(1).max(1);
            let bytes_per_dir = rem_bytes.checked_div(dir_count).unwrap_or(0);

            let batch_size = if children.len() <= TRASH_BATCH_SIZE {
                16
            } else {
                TRASH_BATCH_SIZE
            };

            let mut removed_any = false;
            let mut last_err: Option<String> = None;
            let mut reported_files = 0u64;
            let mut reported_bytes = 0u64;

            for chunk in children.chunks(batch_size) {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                let batch_paths: Vec<PathBuf> = chunk.iter().map(|c| c.path.clone()).collect();
                let last_path_str = batch_paths
                    .last()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();

                let (ok_count, err) = trash_delete_batch(&batch_paths);
                if ok_count > 0 {
                    removed_any = true;
                }
                if let Some(e) = err {
                    last_err = Some(e);
                }

                let mut chunk_files = 0u64;
                let mut chunk_bytes = 0u64;
                for c in chunk {
                    if c.is_dir {
                        chunk_files = chunk_files.saturating_add(files_per_dir);
                        chunk_bytes = chunk_bytes.saturating_add(bytes_per_dir);
                    } else {
                        chunk_files = chunk_files.saturating_add(1);
                        chunk_bytes = chunk_bytes.saturating_add(c.size_bytes);
                    }
                }

                reported_files = reported_files.saturating_add(chunk_files);
                reported_bytes = reported_bytes.saturating_add(chunk_bytes);
                tracker.record(chunk_files, chunk_bytes, rule_name, &last_path_str, true);
            }

            if !removed_any && !cancel.load(Ordering::Relaxed) {
                if let Some(err) = last_err {
                    return Err(format!("Some files are in use: {err}"));
                }
            }
            Ok((reported_files, reported_bytes))
        }
        DeleteMode::Permanent => {
            let removed_any = AtomicBool::new(false);
            let last_err: Mutex<Option<String>> = Mutex::new(None);
            let files_done = AtomicU64::new(0);
            let bytes_done = AtomicU64::new(0);

            let run_child = |c: &ChildCandidate| {
                if cancel.load(Ordering::Relaxed) {
                    return;
                }
                match safe_remove_permanent_tracked(
                    &c.path,
                    cancel,
                    rule_name,
                    tracker,
                    &files_done,
                    &bytes_done,
                ) {
                    Ok(()) => {
                        removed_any.store(true, Ordering::Relaxed);
                    }
                    Err(e) => {
                        if let Ok(mut slot) = last_err.lock() {
                            *slot = Some(e);
                        }
                    }
                }
            };

            if children.len() >= 8 {
                if let Some(p) = pool {
                    p.install(|| children.par_iter().for_each(run_child));
                } else {
                    children.iter().for_each(run_child);
                }
            } else {
                children.iter().for_each(run_child);
            }

            if !removed_any.load(Ordering::Relaxed) && !cancel.load(Ordering::Relaxed) {
                if let Some(err) = last_err.into_inner().ok().flatten() {
                    return Err(format!("Some files are in use: {err}"));
                }
            }
            Ok((
                files_done.load(Ordering::Relaxed),
                bytes_done.load(Ordering::Relaxed),
            ))
        }
    }
}

pub(crate) fn append_audit_entry(entry: &AuditEntry) {
    let path = audit_log_path();
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(line) = serde_json::to_string(entry) {
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) {
            let _ = writeln!(file, "{line}");
        }
    }
}

pub fn read_audit_logs(limit: usize) -> Vec<AuditEntry> {
    let path = audit_log_path();
    let Ok(content) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let mut entries: Vec<AuditEntry> = content
        .lines()
        .filter_map(|line| serde_json::from_str::<AuditEntry>(line).ok())
        .collect();
    entries.reverse();
    entries.truncate(limit);
    entries
}

pub fn clean_targets<F>(
    targets: &[CleanTargetRequest],
    mode: DeleteMode,
    dry_run: bool,
    whitelist: &[String],
    cancel: &AtomicBool,
    on_progress: F,
) -> CleanReport
where
    F: Fn(ProgressEvent) + Sync,
{
    let wl = NormalizedWhitelist::new(whitelist);
    let total_files_est: u64 = targets
        .iter()
        .map(|t| t.file_count.max(1))
        .sum::<u64>()
        .max(1);
    let phase = if dry_run { "dry_run" } else { "cleaning" };
    let tracker = CleanProgressTracker::new(phase, total_files_est, &on_progress);

    let pool = if !dry_run && mode == DeleteMode::Permanent {
        build_scoped_pool()
    } else {
        None
    };

    let mut outcomes = Vec::with_capacity(targets.len());
    let mut total_freed_bytes = 0u64;
    let mut succeeded = 0usize;
    let mut failed = 0usize;
    let mut cleaned_paths = Vec::new();

    // Pending batch of single-file Trash targets (e.g. Duplicate Finder) for 10-40x speedup
    let mut trash_single_batch: Vec<(&CleanTargetRequest, PathBuf)> = Vec::new();

    let flush_trash_batch = |batch: &mut Vec<(&CleanTargetRequest, PathBuf)>,
                             outcomes: &mut Vec<CleanItemOutcome>,
                             total_freed_bytes: &mut u64,
                             succeeded: &mut usize,
                             failed: &mut usize,
                             cleaned_paths: &mut Vec<String>| {
        if batch.is_empty() {
            return;
        }
        let paths: Vec<PathBuf> = batch.iter().map(|(_, p)| p.clone()).collect();
        let last_rule = batch.last().map(|(t, _)| t.name.as_str()).unwrap_or("");
        let last_path = batch.last().map(|(t, _)| t.path.as_str()).unwrap_or("");

        if trash::delete_all(&paths).is_ok() {
            let mut batch_files = 0u64;
            let mut batch_bytes = 0u64;
            for (target, _) in batch.iter() {
                *succeeded += 1;
                *total_freed_bytes += target.size_bytes;
                cleaned_paths.push(target.path.clone());
                outcomes.push(CleanItemOutcome {
                    path: target.path.clone(),
                    name: target.name.clone(),
                    freed_bytes: target.size_bytes,
                    success: true,
                    dry_run: false,
                    error: None,
                });
                batch_files += target.file_count.max(1);
                batch_bytes += target.size_bytes;
            }
            tracker.record(batch_files, batch_bytes, last_rule, last_path, true);
        } else {
            // Fall back per-item only for this small batch to report exact per-target errors
            for (target, valid_path) in batch.iter() {
                if cancel.load(Ordering::Relaxed) {
                    break;
                }
                let est_files = target.file_count.max(1);
                match trash::delete(valid_path) {
                    Ok(()) => {
                        *succeeded += 1;
                        *total_freed_bytes += target.size_bytes;
                        cleaned_paths.push(target.path.clone());
                        outcomes.push(CleanItemOutcome {
                            path: target.path.clone(),
                            name: target.name.clone(),
                            freed_bytes: target.size_bytes,
                            success: true,
                            dry_run: false,
                            error: None,
                        });
                        tracker.record(est_files, target.size_bytes, &target.name, &target.path, false);
                    }
                    Err(err) => {
                        *failed += 1;
                        outcomes.push(CleanItemOutcome {
                            path: target.path.clone(),
                            name: target.name.clone(),
                            freed_bytes: 0,
                            success: false,
                            dry_run: false,
                            error: Some(err.to_string()),
                        });
                        tracker.record(est_files, 0, &target.name, &target.path, false);
                    }
                }
            }
            tracker.emit_current(last_rule, last_path, true);
        }
        batch.clear();
    };

    for target in targets {
        if cancel.load(Ordering::Relaxed) {
            break;
        }

        let est_files = target.file_count.max(1);
        let target_path = PathBuf::from(&target.path);

        match validate_target_path_with_whitelist(&target_path, &wl) {
            Err(err) => {
                flush_trash_batch(
                    &mut trash_single_batch,
                    &mut outcomes,
                    &mut total_freed_bytes,
                    &mut succeeded,
                    &mut failed,
                    &mut cleaned_paths,
                );
                failed += 1;
                outcomes.push(CleanItemOutcome {
                    path: target.path.clone(),
                    name: target.name.clone(),
                    freed_bytes: 0,
                    success: false,
                    dry_run,
                    error: Some(err.to_string()),
                });
                tracker.record(est_files, 0, &target.name, &target.path, true);
            }
            Ok(valid_path) => {
                if dry_run {
                    succeeded += 1;
                    total_freed_bytes += target.size_bytes;
                    outcomes.push(CleanItemOutcome {
                        path: target.path.clone(),
                        name: target.name.clone(),
                        freed_bytes: target.size_bytes,
                        success: true,
                        dry_run: true,
                        error: None,
                    });
                    tracker.record(est_files, target.size_bytes, &target.name, &target.path, true);
                    continue;
                }

                // Batch consecutive single-file Trash targets together
                if mode == DeleteMode::Trash && !target.contents_only && valid_path.is_file() {
                    trash_single_batch.push((target, valid_path));
                    if trash_single_batch.len() >= TRASH_BATCH_SIZE {
                        flush_trash_batch(
                            &mut trash_single_batch,
                            &mut outcomes,
                            &mut total_freed_bytes,
                            &mut succeeded,
                            &mut failed,
                            &mut cleaned_paths,
                        );
                    }
                    continue;
                }

                flush_trash_batch(
                    &mut trash_single_batch,
                    &mut outcomes,
                    &mut total_freed_bytes,
                    &mut succeeded,
                    &mut failed,
                    &mut cleaned_paths,
                );

                // Announce start of this target immediately so UI shows the active item
                tracker.emit_current(&target.name, &target.path, true);

                let mut reported_files = 0u64;
                let mut reported_bytes = 0u64;

                let result = if target.contents_only && valid_path.is_dir() {
                    clean_directory_contents(
                        &valid_path,
                        mode,
                        &wl,
                        cancel,
                        &target.name,
                        est_files,
                        target.size_bytes,
                        &tracker,
                        &pool,
                    )
                    .map(|(f, b)| {
                        reported_files = f;
                        reported_bytes = b;
                    })
                } else {
                    match mode {
                        DeleteMode::Trash => trash::delete(&valid_path).map_err(|e| e.to_string()),
                        DeleteMode::Permanent => safe_remove_permanent_root(
                            &valid_path,
                            cancel,
                            &target.name,
                            &tracker,
                            &pool,
                        )
                        .map(|(f, b)| {
                            reported_files = f;
                            reported_bytes = b;
                        }),
                    }
                };

                match result {
                    Ok(()) => {
                        succeeded += 1;
                        total_freed_bytes += target.size_bytes;
                        cleaned_paths.push(target.path.clone());
                        outcomes.push(CleanItemOutcome {
                            path: target.path.clone(),
                            name: target.name.clone(),
                            freed_bytes: target.size_bytes,
                            success: true,
                            dry_run: false,
                            error: None,
                        });
                        if !cancel.load(Ordering::Relaxed) {
                            let rem_files = est_files.saturating_sub(reported_files);
                            let rem_bytes = target.size_bytes.saturating_sub(reported_bytes);
                            tracker.record(rem_files, rem_bytes, &target.name, &target.path, true);
                        }
                    }
                    Err(err) => {
                        failed += 1;
                        outcomes.push(CleanItemOutcome {
                            path: target.path.clone(),
                            name: target.name.clone(),
                            freed_bytes: 0,
                            success: false,
                            dry_run: false,
                            error: Some(err),
                        });
                        let rem_files = est_files.saturating_sub(reported_files);
                        tracker.record(rem_files, 0, &target.name, &target.path, true);
                    }
                }
            }
        }
    }

    flush_trash_batch(
        &mut trash_single_batch,
        &mut outcomes,
        &mut total_freed_bytes,
        &mut succeeded,
        &mut failed,
        &mut cleaned_paths,
    );

    drop(pool);
    tracker.emit_done();

    let timestamp = Utc::now().to_rfc3339();
    if !dry_run && succeeded > 0 {
        append_audit_entry(&AuditEntry {
            timestamp: timestamp.clone(),
            mode,
            total_freed_bytes,
            succeeded,
            failed,
            paths: cleaned_paths,
        });
    }

    CleanReport {
        mode,
        dry_run,
        total_freed_bytes,
        succeeded,
        failed,
        outcomes,
        timestamp,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn blocks_sensitive_directories() {
        let temp = TempDir::new().unwrap();
        let git_dir = temp.path().join(".git");
        let ssh_dir = temp.path().join(".ssh");
        fs::create_dir_all(&git_dir).unwrap();
        fs::create_dir_all(&ssh_dir).unwrap();

        assert!(matches!(
            validate_target_path(&git_dir, &[]),
            Err(SafetyError::ProtectedPath(_))
        ));
        assert!(matches!(
            validate_target_path(&ssh_dir, &[]),
            Err(SafetyError::ProtectedPath(_))
        ));
    }

    #[test]
    fn blocks_home_directory() {
        if let Some(base) = BaseDirs::new() {
            assert!(is_protected_path(base.home_dir()));
        }
    }

    #[test]
    fn blocks_whitelisted_path_and_its_parent() {
        let temp = TempDir::new().unwrap();
        let parent = temp.path().join("workspace");
        let kept = parent.join("important-project");
        let nested = kept.join("node_modules");
        fs::create_dir_all(&nested).unwrap();

        let whitelist = vec![kept.to_string_lossy().to_string()];

        assert!(matches!(
            validate_target_path(&kept, &whitelist),
            Err(SafetyError::Whitelisted(_))
        ));
        assert!(matches!(
            validate_target_path(&nested, &whitelist),
            Err(SafetyError::Whitelisted(_))
        ));
        assert!(matches!(
            validate_target_path(&parent, &whitelist),
            Err(SafetyError::Whitelisted(_))
        ));
    }

    #[test]
    fn dry_run_preserves_target_and_permanent_removes_target() {
        let temp = TempDir::new().unwrap();
        let cache_dir = temp.path().join("fake_cache");
        fs::create_dir_all(&cache_dir).unwrap();
        let file = cache_dir.join("blob.bin");
        fs::write(&file, vec![42u8; 1024]).unwrap();

        let req = vec![CleanTargetRequest {
            path: cache_dir.to_string_lossy().to_string(),
            size_bytes: 1024,
            file_count: 1,
            rule_id: "test_cache".to_string(),
            name: "Test Cache".to_string(),
            contents_only: false,
        }];
        let cancel = AtomicBool::new(false);

        let dry_report = clean_targets(&req, DeleteMode::Permanent, true, &[], &cancel, |_| {});
        assert_eq!(dry_report.succeeded, 1);
        assert!(dry_report.dry_run);
        assert!(cache_dir.exists());

        let real_report = clean_targets(&req, DeleteMode::Permanent, false, &[], &cancel, |_| {});
        assert_eq!(real_report.succeeded, 1);
        assert!(!cache_dir.exists());
    }

    #[test]
    fn clean_contents_only_emits_granular_progress_and_preserves_container() {
        let temp = TempDir::new().unwrap();
        let container = temp.path().join("temp_container");
        fs::create_dir_all(container.join("nested")).unwrap();

        for i in 0..20 {
            fs::write(container.join(format!("f_{i}.tmp")), vec![7u8; 512]).unwrap();
        }
        for i in 0..10 {
            fs::write(
                container.join("nested").join(format!("n_{i}.tmp")),
                vec![9u8; 256],
            )
            .unwrap();
        }

        let req = vec![CleanTargetRequest {
            path: container.to_string_lossy().to_string(),
            size_bytes: 20 * 512 + 10 * 256,
            file_count: 30,
            rule_id: "os_temp".to_string(),
            name: "OS Temp".to_string(),
            contents_only: true,
        }];
        let cancel = AtomicBool::new(false);
        let events: Mutex<Vec<ProgressEvent>> = Mutex::new(Vec::new());

        let report = clean_targets(&req, DeleteMode::Permanent, false, &[], &cancel, |ev| {
            events.lock().unwrap().push(ev);
        });

        assert_eq!(report.succeeded, 1);
        assert!(container.exists());
        assert_eq!(fs::read_dir(&container).unwrap().count(), 0);

        let recorded = events.into_inner().unwrap();
        assert!(recorded.len() >= 2);
        let last = recorded.last().unwrap();
        assert_eq!(last.phase, "done");
        assert_eq!(last.percent, 100);
        assert_eq!(last.scanned_items, 30);
        assert_eq!(last.total_items, Some(30));
    }
}
