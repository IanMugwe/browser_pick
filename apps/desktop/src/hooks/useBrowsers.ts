import { useEffect, useState } from "react";
import { discoverBrowsers } from "../services/tauri";
import type { Browser } from "../types/browser";
import { isAppError } from "../types/error";

export type BrowsersState =
  | { status: "loading" }
  | { status: "ready"; browsers: Browser[] }
  | { status: "error"; message: string };

/** Discovers browsers once when the component mounts. */
export function useBrowsers(): BrowsersState {
  const [state, setState] = useState<BrowsersState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    discoverBrowsers()
      .then((browsers) => {
        if (!cancelled) setState({ status: "ready", browsers });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        // AppError messages are written to be safe to show; anything else is not.
        const message = isAppError(err) ? err.message : "an unexpected error occurred";
        setState({ status: "error", message });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
