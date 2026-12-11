use cleaner_core::PlatformInfo;

pub fn check_full_disk_access() -> bool {
    #[cfg(target_os = "macos")]
    {
        if let Some(home) = std::env::var_os("HOME") {
            let probe = std::path::PathBuf::from(home)
                .join("Library")
                .join("Safari");
            if probe.exists() {
                return std::fs::read_dir(&probe).is_ok();
            }
        }
        true
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

pub fn build_platform_info() -> PlatformInfo {
    let has_fda = check_full_disk_access();
    PlatformInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        has_full_disk_access: has_fda,
        needs_full_disk_access_hint: cfg!(target_os = "macos") && !has_fda,
    }
}

pub fn open_fda_settings() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles")
            .spawn()
            .map_err(|e| format!("Failed to open System Settings: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(())
    }
}

pub fn spawn_elevated_self() -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        use std::ffi::c_void;
        use std::ptr::{null, null_mut};

        #[link(name = "shell32")]
        extern "system" {
            fn ShellExecuteW(
                hwnd: *mut c_void,
                lp_operation: *const u16,
                lp_file: *const u16,
                lp_parameters: *const u16,
                lp_directory: *const u16,
                n_show_cmd: i32,
            ) -> isize;
        }

        let exe = std::env::current_exe().map_err(|e| format!("Failed to locate executable: {e}"))?;
        let verb: Vec<u16> = "runas\0".encode_utf16().collect();
        let file: Vec<u16> = exe
            .to_string_lossy()
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect();

        let rc = unsafe {
            ShellExecuteW(
                null_mut(),
                verb.as_ptr(),
                file.as_ptr(),
                null(),
                null(),
                1, // SW_SHOWNORMAL
            )
        };
        Ok(rc > 32)
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(false)
    }
}
