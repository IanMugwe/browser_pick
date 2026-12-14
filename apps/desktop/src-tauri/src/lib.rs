//! Browser Pick — Tauri backend.
//!
//! Module layout (see `docs/architecture.md`):
//! - `browsers`: browser adapters and discovery (OS-independent logic)
//! - `platform`: operating-system integration (macOS)
//! - `commands`: the IPC surface exposed to the frontend
//! - `error`: errors returned over IPC

pub mod browsers;
mod commands;
mod error;
pub mod platform;

/// Registers every IPC command. The single list of commands exposed to the
/// frontend; shared by the app and the IPC integration tests.
pub fn register_commands<R: tauri::Runtime>(builder: tauri::Builder<R>) -> tauri::Builder<R> {
    builder.invoke_handler(tauri::generate_handler![
        commands::get_app_info,
        commands::discover_browsers
    ])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    register_commands(tauri::Builder::default())
        .run(tauri::generate_context!())
        .expect("error while running Browser Pick");
}
