/** Mirrors `browsers::Browser` and related types in src-tauri/src/browsers/mod.rs. */

export type BrowserEngine = "chromium" | "firefox" | "safari";

/** Whether a link can be opened in a specific profile of this browser. */
export type ProfileSupport = "supported" | "unsupported";

export interface BrowserProfile {
  /** Unique across browsers: `<browserId>:<profileIdentifier>`. */
  id: string;
  browserId: string;
  /** Native identifier used for launching (Chromium directory, Firefox path). */
  profileIdentifier: string;
  displayName: string;
  location: string;
  /** False when the browser lists the profile but its directory is missing. */
  available: boolean;
}

export interface Browser {
  id: string;
  name: string;
  engine: BrowserEngine;
  bundleId: string;
  installed: boolean;
  appPath: string | null;
  executablePath: string | null;
  profileSupport: ProfileSupport;
  profiles: BrowserProfile[];
  /** Set when the browser is installed but its profile list could not be read. */
  profileError: string | null;
}
