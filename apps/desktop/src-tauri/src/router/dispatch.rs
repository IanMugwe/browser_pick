//! Decides what happens to the head of the queue (specification §5.5, §5.7).
//!
//! - Ask every time (default): the head is handed to the user and the
//!   window is shown.
//! - Remembered choice: the head link is opened automatically, without
//!   showing the window. If the remembered browser or profile can't be used,
//!   or the launch fails, the link is handed to the user with a notice
//!   saying why. The saved choice itself is never changed here (specification §5.5).
//!
//! Runs on a background thread, because discovery reads files and launching
//! waits for macOS. Only one dispatch runs at a time; a request to dispatch
//! while one is running makes it go round again, so no link is left behind.

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Manager, Runtime};

use super::{Head, RequestState, SharedQueue, lock, notify_queue_changed, show_main_window};
use crate::launch::{plan_launch, resolve_selection};
use crate::preferences::{Preferences, PreferencesStore};
use crate::system::SharedSystem;

#[derive(Debug, Default)]
pub struct Dispatcher {
    busy: Mutex<()>,
    rerun: AtomicBool,
}

/// Starts handling the head of the queue. With a remembered choice this
/// runs in the background, because it discovers browsers and waits for
/// macOS; otherwise the link is handed to the user straight away.
pub fn dispatch<R: Runtime>(app: &AppHandle<R>) {
    let remembered = app
        .try_state::<PreferencesStore>()
        .is_some_and(|s| s.get().remembered().is_some());
    if remembered {
        let app = app.clone();
        tauri::async_runtime::spawn_blocking(move || dispatch_now(&app));
    } else {
        dispatch_now(app);
    }
}

/// Handles the head of the queue on the current thread. Used directly by
/// tests; the app uses [`dispatch`].
pub fn dispatch_now<R: Runtime>(app: &AppHandle<R>) {
    let dispatcher = app.state::<Dispatcher>();
    loop {
        // Set before trying the lock, so a running dispatch that is about to
        // finish is guaranteed to see it.
        dispatcher.rerun.store(true, Ordering::SeqCst);
        let Ok(_guard) = dispatcher.busy.try_lock() else {
            return;
        };
        dispatcher.rerun.store(false, Ordering::SeqCst);
        process(app);
        drop(_guard);
        if !dispatcher.rerun.load(Ordering::SeqCst) {
            return;
        }
    }
}

fn process<R: Runtime>(app: &AppHandle<R>) {
    let queue = app.state::<SharedQueue>();
    loop {
        let prefs: Preferences = app
            .try_state::<PreferencesStore>()
            .map(|s| s.get())
            .unwrap_or_default();
        let Some(head) = lock(&queue).head_in(RequestState::Pending) else {
            return;
        };

        let (id, url, choice) = match (head, prefs.remembered()) {
            (Head::Link { id, url }, Some(choice)) => (id, url, choice),
            (Head::Link { id, .. } | Head::Rejected { id }, _) => {
                hand_to_user(app, id, None);
                return;
            }
        };

        let system = app.state::<SharedSystem>();
        let browsers = match system.discover_browsers() {
            Ok(browsers) => browsers,
            Err(e) => {
                hand_to_user(
                    app,
                    id,
                    Some(format!("Your remembered choice couldn't be used: {e}.")),
                );
                return;
            }
        };
        let (browser, profile) = match resolve_selection(
            &browsers,
            &choice.browser_id,
            choice.profile_id.as_deref(),
        ) {
            Ok(found) => found,
            Err(e) => {
                hand_to_user(
                    app,
                    id,
                    Some(format!(
                        "Your remembered choice couldn't be used: {e}. Choose where to open this link."
                    )),
                );
                return;
            }
        };

        if lock(&queue).begin_opening(id, true).is_none() {
            return;
        }
        notify_queue_changed(app, lock(&queue).snapshot());

        match system.launch(&plan_launch(browser, profile, &url)) {
            Ok(()) => {
                let snapshot = {
                    let mut q = lock(&queue);
                    q.finish(id);
                    q.snapshot()
                };
                notify_queue_changed(app, snapshot);
            }
            Err(e) => {
                hand_to_user(
                    app,
                    id,
                    Some(format!(
                        "{} couldn't be opened ({e}). Choose where to open this link.",
                        browser.name
                    )),
                );
                return;
            }
        }
    }
}

fn hand_to_user<R: Runtime>(app: &AppHandle<R>, id: u64, notice: Option<String>) {
    if cfg!(debug_assertions) {
        // Debug builds only. Says which path the request took; never the link.
        let why = if notice.is_some() {
            " (remembered choice not used)"
        } else {
            ""
        };
        eprintln!("[browser-pick] request {id}: asking the user{why}");
    }
    let queue = app.state::<SharedQueue>();
    let snapshot = {
        let mut q = lock(&queue);
        q.ask_user(id, notice);
        q.snapshot()
    };
    notify_queue_changed(app, snapshot);
    show_main_window(app);
}
