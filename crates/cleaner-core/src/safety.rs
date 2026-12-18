use crate::config::audit_log_path;
use crate::model::{
    AuditEntry, CleanItemOutcome, CleanReport, CleanTargetRequest, DeleteMode, ProgressEvent,
};
use chrono::Utc;
use directories::BaseDirs;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use thiserror::Error;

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
    if let Some(Component::Normal(last)) = path.components().next_back() {
        let last_lower = last.to_string_lossy().to_lowercase();
        if matches!(
            last_lower.as_str(),
            ".git" | ".ssh" | ".gnupg" | ".aws" | ".kube" | ".password-store"
        ) {
            return true;
        }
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

/// Validates that a path is safe to clean before any deletion occurs.
pub fn validate_target_path(path: &Path, whitelist: &[String]) -> Result<PathBuf, SafetyError> {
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

    if is_whitelisted(&canonical, whitelist) {
        return Err(SafetyError::Whitelisted(
            canonical.to_string_lossy().to_string(),
        ));
    }

    Ok(canonical)
}

/// Permanently deletes a file or directory without ever following nested symlinks or NTFS junctions.
fn safe_remove_permanent(path: &Path) -> Result<(), String> {
    let meta = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if meta.is_file() || is_reparse_or_symlink(path) {
        fs::remove_file(path).map_err(|e| e.to_string())?;
        return Ok(());
    }

    if meta.is_dir() {
        for entry in fs::read_dir(path).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            let child = entry.path();
            if is_reparse_or_symlink(&child) {
                // Remove symlink/junction link itself without descending into its target
                let _ = fs::remove_dir(&child).or_else(|_| fs::remove_file(&child));
            } else if child.is_dir() {
                safe_remove_permanent(&child)?;
            } else {
                fs::remove_file(&child).map_err(|e| e.to_string())?;
            }
        }
        fs::remove_dir(path).map_err(|e| e.to_string())?;
    }
    Ok(())
}

/// Cleans child entries inside a container directory (e.g., OS Temp) without deleting the
/// container directory itself, skipping locked/in-use entries gracefully.
fn clean_directory_contents(
    dir: &Path,
    mode: DeleteMode,
    whitelist: &[String],
    cancel: &AtomicBool,
) -> Result<(), String> {
    let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
    let mut removed_any = false;
    let mut last_err: Option<String> = None;

    for entry in entries.flatten() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let child = entry.path();
        if validate_target_path(&child, whitelist).is_err() {
            continue;
        }
        let res = match mode {
            DeleteMode::Trash => trash::delete(&child).map_err(|e| e.to_string()),
            DeleteMode::Permanent => safe_remove_permanent(&child),
        };
        match res {
            Ok(()) => removed_any = true,
            Err(e) => last_err = Some(e),
        }
    }

    if !removed_any {
        if let Some(err) = last_err {
            return Err(format!("Some files are in use: {err}"));
        }
    }
    Ok(())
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
    F: Fn(ProgressEvent),
{
    let total = targets.len().max(1);
    let mut outcomes = Vec::with_capacity(targets.len());
    let mut total_freed_bytes = 0u64;
    let mut succeeded = 0usize;
    let mut failed = 0usize;
    let mut cleaned_paths = Vec::new();

    for (idx, target) in targets.iter().enumerate() {
        if cancel.load(Ordering::Relaxed) {
            break;
        }

        let percent = (((idx + 1) * 100) / total).min(100) as u8;
        on_progress(ProgressEvent {
            phase: if dry_run {
                "dry_run".to_string()
            } else {
                "cleaning".to_string()
            },
            current_rule: target.name.clone(),
            current_path: target.path.clone(),
            scanned_items: idx + 1,
            found_bytes: total_freed_bytes,
            percent,
        });

        let target_path = PathBuf::from(&target.path);
        match validate_target_path(&target_path, whitelist) {
            Err(err) => {
                failed += 1;
                outcomes.push(CleanItemOutcome {
                    path: target.path.clone(),
                    name: target.name.clone(),
                    freed_bytes: 0,
                    success: false,
                    dry_run,
                    error: Some(err.to_string()),
                });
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
                } else {
                    let result = if target.contents_only && valid_path.is_dir() {
                        clean_directory_contents(&valid_path, mode, whitelist, cancel)
                    } else {
                        match mode {
                            DeleteMode::Trash => {
                                trash::delete(&valid_path).map_err(|e| e.to_string())
                            }
                            DeleteMode::Permanent => safe_remove_permanent(&valid_path),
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
                        }
                    }
                }
            }
        }
    }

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
}
