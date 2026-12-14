//! User preferences, stored as local JSON (specification §5.5, §7, §9, §11.10).
//!
//! The file follows the specification §9 shape:
//!
//! ```json
//! {
//!   "preferences": { "routingMode": "ask", "rememberChoice": false,
//!                    "defaultBrowser": null, "defaultProfile": null },
//!   "security":    { "allowHttp": true, "allowHttps": true, "logUrls": false }
//! }
//! ```
//!
//! - `routingMode` is `"ask"` (the default) or `"remembered"`.
//!   `rememberChoice` is kept equal to `routingMode == "remembered"`.
//! - `defaultBrowser` / `defaultProfile` hold browser and profile ids.
//! - `allowHttp` / `allowHttps` are enforced when links arrive.
//! - `logUrls` has no effect: Browser Pick never logs URLs.
//!
//! Missing fields take their defaults and unknown fields are ignored, so
//! older or hand-edited files still load. A file that can't be read is not
//! overwritten until the user changes a preference; until then Browser Pick
//! asks every time. The saved choice only changes when the user changes it
//! (specification §5.5: never silently).

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RoutingMode {
    #[default]
    Ask,
    Remembered,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct RoutingPreferences {
    pub routing_mode: RoutingMode,
    pub remember_choice: bool,
    pub default_browser: Option<String>,
    pub default_profile: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct SecurityPreferences {
    pub allow_http: bool,
    pub allow_https: bool,
    pub log_urls: bool,
}

impl Default for SecurityPreferences {
    fn default() -> Self {
        Self {
            allow_http: true,
            allow_https: true,
            log_urls: false,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Preferences {
    pub preferences: RoutingPreferences,
    pub security: SecurityPreferences,
}

/// A saved browser (and optional profile) to use without asking.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RememberedChoice {
    pub browser_id: String,
    pub profile_id: Option<String>,
}

impl Preferences {
    /// The remembered choice, if Browser Pick should use it.
    pub fn remembered(&self) -> Option<RememberedChoice> {
        let p = &self.preferences;
        match (p.routing_mode, &p.default_browser) {
            (RoutingMode::Remembered, Some(browser_id)) => Some(RememberedChoice {
                browser_id: browser_id.clone(),
                profile_id: p.default_profile.clone(),
            }),
            _ => None,
        }
    }

    pub fn remember(&mut self, browser_id: &str, profile_id: Option<&str>) {
        self.preferences = RoutingPreferences {
            routing_mode: RoutingMode::Remembered,
            remember_choice: true,
            default_browser: Some(browser_id.to_owned()),
            default_profile: profile_id.map(str::to_owned),
        };
    }

    /// Back to the default: ask every time, with no saved choice.
    pub fn ask_every_time(&mut self) {
        self.preferences = RoutingPreferences::default();
    }
}

/// Why the preferences file couldn't be used.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum PreferencesError {
    #[error("Browser Pick couldn't read its saved preferences")]
    Unreadable,
    #[error("Browser Pick's saved preferences are damaged")]
    Malformed,
    #[error("Browser Pick couldn't save its preferences")]
    NotSaved,
}

/// Preferences loaded from disk, with the path they are saved to.
pub struct PreferencesStore {
    path: PathBuf,
    state: Mutex<(Preferences, Option<PreferencesError>)>,
}

impl PreferencesStore {
    /// Loads preferences, falling back to defaults if the file is missing
    /// (first run) or can't be used (reported by [`Self::load_problem`]).
    pub fn load(path: PathBuf) -> Self {
        let (prefs, problem) = match std::fs::read_to_string(&path) {
            Ok(text) => match serde_json::from_str::<Preferences>(&text) {
                Ok(prefs) => (prefs, None),
                Err(_) => (Preferences::default(), Some(PreferencesError::Malformed)),
            },
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => (Preferences::default(), None),
            Err(_) => (Preferences::default(), Some(PreferencesError::Unreadable)),
        };
        Self {
            path,
            state: Mutex::new((prefs, problem)),
        }
    }

    pub fn get(&self) -> Preferences {
        self.lock().0.clone()
    }

    pub fn load_problem(&self) -> Option<PreferencesError> {
        self.lock().1
    }

    /// Applies `change` and saves. Nothing changes in memory if saving fails.
    pub fn update(
        &self,
        change: impl FnOnce(&mut Preferences),
    ) -> Result<Preferences, PreferencesError> {
        let mut state = self.lock();
        let mut next = state.0.clone();
        change(&mut next);
        write_atomically(&self.path, &next).map_err(|_| PreferencesError::NotSaved)?;
        *state = (next.clone(), None);
        Ok(next)
    }

    fn lock(&self) -> std::sync::MutexGuard<'_, (Preferences, Option<PreferencesError>)> {
        self.state
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner)
    }
}

/// Writes to a temporary file, then renames it over the real one, so a crash
/// mid-write never leaves a half-written preferences file.
fn write_atomically(path: &Path, prefs: &Preferences) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let tmp = path.with_extension("json.tmp");
    let mut json = serde_json::to_vec_pretty(prefs).map_err(std::io::Error::other)?;
    json.push(b'\n');
    std::fs::write(&tmp, json)?;
    std::fs::rename(&tmp, path)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn store_in(dir: &Path) -> PreferencesStore {
        PreferencesStore::load(dir.join("preferences.json"))
    }

    #[test]
    fn defaults_match_the_readme() {
        assert_eq!(
            serde_json::to_value(Preferences::default()).unwrap(),
            serde_json::json!({
                "preferences": {
                    "routingMode": "ask", "rememberChoice": false,
                    "defaultBrowser": null, "defaultProfile": null
                },
                "security": { "allowHttp": true, "allowHttps": true, "logUrls": false }
            })
        );
    }

    #[test]
    fn first_run_uses_defaults_without_a_problem() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(dir.path());
        assert_eq!(store.get(), Preferences::default());
        assert_eq!(store.load_problem(), None);
        assert!(
            !dir.path().join("preferences.json").exists(),
            "nothing written yet"
        );
    }

    #[test]
    fn remembering_saves_and_reloads() {
        let dir = tempfile::tempdir().unwrap();
        store_in(dir.path())
            .update(|p| p.remember("chrome", Some("chrome:Profile 1")))
            .unwrap();

        let reloaded = store_in(dir.path());
        assert_eq!(
            reloaded.get().remembered(),
            Some(RememberedChoice {
                browser_id: "chrome".into(),
                profile_id: Some("chrome:Profile 1".into())
            })
        );
        let saved: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(dir.path().join("preferences.json")).unwrap())
                .unwrap();
        assert_eq!(saved["preferences"]["routingMode"], "remembered");
        assert_eq!(saved["preferences"]["rememberChoice"], true);
        assert!(!dir.path().join("preferences.json.tmp").exists());
    }

    #[test]
    fn ask_every_time_clears_the_saved_choice() {
        let dir = tempfile::tempdir().unwrap();
        let store = store_in(dir.path());
        store.update(|p| p.remember("safari", None)).unwrap();
        store.update(Preferences::ask_every_time).unwrap();
        assert_eq!(
            store_in(dir.path()).get().preferences,
            RoutingPreferences::default()
        );
    }

    #[test]
    fn remembered_mode_without_a_browser_means_ask() {
        let mut p = Preferences::default();
        p.preferences.routing_mode = RoutingMode::Remembered;
        assert_eq!(p.remembered(), None);
    }

    #[test]
    fn partial_and_unknown_fields_load() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(
            dir.path().join("preferences.json"),
            r#"{"preferences":{"routingMode":"remembered","defaultBrowser":"safari"},"future":1}"#,
        )
        .unwrap();
        let store = store_in(dir.path());
        assert_eq!(store.load_problem(), None);
        assert_eq!(store.get().remembered().unwrap().browser_id, "safari");
        assert!(store.get().security.allow_https);
    }

    #[test]
    fn damaged_file_falls_back_to_asking_and_is_kept_until_the_user_saves() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("preferences.json");
        fs::write(&path, "{ not json").unwrap();

        let store = store_in(dir.path());
        assert_eq!(store.load_problem(), Some(PreferencesError::Malformed));
        assert_eq!(store.get().remembered(), None);
        assert_eq!(
            fs::read_to_string(&path).unwrap(),
            "{ not json",
            "not overwritten"
        );

        store.update(|p| p.remember("chrome", None)).unwrap();
        assert_eq!(store.load_problem(), None);
        assert_eq!(
            store_in(dir.path()).get().remembered().unwrap().browser_id,
            "chrome"
        );
    }

    #[test]
    fn invalid_values_are_treated_as_damaged() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(
            dir.path().join("preferences.json"),
            r#"{"preferences":{"routingMode":"sometimes"}}"#,
        )
        .unwrap();
        assert_eq!(
            store_in(dir.path()).load_problem(),
            Some(PreferencesError::Malformed)
        );
    }

    #[test]
    fn failed_save_changes_nothing() {
        let dir = tempfile::tempdir().unwrap();
        // A directory where the file should be makes the rename fail.
        fs::create_dir_all(dir.path().join("preferences.json")).unwrap();
        let store = store_in(dir.path());
        assert_eq!(
            store.update(|p| p.remember("chrome", None)),
            Err(PreferencesError::NotSaved)
        );
        assert_eq!(store.get().remembered(), None);
    }
}
