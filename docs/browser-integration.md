# Browser Integration

How Browser Pick finds each supported browser and its profiles on macOS
(specification §5.2, §5.3), and how it opens links in them (Phase 5).

## Summary

| Browser       | Bundle ID             | Profile list read from                                                  | Profile identifier                         | Profile support |
| ------------- | --------------------- | ----------------------------------------------------------------------- | ------------------------------------------ | --------------- |
| Google Chrome | `com.google.Chrome`   | `~/Library/Application Support/Google/Chrome/Local State`               | Directory name (`Default`, `Profile 1`, …) | Supported       |
| Brave         | `com.brave.Browser`   | `~/Library/Application Support/BraveSoftware/Brave-Browser/Local State` | Directory name                             | Supported       |
| Firefox       | `org.mozilla.firefox` | `~/Library/Application Support/Firefox/profiles.ini`                    | `Path` value from `profiles.ini`           | Supported       |
| Safari        | `com.apple.Safari`    | Not read                                                                | n/a                                        | Unsupported     |

The Application Support folder is resolved with `NSFileManager`, and the
data-folder name under it is the one each browser defines.

## Finding installed browsers

`platform::macos::MacAppLocator` asks Launch Services
(`NSWorkspace.URLForApplicationWithBundleIdentifier`) for the app, wherever
it is installed. When several copies exist, Launch Services' preferred copy
is used. The executable comes from the bundle's `CFBundleExecutable`
(`NSBundle.executableURL`). A browser is `installed` only if that
executable file exists.

## Chromium (Chrome, Brave)

- `Local State` is JSON. Profiles are the keys of `profile.info_cache`;
  each key is the profile's directory name, and `name` is what the user sees.
- Only `profile.info_cache.*.name` is kept. Everything else in the file,
  including `os_crypt.encrypted_key` (the cookie-encryption key) and
  account emails (`user_name`), is skipped during deserialization.
- Order: `Default`, then `Profile N` by number, then anything else by name.
- If `name` is missing or blank, the directory name is shown.
- `available` is false when a listed profile's directory does not exist.
- Keys that are not a single plain directory name (`..`, `/`, `\`, NUL) are
  skipped.
- No `Local State` (browser never run): no profiles, no error.
- Unreadable file: `profileError` = "the browser's profile list could not be read".
- Invalid JSON: `profileError` = "the browser's profile list is not in the expected format".
- Phase 5 will launch with `--profile-directory=<directory name>`.

## Firefox

- `profiles.ini` sections named `[Profile*]` are read for `Name`, `Path`
  and `IsRelative`. `[General]`, `[Install…]` and other sections are ignored.
- `IsRelative=1`: `Path` is relative to the Firefox folder and must stay
  inside it. Otherwise `Path` must be absolute. Missing `IsRelative` is
  treated as absolute, as Firefox does.
- The `Path` value is the identifier because profile names can repeat.
- Phase 5 will launch with `--profile <resolved directory>`.
- Known limitation: Firefox's newer profile manager (profile groups) keeps
  extra profiles in its own store. Only profiles listed in `profiles.ini`
  are discovered.

## Safari

Safari 17+ supports profiles, but:

- macOS offers no supported way for another app to open a URL in a chosen
  Safari profile.
- Safari's profile data is inside its sandbox container, which other apps
  cannot read without Full Disk Access.

Browser Pick therefore reports Safari as installed with
`profileSupport: "unsupported"` and no profiles. Links will open in
whichever profile Safari chooses. Working around this would mean
bypassing OS restrictions, which specification §16 forbids.

## Opening links

All launches go through `NSWorkspace` (see `platform/macos.rs`). Each
argument is a separate string, with no shell, and the URL is passed
exactly as received.

| Browser       | With a profile                                               | Without a profile     |
| ------------- | ------------------------------------------------------------ | --------------------- |
| Chrome, Brave | New instance: `--profile-directory=<directory name>` `<url>` | URL opened in the app |
| Firefox       | New instance: `--profile` `<absolute profile path>` `<url>`  | URL opened in the app |
| Safari        | Not possible (no supported mechanism)                        | URL opened in the app |

- A "new instance" is started with `createsNewApplicationInstance`,
  because arguments only reach a browser when its process starts. Chromium
  and Firefox forward the request to the copy already running, so no
  second browser stays open.
- Before every launch, the choice is checked against fresh discovery (see
  `launch::resolve_selection`).
- To check the launcher by hand:
  `cargo run --example launch -- "/Applications/Google Chrome.app" "--profile-directory=Default" "https://example.com/"`
  (one argument after the app means "open this URL").

## Checking discovery on a Mac

```sh
cd apps/desktop/src-tauri
cargo run --example discover
```

This prints the discovery result as JSON. It includes local profile names
and paths, so it only goes to the terminal.
