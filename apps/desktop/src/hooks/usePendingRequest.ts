import { useCallback, useEffect, useState } from "react";
import { finishRequest, getQueue, onQueueChanged } from "../services/tauri";
import type { CurrentRequest, QueueSnapshot } from "../types/request";

export interface PendingRequestState {
  /** The request to show, or null when nothing is waiting. */
  request: CurrentRequest | null;
  /** True for the development preview; no real link is waiting. */
  preview: boolean;
  /** Removes the current request; the next one (if any) replaces it. */
  finish: (id: number) => void;
  /** Hides a request the backend has already removed (opened or gone). */
  forget: (id: number) => void;
}

const EMPTY: QueueSnapshot = { revision: -1, current: null };

/**
 * The link currently waiting for the user's choice, kept in sync with the
 * backend queue (specification §5.7).
 *
 * It subscribes to queue changes, then asks for the queue state, so links
 * that arrived before the window loaded are picked up. Replies and events
 * can arrive in either order, so only a snapshot with a higher revision
 * replaces the one shown.
 *
 * Development builds can show a sample link with `VITE_PREVIEW_URL`
 * (e.g. `VITE_PREVIEW_URL=https://github.com/login pnpm dev`), since
 * `tauri dev` runs outside an app bundle and can't receive links. That code
 * is compiled out of production builds.
 */
export function usePendingRequest(): PendingRequestState {
  const [preview, setPreview] = useState<CurrentRequest | null>(devPreviewRequest);
  const [snapshot, setSnapshot] = useState<QueueSnapshot>(EMPTY);
  const [finished, setFinished] = useState<ReadonlySet<number>>(() => new Set());

  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    const accept = (next: QueueSnapshot) => {
      if (active) setSnapshot((shown) => (next.revision > shown.revision ? next : shown));
    };

    const subscribed = onQueueChanged(accept).then(
      (fn) => {
        if (active) unlisten = fn;
        else fn();
      },
      () => {
        // Still fetch the queue below, so waiting links are shown even if
        // live updates are unavailable.
      },
    );
    subscribed
      .then(() => getQueue())
      .then(accept)
      .catch(() => {
        // Without the backend there are no links to show; the status screen
        // reports backend problems.
      });

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  const finish = useCallback(
    (id: number) => {
      if (preview && preview.id === id) {
        setPreview(null);
        return;
      }
      // Hide it right away; the backend then announces the next request.
      setFinished((ids) => new Set(ids).add(id));
      finishRequest(id).catch(() => {});
    },
    [preview],
  );

  const forget = useCallback((id: number) => {
    setFinished((ids) => new Set(ids).add(id));
  }, []);

  if (preview) return { request: preview, preview: true, finish, forget };
  const current = snapshot.current;
  const request = current && !finished.has(current.id) ? current : null;
  return { request, preview: false, finish, forget };
}

function devPreviewRequest(): CurrentRequest | null {
  if (!import.meta.env.DEV) return null;
  const url: unknown = import.meta.env.VITE_PREVIEW_URL;
  if (typeof url !== "string" || url === "") return null;
  return {
    kind: "link",
    id: -1,
    receivedAt: Date.now(),
    pending: 1,
    state: "ask",
    automatic: false,
    notice: null,
    url,
    local: false,
  };
}
