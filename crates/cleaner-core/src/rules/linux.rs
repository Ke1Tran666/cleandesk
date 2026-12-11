use crate::model::{RiskLevel, ScanCategory};
use crate::rules::{push_if_exists, RuleCandidate};
use directories::BaseDirs;
use std::fs;

pub fn collect_smart_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let cache = base.cache_dir();
    let config = base.config_dir();
    let data = base.data_local_dir();

    // 1. Desktop thumbnail & shader caches
    for (id, name, desc, sub) in [
        ("linux_thumbnails", "Thumbnail Cache", "Cached image & video previews", "thumbnails"),
        ("linux_mesa_shader", "Mesa Shader Cache", "Compiled GPU shader cache", "mesa_shader_cache"),
        ("linux_fontconfig", "Fontconfig Cache", "System font index cache", "fontconfig"),
    ] {
        push_if_exists(
            out,
            RuleCandidate {
                rule_id: id.to_string(),
                name: name.to_string(),
                description: desc.to_string(),
                category: ScanCategory::SystemTemp,
                risk: RiskLevel::Safe,
                path: cache.join(sub),
                default_selected: true,
                contents_only: false,
                min_age_days: None,
                notes: None,
            },
        );
    }

    // 2. VS Code & Cursor caches on Linux
    for (app_label, folder) in [("VS Code", "Code"), ("Cursor", "Cursor")] {
        let app_dir = config.join(folder);
        for sub in ["Cache", "CachedData", "CachedExtensionVSIXs", "GPUCache", "logs"] {
            push_if_exists(
                out,
                RuleCandidate {
                    rule_id: format!("linux_{}_{}", folder.to_lowercase(), sub.to_lowercase()),
                    name: format!("{app_label} {sub}"),
                    description: format!("Temporary {app_label} cache/logs"),
                    category: ScanCategory::AppCache,
                    risk: RiskLevel::Safe,
                    path: app_dir.join(sub),
                    default_selected: true,
                    contents_only: false,
                    min_age_days: None,
                    notes: None,
                },
            );
        }
    }

    // 3. Flatpak user app caches (~/.var/app/*/cache)
    let flatpak_apps = base.home_dir().join(".var").join("app");
    if flatpak_apps.is_dir() {
        if let Ok(entries) = fs::read_dir(&flatpak_apps) {
            for entry in entries.flatten() {
                let app_cache = entry.path().join("cache");
                if app_cache.is_dir() {
                    let app_id = entry.file_name().to_string_lossy().to_string();
                    out.push(RuleCandidate {
                        rule_id: "linux_flatpak_cache".to_string(),
                        name: format!("Flatpak Cache ({app_id})"),
                        description: "User-level Flatpak application cache".to_string(),
                        category: ScanCategory::AppCache,
                        risk: RiskLevel::Safe,
                        path: app_cache,
                        default_selected: true,
                        contents_only: true,
                        min_age_days: None,
                        notes: None,
                    });
                }
            }
        }
    }

    // 4. User Trash contents (Review)
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "linux_user_trash".to_string(),
            name: "User Trash Files".to_string(),
            description: "Files previously moved to ~/.local/share/Trash".to_string(),
            category: ScanCategory::SystemTemp,
            risk: RiskLevel::Review,
            path: data.join("Trash").join("files"),
            default_selected: false,
            contents_only: true,
            min_age_days: None,
            notes: Some("Use Permanent Delete mode if you want to empty Trash.".to_string()),
        },
    );
}

pub fn collect_dev_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let cache = base.cache_dir();

    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "linux_paru_yay_cache".to_string(),
            name: "AUR Helper Cache (yay)".to_string(),
            description: "Cached Arch Linux AUR build sources from yay".to_string(),
            category: ScanCategory::DevPackageCache,
            risk: RiskLevel::Review,
            path: cache.join("yay"),
            default_selected: false,
            contents_only: false,
            min_age_days: None,
            notes: None,
        },
    );
}
