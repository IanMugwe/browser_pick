/**
 * The only module that talks to the Rust backend. Components call these
 * typed functions rather than `invoke` or `listen` directly, which keeps the
 * IPC surface in one place and makes components easy to test.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { AppInfo } from "../types/app";
import type { Browser } from "../types/browser";
import type { DefaultBrowserStatus, QueueSnapshot, Routing } from "../types/request";
import type { Selection } from "../utils/selection";

/** Must match `router::QUEUE_CHANGED_EVENT` in Rust. */
export const QUEUE_CHANGED_EVENT = "routing-queue-changed";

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

/** The queue state: the link waiting for the user, if any. */
export function getQueue(): Promise<QueueSnapshot> {
  return invoke<QueueSnapshot>("get_queue");
}

/** Removes a request once the user has dealt with it. False if it was already gone. */
export function finishRequest(id: number): Promise<boolean> {
  return invoke<boolean>("finish_request", { id });
}

/**
 * Opens the waiting link `id` with the chosen browser and profile, and saves
 * the choice if `selection.remember` is set. Rejects with an `AppError`; on
 * `launchFailed` the link stays waiting so the user can try again.
 */
export function openRequest(id: number, selection: Selection): Promise<void> {
  return invoke<void>("open_request", {
    id,
    browserId: selection.browserId,
    profileId: selection.profileId,
    remember: selection.remember,
  });
}

/** How links are routed: ask every time, or a remembered choice. */
export function getRouting(): Promise<Routing> {
  return invoke<Routing>("get_routing");
}

/** Forgets the remembered choice and asks every time again. */
export function askEveryTime(): Promise<Routing> {
  return invoke<Routing>("ask_every_time");
}

/** Calls `handler` with the new queue state whenever the queue changes. */
export function onQueueChanged(handler: (snapshot: QueueSnapshot) => void): Promise<UnlistenFn> {
  return listen<QueueSnapshot>(QUEUE_CHANGED_EVENT, (event) => handler(event.payload));
}

export function getDefaultBrowserStatus(): Promise<DefaultBrowserStatus> {
  return invoke<DefaultBrowserStatus>("get_default_browser_status");
}

/**
 * Asks macOS to make Browser Pick the default web browser. macOS shows its
 * own confirmation prompt; resolves with the new status once the user has
 * answered, or rejects with an `AppError`.
 */
export function setAsDefaultBrowser(): Promise<DefaultBrowserStatus> {
  return invoke<DefaultBrowserStatus>("set_as_default_browser");
}
