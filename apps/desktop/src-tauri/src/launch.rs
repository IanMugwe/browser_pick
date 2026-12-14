//! Opening a link in a chosen browser and profile (specification §5.1 step 6, §5.3).
//!
//! This module decides *what* to launch; `platform` does the launching.
//! Everything here is plain data, so it is unit-tested without starting any
//! browser.
//!
//! Safety (specification §11.7, §11.8): launches never go through a shell. Each
//! argument is passed to macOS as a separate string. The URL has already
//! been validated as `http`/`https`, so it can never be read as an option,
//! and profile identifiers were checked when they were discovered.

use std::path::PathBuf;

use crate::browsers::{Browser, BrowserEngine, BrowserProfile, ProfileSupport};

/// How to open a link.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LaunchPlan {
    /// Ask the app to open the URL, in whichever profile it chooses.
    OpenUrl { app_path: PathBuf, url: String },
    /// Start a new instance of the app with these arguments. Chromium and
    /// Firefox pass the request on to an already running copy, which then
    /// opens the URL in the requested profile.
    WithArguments {
        app_path: PathBuf,
        args: Vec<String>,
    },
}

/// Why macOS couldn't open a browser. Shown to the user after the browser's
/// name, so messages never contain the link.
#[derive(Debug, Clone, Copy, PartialEq, Eq, thiserror::Error)]
pub enum LaunchError {
    #[error("macOS couldn't open it")]
    Failed,
    #[error("macOS didn't respond in time")]
    TimedOut,
    #[error("the browser or link couldn't be handed to macOS")]
    Invalid,
}

/// Why a browser/profile choice can't be used. Messages are shown to the
/// user and name only the browser or profile, never the link.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum SelectionError {
    #[error("Browser Pick doesn't know that browser")]
    UnknownBrowser,
    #[error("{0} isn't installed")]
    BrowserNotInstalled(String),
    #[error("{0} doesn't let other apps choose a profile")]
    ProfilesUnsupported(String),
    #[error("that {0} profile no longer exists")]
    UnknownProfile(String),
    #[error("the {browser} profile \"{profile}\" isn't available")]
    ProfileUnavailable { browser: String, profile: String },
}

/// Checks a choice against freshly discovered browsers and returns the
/// browser and profile to use. Ids come from the frontend or from saved
/// preferences, so nothing about them is trusted.
pub fn resolve_selection<'a>(
    browsers: &'a [Browser],
    browser_id: &str,
    profile_id: Option<&str>,
) -> Result<(&'a Browser, Option<&'a BrowserProfile>), SelectionError> {
    let browser = browsers
        .iter()
        .find(|b| b.id == browser_id)
        .ok_or(SelectionError::UnknownBrowser)?;
    if !browser.installed || browser.app_path.is_none() {
        return Err(SelectionError::BrowserNotInstalled(browser.name.clone()));
    }
    let Some(profile_id) = profile_id else {
        return Ok((browser, None));
    };
    if browser.profile_support != ProfileSupport::Supported {
        return Err(SelectionError::ProfilesUnsupported(browser.name.clone()));
    }
    let profile = browser
        .profiles
        .iter()
        .find(|p| p.id == profile_id)
        .ok_or_else(|| SelectionError::UnknownProfile(browser.name.clone()))?;
    if !profile.available {
        return Err(SelectionError::ProfileUnavailable {
            browser: browser.name.clone(),
            profile: profile.display_name.clone(),
        });
    }
    Ok((browser, Some(profile)))
}

/// Builds the launch for a resolved choice. `url` must already be validated.
pub fn plan_launch(browser: &Browser, profile: Option<&BrowserProfile>, url: &str) -> LaunchPlan {
    // resolve_selection guarantees an installed browser has an app path.
    let app_path = browser.app_path.clone().unwrap_or_default();
    match (browser.engine, profile) {
        (BrowserEngine::Chromium, Some(profile)) => LaunchPlan::WithArguments {
            app_path,
            args: vec![
                format!("--profile-directory={}", profile.profile_identifier),
                url.to_owned(),
            ],
        },
        (BrowserEngine::Firefox, Some(profile)) => LaunchPlan::WithArguments {
            app_path,
            args: vec![
                "--profile".to_owned(),
                profile.location.to_string_lossy().into_owned(),
                url.to_owned(),
            ],
        },
        _ => LaunchPlan::OpenUrl {
            app_path,
            url: url.to_owned(),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile(browser: &str, dir: &str, name: &str, available: bool) -> BrowserProfile {
        BrowserProfile {
            id: format!("{browser}:{dir}"),
            browser_id: browser.into(),
            profile_identifier: dir.into(),
            display_name: name.into(),
            location: PathBuf::from(format!("/data/{browser}/{dir}")),
            available,
        }
    }

    fn browser(id: &str, engine: BrowserEngine, support: ProfileSupport) -> Browser {
        Browser {
            id: id.into(),
            name: format!("{id} browser"),
            engine,
            bundle_id: format!("com.example.{id}"),
            installed: true,
            app_path: Some(PathBuf::from(format!("/Applications/{id}.app"))),
            executable_path: Some(PathBuf::from(format!("/Applications/{id}.app/exe"))),
            profile_support: support,
            profiles: vec![],
            profile_error: None,
        }
    }

    fn browsers() -> Vec<Browser> {
        let mut chrome = browser("chrome", BrowserEngine::Chromium, ProfileSupport::Supported);
        chrome.profiles = vec![
            profile("chrome", "Default", "Personal", true),
            profile("chrome", "Profile 1", "Work", true),
            profile("chrome", "Profile 2", "Gone", false),
        ];
        let mut firefox = browser("firefox", BrowserEngine::Firefox, ProfileSupport::Supported);
        firefox.profiles = vec![profile("firefox", "Profiles/abc.default", "default", true)];
        let safari = browser("safari", BrowserEngine::Safari, ProfileSupport::Unsupported);
        let mut brave = browser("brave", BrowserEngine::Chromium, ProfileSupport::Supported);
        brave.installed = false;
        brave.app_path = None;
        vec![chrome, firefox, safari, brave]
    }

    const URL: &str = "https://example.com/path?q=1#frag";

    #[test]
    fn chromium_profile_launches_with_profile_directory_and_exact_url() {
        let all = browsers();
        let (b, p) = resolve_selection(&all, "chrome", Some("chrome:Profile 1")).unwrap();
        assert_eq!(
            plan_launch(b, p, URL),
            LaunchPlan::WithArguments {
                app_path: "/Applications/chrome.app".into(),
                args: vec!["--profile-directory=Profile 1".into(), URL.into()],
            }
        );
    }

    #[test]
    fn firefox_profile_launches_with_profile_path() {
        let all = browsers();
        let (b, p) =
            resolve_selection(&all, "firefox", Some("firefox:Profiles/abc.default")).unwrap();
        assert_eq!(
            plan_launch(b, p, URL),
            LaunchPlan::WithArguments {
                app_path: "/Applications/firefox.app".into(),
                args: vec![
                    "--profile".into(),
                    "/data/firefox/Profiles/abc.default".into(),
                    URL.into()
                ],
            }
        );
    }

    #[test]
    fn no_profile_opens_the_url_in_the_app() {
        let all = browsers();
        for id in ["chrome", "safari"] {
            let (b, p) = resolve_selection(&all, id, None).unwrap();
            assert_eq!(
                plan_launch(b, p, URL),
                LaunchPlan::OpenUrl {
                    app_path: format!("/Applications/{id}.app").into(),
                    url: URL.into()
                }
            );
        }
    }

    #[test]
    fn the_url_is_always_a_single_argument() {
        let all = browsers();
        let tricky = "https://example.com/a b?x=1&y=$(echo hi)";
        let (b, p) = resolve_selection(&all, "chrome", Some("chrome:Default")).unwrap();
        let LaunchPlan::WithArguments { args, .. } = plan_launch(b, p, tricky) else {
            panic!("expected arguments");
        };
        assert_eq!(args.last().map(String::as_str), Some(tricky));
        assert_eq!(args.len(), 2);
    }

    #[test]
    fn rejects_unknown_or_missing_browsers() {
        let all = browsers();
        assert_eq!(
            resolve_selection(&all, "netscape", None).unwrap_err(),
            SelectionError::UnknownBrowser
        );
        assert_eq!(
            resolve_selection(&all, "brave", None).unwrap_err(),
            SelectionError::BrowserNotInstalled("brave browser".into())
        );
    }

    #[test]
    fn rejects_bad_profiles() {
        let all = browsers();
        assert_eq!(
            resolve_selection(&all, "safari", Some("safari:x")).unwrap_err(),
            SelectionError::ProfilesUnsupported("safari browser".into())
        );
        assert_eq!(
            resolve_selection(&all, "chrome", Some("chrome:Profile 9")).unwrap_err(),
            SelectionError::UnknownProfile("chrome browser".into())
        );
        assert_eq!(
            resolve_selection(&all, "chrome", Some("firefox:Profiles/abc.default")).unwrap_err(),
            SelectionError::UnknownProfile("chrome browser".into()),
            "a profile from another browser is not accepted"
        );
        assert_eq!(
            resolve_selection(&all, "chrome", Some("chrome:Profile 2")).unwrap_err(),
            SelectionError::ProfileUnavailable {
                browser: "chrome browser".into(),
                profile: "Gone".into()
            }
        );
    }

    #[test]
    fn error_messages_are_user_facing() {
        assert_eq!(
            SelectionError::ProfileUnavailable {
                browser: "Google Chrome".into(),
                profile: "Work".into()
            }
            .to_string(),
            "the Google Chrome profile \"Work\" isn't available"
        );
    }
}
