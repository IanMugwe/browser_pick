# Architecture

This document records how the codebase is actually structured and the
decisions that shaped it. [`specification.md`](specification.md) (§6, §8) is the specification; where
the implementation deviates from it, the reason is recorded here.

## Repository layout (as of Phase 5)

```text
browser_pick/
├── package.json            workspace scripts (dev, build, lint, test, check)
├── pnpm-workspace.yaml     workspace packages: apps/*
├── apps/desktop/           the Tauri 2 desktop application
│   ├── src/                React + TypeScript frontend
│   │   ├── App.tsx
│   │   ├── pages/Router/   RouterPage (status screen or form) + RoutingForm
│   │   ├── components/     RequestPreview, BrowserSelector, ProfileSelector, RememberChoice
│   │   ├── hooks/          useBrowsers, usePendingRequest (live queue), useDefaultBrowser, useRouting
│   │   ├── utils/          url.ts (safe URL display), selection.ts (selection rules), text.ts
│   │   ├── services/       typed wrappers around Tauri IPC (only place that calls invoke)
│   │   ├── types/          TypeScript mirrors of Rust IPC types (app, browser, request, error)
│   │   ├── styles/         global CSS variables (light/dark), shared option-list styles
│   │   └── test/           Vitest setup, test fixtures
│   └── src-tauri/          Rust backend
│       ├── src/
│       │   ├── lib.rs          configure() (state + commands) + run() (preferences, link events)
│       │   ├── main.rs         binary entry point
│       │   ├── commands.rs     IPC commands exposed to the frontend
│       │   ├── error.rs        AppError, serialized as { code, message }
│       │   ├── launch.rs       checks a browser/profile choice, plans the launch
│       │   ├── preferences.rs  saved preferences (local JSON, specification §9)
│       │   ├── system.rs       System trait: discovery + launching (faked in IPC tests)
│       │   ├── browsers/       OS-independent discovery logic
│       │   │   ├── mod.rs      models, BrowserAdapter + AppLocator traits, discover()
│       │   │   ├── chromium.rs Chrome, Brave
│       │   │   ├── firefox.rs
│       │   │   └── safari.rs
│       │   ├── router/         incoming links
│       │   │   ├── mod.rs      receive_urls(), queue event, window show/hide
│       │   │   ├── validation.rs  http/https only, host required, length cap, local addresses
│       │   │   ├── queue.rs    RequestQueue with per-request state, revisioned QueueSnapshot
│       │   │   └── dispatch.rs remembered choice → open automatically, else ask the user
│       │   └── platform/       OS integration
│       │       └── macos.rs    app lookup, Application Support path, default browser, launching
│       ├── tests/ipc.rs        IPC integration tests (Tauri mock runtime)
│       ├── examples/discover.rs  prints discovery results for manual checks
│       ├── examples/launch.rs    runs the real launcher for manual checks
│       ├── capabilities/   permission grants for webview windows
│       ├── Info.plist      merged into the bundle: declares http/https URL types
│       └── tauri.conf.json
├── apps/video/             launch video (Remotion), reusing the app's components
├── scripts/install.sh      builds, installs, registers and makes Browser Pick the default browser
└── docs/                   architecture, browser integration, installation, progress log
```

## Frontend ↔ backend boundary

- Components never call `invoke` directly. They call typed functions in
  `src/services/tauri.ts`, which keeps the IPC surface in one auditable
  place and lets component tests mock the backend.
- Rust types sent over IPC are serialized `camelCase`. Each has a
  TypeScript mirror in `src/types/` with a comment pointing at the Rust
  definition.
- Only commands listed in `generate_handler!` in `lib.rs` are callable.
  `configure()` holds that list (and the managed state) and is shared by
  the app and the IPC integration tests, so tests exercise exactly what
  ships. Current commands: `get_app_info`, `discover_browsers`,
  `get_queue`, `finish_request`, `open_request`, `get_routing`,
  `ask_every_time`, `get_default_browser_status`,
  `set_as_default_browser`. Commands that read files or wait on macOS are
  `async`, so they run off the main thread.
- Events (backend → frontend): only `routing-queue-changed`, carrying a
  `QueueSnapshot`.
- Errors: commands return `Result<T, AppError>`. `AppError` serializes as
  `{ code, message }`; messages never include file contents, URLs or other
  sensitive data (specification §5.8).

## Browser discovery (Phase 2)

Details per browser are in `docs/browser-integration.md`.

- `browsers::discover()` takes a list of adapters, an `AppLocator` and the
  Application Support path. It never fails as a whole: a missing browser is
  reported `installed: false`, and an unreadable profile list sets
  `profileError` on that browser only.
- A browser counts as installed only if Launch Services finds the app
  **and** its executable (from the bundle's `CFBundleExecutable`) exists.
- Profiles are only read for installed browsers whose adapter reports
  `ProfileSupport::Supported`.
- `AppLocator` separates OS lookups from discovery logic, so the logic is
  unit-tested with a fake locator and temporary directories, and a Windows
  locator can be added later without touching adapters.
- No install locations are hard-coded (specification §16): Launch Services is asked
  by bundle identifier, and the Application Support path comes from
  `NSFileManager`. Each adapter only knows its browser's own data-folder
  name inside Application Support (for example `Google/Chrome`), which is
  defined by the browser itself.

## Receiving links (Phase 4)

- **Registration:** `src-tauri/Info.plist` is merged by Tauri into the
  bundle and declares `CFBundleURLTypes` for `http` and `https`
  (role Viewer). It deliberately claims no document types, so HTML files
  keep opening in the user's browser.
- **Delivery:** macOS sends links through Launch Services; Tauri delivers
  them as `RunEvent::Opened` in `lib.rs::run`, both when a link launches
  the app and while it is running. macOS sends links for an already
  running app to that instance, so there is never a second instance.
- **`router::receive_urls`:** validates and queues each link, emits
  `routing-queue-changed`, and shows and focuses the main window (one
  window only, so no duplicate selection windows; specification §5.7).
- **Validation** (`router/validation.rs`): `http`/`https` only, a host is
  required, at most 32 KiB. Rejections carry a code and a message that
  names only the scheme, never the link.
- **Queue** (`router/queue.rs`): first in, first out; each link has a
  unique id; the URL is kept exactly as Tauri parsed it (query and
  fragment included; specification §10). Invalid links are queued as
  rejections, without their URL, so the user is told. At most 100 waiting
  links; more are dropped so a misbehaving app can't exhaust memory.
  `finish(id)` removes any entry and is harmless if repeated.
- **No lost links at startup:** links that arrive before the window loads
  stay in the queue. The window subscribes to the event, then calls
  `get_queue`. Each snapshot has a `revision` that increases on every
  change, and the window keeps only the highest, so a late reply can never
  hide a newer link.
- **Default browser** (`platform/macos.rs`): status compares the handler
  for `http` and `https` (`URLForApplicationToOpenURL`) with this bundle's
  identifier. "Make default" calls
  `setDefaultApplicationAtURL:toOpenURLsWithScheme:completionHandler:` for
  each scheme not yet ours; macOS shows its own confirmation, and nothing
  changes unless the user agrees. Outside an app bundle (`tauri dev`, tests)
  the app reports `canBecomeDefault: false`.
- **Debug diagnostics:** debug builds print one line per delivery and per
  queue read, with counts only, never URLs. They are compiled out of
  release builds (`cfg!(debug_assertions)`).
- **Local addresses (specification §10):** see "Opening links" below.

## Selection interface (Phase 3)

- `RouterPage` shows `RoutingForm` while a link is waiting and discovery has
  finished; otherwise a status screen (version, discovery errors, notices).
- `RoutingForm` (specification §5.4) composes the four specification components:
  `RequestPreview` (A), `BrowserSelector` (B), `ProfileSelector` (C),
  `RememberChoice` (D), plus Open Link (E) and Cancel (F). It reports the
  choice as `Selection { browserId, profileId | null, remember }`.
- Selection rules (`utils/selection.ts`): only installed browsers are
  offered; only available profiles of browsers that support profiles; the
  first browser and its first available profile are preselected; switching
  browser selects that browser's first profile and keeps Remember My Choice.
- Keyboard: Open Link has focus on open, so Enter opens; Escape cancels.
  Browsers and profiles are native radio groups, so arrow keys and screen
  readers work without custom code.
- **What is not wired yet, and how that is shown:** nothing can be
  launched until Phase 5. Open Link removes the link from the queue and
  the app says it was not opened. The status screen warns that, while
  Browser Pick is the default browser, links won't open until launching
  exists. Remember My Choice is collected but not saved (Phase 5).
- Rejected links get their own screen ("This link can't be opened", the
  safe reason, Dismiss / Escape). When more links wait, the header says
  how many.
- **Development preview:** `VITE_PREVIEW_URL=<url> pnpm dev` shows the form
  with a sample link and the real discovered browsers, labelled
  "Development preview". The code path is compiled out of production
  builds; verified by building with the variable set and finding neither
  the URL nor the variable name in the bundle.

## Security configuration

- **CSP** (`tauri.conf.json`), split by build type:
  - `csp` (production): `default-src 'self'`; IPC via `ipc:` /
    `http://ipc.localhost`; images from self and `data:`. **No inline styles
    or scripts**, and no remote origins. The production build loads CSS from a
    file, so `'unsafe-inline'` isn't needed.
  - `devCsp` (`tauri dev` only): the same, plus `style-src 'unsafe-inline'`
    (Vite injects styles as `<style>` tags) and `ws://localhost:1420`
    (Vite hot reload).
- **Browser data** (specification §5.3, §11): adapters read only the profile list
  (`Local State`, `profiles.ini`). Typed deserialization keeps only profile
  names and directory names; other fields in those files, including
  Chromium's cookie-encryption key (`os_crypt`) and account emails, are
  skipped and never stored. Cookie, password, history and token files are
  never opened. A unit test checks that neither the key nor the email
  appears in the output.
- **Untrusted file contents**: profile identifiers come from files other
  programs write. Chromium directory names must be a single plain path
  component, and relative Firefox paths must stay inside the Firefox
  folder; entries that fail are skipped. This matters because identifiers
  are joined onto paths now, and will be passed to browsers as launch
  arguments in Phase 5.
- **URL display** (specification §5.4 A, §11.4): `utils/url.ts` shows only the
  host and path. Query strings, fragments, and user names or passwords
  embedded in URLs are never rendered; the UI says "details hidden"
  instead. Hosts are shown as the URL parser normalizes them (punycode for
  international names), so look-alike domains stand out. Non-http(s) or
  unparsable links show "This link can't be shown" and nothing of their
  content. This is display only; the backend validates links in Phase 4.
- **Incoming links** (specification §11.5, §11.6, §11.12): validated in Rust
  before anything else sees them; rejected links keep no URL; the queue is
  bounded; URLs are never logged.
- **Capabilities** (`capabilities/default.json`): the `main` window gets
  only `core:event:allow-listen` and `core:event:allow-unlisten`, so it can
  hear about new links (Phase 4). The app's own commands, such as
  `get_app_info`, need no core permission. The window cannot emit events. The template's `core:default` was
  removed because it let the webview create and change menus and the tray
  icon, emit events, and load images from file paths (`core:image:allow-from-path`).
  No plugins are installed. Each permission added later must be the narrowest
  one that works (for example `core:tray:allow-set-icon`, never a `*:default`
  set) and must be justified here against specification §11.9.

## Decisions

| #   | Decision                                                      | Reason                                                                                                                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | pnpm workspace with `apps/desktop`                            | Matches specification §8; leaves room for further packages.                                                                                                                                                                                                                                                                                                           |
| D2  | `packages/shared` deferred                                    | Only one TypeScript consumer exists, and Rust is the source of truth for data models. Revisit when a second consumer appears, or generate TS types from Rust.                                                                                                                                                                                                         |
| D3  | Styling: CSS Modules + CSS custom properties                  | No extra dependencies (specification §16.5); system font and light/dark support fit macOS conventions.                                                                                                                                                                                                                                                                |
| D4  | Bundle identifier `dev.browserpick.desktop`                   | Launch Services keys URL-handler registration on this ID, so it should be stable before Phase 4. Change it now if a different ID is wanted.                                                                                                                                                                                                                           |
| D5  | Feature modules are added in the phase that implements them   | Avoids empty or placeholder modules (specification §16, "Implementation discipline").                                                                                                                                                                                                                                                                                 |
| D6  | `error.rs` added in Phase 2                                   | Introduced with the first fallible command (`discover_browsers`), as planned in Phase 1.                                                                                                                                                                                                                                                                              |
| D7  | Removed `tauri-plugin-opener` from the template               | Not required. Opening URLs will go through the dedicated browser launcher, never a generic opener.                                                                                                                                                                                                                                                                    |
| D8  | Bundle target `app` only                                      | A `.dmg` installer is not needed until distribution.                                                                                                                                                                                                                                                                                                                  |
| D9  | Product renamed to **Browser Pick** (2026-12-13)              | Agreed project name. Applied to README, product name, identifier, crate, packages and UI, before Phase 4 registers the identifier with Launch Services.                                                                                                                                                                                                               |
| D10 | Empty capability set; separate dev/production CSP             | Least privilege (specification §11.9). See "Security configuration".                                                                                                                                                                                                                                                                                                  |
| D11 | Launch Services via `objc2-app-kit`/`objc2-foundation`        | Supported system API for locating apps by bundle ID. Same versions Tauri already uses; only the needed features enabled. Rejected: `mdfind` (depends on Spotlight indexing, spawns a process).                                                                                                                                                                        |
| D12 | Safari reported with `ProfileSupport::Unsupported`            | No supported way to open a URL in a chosen Safari profile, and its profile data is inside Safari's sandbox. See `docs/browser-integration.md`.                                                                                                                                                                                                                        |
| D13 | Firefox profile identifier is the `profiles.ini` `Path`       | Profile names are not guaranteed unique; the path is. Launching will use `--profile <dir>`.                                                                                                                                                                                                                                                                           |
| D14 | Profiles of a browser that is not installed are not read      | They cannot be launched, so listing them would be misleading. (This Mac has a leftover Firefox `profiles.ini` with no Firefox installed.)                                                                                                                                                                                                                             |
| D15 | Tauri `test` feature as a dev-dependency only                 | Lets `tests/ipc.rs` run commands through the real IPC pipeline. Verified absent from the normal dependency graph.                                                                                                                                                                                                                                                     |
| D16 | Only installed browsers and available profiles are offered    | specification §5.4 B and C ("installed and supported browsers", "available profiles"). Missing ones can't be opened.                                                                                                                                                                                                                                                  |
| D17 | Preselect the first browser and its first profile             | One keypress (Enter) opens the link. Remembered choices (Phase 5) will replace this default.                                                                                                                                                                                                                                                                          |
| D18 | Development preview via `VITE_PREVIEW_URL`                    | The only way to see the form before Phase 4 delivers real links. Dev builds only, clearly labelled, compiled out of production.                                                                                                                                                                                                                                       |
| D19 | `@testing-library/user-event` added (dev only)                | Realistic click and keyboard tests for the form.                                                                                                                                                                                                                                                                                                                      |
| D20 | Receive links via Tauri's `RunEvent::Opened`, no plugin       | Built into Tauri on macOS. `tauri-plugin-deep-link` targets custom schemes and adds nothing for http/https.                                                                                                                                                                                                                                                           |
| D21 | No HTML document types in `Info.plist`                        | Claiming `public.html` would route local HTML files to Browser Pick, which only opens web links.                                                                                                                                                                                                                                                                      |
| D22 | Invalid links are queued as rejections                        | specification §5.8 asks for clear errors; queuing keeps one-at-a-time handling, and the URL itself is dropped.                                                                                                                                                                                                                                                        |
| D23 | Queue limit of 100 waiting links                              | Bounds memory under a flood of links; far beyond normal use.                                                                                                                                                                                                                                                                                                          |
| D24 | Revisioned queue snapshots                                    | Command replies and events can arrive in either order; the revision lets the window keep the newest state.                                                                                                                                                                                                                                                            |
| D25 | Event permissions: listen and unlisten only                   | The narrowest grant that lets the window hear about new links.                                                                                                                                                                                                                                                                                                        |
| D26 | "Make default" uses the macOS API with its own prompt         | Supported mechanism; the user always confirms (specification §16: don't bypass OS restrictions).                                                                                                                                                                                                                                                                      |
| D27 | Debug-only receive/read diagnostics (counts only)             | Lets link delivery be verified from a log without showing windows or logging URLs.                                                                                                                                                                                                                                                                                    |
| D28 | Launch through `NSWorkspace`, not `open` or the executable    | No shell or argument parsing; the URL goes straight to the chosen app, so it can't loop back to Browser Pick when Browser Pick is the default browser; macOS reports success or failure.                                                                                                                                                                              |
| D29 | New instance for profile launches                             | Arguments only reach a browser at process start. Chromium and Firefox pass the request to the running copy, which opens the URL in the requested profile.                                                                                                                                                                                                             |
| D30 | Re-check every choice against fresh discovery                 | Ids come from the webview or a file; a removed browser or profile is reported, never launched blindly.                                                                                                                                                                                                                                                                |
| D31 | A failed or impossible remembered choice falls back to asking | The link is never lost, and the saved choice is never changed silently (specification §5.5).                                                                                                                                                                                                                                                                          |
| D32 | Local addresses are labelled, not held back                   | The callback reaches the local server from any browser; delaying it could break the sign-in (specification §10).                                                                                                                                                                                                                                                      |
| D33 | `System` trait for discovery and launching                    | Lets IPC tests run the real commands and dispatcher with fake browsers, without opening anything.                                                                                                                                                                                                                                                                     |
| D34 | Specification moved to `docs/specification.md` (2026-12-14)   | Preparing the open-source release: `README.md` is now the public introduction. References in code and docs say "specification §n"; the text is unchanged.                                                                                                                                                                                                             |
| D35 | Picker shows on the active Space, over full-screen apps       | A link can arrive while another app is in full screen (often an editor). Browser Pick runs as an accessory app (no Dock icon; macOS only lets accessory apps show windows over another app's full-screen Space), its window uses `MoveToActiveSpace` and `FullScreenAuxiliary`, and a window left open on another Space is taken off screen before it is shown again. |

## Opening links (Phase 5)

- **Request states** (`router/queue.rs`): only the oldest request is
  handled. It is `pending` on arrival, then `ask` (shown to the user) or
  `opening` (a launch is running), and is removed once opened, cancelled
  or dismissed. `begin_opening` succeeds once per attempt, so a double
  click or a click during an automatic launch can't open a link twice. A
  failed launch moves the request back to `ask` with a notice, so one
  failure never blocks the links behind it.
- **Dispatch** (`router/dispatch.rs`): after links arrive, and after the
  user deals with one, the head request is dispatched. In Ask Every Time
  mode it is handed to the user and the window is shown. With a
  remembered choice it is opened without showing the window, on a
  background thread (discovery reads files; launching waits for macOS).
  One dispatch runs at a time; a request made meanwhile makes it go round
  again. Rejected links are always shown to the user.
- **Checking a choice** (`launch::resolve_selection`): the frontend and
  the preferences file supply only ids. Each open re-runs discovery and
  checks that the browser is known and installed, that the profile belongs
  to that browser and is available, and that the browser supports
  profiles at all. Problems become `SelectionError`s, whose messages name
  the browser or profile but never the link.
- **Launch plans** (`launch::plan_launch`, specification §5.3):
  - Chromium with a profile: new instance with
    `--profile-directory=<dir>` and the URL.
  - Firefox with a profile: new instance with `--profile <path>` and the URL.
  - No profile (and Safari, always): the URL is opened in that app.
- **Launching** (`platform::macos::launch`): `NSWorkspace`
  `openApplicationAtURL:configuration:completionHandler:` (with
  arguments) or `openURLs:withApplicationAtURL:configuration:…` (URL
  only). Each argument is a separate string, with no shell. The URL is
  passed straight to the chosen app, so it never comes back to Browser
  Pick even when Browser Pick is the default browser. The result is
  awaited for up to 30 seconds.
- **Remembered choice** (`preferences.rs`, specification §5.5, §9): local JSON at
  `~/Library/Application Support/dev.browserpick.desktop/preferences.json`
  in the specification §9 shape. Written only when the user ticks "Remember my
  choice" and the link opens, or clicks "Ask Every Time". Writes are
  atomic (temporary file, then rename). If the remembered browser or
  profile can't be used, Browser Pick asks and says why, but never
  changes the saved choice. A damaged file means "ask every time", is
  reported on the status screen, and is replaced only when the user next
  saves a choice.
- **Security preferences:** `allowHttp` and `allowHttps` are enforced when
  links arrive (rejected as `schemeDisabled`). `logUrls` is accepted but
  has no effect: Browser Pick never logs URLs (specification §11).
- **Local addresses (specification §10):** links to `localhost`, `*.localhost`,
  `127.0.0.0/8` or `::1` are marked `local`, and the form says so. Such a
  link is usually the last step of a sign-in started by a CLI tool or an
  app. The local server receives the callback whichever browser opens it,
  so these links are routed like any other (including with a remembered
  choice) rather than held back. Custom schemes would be added in
  `router/validation.rs` (specification §10: extension point).
- **Window:** once the last waiting link is handled, the window hides and
  the app keeps running (the Dock icon shows it again). Closing the window
  still quits; menu-bar behaviour is Phase 6.
- **Terminal install** (`scripts/install.sh`, `docs/installation.md`):
  builds the release bundle, copies it with `ditto`, registers it with
  `lsregister`, then runs the installed app with `--make-default`. In that
  mode the app hides its window, calls the same
  `set_as_default_browser` as the button (macOS shows its confirmation),
  prints the result and exits with 0 or 1. It runs inside the normal app
  so the main thread keeps the event loop going while macOS waits for an
  answer.
- **`System` trait** (`system.rs`): discovery and launching sit behind one
  trait. The app uses `MacSystem`; the IPC tests use a fake that records
  launch plans, so the whole open-a-link flow is tested through real IPC
  without opening anything.

## Module mapping to specification §8

The specification lists flat files (`browser_discovery.rs`, `profile_manager.rs`,
…). Because §5.2 requires per-browser adapters and the OS strategy adds
Windows later, the backend groups them instead. The responsibilities in
specification §6 are unchanged.

| Specification file                | Implemented as                                       |
| --------------------------------- | ---------------------------------------------------- |
| `browser_discovery.rs`            | `browsers/mod.rs` (`discover`) + `platform/macos.rs` |
| `profile_manager.rs`              | `browsers/{chromium,firefox,safari}.rs` adapters     |
| `browser_launcher.rs`             | `launch.rs` (plans) + `platform/macos.rs` (launch)   |
| `url_handler.rs`                  | `lib.rs::run` (`RunEvent::Opened`) + `Info.plist`    |
| `router.rs`, `request_manager.rs` | `router/{mod,validation,queue}.rs`                   |
| `preferences.rs`                  | `preferences.rs`                                     |
