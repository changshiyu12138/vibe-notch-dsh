# vibenotch-dsh-bridge

A DSH Cordis bundle that forwards session, tool and approval events to the
[Vibe Notch](https://github.com/farouqaldori/vibe-notch) macOS app over its Unix
socket. It replaces the Claude Code hook script that upstream installed.

This is the DSH half of the fork at the repository root; the app itself is the
Swift target in `ClaudeIsland/`.

## What it does

| DSH event | Frame sent to the app |
|---|---|
| `session/created` | `SessionStart` / `waiting_for_input` |
| `session/disposed` | `SessionEnd` / `ended` |
| `agent/status` (running) | `UserPromptSubmit` / `processing` |
| `agent/status` (idle) | `Stop` / `waiting_for_input` |
| `tools/pre-execute` | `PreToolUse` / `running_tool` |
| `tools/post-execute` | `PostToolUse` or `PostToolUseFailure` / `processing` |
| `approval/request` | `PermissionRequest` / `waiting_for_approval` → waits for a decision |

## Config

```yaml
- insert:
    - id: vibenotch-dsh-bridge
      name: vibenotch-dsh-bridge
      config:
        socketPath: /tmp/claude-island.sock   # must match the app (VIBENOTCH_SOCKET overrides both)
        interactive: true                     # false = read-only notch, never claims approvals
        approvalTimeoutMs: 120000             # then DSH's own askers take over
        log: true                             # ~/Library/Logs/VibeNotchDSH/bridge.log
```

## Approval behaviour

The bridge claims an approval only when it has both a session id and a tool-call
id. The island's answer maps to DSH's closed outcome vocabulary:

- `allow` → `allowed-once` — a one-shot grant, never persisted
- `deny` → `rejected`
- `ask`, timeout, unreachable app, or abort → `next()`

Falling through on every failure is deliberate: with the app closed, approvals
reach the Web GUI instead of being auto-rejected.

## Test

```bash
node ../test/bridge.test.mjs
```

The suite drives synthetic DSH events against a mock socket and covers the
lifecycle frames, both approval outcomes, the delegate-on-failure path, and
`interactive: false`.
