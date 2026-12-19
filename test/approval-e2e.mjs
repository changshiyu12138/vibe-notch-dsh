/**
 * End-to-end: prove an approval card can attach to a real tool call.
 *
 * The bug this covers: the island received `PermissionRequest` but logged
 * "Tool <id> not found in chatItems" because it had no transcript to read the
 * pending tool call from. With transcript projection in place the tool call
 * exists, so the card has something to hang on.
 *
 * Requires a running Vibe Notch.app. Run: node test/approval-e2e.mjs
 */

import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { apply, DEFAULT_SOCKET_PATH } from '../dsh-plugin/index.js'
import { transcriptPathFor } from '../dsh-plugin/transcript.js'

const SOCKET = process.env.VIBENOTCH_SOCKET ?? DEFAULT_SOCKET_PATH
const LOG = path.join(os.homedir(), 'Library/Logs/VibeNotchDSH/bridge.log')

function socketAlive() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ path: SOCKET })
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('error', () => resolve(false))
    setTimeout(() => { socket.destroy(); resolve(false) }, 1000)
  })
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let failed = 0
const check = (ok, label) => {
  process.stdout.write(`${ok ? 'PASS' : 'FAIL'} ${label}\n`)
  if (!ok) failed += 1
}

if (!(await socketAlive())) {
  process.stdout.write(`FAIL no listener on ${SOCKET} — is Vibe Notch.app running?\n`)
  process.exit(1)
}

const cwd = '/tmp/vibenotch-e2e'
const sessionId = 'e2e-approval-1'
const callId = 'call_e2e_1'

// Start from a clean transcript so the run is reproducible.
const transcript = transcriptPathFor(sessionId, cwd)
fs.rmSync(transcript, { force: true })

const handlers = new Map()
const ctx = {
  workingDirectory: { get: () => cwd },
  on(event, handler) {
    if (!handlers.has(event)) handlers.set(event, [])
    handlers.get(event).push(handler)
  },
}
const fire = (event, ...args) => (handlers.get(event) ?? [])[0](...args)

apply(ctx, { socketPath: SOCKET, approvalTimeoutMs: 6000 })

const session = { id: sessionId, header: { cwd } }
const agent = { session }

// 1. A user prompt arrives.
fire('session/created', session)
await wait(200)
fire('session/event', session, {
  type: 'user/message', seq: 1, time: Date.now(),
  data: { id: 'u-e2e', source: { kind: 'user' }, content: [{ type: 'text', text: 'list files' }] },
})

// 2. The assistant emits a tool call — this is what the approval card attaches to.
fire('session/event', session, {
  type: 'assistant/message', seq: 2, time: Date.now(),
  data: {
    message: {
      id: 'a-e2e',
      content: [
        { type: 'text', text: 'Running ls' },
        { type: 'tool-call', id: callId, name: 'bash', arguments: '{"command":"ls"}' },
      ],
    },
  },
})

check(fs.existsSync(transcript), 'transcript projected at the path the app reads')
const lines = fs.existsSync(transcript) ? fs.readFileSync(transcript, 'utf8').trim().split('\n') : []
const toolUse = lines
  .map((l) => JSON.parse(l))
  .flatMap((r) => r.message?.content ?? [])
  .find((b) => b.type === 'tool_use' && b.id === callId)
check(toolUse !== undefined, 'transcript contains the tool_use block')
check(toolUse?.name === 'bash' && toolUse?.input?.command === 'ls', 'tool_use carries the parsed input')

// 3. PreToolUse reaches the app so it loads the transcript into chatItems.
//    In a real session this fires just before the approval is asked; without it
//    the island has no tool call to attach the approval card to.
const exec = { agent, session, name: 'bash', callId, args: { command: 'ls' } }
await fire('tools/pre-execute', exec, () => Promise.resolve('allow'))
await wait(600)

// 4. The approval fires for that same call id.
if (fs.existsSync(LOG)) fs.rmSync(LOG, { force: true })
let delegated = false
const outcome = await fire(
  'approval/request',
  { agent, toolName: 'bash', callId, reason: 'e2e' },
  () => { delegated = true; return Promise.resolve('unavailable') },
)
process.stdout.write(`     approval outcome: ${outcome} (delegated=${delegated})\n`)

await wait(500)
const log = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : ''
check(!/not found in chatItems/.test(log), 'app did not report a missing tool call')

process.stdout.write(failed === 0 ? '\napproval e2e passed\n' : `\n${failed} check(s) failed\n`)
process.exit(failed === 0 ? 0 : 1)
