# Development Progress

Tracking document required by README §16. Each completed milestone lists
its verification evidence.

## Status overview

| Phase | Name                       | Status                   |
| ----- | -------------------------- | ------------------------ |
| 1     | Project Foundation         | ✅ Complete (2026-12-13) |
| 2     | Browser Discovery          | ✅ Complete (2026-12-14) |
| 3     | Browser Selection UI       | ✅ Complete (2026-12-14) |
| 4     | URL Interception           | ✅ Complete (2026-12-14) |
| 5     | Browser Routing            | ⏳ Pending               |
| 6     | Menu-bar Integration       | ⏳ Pending               |
| 7     | Developer Workflow Testing | ⏳ Pending               |
| 8     | Advanced Features          | ⏳ Pending               |

## Currently in progress

Nothing. Phase 5 (Browser Routing) is next, pending approval.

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

## Phase 2 — Browser Discovery

### Completed

- `browsers/` module: `Browser` and `BrowserProfile` models (README §9),
  `BrowserAdapter` and `AppLocator` traits, and `discover()`.
- Adapters: Chromium (Chrome, Brave, reading `Local State`), Firefox
  (`profiles.ini`) and Safari (profiles unsupported). Details in
  `docs/browser-integration.md`.
- `platform/macos.rs`: finds apps through Launch Services by bundle
  identifier and resolves executables from each bundle's Info.plist. Nothing
  is hard-coded.
- `discover_browsers` IPC command (async), plus `AppError` (`error.rs`).
- Frontend contract: `types/browser.ts`, `types/error.ts` and
  `discoverBrowsers()` in `services/tauri.ts`. There is no UI yet; the
  selection interface is Phase 3.
- `examples/discover.rs` for manual checks on a real Mac.
- Errors handled: missing browser, app without executable, browser never run
  (no profile list), unreadable or malformed profile list (reported on that
  browser only), listed profile with a missing directory, malicious or odd
  profile identifiers.

### Verification evidence (2026-12-14)

| Check                                                                  | Result                                                                                                                     |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                           | Pass: format, typecheck, ESLint, clippy `-D warnings`                                                                      |
| Rust unit tests                                                        | 30/30 passed (discovery orchestration, Chromium, Firefox, path-safety helpers, serialization, `AppError`)                  |
| Rust IPC integration tests                                             | 3/3 passed (`tests/ipc.rs`: `get_app_info`, `discover_browsers` through Tauri's invoke pipeline, unknown command rejected) |
| Frontend tests                                                         | 7/7 passed (`RouterPage` 4, `services/tauri` 3)                                                                            |
| `pnpm build:debug`                                                     | Produced `Browser Pick.app` (27.4 MiB)                                                                                     |
| Tauri `test` feature in app build                                      | Absent from the normal dependency graph (`cargo tree -e normal,features`)                                                  |
| Real discovery on the development Mac (`cargo run --example discover`) | See below                                                                                                                  |

Real discovery result on the development Mac (profile names omitted here on purpose):

| Browser       | Installed | Found at                                                                                                 | Profiles                       | Cross-check                                     |
| ------------- | --------- | -------------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------- |
| Google Chrome | Yes       | `/Applications/Google Chrome.app`                                                                        | 10, all available, names shown | Matches the 10 profile folders on disk          |
| Brave         | Yes       | `/Applications/Brave Browser.app`                                                                        | 1 (`Default`), available       | Matches the 1 profile folder on disk            |
| Firefox       | No        | n/a                                                                                                      | 0                              | Leftover `profiles.ini` correctly ignored (D14) |
| Safari        | Yes       | `/System/Volumes/Preboot/Cryptexes/App/System/Applications/Safari.app` (Launch Services' preferred copy) | Unsupported                    | As designed (D12)                               |

## Phase 3 — Browser Selection UI

### Completed

- Components from README §8: `RequestPreview`, `BrowserSelector`,
  `ProfileSelector`, `RememberChoice`; composed by `RoutingForm` with Open
  Link and Cancel.
- `useBrowsers` hook (loads discovery once, safe error messages),
  `usePendingRequest` hook (no real source until Phase 4; dev preview only).
- `utils/url.ts`: host and path display with query, fragment and embedded
  credentials never shown.
- `utils/selection.ts`: which browsers and profiles are offered, and the
  default selection.
- Status screen updated: states that links can't be received yet, and
  shows discovery errors.
- Error states from README §5.8 covered in the UI: no supported browsers
  installed, no profiles, unreadable profile list, invalid link, discovery
  failure.

### Verification evidence (2026-12-14)

| Check                                                       | Result                                                                                                                                                                                                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                | Pass: format, typecheck, ESLint, clippy `-D warnings`                                                                                                                                                                                        |
| Frontend tests                                              | 47/47 passed: `RoutingForm` 15, `RouterPage` 9, `url` 14 (incl. 5 rejected inputs), `selection` 6, `services/tauri` 3                                                                                                                        |
| Rust tests                                                  | 30 unit + 3 IPC, all passed (unchanged)                                                                                                                                                                                                      |
| Dev preview in the real app                                 | Visually confirmed with a sample OAuth link: host and path shown, query hidden ("details hidden"); the 3 installed browsers with correct profile summaries; Chrome's profiles listed and scrollable; footer stays visible; Open Link focused |
| Production bundle with `VITE_PREVIEW_URL` set at build time | Neither the URL nor the variable name appears in the JavaScript bundle                                                                                                                                                                       |
| Bundled `.app`                                              | Shows the idle screen ("can't receive links yet"), version, and no discovery error                                                                                                                                                           |

### Not verified by hand

- Clicking through the form in the running app: this machine doesn't give
  the tooling accessibility access, so clicks and keys were verified by the
  component tests (`user-event`) rather than in the window.

## Phase 4 — URL Interception

### Completed

- `Info.plist` declares `http`/`https` URL types (no document types).
- `RunEvent::Opened` handled in `lib.rs::run`; `router::receive_urls`
  validates, queues, notifies the window and brings it forward.
- `router/validation.rs` and `router/queue.rs`: http/https only, host
  required, 32 KiB cap, FIFO queue with unique ids, rejections without
  URLs, 100-link limit, revisioned snapshots.
- Commands: `get_queue`, `finish_request`, `get_default_browser_status`,
  `set_as_default_browser`; event `routing-queue-changed`.
- Capability: `core:event:allow-listen`, `core:event:allow-unlisten`.
- Frontend: live queue (`usePendingRequest`), rejected-link screen, "N more
  links waiting", default-browser panel with honest warnings, fresh
  selection per link.
- Debug-only delivery diagnostics (counts only).

### Verification evidence (2026-12-14)

| Check                                                                          | Result                                                                                                                                                                                               |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                                                   | Pass: format, typecheck, ESLint, clippy `-D warnings`                                                                                                                                                |
| Rust unit tests                                                                | 49/49 passed (incl. 5 validation, 13 queue)                                                                                                                                                          |
| Rust IPC integration tests                                                     | 8/8 passed: queue order and finishing through real IPC, query and fragment preserved, rejected links without URL, queue event payloads, argument validation, default-browser status outside a bundle |
| Frontend tests                                                                 | 65/65 passed (incl. links before and after window load, out-of-order snapshots, live updates unavailable, rejected links, Dismiss/Escape, default-browser flow)                                      |
| Bundle `Info.plist`                                                            | `CFBundleURLTypes` = http, https; identifier `dev.browserpick.desktop`                                                                                                                               |
| Cold start through Launch Services (`open -a "Browser Pick.app" <OAuth link>`) | Link queued, then the window read the queue at revision 1 with 1 link waiting                                                                                                                        |
| Already running: an `ftp:` link and a web link                                 | Rejected and queued respectively; 3 waiting; still one instance                                                                                                                                      |
| Burst of 5 links                                                               | All 5 queued (8 waiting); still one instance                                                                                                                                                         |
| URL secrets in diagnostics                                                     | None of the test secrets appeared in the output                                                                                                                                                      |
| System default browser after testing                                           | Unchanged (`com.google.chrome` for http and https)                                                                                                                                                   |

### Not verified by hand

- **Seeing the window come forward with the link.** The screen was showing
  other content during testing, so no screenshot was taken; delivery and
  the window's queue read were confirmed from the debug log instead.
- **"Make Browser Pick the Default Browser".** macOS's confirmation needs
  a person to click it. Tested with mocks (frontend) and outside a bundle
  (IPC `notRunningAsApp`) only.
- Real links from VS Code, Claude Code and other apps: Phase 7.

## Known issues

- The app icons are still the Tauri template defaults.
- The first Rust build takes about 6 minutes on this Intel Mac. Incremental
  builds take about 2–45 seconds.

## Outstanding limitations (by design, at this phase)

- No launching, saved preferences or menu-bar integration (Phases 5–6).
  **While Browser Pick is the default browser, links are received but not
  opened**; the app says so.
- OAuth callback links (for example `http://localhost:…` opened by CLI
  tools) are not yet treated differently from other links (README §10;
  Phase 5).
- Closing the window quits the app; the next link relaunches it (menu-bar
  behaviour is Phase 6).
- Remember My Choice is collected but not saved yet (Phase 5).
- Safari profiles cannot be targeted (no supported mechanism).
- Firefox profiles that exist only in Firefox's newer profile manager (not
  in `profiles.ini`) are not discovered.
- Browser support is limited to the README §5.2 list: Chrome, Brave,
  Firefox, Safari. Others (Edge, Arc, …) can be added as new adapters.
- Discovery is macOS-only; `platform/` has no Windows implementation yet.
- The application currently runs as a normal windowed app, not a menu-bar
  utility.

## Notes for upcoming phases

- Firefox launching cannot be tested on this machine until Firefox is
  installed.
- The system default http/https handler is `com.google.chrome`. If Browser
  Pick is made the default for testing, switch back in System Settings ›
  Desktop & Dock › Default web browser.
- When the default-browser prompt is first tried for real, check whether
  macOS asks once (http) or twice (http, then https).
- URL-handler behaviour can only be tested from a bundled `.app`, not from
  `tauri dev`.
