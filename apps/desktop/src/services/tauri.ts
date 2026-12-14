/**
 * The only module that talks to the Rust backend. Components call these
 * typed functions rather than `invoke` directly, which keeps the IPC
 * surface in one place and makes components easy to test.
 */
import { invoke } from "@tauri-apps/api/core";
import type { AppInfo } from "../types/app";
import type { Browser } from "../types/browser";

export function getAppInfo(): Promise<AppInfo> {
  return invoke<AppInfo>("get_app_info");
}

/**
 * Discovers supported browsers and their profiles. Rejects with an
 * `AppError` (see types/error.ts) only if discovery cannot run at all;
 * per-browser problems are reported on each `Browser`.
 */
export function discoverBrowsers(): Promise<Browser[]> {
  return invoke<Browser[]>("discover_browsers");
}
