//! The queue of links waiting for the user (README §5.7).
//!
//! - Every link gets its own entry with a unique id; nothing is merged or
//!   reordered, and the URL is kept exactly as received (README §10).
//! - Invalid links are queued as rejections so the user is told about them,
//!   but their URL is not kept.
//! - The oldest entry is current; finishing an entry (opened, cancelled or
//!   dismissed) removes it, so one failed link never blocks the rest.

use std::collections::VecDeque;

use serde::Serialize;
use url::Url;

use super::validation::{Rejection, validate};

/// Most links that can wait at once. Beyond this, new links are dropped, so
/// a flood of links from a misbehaving app cannot exhaust memory.
pub const MAX_PENDING: usize = 100;

#[derive(Debug, Clone, PartialEq, Eq)]
enum Entry {
    Link { url: String },
    Rejected(Rejection),
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct Queued {
    id: u64,
    received_at_ms: u64,
    entry: Entry,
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
    /// A valid link, exactly as received.
    Link { url: String },
    /// An invalid link. Only a code and a safe message; never the URL.
    Rejected {
        reason: &'static str,
        message: String,
    },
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
    pub fn push(&mut self, url: &Url, received_at_ms: u64) -> PushOutcome {
        if self.items.len() >= MAX_PENDING {
            return PushOutcome::Dropped;
        }
        let id = self.next_id;
        self.next_id += 1;
        let (entry, outcome) = match validate(url) {
            Ok(()) => (
                Entry::Link {
                    url: url.as_str().to_owned(),
                },
                PushOutcome::Queued { id },
            ),
            Err(rejection) => (Entry::Rejected(rejection), PushOutcome::Rejected { id }),
        };
        self.items.push_back(Queued {
            id,
            received_at_ms,
            entry,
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
            details: match &front.entry {
                Entry::Link { url } => RequestDetails::Link { url: url.clone() },
                Entry::Rejected(r) => RequestDetails::Rejected {
                    reason: r.code(),
                    message: r.message(),
                },
            },
        })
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

    #[test]
    fn empty_queue_has_no_current_request() {
        assert_eq!(RequestQueue::new().current(), None);
    }

    #[test]
    fn keeps_links_in_arrival_order_with_unique_ids() {
        let mut q = RequestQueue::new();
        assert_eq!(
            q.push(&url("https://a.example/"), 10),
            PushOutcome::Queued { id: 1 }
        );
        assert_eq!(
            q.push(&url("https://b.example/"), 20),
            PushOutcome::Queued { id: 2 }
        );

        let current = q.current().unwrap();
        assert_eq!(current.id, 1);
        assert_eq!(current.received_at, 10);
        assert_eq!(current.pending, 2);
        assert_eq!(
            current.details,
            RequestDetails::Link {
                url: "https://a.example/".into()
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
        q.push(&url(raw), 0);
        assert_eq!(
            q.current().unwrap().details,
            RequestDetails::Link { url: raw.into() }
        );
    }

    #[test]
    fn identical_links_are_separate_requests() {
        let mut q = RequestQueue::new();
        q.push(&url("https://a.example/"), 0);
        q.push(&url("https://a.example/"), 0);
        assert_eq!(q.len(), 2);
    }

    #[test]
    fn invalid_links_are_queued_as_rejections_without_their_url() {
        let mut q = RequestQueue::new();
        assert_eq!(
            q.push(&url("ftp://files.example/secret-token"), 5),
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
    }

    #[test]
    fn a_rejected_link_does_not_block_the_next_one() {
        let mut q = RequestQueue::new();
        q.push(&url("ftp://x.example/"), 0);
        q.push(&url("https://ok.example/"), 0);
        assert!(q.finish(1));
        assert_eq!(
            q.current().unwrap().details,
            RequestDetails::Link {
                url: "https://ok.example/".into()
            }
        );
    }

    #[test]
    fn finishing_twice_or_an_unknown_id_is_harmless() {
        let mut q = RequestQueue::new();
        q.push(&url("https://a.example/"), 0);
        assert!(q.finish(1));
        assert!(!q.finish(1));
        assert!(!q.finish(42));
        assert!(q.is_empty());
    }

    #[test]
    fn a_waiting_request_can_be_finished_before_the_current_one() {
        let mut q = RequestQueue::new();
        q.push(&url("https://a.example/"), 0);
        q.push(&url("https://b.example/"), 0);
        assert!(q.finish(2));
        assert_eq!(q.current().unwrap().id, 1);
        assert_eq!(q.current().unwrap().pending, 1);
    }

    #[test]
    fn ids_are_not_reused_after_finishing() {
        let mut q = RequestQueue::new();
        q.push(&url("https://a.example/"), 0);
        q.finish(1);
        assert_eq!(
            q.push(&url("https://b.example/"), 0),
            PushOutcome::Queued { id: 2 }
        );
    }

    #[test]
    fn drops_links_beyond_the_limit() {
        let mut q = RequestQueue::new();
        for _ in 0..MAX_PENDING {
            assert!(matches!(
                q.push(&url("https://a.example/"), 0),
                PushOutcome::Queued { .. }
            ));
        }
        assert_eq!(q.push(&url("https://b.example/"), 0), PushOutcome::Dropped);
        assert_eq!(q.len(), MAX_PENDING);
        q.finish(1);
        assert!(matches!(
            q.push(&url("https://b.example/"), 0),
            PushOutcome::Queued { .. }
        ));
    }

    #[test]
    fn revision_increases_on_every_change_only() {
        let mut q = RequestQueue::new();
        assert_eq!(q.snapshot().revision, 0);
        q.push(&url("https://a.example/"), 0);
        q.push(&url("ftp://b.example/"), 0);
        assert_eq!(q.snapshot().revision, 2);
        q.finish(1);
        assert_eq!(q.snapshot().revision, 3);
        q.finish(1);
        assert_eq!(q.snapshot().revision, 3, "no change, no new revision");
    }

    #[test]
    fn dropped_links_do_not_change_the_revision() {
        let mut q = RequestQueue::new();
        for _ in 0..MAX_PENDING {
            q.push(&url("https://a.example/"), 0);
        }
        let before = q.snapshot().revision;
        assert_eq!(q.push(&url("https://b.example/"), 0), PushOutcome::Dropped);
        assert_eq!(q.snapshot().revision, before);
    }

    #[test]
    fn serializes_for_the_frontend() {
        let mut q = RequestQueue::new();
        q.push(&url("https://a.example/x?y=1"), 1234);
        q.push(&url("mailto:a@b.example"), 1300);
        assert_eq!(
            serde_json::to_value(q.current().unwrap()).unwrap(),
            serde_json::json!({
                "id": 1, "receivedAt": 1234, "pending": 2,
                "kind": "link", "url": "https://a.example/x?y=1"
            })
        );
        q.finish(1);
        assert_eq!(serde_json::to_value(q.snapshot()).unwrap()["revision"], 3);
        assert_eq!(
            serde_json::to_value(q.current().unwrap()).unwrap(),
            serde_json::json!({
                "id": 2, "receivedAt": 1300, "pending": 1,
                "kind": "rejected", "reason": "unsupportedScheme",
                "message": "Links starting with \"mailto:\" aren't supported. Browser Pick only opens web links (http and https)."
            })
        );
    }
}
