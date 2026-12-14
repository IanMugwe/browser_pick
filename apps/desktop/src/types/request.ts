/** Mirrors `router::CurrentRequest` in src-tauri/src/router/queue.rs. */

interface RequestBase {
  id: number;
  /** Milliseconds since the Unix epoch. */
  receivedAt: number;
  /** Requests waiting, including this one. */
  pending: number;
}

/** A valid web link, exactly as received. */
export interface LinkRequest extends RequestBase {
  kind: "link";
  url: string;
}

/** A link that was not accepted. Carries a safe message, never the URL. */
export interface RejectedRequest extends RequestBase {
  kind: "rejected";
  reason: "unsupportedScheme" | "missingHost" | "tooLong";
  message: string;
}

export type CurrentRequest = LinkRequest | RejectedRequest;

/** Mirrors `router::QueueSnapshot`: the queue state at one revision. */
export interface QueueSnapshot {
  /** Increases on every change; the higher of two snapshots is newer. */
  revision: number;
  current: CurrentRequest | null;
}

/** Mirrors `platform::DefaultBrowserStatus`. */
export interface DefaultBrowserStatus {
  isDefault: boolean;
  /** False in development mode, where macOS can't register the app. */
  canBecomeDefault: boolean;
}
