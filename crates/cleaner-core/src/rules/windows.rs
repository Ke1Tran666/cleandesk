use crate::model::{RiskLevel, ScanCategory};
use crate::rules::{push_if_exists, RuleCandidate};
use directories::BaseDirs;
use std::fs;

pub fn collect_smart_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let home = base.home_dir();
    let local = base.data_local_dir();
    let roaming = base.data_dir();

    // 1. Windows User Temp (clean contents only, skip locked files)
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "win_user_temp".to_string(),
            name: "Windows User Temp".to_string(),
            description: "Temporary files created by Windows and installed applications".to_string(),
            category: ScanCategory::SystemTemp,
            risk: RiskLevel::Safe,
            path: std::env::temp_dir(),
            default_selected: true,
            contents_only: true,
            min_age_days: None,
            notes: Some("Files currently in use by running apps are safely skipped.".to_string()),
        },
    );

    // 2. Windows CrashDumps
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "win_crash_dumps".to_string(),
            name: "Windows Crash Dumps".to_string(),
            description: "Application crash memory dump files".to_string(),
            category: ScanCategory::SystemTemp,
            risk: RiskLevel::Safe,
            path: local.join("CrashDumps"),
            default_selected: true,
            contents_only: true,
            min_age_days: None,
            notes: None,
        },
    );

    // 3. ZaloPC on Windows (strictly separated: safe cache vs caution media/received files)
    let zalo_root = local.join("ZaloPC");
    if zalo_root.is_dir() {
        for sub in ["Cache", "Code Cache", "GPUCache", "DawnCache", "logs"] {
            push_if_exists(
                out,
                RuleCandidate {
                    rule_id: format!("win_zalo_cache_{}", sub.to_lowercase().replace(' ', "_")),
                    name: format!("ZaloPC {sub}"),
                    description: "Temporary Zalo desktop render/log cache (chat messages remain intact)".to_string(),
                    category: ScanCategory::AppCache,
                    risk: RiskLevel::Safe,
                    path: zalo_root.join(sub),
                    default_selected: true,
                    contents_only: false,
                    min_age_days: None,
                    notes: None,
                },
            );
        }

        // Check per-account subfolders inside ZaloPC for temporary Cache/logs
        if let Ok(entries) = fs::read_dir(&zalo_root) {
            for entry in entries.flatten() {
                let p = entry.path();
                if p.is_dir() {
                    for sub in ["Cache", "Code Cache", "GPUCache", "ZaloData\\logs"] {
                        let candidate = p.join(sub);
                        push_if_exists(
                            out,
                            RuleCandidate {
                                rule_id: "win_zalo_account_cache".to_string(),
                                name: format!("ZaloPC Account Cache ({sub})"),
                                description: "Zalo temporary cache inside user profile".to_string(),
                                category: ScanCategory::AppCache,
                                risk: RiskLevel::Safe,
                                path: candidate,
                                default_selected: true,
                                contents_only: false,
                                min_age_days: None,
                                notes: None,
                            },
                        );
                    }
                }
            }
        }
    }

    // Zalo Received Files (Caution — NEVER auto-selected!)
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "win_zalo_received_files".to_string(),
            name: "Zalo Received Files".to_string(),
            description: "Files, documents, and media downloaded from Zalo chats".to_string(),
            category: ScanCategory::ChatMedia,
            risk: RiskLevel::Caution,
            path: home.join("Documents").join("Zalo Received Files"),
            default_selected: false,
            contents_only: true,
            min_age_days: None,
            notes: Some("Warning: Contains personal documents/images received via Zalo. Inspect before cleaning!".to_string()),
        },
    );

    // 4. VS Code & Cursor caches
    for (app_label, folder) in [("VS Code", "Code"), ("Cursor", "Cursor")] {
        let app_dir = roaming.join(folder);
        for sub in ["Cache", "CachedData", "CachedExtensionVSIXs", "GPUCache", "logs"] {
            push_if_exists(
                out,
                RuleCandidate {
                    rule_id: format!("win_{}_{}", folder.to_lowercase(), sub.to_lowercase()),
                    name: format!("{app_label} {sub}"),
                    description: format!("Temporary {app_label} editor cache/logs"),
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

    // 5. Discord / Slack caches
    for (app_label, folder) in [("Discord", "discord"), ("Slack", "Slack")] {
        let app_dir = roaming.join(folder);
        for sub in ["Cache", "Code Cache", "GPUCache"] {
            push_if_exists(
                out,
                RuleCandidate {
                    rule_id: format!("win_{}_{}", folder.to_lowercase(), sub.to_lowercase().replace(' ', "_")),
                    name: format!("{app_label} {sub}"),
                    description: format!("Temporary {app_label} media/render cache"),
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
}

pub fn collect_dev_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let local = base.data_local_dir();

    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "win_nuget_cache".to_string(),
            name: "NuGet v3 Cache".to_string(),
            description: ".NET NuGet package HTTP cache".to_string(),
            category: ScanCategory::DevPackageCache,
            risk: RiskLevel::Safe,
            path: local.join("NuGet").join("v3-cache"),
            default_selected: true,
            contents_only: false,
            min_age_days: None,
            notes: None,
        },
    );

    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "win_pip_local_cache".to_string(),
            name: "pip Local Cache".to_string(),
            description: "Python pip cache in AppData\\Local".to_string(),
            category: ScanCategory::DevPackageCache,
            risk: RiskLevel::Safe,
            path: local.join("pip").join("cache"),
            default_selected: true,
            contents_only: false,
            min_age_days: None,
            notes: None,
        },
    );
}
