import { useCallback, useState } from "react";

export interface PendingRequest {
  id: string;
  url: string;
  /** True for the development preview; no real link is waiting. */
  preview: boolean;
}

/**
 * The link currently waiting for the user's choice.
 *
 * Links reach Browser Pick from macOS in Phase 4; until then there is never a
 * real pending link. Development builds can show the selection window with a
 * sample link by setting `VITE_PREVIEW_URL`, e.g.
 * `VITE_PREVIEW_URL=https://github.com/login pnpm dev`. That code is removed
 * from production builds (`import.meta.env.DEV` is false there).
 */
export function usePendingRequest(): { request: PendingRequest | null; clear: () => void } {
  const [request, setRequest] = useState<PendingRequest | null>(devPreviewRequest);
  const clear = useCallback(() => setRequest(null), []);
  return { request, clear };
}

function devPreviewRequest(): PendingRequest | null {
  if (!import.meta.env.DEV) return null;
  const url: unknown = import.meta.env.VITE_PREVIEW_URL;
  return typeof url === "string" && url !== "" ? { id: "preview", url, preview: true } : null;
}
