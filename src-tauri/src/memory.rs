use std::sync::atomic::AtomicU32;
use std::sync::Arc;
use tauri::WebviewWindow;

/// Configures the WebView2 instance for minimal RAM consumption on Windows.
#[cfg(target_os = "windows")]
pub fn configure_low_memory_webview(window: &WebviewWindow, browser_pid: Arc<AtomicU32>) {
    use std::sync::atomic::Ordering;
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    };
    use windows_core::Interface;

    let _ = window.with_webview(move |webview| unsafe {
        let Ok(core) = webview.controller().CoreWebView2() else {
            return;
        };

        let mut pid: u32 = 0;
        if core.BrowserProcessId(&mut pid).is_ok() && pid != 0 {
            browser_pid.store(pid, Ordering::Relaxed);
        }

        // Official WebView2 low-memory mode: aggressively trims V8 heap, Blink & image caches.
        if let Ok(wv19) = core.cast::<ICoreWebView2_19>() {
            let _ = wv19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
        }

        // Disable unused browser UI features that hold extra state/resources.
        if let Ok(settings) = core.Settings() {
            let _ = settings.SetIsStatusBarEnabled(false);
            let _ = settings.SetIsZoomControlEnabled(false);
            let _ = settings.SetIsBuiltInErrorPageEnabled(false);
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn configure_low_memory_webview(_window: &WebviewWindow, _browser_pid: Arc<AtomicU32>) {}

/// Suspends WebView2 rendering when the window is minimized and idle, drastically cutting RAM.
#[cfg(target_os = "windows")]
pub fn suspend_webview(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use webview2_com::TrySuspendCompletedHandler;
    use windows_core::Interface;

    let _ = window.with_webview(|webview| unsafe {
        if let Ok(core) = webview.controller().CoreWebView2() {
            if let Ok(wv3) = core.cast::<ICoreWebView2_3>() {
                let handler = TrySuspendCompletedHandler::create(Box::new(|_hr, _ok| Ok(())));
                let _ = wv3.TrySuspend(&handler);
            }
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn suspend_webview(_window: &WebviewWindow) {}

/// Resumes WebView2 rendering when the window is restored or focused.
#[cfg(target_os = "windows")]
pub fn resume_webview(window: &WebviewWindow) {
    use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
    use windows_core::Interface;

    let _ = window.with_webview(|webview| unsafe {
        if let Ok(core) = webview.controller().CoreWebView2() {
            if let Ok(wv3) = core.cast::<ICoreWebView2_3>() {
                let _ = wv3.Resume();
            }
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn resume_webview(_window: &WebviewWindow) {}

/// Trims unused working-set pages from the Rust host process and (if known) its WebView2 child tree.
#[cfg(target_os = "windows")]
pub fn trim_app_memory(browser_pid: u32) {
    use std::ffi::c_void;
    use std::mem::{size_of, zeroed};

    type Handle = *mut c_void;
    const INVALID_HANDLE_VALUE: Handle = -1isize as Handle;
    const TH32CS_SNAPPROCESS: u32 = 0x0000_0002;
    const PROCESS_SET_QUOTA: u32 = 0x0100;
    const PROCESS_QUERY_LIMITED_INFORMATION: u32 = 0x1000;

    #[repr(C)]
    struct ProcessEntry32W {
        dw_size: u32,
        cnt_usage: u32,
        th32_process_id: u32,
        th32_default_heap_id: usize,
        th32_module_id: u32,
        cnt_threads: u32,
        th32_parent_process_id: u32,
        pc_pri_class_base: i32,
        dw_flags: u32,
        sz_exe_file: [u16; 260],
    }

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> Handle;
        fn GetCurrentProcessId() -> u32;
        fn OpenProcess(desired_access: u32, inherit_handle: i32, process_id: u32) -> Handle;
        fn CloseHandle(handle: Handle) -> i32;
        fn SetProcessWorkingSetSize(process: Handle, min: usize, max: usize) -> i32;
        fn CreateToolhelp32Snapshot(flags: u32, th32_process_id: u32) -> Handle;
        fn Process32FirstW(snapshot: Handle, entry: *mut ProcessEntry32W) -> i32;
        fn Process32NextW(snapshot: Handle, entry: *mut ProcessEntry32W) -> i32;
    }

    unsafe {
        // 1. Trim Rust backend process working set
        let _ = SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);

        if browser_pid == 0 {
            return;
        }

        // 2. Collect ONLY processes belonging to this app's WebView2 process tree
        let self_pid = GetCurrentProcessId();
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap.is_null() || snap == INVALID_HANDLE_VALUE {
            return;
        }

        let mut target_pids: Vec<u32> = Vec::with_capacity(8);
        let mut entry: ProcessEntry32W = zeroed();
        entry.dw_size = size_of::<ProcessEntry32W>() as u32;

        if Process32FirstW(snap, &mut entry) != 0 {
            loop {
                let pid = entry.th32_process_id;
                let ppid = entry.th32_parent_process_id;
                if pid == browser_pid || ppid == browser_pid || ppid == self_pid {
                    target_pids.push(pid);
                }
                if Process32NextW(snap, &mut entry) == 0 {
                    break;
                }
            }
        }
        CloseHandle(snap);

        // 3. Trim each owned WebView2 process working set
        for pid in target_pids {
            let handle = OpenProcess(
                PROCESS_SET_QUOTA | PROCESS_QUERY_LIMITED_INFORMATION,
                0,
                pid,
            );
            if !handle.is_null() {
                let _ = SetProcessWorkingSetSize(handle, usize::MAX, usize::MAX);
                CloseHandle(handle);
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
pub fn trim_app_memory(_browser_pid: u32) {}
