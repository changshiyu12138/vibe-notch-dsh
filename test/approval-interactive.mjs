/**
 * Interactive approval check — drives a real approval through the island.
 *
 * This is the only test that proves the full round trip, which cannot be done
 * head-lessly: the card must render in the notch and someone (or the CUA
 * automation) must press Allow/Deny.
 *
 * Usage:
 *   1. Launch Vibe Notch.app
 *   2. node test/approval-interactive.mjs
 *   3. When "WAITING_FOR_APPROVAL" appears, click Allow or Deny in the notch.
 *      The script prints the outcome DSH received.
 *
 * A wrong outcome means the round trip is broken; "no answer" means the app
 * never replied and the request was delegated back to DSH.
 */

import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { apply, DEFAULT_SOCKET_PATH } from '../dsh-plugin/index.js'
import { transcriptPathFor } from '../dsh-plugin/transcript.js'

const SOCKET = process.env.VIBENOTCH_SOCKET ?? DEFAULT_SOCKET_PATH
const TIMEOUT_MS = Number(process.env.APPROVAL_WAIT_MS ?? 120_000)

function socketAlive() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ path: SOCKET })
    socket.on('connect', () => { socket.destroy(); resolve(true) })
    socket.on('error', () => resolve(false))
    setTimeout(() => { socket.destroy(); resolve(false) }, 1000)
  })
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

if (!(await socketAlive())) {
  process.stdout.write(`FAIL no listener on ${SOCKET} — is Vibe Notch.app running?\n`)
  process.exit(1)
}

const cwd = '/tmp/vibenotch-approval'
const sessionId = `approval-${Date.now()}`
const callId = `call_${Date.now()}`
fs.rmSync(transcriptPathFor(sessionId, cwd), { force: true })

const handlers = new Map()
const ctx = {
  workingDirectory: { get: () => cwd },
  on(event, handler) {
    if (!handlers.has(event)) handlers.set(event, [])
    handlers.get(event).push(handler)
  },
}
const fire = (event, ...args) => (handlers.get(event) ?? [])[0](...args)

apply(ctx, { socketPath: SOCKET, approvalTimeoutMs: TIMEOUT_MS, log: true })

// `agent` must expose `.session`; that is what sessionIdOf reads.
const session = { id: sessionId, header: { cwd } }
const agent = { session }

fire('session/created', session)
await wait(300)
fire('session/event', session, {
  type: 'user/message', seq: 1, time: Date.now(),
  data: { id: `u-${sessionId}`, source: { kind: 'user' }, content: [{ type: 'text', text: '列出当前目录' }] },
})
fire('session/event', session, {
  type: 'assistant/message', seq: 2, time: Date.now(),
  data: { message: { id: `a-${sessionId}`, content: [
    { type: 'text', text: '执行 ls' },
    { type: 'tool-call', id: callId, name: 'bash', arguments: '{"command":"ls -la"}' },
  ] } },
})
await wait(400)
await fire('tools/pre-execute', { agent, session, name: 'bash', callId, args: { command: 'ls -la' } },
  () => Promise.resolve('allow'))
await wait(1000)

process.stdout.write('\n>>> WAITING_FOR_APPROVAL — click Allow or Deny in the notch\n\n')
let delegated = false
const outcome = await fire(
  'approval/request',
  { agent, toolName: 'bash', callId, reason: '需要读取当前目录' },
  () => { delegated = true; return Promise.resolve('unavailable') },
)

process.stdout.write(`outcome: ${outcome}${delegated ? ' (delegated — the app did not answer)' : ''}\n`)
const ok = outcome === 'allowed-once' || outcome === 'rejected'
process.stdout.write(ok
  ? 'PASS approval round trip works\n'
  : 'FAIL no answer from the island (card not rendered, or nobody clicked)\n')
process.exit(ok ? 0 : 1)
