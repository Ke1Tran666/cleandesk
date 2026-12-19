use tauri::{Theme, WebviewWindow};

/// Applies native OS window backdrop matched to both theme (dark/light) and
/// surface material (`default`, `glass`, `crystal`, `frosted`) while preserving
/// the native window titlebar.
pub fn apply_window_backdrop(window: &WebviewWindow, is_dark: bool, surface_style: &str) {
    let target_theme = if is_dark { Theme::Dark } else { Theme::Light };
    let _ = window.set_theme(Some(target_theme));

    #[cfg(target_os = "windows")]
    {
        use tauri::window::{Color, Effect, EffectsBuilder};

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
                // Ultra-clear translucent Acrylic so desktop wallpaper shines softly through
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
                // High-clarity crystalline blur with cool tint; falls back to ultra-light Acrylic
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
                // Velvety Windows 11 Mica matte diffusion, falling back to dense matte Acrylic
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

    #[cfg(target_os = "macos")]
    {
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

    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        let _ = surface_style;
    }
}
