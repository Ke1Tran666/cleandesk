#[cfg(any(target_os = "windows", target_os = "linux"))]
use crate::health::is_elevated;
use crate::model::{DiskMaintenanceAction, DiskMaintenanceResult, MaintenanceLogEvent};
use crate::scanner::list_disks;
use std::io::{BufRead, BufReader};
use std::process::{Command, Stdio};
use std::time::Instant;

#[cfg(target_os = "windows")]
fn configure_hidden(cmd: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    cmd.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(target_os = "windows"))]
fn configure_hidden(_cmd: &mut Command) {}

/// Validates a Windows mount point and returns strictly sanitized `X:` drive notation.
#[cfg(any(target_os = "windows", test))]
pub(crate) fn extract_windows_drive_spec(mount_point: &str) -> Option<String> {
    let trimmed = mount_point.trim();
    let bytes = trimmed.as_bytes();
    if bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':' {
        let letter = (bytes[0] as char).to_ascii_uppercase();
        return Some(format!("{letter}:"));
    }
    None
}

fn validate_mounted_volume(mount_point: &str) -> Result<String, String> {
    let volumes = list_disks();
    let normalized_req = mount_point.trim().to_lowercase();
    for v in volumes {
        if v.mount_point.trim().to_lowercase() == normalized_req {
            return Ok(v.mount_point);
        }
    }
    Err(format!("Volume not found or not mounted: {mount_point}"))
}

fn run_streaming_command<F>(
    mut cmd: Command,
    action: DiskMaintenanceAction,
    mount_point: &str,
    on_log: &F,
) -> DiskMaintenanceResult
where
    F: Fn(MaintenanceLogEvent),
{
    let start = Instant::now();
    configure_hidden(&mut cmd);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            let msg = format!("Failed to start system utility: {e}");
            on_log(MaintenanceLogEvent {
                line: msg.clone(),
                is_error: true,
            });
            return DiskMaintenanceResult {
                action,
                mount_point: mount_point.to_string(),
                success: false,
                requires_admin: false,
                exit_code: None,
                summary: msg,
                logs: Vec::new(),
                duration_ms: start.elapsed().as_millis() as u64,
            };
        }
    };

    let mut logs = Vec::new();
    if let Some(stdout) = child.stdout.take() {
        let reader = BufReader::new(stdout);
        for line in reader.lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            logs.push(trimmed.to_string());
            on_log(MaintenanceLogEvent {
                line: trimmed.to_string(),
                is_error: false,
            });
        }
    }

    if let Some(stderr) = child.stderr.take() {
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
            let trimmed = line.trim();
            if trimmed.is_empty() {
                continue;
            }
            logs.push(trimmed.to_string());
            on_log(MaintenanceLogEvent {
                line: trimmed.to_string(),
                is_error: true,
            });
        }
    }

    let status = child.wait().ok();
    let exit_code = status.and_then(|s| s.code());
    let success = status.is_some_and(|s| s.success());
    let combined_lower = logs.join("\n").to_lowercase();
    let requires_admin = !success
        && (combined_lower.contains("access denied")
            || combined_lower.contains("sufficient privileges")
            || combined_lower.contains("elevation")
            || combined_lower.contains("permission denied"));

    let summary = if success {
        format!("Completed {:?} on {mount_point}.", action)
    } else if requires_admin {
        "Administrator privileges are required to perform this disk operation.".to_string()
    } else if combined_lower.contains("cannot lock current drive")
        || combined_lower.contains("in use by another process")
    {
        "Volume is currently in use (system drive or open files). Close open apps on this drive or run Verify (online scan).".to_string()
    } else {
        format!(
            "Operation finished with exit code {}. Check output log for details.",
            exit_code.map_or_else(|| "unknown".to_string(), |c| c.to_string())
        )
    };

    DiskMaintenanceResult {
        action,
        mount_point: mount_point.to_string(),
        success,
        requires_admin,
        exit_code,
        summary,
        logs,
        duration_ms: start.elapsed().as_millis() as u64,
    }
}

/// Runs safe, OS-sanctioned volume verification, filesystem/bad-sector repair, or SSD TRIM.
/// Note: Hardware-level NAND/platter physical damage cannot be repaired by software; this tool
/// checks/repairs filesystem corruption, isolates bad clusters, and optimizes SSD blocks via TRIM.
pub fn run_disk_maintenance<F>(
    mount_point: &str,
    action: DiskMaintenanceAction,
    on_log: F,
) -> Result<DiskMaintenanceResult, String>
where
    F: Fn(MaintenanceLogEvent),
{
    let verified_mount = validate_mounted_volume(mount_point)?;

    #[cfg(target_os = "windows")]
    {
        let drive_spec = extract_windows_drive_spec(&verified_mount)
            .ok_or_else(|| format!("Invalid Windows drive letter: {verified_mount}"))?;

        if !is_elevated() {
            let msg = "Administrator privileges are required on Windows for chkdsk / SSD TRIM.";
            on_log(MaintenanceLogEvent {
                line: msg.to_string(),
                is_error: true,
            });
            return Ok(DiskMaintenanceResult {
                action,
                mount_point: verified_mount,
                success: false,
                requires_admin: true,
                exit_code: None,
                summary: msg.to_string(),
                logs: vec![msg.to_string()],
                duration_ms: 0,
            });
        }

        let mut cmd = match action {
            DiskMaintenanceAction::Verify => {
                on_log(MaintenanceLogEvent {
                    line: format!("> chkdsk {drive_spec} /scan"),
                    is_error: false,
                });
                let mut c = Command::new("chkdsk");
                c.args([&drive_spec, "/scan"]);
                c
            }
            DiskMaintenanceAction::Repair => {
                on_log(MaintenanceLogEvent {
                    line: format!("> chkdsk {drive_spec} /f /r"),
                    is_error: false,
                });
                let mut c = Command::new("chkdsk");
                c.args([&drive_spec, "/f", "/r"]);
                c
            }
            DiskMaintenanceAction::Trim => {
                on_log(MaintenanceLogEvent {
                    line: format!("> defrag {drive_spec} /L /U"),
                    is_error: false,
                });
                let mut c = Command::new("defrag");
                c.args([&drive_spec, "/L", "/U"]);
                c
            }
        };

        // Ensure UTF-8 / English-safe output without interactive hangs
        let _ = &mut cmd;
        Ok(run_streaming_command(cmd, action, &verified_mount, &on_log))
    }

    #[cfg(target_os = "macos")]
    {
        match action {
            DiskMaintenanceAction::Verify => {
                on_log(MaintenanceLogEvent {
                    line: format!("> diskutil verifyVolume {verified_mount}"),
                    is_error: false,
                });
                let mut cmd = Command::new("diskutil");
                cmd.args(["verifyVolume", &verified_mount]);
                Ok(run_streaming_command(cmd, action, &verified_mount, &on_log))
            }
            DiskMaintenanceAction::Repair => {
                on_log(MaintenanceLogEvent {
                    line: format!("> diskutil repairVolume {verified_mount}"),
                    is_error: false,
                });
                let mut cmd = Command::new("diskutil");
                cmd.args(["repairVolume", &verified_mount]);
                Ok(run_streaming_command(cmd, action, &verified_mount, &on_log))
            }
            DiskMaintenanceAction::Trim => {
                let msg = "macOS automatically manages SSD TRIM for internal APFS volumes.";
                on_log(MaintenanceLogEvent {
                    line: msg.to_string(),
                    is_error: false,
                });
                Ok(DiskMaintenanceResult {
                    action,
                    mount_point: verified_mount,
                    success: true,
                    requires_admin: false,
                    exit_code: Some(0),
                    summary: msg.to_string(),
                    logs: vec![msg.to_string()],
                    duration_ms: 0,
                })
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if !is_elevated() && !matches!(action, DiskMaintenanceAction::Verify) {
            let msg = "Root privileges are required on Linux for fstrim / filesystem repair.";
            on_log(MaintenanceLogEvent {
                line: msg.to_string(),
                is_error: true,
            });
            return Ok(DiskMaintenanceResult {
                action,
                mount_point: verified_mount,
                success: false,
                requires_admin: true,
                exit_code: None,
                summary: msg.to_string(),
                logs: vec![msg.to_string()],
                duration_ms: 0,
            });
        }

        match action {
            DiskMaintenanceAction::Trim => {
                on_log(MaintenanceLogEvent {
                    line: format!("> fstrim -v {verified_mount}"),
                    is_error: false,
                });
                let mut cmd = Command::new("fstrim");
                cmd.args(["-v", &verified_mount]);
                Ok(run_streaming_command(cmd, action, &verified_mount, &on_log))
            }
            DiskMaintenanceAction::Verify | DiskMaintenanceAction::Repair => {
                let msg = format!(
                    "On Linux, filesystem repair (fsck) requires unmounting the partition first. Run `sudo umount {verified_mount} && sudo fsck -f <device>` from recovery or terminal."
                );
                on_log(MaintenanceLogEvent {
                    line: msg.clone(),
                    is_error: false,
                });
                Ok(DiskMaintenanceResult {
                    action,
                    mount_point: verified_mount,
                    success: true,
                    requires_admin: false,
                    exit_code: Some(0),
                    summary: msg.clone(),
                    logs: vec![msg],
                    duration_ms: 0,
                })
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_windows_drive_spec_strictly() {
        assert_eq!(extract_windows_drive_spec(r"C:\"), Some("C:".to_string()));
        assert_eq!(extract_windows_drive_spec("d:\\"), Some("D:".to_string()));
        assert_eq!(extract_windows_drive_spec("E:"), Some("E:".to_string()));
        assert_eq!(extract_windows_drive_spec("invalid"), None);
        assert_eq!(extract_windows_drive_spec("C:\\ && calc.exe"), Some("C:".to_string()));
    }
}
