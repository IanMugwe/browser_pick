# Development Progress

Tracking document required by specification §16. Each completed milestone lists
its verification evidence.

## Status overview

| Phase | Name                       | Status                                     |
| ----- | -------------------------- | ------------------------------------------ |
| 1     | Project Foundation         | ✅ Complete (2026-12-13)                   |
| 2     | Browser Discovery          | ✅ Complete (2026-12-14)                   |
| 3     | Browser Selection UI       | ✅ Complete (2026-12-14)                   |
| 4     | URL Interception           | ✅ Complete (2026-12-14)                   |
| 5     | Browser Routing            | 🔶 Implemented; real-browser check pending |
| 6     | Menu-bar Integration       | ⏳ Pending                                 |
| 7     | Developer Workflow Testing | ⏳ Pending                                 |
| 8     | Advanced Features          | ⏳ Pending                                 |

## To-do list

Updated 2026-12-16. "You" means a step only the maintainer can do, such as
recording the screen or clicking in real browsers.

Done:

- [x] Phases 1–5: discovery, picker, receiving links, opening links,
      remembered choice
- [x] Terminal installer (`scripts/install.sh`); installed and set as the
      default browser on the development Mac
- [x] MIT license; public repository at
      https://github.com/IanMugwe/browser_pick (no-reply commit email)
- [x] Long profile lists: visible scrollbar, count, Find a profile
- [x] Icon brief and launch video script (`docs/marketing/`)
- [x] Remotion video project (`apps/video`): Launch (75 s) and Vertical
      (20 s) render; picker scenes use the app's real components

Release:

- [ ] **You:** check real launches: Chrome with a named profile, Chrome's
      default profile, Brave, Safari. Report anything that opens in the
      wrong place.
- [ ] **You:** app icon: generated and applied (uncommitted), but the
      source `app-icon.png` is 128×128, so larger sizes are upscaled. Export
      it at 1024×1024, rerun `tauri icon`, commit, and reinstall. If it differs from the
      video's drawn logo, update `apps/video/src/components/Logo.tsx`.
- [x] Problem, workaround and CLI sign-in scenes animated in Remotion
      (no screen recordings needed; real ones can replace them later, see
      `docs/marketing/video.md`)
- [x] Voiceover: 12 lines timed to the scenes (`src/timeline.json`),
      draft voice generated with `pnpm voiceover`, checked in the render
- [x] Voiceover voice: Kokoro (open model, Apache-2.0; `kokoro-js` runs it
      locally). All 12 lines fit; rendered 2026-12-16 and speech checked
      against the cues
- [ ] **You:** listen to `apps/video/out/browser-pick-launch.mp4` and
      approve the voice (or try another with `--voice`, see
      `docs/marketing/video.md`)
- [ ] Licensed background music (optional)
- [ ] Render the final videos; upload them; post using the copy in
      `launch-video-script.md`
- [ ] **You:** confirm Remotion's license terms fit your situation
- [ ] First GitHub release (v0.1.0) with release notes. The app isn't
      signed or notarized, so users build it with `scripts/install.sh`;
      a signed download needs an Apple Developer ID.

Product (specification §14):

- [ ] Phase 6: menu-bar icon and a settings window (change the remembered
      choice directly; start hidden)
- [ ] Phase 7: test real developer workflows (VS Code, Claude Code, OAuth
      and CLI logins)
- [ ] Phase 8: advanced features (for example rules per website, more
      browsers)
- [ ] Firefox launching (not installed on the development Mac)

## Currently in progress

Phase 5 (Browser Routing) is implemented, tested, committed and installed
on the development Mac. Still to check by hand: links actually opening in
each real browser and profile (see "Not verified by hand" under Phase 5).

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

- `browsers/` module: `Browser` and `BrowserProfile` models (specification §9),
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

- Components from specification §8: `RequestPreview`, `BrowserSelector`,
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
- Error states from specification §5.8 covered in the UI: no supported browsers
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

## Phase 5 — Browser Routing

### Completed

- `open_request` command: checks the choice against fresh discovery, opens
  the link (specification §5.1 step 6), keeps it waiting if the launch fails, and
  saves the choice when "Remember my choice" is ticked.
- `launch.rs`: choice checking (`SelectionError`) and launch plans for
  Chromium (`--profile-directory`), Firefox (`--profile`) and URL-only.
- `platform::macos::launch`: `NSWorkspace` with separate arguments, no
  shell, result awaited (30 s).
- `preferences.rs`: specification §9 JSON in the app's config folder, atomic
  writes, tolerant loading, damaged file reported and kept.
- Remembered choice: links open automatically; if the browser or profile
  can't be used, or the launch fails, Browser Pick asks and says why. The
  saved choice is never changed silently. "Ask Every Time" on the status
  screen resets it (`get_routing`, `ask_every_time`).
- Request states (`pending`/`ask`/`opening`): no double opening, no link
  lost after a failure.
- `allowHttp`/`allowHttps` enforced; local addresses (`localhost`,
  loopback) labelled as likely sign-in callbacks (specification §10).
- Window hides after the last link; Dock icon shows it again.
- Frontend: busy state, launch and choice errors, backend notices, routing
  panel; removed the Phase 4 "can't open links yet" warnings.
- Terminal installation (requested 2026-12-14): `scripts/install.sh`
  (`pnpm install:app`) builds, installs to `/Applications`, registers with
  Launch Services and runs `Browser Pick --make-default`, which triggers
  macOS's confirmation. See `docs/installation.md`.

### Verification evidence (2026-12-14)

| Check                                                                        | Result                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm check`                                                                 | Pass: format, typecheck, ESLint, clippy `-D warnings`                                                                                                                                                                                                                                                                                                                                                                    |
| Rust unit tests                                                              | 74/74 passed (incl. 7 launch, 9 preferences, 19 queue, 7 validation)                                                                                                                                                                                                                                                                                                                                                     |
| Rust IPC integration tests                                                   | 21/21 passed, 10 runs in a row: exact launch plans and URL, failed launch keeps the link, invalid choices refused without launching, only the current link can be opened, remembered choice opens later links automatically, fallbacks with notices, Ask Every Time, damaged preferences, `allowHttp: false`, local addresses                                                                                            |
| Frontend tests                                                               | 83/83 passed (incl. busy state, launch failure and retry, choice errors, remember → routing panel, choice not saved, backend notice, local label, automatic opening, preview never opens, Ask Every Time, damaged preferences, failed reset)                                                                                                                                                                             |
| Real launcher with a stand-in app (`examples/launch.rs`)                     | The app received `--profile-directory=Profile 1` and the URL as two arguments, byte for byte, including `$(…)`, `;`, `#` and encoded query values; nothing was executed. A missing app returned `Failed`.                                                                                                                                                                                                                |
| Bundled debug app, remembered browser not installed                          | Link received, then "asking the user (remembered choice not used)"; nothing launched; one instance; the test token did not appear in the log                                                                                                                                                                                                                                                                             |
| `scripts/install.sh --no-default --dest <scratch folder>`                    | Exit 0: dependencies, release build (5 min 23 s), install, registration; installed bundle declares http/https. Rerun with `--skip-build` replaced the copy. Test copy unregistered and deleted afterwards                                                                                                                                                                                                                |
| Real install: `./scripts/install.sh --skip-build` (with the user's approval) | Exit 0. Installed to `/Applications`; the user confirmed the macOS dialog; Launch Services (`URLForApplicationToOpenURL`) reports `/Applications/Browser Pick.app` for http and https. A test link opened with `open https://example.com/…` started the installed Browser Pick. The `LSHandlers` preferences file still showed Chrome right afterwards, because macOS updates it later, so the API is the reliable check |
| `--make-default` outside a bundle                                            | Prints that it needs the installed app; exit code 1                                                                                                                                                                                                                                                                                                                                                                      |
| Installer option errors                                                      | Unknown option: message, usage, exit 2                                                                                                                                                                                                                                                                                                                                                                                   |
| Clean-up                                                                     | Test preferences folder removed (it did not exist before); default http/https handler still `com.google.chrome`                                                                                                                                                                                                                                                                                                          |

### Not verified by hand

- **Opening a link in a real browser and profile.** That would open
  windows in your browsers and add history to a real profile, so it waits
  for your go-ahead. Needed: Chrome with a named profile, Chrome without a
  profile, Brave, Safari, a running and a not-running browser.
- Seeing the form's busy state, errors and the routing panel on screen.
- Firefox launching: Firefox is not installed on this Mac.

## After Phase 5: fixes from real use

### Picker opened on another Space (reported 2026-12-15)

**Problem.** A link sent with `open https://resend.com/login` reached
Browser Pick, but its window was not on screen: the Mac was showing an app
in full screen, and the picker appeared on the desktop Space instead.

**Fix (D35).**

1. The window's collection behavior is `MoveToActiveSpace |
FullScreenAuxiliary` (`platform::show_on_active_space`, at start).
2. Before the window is shown for a new link, a window still open on another
   Space is taken off screen first (`platform::leave_inactive_space`), so it
   comes back on the current Space. This runs on the main thread; it is
   skipped under the mock runtime, whose window handle is not an `NSWindow`.
3. Steps 1 and 2 were not enough over a full-screen app: macOS keeps a
   regular app's windows off another app's full-screen Space. Browser Pick
   now runs as an accessory app, so it has no Dock icon and is not in ⌘-Tab.
   Opening Browser Pick from Applications still shows the window.

**Checked (2026-12-15).**

- `cargo clippy --all-targets -D warnings` clean; Rust 74 unit + 21 IPC
  tests pass.
- With VS Code in full screen, steps 1 and 2 alone: the picker stayed off
  screen (window list). With Chrome in full screen and step 3 added
  (reinstalled with `./scripts/install.sh`), `open https://resend.com/login`
  put the 480×641 picker on screen, over Chrome.

### Long profile lists looked cut off (reported 2026-12-14)

With 10 Chrome profiles, the picker showed about six. Discovery returned
all 10 (`cargo run --example discover`: 10 profiles, 10 profile folders).
The middle of the window did scroll, but macOS hides overlay scrollbars
until you scroll, so the list looked complete.

Fix:

- Scrollbars are always visible (custom WebKit scrollbars,
  `styles/global.css`).
- The profile heading shows the count ("Profile · 10").
- With more than 6 profiles, a **Find a profile** box filters by name and
  selects the first match, so typing part of a name and pressing Enter
  opens the link in that profile.
- The window is 640 px tall instead of 560.

Evidence: the real form was rendered with 10 profiles in headless Chrome
(throwaway data folder). Before the fix, 6 rows showed with no sign of more.
After it, the count, the search box, a visible scrollbar and a partly
visible eighth row showed. 5 new frontend tests (88 in total), and
`pnpm check` passes.

## Known issues

- The app icons are still the Tauri template defaults.
- The first Rust build takes about 6 minutes on this Intel Mac. Incremental
  builds take about 2–45 seconds.

## Outstanding limitations (by design, at this phase)

- No menu-bar integration (Phase 6). Closing the window quits the app;
  the next link relaunches it. After the last link the window hides, and
  the Dock icon shows it again.
- The remembered choice can be reset to Ask Every Time from the status
  screen. Changing it to another browser means resetting, then ticking
  "Remember my choice" on the next link. A settings screen is not built
  yet (specification §5.5 "configurable through application settings").
- Custom URI schemes (specification §10) are not accepted; the extension point
  is `router/validation.rs`.
- The window appears at launch even when a remembered choice opens the
  link automatically (Phase 6 makes the app start hidden).
- Safari profiles cannot be targeted (no supported mechanism).
- Firefox profiles that exist only in Firefox's newer profile manager (not
  in `profiles.ini`) are not discovered.
- Browser support is limited to the specification §5.2 list: Chrome, Brave,
  Firefox, Safari. Others (Edge, Arc, …) can be added as new adapters.
- Discovery is macOS-only; `platform/` has no Windows implementation yet.
- The application currently runs as a normal windowed app, not a menu-bar
  utility.

## Notes for upcoming phases

- Firefox launching cannot be tested on this machine until Firefox is
  installed.
- Since 2026-12-14 Browser Pick (installed in `/Applications`) is the
  system default http/https handler, at the user's request. The previous
  default was Google Chrome. To switch back: System Settings › Desktop &
  Dock › Default web browser.
- When the default-browser prompt is first tried for real, check whether
  macOS asks once (http) or twice (http, then https).
- URL-handler behaviour can only be tested from a bundled `.app`, not from
  `tauri dev`.
