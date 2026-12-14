//! Chromium-based browsers (Chrome, Brave).
//!
//! Profiles are listed in `<user data dir>/Local State` under
//! `profile.info_cache`, keyed by profile directory name (`Default`,
//! `Profile 1`, …). Chromium launches a profile with
//! `--profile-directory=<directory name>`, so the directory name is the
//! profile identifier; the display name is for the UI only (specification §5.3).
//!
//! `Local State` also holds unrelated data, including the key Chromium uses
//! to encrypt cookies (`os_crypt`). Deserialization keeps only the
//! `profile.info_cache.*.name` fields; everything else is skipped by serde
//! and never stored.

use std::collections::BTreeMap;
use std::path::PathBuf;

use serde::Deserialize;

use super::{
    BrowserAdapter, BrowserEngine, BrowserProfile, DiscoveryContext, ProfileDiscoveryError,
    ProfileSupport, is_plain_component,
};

/// A Chromium-based browser, described by its identity and the location of
/// its user data directory inside Application Support.
#[derive(Debug, Clone)]
pub struct ChromiumAdapter {
    id: &'static str,
    name: &'static str,
    bundle_id: &'static str,
    /// Path segments of the user data directory below Application Support,
    /// as defined by each browser.
    user_data_dir: &'static [&'static str],
}

impl ChromiumAdapter {
    pub fn chrome() -> Self {
        Self {
            id: "chrome",
            name: "Google Chrome",
            bundle_id: "com.google.Chrome",
            user_data_dir: &["Google", "Chrome"],
        }
    }

    pub fn brave() -> Self {
        Self {
            id: "brave",
            name: "Brave",
            bundle_id: "com.brave.Browser",
            user_data_dir: &["BraveSoftware", "Brave-Browser"],
        }
    }

    fn user_data_path(&self, ctx: &DiscoveryContext) -> PathBuf {
        self.user_data_dir
            .iter()
            .fold(ctx.app_support_dir.clone(), |path, segment| {
                path.join(segment)
            })
    }
}

#[derive(Deserialize)]
struct LocalState {
    #[serde(default)]
    profile: Option<ProfileSection>,
}

#[derive(Deserialize)]
struct ProfileSection {
    #[serde(default)]
    info_cache: BTreeMap<String, ProfileInfo>,
}

#[derive(Deserialize)]
struct ProfileInfo {
    #[serde(default)]
    name: Option<String>,
}

impl BrowserAdapter for ChromiumAdapter {
    fn id(&self) -> &'static str {
        self.id
    }

    fn name(&self) -> &'static str {
        self.name
    }

    fn engine(&self) -> BrowserEngine {
        BrowserEngine::Chromium
    }

    fn bundle_id(&self) -> &'static str {
        self.bundle_id
    }

    fn profile_support(&self) -> ProfileSupport {
        ProfileSupport::Supported
    }

    fn discover_profiles(
        &self,
        ctx: &DiscoveryContext,
    ) -> Result<Vec<BrowserProfile>, ProfileDiscoveryError> {
        let data_dir = self.user_data_path(ctx);
        let contents = match std::fs::read_to_string(data_dir.join("Local State")) {
            Ok(contents) => contents,
            // The browser has never been run: no profiles yet.
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(_) => return Err(ProfileDiscoveryError::Unreadable),
        };
        let state: LocalState =
            serde_json::from_str(&contents).map_err(|_| ProfileDiscoveryError::Malformed)?;

        let mut entries: Vec<(String, Option<String>)> = state
            .profile
            .map(|p| p.info_cache)
            .unwrap_or_default()
            .into_iter()
            .filter(|(dir, _)| is_plain_component(dir))
            .map(|(dir, info)| (dir, info.name))
            .collect();
        entries.sort_by(|(a, _), (b, _)| profile_dir_order(a).cmp(&profile_dir_order(b)));

        Ok(entries
            .into_iter()
            .map(|(dir, name)| {
                let location = data_dir.join(&dir);
                let display_name = name
                    .map(|n| n.trim().to_owned())
                    .filter(|n| !n.is_empty())
                    .unwrap_or_else(|| dir.clone());
                BrowserProfile {
                    id: format!("{}:{}", self.id, dir),
                    browser_id: self.id.to_owned(),
                    available: location.is_dir(),
                    profile_identifier: dir,
                    display_name,
                    location,
                }
            })
            .collect())
    }
}

/// Orders `Default` first, then `Profile N` by number, then anything else by
/// name, which matches the order the browser created them in.
fn profile_dir_order(dir: &str) -> (u8, u64, &str) {
    if dir == "Default" {
        return (0, 0, dir);
    }
    if let Some(n) = dir
        .strip_prefix("Profile ")
        .and_then(|n| n.parse::<u64>().ok())
    {
        return (1, n, dir);
    }
    (2, 0, dir)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::Path;

    fn setup(local_state: Option<&str>, dirs: &[&str]) -> (tempfile::TempDir, DiscoveryContext) {
        let support = tempfile::tempdir().unwrap();
        let data = support.path().join("Google/Chrome");
        fs::create_dir_all(&data).unwrap();
        for d in dirs {
            fs::create_dir_all(data.join(d)).unwrap();
        }
        if let Some(json) = local_state {
            fs::write(data.join("Local State"), json).unwrap();
        }
        let ctx = DiscoveryContext {
            app_support_dir: support.path().to_path_buf(),
        };
        (support, ctx)
    }

    fn names(profiles: &[BrowserProfile]) -> Vec<(&str, &str)> {
        profiles
            .iter()
            .map(|p| (p.profile_identifier.as_str(), p.display_name.as_str()))
            .collect()
    }

    #[test]
    fn lists_profiles_with_names_in_creation_order() {
        let (_tmp, ctx) = setup(
            Some(
                r#"{"profile":{"info_cache":{
                    "Profile 10":{"name":"Ten"},
                    "Profile 2":{"name":"Two"},
                    "Default":{"name":"Personal"},
                    "Profile 1":{"name":"Work"}
                }}}"#,
            ),
            &["Default", "Profile 1", "Profile 2", "Profile 10"],
        );

        let profiles = ChromiumAdapter::chrome().discover_profiles(&ctx).unwrap();

        assert_eq!(
            names(&profiles),
            [
                ("Default", "Personal"),
                ("Profile 1", "Work"),
                ("Profile 2", "Two"),
                ("Profile 10", "Ten")
            ]
        );
        let work = &profiles[1];
        assert_eq!(work.id, "chrome:Profile 1");
        assert_eq!(work.browser_id, "chrome");
        assert!(work.available);
        assert!(
            work.location
                .ends_with(Path::new("Google/Chrome/Profile 1"))
        );
    }

    #[test]
    fn ignores_unrelated_local_state_fields() {
        let (_tmp, ctx) = setup(
            Some(
                r#"{"os_crypt":{"encrypted_key":"c2VjcmV0"},"browser":{"x":1},
                    "profile":{"info_cache":{"Default":{"name":"A","user_name":"a@example.com","gaia_id":"1"}}}}"#,
            ),
            &["Default"],
        );

        let profiles = ChromiumAdapter::chrome().discover_profiles(&ctx).unwrap();

        assert_eq!(names(&profiles), [("Default", "A")]);
        let json = serde_json::to_string(&profiles).unwrap();
        assert!(!json.contains("c2VjcmV0"));
        assert!(!json.contains("a@example.com"));
    }

    #[test]
    fn missing_local_state_means_no_profiles_yet() {
        let (_tmp, ctx) = setup(None, &[]);
        assert_eq!(
            ChromiumAdapter::chrome().discover_profiles(&ctx),
            Ok(vec![])
        );
    }

    #[test]
    fn missing_profile_section_means_no_profiles() {
        let (_tmp, ctx) = setup(Some(r#"{"browser":{}}"#), &[]);
        assert_eq!(
            ChromiumAdapter::chrome().discover_profiles(&ctx),
            Ok(vec![])
        );
    }

    #[test]
    fn malformed_local_state_is_an_error() {
        let (_tmp, ctx) = setup(Some("{ not json"), &[]);
        assert_eq!(
            ChromiumAdapter::chrome().discover_profiles(&ctx),
            Err(ProfileDiscoveryError::Malformed)
        );
    }

    #[test]
    fn unreadable_local_state_is_an_error() {
        // A directory where the file should be cannot be read as text.
        let (_tmp, ctx) = setup(None, &["Local State"]);
        assert_eq!(
            ChromiumAdapter::chrome().discover_profiles(&ctx),
            Err(ProfileDiscoveryError::Unreadable)
        );
    }

    #[test]
    fn profile_without_directory_is_unavailable() {
        let (_tmp, ctx) = setup(
            Some(r#"{"profile":{"info_cache":{"Profile 3":{"name":"Gone"}}}}"#),
            &[],
        );
        let profiles = ChromiumAdapter::chrome().discover_profiles(&ctx).unwrap();
        assert!(!profiles[0].available);
    }

    #[test]
    fn falls_back_to_directory_name_when_name_is_missing_or_blank() {
        let (_tmp, ctx) = setup(
            Some(r#"{"profile":{"info_cache":{"Default":{},"Profile 1":{"name":"  "}}}}"#),
            &["Default", "Profile 1"],
        );
        let profiles = ChromiumAdapter::chrome().discover_profiles(&ctx).unwrap();
        assert_eq!(
            names(&profiles),
            [("Default", "Default"), ("Profile 1", "Profile 1")]
        );
    }

    #[test]
    fn skips_entries_that_are_not_plain_directory_names() {
        let (_tmp, ctx) = setup(
            Some(
                r#"{"profile":{"info_cache":{"../../etc":{"name":"x"},"a/b":{"name":"y"},"Default":{"name":"ok"}}}}"#,
            ),
            &["Default"],
        );
        let profiles = ChromiumAdapter::chrome().discover_profiles(&ctx).unwrap();
        assert_eq!(names(&profiles), [("Default", "ok")]);
    }

    #[test]
    fn brave_reads_its_own_user_data_directory() {
        let support = tempfile::tempdir().unwrap();
        let data = support.path().join("BraveSoftware/Brave-Browser");
        fs::create_dir_all(data.join("Default")).unwrap();
        fs::write(
            data.join("Local State"),
            r#"{"profile":{"info_cache":{"Default":{"name":"Brave Person"}}}}"#,
        )
        .unwrap();
        let ctx = DiscoveryContext {
            app_support_dir: support.path().to_path_buf(),
        };

        let profiles = ChromiumAdapter::brave().discover_profiles(&ctx).unwrap();

        assert_eq!(profiles[0].id, "brave:Default");
        assert_eq!(profiles[0].display_name, "Brave Person");
    }
}
