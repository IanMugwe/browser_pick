# Development Progress

Tracking document required by README §16. Each completed milestone lists
its verification evidence.

## Status overview

| Phase | Name                       | Status                   |
| ----- | -------------------------- | ------------------------ |
| 1     | Project Foundation         | ✅ Complete (2026-12-13) |
| 2     | Browser Discovery          | ⏳ Pending               |
| 3     | Browser Selection UI       | ⏳ Pending               |
| 4     | URL Interception           | ⏳ Pending               |
| 5     | Browser Routing            | ⏳ Pending               |
| 6     | Menu-bar Integration       | ⏳ Pending               |
| 7     | Developer Workflow Testing | ⏳ Pending               |
| 8     | Advanced Features          | ⏳ Pending               |

## Currently in progress

Nothing. Phase 2 is next, pending approval.

## Phase 1 — Project Foundation

### Completed

- Tauri 2 application scaffolded with the official `create-tauri-app`
  (React + TypeScript template), then restructured into a pnpm workspace
  (`apps/desktop`).
- Rust backend: `lib.rs` (builder), `main.rs`, `commands.rs` with one real
  command, `get_app_info`, returning the name and version from the Tauri config.
- Frontend shell: `RouterPage` calls the backend through `services/tauri.ts`
  and shows the version, a loading state, or an error state. It states
  explicitly that routing is not implemented yet.
- Tooling: Prettier, ESLint (flat config, typescript-eslint, react-hooks),
  Vitest + React Testing Library + jsdom, `cargo fmt`, `cargo clippy -D warnings`,
  `cargo test`. All are run together by `pnpm check`.
- Security baseline: the production CSP allows no inline styles or scripts, and
  `devCsp` allows inline styles in development only. The main window has an
  empty capability set. The template's opener plugin was removed.
- Renamed from "Terminal Auth Router" to **Browser Pick** throughout
  (identifier `dev.browserpick.desktop`). See architecture decision D9.
- Documentation: `docs/architecture.md` and this file.

### Environment (verified 2026-12-13)

| Tool                      | Version               |
| ------------------------- | --------------------- |
| macOS                     | 15.8.3 (Intel x86_64) |
| Xcode                     | 16.2 (SDK 15.2)       |
| rustc / cargo             | 1.100.1               |
| Node                      | 22.23.1               |
| pnpm                      | 11.1.3                |
| Tauri (crate / CLI)       | 2.13.1 / 2.13.0       |
| Vite / React / TypeScript | 8.4.2 / 19 / 6.0      |

### Verification evidence

| Check          | Command                          | Result                                                                                                  |
| -------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Formatting     | `pnpm fmt:check`                 | Pass                                                                                                    |
| TypeScript     | `pnpm typecheck`                 | Pass, no errors                                                                                         |
| ESLint         | `pnpm -r lint`                   | Pass, no warnings                                                                                       |
| Clippy         | `pnpm lint:rust` (`-D warnings`) | Pass                                                                                                    |
| Frontend tests | `pnpm -r test`                   | 4/4 passed (`RouterPage`: loading, success, error, honest status notice)                                |
| Rust tests     | `pnpm test:rust`                 | 2/2 passed (`AppInfo` construction, camelCase serialization)                                            |
| Dev run        | `pnpm dev`                       | Window opened; showed "Version 0.1.0" received from Rust over IPC                                       |
| Bundle         | `pnpm build:debug`               | Produced `Browser Pick.app` (27.4 MiB debug); launched; showed "Version 0.1.0" under the production CSP |

### Tests performed manually

- Before the rename and security changes: launched the dev build and the
  bundled debug `.app`, and visually confirmed the window title, the version
  from the backend, and that dark mode follows the system appearance.

### Re-verification after the rename and the permissions/CSP fix (2026-12-13)

| Check                                     | Result                                                                                                                                                                 |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                              | Pass: format, typecheck, ESLint, clippy `-D warnings`, 4/4 frontend tests, 2/2 Rust tests                                                                              |
| `pnpm dev`                                | Compiled and launched (`target/debug/browser-pick`)                                                                                                                    |
| `pnpm build:debug`                        | Produced `Browser Pick.app` (27.0 MiB)                                                                                                                                 |
| Bundle `Info.plist`                       | `CFBundleName`/`CFBundleDisplayName` = Browser Pick, `CFBundleIdentifier` = `dev.browserpick.desktop`                                                                  |
| Old bundle                                | `Terminal Auth Router.app` unregistered from Launch Services and deleted                                                                                               |
| Visual check, bundled `.app` (2026-12-14) | Pass. Title "Browser Pick", "Version 0.1.0" received over IPC with an empty capability set, styled notice box rendered under the production CSP (no `'unsafe-inline'`) |
| Visual check, `pnpm dev` (2026-12-14)     | Pass. Same result under `devCsp`                                                                                                                                       |

## Known issues

- The app icons are still the Tauri template defaults.
- The first Rust build takes about 6 minutes on this Intel Mac. Incremental
  builds take about 2–45 seconds.

## Outstanding limitations (by design, at this phase)

- No browser discovery, profile discovery, URL handling, routing,
  preferences or menu-bar integration. These belong to Phases 2–6.
- The application currently runs as a normal windowed app, not a menu-bar
  utility.

## Notes for upcoming phases

- Detected on this machine: Chrome 158 and Brave 148 (both with a `Local State`
  file), and Safari 27.2. **Firefox is not installed, but
  `~/Library/Application Support/Firefox/profiles.ini` exists.** That is a
  useful real-world test of "profile data without a browser".
- The current system default http/https handler is `com.google.chrome`.
  Restore it after Phase 4 testing.
- URL-handler behaviour can only be tested from a bundled `.app`, not from
  `tauri dev`.
