//! Browser Pick — Tauri backend.
//!
//! Module layout (see `docs/architecture.md`):
//! - `browsers`: browser adapters and discovery (OS-independent logic)
//! - `launch`: choosing what to launch for a browser and profile
//! - `preferences`: saved preferences (local JSON)
//! - `router`: incoming links: validation, the request queue, dispatching
//! - `system`: the OS services above, behind a trait (faked in tests)
//! - `platform`: operating-system integration (macOS)
//! - `commands`: the IPC surface exposed to the frontend
//! - `error`: errors returned over IPC

pub mod browsers;
mod commands;
pub mod error;
pub mod launch;
pub mod platform;
pub mod preferences;
pub mod router;
pub mod system;

use std::sync::{Arc, Mutex};

use tauri::Manager;

/// Command-line flag used by `scripts/install.sh`: ask macOS to make
/// Browser Pick the default web browser, print the outcome, and quit.
/// macOS shows its own confirmation; nothing changes unless the user agrees.
pub const MAKE_DEFAULT_FLAG: &str = "--make-default";

/// File name of the preferences, inside the app's configuration folder
/// (`~/Library/Application Support/dev.browserpick.desktop/`).
pub const PREFERENCES_FILE: &str = "preferences.json";

/// Adds Browser Pick's state and IPC commands to a builder. This is the
/// single list of commands exposed to the frontend; it is shared by the app
/// and the IPC integration tests. Preferences are added separately
/// ([`preferences::PreferencesStore`]), because their location depends on
/// the app.
pub fn configure<R: tauri::Runtime>(
    builder: tauri::Builder<R>,
    system: system::SharedSystem,
) -> tauri::Builder<R> {
    builder
        .manage::<router::SharedQueue>(Mutex::new(router::RequestQueue::new()))
        .manage(system)
        .manage(router::Dispatcher::default())
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::discover_browsers,
            commands::get_queue,
            commands::finish_request,
            commands::open_request,
            commands::get_routing,
            commands::ask_every_time,
            commands::get_default_browser_status,
            commands::set_as_default_browser,
        ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let make_default = std::env::args().skip(1).any(|a| a == MAKE_DEFAULT_FLAG);
    let app = configure(tauri::Builder::default(), Arc::new(system::MacSystem))
        .setup(move |app| {
            let path = app.path().app_config_dir()?.join(PREFERENCES_FILE);
            app.manage(preferences::PreferencesStore::load(path));
            // A regular app cannot show a window over another app's
            // full-screen Space; an accessory app (no Dock icon) can.
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);
            #[cfg(target_os = "macos")]
            if let Some(window) = app.get_webview_window("main")
                && let Ok(ns_window) = window.ns_window()
            {
                // SAFETY: Tauri's NSWindow pointer; setup runs on the main thread.
                unsafe { platform::show_on_active_space(ns_window) };
            }
            #[cfg(target_os = "macos")]
            if make_default {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.hide();
                }
                let handle = app.handle().clone();
                // Off the main thread: the main thread must keep running the
                // event loop while macOS shows its confirmation.
                std::thread::spawn(move || handle.exit(make_default_from_cli()));
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building Browser Pick");

    app.run(|_handle, _event| {
        #[cfg(target_os = "macos")]
        match _event {
            // Links from other apps: delivered when a link launches Browser
            // Pick and while it is already running (specification §5.1).
            tauri::RunEvent::Opened { urls } => router::receive_urls(_handle, &urls),
            // Dock icon clicked while the window is hidden.
            tauri::RunEvent::Reopen { .. } => router::show_main_window(_handle),
            _ => {}
        }
    });
}

/// `--make-default`: returns the process exit code.
#[cfg(target_os = "macos")]
fn make_default_from_cli() -> i32 {
    let status = platform::default_browser_status();
    if status.is_default {
        println!("Browser Pick is already your default web browser.");
        return 0;
    }
    if status.can_become_default {
        println!("macOS will ask you to confirm. Choose \"Use Browser Pick\".");
    }
    match platform::set_as_default_browser() {
        Ok(()) if platform::default_browser_status().is_default => {
            println!("Browser Pick is now your default web browser.");
            0
        }
        Ok(()) => {
            eprintln!("macOS reported success, but Browser Pick is not the default web browser.");
            1
        }
        Err(e) => {
            eprintln!("{}.", error::AppError::from(e));
            1
        }
    }
}
