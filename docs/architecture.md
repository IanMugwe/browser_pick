# Architecture

This document records how the codebase is actually structured and the
decisions that shaped it. The README (§6, §8) is the specification; where
the implementation deviates from it, the reason is recorded here.

## Repository layout (as of Phase 1)

```text
browser_pick/
├── package.json            workspace scripts (dev, build, lint, test, check)
├── pnpm-workspace.yaml     workspace packages: apps/*
├── apps/desktop/           the Tauri 2 desktop application
│   ├── src/                React + TypeScript frontend
│   │   ├── App.tsx
│   │   ├── pages/Router/   current shell screen
│   │   ├── services/       typed wrappers around Tauri IPC (only place that calls invoke)
│   │   ├── types/          TypeScript mirrors of Rust IPC types
│   │   ├── styles/         global CSS variables (light/dark)
│   │   └── test/           Vitest setup
│   └── src-tauri/          Rust backend
│       ├── src/lib.rs      Tauri builder, command registration
│       ├── src/main.rs     binary entry point
│       ├── src/commands.rs IPC commands exposed to the frontend
│       ├── capabilities/   permission grants for webview windows
│       └── tauri.conf.json
└── docs/
```

## Frontend ↔ backend boundary

- Components never call `invoke` directly. They call typed functions in
  `src/services/tauri.ts`, which keeps the IPC surface in one auditable
  place and lets component tests mock the backend.
- Rust types sent over IPC are serialized `camelCase`. Each has a
  TypeScript mirror in `src/types/` with a comment pointing at the Rust
  definition.
- Only commands listed in `generate_handler!` in `lib.rs` are callable.
  Current commands: `get_app_info`.

## Security configuration

- **CSP** (`tauri.conf.json`), split by build type:
  - `csp` (production): `default-src 'self'`; IPC via `ipc:` /
    `http://ipc.localhost`; images from self and `data:`. **No inline styles
    or scripts**, and no remote origins. The production build loads CSS from a
    file, so `'unsafe-inline'` isn't needed.
  - `devCsp` (`tauri dev` only): the same, plus `style-src 'unsafe-inline'`
    (Vite injects styles as `<style>` tags) and `ws://localhost:1420`
    (Vite hot reload).
- **Capabilities** (`capabilities/default.json`): the `main` window gets
  **no permissions** (`"permissions": []`). The app's own commands, such as
  `get_app_info`, need no core permission. The template's `core:default` was
  removed because it let the webview create and change menus and the tray
  icon, emit events, and load images from file paths (`core:image:allow-from-path`).
  No plugins are installed. Each permission added later must be the narrowest
  one that works (for example `core:tray:allow-set-icon`, never a `*:default`
  set) and must be justified here against README §11.9.

## Decisions

| #   | Decision                                                    | Reason                                                                                                                                                        |
| --- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | pnpm workspace with `apps/desktop`                          | Matches README §8; leaves room for further packages.                                                                                                          |
| D2  | `packages/shared` deferred                                  | Only one TypeScript consumer exists, and Rust is the source of truth for data models. Revisit when a second consumer appears, or generate TS types from Rust. |
| D3  | Styling: CSS Modules + CSS custom properties                | No extra dependencies (README §16.5); system font and light/dark support fit macOS conventions.                                                               |
| D4  | Bundle identifier `dev.browserpick.desktop`                 | Launch Services keys URL-handler registration on this ID, so it should be stable before Phase 4. Change it now if a different ID is wanted.                   |
| D5  | Feature modules are added in the phase that implements them | Avoids empty or placeholder modules (README §16, "Implementation discipline").                                                                                |
| D6  | No `error.rs` yet                                           | There is no fallible command yet. A serializable `AppError` will be introduced with the first one (Phase 2).                                                  |
| D7  | Removed `tauri-plugin-opener` from the template             | Not required. Opening URLs will go through the dedicated browser launcher, never a generic opener.                                                            |
| D8  | Bundle target `app` only                                    | A `.dmg` installer is not needed until distribution.                                                                                                          |
| D9  | Product renamed to **Browser Pick** (2026-12-13)            | Agreed project name. Applied to README, product name, identifier, crate, packages and UI, before Phase 4 registers the identifier with Launch Services.       |
| D10 | Empty capability set; separate dev/production CSP           | Least privilege (README §11.9). See "Security configuration".                                                                                                 |

## Planned structure for later phases (approved direction, not yet built)

The README lists flat files (`browser_discovery.rs`, `profile_manager.rs`,
…). Because §5.2 requires per-browser adapters and Phase 2 of the OS
strategy adds Windows, the backend will instead grow as:

```text
src-tauri/src/
├── browsers/      BrowserAdapter trait + chromium.rs, firefox.rs, safari.rs
├── platform/      OS integration (macos.rs now, windows.rs later)
├── router/        request queue, validation, routing decisions
└── preferences.rs local JSON configuration
```

The responsibilities in README §6 stay the same; only the file grouping changes.
