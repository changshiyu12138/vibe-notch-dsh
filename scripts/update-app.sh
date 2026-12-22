#!/usr/bin/env bash
#
# Build Vibe Notch and install it into /Applications.
#
# Use this after changing the Swift app. It is safe to run while the app is
# open: the running copy is only replaced once a fresh build has succeeded, so a
# failed compile leaves the installed app untouched.
#
#   ./scripts/update-app.sh            # build + install + relaunch
#   ./scripts/update-app.sh --no-open  # build + install, leave it closed
#   ./scripts/update-app.sh --debug    # debug build (faster, keeps symbols)
#
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP_NAME="Vibe Notch.app"
DEST="/Applications/$APP_NAME"
CONFIG="Release"
OPEN_AFTER=1

for arg in "$@"; do
  case "$arg" in
    --no-open) OPEN_AFTER=0 ;;
    --debug) CONFIG="Debug" ;;
    -h|--help)
      sed -n '2,12p' "${BASH_SOURCE[0]}" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "unknown option: $arg (try --help)" >&2
      exit 2
      ;;
  esac
done

cd "$REPO"

echo "==> syncing with origin"
# Pull only when it is a fast-forward; never clobber local work.
if git rev-parse --git-dir >/dev/null 2>&1; then
  if ! git diff --quiet || ! git diff --cached --quiet; then
    echo "    working tree has changes — skipping pull"
  else
    git pull --ff-only --quiet 2>/dev/null && echo "    up to date" || echo "    pull skipped"
  fi
fi

echo "==> building ($CONFIG)"
DERIVED="$REPO/build/DerivedData"
LOG="$REPO/build/update.log"
mkdir -p "$REPO/build"

# xcodebuild exits non-zero on warnings-as-errors; capture everything so a
# failure can be inspected without re-running the whole build.
if ! xcodebuild -scheme ClaudeIsland \
      -configuration "$CONFIG" \
      -derivedDataPath "$DERIVED" \
      build CODE_SIGNING_ALLOWED=NO > "$LOG" 2>&1; then
  echo
  echo "BUILD FAILED — installed app was left untouched." >&2
  echo "The errors:" >&2
  grep -E "error:" "$LOG" | grep -v "DVTPlugIn\|CoreSimulator\|SimService\|Device" | head -20 >&2 || true
  echo "Full log: $LOG" >&2
  exit 1
fi

BUILT="$DERIVED/Build/Products/$CONFIG/$APP_NAME"
if [[ ! -d "$BUILT" ]]; then
  echo "build succeeded but $BUILT is missing" >&2
  exit 1
fi

# Smoke-check the bundle before touching the installed copy: a build that lost
# its localized strings or the whale asset would still launch, just wrong.
for required in \
  "Contents/Info.plist" \
  "Contents/Resources/zh-Hans.lproj/Localizable.strings" \
  "Contents/Resources/running-whale@2x.png"; do
  if [[ ! -e "$BUILT/$required" ]]; then
    echo "built bundle is missing $required — not installing" >&2
    exit 1
  fi
done

echo "==> stopping running copy"
if pgrep -f "$DEST/Contents/MacOS" >/dev/null 2>&1; then
  pkill -f "$DEST/Contents/MacOS" || true
  # Wait for the process to actually exit before replacing the bundle.
  for _ in $(seq 1 40); do
    pgrep -f "$DEST/Contents/MacOS" >/dev/null 2>&1 || break
    sleep 0.1
  done
fi

echo "==> installing to $DEST"
rm -rf "$DEST"
cp -R "$BUILT" "$DEST"

# macOS caches bundle metadata; without this the Finder may keep showing the old
# icon or an "app is damaged" stub after replacing it in place.
touch "$DEST"
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister \
  -f "$DEST" >/dev/null 2>&1 || true

VERSION=$(/usr/libexec/PlistBuddy -c "Print :CFBundleShortVersionString" "$DEST/Contents/Info.plist" 2>/dev/null || echo "?")
echo "    installed v$VERSION"

if [[ "$OPEN_AFTER" == "1" ]]; then
  echo "==> launching"
  rm -f /tmp/claude-island.sock
  open -a "$DEST"
  for _ in $(seq 1 50); do
    [[ -S /tmp/claude-island.sock ]] && break
    sleep 0.1
  done
  if [[ -S /tmp/claude-island.sock ]]; then
    echo "    socket ready — the DSH bridge can connect"
  else
    echo "    warning: socket did not appear; check Console for Vibe Notch errors" >&2
  fi
fi

echo
echo "done. Bridge log: ~/Library/Logs/VibeNotchDSH/bridge.log"
