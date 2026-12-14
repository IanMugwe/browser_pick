/** Mirrors `AppError` in src-tauri/src/error.rs, as serialized over IPC. */
export interface AppError {
  code: "appSupportDirUnavailable";
  message: string;
}
