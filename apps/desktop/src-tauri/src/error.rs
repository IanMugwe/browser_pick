//! Errors returned to the frontend over IPC.
//!
//! Each error carries a stable `code` for the UI to branch on and a message
//! that is safe to display: no file contents, URLs or other sensitive data
//! (specification §5.8).

use serde::Serialize;

use crate::launch::SelectionError;
use crate::platform::DefaultBrowserError;
use crate::preferences::PreferencesError;

#[derive(Debug, thiserror::Error, PartialEq, Eq)]
pub enum AppError {
    #[error("the user's Application Support folder could not be found")]
    AppSupportDirUnavailable,
    #[error(
        "Browser Pick can only become the default browser when it runs as an installed app, not in development mode"
    )]
    NotRunningAsApp,
    #[error("macOS didn't change the default browser")]
    DefaultBrowserNotChanged,
    #[error("macOS didn't answer in time, so the default browser wasn't changed")]
    DefaultBrowserTimedOut,
    #[error("{0}")]
    Selection(SelectionError),
    #[error("{0} couldn't be opened")]
    LaunchFailed(String),
    #[error("that link is no longer waiting")]
    RequestNotFound,
    #[error("the link was opened, but {0}")]
    ChoiceNotSaved(PreferencesError),
    #[error("{0}")]
    Preferences(PreferencesError),
}

impl AppError {
    fn code(&self) -> &'static str {
        match self {
            AppError::AppSupportDirUnavailable => "appSupportDirUnavailable",
            AppError::NotRunningAsApp => "notRunningAsApp",
            AppError::DefaultBrowserNotChanged => "defaultBrowserNotChanged",
            AppError::DefaultBrowserTimedOut => "defaultBrowserTimedOut",
            AppError::Selection(_) => "selectionUnavailable",
            AppError::LaunchFailed(_) => "launchFailed",
            AppError::RequestNotFound => "requestNotFound",
            AppError::ChoiceNotSaved(_) => "choiceNotSaved",
            AppError::Preferences(_) => "preferencesNotSaved",
        }
    }
}

impl From<DefaultBrowserError> for AppError {
    fn from(err: DefaultBrowserError) -> Self {
        match err {
            DefaultBrowserError::NotBundled => AppError::NotRunningAsApp,
            DefaultBrowserError::Declined => AppError::DefaultBrowserNotChanged,
            DefaultBrowserError::TimedOut => AppError::DefaultBrowserTimedOut,
        }
    }
}

impl Serialize for AppError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        use serde::ser::SerializeStruct;
        let mut s = serializer.serialize_struct("AppError", 2)?;
        s.serialize_field("code", self.code())?;
        s.serialize_field("message", &self.to_string())?;
        s.end()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn serializes_code_and_message() {
        assert_eq!(
            serde_json::to_value(AppError::AppSupportDirUnavailable).unwrap(),
            serde_json::json!({
                "code": "appSupportDirUnavailable",
                "message": "the user's Application Support folder could not be found"
            })
        );
    }

    #[test]
    fn phase_5_errors_have_safe_messages() {
        assert_eq!(
            AppError::LaunchFailed("Brave".into()).to_string(),
            "Brave couldn't be opened"
        );
        assert_eq!(
            AppError::ChoiceNotSaved(PreferencesError::NotSaved).to_string(),
            "the link was opened, but Browser Pick couldn't save its preferences"
        );
        assert_eq!(
            serde_json::to_value(AppError::Selection(SelectionError::BrowserNotInstalled(
                "Firefox".into()
            )))
            .unwrap(),
            serde_json::json!({ "code": "selectionUnavailable", "message": "Firefox isn't installed" })
        );
    }

    #[test]
    fn default_browser_errors_map_to_distinct_codes() {
        let codes: Vec<_> = [
            DefaultBrowserError::NotBundled,
            DefaultBrowserError::Declined,
            DefaultBrowserError::TimedOut,
        ]
        .into_iter()
        .map(|e| AppError::from(e).code())
        .collect();
        assert_eq!(
            codes,
            [
                "notRunningAsApp",
                "defaultBrowserNotChanged",
                "defaultBrowserTimedOut"
            ]
        );
    }
}
