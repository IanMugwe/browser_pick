//! Browser and profile discovery (specification §5.2, §5.3, §9).
//!
//! Each supported browser is described by a [`BrowserAdapter`]. Discovery
//! asks the operating system where a browser is installed (through an
//! [`AppLocator`]), then asks the adapter for the browser's profiles.
//!
//! Security (specification §5.3, §11): adapters read only the browser's profile
//! *list* (Chromium `Local State`, Firefox `profiles.ini`) and keep only
//! profile names and directories. They never open cookie, password, history
//! or token stores.

mod chromium;
mod firefox;
mod safari;

use std::path::{Path, PathBuf};

use serde::Serialize;

pub use chromium::ChromiumAdapter;
pub use firefox::FirefoxAdapter;
pub use safari::SafariAdapter;

/// The browser family, which decides how profiles are discovered and launched.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum BrowserEngine {
    Chromium,
    Firefox,
    Safari,
}

/// Whether Browser Pick can open a URL in a specific profile of this browser.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ProfileSupport {
    /// Profiles are discovered and can be targeted when launching.
    Supported,
    /// The browser offers no supported way to target a profile; links open
    /// in whichever profile the browser chooses.
    Unsupported,
}

/// A browser record (specification §9).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Browser {
    /// Stable identifier, e.g. `chrome`.
    pub id: String,
    pub name: String,
    pub engine: BrowserEngine,
    /// macOS bundle identifier used to locate the application.
    pub bundle_id: String,
    /// True when the application and its executable were both found.
    pub installed: bool,
    pub app_path: Option<PathBuf>,
    pub executable_path: Option<PathBuf>,
    pub profile_support: ProfileSupport,
    pub profiles: Vec<BrowserProfile>,
    /// Set when the browser is installed but its profile list could not be read.
    pub profile_error: Option<String>,
}

/// A browser profile record (specification §9).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserProfile {
    /// Unique across browsers: `<browser id>:<profile identifier>`.
    pub id: String,
    pub browser_id: String,
    /// The browser's native identifier, used when launching: the profile
    /// directory name for Chromium, the `profiles.ini` path for Firefox.
    pub profile_identifier: String,
    /// The name the user sees in the browser.
    pub display_name: String,
    /// Absolute path of the profile directory.
    pub location: PathBuf,
    /// False when the browser lists the profile but its directory is missing.
    pub available: bool,
}

/// Why a browser's profile list could not be read. Messages are shown to the
/// user, so they never include file contents.
#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum ProfileDiscoveryError {
    #[error("the browser's profile list could not be read")]
    Unreadable,
    #[error("the browser's profile list is not in the expected format")]
    Malformed,
}

/// Paths shared by all adapters.
#[derive(Debug, Clone)]
pub struct DiscoveryContext {
    /// The user's Application Support directory, as reported by the OS.
    pub app_support_dir: PathBuf,
}

/// Knowledge about one browser: how to identify it and find its profiles.
pub trait BrowserAdapter: Send + Sync {
    fn id(&self) -> &'static str;
    fn name(&self) -> &'static str;
    fn engine(&self) -> BrowserEngine;
    fn bundle_id(&self) -> &'static str;
    fn profile_support(&self) -> ProfileSupport;

    /// Lists the browser's profiles. A browser that has never been run has no
    /// profile list yet; that is `Ok(vec![])`, not an error.
    fn discover_profiles(
        &self,
        ctx: &DiscoveryContext,
    ) -> Result<Vec<BrowserProfile>, ProfileDiscoveryError>;
}

/// Where an application is installed.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstalledApp {
    pub app_path: PathBuf,
    pub executable_path: Option<PathBuf>,
}

/// Finds installed applications by bundle identifier. Implemented with
/// Launch Services on macOS; replaced by a fake in tests.
pub trait AppLocator {
    fn locate(&self, bundle_id: &str) -> Option<InstalledApp>;
}

/// The browsers Browser Pick currently supports (specification §5.2).
pub fn supported_adapters() -> Vec<Box<dyn BrowserAdapter>> {
    vec![
        Box::new(ChromiumAdapter::chrome()),
        Box::new(ChromiumAdapter::brave()),
        Box::new(FirefoxAdapter),
        Box::new(SafariAdapter),
    ]
}

/// Discovers every supported browser. Never fails as a whole: a missing
/// browser is reported as not installed, and a broken profile list is
/// reported on that browser only.
pub fn discover(
    adapters: &[Box<dyn BrowserAdapter>],
    locator: &dyn AppLocator,
    ctx: &DiscoveryContext,
) -> Vec<Browser> {
    adapters
        .iter()
        .map(|adapter| discover_one(adapter.as_ref(), locator, ctx))
        .collect()
}

fn discover_one(
    adapter: &dyn BrowserAdapter,
    locator: &dyn AppLocator,
    ctx: &DiscoveryContext,
) -> Browser {
    let app = locator.locate(adapter.bundle_id());
    let executable_path = app
        .as_ref()
        .and_then(|a| a.executable_path.clone())
        .filter(|p| p.is_file());
    let installed = executable_path.is_some();

    let (profiles, profile_error) =
        if installed && adapter.profile_support() == ProfileSupport::Supported {
            match adapter.discover_profiles(ctx) {
                Ok(profiles) => (profiles, None),
                Err(err) => (Vec::new(), Some(err.to_string())),
            }
        } else {
            (Vec::new(), None)
        };

    Browser {
        id: adapter.id().to_owned(),
        name: adapter.name().to_owned(),
        engine: adapter.engine(),
        bundle_id: adapter.bundle_id().to_owned(),
        installed,
        app_path: app.map(|a| a.app_path),
        executable_path,
        profile_support: adapter.profile_support(),
        profiles,
        profile_error,
    }
}

/// True if `name` is a single, plain path component. Profile identifiers come
/// from files other programs write, so they are checked before being joined
/// onto a path or, later, passed to a browser as an argument.
fn is_plain_component(name: &str) -> bool {
    !name.is_empty()
        && name != "."
        && name != ".."
        && !name.contains('/')
        && !name.contains('\\')
        && !name.contains('\0')
}

/// True if `rel` is a relative path that stays inside the directory it is
/// joined onto (no `..`, no absolute paths).
fn is_contained_relative_path(rel: &str) -> bool {
    let path = Path::new(rel);
    !rel.is_empty()
        && !rel.contains('\0')
        && path.is_relative()
        && path
            .components()
            .all(|c| matches!(c, std::path::Component::Normal(_)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::fs;

    struct FakeLocator(HashMap<&'static str, InstalledApp>);

    impl AppLocator for FakeLocator {
        fn locate(&self, bundle_id: &str) -> Option<InstalledApp> {
            self.0.get(bundle_id).cloned()
        }
    }

    /// Creates `<root>/<name>.app/Contents/MacOS/<name>` and returns its location.
    fn fake_app(root: &Path, name: &str) -> InstalledApp {
        let app_path = root.join(format!("{name}.app"));
        let exe = app_path.join("Contents/MacOS").join(name);
        fs::create_dir_all(exe.parent().unwrap()).unwrap();
        fs::write(&exe, b"").unwrap();
        InstalledApp {
            app_path,
            executable_path: Some(exe),
        }
    }

    fn ctx(dir: &Path) -> DiscoveryContext {
        DiscoveryContext {
            app_support_dir: dir.to_path_buf(),
        }
    }

    #[test]
    fn reports_every_supported_browser_as_not_installed_when_none_are_found() {
        let support = tempfile::tempdir().unwrap();
        let browsers = discover(
            &supported_adapters(),
            &FakeLocator(HashMap::new()),
            &ctx(support.path()),
        );

        let ids: Vec<_> = browsers.iter().map(|b| b.id.as_str()).collect();
        assert_eq!(ids, ["chrome", "brave", "firefox", "safari"]);
        for b in &browsers {
            assert!(!b.installed, "{} should not be installed", b.id);
            assert!(b.profiles.is_empty());
            assert_eq!(b.profile_error, None);
        }
    }

    #[test]
    fn app_without_its_executable_is_not_installed() {
        let apps = tempfile::tempdir().unwrap();
        let support = tempfile::tempdir().unwrap();
        let locator = FakeLocator(HashMap::from([(
            "com.google.Chrome",
            InstalledApp {
                app_path: apps.path().join("Google Chrome.app"),
                executable_path: Some(apps.path().join("missing")),
            },
        )]));

        let browsers = discover(
            &[Box::new(ChromiumAdapter::chrome()) as Box<dyn BrowserAdapter>],
            &locator,
            &ctx(support.path()),
        );

        assert!(!browsers[0].installed);
        assert_eq!(browsers[0].executable_path, None);
        assert!(browsers[0].app_path.is_some());
    }

    #[test]
    fn installed_browser_reports_paths_and_profiles() {
        let apps = tempfile::tempdir().unwrap();
        let support = tempfile::tempdir().unwrap();
        let data = support.path().join("Google/Chrome");
        fs::create_dir_all(data.join("Default")).unwrap();
        fs::write(
            data.join("Local State"),
            r#"{"profile":{"info_cache":{"Default":{"name":"Work"}}}}"#,
        )
        .unwrap();
        let app = fake_app(apps.path(), "Google Chrome");
        let locator = FakeLocator(HashMap::from([("com.google.Chrome", app.clone())]));

        let browsers = discover(
            &[Box::new(ChromiumAdapter::chrome()) as Box<dyn BrowserAdapter>],
            &locator,
            &ctx(support.path()),
        );

        let chrome = &browsers[0];
        assert!(chrome.installed);
        assert_eq!(chrome.app_path, Some(app.app_path));
        assert_eq!(chrome.executable_path, app.executable_path);
        assert_eq!(chrome.profiles.len(), 1);
        assert_eq!(chrome.profiles[0].display_name, "Work");
    }

    #[test]
    fn broken_profile_list_is_reported_on_that_browser_only() {
        let apps = tempfile::tempdir().unwrap();
        let support = tempfile::tempdir().unwrap();
        let chrome_data = support.path().join("Google/Chrome");
        fs::create_dir_all(&chrome_data).unwrap();
        fs::write(chrome_data.join("Local State"), "not json").unwrap();
        let brave_data = support.path().join("BraveSoftware/Brave-Browser");
        fs::create_dir_all(brave_data.join("Default")).unwrap();
        fs::write(
            brave_data.join("Local State"),
            r#"{"profile":{"info_cache":{"Default":{"name":"Personal"}}}}"#,
        )
        .unwrap();
        let locator = FakeLocator(HashMap::from([
            ("com.google.Chrome", fake_app(apps.path(), "Google Chrome")),
            ("com.brave.Browser", fake_app(apps.path(), "Brave Browser")),
        ]));

        let browsers = discover(
            &[
                Box::new(ChromiumAdapter::chrome()) as Box<dyn BrowserAdapter>,
                Box::new(ChromiumAdapter::brave()),
            ],
            &locator,
            &ctx(support.path()),
        );

        assert_eq!(
            browsers[0].profile_error.as_deref(),
            Some("the browser's profile list is not in the expected format")
        );
        assert!(browsers[0].profiles.is_empty());
        assert_eq!(browsers[1].profile_error, None);
        assert_eq!(browsers[1].profiles[0].display_name, "Personal");
    }

    #[test]
    fn safari_is_installed_without_profiles() {
        let apps = tempfile::tempdir().unwrap();
        let support = tempfile::tempdir().unwrap();
        let locator = FakeLocator(HashMap::from([(
            "com.apple.Safari",
            fake_app(apps.path(), "Safari"),
        )]));

        let browsers = discover(
            &[Box::new(SafariAdapter) as Box<dyn BrowserAdapter>],
            &locator,
            &ctx(support.path()),
        );

        assert!(browsers[0].installed);
        assert_eq!(browsers[0].profile_support, ProfileSupport::Unsupported);
        assert!(browsers[0].profiles.is_empty());
        assert_eq!(browsers[0].profile_error, None);
    }

    #[test]
    fn browser_serializes_with_camel_case_keys() {
        let browser = Browser {
            id: "safari".into(),
            name: "Safari".into(),
            engine: BrowserEngine::Safari,
            bundle_id: "com.apple.Safari".into(),
            installed: false,
            app_path: None,
            executable_path: None,
            profile_support: ProfileSupport::Unsupported,
            profiles: vec![],
            profile_error: None,
        };
        assert_eq!(
            serde_json::to_value(&browser).unwrap(),
            serde_json::json!({
                "id": "safari",
                "name": "Safari",
                "engine": "safari",
                "bundleId": "com.apple.Safari",
                "installed": false,
                "appPath": null,
                "executablePath": null,
                "profileSupport": "unsupported",
                "profiles": [],
                "profileError": null
            })
        );
    }

    #[test]
    fn plain_component_rejects_path_tricks() {
        assert!(is_plain_component("Profile 1"));
        assert!(is_plain_component("Default"));
        for bad in ["", ".", "..", "../x", "a/b", "a\\b", "a\0b"] {
            assert!(!is_plain_component(bad), "{bad:?} should be rejected");
        }
    }

    #[test]
    fn contained_relative_path_rejects_escapes() {
        assert!(is_contained_relative_path("Profiles/abc.default"));
        for bad in ["", "/abs/path", "../x", "Profiles/../../x", "./x", "a\0b"] {
            assert!(
                !is_contained_relative_path(bad),
                "{bad:?} should be rejected"
            );
        }
    }
}
