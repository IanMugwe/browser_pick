import { useCallback, useEffect, useState } from "react";
import { askEveryTime, getRouting } from "../services/tauri";
import { isAppError } from "../types/error";
import type { Routing } from "../types/request";

export type RoutingState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; routing: Routing; busy: boolean; error: string | null };

/**
 * How links are routed (specification §5.5): ask every time, or a remembered
 * browser and profile, which the user can forget.
 */
export function useRouting(): {
  state: RoutingState;
  refresh: () => void;
  reset: () => void;
} {
  const [state, setState] = useState<RoutingState>({ status: "loading" });

  const refresh = useCallback(() => {
    getRouting().then(
      (routing) => setState({ status: "ready", routing, busy: false, error: null }),
      () => setState({ status: "error" }),
    );
  }, []);

  useEffect(refresh, [refresh]);

  const reset = useCallback(() => {
    setState((s) => (s.status === "ready" ? { ...s, busy: true, error: null } : s));
    askEveryTime().then(
      (routing) => setState({ status: "ready", routing, busy: false, error: null }),
      (err: unknown) =>
        setState((s) =>
          s.status === "ready"
            ? {
                ...s,
                busy: false,
                error: isAppError(err) ? err.message : "The change couldn't be saved",
              }
            : s,
        ),
    );
  }, []);

  return { state, refresh, reset };
}
