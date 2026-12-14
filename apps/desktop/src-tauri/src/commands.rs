//! Commands exposed to the frontend over Tauri IPC.
//!
//! Every command registered here is callable from the webview, so keep
//! this surface minimal and never return sensitive data.

use serde::Serialize;

/// Basic application metadata shown in the UI.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
}

impl AppInfo {
    fn from_package_info(info: &tauri::PackageInfo) -> Self {
        Self {
            name: info.name.clone(),
            version: info.version.to_string(),
        }
    }
}

/// Returns the application name and version from `tauri.conf.json`.
#[tauri::command]
pub fn get_app_info(app: tauri::AppHandle) -> AppInfo {
    AppInfo::from_package_info(app.package_info())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn package_info(name: &str, version: &str) -> tauri::PackageInfo {
        tauri::PackageInfo {
            name: name.to_owned(),
            version: version.parse().expect("valid semver"),
            authors: "",
            description: "",
            crate_name: "browser-pick",
        }
    }

    #[test]
    fn app_info_is_built_from_package_info() {
        let info = AppInfo::from_package_info(&package_info("Browser Pick", "0.1.0"));
        assert_eq!(
            info,
            AppInfo {
                name: "Browser Pick".into(),
                version: "0.1.0".into(),
            }
        );
    }

    #[test]
    fn app_info_serializes_with_camel_case_keys() {
        let info = AppInfo::from_package_info(&package_info("Browser Pick", "1.2.3-beta.1"));
        let json = serde_json::to_value(&info).expect("serializable");
        assert_eq!(
            json,
            serde_json::json!({ "name": "Browser Pick", "version": "1.2.3-beta.1" })
        );
    }
}
