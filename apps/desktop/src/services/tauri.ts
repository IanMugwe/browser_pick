/**
 * The only module that talks to the Rust backend. Components call these
 * typed functions rather than `invoke` directly, which keeps the IPC
 * surface in one place and makes components easy to test.
 */
import { invoke } from "@tauri-apps/api/core";
import type { AppInfo } from "../types/app";

export function getAppInfo(): Promise<AppInfo> {
  return invoke<AppInfo>("get_app_info");
}
