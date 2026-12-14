# Installing Browser Pick

Browser Pick is installed from the terminal. The installer builds the app,
copies it to `/Applications`, registers it with macOS and makes it the
default web browser. From then on, every web link you open in another app
(VS Code, Claude Code, Slack, Mail, …) goes to Browser Pick, which asks
which browser and profile to use.

## Requirements

- macOS (tested on macOS 15, Intel)
- Xcode Command Line Tools: `xcode-select --install`
- Node.js 22 and pnpm (`corepack enable` or `npm install -g pnpm`)
- Rust (`https://rustup.rs`)

## Install

From the repository root:

```sh
./scripts/install.sh
```

or `pnpm install:app`. The first build takes several minutes.

At the end, macOS asks whether to use Browser Pick as the default web
browser. Choose **Use Browser Pick**. macOS doesn't let apps change the
default browser without that confirmation, and Browser Pick doesn't try to
get around it. If you choose to keep your current browser, Browser Pick is
still installed. Run the script again or use System Settings to change it
later.

Options:

| Option         | Effect                                                |
| -------------- | ----------------------------------------------------- |
| `--no-default` | Install only; don't ask to become the default browser |
| `--dest DIR`   | Install into `DIR` instead of `/Applications`         |
| `--skip-build` | Install the last release build without rebuilding     |

If `/Applications` isn't writable, the app goes to `~/Applications`.
Running the script again updates the installed app; a running copy is
quit first.

## Every link shows the picker

Browser Pick asks about every link by default ("Ask Every Time"). It
stops asking only if you tick **Remember my choice** when opening a link;
the status screen's **Ask Every Time** button turns asking back on.

Some apps open links in a specific browser themselves instead of using
the default browser. Those links don't reach Browser Pick.

## Uninstall

1. Choose another browser in System Settings › Desktop & Dock › Default
   web browser.
2. Quit Browser Pick and delete `/Applications/Browser Pick.app`.
3. Optionally delete its preferences:
   `~/Library/Application Support/dev.browserpick.desktop/`.
