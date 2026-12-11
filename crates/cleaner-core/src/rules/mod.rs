pub mod common;
#[cfg(target_os = "linux")]
pub mod linux;
#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(target_os = "windows")]
pub mod windows;

use crate::config::AppConfig;
use crate::model::{RiskLevel, ScanCategory};
use crate::scanner::ScanScope;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;

#[derive(Debug, Clone)]
pub struct RuleCandidate {
    pub rule_id: String,
    pub name: String,
    pub description: String,
    pub category: ScanCategory,
    pub risk: RiskLevel,
    pub path: PathBuf,
    pub default_selected: bool,
    pub contents_only: bool,
    pub min_age_days: Option<u64>,
    pub notes: Option<String>,
}

pub fn push_if_exists(out: &mut Vec<RuleCandidate>, candidate: RuleCandidate) {
    if candidate.path.exists() {
        out.push(candidate);
    }
}

pub fn collect_candidates(
    scope: ScanScope,
    config: &AppConfig,
    cancel: &AtomicBool,
) -> Vec<RuleCandidate> {
    let mut raw = Vec::new();

    if matches!(scope, ScanScope::All | ScanScope::Smart) {
        #[cfg(target_os = "windows")]
        windows::collect_smart_rules(&mut raw);

        #[cfg(target_os = "macos")]
        macos::collect_smart_rules(&mut raw);

        #[cfg(target_os = "linux")]
        linux::collect_smart_rules(&mut raw);
    }

    if matches!(scope, ScanScope::All | ScanScope::DevAi) {
        common::collect_dev_package_caches(&mut raw);
        common::collect_ai_models(&mut raw);
        common::collect_project_artifacts(config, cancel, &mut raw);

        #[cfg(target_os = "windows")]
        windows::collect_dev_rules(&mut raw);

        #[cfg(target_os = "macos")]
        macos::collect_dev_rules(&mut raw);

        #[cfg(target_os = "linux")]
        linux::collect_dev_rules(&mut raw);
    }

    // Deduplicate by normalized path string
    let mut seen = HashSet::new();
    raw.into_iter()
        .filter(|c| {
            let key = c.path.to_string_lossy().to_lowercase();
            seen.insert(key)
        })
        .collect()
}
