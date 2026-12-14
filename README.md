# Browser Pick

Choose which browser and profile opens each link on your Mac.

When VS Code, Claude Code, Slack, Mail or a CLI login command opens a
link, macOS sends it to one default browser, often the wrong one or the
wrong profile. Browser Pick becomes your default browser and asks each
time:

- See where the link goes (domain and a shortened path; tokens in the
  query string are never shown).
- Pick a browser (Google Chrome, Brave, Firefox, Safari) and a profile.
- Open Link. The link opens exactly as received, so sign-in flows keep
  working.
- Optionally tick **Remember my choice** to skip the question; switch back
  to **Ask Every Time** whenever you like.

Browser Pick never reads passwords, cookies or sign-in tokens, never logs
URLs and makes no network requests. Everything stays on your Mac.

> **Status:** early release. macOS only. Links open in the chosen browser
> and profile; a menu-bar icon and a settings window are planned. See
> [docs/development-progress.md](docs/development-progress.md).

## Install

Requirements: macOS, Xcode Command Line Tools, Node.js 22.12+, pnpm 11 and
Rust.

```sh
git clone https://github.com/IanMugwe/browser_pick.git
cd browser_pick
./scripts/install.sh
```

The script builds the app, installs it in `/Applications`, registers it
with macOS and asks to make it your default browser. macOS shows a
confirmation; choose **Use Browser Pick**. After that, every link opened
from another app shows the picker.

Details, options and uninstalling: [docs/installation.md](docs/installation.md).

## Documentation

| Document                                             | Contents                                         |
| ---------------------------------------------------- | ------------------------------------------------ |
| [Development guide](docs/development-guide.md)       | How it was built, how it works, how to develop   |
| [Installation](docs/installation.md)                 | Install, options, uninstall                      |
| [Architecture](docs/architecture.md)                 | Code layout and design decisions                 |
| [Browser integration](docs/browser-integration.md)   | How each browser's profiles are found and opened |
| [Specification](docs/specification.md)               | The original product specification and roadmap   |
| [Development progress](docs/development-progress.md) | What is done and how it was verified             |
| [Marketing](docs/marketing/)                         | Icon brief, launch video script, Remotion video  |

## Development

```sh
pnpm install
pnpm dev      # run with hot reload
pnpm check    # formatting, types, lint and all tests
```

See the [development guide](docs/development-guide.md) for more.

## License

[MIT](LICENSE)
