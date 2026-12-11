use crate::model::{RiskLevel, ScanCategory};
use crate::rules::{push_if_exists, RuleCandidate};
use directories::BaseDirs;

pub fn collect_smart_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let home = base.home_dir();
    let library = home.join("Library");

    // 1. User Logs
    push_if_exists(
        out,
        RuleCandidate {
            rule_id: "mac_user_logs".to_string(),
            name: "macOS User Logs".to_string(),
            description: "Application diagnostic logs in ~/Library/Logs".to_string(),
            category: ScanCategory::SystemTemp,
            risk: RiskLevel::Safe,
            path: library.join("Logs"),
            default_selected: true,
            contents_only: true,
            min_age_days: None,
            notes: None,
        },
    );

    // 2. Zalo macOS cache
    let zalo_dir = library.join("Application Support").join("ZaloPC");
    for sub in ["Cache", "Code Cache", "GPUCache", "logs"] {
        push_if_exists(
            out,
            RuleCandidate {
                rule_id: format!("mac_zalo_{}", sub.to_lowercase().replace(' ', "_")),
                name: format!("Zalo {sub}"),
                description: "Temporary Zalo macOS cache/logs".to_string(),
                category: ScanCategory::AppCache,
                risk: RiskLevel::Safe,
                path: zalo_dir.join(sub),
                default_selected: true,
                contents_only: false,
                min_age_days: None,
                notes: None,
            },
        );
    }

    // 3. VS Code & Cursor caches on macOS
    for (app_label, folder) in [("VS Code", "Code"), ("Cursor", "Cursor")] {
        let app_dir = library.join("Application Support").join(folder);
        for sub in ["Cache", "CachedData", "CachedExtensionVSIXs", "GPUCache", "logs"] {
            push_if_exists(
                out,
                RuleCandidate {
                    rule_id: format!("mac_{}_{}", folder.to_lowercase(), sub.to_lowercase()),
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
}

pub fn collect_dev_rules(out: &mut Vec<RuleCandidate>) {
    let Some(base) = BaseDirs::new() else {
        return;
    };
    let library = base.home_dir().join("Library");

    let dev_paths = [
        (
            "mac_xcode_derived_data",
            "Xcode DerivedData",
            "Xcode build intermediates and indexes (auto-rebuilt on next build)",
            library.join("Developer").join("Xcode").join("DerivedData"),
            ScanCategory::DevBuildArtifact,
            RiskLevel::Safe,
        ),
        (
            "mac_xcode_sim_caches",
            "Xcode Simulator Caches",
            "Cached iOS/watchOS simulator data",
            library.join("Developer").join("CoreSimulator").join("Caches"),
            ScanCategory::ContainerCache,
            RiskLevel::Review,
        ),
        (
            "mac_homebrew_cache",
            "Homebrew Cache",
            "Downloaded Homebrew bottle archives",
            library.join("Caches").join("Homebrew"),
            ScanCategory::DevPackageCache,
            RiskLevel::Safe,
        ),
        (
            "mac_cocoapods_cache",
            "CocoaPods Cache",
            "Cached CocoaPods pods and specs",
            library.join("Caches").join("CocoaPods"),
            ScanCategory::DevPackageCache,
            RiskLevel::Safe,
        ),
    ];

    for (rule_id, name, desc, path, category, risk) in dev_paths {
        push_if_exists(
            out,
            RuleCandidate {
                rule_id: rule_id.to_string(),
                name: name.to_string(),
                description: desc.to_string(),
                category,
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
