//! Commands exposed to the frontend over Tauri IPC.
//!
//! Every command registered here is callable from the webview, so keep
//! this surface minimal and never return sensitive data.

use serde::Serialize;

use tauri::{AppHandle, Runtime, State};

use crate::browsers::{self, Browser, DiscoveryContext};
use crate::error::AppError;
use crate::platform::{self, DefaultBrowserStatus};
use crate::router::{self, QueueSnapshot, SharedQueue};

/// Basic application metadata shown in the UI.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
}

impl AppInfo {
    fn from_package_info(info: &tauri::PackageInfo) -> Self {
        Self {
            name: info.name.clone(),
            version: info.version.to_string(),
        }
    }
}

/// Returns the application name and version from `tauri.conf.json`.
#[tauri::command]
pub fn get_app_info<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> AppInfo {
    AppInfo::from_package_info(app.package_info())
}

/// Discovers supported browsers and their profiles (README §5.2, §5.3).
///
/// Runs off the main thread (`async`) because it reads files from disk.
#[tauri::command(async)]
pub fn discover_browsers() -> Result<Vec<Browser>, AppError> {
    let ctx = DiscoveryContext {
        app_support_dir: platform::application_support_dir()
            .ok_or(AppError::AppSupportDirUnavailable)?,
    };
    Ok(browsers::discover(
        &browsers::supported_adapters(),
        &platform::SystemAppLocator,
        &ctx,
    ))
}

/// The queue state: the link the user should be asked about now, if any
/// (README §5.7). The frontend calls this on startup, so links that arrived
/// before the window loaded are not lost.
#[tauri::command]
pub fn get_queue(queue: State<'_, SharedQueue>) -> QueueSnapshot {
    let queue = router::lock(&queue);
    if cfg!(debug_assertions) {
        // Debug builds only: confirms the window read the queue. Counts only.
        eprintln!(
            "[browser-pick] window read the queue: revision {}, {} waiting",
            queue.snapshot().revision,
            queue.len()
        );
    }
    queue.snapshot()
}

/// Removes a request once the user has dealt with it (opened, cancelled or
/// dismissed), and announces the next one. Returns false if it was already
/// gone.
#[tauri::command]
pub fn finish_request<R: Runtime>(
    app: AppHandle<R>,
    queue: State<'_, SharedQueue>,
    id: u64,
) -> bool {
    let (removed, snapshot) = {
        let mut queue = router::lock(&queue);
        (queue.finish(id), queue.snapshot())
    };
    if removed {
        router::notify_queue_changed(&app, snapshot);
    }
    removed
}

/// Whether Browser Pick is the default web browser.
#[tauri::command(async)]
pub fn get_default_browser_status() -> DefaultBrowserStatus {
    platform::default_browser_status()
}

/// Asks macOS to make Browser Pick the default web browser. macOS shows a
/// confirmation prompt; this returns once the user has answered.
#[tauri::command(async)]
pub fn set_as_default_browser() -> Result<DefaultBrowserStatus, AppError> {
    platform::set_as_default_browser()?;
    Ok(platform::default_browser_status())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package_info(name: &str, version: &str) -> tauri::PackageInfo {
        tauri::PackageInfo {
            name: name.to_owned(),
            version: version.parse().expect("valid semver"),
            authors: "",
            description: "",
            crate_name: "browser-pick",
        }
    }

    #[test]
    fn app_info_is_built_from_package_info() {
        let info = AppInfo::from_package_info(&package_info("Browser Pick", "0.1.0"));
        assert_eq!(
            info,
            AppInfo {
                name: "Browser Pick".into(),
                version: "0.1.0".into(),
            }
        );
    }

    #[test]
    fn app_info_serializes_with_camel_case_keys() {
        let info = AppInfo::from_package_info(&package_info("Browser Pick", "1.2.3-beta.1"));
        let json = serde_json::to_value(&info).expect("serializable");
        assert_eq!(
            json,
            serde_json::json!({ "name": "Browser Pick", "version": "1.2.3-beta.1" })
        );
    }
}
