/**
 * Selection rules for the browser-selection window (specification §5.4 B, C).
 */
import type { Browser, BrowserProfile } from "../types/browser";

export interface Selection {
  browserId: string;
  /** Null when the browser has no selectable profiles. */
  profileId: string | null;
  remember: boolean;
}

/** Browsers to offer: installed ones only, in discovery order. */
export function selectableBrowsers(browsers: Browser[]): Browser[] {
  return browsers.filter((b) => b.installed);
}

/** Profiles to offer for a browser: available ones, when profiles are supported. */
export function selectableProfiles(browser: Browser): BrowserProfile[] {
  if (browser.profileSupport !== "supported") return [];
  return browser.profiles.filter((p) => p.available);
}

/** The profile chosen when a browser is selected: its first selectable profile. */
export function defaultProfileId(browser: Browser): string | null {
  return selectableProfiles(browser)[0]?.id ?? null;
}

/** The initial selection: the first selectable browser and its default profile. */
export function initialSelection(browsers: Browser[]): Selection | null {
  const first = selectableBrowsers(browsers)[0];
  if (!first) return null;
  return { browserId: first.id, profileId: defaultProfileId(first), remember: false };
}
