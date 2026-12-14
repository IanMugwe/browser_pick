//! IPC integration tests: call commands through Tauri's real invoke pipeline
//! (command lookup, argument handling, async execution, serialization,
//! managed state, events) using the mock runtime.
//!
//! Most tests use [`FakeSystem`]: fixed browsers, and launches that are
//! recorded instead of performed, so nothing is opened on the machine.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use browser_pick_lib::browsers::{Browser, BrowserEngine, BrowserProfile, ProfileSupport};
use browser_pick_lib::error::AppError;
use browser_pick_lib::launch::{LaunchError, LaunchPlan};
use browser_pick_lib::preferences::PreferencesStore;
use browser_pick_lib::router::{self, QUEUE_CHANGED_EVENT};
use browser_pick_lib::system::{MacSystem, SharedSystem, System};
use serde_json::{Value, json};
use tauri::ipc::{CallbackFn, InvokeBody};
use tauri::test::{
    INVOKE_KEY, MockRuntime, get_ipc_response, mock_builder, mock_context, noop_assets,
};
use tauri::webview::InvokeRequest;
use tauri::{App, Listener, Manager, WebviewWindow, WebviewWindowBuilder};
use url::Url;

#[derive(Default)]
struct FakeSystem {
    launches: Mutex<Vec<LaunchPlan>>,
    fail_launches: AtomicBool,
}

impl System for FakeSystem {
    fn discover_browsers(&self) -> Result<Vec<Browser>, AppError> {
        Ok(fake_browsers())
    }

    fn launch(&self, plan: &LaunchPlan) -> Result<(), LaunchError> {
        if self.fail_launches.load(Ordering::SeqCst) {
            return Err(LaunchError::Failed);
        }
        self.launches.lock().unwrap().push(plan.clone());
        Ok(())
    }
}

impl FakeSystem {
    fn launches(&self) -> Vec<LaunchPlan> {
        self.launches.lock().unwrap().clone()
    }
}

fn fake_browsers() -> Vec<Browser> {
    let browser = |id: &str, name: &str, engine, support| Browser {
        id: id.into(),
        name: name.into(),
        engine,
        bundle_id: format!("com.example.{id}"),
        installed: true,
        app_path: Some(PathBuf::from(format!("/Applications/{name}.app"))),
        executable_path: Some(PathBuf::from(format!("/Applications/{name}.app/exe"))),
        profile_support: support,
        profiles: vec![],
        profile_error: None,
    };
    let mut chrome = browser(
        "chrome",
        "Google Chrome",
        BrowserEngine::Chromium,
        ProfileSupport::Supported,
    );
    chrome.profiles = vec![BrowserProfile {
        id: "chrome:Profile 1".into(),
        browser_id: "chrome".into(),
        profile_identifier: "Profile 1".into(),
        display_name: "Work".into(),
        location: PathBuf::from("/data/chrome/Profile 1"),
        available: true,
    }];
    let safari = browser(
        "safari",
        "Safari",
        BrowserEngine::Safari,
        ProfileSupport::Unsupported,
    );
    vec![chrome, safari]
}

struct Harness {
    app: App<MockRuntime>,
    window: WebviewWindow<MockRuntime>,
    system: Arc<FakeSystem>,
    _dir: tempfile::TempDir,
}

impl Harness {
    fn new() -> Self {
        let dir = tempfile::tempdir().unwrap();
        Self::with_preferences(dir, None)
    }

    /// `preferences`: JSON to write to the preferences file before start.
    fn with_preferences(dir: tempfile::TempDir, preferences: Option<Value>) -> Self {
        let path = prefs_path(dir.path());
        if let Some(p) = preferences {
            std::fs::write(&path, p.to_string()).unwrap();
        }
        let system = Arc::new(FakeSystem::default());
        let shared: SharedSystem = system.clone();
        let app = browser_pick_lib::configure(mock_builder(), shared)
            .build(mock_context(noop_assets()))
            .expect("mock app builds");
        app.manage(PreferencesStore::load(path));
        let window = WebviewWindowBuilder::new(&app, "main", Default::default())
            .build()
            .expect("mock window builds");
        Self {
            app,
            window,
            system,
            _dir: dir,
        }
    }

    fn saved_preferences(&self) -> Value {
        serde_json::from_str(&std::fs::read_to_string(prefs_path(self._dir.path())).unwrap())
            .unwrap()
    }

    /// Delivers links the way macOS does, then waits for any automatic
    /// opening to settle.
    fn receive(&self, raw: &[&str]) {
        router::receive_urls(self.app.handle(), &urls(raw));
        self.settle();
    }

    /// Waits until no request is pending or being opened automatically.
    fn settle(&self) {
        let deadline = Instant::now() + Duration::from_secs(10);
        loop {
            let c = current(&self.window);
            let busy = !c.is_null() && (c["state"] == "pending" || c["state"] == "opening");
            if !busy {
                return;
            }
            assert!(Instant::now() < deadline, "dispatch did not settle: {c}");
            std::thread::sleep(Duration::from_millis(10));
        }
    }
}

fn prefs_path(dir: &Path) -> PathBuf {
    dir.join(browser_pick_lib::PREFERENCES_FILE)
}

/// The app with the real system (real discovery, real launching).
fn app_and_window() -> (App<MockRuntime>, WebviewWindow<MockRuntime>) {
    let app = browser_pick_lib::configure(mock_builder(), Arc::new(MacSystem))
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
    assert_eq!(first["state"], "ask");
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
    assert_eq!(payloads.len(), 3);
    assert_eq!(payloads[0]["revision"], 1);
    assert_eq!(payloads[0]["current"]["url"], "https://a.example/");
    assert_eq!(payloads[0]["current"]["state"], "pending");
    assert_eq!(payloads[1]["revision"], 2);
    assert_eq!(payloads[1]["current"]["state"], "ask");
    assert_eq!(payloads[2], json!({ "revision": 3, "current": null }));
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

// ---------------------------------------------------------------------------
// Phase 5: opening links
// ---------------------------------------------------------------------------

fn open(
    h: &Harness,
    id: &Value,
    browser: &str,
    profile: Option<&str>,
    remember: bool,
) -> Result<Value, Value> {
    invoke_with(
        &h.window,
        "open_request",
        json!({ "id": id, "browserId": browser, "profileId": profile, "remember": remember }),
    )
}

#[test]
fn open_request_launches_the_chosen_profile_with_the_exact_url() {
    let h = Harness::new();
    let url = "https://accounts.example.com/auth?client_id=x&redirect_uri=http%3A%2F%2Flocalhost%3A8080%2Fcb&state=s#f";
    h.receive(&[url, "https://next.example/"]);
    let first = current(&h.window);

    assert_eq!(
        open(&h, &first["id"], "chrome", Some("chrome:Profile 1"), false).unwrap(),
        Value::Null
    );
    assert_eq!(
        h.system.launches(),
        [LaunchPlan::WithArguments {
            app_path: "/Applications/Google Chrome.app".into(),
            args: vec!["--profile-directory=Profile 1".into(), url.into()],
        }]
    );
    let next = current(&h.window);
    assert_eq!(next["url"], "https://next.example/");
    assert_eq!(next["state"], "ask");
    assert!(!prefs_path(h._dir.path()).exists(), "nothing remembered");
}

#[test]
fn open_request_without_a_profile_opens_the_url_in_the_app() {
    let h = Harness::new();
    h.receive(&["https://example.com/"]);
    open(&h, &current(&h.window)["id"], "safari", None, false).unwrap();
    assert_eq!(
        h.system.launches(),
        [LaunchPlan::OpenUrl {
            app_path: "/Applications/Safari.app".into(),
            url: "https://example.com/".into()
        }]
    );
    assert_eq!(current(&h.window), Value::Null);
}

#[test]
fn a_failed_launch_keeps_the_link_for_another_try() {
    let h = Harness::new();
    h.receive(&["https://example.com/"]);
    let id = current(&h.window)["id"].clone();

    h.system.fail_launches.store(true, Ordering::SeqCst);
    let err = open(&h, &id, "safari", None, false).unwrap_err();
    assert_eq!(
        err,
        json!({ "code": "launchFailed", "message": "Safari couldn't be opened" })
    );
    let still = current(&h.window);
    assert_eq!(still["id"], id);
    assert_eq!(still["state"], "ask");

    h.system.fail_launches.store(false, Ordering::SeqCst);
    open(&h, &id, "safari", None, false).unwrap();
    assert_eq!(current(&h.window), Value::Null);
}

#[test]
fn invalid_choices_are_refused_without_launching() {
    let h = Harness::new();
    h.receive(&["https://example.com/"]);
    let id = current(&h.window)["id"].clone();

    for (browser, profile, message) in [
        ("netscape", None, "Browser Pick doesn't know that browser"),
        (
            "safari",
            Some("safari:x"),
            "Safari doesn't let other apps choose a profile",
        ),
        (
            "chrome",
            Some("chrome:Profile 9"),
            "that Google Chrome profile no longer exists",
        ),
    ] {
        let err = open(&h, &id, browser, profile, false).unwrap_err();
        assert_eq!(
            err,
            json!({ "code": "selectionUnavailable", "message": message })
        );
    }
    assert!(h.system.launches().is_empty());
    assert_eq!(current(&h.window)["id"], id);
}

#[test]
fn only_the_current_link_can_be_opened() {
    let h = Harness::new();
    h.receive(&["https://a.example/", "https://b.example/"]);
    for id in [json!(2), json!(99)] {
        assert_eq!(
            open(&h, &id, "safari", None, false).unwrap_err()["code"],
            "requestNotFound"
        );
    }
    assert!(
        open(&h, &json!("1"), "safari", None, false).is_err(),
        "id must be numeric"
    );
    assert!(h.system.launches().is_empty());
}

#[test]
fn rejected_links_cannot_be_opened() {
    let h = Harness::new();
    h.receive(&["ftp://files.example/"]);
    let id = current(&h.window)["id"].clone();
    assert_eq!(
        open(&h, &id, "safari", None, false).unwrap_err()["code"],
        "requestNotFound"
    );
    assert!(h.system.launches().is_empty());
}

#[test]
fn remembering_a_choice_opens_later_links_automatically() {
    let h = Harness::new();
    assert_eq!(
        invoke(&h.window, "get_routing").unwrap(),
        json!({ "routingMode": "ask", "remembered": null, "problem": null })
    );

    h.receive(&["https://a.example/"]);
    open(
        &h,
        &current(&h.window)["id"],
        "chrome",
        Some("chrome:Profile 1"),
        true,
    )
    .unwrap();
    assert_eq!(
        h.saved_preferences()["preferences"],
        json!({
            "routingMode": "remembered", "rememberChoice": true,
            "defaultBrowser": "chrome", "defaultProfile": "chrome:Profile 1"
        })
    );
    assert_eq!(
        invoke(&h.window, "get_routing").unwrap()["remembered"],
        json!({ "browserId": "chrome", "profileId": "chrome:Profile 1" })
    );

    h.receive(&[
        "https://b.example/x?y=1",
        "ftp://c.example/",
        "https://d.example/",
    ]);
    let launched: Vec<_> = h
        .system
        .launches()
        .into_iter()
        .map(|p| match p {
            LaunchPlan::WithArguments { args, .. } => args[1].clone(),
            other => panic!("unexpected {other:?}"),
        })
        .collect();
    assert_eq!(launched, ["https://a.example/", "https://b.example/x?y=1"]);
    let rejected = current(&h.window);
    assert_eq!(rejected["kind"], "rejected", "rejections are still shown");
    assert_eq!(rejected["state"], "ask");

    invoke_with(&h.window, "finish_request", json!({ "id": rejected["id"] })).unwrap();
    h.settle();
    assert_eq!(
        h.system.launches().len(),
        3,
        "the link after the rejection opened too"
    );
    assert_eq!(current(&h.window), Value::Null);
}

#[test]
fn ask_every_time_forgets_the_remembered_choice() {
    let dir = tempfile::tempdir().unwrap();
    let h = Harness::with_preferences(
        dir,
        Some(json!({ "preferences": { "routingMode": "remembered", "defaultBrowser": "safari" } })),
    );
    assert_eq!(
        invoke(&h.window, "ask_every_time").unwrap(),
        json!({ "routingMode": "ask", "remembered": null, "problem": null })
    );
    assert_eq!(
        h.saved_preferences()["preferences"]["defaultBrowser"],
        Value::Null
    );

    h.receive(&["https://example.com/"]);
    assert!(h.system.launches().is_empty());
    assert_eq!(current(&h.window)["state"], "ask");
}

#[test]
fn an_unusable_remembered_choice_falls_back_to_asking_with_a_notice() {
    let dir = tempfile::tempdir().unwrap();
    let h = Harness::with_preferences(
        dir,
        Some(json!({ "preferences": {
            "routingMode": "remembered", "defaultBrowser": "chrome", "defaultProfile": "chrome:Gone"
        } })),
    );
    h.receive(&["https://example.com/"]);
    let c = current(&h.window);
    assert_eq!(c["state"], "ask");
    assert_eq!(
        c["notice"],
        "Your remembered choice couldn't be used: that Google Chrome profile no longer exists. Choose where to open this link."
    );
    assert!(h.system.launches().is_empty());
    assert_eq!(
        h.saved_preferences()["preferences"]["defaultProfile"],
        "chrome:Gone",
        "the saved choice is never changed silently"
    );
}

#[test]
fn a_failed_automatic_launch_falls_back_to_asking() {
    let dir = tempfile::tempdir().unwrap();
    let h = Harness::with_preferences(
        dir,
        Some(json!({ "preferences": { "routingMode": "remembered", "defaultBrowser": "safari" } })),
    );
    h.system.fail_launches.store(true, Ordering::SeqCst);
    h.receive(&["https://example.com/"]);
    let c = current(&h.window);
    assert_eq!(c["state"], "ask");
    assert_eq!(
        c["notice"],
        "Safari couldn't be opened (macOS couldn't open it). Choose where to open this link."
    );
    assert!(!c["notice"].as_str().unwrap().contains("example.com"));
}

#[test]
fn damaged_preferences_are_reported_and_mean_ask() {
    let dir = tempfile::tempdir().unwrap();
    std::fs::write(prefs_path(dir.path()), "{ nope").unwrap();
    let h = Harness::with_preferences(dir, None);
    assert_eq!(
        invoke(&h.window, "get_routing").unwrap()["problem"],
        "Browser Pick's saved preferences are damaged"
    );
    h.receive(&["https://example.com/"]);
    assert_eq!(current(&h.window)["state"], "ask");
}

#[test]
fn allow_http_false_rejects_http_links() {
    let dir = tempfile::tempdir().unwrap();
    let h = Harness::with_preferences(dir, Some(json!({ "security": { "allowHttp": false } })));
    h.receive(&["http://example.com/"]);
    let c = current(&h.window);
    assert_eq!(c["kind"], "rejected");
    assert_eq!(c["reason"], "schemeDisabled");
}

#[test]
fn local_addresses_are_marked() {
    let h = Harness::new();
    h.receive(&["http://localhost:1455/auth/callback?code=abc"]);
    assert_eq!(current(&h.window)["local"], true);
}
