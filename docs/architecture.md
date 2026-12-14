# Architecture

This document records how the codebase is actually structured and the
decisions that shaped it. The README (§6, §8) is the specification; where
the implementation deviates from it, the reason is recorded here.

## Repository layout (as of Phase 3)

```text
browser_pick/
├── package.json            workspace scripts (dev, build, lint, test, check)
├── pnpm-workspace.yaml     workspace packages: apps/*
├── apps/desktop/           the Tauri 2 desktop application
│   ├── src/                React + TypeScript frontend
│   │   ├── App.tsx
│   │   ├── pages/Router/   RouterPage (status screen or form) + RoutingForm
│   │   ├── components/     RequestPreview, BrowserSelector, ProfileSelector, RememberChoice
│   │   ├── hooks/          useBrowsers (discovery), usePendingRequest (waiting link)
│   │   ├── utils/          url.ts (safe URL display), selection.ts (selection rules)
│   │   ├── services/       typed wrappers around Tauri IPC (only place that calls invoke)
│   │   ├── types/          TypeScript mirrors of Rust IPC types (app, browser, error)
│   │   ├── styles/         global CSS variables (light/dark), shared option-list styles
│   │   └── test/           Vitest setup, test fixtures
│   └── src-tauri/          Rust backend
│       ├── src/
│       │   ├── lib.rs          register_commands() + run()
│       │   ├── main.rs         binary entry point
│       │   ├── commands.rs     IPC commands exposed to the frontend
│       │   ├── error.rs        AppError, serialized as { code, message }
│       │   ├── browsers/       OS-independent discovery logic
│       │   │   ├── mod.rs      models, BrowserAdapter + AppLocator traits, discover()
│       │   │   ├── chromium.rs Chrome, Brave
│       │   │   ├── firefox.rs
│       │   │   └── safari.rs
│       │   └── platform/       OS integration
│       │       └── macos.rs    Launch Services app lookup, Application Support path
│       ├── tests/ipc.rs        IPC integration tests (Tauri mock runtime)
│       ├── examples/discover.rs  prints discovery results for manual checks
│       ├── capabilities/   permission grants for webview windows
│       └── tauri.conf.json
└── docs/                   architecture, browser integration, progress log
```

## Frontend ↔ backend boundary

- Components never call `invoke` directly. They call typed functions in
  `src/services/tauri.ts`, which keeps the IPC surface in one auditable
  place and lets component tests mock the backend.
- Rust types sent over IPC are serialized `camelCase`. Each has a
  TypeScript mirror in `src/types/` with a comment pointing at the Rust
  definition.
- Only commands listed in `generate_handler!` in `lib.rs` are callable.
  `register_commands()` holds that list and is shared by the app and the
  IPC integration tests, so tests exercise exactly what ships.
  Current commands: `get_app_info`, `discover_browsers` (async: runs off the
  main thread because it reads files).
- Errors: commands return `Result<T, AppError>`. `AppError` serializes as
  `{ code, message }`; messages never include file contents, URLs or other
  sensitive data (README §5.8).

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
- No install locations are hard-coded (README §16): Launch Services is asked
  by bundle identifier, and the Application Support path comes from
  `NSFileManager`. Each adapter only knows its browser's own data-folder
  name inside Application Support (for example `Google/Chrome`), which is
  defined by the browser itself.

## Selection interface (Phase 3)

- `RouterPage` shows `RoutingForm` while a link is waiting and discovery has
  finished; otherwise a status screen (version, discovery errors, notices).
- `RoutingForm` (README §5.4) composes the four README components:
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
- **What is not wired yet, and how that is shown:** no link can arrive
  until Phase 4, and nothing can be launched until Phase 5. With no link,
  the app shows "Browser Pick can't receive links yet". If Open Link is
  pressed (only reachable in the development preview), the app says the
  link was not opened. Remember My Choice is collected but not saved
  (preferences are Phase 5).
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
- **Browser data** (README §5.3, §11): adapters read only the profile list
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
- **URL display** (README §5.4 A, §11.4): `utils/url.ts` shows only the
  host and path. Query strings, fragments, and user names or passwords
  embedded in URLs are never rendered; the UI says "details hidden"
  instead. Hosts are shown as the URL parser normalizes them (punycode for
  international names), so look-alike domains stand out. Non-http(s) or
  unparsable links show "This link can't be shown" and nothing of their
  content. This is display only; the backend validates links in Phase 4.
- **Capabilities** (`capabilities/default.json`): the `main` window gets
  **no permissions** (`"permissions": []`). The app's own commands, such as
  `get_app_info`, need no core permission. The template's `core:default` was
  removed because it let the webview create and change menus and the tray
  icon, emit events, and load images from file paths (`core:image:allow-from-path`).
  No plugins are installed. Each permission added later must be the narrowest
  one that works (for example `core:tray:allow-set-icon`, never a `*:default`
  set) and must be justified here against README §11.9.

## Decisions

| #   | Decision                                                    | Reason                                                                                                                                                                                         |
| --- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | pnpm workspace with `apps/desktop`                          | Matches README §8; leaves room for further packages.                                                                                                                                           |
| D2  | `packages/shared` deferred                                  | Only one TypeScript consumer exists, and Rust is the source of truth for data models. Revisit when a second consumer appears, or generate TS types from Rust.                                  |
| D3  | Styling: CSS Modules + CSS custom properties                | No extra dependencies (README §16.5); system font and light/dark support fit macOS conventions.                                                                                                |
| D4  | Bundle identifier `dev.browserpick.desktop`                 | Launch Services keys URL-handler registration on this ID, so it should be stable before Phase 4. Change it now if a different ID is wanted.                                                    |
| D5  | Feature modules are added in the phase that implements them | Avoids empty or placeholder modules (README §16, "Implementation discipline").                                                                                                                 |
| D6  | `error.rs` added in Phase 2                                 | Introduced with the first fallible command (`discover_browsers`), as planned in Phase 1.                                                                                                       |
| D7  | Removed `tauri-plugin-opener` from the template             | Not required. Opening URLs will go through the dedicated browser launcher, never a generic opener.                                                                                             |
| D8  | Bundle target `app` only                                    | A `.dmg` installer is not needed until distribution.                                                                                                                                           |
| D9  | Product renamed to **Browser Pick** (2026-12-13)            | Agreed project name. Applied to README, product name, identifier, crate, packages and UI, before Phase 4 registers the identifier with Launch Services.                                        |
| D10 | Empty capability set; separate dev/production CSP           | Least privilege (README §11.9). See "Security configuration".                                                                                                                                  |
| D11 | Launch Services via `objc2-app-kit`/`objc2-foundation`      | Supported system API for locating apps by bundle ID. Same versions Tauri already uses; only the needed features enabled. Rejected: `mdfind` (depends on Spotlight indexing, spawns a process). |
| D12 | Safari reported with `ProfileSupport::Unsupported`          | No supported way to open a URL in a chosen Safari profile, and its profile data is inside Safari's sandbox. See `docs/browser-integration.md`.                                                 |
| D13 | Firefox profile identifier is the `profiles.ini` `Path`     | Profile names are not guaranteed unique; the path is. Launching will use `--profile <dir>`.                                                                                                    |
| D14 | Profiles of a browser that is not installed are not read    | They cannot be launched, so listing them would be misleading. (This Mac has a leftover Firefox `profiles.ini` with no Firefox installed.)                                                      |
| D15 | Tauri `test` feature as a dev-dependency only               | Lets `tests/ipc.rs` run commands through the real IPC pipeline. Verified absent from the normal dependency graph.                                                                              |
| D16 | Only installed browsers and available profiles are offered  | README §5.4 B and C ("installed and supported browsers", "available profiles"). Missing ones can't be opened.                                                                                  |
| D17 | Preselect the first browser and its first profile           | One keypress (Enter) opens the link. Remembered choices (Phase 5) will replace this default.                                                                                                   |
| D18 | Development preview via `VITE_PREVIEW_URL`                  | The only way to see the form before Phase 4 delivers real links. Dev builds only, clearly labelled, compiled out of production.                                                                |
| D19 | `@testing-library/user-event` added (dev only)              | Realistic click and keyboard tests for the form.                                                                                                                                               |

## Module mapping to README §8

The README lists flat files (`browser_discovery.rs`, `profile_manager.rs`,
…). Because §5.2 requires per-browser adapters and the OS strategy adds
Windows later, the backend groups them instead. The responsibilities in
README §6 are unchanged.

| README file                                         | Implemented as                                       |
| --------------------------------------------------- | ---------------------------------------------------- |
| `browser_discovery.rs`                              | `browsers/mod.rs` (`discover`) + `platform/macos.rs` |
| `profile_manager.rs`                                | `browsers/{chromium,firefox,safari}.rs` adapters     |
| `browser_launcher.rs`                               | Phase 5, planned on the same adapters                |
| `url_handler.rs`, `router.rs`, `request_manager.rs` | Phase 4, planned as `router/`                        |
| `preferences.rs`                                    | Phase 5                                              |
