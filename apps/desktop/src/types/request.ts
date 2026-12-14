/** Mirrors `router::CurrentRequest` in src-tauri/src/router/queue.rs. */

interface RequestBase {
  id: number;
  /** Milliseconds since the Unix epoch. */
  receivedAt: number;
  /** Requests waiting, including this one. */
  pending: number;
  /**
   * `pending`: just arrived; `ask`: waiting for the user's choice;
   * `opening`: a browser is being opened.
   */
  state: "pending" | "ask" | "opening";
  /** True while it is being opened with the remembered choice. */
  automatic: boolean;
  /** Something the user should know, e.g. why the remembered choice wasn't used. */
  notice: string | null;
}

/** A valid web link, exactly as received. */
export interface LinkRequest extends RequestBase {
  kind: "link";
  url: string;
  /** An address on this Mac (localhost), e.g. a sign-in callback. */
  local: boolean;
}

/** A link that was not accepted. Carries a safe message, never the URL. */
export interface RejectedRequest extends RequestBase {
  kind: "rejected";
  reason: "unsupportedScheme" | "schemeDisabled" | "missingHost" | "tooLong";
  message: string;
}

export type CurrentRequest = LinkRequest | RejectedRequest;

/** Mirrors `router::QueueSnapshot`: the queue state at one revision. */
export interface QueueSnapshot {
  /** Increases on every change; the higher of two snapshots is newer. */
  revision: number;
  current: CurrentRequest | null;
}

/** Mirrors `preferences::RememberedChoice`. */
export interface RememberedChoice {
  browserId: string;
  profileId: string | null;
}

/** Mirrors `commands::RoutingView`: how links are routed. */
export interface Routing {
  routingMode: "ask" | "remembered";
  remembered: RememberedChoice | null;
  /** Set when the saved preferences couldn't be read. */
  problem: string | null;
}

/** Mirrors `platform::DefaultBrowserStatus`. */
export interface DefaultBrowserStatus {
  isDefault: boolean;
  /** False in development mode, where macOS can't register the app. */
  canBecomeDefault: boolean;
}
