//! Commands exposed to the frontend over Tauri IPC.
//!
//! Every command registered here is callable from the webview, so keep
//! this surface minimal and never return sensitive data.

use serde::Serialize;

use tauri::{AppHandle, Runtime, State};

use crate::browsers::Browser;
use crate::error::AppError;
use crate::launch::{plan_launch, resolve_selection};
use crate::platform::{self, DefaultBrowserStatus};
use crate::preferences::{PreferencesStore, RememberedChoice, RoutingMode};
use crate::router::{self, QueueSnapshot, SharedQueue};
use crate::system::SharedSystem;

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
pub fn get_app_info<R: Runtime>(app: AppHandle<R>) -> AppInfo {
    AppInfo::from_package_info(app.package_info())
}

/// Discovers supported browsers and their profiles (specification §5.2, §5.3).
#[tauri::command(async)]
pub fn discover_browsers(system: State<'_, SharedSystem>) -> Result<Vec<Browser>, AppError> {
    system.discover_browsers()
}

/// The queue state: the link the user should be asked about now, if any
/// (specification §5.7). The frontend calls this on startup, so links that arrived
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

/// Removes a request without opening it (Cancel, or Dismiss for a rejected
/// link), then moves on to the next one. Returns false if it was already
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
        router::after_user_finished(&app);
    }
    removed
}

/// Opens the waiting link `id` in the chosen browser and profile
/// (specification §5.1 step 6, §5.4 E), and saves the choice if `remember` is set (§5.5).
///
/// The choice is checked against freshly discovered browsers; the frontend
/// sends only ids. If launching fails, the link stays in the queue so the
/// user can try again or choose another browser.
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn open_request<R: Runtime>(
    app: AppHandle<R>,
    queue: State<'_, SharedQueue>,
    system: State<'_, SharedSystem>,
    preferences: State<'_, PreferencesStore>,
    id: u64,
    browser_id: String,
    profile_id: Option<String>,
    remember: bool,
) -> Result<(), AppError> {
    let browsers = system.discover_browsers()?;
    let (browser, profile) = resolve_selection(&browsers, &browser_id, profile_id.as_deref())
        .map_err(AppError::Selection)?;

    let url = router::lock(&queue)
        .begin_opening(id, false)
        .ok_or(AppError::RequestNotFound)?;
    router::notify_queue_changed(&app, router::lock(&queue).snapshot());

    if system.launch(&plan_launch(browser, profile, &url)).is_err() {
        let snapshot = {
            let mut q = router::lock(&queue);
            q.ask_user(id, None);
            q.snapshot()
        };
        router::notify_queue_changed(&app, snapshot);
        return Err(AppError::LaunchFailed(browser.name.clone()));
    }

    let snapshot = {
        let mut q = router::lock(&queue);
        q.finish(id);
        q.snapshot()
    };
    router::notify_queue_changed(&app, snapshot);

    let saved = if remember {
        let profile_id = profile.map(|p| p.id.as_str());
        preferences
            .update(|p| p.remember(&browser.id, profile_id))
            .map(|_| ())
    } else {
        Ok(())
    };
    router::after_user_finished(&app);
    saved.map_err(AppError::ChoiceNotSaved)
}

/// How links are routed, for display.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RoutingView {
    pub routing_mode: RoutingMode,
    pub remembered: Option<RememberedChoice>,
    /// Set when the saved preferences couldn't be read.
    pub problem: Option<String>,
}

fn routing_view(store: &PreferencesStore) -> RoutingView {
    let prefs = store.get();
    RoutingView {
        routing_mode: prefs.preferences.routing_mode,
        remembered: prefs.remembered(),
        problem: store.load_problem().map(|e| e.to_string()),
    }
}

#[tauri::command]
pub fn get_routing(preferences: State<'_, PreferencesStore>) -> RoutingView {
    routing_view(&preferences)
}

/// Forgets the remembered choice and asks every time again (specification §5.5).
#[tauri::command]
pub fn ask_every_time(preferences: State<'_, PreferencesStore>) -> Result<RoutingView, AppError> {
    preferences
        .update(|p| p.ask_every_time())
        .map_err(AppError::Preferences)?;
    Ok(routing_view(&preferences))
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
