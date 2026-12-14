#!/usr/bin/env bash
# Builds Browser Pick, installs it, registers it with macOS and makes it the
# default web browser, so links from other apps open the browser picker.
#
#   ./scripts/install.sh               build, install, make default
#   ./scripts/install.sh --no-default  build and install only
#   ./scripts/install.sh --dest DIR    install into DIR instead of /Applications
#   ./scripts/install.sh --skip-build  install the last release build
#
# Making Browser Pick the default browser needs your confirmation: macOS
# shows its own dialog, and nothing changes unless you choose
# "Use Browser Pick". To switch back later, pick another browser in
# System Settings › Desktop & Dock › Default web browser.

set -euo pipefail

APP_NAME="Browser Pick.app"
EXECUTABLE="browser-pick"
LSREGISTER="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BUNDLE="$ROOT/apps/desktop/src-tauri/target/release/bundle/macos/$APP_NAME"

make_default=1
build=1
dest=""

usage() {
  sed -n '2,13p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
}

while [ $# -gt 0 ]; do
  case "$1" in
    --no-default) make_default=0 ;;
    --skip-build) build=0 ;;
    --dest)
      [ $# -ge 2 ] || { echo "error: --dest needs a folder" >&2; exit 2; }
      dest="$2"
      shift
      ;;
    -h | --help) usage; exit 0 ;;
    *) echo "error: unknown option: $1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

step() { printf '\n==> %s\n' "$1"; }
fail() { printf 'error: %s\n' "$1" >&2; exit 1; }

[ "$(uname -s)" = "Darwin" ] || fail "Browser Pick can only be installed on macOS."

# Rust is often installed per user; make it available in this shell.
if ! command -v cargo >/dev/null 2>&1 && [ -f "$HOME/.cargo/env" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.cargo/env"
fi

if [ "$build" -eq 1 ]; then
  for tool in node pnpm cargo; do
    command -v "$tool" >/dev/null 2>&1 ||
      fail "'$tool' was not found. See docs/installation.md for the requirements."
  done

  step "Installing dependencies"
  (cd "$ROOT" && pnpm install --frozen-lockfile)

  step "Building Browser Pick (the first build can take several minutes)"
  (cd "$ROOT" && pnpm build)
fi

[ -d "$BUNDLE" ] || fail "No release build found at $BUNDLE. Run without --skip-build."

if [ -z "$dest" ]; then
  if [ -w /Applications ]; then
    dest="/Applications"
  else
    dest="$HOME/Applications"
  fi
fi
mkdir -p "$dest"
dest="$(cd "$dest" && pwd)"
target="$dest/$APP_NAME"

# Stop a running copy of the installed app so it can be replaced. Only the
# copy at the install location is stopped.
if pgrep -f "^$target/Contents/MacOS/$EXECUTABLE" >/dev/null 2>&1; then
  step "Quitting the running copy of Browser Pick"
  pkill -f "^$target/Contents/MacOS/$EXECUTABLE" || true
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    pgrep -f "^$target/Contents/MacOS/$EXECUTABLE" >/dev/null 2>&1 || break
    sleep 0.5
  done
fi

step "Installing to $target"
rm -rf "$target"
ditto "$BUNDLE" "$target"

step "Registering Browser Pick with macOS"
"$LSREGISTER" -f "$target"

if [ "$make_default" -eq 1 ]; then
  step "Making Browser Pick the default web browser"
  if ! "$target/Contents/MacOS/$EXECUTABLE" --make-default; then
    printf '\nBrowser Pick is installed but is not the default web browser.\n'
    printf 'Run this script again, or choose Browser Pick in\n'
    printf 'System Settings › Desktop & Dock › Default web browser.\n'
    exit 1
  fi
fi

printf '\nDone. Browser Pick is installed at %s\n' "$target"
if [ "$make_default" -eq 1 ]; then
  printf 'Links you open in other apps will now ask which browser and profile to use.\n'
fi
