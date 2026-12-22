# Vibe Notch (DSH)

A fork of [farouqaldori/vibe-notch](https://github.com/farouqaldori/vibe-notch) adapted for
[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH) instead of Claude Code.

The notch UI, session monitoring and approval buttons are unchanged. What changed is **how
sessions report in**: upstream installed Claude Code hooks into `~/.claude/settings.json`; this
fork ships a DSH Cordis plugin instead.

## Why a plugin and not a hook

| | Upstream | This fork |
|---|---|---|
| Event source | `~/.claude/settings.json` hooks | **Cordis plugin** (`dsh-plugin/`) |
| Transport | Python script → Unix socket | Plugin → Unix socket (same wire format) |
| Approval | `PermissionRequest` hook output | `approval/request` waterfall |
| Files touched | `~/.claude/hooks/`, `~/.claude/settings.json` | DSH profile + `~/.dsh/vibenotch/` |

The app's socket wire format (`/tmp/claude-island.sock`) is deliberately unchanged, so the
Swift side needed almost no porting.

## Architecture

```
DSH host process
  └── vibenotch-dsh-bridge   (dsh-plugin/index.js, a Cordis bundle)
        │
        ├─ session/created · agent/status · tools/* · approval/request
        │     ▼
        │  Unix socket  /tmp/claude-island.sock
        │     ▼
        │  Vibe Notch.app (Swift) — HookSocketServer → SessionStore → notch UI
        │
        └─ session/event  →  transcript.js
              ▼
            ~/.dsh/vibenotch/projects/<escaped-cwd>/<sessionId>.jsonl   (Claude-shaped)
              ▼
           ConversationParser.swift — chat history + approval cards
```

### Why a transcript projection

The Swift app renders chat history and—critically—approval cards by parsing a
Claude Code transcript. `ConversationParser.swift` is hard-coded to Claude's block
vocabulary, and an approval card can only attach to a `tool_use` block it finds
there. DSH writes a different, zstd-framed log.

Rather than teach ~1100 lines of Swift a second format, `transcript.js` projects
DSH's session events into the Claude shape under Vibe Notch's own data directory.
The parser stays unchanged and simply finds a transcript where it expects one.

Without this layer the island receives approvals but logs
`Tool <id> not found in chatItems` and never shows a card.

Subagents are routed too: a `subagent/catalog` event registers the child, and the
child's own events are written to
`projects/<proj>/<parent>/subagents/agent-<child>.jsonl` — the exact path
`ConversationParser.subagentFilePath()` reads — so the island shows what a
delegated agent did instead of a bare tool line.

### Event mapping

| DSH event | App event | App status | Waits for reply |
|---|---|---|---|
| `session/created` | `SessionStart` | `waiting_for_input` | no |
| `session/disposed` | `SessionEnd` | `ended` | no |
| `agent/status` = running | `UserPromptSubmit` | `processing` | no |
| `agent/status` = idle | `Stop` | `waiting_for_input` | no |
| `tools/pre-execute` | `PreToolUse` | `running_tool` | no |
| `tools/post-execute` | `PostToolUse` / `PostToolUseFailure` | `processing` | no |
| `approval/request` | `PermissionRequest` | `waiting_for_approval` | **yes** |

### Approval semantics

`approval/request` is a DSH waterfall. The bridge claims a request only when it has both a
session id and a tool-call id, forwards it to the notch, and maps the answer back:

| Island answer | DSH outcome |
|---|---|
| `allow` | `allowed-once` (one-shot grant; never persisted) |
| `deny` | `rejected` |
| `ask` / no answer / timeout / app not running | delegates via `next()` |

Delegating on failure matters: when the app is closed, approvals fall back to DSH's own
answerers (Web GUI, SDK) instead of failing closed.

## Install

### 1. The bridge plugin

```bash
cd dsh-plugin
npm link          # or copy the directory into your profile's plugin location
```

Then add the bundle to your DSH profile. The bundle declares its own patch row
(`cordis.patch.yml`), so enabling the bundle is enough:

```yaml
- insert:
    - id: vibenotch-dsh-bridge
      name: vibenotch-dsh-bridge
      config:
        socketPath: /tmp/claude-island.sock
        interactive: true
```

### 2. The app

```bash
./scripts/update-app.sh
```

That builds a Release binary and installs it to `/Applications/Vibe Notch.app`, replacing
any running copy and relaunching it. It is safe to re-run after every change:

- the installed app is only replaced **after** a successful build, so a broken edit leaves
  the working copy in place;
- the build is smoke-checked for the localized strings and the whale asset before swapping;
- `--no-open` installs without relaunching, `--debug` builds Debug instead.

To build without installing:

```bash
xcodebuild -scheme ClaudeIsland -configuration Release -derivedDataPath ./build/DerivedData \
  build CODE_SIGNING_ALLOWED=NO
```

Grant **Accessibility** when the notch menu asks — it is used to focus the terminal holding
the session.

#### Migrating transcripts from an older build

If you used an earlier build that wrote into `~/.claude/projects`, move only the
DSH-owned `session-*` entries into the new private directory:

```bash
./scripts/migrate-transcripts.sh --dry-run
./scripts/migrate-transcripts.sh
```

Claude Code's own bare-UUID transcripts are left untouched.

## Configuration

| Key | Default | Meaning |
|---|---|---|
| `socketPath` | `/tmp/claude-island.sock` | Socket the app listens on |
| `interactive` | `true` | Claim `approval/request`; set `false` for a read-only notch |
| `approvalTimeoutMs` | `120000` | How long to wait for an island answer before delegating |
| `log` | `true` | Append to `~/Library/Logs/VibeNotchDSH/bridge.log` |
| `verbose` | `false` | Trace every frame sent to the app (diagnosing "the notch shows nothing") |

Transcript projection writes to `~/.dsh/vibenotch/projects/...`, which belongs to
this integration rather than Claude Code. Both halves honour `VIBENOTCH_DATA_DIR`
if you need to override that root, and `VIBENOTCH_SOCKET` for the socket path.

## Verify

```bash
# offline: protocol + projection, needs neither the app nor a running DSH
node test/bridge.test.mjs
node test/transcript.test.mjs

# replay a real DSH session log through the projector
node test/replay-session.mjs

# against a running app
node test/live-e2e.mjs       # socket, lifecycle, tool events
node test/approval-e2e.mjs   # approval attaches to a real tool call
node test/approval-interactive.mjs  # full round trip: click Allow in the notch
```

Watch a live session:

```bash
tail -f ~/Library/Logs/VibeNotchDSH/bridge.log
```

## Differences from upstream

- Claude Code hook installation and cleanup removed. The DSH build never reads or
  writes `~/.claude`; projected transcripts live under `~/.dsh/vibenotch/`.
- The old "Claude Directory" menu item is gone. The app and bridge share one data
  root, so changing a UI setting can no longer make them silently disagree.
- The menu's "Hooks" toggle became a read-only **DSH bridge** status row.
- **Branding**: the header mark and the app icon come from DeepSeek's own assets.
  - Idle shows the whale from DeepSeek's wordmark (vector, so it stays crisp at any size).
  - While a session is running it plays the same animated whale tail DSH's client uses for
    its own "running" status: a 60-frame APNG (3s loop) bundled as
    `Resources/running-whale@2x.png`, tinted to the lighter brand blue at runtime so the
    tail stays as legible as the solid idle whale. The source outline was converted to a
    filled silhouette with `scripts/fill-whale-tail.py`; the wag animation is unchanged.
  - Source note: deepseek.com also serves a 知乎 (Zhihu) icon in its footer
    (`aria-label="Zhihu"`). That is a link to DeepSeek's Zhihu page, not the logo.
- **Colour**: DeepSeek blue `#4D6BFE` (`TerminalColors.brand`). Upstream used Claude's
  orange `#D97857` throughout, which is gone. A pending approval uses a warm amber
  (`TerminalColors.attention`) because a second blue would be indistinguishable from
  "working normally" at icon size.
- **Dependencies**: the Sparkle auto-updater and Mixpanel analytics were dropped. They are not
  part of the DSH path, and the analytics carried upstream's own project token.
- Mixpanel analytics from upstream are not wired to a project of ours; see `Analytics`.
- Claude-specific surfaces that DSH has no equivalent for are left alone: tmux window
  targeting and `/clear` detection (a fresh DSH session already starts a fresh transcript).

## License

Apache 2.0, inherited from upstream. See `LICENSE.md`.
