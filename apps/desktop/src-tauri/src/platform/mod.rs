//! Operating-system integration. Only macOS is implemented (specification §12);
//! a Windows module will sit alongside it in a later phase.

#[cfg(target_os = "macos")]
mod macos;

#[cfg(target_os = "macos")]
pub use macos::{
    DefaultBrowserError, DefaultBrowserStatus, MacAppLocator as SystemAppLocator,
    application_support_dir, default_browser_status, launch, leave_inactive_space,
    set_as_default_browser, show_on_active_space,
};
