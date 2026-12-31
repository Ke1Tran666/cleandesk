use tauri::{Theme, WebviewWindow};

/// Applies native OS window backdrop matched to both theme (dark/light) and
/// surface material (`default`, `glass`, `crystal`, `frosted`) while preserving
/// crisp, high-contrast native window titlebar controls (`—`, `❐`, `✕`).
pub fn apply_window_backdrop(window: &WebviewWindow, is_dark: bool, surface_style: &str) {
    let target_theme = if is_dark { Theme::Dark } else { Theme::Light };
    let _ = window.set_theme(Some(target_theme));

    #[cfg(target_os = "windows")]
    apply_windows_backdrop(window, is_dark, surface_style);

    #[cfg(target_os = "macos")]
    apply_macos_backdrop(window, surface_style);

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = surface_style;
    }
}

#[cfg(target_os = "windows")]
const fn rgb_to_colorref(r: u8, g: u8, b: u8) -> u32 {
    (r as u32) | ((g as u32) << 8) | ((b as u32) << 16)
}

#[cfg(target_os = "windows")]
fn apply_windows_backdrop(window: &WebviewWindow, is_dark: bool, surface_style: &str) {
    use std::ffi::c_void;
    use std::mem::size_of;
    use std::ptr::{null, null_mut};
    use tauri::window::{Color, Effect, EffectsBuilder};

    #[repr(C)]
    struct Margins {
        cx_left_width: i32,
        cx_right_width: i32,
        cy_top_height: i32,
        cy_bottom_height: i32,
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(
            hwnd: *mut c_void,
            dw_attribute: u32,
            pv_attribute: *const c_void,
            cb_attribute: u32,
        ) -> i32;
        fn DwmExtendFrameIntoClientArea(hwnd: *mut c_void, p_mar_inset: *const Margins) -> i32;
    }

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowPos(
            hwnd: *mut c_void,
            hwnd_insert_after: *mut c_void,
            x: i32,
            y: i32,
            cx: i32,
            cy: i32,
            u_flags: u32,
        ) -> i32;
        fn RedrawWindow(
            hwnd: *mut c_void,
            lprc_update: *const c_void,
            hrgn_update: *mut c_void,
            flags: u32,
        ) -> i32;
    }

    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_CAPTION_COLOR: u32 = 35;
    const DWMWA_TEXT_COLOR: u32 = 36;
    const DWMWA_SYSTEMBACKDROP_TYPE: u32 = 38;

    const DWMSBT_MAINWINDOW: u32 = 2; // Windows 11 Native Mica
    const DWMSBT_TRANSIENTWINDOW: u32 = 3; // Windows 11 Native Acrylic

    const SWP_NOSIZE: u32 = 0x0001;
    const SWP_NOMOVE: u32 = 0x0002;
    const SWP_NOZORDER: u32 = 0x0004;
    const SWP_NOACTIVATE: u32 = 0x0010;
    const SWP_FRAMECHANGED: u32 = 0x0020;

    const RDW_INVALIDATE: u32 = 0x0001;
    const RDW_UPDATENOW: u32 = 0x0100;
    const RDW_FRAME: u32 = 0x0400;

    // Clear any stale legacy SetWindowCompositionAttribute state first so
    // switching Dark <-> Light or surface styles never leaves white-on-white artifacts.
    let _ = window.set_effects(None);

    let mut native_win11_applied = false;

    if let Ok(hwnd) = window.hwnd() {
        let raw_hwnd = hwnd.0;
        let dark_val: i32 = if is_dark { 1 } else { 0 };
        let backdrop_type: u32 = match surface_style {
            "frosted" => DWMSBT_MAINWINDOW,
            _ => DWMSBT_TRANSIENTWINDOW,
        };
        let margins = Margins {
            cx_left_width: -1,
            cx_right_width: -1,
            cy_top_height: -1,
            cy_bottom_height: -1,
        };

        unsafe {
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&dark_val as *const i32).cast::<c_void>(),
                size_of::<i32>() as u32,
            );
            let _ = DwmExtendFrameIntoClientArea(raw_hwnd, &margins);
            let hr = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&backdrop_type as *const u32).cast::<c_void>(),
                size_of::<u32>() as u32,
            );
            native_win11_applied = hr == 0;
        }
    }

    // Legacy Windows 10 / Win11 21H2 fallback when DWMWA_SYSTEMBACKDROP_TYPE is unsupported.
    if !native_win11_applied {
        let mica_fallback = || {
            EffectsBuilder::new()
                .effect(if is_dark {
                    Effect::MicaDark
                } else {
                    Effect::MicaLight
                })
                .build()
        };

        match surface_style {
            "glass" => {
                let tint = if is_dark {
                    Color(12, 16, 28, 72)
                } else {
                    Color(248, 251, 255, 88)
                };
                let glass = EffectsBuilder::new()
                    .effect(Effect::Acrylic)
                    .color(tint)
                    .build();
                if window.set_effects(glass).is_err() {
                    let _ = window.set_effects(mica_fallback());
                }
            }
            "crystal" => {
                let tint = if is_dark {
                    Color(14, 20, 36, 56)
                } else {
                    Color(244, 250, 255, 72)
                };
                let blur = EffectsBuilder::new()
                    .effect(Effect::Blur)
                    .color(tint)
                    .build();
                if window.set_effects(blur).is_err() {
                    let crystal_acrylic = EffectsBuilder::new()
                        .effect(Effect::Acrylic)
                        .color(tint)
                        .build();
                    if window.set_effects(crystal_acrylic).is_err() {
                        let _ = window.set_effects(mica_fallback());
                    }
                }
            }
            "frosted" => {
                if window.set_effects(mica_fallback()).is_err() {
                    let tint = if is_dark {
                        Color(18, 20, 28, 205)
                    } else {
                        Color(244, 246, 250, 215)
                    };
                    let dense_acrylic = EffectsBuilder::new()
                        .effect(Effect::Acrylic)
                        .color(tint)
                        .build();
                    let _ = window.set_effects(dense_acrylic);
                }
            }
            _ => {
                let tint = if is_dark {
                    Color(14, 16, 24, 160)
                } else {
                    Color(246, 247, 251, 175)
                };
                let acrylic = EffectsBuilder::new()
                    .effect(Effect::Acrylic)
                    .color(tint)
                    .build();
                if window.set_effects(acrylic).is_err() {
                    let _ = window.set_effects(mica_fallback());
                }
            }
        }
    }

    // Explicitly set titlebar caption & text colors AFTER backdrop so Windows 11 DWM
    // always renders dark caption icons (`—`, `❐`, `✕`) in Light mode and white icons
    // in Dark mode, then force an immediate non-client frame repaint.
    if let Ok(hwnd) = window.hwnd() {
        let raw_hwnd = hwnd.0;
        let dark_val: i32 = if is_dark { 1 } else { 0 };
        let caption_color: u32 = if is_dark {
            rgb_to_colorref(19, 22, 34)
        } else {
            rgb_to_colorref(241, 243, 249)
        };
        let text_color: u32 = if is_dark {
            rgb_to_colorref(244, 245, 250)
        } else {
            rgb_to_colorref(20, 23, 38)
        };

        unsafe {
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&dark_val as *const i32).cast::<c_void>(),
                size_of::<i32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_CAPTION_COLOR,
                (&caption_color as *const u32).cast::<c_void>(),
                size_of::<u32>() as u32,
            );
            let _ = DwmSetWindowAttribute(
                raw_hwnd,
                DWMWA_TEXT_COLOR,
                (&text_color as *const u32).cast::<c_void>(),
                size_of::<u32>() as u32,
            );
            let _ = SetWindowPos(
                raw_hwnd,
                null_mut(),
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOZORDER | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
            let _ = RedrawWindow(
                raw_hwnd,
                null(),
                null_mut(),
                RDW_FRAME | RDW_INVALIDATE | RDW_UPDATENOW,
            );
        }
    }
}

#[cfg(target_os = "macos")]
fn apply_macos_backdrop(window: &WebviewWindow, surface_style: &str) {
    use tauri::window::{Effect, EffectState, EffectsBuilder};

    let effect = match surface_style {
        "glass" => Effect::HudWindow,
        "crystal" => Effect::Popover,
        "frosted" => Effect::Sidebar,
        _ => Effect::UnderWindowBackground,
    };
    let effects = EffectsBuilder::new()
        .effect(effect)
        .state(EffectState::Active)
        .build();
    let _ = window.set_effects(effects);
}
