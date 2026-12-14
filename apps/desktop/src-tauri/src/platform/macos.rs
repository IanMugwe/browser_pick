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
