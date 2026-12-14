# Browser Pick: Development Guide

This guide explains how Browser Pick was built, how the code is organized,
and how to develop, test, build and install it. It is written for people
who want to use, study or contribute to the project.

- Specification: [`specification.md`](specification.md)
- Design decisions: [`architecture.md`](architecture.md)
- Per-browser details: [`browser-integration.md`](browser-integration.md)
- Verification log: [`development-progress.md`](development-progress.md)
- Installing: [`installation.md`](installation.md)

---

## 1. What Browser Pick does

Developers often keep several browsers and profiles: a work Chrome
profile, a personal one, Brave for testing, Safari for something else.
When a tool such as VS Code, Claude Code, Slack or a CLI login command
opens a link, macOS sends it to a single default browser, which is often
the wrong browser or profile. Sign-in flows then fail, or the user ends up
logged in to the wrong account.

Browser Pick sits in between. It registers as the default web browser.
When a link arrives, it shows a small window with the destination, the
installed browsers and their profiles. The user picks one and Browser Pick
opens the link there, unchanged. The user can tick **Remember my choice**
to skip the question next time and switch back to asking at any time.

Browser Pick never reads or stores passwords, cookies or sign-in tokens.
It reads only the list of profile names each browser keeps, and it never
logs URLs.

## 2. Technology

| Layer     | Choice                                                             | Why                                                                 |
| --------- | ------------------------------------------------------------------ | ------------------------------------------------------------------- |
| App shell | [Tauri 2](https://tauri.app)                                       | Small native app; Rust backend; tight control of what the UI can do |
| Backend   | Rust (edition 2024)                                                | macOS APIs through `objc2`; strong typing for untrusted input       |
| Frontend  | React 19 + TypeScript, Vite                                        | Small, testable components                                          |
| macOS     | `objc2-app-kit` / `objc2-foundation`                               | Launch Services: finding apps, opening links, default browser       |
| Tests     | Rust unit + Tauri mock-runtime IPC tests, Vitest + Testing Library | Every layer tested without launching real browsers                  |
| Tooling   | pnpm workspace, ESLint, Prettier, clippy, rustfmt                  | One `pnpm check` runs everything                                    |

## 3. How it was built

Development followed the roadmap in the specification (§14). Each phase had to
produce something working and tested before the next began, and each was
reviewed before it was committed. Evidence for every phase is in
[`development-progress.md`](development-progress.md).

### Phase 1: Foundation

- Tauri 2 app with React and TypeScript, a pnpm workspace, ESLint,
  Prettier, clippy, Vitest and Rust tests, all behind `pnpm check`.
- **Security set-up from day one.** The webview gets no Tauri permissions
  beyond what it needs, and a strict Content Security Policy is applied:
  no remote scripts and no network access except the backend.
- Result: an app window showing the app's version from the backend.

### Phase 2: Finding browsers and profiles

- Each browser family has an **adapter** (`browsers/chromium.rs`,
  `firefox.rs`, `safari.rs`), because browsers store profiles
  differently:
  - Chrome and Brave: the profile list in `Local State` (JSON), using
    only folder names and display names.
  - Firefox: `profiles.ini`.
  - Safari: no supported way to choose a profile, so it is marked
    "profiles unsupported" rather than faked.
- Apps are found through Launch Services by bundle id, wherever they are
  installed; nothing is hard-coded to `/Applications`.
- Profile paths from browser files are checked, so a crafted file can't
  point Browser Pick outside the browser's own folder.

### Phase 3: The picker window

- Components: link preview, browser list, profile list, Remember my
  choice, Open Link, Cancel. It is keyboard friendly: Enter opens, Escape
  cancels.
- The preview shows the domain and a shortened path. Query strings
  (where sign-in tokens live) are never displayed.
- A development preview (`VITE_PREVIEW_URL`) shows the window with a
  sample link during `pnpm dev`; it is removed from release builds.

### Phase 4: Receiving links from macOS

- `Info.plist` declares that the app handles `http` and `https`.
- Links arrive as Tauri `RunEvent::Opened`, both when a link starts the
  app and while it runs. macOS keeps a single instance.
- Every link is validated: web links only, a host required, a length
  limit. Other schemes are rejected with a message that never repeats
  the link.
- Links wait in a first-in, first-out queue (at most 100). Queue updates
  carry a revision number, so the window never shows a stale state.
- A "Make Browser Pick the Default Browser" button uses the official
  macOS API, which shows macOS's own confirmation.

### Phase 5: Opening links

- **Open Link** checks the choice against a fresh browser scan, then asks
  macOS to open the browser:
  - Chrome/Brave profile: `--profile-directory=<folder>` plus the URL.
  - Firefox profile: `--profile <path>` plus the URL.
  - Otherwise (and always for Safari): the URL is opened in that browser.
- Launches use `NSWorkspace` with each argument passed separately, never
  through a shell. The URL reaches the browser exactly as received, and
  it goes straight to the chosen browser, so it can't loop back to
  Browser Pick.
- If a launch fails, the link stays in the window with an explanation, so
  the user can retry or choose another browser.
- **Remember my choice** saves the browser and profile in a local JSON
  file. Later links open without asking. If the saved browser or profile
  is gone, Browser Pick asks and explains why, and never changes the
  saved choice by itself. **Ask Every Time** clears it.
- Links to `localhost` (typically the last step of a CLI sign-in) are
  labelled so the user knows what they are.
- **Terminal installer** (`scripts/install.sh`): builds, installs,
  registers with macOS and asks to become the default browser.

### Still to come (specification §14)

- Phase 6: menu-bar icon and a settings window.
- Phase 7: testing with real developer workflows (VS Code, Claude Code,
  OAuth flows).
- Phase 8: further features such as rules per domain and more browsers.

## 4. How it works

```text
  another app opens a link
            │
            ▼
  macOS Launch Services ──► Browser Pick (default http/https handler)
                               │
                 RunEvent::Opened (lib.rs)
                               │
                 router: validate ─► queue (one request at a time)
                               │
                 dispatch: remembered choice? ──yes──► open automatically
                               │ no                    (falls back to asking)
                               ▼
                 picker window (React) ── open_request ──► launch.rs
                                                         plan the launch
                                                              │
                                              NSWorkspace opens the browser
                                              with the profile and the URL
```

- **Backend** (`apps/desktop/src-tauri/src`):
  `browsers/` (discovery), `router/` (validation, queue, dispatch),
  `launch.rs` (choice checking and launch plans), `preferences.rs`,
  `platform/macos.rs` (all macOS calls), `system.rs` (discovery and
  launching behind one trait), `commands.rs` (the IPC surface),
  `error.rs`.
- **Frontend** (`apps/desktop/src`): `pages/Router` (status screen and
  form), `components/`, `hooks/` (queue, browsers, routing, default
  browser), `services/tauri.ts` (the only file that talks to the
  backend), `types/` (mirrors of the Rust types).
- The webview can call only the commands listed in `lib.rs::configure`
  and listen to a single event, `routing-queue-changed`.

## 5. Security model

- No passwords, cookies or tokens are read, stored or sent anywhere.
  Browser Pick makes no network requests.
- URLs are never logged. Debug builds print only counts, request numbers and app names.
- Incoming links are validated. Everything from the webview or the
  preferences file is treated as untrusted and checked again in Rust.
- Processes are launched with separate arguments and no shell.
- The webview has a strict CSP and only the Tauri permissions it needs.
- macOS settings are never bypassed: becoming the default browser always
  goes through macOS's confirmation.

## 6. Setting up a development environment

Requirements:

- macOS (developed on macOS 15)
- Xcode Command Line Tools: `xcode-select --install`
- Node.js 22.12 or newer, and pnpm 11 (`corepack enable`)
- Rust stable (`https://rustup.rs`)

```sh
git clone https://github.com/IanMugwe/browser_pick.git
cd browser_pick
pnpm install
```

Recommended VS Code extensions: Tauri and rust-analyzer (listed in
`.vscode/extensions.json`).

## 7. Everyday commands

| Command            | What it does                                                                |
| ------------------ | --------------------------------------------------------------------------- |
| `pnpm dev`         | Runs the app with hot reload                                                |
| `pnpm check`       | Formatting, type checks, ESLint, clippy, all tests (run before committing)  |
| `pnpm test`        | Frontend and Rust tests only                                                |
| `pnpm fmt`         | Formats TypeScript, CSS, Markdown and Rust                                  |
| `pnpm build`       | Release app bundle in `apps/desktop/src-tauri/target/release/bundle/macos/` |
| `pnpm build:debug` | Debug bundle, which prints counts-only diagnostics to stderr                |
| `pnpm video`       | Opens the launch video in Remotion Studio (`docs/marketing/video.md`)       |
| `pnpm install:app` | Builds, installs and makes Browser Pick the default (section 9)             |

Seeing the picker during development: `pnpm dev` runs outside an app
bundle, so macOS can't send it links. Use a sample link instead:

```sh
VITE_PREVIEW_URL="https://github.com/login" pnpm dev
```

Manual checks from `apps/desktop/src-tauri`:

```sh
cargo run --example discover    # what discovery finds on this Mac
cargo run --example launch -- "/Applications/Safari.app" "https://example.com/"
```

To test real link delivery, build a debug bundle and send it links:

```sh
pnpm build:debug
open -a "apps/desktop/src-tauri/target/debug/bundle/macos/Browser Pick.app" "https://example.com/"
```

## 8. Testing

- **Rust unit tests**: discovery adapters with sample browser files, URL
  validation, the queue, launch plans, preferences.
- **IPC integration tests** (`src-tauri/tests/ipc.rs`): run the real
  commands through Tauri's mock runtime with fake browsers that record
  launches. They cover the whole flow (receive, ask, open, remember,
  fall back) without opening anything.
- **Frontend tests** (Vitest + Testing Library): every screen and state,
  including errors, out-of-order updates and keyboard use.
- **Manual checks** for what tests can't reach (macOS dialogs, real
  browsers) are recorded in `development-progress.md`.

When adding a browser: write an adapter in `browsers/`, add it to
`supported_adapters()`, add its launch rule in `launch.rs`, and document
it in `browser-integration.md`.

## 9. Installing

Full details: [`installation.md`](installation.md).

```sh
./scripts/install.sh            # or: pnpm install:app
```

1. Installs dependencies and builds the release app (several minutes the
   first time).
2. Copies `Browser Pick.app` to `/Applications` (or `~/Applications`),
   quitting a running copy first.
3. Registers it with macOS Launch Services.
4. Runs the installed app with `--make-default`. macOS asks for
   confirmation; choose **Use Browser Pick**.

After that, every web link opened by another app shows the picker.
Options: `--no-default`, `--dest DIR`, `--skip-build`.

To go back, choose another browser in System Settings › Desktop & Dock ›
Default web browser, then delete the app.

## 10. Known limitations

- macOS only (Windows support is planned in `platform/`).
- Supported browsers: Chrome, Brave, Firefox, Safari. Safari profiles
  can't be targeted.
- No menu-bar icon or settings window yet. Changing a remembered choice
  means pressing "Ask Every Time", then remembering a new choice.
- Apps that open links in a specific browser themselves bypass Browser
  Pick.
- The app icon is still the Tauri default.
