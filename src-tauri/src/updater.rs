use serde::{Deserialize, Serialize};
use std::time::Duration;

const GITHUB_OWNER: &str = "Ke1Tran666";
const GITHUB_REPO: &str = "cleandesk";
const GITHUB_RELEASES_WEB_URL: &str = "https://github.com/Ke1Tran666/cleandesk/releases";

/// Optional Microsoft Store Product ID (12-character ID, e.g. "9NXXXXXXXXXX").
/// Can be injected at build time via `CLEANDESK_MS_STORE_ID` env var once published to Store.
const MS_STORE_PRODUCT_ID: Option<&str> = option_env!("CLEANDESK_MS_STORE_ID");

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUpdateInfo {
    pub available: bool,
    pub current_version: String,
    pub latest_version: String,
    pub release_name: String,
    pub release_notes: String,
    pub published_at: Option<String>,
    pub release_url: String,
    pub download_url: Option<String>,
    pub store_url: Option<String>,
    pub is_store_install: bool,
    pub can_auto_install: bool,
    pub checked_at: String,
}

#[derive(Debug, Deserialize)]
struct GitHubRelease {
    tag_name: String,
    name: Option<String>,
    body: Option<String>,
    html_url: String,
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GitHubAsset>,
}

#[derive(Debug, Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
}

/// Detects whether the current Windows process is running inside an MSIX / Microsoft Store package.
pub fn is_microsoft_store_install() -> bool {
    #[cfg(target_os = "windows")]
    {
        #[link(name = "kernel32")]
        extern "system" {
            fn GetCurrentPackageFullName(
                package_full_name_length: *mut u32,
                package_full_name: *mut u16,
            ) -> i32;
        }
        const ERROR_SUCCESS: i32 = 0;
        const ERROR_INSUFFICIENT_BUFFER: i32 = 122;
        let mut len: u32 = 0;
        let rc = unsafe { GetCurrentPackageFullName(&mut len, std::ptr::null_mut()) };
        rc == ERROR_SUCCESS || rc == ERROR_INSUFFICIENT_BUFFER
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

fn build_store_url(is_store_install: bool) -> Option<String> {
    if let Some(product_id) = MS_STORE_PRODUCT_ID {
        let trimmed = product_id.trim();
        if !trimmed.is_empty() {
            return Some(format!("ms-windows-store://pdp/?productid={trimmed}"));
        }
    }
    if is_store_install {
        return Some("ms-windows-store://downloadsandupdates".to_string());
    }
    None
}

/// Parses a version string such as `"v0.2.1"` or `"0.2.1-beta.1"` into `(major, minor, patch)`.
pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let trimmed = raw.trim().trim_start_matches(['v', 'V']);
    let core = trimmed.split(['-', '+']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse::<u64>().ok()?;
    let minor = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    let patch = parts.next().unwrap_or("0").parse::<u64>().ok()?;
    Some((major, minor, patch))
}

/// Returns `true` if `latest` is strictly newer than `current`.
pub fn is_newer_version(latest: &str, current: &str) -> bool {
    match (parse_semver(latest), parse_semver(current)) {
        (Some(l), Some(c)) => l > c,
        _ => false,
    }
}

fn pick_best_asset_for_platform(assets: &[GitHubAsset], os: &str, arch: &str) -> Option<String> {
    let mut scored: Vec<(i32, &str)> = Vec::new();
    for asset in assets {
        let lower = asset.name.to_lowercase();
        // Skip signature & checksum sidecar files
        if lower.ends_with(".sig") || lower.ends_with(".sha256") || lower.ends_with(".json") {
            continue;
        }
        let score = match os {
            "windows" => {
                if lower.ends_with("-setup.exe") || lower.ends_with("_x64-setup.exe") {
                    100
                } else if lower.ends_with(".exe") {
                    90
                } else if lower.ends_with(".msi") {
                    80
                } else {
                    continue;
                }
            }
            "macos" => {
                if !lower.ends_with(".dmg") {
                    continue;
                }
                let arch_match = if arch == "aarch64" {
                    lower.contains("aarch64") || lower.contains("arm64")
                } else {
                    lower.contains("x64") || lower.contains("x86_64") || lower.contains("intel")
                };
                if arch_match { 100 } else { 70 }
            }
            "linux" => {
                if lower.ends_with(".appimage") {
                    100
                } else if lower.ends_with(".deb") {
                    90
                } else if lower.ends_with(".rpm") {
                    80
                } else {
                    continue;
                }
            }
            _ => continue,
        };
        scored.push((score, asset.browser_download_url.as_str()));
    }
    scored.sort_by_key(|b| std::cmp::Reverse(b.0));
    scored.first().map(|(_, url)| (*url).to_string())
}

pub async fn check_latest_github_release() -> Result<AppUpdateInfo, String> {
    let current_version = env!("CARGO_PKG_VERSION").to_string();
    let is_store_install = is_microsoft_store_install();
    let store_url = build_store_url(is_store_install);
    let checked_at = chrono::Utc::now().to_rfc3339();

    let api_url = format!(
        "https://api.github.com/repos/{GITHUB_OWNER}/{GITHUB_REPO}/releases/latest"
    );

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent(format!("CleanDesk/{current_version}"))
        .build()
        .map_err(|e| format!("Failed to initialize HTTP client: {e}"))?;

    let resp = client
        .get(&api_url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Network error while checking updates: {e}"))?;

    if resp.status() == reqwest::StatusCode::NOT_FOUND {
        // Repository has no published stable GitHub Release yet — treat as up-to-date.
        return Ok(AppUpdateInfo {
            available: false,
            current_version: current_version.clone(),
            latest_version: current_version,
            release_name: String::new(),
            release_notes: String::new(),
            published_at: None,
            release_url: GITHUB_RELEASES_WEB_URL.to_string(),
            download_url: None,
            store_url,
            is_store_install,
            can_auto_install: false,
            checked_at,
        });
    }

    if !resp.status().is_success() {
        return Err(format!(
            "GitHub API returned status {} while checking updates",
            resp.status()
        ));
    }

    let release: GitHubRelease = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub release metadata: {e}"))?;

    let latest_version = release
        .tag_name
        .trim()
        .trim_start_matches(['v', 'V'])
        .to_string();
    let available = is_newer_version(&latest_version, &current_version);
    let download_url = pick_best_asset_for_platform(
        &release.assets,
        std::env::consts::OS,
        std::env::consts::ARCH,
    );

    Ok(AppUpdateInfo {
        available,
        current_version,
        latest_version: latest_version.clone(),
        release_name: release
            .name
            .filter(|n| !n.trim().is_empty())
            .unwrap_or_else(|| format!("CleanDesk v{latest_version}")),
        release_notes: release.body.unwrap_or_default(),
        published_at: release.published_at,
        release_url: release.html_url,
        download_url,
        store_url,
        is_store_install,
        can_auto_install: false,
        checked_at,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn compares_semver_versions_accurately() {
        assert!(is_newer_version("v0.1.3", "0.1.2"));
        assert!(is_newer_version("0.2.0", "0.1.9"));
        assert!(is_newer_version("1.0.0", "0.9.9"));
        assert!(!is_newer_version("0.1.2", "0.1.2"));
        assert!(!is_newer_version("v0.1.1", "0.1.2"));
        assert!(!is_newer_version("0.1.2-rc.1", "0.1.2"));
    }

    #[test]
    fn picks_best_windows_installer_asset() {
        let assets = vec![
            GitHubAsset {
                name: "CleanDesk_0.2.0_x64-setup.exe.sig".to_string(),
                browser_download_url: "https://example.com/sig".to_string(),
            },
            GitHubAsset {
                name: "CleanDesk_0.2.0_x64_en-US.msi".to_string(),
                browser_download_url: "https://example.com/msi".to_string(),
            },
            GitHubAsset {
                name: "CleanDesk_0.2.0_x64-setup.exe".to_string(),
                browser_download_url: "https://example.com/setup.exe".to_string(),
            },
        ];
        let picked = pick_best_asset_for_platform(&assets, "windows", "x86_64");
        assert_eq!(picked.as_deref(), Some("https://example.com/setup.exe"));
    }
}
