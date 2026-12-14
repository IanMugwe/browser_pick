//! The queue of links waiting to be handled (specification §5.7).
//!
//! - Every link gets its own entry with a unique id; nothing is merged or
//!   reordered, and the URL is kept exactly as received (specification §10).
//! - Invalid links are queued as rejections so the user is told about them,
//!   but their URL is not kept.
//! - Only the oldest entry (the head) is ever handled. It moves through
//!   [`RequestState`]: `Pending` (just arrived) → `Ask` (shown to the user)
//!   or `Opening` (a launch is in progress) → removed by `finish`. A failed
//!   launch moves it back to `Ask` with a notice, so one failure never
//!   blocks the links behind it.

use std::collections::VecDeque;

use serde::Serialize;
use url::Url;

use super::validation::{Rejection, is_local, validate};
use crate::preferences::SecurityPreferences;

/// Most links that can wait at once. Beyond this, new links are dropped, so
/// a flood of links from a misbehaving app cannot exhaust memory.
pub const MAX_PENDING: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq)]
enum Entry {
    Link { url: String, local: bool },
    Rejected(Rejection),
}

/// Where a request is in its handling.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum RequestState {
    /// Just arrived; not yet checked against the remembered choice.
    Pending,
    /// Waiting for the user to choose.
    Ask,
    /// Being opened, by the user's choice or automatically.
    Opening,
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Queued {
    id: u64,
    received_at_ms: u64,
    entry: Entry,
    state: RequestState,
    automatic: bool,
    notice: Option<String>,
}

#[derive(Debug, Default)]
pub struct RequestQueue {
    items: VecDeque<Queued>,
    next_id: u64,
    /// Increases on every change, so the frontend can tell which of two
    /// snapshots (a command reply and an event) is newer.
    revision: u64,
}

/// The queue state sent to the frontend.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QueueSnapshot {
    pub revision: u64,
    pub current: Option<CurrentRequest>,
}

/// What happened to a pushed link.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PushOutcome {
    Queued {
        id: u64,
    },
    Rejected {
        id: u64,
    },
    /// The queue was full; the link was not kept.
    Dropped,
}

/// The request the frontend should show, with how many are waiting.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CurrentRequest {
    pub id: u64,
    /// Milliseconds since the Unix epoch.
    pub received_at: u64,
    /// Requests waiting, including this one.
    pub pending: usize,
    pub state: RequestState,
    /// True while it is being opened with the remembered choice.
    pub automatic: bool,
    /// Something the user should know, e.g. why the remembered choice
    /// wasn't used. Never contains the link.
    pub notice: Option<String>,
    #[serde(flatten)]
    pub details: RequestDetails,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum RequestDetails {
    /// A valid link, exactly as received. `local` marks addresses on this
    /// Mac (specification §10).
    Link { url: String, local: bool },
    /// An invalid link. Only a code and a safe message; never the URL.
    Rejected {
        reason: &'static str,
        message: String,
    },
}

/// The head request, as needed to open it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Head {
    Link { id: u64, url: String },
    Rejected { id: u64 },
}

impl RequestQueue {
    pub fn new() -> Self {
        Self {
            items: VecDeque::new(),
            next_id: 1,
            revision: 0,
        }
    }

    /// Validates and queues a link.
    pub fn push(
        &mut self,
        url: &Url,
        received_at_ms: u64,
        policy: &SecurityPreferences,
    ) -> PushOutcome {
        if self.items.len() >= MAX_PENDING {
            return PushOutcome::Dropped;
        }
        let id = self.next_id;
        self.next_id += 1;
        let (entry, outcome) = match validate(url, policy) {
            Ok(()) => (
                Entry::Link {
                    url: url.as_str().to_owned(),
                    local: is_local(url),
                },
                PushOutcome::Queued { id },
            ),
            Err(rejection) => (Entry::Rejected(rejection), PushOutcome::Rejected { id }),
        };
        self.items.push_back(Queued {
            id,
            received_at_ms,
            entry,
            state: RequestState::Pending,
            automatic: false,
            notice: None,
        });
        self.revision += 1;
        outcome
    }

    /// The oldest waiting request, if any.
    pub fn current(&self) -> Option<CurrentRequest> {
        let front = self.items.front()?;
        Some(CurrentRequest {
            id: front.id,
            received_at: front.received_at_ms,
            pending: self.items.len(),
            state: front.state,
            automatic: front.automatic,
            notice: front.notice.clone(),
            details: match &front.entry {
                Entry::Link { url, local } => RequestDetails::Link {
                    url: url.clone(),
                    local: *local,
                },
                Entry::Rejected(r) => RequestDetails::Rejected {
                    reason: r.code(),
                    message: r.message(),
                },
            },
        })
    }

    /// The head request if it is in `state`.
    pub fn head_in(&self, state: RequestState) -> Option<Head> {
        let front = self.items.front().filter(|q| q.state == state)?;
        Some(match &front.entry {
            Entry::Link { url, .. } => Head::Link {
                id: front.id,
                url: url.clone(),
            },
            Entry::Rejected(_) => Head::Rejected { id: front.id },
        })
    }

    /// Starts opening the head request if it is `id`, is a link, and isn't
    /// already being opened. Returns its URL. This is what stops a link from
    /// being opened twice (for example by a double click).
    pub fn begin_opening(&mut self, id: u64, automatic: bool) -> Option<String> {
        let front = self.items.front_mut().filter(|q| q.id == id)?;
        let Entry::Link { url, .. } = &front.entry else {
            return None;
        };
        if front.state == RequestState::Opening {
            return None;
        }
        let url = url.clone();
        front.state = RequestState::Opening;
        front.automatic = automatic;
        front.notice = None;
        self.revision += 1;
        Some(url)
    }

    /// Hands the head request `id` to the user, with an optional notice.
    pub fn ask_user(&mut self, id: u64, notice: Option<String>) -> bool {
        let Some(front) = self.items.front_mut().filter(|q| q.id == id) else {
            return false;
        };
        front.state = RequestState::Ask;
        front.automatic = false;
        front.notice = notice;
        self.revision += 1;
        true
    }

    /// Removes a request by id. Returns false if it was already gone, for
    /// example when the same request is finished twice.
    pub fn finish(&mut self, id: u64) -> bool {
        match self.items.iter().position(|q| q.id == id) {
            Some(index) => {
                self.items.remove(index);
                self.revision += 1;
                true
            }
            None => false,
        }
    }

    pub fn snapshot(&self) -> QueueSnapshot {
        QueueSnapshot {
            revision: self.revision,
            current: self.current(),
        }
    }

    pub fn len(&self) -> usize {
        self.items.len()
    }

    pub fn is_empty(&self) -> bool {
        self.items.is_empty()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(raw: &str) -> Url {
        Url::parse(raw).unwrap()
    }

    fn push(q: &mut RequestQueue, raw: &str) -> PushOutcome {
        q.push(&url(raw), 0, &SecurityPreferences::default())
    }

    #[test]
    fn empty_queue_has_no_current_request() {
        assert_eq!(RequestQueue::new().current(), None);
    }

    #[test]
    fn keeps_links_in_arrival_order_with_unique_ids() {
        let mut q = RequestQueue::new();
        let p = SecurityPreferences::default();
        assert_eq!(
            q.push(&url("https://a.example/"), 10, &p),
            PushOutcome::Queued { id: 1 }
        );
        assert_eq!(
            q.push(&url("https://b.example/"), 20, &p),
            PushOutcome::Queued { id: 2 }
        );

        let current = q.current().unwrap();
        assert_eq!(current.id, 1);
        assert_eq!(current.received_at, 10);
        assert_eq!(current.pending, 2);
        assert_eq!(current.state, RequestState::Pending);
        assert_eq!(
            current.details,
            RequestDetails::Link {
                url: "https://a.example/".into(),
                local: false
            }
        );

        assert!(q.finish(1));
        let next = q.current().unwrap();
        assert_eq!(next.id, 2);
        assert_eq!(next.pending, 1);
    }

    #[test]
    fn preserves_query_and_fragment() {
        let mut q = RequestQueue::new();
        let raw = "https://accounts.example.com/o/oauth2/auth?client_id=x&redirect_uri=http%3A%2F%2Flocalhost%3A8080%2Fcb&state=abc#frag";
        push(&mut q, raw);
        assert_eq!(
            q.head_in(RequestState::Pending),
            Some(Head::Link {
                id: 1,
                url: raw.into()
            })
        );
    }

    #[test]
    fn marks_local_addresses() {
        let mut q = RequestQueue::new();
        push(&mut q, "http://localhost:1455/auth/callback?code=x");
        assert!(matches!(
            q.current().unwrap().details,
            RequestDetails::Link { local: true, .. }
        ));
    }

    #[test]
    fn identical_links_are_separate_requests() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        push(&mut q, "https://a.example/");
        assert_eq!(q.len(), 2);
    }

    #[test]
    fn invalid_links_are_queued_as_rejections_without_their_url() {
        let mut q = RequestQueue::new();
        assert_eq!(
            push(&mut q, "ftp://files.example/secret-token"),
            PushOutcome::Rejected { id: 1 }
        );
        let current = q.current().unwrap();
        assert!(matches!(
            current.details,
            RequestDetails::Rejected {
                reason: "unsupportedScheme",
                ..
            }
        ));
        let json = serde_json::to_string(&current).unwrap();
        assert!(!json.contains("secret-token"));
        assert!(!json.contains("files.example"));
        assert_eq!(
            q.head_in(RequestState::Pending),
            Some(Head::Rejected { id: 1 })
        );
    }

    #[test]
    fn a_rejected_link_does_not_block_the_next_one() {
        let mut q = RequestQueue::new();
        push(&mut q, "ftp://x.example/");
        push(&mut q, "https://ok.example/");
        assert!(q.finish(1));
        assert_eq!(
            q.head_in(RequestState::Pending),
            Some(Head::Link {
                id: 2,
                url: "https://ok.example/".into()
            })
        );
    }

    #[test]
    fn a_link_can_only_be_opened_once_at_a_time() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        assert_eq!(q.begin_opening(1, false), Some("https://a.example/".into()));
        assert_eq!(q.begin_opening(1, false), None, "second attempt refused");
        assert_eq!(q.current().unwrap().state, RequestState::Opening);
    }

    #[test]
    fn only_the_head_link_can_be_opened() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        push(&mut q, "https://b.example/");
        assert_eq!(q.begin_opening(2, false), None);
        assert_eq!(q.begin_opening(42, false), None);
    }

    #[test]
    fn rejected_links_cannot_be_opened() {
        let mut q = RequestQueue::new();
        push(&mut q, "ftp://x.example/");
        assert_eq!(q.begin_opening(1, false), None);
    }

    #[test]
    fn failed_opening_returns_to_the_user_with_a_notice() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        q.begin_opening(1, true);
        assert!(q.current().unwrap().automatic);
        assert!(q.ask_user(1, Some("Couldn't open Brave.".into())));
        let current = q.current().unwrap();
        assert_eq!(current.state, RequestState::Ask);
        assert!(!current.automatic);
        assert_eq!(current.notice.as_deref(), Some("Couldn't open Brave."));
        assert_eq!(q.begin_opening(1, false), Some("https://a.example/".into()));
        assert_eq!(q.current().unwrap().notice, None, "notice cleared on retry");
    }

    #[test]
    fn ask_user_only_applies_to_the_head() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        push(&mut q, "https://b.example/");
        assert!(!q.ask_user(2, None));
        assert_eq!(
            q.head_in(RequestState::Pending),
            Some(Head::Link {
                id: 1,
                url: "https://a.example/".into()
            })
        );
    }

    #[test]
    fn finishing_twice_or_an_unknown_id_is_harmless() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        assert!(q.finish(1));
        assert!(!q.finish(1));
        assert!(!q.finish(42));
        assert!(q.is_empty());
    }

    #[test]
    fn a_waiting_request_can_be_finished_before_the_current_one() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        push(&mut q, "https://b.example/");
        assert!(q.finish(2));
        assert_eq!(q.current().unwrap().id, 1);
        assert_eq!(q.current().unwrap().pending, 1);
    }

    #[test]
    fn ids_are_not_reused_after_finishing() {
        let mut q = RequestQueue::new();
        push(&mut q, "https://a.example/");
        q.finish(1);
        assert_eq!(
            push(&mut q, "https://b.example/"),
            PushOutcome::Queued { id: 2 }
        );
    }

    #[test]
    fn drops_links_beyond_the_limit() {
        let mut q = RequestQueue::new();
        for _ in 0..MAX_PENDING {
            assert!(matches!(
                push(&mut q, "https://a.example/"),
                PushOutcome::Queued { .. }
            ));
        }
        assert_eq!(push(&mut q, "https://b.example/"), PushOutcome::Dropped);
        assert_eq!(q.len(), MAX_PENDING);
        q.finish(1);
        assert!(matches!(
            push(&mut q, "https://b.example/"),
            PushOutcome::Queued { .. }
        ));
    }

    #[test]
    fn revision_increases_on_every_change_only() {
        let mut q = RequestQueue::new();
        assert_eq!(q.snapshot().revision, 0);
        push(&mut q, "https://a.example/");
        push(&mut q, "ftp://b.example/");
        assert_eq!(q.snapshot().revision, 2);
        q.begin_opening(1, false);
        assert_eq!(q.snapshot().revision, 3);
        q.begin_opening(1, false);
        assert_eq!(q.snapshot().revision, 3, "refused attempt changes nothing");
        q.ask_user(1, None);
        assert_eq!(q.snapshot().revision, 4);
        q.finish(1);
        assert_eq!(q.snapshot().revision, 5);
        q.finish(1);
        assert_eq!(q.snapshot().revision, 5, "no change, no new revision");
    }

    #[test]
    fn dropped_links_do_not_change_the_revision() {
        let mut q = RequestQueue::new();
        for _ in 0..MAX_PENDING {
            push(&mut q, "https://a.example/");
        }
        let before = q.snapshot().revision;
        assert_eq!(push(&mut q, "https://b.example/"), PushOutcome::Dropped);
        assert_eq!(q.snapshot().revision, before);
    }

    #[test]
    fn serializes_for_the_frontend() {
        let mut q = RequestQueue::new();
        let p = SecurityPreferences::default();
        q.push(&url("https://a.example/x?y=1"), 1234, &p);
        q.push(&url("mailto:a@b.example"), 1300, &p);
        assert_eq!(
            serde_json::to_value(q.current().unwrap()).unwrap(),
            serde_json::json!({
                "id": 1, "receivedAt": 1234, "pending": 2,
                "state": "pending", "automatic": false, "notice": null,
                "kind": "link", "url": "https://a.example/x?y=1", "local": false
            })
        );
        q.finish(1);
        assert_eq!(serde_json::to_value(q.snapshot()).unwrap()["revision"], 3);
        assert_eq!(
            serde_json::to_value(q.current().unwrap()).unwrap(),
            serde_json::json!({
                "id": 2, "receivedAt": 1300, "pending": 1,
                "state": "pending", "automatic": false, "notice": null,
                "kind": "rejected", "reason": "unsupportedScheme",
                "message": "Links starting with \"mailto:\" aren't supported. Browser Pick only opens web links (http and https)."
            })
        );
    }
}
