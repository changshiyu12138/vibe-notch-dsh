#!/usr/bin/env bash
#
# Install the Vibe Notch bridge into the current DSH profile.
#
# The bridge is a Cordis bundle: DSH loads it like any other plugin row. This
# script links the package where the profile can resolve it and prints the row
# to add. It never edits Claude Code configuration.
#
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PLUGIN_DIR="$HERE/../dsh-plugin"
PLUGIN_NAME="vibenotch-dsh-bridge"

if [[ ! -f "$PLUGIN_DIR/index.js" ]]; then
  echo "error: $PLUGIN_DIR/index.js not found — run this from the repo's scripts/ directory" >&2
  exit 1
fi

echo "==> bridge package: $PLUGIN_DIR"

# The profile lives under DSH_HOME (default ~/.dsh). Keep the link next to the
# other profile plugins so `plugin_manager` can resolve the name.
DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
PLUGINS_DIR="$DSH_HOME/plugins"
mkdir -p "$PLUGINS_DIR"

TARGET="$PLUGINS_DIR/$PLUGIN_NAME"
if [[ -L "$TARGET" || -e "$TARGET" ]]; then
  echo "==> replacing existing $TARGET"
  rm -rf "$TARGET"
fi
ln -s "$PLUGIN_DIR" "$TARGET"
echo "==> linked $TARGET -> $PLUGIN_DIR"

cat <<'EOF'

Installed. Add this row to your DSH profile composition:

    - insert:
        - id: vibenotch-dsh-bridge
          name: vibenotch-dsh-bridge
          config:
            socketPath: /tmp/claude-island.sock
            interactive: true

Then restart DSH (or reload the profile). Verify the bridge loaded:

    tail -f ~/Library/Logs/VibeNotchDSH/bridge.log

You should see "bridge loaded" plus a line per session event.
EOF
