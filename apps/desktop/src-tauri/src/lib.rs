//! Browser Pick — Tauri backend.
//!
//! Phase 1 establishes the application shell only. Feature modules
//! (browser discovery, routing, URL handling, preferences) are added in
//! the phases that implement them; see `docs/architecture.md`.

mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![commands::get_app_info])
        .run(tauri::generate_context!())
        .expect("error while running Browser Pick");
}
