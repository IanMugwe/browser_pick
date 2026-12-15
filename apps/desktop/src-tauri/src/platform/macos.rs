//! macOS implementation, using Launch Services (via `NSWorkspace`) and
//! Foundation. No paths to applications are hard-coded: the system reports
//! where each browser is installed, wherever the user put it.

use std::path::PathBuf;

use objc2_app_kit::NSWorkspace;
use objc2_foundation::{
    NSBundle, NSFileManager, NSSearchPathDirectory, NSSearchPathDomainMask, NSString,
};

use crate::browsers::{AppLocator, InstalledApp};

/// Locates applications with Launch Services.
#[derive(Debug, Default, Clone, Copy)]
pub struct MacAppLocator;

impl AppLocator for MacAppLocator {
    fn locate(&self, bundle_id: &str) -> Option<InstalledApp> {
        let workspace = NSWorkspace::sharedWorkspace();
        // Launch Services' preferred copy when several are installed.
        let app_url =
            workspace.URLForApplicationWithBundleIdentifier(&NSString::from_str(bundle_id))?;
        let app_path = app_url.to_file_path()?;
        // The executable named by the bundle's Info.plist (CFBundleExecutable).
        let executable_path = NSBundle::bundleWithURL(&app_url)
            .and_then(|bundle| bundle.executableURL())
            .and_then(|url| url.to_file_path());
        Some(InstalledApp {
            app_path,
            executable_path,
        })
    }
}

/// The current user's Application Support directory.
pub fn application_support_dir() -> Option<PathBuf> {
    NSFileManager::defaultManager()
        .URLsForDirectory_inDomains(
            NSSearchPathDirectory::ApplicationSupportDirectory,
            NSSearchPathDomainMask::UserDomainMask,
        )
        .firstObject()?
        .to_file_path()
}

// ---------------------------------------------------------------------------
// Default web browser (specification §5.1, §12)
// ---------------------------------------------------------------------------

use std::sync::mpsc;
use std::time::Duration;

use block2::RcBlock;
use objc2::rc::Retained;
use objc2_foundation::{NSError, NSURL};

/// Whether Browser Pick handles web links, and whether it could.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DefaultBrowserStatus {
    /// True when macOS sends both http and https links to Browser Pick.
    pub is_default: bool,
    /// False when running outside an app bundle (`tauri dev`), where macOS
    /// cannot register the app as a link handler.
    pub can_become_default: bool,
}

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum DefaultBrowserError {
    #[error("not running as an app bundle")]
    NotBundled,
    #[error("macOS did not change the default browser")]
    Declined,
    #[error("no answer from macOS")]
    TimedOut,
}

const WEB_SCHEMES: [&str; 2] = ["http", "https"];

/// How long to wait for the user to answer macOS's confirmation prompt.
const PROMPT_TIMEOUT: Duration = Duration::from_secs(300);

/// This app's bundle location and identifier, if it is running as a bundle.
fn this_app() -> Option<(Retained<NSURL>, String)> {
    let bundle = NSBundle::mainBundle();
    let url = bundle.bundleURL();
    let is_app_bundle = url
        .to_file_path()
        .is_some_and(|p| p.extension().is_some_and(|e| e == "app"));
    let id = bundle.bundleIdentifier()?.to_string();
    is_app_bundle.then_some((url, id))
}

/// Bundle identifier of the app macOS currently uses for `scheme` links.
fn handler_for_scheme(scheme: &str) -> Option<String> {
    let sample = NSURL::URLWithString(&NSString::from_str(&format!("{scheme}://example.com/")))?;
    let app_url = NSWorkspace::sharedWorkspace().URLForApplicationToOpenURL(&sample)?;
    Some(
        NSBundle::bundleWithURL(&app_url)?
            .bundleIdentifier()?
            .to_string(),
    )
}

pub fn default_browser_status() -> DefaultBrowserStatus {
    match this_app() {
        Some((_, id)) => DefaultBrowserStatus {
            is_default: WEB_SCHEMES
                .iter()
                .all(|s| handler_for_scheme(s).as_deref() == Some(id.as_str())),
            can_become_default: true,
        },
        None => DefaultBrowserStatus {
            is_default: false,
            can_become_default: false,
        },
    }
}

/// Asks macOS to make Browser Pick the default web browser. macOS shows its
/// own confirmation prompt; nothing changes unless the user agrees. Blocks
/// until the user answers, so call it off the main thread.
pub fn set_as_default_browser() -> Result<(), DefaultBrowserError> {
    let (app_url, id) = this_app().ok_or(DefaultBrowserError::NotBundled)?;
    for scheme in WEB_SCHEMES {
        if handler_for_scheme(scheme).as_deref() != Some(id.as_str()) {
            set_default_for_scheme(&app_url, scheme)?;
        }
    }
    Ok(())
}

fn set_default_for_scheme(app_url: &NSURL, scheme: &str) -> Result<(), DefaultBrowserError> {
    let (tx, rx) = mpsc::sync_channel::<bool>(1);
    let completion = RcBlock::new(move |error: *mut NSError| {
        let _ = tx.try_send(error.is_null());
    });
    NSWorkspace::sharedWorkspace()
        .setDefaultApplicationAtURL_toOpenURLsWithScheme_completionHandler(
            app_url,
            &NSString::from_str(scheme),
            Some(&completion),
        );
    match rx.recv_timeout(PROMPT_TIMEOUT) {
        Ok(true) => Ok(()),
        Ok(false) => Err(DefaultBrowserError::Declined),
        Err(_) => Err(DefaultBrowserError::TimedOut),
    }
}

// ---------------------------------------------------------------------------
// Launching browsers (specification §5.1 step 6, §11.7, §11.8)
// ---------------------------------------------------------------------------

use objc2_app_kit::{NSRunningApplication, NSWorkspaceOpenConfiguration};
use objc2_foundation::NSArray;

use crate::launch::{LaunchError, LaunchPlan};

/// How long to wait for macOS to report whether a launch worked.
const LAUNCH_TIMEOUT: Duration = Duration::from_secs(30);

/// Opens a browser through Launch Services. No shell is involved: the URL
/// and every argument are passed to macOS as separate strings.
pub fn launch(plan: &LaunchPlan) -> Result<(), LaunchError> {
    let workspace = NSWorkspace::sharedWorkspace();
    let config = NSWorkspaceOpenConfiguration::configuration();
    config.setActivates(true);

    let (tx, rx) = mpsc::sync_channel::<bool>(1);
    let completion = RcBlock::new(
        move |_app: *mut NSRunningApplication, error: *mut NSError| {
            let _ = tx.try_send(error.is_null());
        },
    );

    match plan {
        LaunchPlan::OpenUrl { app_path, url } => {
            let app_url = NSURL::from_directory_path(app_path).ok_or(LaunchError::Invalid)?;
            let link =
                NSURL::URLWithString(&NSString::from_str(url)).ok_or(LaunchError::Invalid)?;
            let links = NSArray::from_retained_slice(&[link]);
            workspace.openURLs_withApplicationAtURL_configuration_completionHandler(
                &links,
                &app_url,
                &config,
                Some(&completion),
            );
        }
        LaunchPlan::WithArguments { app_path, args } => {
            let app_url = NSURL::from_directory_path(app_path).ok_or(LaunchError::Invalid)?;
            let args: Vec<Retained<NSString>> =
                args.iter().map(|a| NSString::from_str(a)).collect();
            config.setArguments(&NSArray::from_retained_slice(&args));
            // A new instance receives the arguments even when the browser is
            // already running; the browser hands them to the running copy.
            config.setCreatesNewApplicationInstance(true);
            workspace.openApplicationAtURL_configuration_completionHandler(
                &app_url,
                &config,
                Some(&completion),
            );
        }
    }

    match rx.recv_timeout(LAUNCH_TIMEOUT) {
        Ok(true) => Ok(()),
        Ok(false) => Err(LaunchError::Failed),
        Err(_) => Err(LaunchError::TimedOut),
    }
}

// ---------------------------------------------------------------------------
// The picker window and desktop Spaces
// ---------------------------------------------------------------------------

use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior};

/// Makes a window appear on the Space the user is on when it is shown,
/// including over an app in full screen (for example an editor), instead of
/// switching back to the Space where it was first opened.
///
/// # Safety
///
/// `ns_window` must be a valid `NSWindow` pointer (from Tauri's
/// `ns_window()`), and this must run on the main thread.
pub unsafe fn show_on_active_space(ns_window: *mut std::ffi::c_void) {
    if ns_window.is_null() {
        return;
    }
    // SAFETY: the caller guarantees a valid NSWindow on the main thread.
    let window = unsafe { &*(ns_window as *const NSWindow) };
    let behavior = (window.collectionBehavior() - NSWindowCollectionBehavior::CanJoinAllSpaces)
        | NSWindowCollectionBehavior::MoveToActiveSpace
        | NSWindowCollectionBehavior::FullScreenAuxiliary;
    window.setCollectionBehavior(behavior);
}

/// Takes a window that is open on another Space off screen, so that showing
/// it again brings it to the Space the user is on (see
/// [`show_on_active_space`]). Showing a window that is already visible
/// elsewhere would otherwise leave it where it is.
///
/// # Safety
///
/// Same as [`show_on_active_space`].
pub unsafe fn leave_inactive_space(ns_window: *mut std::ffi::c_void) {
    if ns_window.is_null() {
        return;
    }
    // SAFETY: the caller guarantees a valid NSWindow on the main thread.
    let window = unsafe { &*(ns_window as *const NSWindow) };
    if window.isVisible() && !window.isOnActiveSpace() {
        window.orderOut(None);
    }
}
