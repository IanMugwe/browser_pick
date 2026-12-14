/**
 * Turns a URL into what the selection window shows (specification §5.4 A).
 *
 * Only the host and path are shown. The query string and fragment are never
 * displayed, because sign-in links carry codes and tokens there (specification §11).
 * The host is shown as the URL parser normalizes it (lowercase, punycode for
 * international names), which makes look-alike domains easier to spot.
 *
 * Display only: the backend validates URLs before routing (Phase 4).
 */

export type UrlDisplay =
  | {
      valid: true;
      host: string;
      /** Host and path, shortened to fit. Never includes query or fragment. */
      shortUrl: string;
      /** True when a query string or fragment was left out. */
      hasHiddenParts: boolean;
    }
  | { valid: false };

const MAX_SHORT_URL_LENGTH = 56;

export function describeUrl(raw: string): UrlDisplay {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { valid: false };
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.host === "") {
    return { valid: false };
  }

  const path = url.pathname === "/" ? "" : url.pathname;
  return {
    valid: true,
    host: url.host,
    shortUrl: shorten(url.host + path, MAX_SHORT_URL_LENGTH),
    hasHiddenParts: url.search !== "" || url.hash !== "",
  };
}

/** Shortens text by replacing its middle with an ellipsis. */
export function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const keep = max - 1;
  const head = Math.ceil(keep * 0.6);
  const tail = keep - head;
  return `${text.slice(0, head)}…${text.slice(text.length - tail)}`;
}
