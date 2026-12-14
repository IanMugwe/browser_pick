/** Mirrors `AppError` in src-tauri/src/error.rs, as serialized over IPC. */
export interface AppError {
  code:
    | "appSupportDirUnavailable"
    | "notRunningAsApp"
    | "defaultBrowserNotChanged"
    | "defaultBrowserTimedOut";
  message: string;
}

export function isAppError(value: unknown): value is AppError {
  return typeof value === "object" && value !== null && "code" in value && "message" in value;
}
