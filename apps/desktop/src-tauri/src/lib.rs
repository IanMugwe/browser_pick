//! Browser Pick — Tauri backend.
//!
//! Module layout (see `docs/architecture.md`):
//! - `browsers`: browser adapters and discovery (OS-independent logic)
//! - `router`: incoming links: validation and the request queue
//! - `platform`: operating-system integration (macOS)
//! - `commands`: the IPC surface exposed to the frontend
//! - `error`: errors returned over IPC

pub mod browsers;
mod commands;
mod error;
pub mod platform;
pub mod router;

use std::sync::Mutex;

/// Adds Browser Pick's state and IPC commands to a builder. This is the
/// single list of commands exposed to the frontend; it is shared by the app
/// and the IPC integration tests.
pub fn configure<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    builder
        .manage::<router::SharedQueue>(Mutex::new(router::RequestQueue::new()))
        .invoke_handler(tauri::generate_handler![
            commands::get_app_info,
            commands::discover_browsers,
            commands::get_queue,
            commands::finish_request,
            commands::get_default_browser_status,
            commands::set_as_default_browser,
        ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = configure(tauri::Builder::default())
        .build(tauri::generate_context!())
        .expect("error while building Browser Pick");

    app.run(|_handle, _event| {
        // Links from other apps: delivered when a link launches Browser Pick
        // and while it is already running (README §5.1).
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = _event {
            router::receive_urls(_handle, &urls);
        }
    });
}
