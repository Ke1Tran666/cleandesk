use crate::config::AppConfig;
use crate::model::{RiskLevel, ScanCategory};
use crate::rules::{push_if_exists, RuleCandidate};
use crate::safety::is_reparse_or_symlink;
use directories::BaseDirs;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};

pub fn collect_dev_package_caches(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let home = base.home_dir();
    let cache = base.cache_dir();
    let local_data = base.data_local_dir();

    let package_caches: Vec<(&str, &str, &str, PathBuf, RiskLevel)> = vec![
        (
            "dev_npm_cache",
            "npm Cache",
            "Cached npm registry packages (auto-regenerated on install)",
            home.join(".npm").join("_cacache"),
            RiskLevel::Safe,
        ),
        (
            "dev_npm_local_cache",
            "npm Local Cache",
            "Local npm package cache directory",
            local_data.join("npm-cache"),
            RiskLevel::Safe,
        ),
        (
            "dev_pnpm_store",
            "pnpm Content Store",
            "Global pnpm package store (unused packages re-downloaded on demand)",
            local_data.join("pnpm").join("store"),
            RiskLevel::Review,
        ),
        (
            "dev_yarn_cache",
            "Yarn Cache",
            "Yarn global download cache",
            cache.join("Yarn"),
            RiskLevel::Safe,
        ),
        (
            "dev_yarn_unix_cache",
            "Yarn Cache",
            "Yarn global download cache",
            cache.join("yarn"),
            RiskLevel::Safe,
        ),
        (
            "dev_bun_cache",
            "Bun Package Cache",
            "Cached packages installed by Bun",
            home.join(".bun").join("install").join("cache"),
            RiskLevel::Safe,
        ),
        (
            "dev_pip_cache",
            "Python pip Cache",
            "Cached Python wheels and archives from pip",
            cache.join("pip"),
            RiskLevel::Safe,
        ),
        (
            "dev_uv_cache",
            "Python uv Cache",
            "Cached Python wheels and virtual environment packages from uv",
            cache.join("uv"),
            RiskLevel::Safe,
        ),
        (
            "dev_cargo_cache",
            "Cargo Registry Cache",
            "Compressed Rust crate archives downloaded by Cargo",
            home.join(".cargo").join("registry").join("cache"),
            RiskLevel::Safe,
        ),
        (
            "dev_go_build_cache",
            "Go Build Cache",
            "Compiled Go build artifacts cache",
            cache.join("go-build"),
            RiskLevel::Safe,
        ),
        (
            "dev_gradle_cache",
            "Gradle Caches",
            "Gradle build and dependency caches",
            home.join(".gradle").join("caches"),
            RiskLevel::Review,
        ),
        (
            "dev_playwright_cache",
            "Playwright Browsers Cache",
            "Downloaded Chromium/Firefox/WebKit binaries for Playwright tests",
            cache.join("ms-playwright"),
            RiskLevel::Review,
        ),
        (
            "dev_cypress_cache",
            "Cypress Binary Cache",
            "Downloaded Cypress test runner binaries",
            cache.join("Cypress"),
            RiskLevel::Review,
        ),
    ];

    for (rule_id, name, desc, path, risk) in package_caches {
        push_if_exists(
            out,
            RuleCandidate {
                rule_id: rule_id.to_string(),
                name: name.to_string(),
                description: desc.to_string(),
                category: ScanCategory::DevPackageCache,
                risk,
                path,
                default_selected: risk == RiskLevel::Safe,
                contents_only: false,
                min_age_days: None,
                notes: None,
            },
        );
    }
}

pub fn collect_ai_models(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let home = base.home_dir();

    // 1. HuggingFace Hub individual models (models--org--name)
    let hf_hub = home.join(".cache").join("huggingface").join("hub");
    if hf_hub.is_dir() {
        if let Ok(entries) = fs::read_dir(&hf_hub) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() && !is_reparse_or_symlink(&p) {
                    let folder_name = entry.file_name().to_string_lossy().to_string();
                    if folder_name.starts_with("models--") || folder_name.starts_with("datasets--") {
                        let readable = folder_name
                            .trim_start_matches("models--")
                            .trim_start_matches("datasets--")
                            .replace("--", "/");
                        out.push(RuleCandidate {
                            rule_id: "ai_huggingface_model".to_string(),
                            name: format!("HuggingFace: {readable}"),
                            description: "Cached HuggingFace Hub model or dataset weights".to_string(),
                            category: ScanCategory::AiModel,
                            risk: RiskLevel::Review,
                            path: p,
                            default_selected: false,
                            contents_only: false,
                            min_age_days: None,
                            notes: Some("Re-downloading large AI weights may take significant time and bandwidth.".to_string()),
                        });
                    }
                }
            }
        }
    }

    // 2. Ollama models blobs
    let ollama_blobs = home.join(".ollama").join("models").join("blobs");
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "ai_ollama_blobs".to_string(),
            name: "Ollama Local Models".to_string(),
            description: "Local LLM model weight blobs managed by Ollama".to_string(),
            category: ScanCategory::AiModel,
            risk: RiskLevel::Caution,
            path: ollama_blobs,
            default_selected: false,
            contents_only: false,
            min_age_days: None,
            notes: Some("Tip: Use `ollama rm <model>` to remove individual models cleanly.".to_string()),
        },
    );

    // 3. LM Studio models
    for lm_path in [
        home.join(".lmstudio").join("models"),
        home.join(".cache").join("lm-studio").join("models"),
    ] {
        push_if_exists(
            out,
            RuleCandidate {
                rule_id: "ai_lmstudio_models".to_string(),
                name: "LM Studio Models".to_string(),
                description: "Downloaded GGUF/MLX local LLM weights for LM Studio".to_string(),
                category: ScanCategory::AiModel,
                risk: RiskLevel::Review,
                path: lm_path,
                default_selected: false,
                contents_only: false,
                min_age_days: None,
                notes: Some("Review before removing — weights will need to be re-downloaded.".to_string()),
            },
        );
    }

    // 4. PyTorch hub cache
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "ai_torch_cache".to_string(),
            name: "PyTorch Hub Cache".to_string(),
            description: "Cached PyTorch checkpoints and hub models".to_string(),
            category: ScanCategory::AiModel,
            risk: RiskLevel::Review,
            path: home.join(".cache").join("torch"),
            default_selected: false,
            contents_only: false,
            min_age_days: None,
            notes: None,
        },
    );
}

pub fn collect_project_artifacts(
    config: &AppConfig,
    cancel: &AtomicBool,
    out: &mut Vec<RuleCandidate>,
) {
    let max_depth = config.max_project_scan_depth.clamp(1, 8);
    for root_str in &config.project_roots {
        if cancel.load(Ordering::Relaxed) {
            break;
        }
        let root = PathBuf::from(root_str);
        if root.is_dir() && !is_reparse_or_symlink(&root) {
            scan_project_dir(&root, 0, max_depth, cancel, out);
        }
    }
}

fn scan_project_dir(
    dir: &Path,
    depth: usize,
    max_depth: usize,
    cancel: &AtomicBool,
    out: &mut Vec<RuleCandidate>,
) {
    if depth > max_depth || cancel.load(Ordering::Relaxed) || is_reparse_or_symlink(dir) {
        return;
    }

    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };

    let has_package_json = dir.join("package.json").is_file();
    let has_cargo_toml = dir.join("Cargo.toml").is_file();
    let has_python_project =
        dir.join("pyproject.toml").is_file() || dir.join("requirements.txt").is_file();

    let project_name = dir
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| dir.to_string_lossy().to_string());

    for entry in entries.flatten() {
        if cancel.load(Ordering::Relaxed) {
            return;
        }
        let path = entry.path();
        if is_reparse_or_symlink(&path) || !path.is_dir() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();

        // Never descend into VCS or heavy vendor directories
        if matches!(name.as_str(), ".git" | ".hg" | ".svn" | ".idea" | ".vscode") {
            continue;
        }

        if name == "node_modules" && has_package_json {
            out.push(RuleCandidate {
                rule_id: "dev_node_modules".to_string(),
                name: format!("node_modules ({project_name})"),
                description: "Node.js project dependencies (restore via npm/pnpm/yarn install)".to_string(),
                category: ScanCategory::DevBuildArtifact,
                risk: RiskLevel::Review,
                path,
                default_selected: false,
                contents_only: false,
                min_age_days: None,
                notes: None,
            });
            continue;
        }

        if name == "target" && has_cargo_toml {
            out.push(RuleCandidate {
                rule_id: "dev_rust_target".to_string(),
                name: format!("Rust target ({project_name})"),
                description: "Cargo compiled build artifacts (restore via cargo build)".to_string(),
                category: ScanCategory::DevBuildArtifact,
                risk: RiskLevel::Review,
                path,
                default_selected: false,
                contents_only: false,
                min_age_days: None,
                notes: None,
            });
            continue;
        }

        if matches!(name.as_str(), ".next" | ".nuxt" | ".turbo" | ".parcel-cache") && has_package_json {
            out.push(RuleCandidate {
                rule_id: "dev_web_build_cache".to_string(),
                name: format!("{name} ({project_name})"),
                description: "Frontend framework build cache".to_string(),
                category: ScanCategory::DevBuildArtifact,
                risk: RiskLevel::Safe,
                path,
                default_selected: false,
                contents_only: false,
                min_age_days: None,
                notes: None,
            });
            continue;
        }

        if matches!(name.as_str(), ".venv" | "venv") && has_python_project {
            out.push(RuleCandidate {
                rule_id: "dev_python_venv".to_string(),
                name: format!("{name} ({project_name})"),
                description: "Python virtual environment (recreate from pyproject.toml / requirements.txt)".to_string(),
                category: ScanCategory::DevBuildArtifact,
                risk: RiskLevel::Review,
                path,
                default_selected: false,
                contents_only: false,
                min_age_days: None,
                notes: None,
            });
            continue;
        }

        if matches!(name.as_str(), "__pycache__" | ".pytest_cache" | ".mypy_cache" | ".ruff_cache") {
            out.push(RuleCandidate {
                rule_id: "dev_python_cache".to_string(),
                name: format!("{name} ({project_name})"),
                description: "Python bytecode or test/linter cache".to_string(),
                category: ScanCategory::DevBuildArtifact,
                risk: RiskLevel::Safe,
                path,
                default_selected: true,
                contents_only: false,
                min_age_days: None,
                notes: None,
            });
            continue;
        }

        // Skip descending into generic node_modules / target even without marker
        if matches!(name.as_str(), "node_modules" | "target" | ".venv" | "venv" | "dist" | "build") {
            continue;
        }

        scan_project_dir(&path, depth + 1, max_depth, cancel, out);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::TempDir;

    #[test]
    fn detects_project_node_modules_and_rust_target() {
        let temp = TempDir::new().unwrap();
        let js_proj = temp.path().join("web-app");
        fs::create_dir_all(js_proj.join("node_modules").join("pkg")).unwrap();
        fs::write(js_proj.join("package.json"), "{}").unwrap();
        fs::write(js_proj.join("node_modules").join("pkg").join("index.js"), "x").unwrap();

        let rust_proj = temp.path().join("rust-cli");
        fs::create_dir_all(rust_proj.join("target").join("debug")).unwrap();
        fs::write(rust_proj.join("Cargo.toml"), "[package]").unwrap();

        // Directory named `target` WITHOUT Cargo.toml should NOT be detected
        let non_rust = temp.path().join("random-folder");
        fs::create_dir_all(non_rust.join("target")).unwrap();

        let config = AppConfig {
            project_roots: vec![temp.path().to_string_lossy().to_string()],
            max_project_scan_depth: 4,
            ..AppConfig::default()
        };
        let cancel = AtomicBool::new(false);
        let mut out = Vec::new();
        collect_project_artifacts(&config, &cancel, &mut out);

        assert_eq!(out.len(), 2);
        assert!(out.iter().any(|c| c.rule_id == "dev_node_modules"));
        assert!(out.iter().any(|c| c.rule_id == "dev_rust_target"));
    }
}
