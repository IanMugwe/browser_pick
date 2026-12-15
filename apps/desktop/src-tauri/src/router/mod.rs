//! Incoming links (specification §5.1, §5.7, §5.8, §10).
//!
//! macOS hands links to Browser Pick through Launch Services; Tauri delivers
//! them as `RunEvent::Opened`, both when a link launches the app and while it
//! is already running. Each link is validated and added to a
//! [`RequestQueue`]; the [`dispatch`] step then either opens it with the
//! remembered choice or hands it to the user.
//!
//! URLs are never logged (specification §11.4).

mod dispatch;
mod queue;
mod validation;

use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use tauri::{AppHandle, Emitter, Manager, Runtime};
use url::Url;

pub use dispatch::{Dispatcher, dispatch, dispatch_now};
pub use queue::{
    CurrentRequest, Head, MAX_PENDING, PushOutcome, QueueSnapshot, RequestDetails, RequestQueue,
    RequestState,
};
pub use validation::{MAX_URL_LENGTH, Rejection, is_local, validate};

use crate::preferences::PreferencesStore;

/// Event sent to the frontend whenever the queue changes. Payload: a
/// [`QueueSnapshot`] (revision and current request).
pub const QUEUE_CHANGED_EVENT: &str = "routing-queue-changed";

/// The queue, shared between the event loop and IPC commands.
pub type SharedQueue = Mutex<RequestQueue>;

/// Locks the queue. A panic while holding the lock cannot leave the queue
/// half-updated (every mutation is a single push or remove), so a poisoned
/// lock is recovered rather than taking the app down.
pub fn lock(queue: &SharedQueue) -> std::sync::MutexGuard<'_, RequestQueue> {
    queue
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// Handles links delivered by the operating system: queues them, tells the
/// frontend, and starts dispatching (which opens them with the remembered
/// choice or brings the window forward).
pub fn receive_urls<R: Runtime>(app: &AppHandle<R>, urls: &[Url]) {
    let snapshot = queue_urls(app, urls);
    if let Some(snapshot) = snapshot {
        notify_queue_changed(app, snapshot);
        dispatch(app);
    }
}

/// Validates and queues links; returns the new queue state, or None if
/// there were no links.
pub fn queue_urls<R: Runtime>(app: &AppHandle<R>, urls: &[Url]) -> Option<QueueSnapshot> {
    if urls.is_empty() {
        return None;
    }
    let policy = app
        .try_state::<PreferencesStore>()
        .map(|p| p.get().security)
        .unwrap_or_default();
    let state = app.state::<SharedQueue>();
    let mut queue = lock(&state);
    let now = now_ms();
    let outcomes: Vec<PushOutcome> = urls
        .iter()
        .map(|url| queue.push(url, now, &policy))
        .collect();
    debug_log_received(&outcomes, queue.len());
    Some(queue.snapshot())
}

/// After the user has dealt with a request: handle the next one, and put
/// the window away when nothing is left (specification §5.1 step 7).
pub fn after_user_finished<R: Runtime>(app: &AppHandle<R>) {
    let empty = lock(&app.state::<SharedQueue>()).is_empty();
    if empty {
        hide_main_window(app);
    } else {
        dispatch(app);
    }
}

/// Sends the queue state to the frontend. A failed emit only means no
/// window is listening yet; the frontend asks for the queue state when it
/// starts, so nothing is lost.
pub fn notify_queue_changed<R: Runtime>(app: &AppHandle<R>, snapshot: QueueSnapshot) {
    let _ = app.emit(QUEUE_CHANGED_EVENT, snapshot);
}

/// Debug builds only: prints how many links arrived and what happened to
/// them, for checking link delivery from macOS. Never prints URLs
/// (specification §11.4). Release builds compile this to nothing.
fn debug_log_received(outcomes: &[PushOutcome], pending: usize) {
    if cfg!(debug_assertions) {
        let count = |f: fn(&PushOutcome) -> bool| outcomes.iter().filter(|o| f(o)).count();
        eprintln!(
            "[browser-pick] received {} link(s): {} queued, {} rejected, {} dropped; {} waiting",
            outcomes.len(),
            count(|o| matches!(o, PushOutcome::Queued { .. })),
            count(|o| matches!(o, PushOutcome::Rejected { .. })),
            count(|o| matches!(o, PushOutcome::Dropped)),
            pending,
        );
    }
}

pub fn show_main_window<R: Runtime>(app: &AppHandle<R>) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    // Called from the dispatch thread too; AppKit needs the main thread, and
    // the steps must run in this order.
    let _ = app.run_on_main_thread(move || {
        // Only Tauri's real runtime (Wry) has an NSWindow behind the handle;
        // the mock runtime used by the IPC tests does not.
        #[cfg(target_os = "macos")]
        if std::any::TypeId::of::<R>() == std::any::TypeId::of::<tauri::Wry>()
            && let Ok(ns_window) = window.ns_window()
        {
            // SAFETY: a real NSWindow (checked above), used on the main thread.
            unsafe { crate::platform::leave_inactive_space(ns_window) };
        }
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    });
}

fn hide_main_window<R: Runtime>(app: &AppHandle<R>) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| u64::try_from(d.as_millis()).unwrap_or(u64::MAX))
        .unwrap_or(0)
}
