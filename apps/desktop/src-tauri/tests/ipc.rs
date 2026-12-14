//! IPC integration tests: call commands through Tauri's real invoke pipeline
//! (command lookup, argument handling, async execution, serialization,
//! managed state, events) using the mock runtime.

use std::sync::{Arc, Mutex};

use browser_pick_lib::router::{self, QUEUE_CHANGED_EVENT};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, Listener, WebviewWindow, WebviewWindowBuilder};
use url::Url;

fn app_and_window() -> (App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let app = browser_pick_lib::configure(mock_builder())
        .build(mock_context(noop_assets()))
        .expect("mock app builds");
    let window = WebviewWindowBuilder::new(&app, "main", Default::default())
        .build()
        .expect("mock window builds");
    (app, window)
}

fn invoke_with(
    window: &WebviewWindow<MockRuntime>,
    cmd: &str,
    args: Value,
) -> Result<Value, Value> {
    get_ipc_response(
        window,
        InvokeRequest {
            cmd: cmd.into(),
            callback: CallbackFn(0),
            error: CallbackFn(1),
            url: "tauri://localhost".parse().unwrap(),
            body: InvokeBody::Json(args),
            headers: Default::default(),
            invoke_key: INVOKE_KEY.to_string(),
        },
    )
    .map(|body| body.deserialize::<Value>().expect("JSON response"))
}

fn invoke(window: &WebviewWindow<MockRuntime>, cmd: &str) -> Result<Value, Value> {
    invoke_with(window, cmd, json!({}))
}

fn urls(raw: &[&str]) -> Vec<Url> {
    raw.iter().map(|u| Url::parse(u).unwrap()).collect()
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

fn current(window: &WebviewWindow<MockRuntime>) -> Value {
    invoke(window, "get_queue").unwrap()["current"].clone()
}

#[test]
fn empty_queue_at_startup() {
    let (_app, window) = app_and_window();
    assert_eq!(
        invoke(&window, "get_queue").unwrap(),
        json!({ "revision": 0, "current": null })
    );
}

#[test]
fn received_links_are_queued_and_finished_in_order() {
    let (app, window) = app_and_window();
    let oauth = "https://github.com/login/oauth/authorize?client_id=abc&state=xyz#frag";
    router::receive_urls(
        app.handle(),
        &urls(&[oauth, "ftp://files.example/secret", "https://example.com/"]),
    );

    let first = current(&window);
    assert_eq!(first["kind"], "link");
    assert_eq!(first["url"], oauth, "query and fragment are preserved");
    assert_eq!(first["pending"], 3);

    let id = first["id"].clone();
    assert_eq!(
        invoke_with(&window, "finish_request", json!({ "id": id })).unwrap(),
        true
    );
    assert_eq!(
        invoke_with(&window, "finish_request", json!({ "id": id })).unwrap(),
        false,
        "finishing twice is harmless"
    );

    let second = current(&window);
    assert_eq!(second["kind"], "rejected");
    assert_eq!(second["reason"], "unsupportedScheme");
    assert!(second.get("url").is_none());
    assert!(!second.to_string().contains("secret"));
    assert_eq!(second["pending"], 2);

    invoke_with(&window, "finish_request", json!({ "id": second["id"] })).unwrap();
    let third = current(&window);
    assert_eq!(third["url"], "https://example.com/");
    assert_eq!(third["pending"], 1);

    invoke_with(&window, "finish_request", json!({ "id": third["id"] })).unwrap();
    assert_eq!(current(&window), Value::Null);
}

#[test]
fn queue_changes_are_announced_to_the_frontend() {
    let (app, window) = app_and_window();
    let payloads = Arc::new(Mutex::new(Vec::<Value>::new()));
    let sink = payloads.clone();
    app.listen_any(QUEUE_CHANGED_EVENT, move |event| {
        sink.lock()
            .unwrap()
            .push(serde_json::from_str(event.payload()).unwrap());
    });

    router::receive_urls(app.handle(), &urls(&["https://a.example/"]));
    invoke_with(&window, "finish_request", json!({ "id": 1 })).unwrap();

    let payloads = payloads.lock().unwrap();
    assert_eq!(payloads.len(), 2);
    assert_eq!(payloads[0]["revision"], 1);
    assert_eq!(payloads[0]["current"]["url"], "https://a.example/");
    assert_eq!(payloads[1], json!({ "revision": 2, "current": null }));
}

#[test]
fn finish_request_requires_a_numeric_id() {
    let (_app, window) = app_and_window();
    assert!(invoke_with(&window, "finish_request", json!({})).is_err());
    assert!(invoke_with(&window, "finish_request", json!({ "id": "1" })).is_err());
}

/// Tests run as a plain binary, not an app bundle, so Browser Pick cannot
/// be (or become) the default browser here.
#[test]
fn default_browser_status_outside_an_app_bundle() {
    let (_app, window) = app_and_window();
    assert_eq!(
        invoke(&window, "get_default_browser_status").unwrap(),
        json!({ "isDefault": false, "canBecomeDefault": false })
    );
    assert_eq!(
        invoke(&window, "set_as_default_browser").unwrap_err()["code"],
        "notRunningAsApp"
    );
}
