//! The operating-system services Browser Pick depends on, behind one trait,
//! so IPC tests can run the full open-a-link flow with fake browsers and
//! without launching anything.

use std::sync::Arc;

use crate::browsers::{self, Browser, DiscoveryContext};
use crate::error::AppError;
use crate::launch::{LaunchError, LaunchPlan};
use crate::platform;

pub trait System: Send + Sync {
    /// Discovers supported browsers and their profiles.
    fn discover_browsers(&self) -> Result<Vec<Browser>, AppError>;
    /// Opens a browser as planned. Returns once macOS has accepted or
    /// refused the launch.
    fn launch(&self, plan: &LaunchPlan) -> Result<(), LaunchError>;
}

pub type SharedSystem = Arc<dyn System>;

/// The real system: Launch Services discovery and launching.
#[derive(Debug, Default, Clone, Copy)]
pub struct MacSystem;

impl System for MacSystem {
    fn discover_browsers(&self) -> Result<Vec<Browser>, AppError> {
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

    fn launch(&self, plan: &LaunchPlan) -> Result<(), LaunchError> {
        let result = platform::launch(plan);
        if cfg!(debug_assertions) {
            // Debug builds only. Names the app and the kind of launch; never the URL.
            let (app, kind) = match plan {
                LaunchPlan::OpenUrl { app_path, .. } => (app_path, "open URL".to_owned()),
                LaunchPlan::WithArguments { app_path, args } => {
                    (app_path, format!("new instance, {} arguments", args.len()))
                }
            };
            let app = app
                .file_name()
                .map(|n| n.to_string_lossy())
                .unwrap_or_default();
            eprintln!("[browser-pick] launch {app} ({kind}): {result:?}");
        }
        result
    }
}
