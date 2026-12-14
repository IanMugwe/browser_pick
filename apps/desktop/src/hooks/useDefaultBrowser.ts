import { useCallback, useEffect, useState } from "react";
import { getDefaultBrowserStatus, setAsDefaultBrowser } from "../services/tauri";
import { isAppError } from "../types/error";
import type { DefaultBrowserStatus } from "../types/request";

export type DefaultBrowserState =
  | { status: "loading" }
  | { status: "ready"; value: DefaultBrowserStatus; busy: boolean; error: string | null };

/** Whether Browser Pick is the default browser, and a way to make it so. */
export function useDefaultBrowser(): {
  state: DefaultBrowserState;
  makeDefault: () => void;
} {
  const [state, setState] = useState<DefaultBrowserState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    getDefaultBrowserStatus()
      .then((value) => {
        if (!cancelled) setState({ status: "ready", value, busy: false, error: null });
      })
      .catch(() => {
        if (!cancelled)
          setState({
            status: "ready",
            value: { isDefault: false, canBecomeDefault: false },
            busy: false,
            error: "Browser Pick couldn't check the default browser.",
          });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const makeDefault = useCallback(() => {
    setState((s) => (s.status === "ready" ? { ...s, busy: true, error: null } : s));
    setAsDefaultBrowser()
      .then((value) => setState({ status: "ready", value, busy: false, error: null }))
      .catch((err: unknown) => {
        const error = isAppError(err)
          ? `${capitalize(err.message)}.`
          : "Browser Pick couldn't change the default browser.";
        setState((s) => (s.status === "ready" ? { ...s, busy: false, error } : s));
      });
  }, []);

  return { state, makeDefault };
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
