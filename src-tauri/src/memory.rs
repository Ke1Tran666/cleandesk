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

/// Trims unused working-set pages from the Rust host process.
/// WebView2 child processes are managed via official ICoreWebView2_19::SetMemoryUsageTargetLevel
/// and ICoreWebView2_3::TrySuspend without cross-process enumeration or OpenProcess handles.
#[cfg(target_os = "windows")]
pub fn trim_app_memory(_browser_pid: u32) {
    use std::ffi::c_void;

    type Handle = *mut c_void;

    #[link(name = "kernel32")]
    extern "system" {
        fn GetCurrentProcess() -> Handle;
        fn SetProcessWorkingSetSize(process: Handle, min: usize, max: usize) -> i32;
    }

    unsafe {
        let _ = SetProcessWorkingSetSize(GetCurrentProcess(), usize::MAX, usize::MAX);
    }
}

#[cfg(not(target_os = "windows"))]
pub fn trim_app_memory(_browser_pid: u32) {}
