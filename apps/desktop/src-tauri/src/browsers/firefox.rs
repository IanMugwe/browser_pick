//! Mozilla Firefox.
//!
//! Profiles are listed in `<Application Support>/Firefox/profiles.ini`, one
//! `[ProfileN]` section each:
//!
//! ```ini
//! [Profile0]
//! Name=default-release
//! IsRelative=1
//! Path=Profiles/abcd1234.default-release
//! ```
//!
//! `Path` is relative to the Firefox directory when `IsRelative=1`, and
//! absolute otherwise. Profile names are not guaranteed to be unique, so the
//! `Path` value is the profile identifier; launching (Phase 5) will target
//! the resolved directory with `--profile <dir>`.

use std::path::{Path, PathBuf};

use super::{
    BrowserAdapter, BrowserEngine, BrowserProfile, DiscoveryContext, ProfileDiscoveryError,
    ProfileSupport, is_contained_relative_path,
};

#[derive(Debug, Clone, Copy)]
pub struct FirefoxAdapter;

const ID: &str = "firefox";

impl BrowserAdapter for FirefoxAdapter {
    fn id(&self) -> &'static str {
        ID
    }

    fn name(&self) -> &'static str {
        "Firefox"
    }

    fn engine(&self) -> BrowserEngine {
        BrowserEngine::Firefox
    }

    fn bundle_id(&self) -> &'static str {
        "org.mozilla.firefox"
    }

    fn profile_support(&self) -> ProfileSupport {
        ProfileSupport::Supported
    }

    fn discover_profiles(
        &self,
        ctx: &DiscoveryContext,
    ) -> Result<Vec<BrowserProfile>, ProfileDiscoveryError> {
        let firefox_dir = ctx.app_support_dir.join("Firefox");
        let contents = match std::fs::read_to_string(firefox_dir.join("profiles.ini")) {
            Ok(contents) => contents,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
            Err(e) if e.kind() == std::io::ErrorKind::InvalidData => {
                return Err(ProfileDiscoveryError::Malformed);
            }
            Err(_) => return Err(ProfileDiscoveryError::Unreadable),
        };
        Ok(parse_profiles_ini(&contents, &firefox_dir))
    }
}

/// One `[Profile*]` section, with only the keys Browser Pick needs.
#[derive(Default)]
struct ProfileSection {
    name: Option<String>,
    path: Option<String>,
    is_relative: bool,
}

/// Parses `profiles.ini`. Sections other than `[Profile*]` (`[General]`,
/// `[Install…]`, …) and unknown keys are ignored; profiles without a usable
/// `Path` are skipped.
fn parse_profiles_ini(contents: &str, firefox_dir: &Path) -> Vec<BrowserProfile> {
    let mut sections: Vec<ProfileSection> = Vec::new();
    let mut in_profile = false;

    for line in contents.trim_start_matches('\u{feff}').lines() {
        let line = line.trim();
        if line.is_empty() || line.starts_with(';') || line.starts_with('#') {
            continue;
        }
        if let Some(header) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
            in_profile = header.starts_with("Profile");
            if in_profile {
                sections.push(ProfileSection::default());
            }
            continue;
        }
        let (Some(section), Some((key, value))) = (sections.last_mut(), line.split_once('='))
        else {
            continue;
        };
        if !in_profile {
            continue;
        }
        let value = value.trim();
        match key.trim() {
            "Name" => section.name = Some(value.to_owned()),
            "Path" => section.path = Some(value.to_owned()),
            "IsRelative" => section.is_relative = value == "1",
            _ => {}
        }
    }

    sections
        .into_iter()
        .filter_map(|s| {
            let path = s.path?;
            let location = resolve_profile_path(&path, s.is_relative, firefox_dir)?;
            let display_name = s
                .name
                .filter(|n| !n.is_empty())
                .unwrap_or_else(|| path.clone());
            Some(BrowserProfile {
                id: format!("{ID}:{path}"),
                browser_id: ID.to_owned(),
                available: location.is_dir(),
                profile_identifier: path,
                display_name,
                location,
            })
        })
        .collect()
}

/// Resolves a `Path` value. Relative paths must stay inside the Firefox
/// directory; absolute paths are used as written.
fn resolve_profile_path(path: &str, is_relative: bool, firefox_dir: &Path) -> Option<PathBuf> {
    if is_relative {
        is_contained_relative_path(path).then(|| firefox_dir.join(path))
    } else {
        let p = Path::new(path);
        (p.is_absolute() && !path.contains('\0')).then(|| p.to_path_buf())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn ctx_with_ini(
        ini: Option<&str>,
        profile_dirs: &[&str],
    ) -> (tempfile::TempDir, DiscoveryContext) {
        let support = tempfile::tempdir().unwrap();
        let ff = support.path().join("Firefox");
        fs::create_dir_all(&ff).unwrap();
        for d in profile_dirs {
            fs::create_dir_all(ff.join(d)).unwrap();
        }
        if let Some(ini) = ini {
            fs::write(ff.join("profiles.ini"), ini).unwrap();
        }
        let ctx = DiscoveryContext {
            app_support_dir: support.path().to_path_buf(),
        };
        (support, ctx)
    }

    #[test]
    fn lists_relative_profiles_and_ignores_other_sections() {
        let ini = "\
[Install4F96D1932A9F858E]
Default=Profiles/abc.default-release
Locked=1

[Profile1]
Name=default
IsRelative=1
Path=Profiles/xyz.default
Default=1

[Profile0]
Name=default-release
IsRelative=1
Path=Profiles/abc.default-release

[General]
StartWithLastProfile=1
Version=2
";
        let (_tmp, ctx) = ctx_with_ini(
            Some(ini),
            &["Profiles/xyz.default", "Profiles/abc.default-release"],
        );

        let profiles = FirefoxAdapter.discover_profiles(&ctx).unwrap();

        let summary: Vec<_> = profiles
            .iter()
            .map(|p| {
                (
                    p.profile_identifier.as_str(),
                    p.display_name.as_str(),
                    p.available,
                )
            })
            .collect();
        assert_eq!(
            summary,
            [
                ("Profiles/xyz.default", "default", true),
                ("Profiles/abc.default-release", "default-release", true),
            ]
        );
        assert_eq!(profiles[0].id, "firefox:Profiles/xyz.default");
        assert_eq!(profiles[0].browser_id, "firefox");
        assert!(
            profiles[0]
                .location
                .ends_with("Firefox/Profiles/xyz.default")
        );
    }

    #[test]
    fn absolute_profile_paths_are_used_as_written() {
        let elsewhere = tempfile::tempdir().unwrap();
        let abs = elsewhere.path().join("custom-profile");
        fs::create_dir_all(&abs).unwrap();
        let ini = format!(
            "[Profile0]\nName=Custom\nIsRelative=0\nPath={}\n",
            abs.display()
        );
        let (_tmp, ctx) = ctx_with_ini(Some(&ini), &[]);

        let profiles = FirefoxAdapter.discover_profiles(&ctx).unwrap();

        assert_eq!(profiles[0].location, abs);
        assert!(profiles[0].available);
    }

    #[test]
    fn missing_is_relative_means_absolute() {
        let (_tmp, ctx) = ctx_with_ini(Some("[Profile0]\nName=X\nPath=Profiles/x\n"), &[]);
        // "Profiles/x" is not absolute, so without IsRelative=1 it is skipped.
        assert_eq!(FirefoxAdapter.discover_profiles(&ctx), Ok(vec![]));
    }

    #[test]
    fn skips_relative_paths_that_escape_the_firefox_directory() {
        let ini = "\
[Profile0]
Name=Escape
IsRelative=1
Path=../../outside

[Profile1]
Name=Fine
IsRelative=1
Path=Profiles/fine
";
        let (_tmp, ctx) = ctx_with_ini(Some(ini), &["Profiles/fine"]);
        let profiles = FirefoxAdapter.discover_profiles(&ctx).unwrap();
        assert_eq!(profiles.len(), 1);
        assert_eq!(profiles[0].display_name, "Fine");
    }

    #[test]
    fn listed_profile_without_directory_is_unavailable() {
        let (_tmp, ctx) = ctx_with_ini(
            Some("[Profile0]\nName=Gone\nIsRelative=1\nPath=Profiles/gone\n"),
            &[],
        );
        let profiles = FirefoxAdapter.discover_profiles(&ctx).unwrap();
        assert!(!profiles[0].available);
    }

    #[test]
    fn tolerates_bom_comments_whitespace_and_missing_name() {
        let ini =
            "\u{feff}; comment\n# another\n[Profile0]\n  IsRelative = 1 \n Path = Profiles/p \n";
        let (_tmp, ctx) = ctx_with_ini(Some(ini), &["Profiles/p"]);
        let profiles = FirefoxAdapter.discover_profiles(&ctx).unwrap();
        assert_eq!(profiles[0].profile_identifier, "Profiles/p");
        assert_eq!(profiles[0].display_name, "Profiles/p");
    }

    #[test]
    fn skips_profiles_without_path() {
        let (_tmp, ctx) = ctx_with_ini(Some("[Profile0]\nName=NoPath\nIsRelative=1\n"), &[]);
        assert_eq!(FirefoxAdapter.discover_profiles(&ctx), Ok(vec![]));
    }

    #[test]
    fn missing_profiles_ini_means_no_profiles() {
        let (_tmp, ctx) = ctx_with_ini(None, &[]);
        assert_eq!(FirefoxAdapter.discover_profiles(&ctx), Ok(vec![]));
    }

    #[test]
    fn non_utf8_profiles_ini_is_malformed() {
        let (tmp, ctx) = ctx_with_ini(None, &[]);
        fs::write(
            tmp.path().join("Firefox/profiles.ini"),
            [0xff, 0xfe, 0x00, 0xc3],
        )
        .unwrap();
        assert_eq!(
            FirefoxAdapter.discover_profiles(&ctx),
            Err(ProfileDiscoveryError::Malformed)
        );
    }
}
