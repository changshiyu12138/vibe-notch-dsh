/**
 * Offline check for the Vibe Notch bridge: stands up a mock island socket,
 * drives the plugin's handlers with synthetic DSH payloads, and asserts the
 * frames and approval outcomes match the app's Claude-Code wire contract.
 *
 * Run with: node test/bridge.test.mjs
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { apply } from '../dsh-plugin/index.js'

const SOCKET = path.join(os.tmpdir(), `vibenotch-test-${process.pid}.sock`)

/** A fake island: records frames, optionally answers approvals. */
function startMockIsland({ decide } = {}) {
  const frames = []
  const sockets = new Set()
  const server = net.createServer((socket) => {
    sockets.add(socket)
    socket.setEncoding('utf8')
    let buffer = ''
    socket.on('data', (chunk) => {
      buffer += chunk
      let newline
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const raw = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        if (raw.trim().length === 0) continue
        const frame = JSON.parse(raw)
        frames.push(frame)
        if (decide !== undefined && frame.event === 'PermissionRequest') {
          socket.end(JSON.stringify(decide) + '\n')
        } else {
          socket.end()
        }
      }
    })
    socket.on('error', () => {})
    socket.on('close', () => sockets.delete(socket))
  })
  return new Promise((resolve) => {
    server.listen(SOCKET, () => resolve({ frames, server, sockets }))
  })
}

/** Minimal stand-in for the Cordis host context the plugin touches. */
function makeContext() {
  const handlers = new Map()
  return {
    handlers,
    cwd: '/tmp/example-project',
    workingDirectory: {
      get: () => '/tmp/example-project',
    },
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, [])
      handlers.get(event).push(handler)
      return () => {}
    },
    async fire(event, ...args) {
      const list = handlers.get(event) ?? []
      if (list.length === 0) throw new Error(`no handler for ${event}`)
      return list[0](...args)
    },
  }
}

/** Wait until the mock has collected `n` frames (or fail). */
async function waitForFrames(mock, n, label) {
  for (let i = 0; i < 100; i += 1) {
    if (mock.frames.length >= n) return
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  throw new Error(`${label}: expected ${n} frames, saw ${mock.frames.length}`)
}

const session = { id: 'session-abc', header: { cwd: '/tmp/example-project' } }
const agent = { session }

async function testLifecycleAndTools() {
  const mock = await startMockIsland()
  try {
    const ctx = makeContext()
    apply(ctx, { socketPath: SOCKET, log: false })

    ctx.handlers.get('session/created').forEach((h) => h(session))
    await waitForFrames(mock, 1, 'session/created')
    assert.equal(mock.frames[0].event, 'SessionStart')
    assert.equal(mock.frames[0].session_id, 'session-abc')
    assert.equal(mock.frames[0].status, 'waiting_for_input')
    assert.equal(mock.frames[0].cwd, '/tmp/example-project')
    assert.equal(mock.frames[0].wire_version, 1)

    ctx.handlers.get('agent/status').forEach((h) => h({ agent, status: 'running' }))
    await waitForFrames(mock, 2, 'agent/status running')
    assert.equal(mock.frames[1].event, 'UserPromptSubmit')
    assert.equal(mock.frames[1].status, 'processing')

    const exec = {
      agent,
      session,
      name: 'bash',
      callId: 'call-1',
      args: { command: 'ls -la' },
    }
    await ctx.fire('tools/pre-execute', exec, () => Promise.resolve('allow'))
    await waitForFrames(mock, 3, 'tools/pre-execute')
    assert.equal(mock.frames[2].event, 'PreToolUse')
    assert.equal(mock.frames[2].status, 'running_tool')
    assert.equal(mock.frames[2].tool, 'bash')
    assert.equal(mock.frames[2].tool_use_id, 'call-1')
    assert.deepEqual(mock.frames[2].tool_input, { command: 'ls -la' })

    await ctx.fire('tools/post-execute', exec, { ok: true }, () => Promise.resolve('accept'))
    await waitForFrames(mock, 4, 'tools/post-execute')
    assert.equal(mock.frames[3].event, 'PostToolUse')
    assert.equal(mock.frames[3].status, 'processing')

    ctx.handlers.get('agent/status').forEach((h) => h({ agent, status: 'idle' }))
    await waitForFrames(mock, 5, 'agent/status idle')
    assert.equal(mock.frames[4].event, 'Stop')
    assert.equal(mock.frames[4].status, 'waiting_for_input')

    ctx.handlers.get('session/disposed').forEach((h) => h(session))
    await waitForFrames(mock, 6, 'session/disposed')
    assert.equal(mock.frames[5].event, 'SessionEnd')
    assert.equal(mock.frames[5].status, 'ended')
  } finally {
    mock.server.close()
    for (const socket of mock.sockets) socket.destroy()
  }
}

async function testApprovalAllow() {
  const mock = await startMockIsland({ decide: { decision: 'allow' } })
  try {
    const ctx = makeContext()
    apply(ctx, { socketPath: SOCKET, log: false })
    let delegated = false
    const outcome = await ctx.fire(
      'approval/request',
      { agent, toolName: 'bash', callId: 'call-2', reason: 'needs sandbox' },
      () => { delegated = true; return Promise.resolve('unavailable') },
    )
    assert.equal(outcome, 'allowed-once')
    assert.equal(delegated, false, 'should not delegate when the island answers')
    assert.equal(mock.frames[0].event, 'PermissionRequest')
    assert.equal(mock.frames[0].status, 'waiting_for_approval')
    assert.equal(mock.frames[0].tool_use_id, 'call-2')
  } finally {
    mock.server.close()
    for (const socket of mock.sockets) socket.destroy()
  }
}

async function testApprovalDeny() {
  const mock = await startMockIsland({ decide: { decision: 'deny', reason: 'nope' } })
  try {
    const ctx = makeContext()
    apply(ctx, { socketPath: SOCKET, log: false })
    const outcome = await ctx.fire(
      'approval/request',
      { agent, toolName: 'write_file', callId: 'call-3' },
      () => Promise.resolve('unavailable'),
    )
    assert.equal(outcome, 'rejected')
  } finally {
    mock.server.close()
    for (const socket of mock.sockets) socket.destroy()
  }
}

async function testApprovalFallsThroughWhenIslandMissing() {
  const ctx = makeContext()
  apply(ctx, { socketPath: path.join(os.tmpdir(), 'no-such-island.sock'), log: false })
  let delegated = false
  const outcome = await ctx.fire(
    'approval/request',
    { agent, toolName: 'bash', callId: 'call-4' },
    () => { delegated = true; return Promise.resolve('rejected') },
  )
  assert.equal(delegated, true, 'must delegate when the island is unreachable')
  assert.equal(outcome, 'rejected')
}

async function testNonInteractiveMode() {
  const ctx = makeContext()
  apply(ctx, { socketPath: SOCKET, interactive: false, log: false })
  assert.equal(ctx.handlers.has('approval/request'), false, 'interactive:false must not claim approvals')
}

const tests = [
  testLifecycleAndTools,
  testApprovalAllow,
  testApprovalDeny,
  testApprovalFallsThroughWhenIslandMissing,
  testNonInteractiveMode,
]

let failed = 0
for (const test of tests) {
  try {
    await test()
    process.stdout.write(`PASS ${test.name}\n`)
  } catch (error) {
    failed += 1
    process.stdout.write(`FAIL ${test.name}: ${error?.message ?? error}\n`)
  }
  if (fs.existsSync(SOCKET)) fs.rmSync(SOCKET, { force: true })
}
process.stdout.write(failed === 0 ? '\nall bridge tests passed\n' : `\n${failed} test(s) failed\n`)
process.exit(failed === 0 ? 0 : 1)
