//! IPC integration tests: call commands through Tauri's real invoke pipeline
//! (command lookup, argument handling, async execution, serialization) using
//! the mock runtime.

use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, WebviewWindow, WebviewWindowBuilder};

fn app_and_window() -> (App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let app = browser_pick_lib::register_commands(mock_builder())
        .build(mock_context(noop_assets()))
        .expect("mock app builds");
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .expect("mock window builds");
    (app, window)
}

fn invoke(
    window: &WebviewWindow<MockRuntime>,
    cmd: &str,
) -> Result<serde_json::Value, serde_json::Value> {
    get_ipc_response(
        window,
        InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "tauri://localhost".parse().unwrap(),
            body: InvokeBody::default(),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        },
    )
    .map(|body| {
        body.deserialize::<serde_json::Value>()
            .expect("JSON response")
    })
}

#[test]
fn get_app_info_returns_name_and_version() {
    let (_app, window) = app_and_window();
    let info = invoke(&window, "get_app_info").expect("command succeeds");
    assert!(info["name"].is_string());
    assert!(info["version"].is_string());
}

/// Runs real discovery on the machine running the tests, so it asserts the
/// shape of the response, not which browsers happen to be installed.
#[test]
fn discover_browsers_returns_every_supported_browser() {
    let (_app, window) = app_and_window();
    let browsers = invoke(&window, "discover_browsers").expect("command succeeds");

    let browsers = browsers.as_array().expect("an array");
    let ids: Vec<_> = browsers.iter().map(|b| b["id"].as_str().unwrap()).collect();
    assert_eq!(ids, ["chrome", "brave", "firefox", "safari"]);

    for b in browsers {
        assert!(b["installed"].is_boolean());
        assert!(b["profiles"].is_array());
        assert!(matches!(
            b["profileSupport"].as_str(),
            Some("supported" | "unsupported")
        ));
        if b["installed"] == false {
            assert!(b["executablePath"].is_null());
            assert_eq!(b["profiles"].as_array().unwrap().len(), 0);
        }
    }
}

#[test]
fn unknown_command_is_rejected() {
    let (_app, window) = app_and_window();
    assert!(invoke(&window, "not_a_command").is_err());
}
