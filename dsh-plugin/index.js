/**
 * Vibe Notch (DSH) bridge — replaces the Claude Code hook scripts.
 *
 * The macOS app listens on a Unix socket and expects the Claude-Code-hook wire
 * format:
 *
 *   request : { session_id, cwd, event, status, pid?, tty?, tool?, tool_input?,
 *               tool_use_id?, notification_type?, message? }
 *   response: { decision: 'allow' | 'deny' | 'ask', reason? }
 *
 * Only `PermissionRequest` + `status: 'waiting_for_approval'` waits for a
 * response; every other event is fire-and-forget.
 *
 * DSH event mapping (DSH -> app):
 *   session/created             -> SessionStart          (waiting_for_input)
 *   session/disposed            -> SessionEnd            (ended)
 *   agent/status(running)       -> UserPromptSubmit      (processing)
 *   agent/status(idle)          -> Stop                  (waiting_for_input)
 *   tools/pre-execute           -> PreToolUse            (running_tool)
 *   tools/post-execute          -> PostToolUse           (processing)
 *   approval/request            -> PermissionRequest     (waiting_for_approval, interactive)
 *
 * The approval waterfall is the only interactive channel: we claim the request
 * and return 'allowed-once' | 'rejected' | 'cancelled'; on any doubt we call
 * `next()` so DSH's own askers (Web GUI, SDK) still see the question.
 */

import net from 'node:net'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { TranscriptProjector } from './transcript.js'

/** Wire contract version; bump when the app-side status names change. */
const WIRE_VERSION = 1

/** Default socket path — matches the app's `HookSocketServer.socketPath`. */
export const DEFAULT_SOCKET_PATH = '/tmp/claude-island.sock'
/** Default directory for the bridge's own log; never inside the workspace. */
const LOG_DIR = path.join(os.homedir(), 'Library', 'Logs', 'VibeNotchDSH')

/** How long a fire-and-forget event may spend connecting before it is dropped. */
const CONNECT_TIMEOUT_MS = 300
/** How long an approval waits for the app to answer before DSH's askers take over. */
const APPROVAL_TIMEOUT_MS = 120_000
/** Approval asks are cancelled when the caller's signal fires. */

let logEnabled = true

function log(message) {
  if (!logEnabled) return
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true })
    const file = path.join(LOG_DIR, 'bridge.log')
    const info = fs.existsSync(file) ? fs.statSync(file) : null
    if (info && info.size > 1024 * 1024) fs.rmSync(file, { force: true })
    fs.appendFileSync(file, `${new Date().toISOString()} ${message}\n`)
  } catch {
    // Logging must never break the harness.
  }
}

/**
 * Serialize one frame as newline-delimited JSON. The app reads until it sees a
 * complete JSON object, so a trailing newline keeps framing unambiguous.
 */
function encodeFrame(frame) {
  return JSON.stringify(frame) + '\n'
}

/**
 * Send one fire-and-forget frame. Resolves once the socket is closed; a
 * missing app, a refused connection, or a timeout is silently ignored — the
 * island is a notification surface and must never block agent progress.
 */
function sendOnce(socketPath, frame) {
  return new Promise((resolve) => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      resolve()
    }
    let socket
    try {
      socket = net.createConnection({ path: socketPath })
    } catch {
      finish()
      return
    }
    const timer = setTimeout(() => {
      socket.destroy()
      finish()
    }, CONNECT_TIMEOUT_MS)
    socket.on('connect', () => {
      socket.end(encodeFrame(frame), finish)
    })
    socket.on('error', () => {
      clearTimeout(timer)
      socket.destroy()
      finish()
    })
    socket.on('close', () => {
      clearTimeout(timer)
      finish()
    })
  })
}

/**
 * Send one interactive frame and wait for the app's decision.
 * @returns the parsed decision, or `undefined` when the app is unreachable,
 *   silent past the timeout, or the caller aborted.
 */
function requestDecision(socketPath, frame, signal) {
  return new Promise((resolve) => {
    let settled = false
    let buffer = ''
    const finish = (value) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      try {
        socket.destroy()
      } catch {
        // already closed
      }
      resolve(value)
    }
    const onAbort = () => finish(undefined)

    let socket
    try {
      socket = net.createConnection({ path: socketPath })
    } catch {
      resolve(undefined)
      return
    }

    const timer = setTimeout(() => {
      log(`approval timeout after ${APPROVAL_TIMEOUT_MS}ms`)
      finish(undefined)
    }, APPROVAL_TIMEOUT_MS)

    if (signal) {
      if (signal.aborted) {
        finish(undefined)
        return
      }
      signal.addEventListener('abort', onAbort, { once: true })
    }

    socket.setEncoding('utf8')
    socket.on('connect', () => {
      socket.write(encodeFrame(frame))
    })
    socket.on('data', (chunk) => {
      buffer += chunk
      const newline = buffer.indexOf('\n')
      const raw = newline >= 0 ? buffer.slice(0, newline) : buffer
      if (raw.trim().length === 0) return
      try {
        finish(JSON.parse(raw))
      } catch {
        // Keep waiting for a complete frame.
      }
    })
    socket.on('error', () => finish(undefined))
    socket.on('close', () => finish(undefined))
  })
}

/** Resolve the session id a scoped payload refers to. */
function sessionIdOf(scope, payload) {
  const candidates = [payload?.agent, payload?.session, payload]
  for (const candidate of candidates) {
    const id = candidate?.session?.id ?? candidate?.sessionId ?? candidate?.id
    if (typeof id === 'string' && id.length > 0) return id
  }
  const scopeId = scope?.agent?.session?.id ?? scope?.session?.id
  return typeof scopeId === 'string' && scopeId.length > 0 ? scopeId : undefined
}

/** Read the working directory for a session, tolerating a missing service. */
function cwdOf(ctx, agent, session) {
  try {
    const directory = ctx.workingDirectory
    if (directory && session) {
      const value = directory.get(session)
      if (typeof value === 'string' && value.length > 0) return value
    }
  } catch {
    // fall through to the header
  }
  try {
    const fromHeader = agent?.session?.header?.cwd ?? session?.header?.cwd
    if (typeof fromHeader === 'string' && fromHeader.length > 0) return fromHeader
  } catch {
    // ignore
  }
  return process.cwd()
}

/** Flatten a tool argument object into the app's `tool_input` shape. */
function toolInputOf(exec) {
  const args = exec?.args ?? exec?.input ?? exec?.call?.args
  if (args === undefined || args === null) return {}
  if (typeof args === 'object' && !Array.isArray(args)) return args
  return { value: args }
}

/** Best-effort tool name from an execution record. */
function toolNameOf(exec) {
  return exec?.name ?? exec?.toolName ?? exec?.call?.name ?? exec?.tool?.name ?? 'unknown'
}

/** Best-effort tool-call id, used by the app to correlate approvals. */
function callIdOf(exec) {
  const id = exec?.callId ?? exec?.call?.id ?? exec?.id
  return typeof id === 'string' && id.length > 0 ? id : undefined
}

/** Narrow an arbitrary thrown value to a readable message. */
function messageOf(error) {
  if (error === undefined || error === null) return undefined
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

export const name = 'vibenotch-dsh'
export const inject = []

/**
 * @param ctx - host context.
 * @param config - resolved plugin config.
 */
export function apply(ctx, config = {}) {
  const socketPath = typeof config.socketPath === 'string' && config.socketPath.length > 0
    ? config.socketPath
    : DEFAULT_SOCKET_PATH
  const approvalTimeoutMs = Number.isFinite(config.approvalTimeoutMs)
    ? Math.max(1_000, config.approvalTimeoutMs)
    : APPROVAL_TIMEOUT_MS
  const interactive = config.interactive !== false
  const verbose = config.verbose === true
  logEnabled = config.log !== false

  log(`bridge loaded (wire ${WIRE_VERSION}, socket ${socketPath}, interactive ${interactive})`)

  /**
   * Emit one frame, swallowing transport failures.
   *
   * `verbose` traces every frame. It is off by default because a busy session
   * produces hundreds of tool events per minute; turn it on when diagnosing
   * "the notch shows nothing" and you need to tell "no events fired" apart from
   * "events fired but the app ignored them".
   */
  const emit = (frame) => {
    const payload = { wire_version: WIRE_VERSION, ...frame }
    if (verbose) {
      log(`emit ${frame.event} session=${String(frame.session_id).slice(0, 8)}${frame.tool ? ` tool=${frame.tool}` : ''}${frame.status ? ` status=${frame.status}` : ''}`)
    }
    sendOnce(socketPath, payload).catch(() => {})
  }

  ctx.on('session/created', (session) => {
    emit({
      session_id: session?.id,
      cwd: cwdOf(ctx, undefined, session),
      event: 'SessionStart',
      status: 'waiting_for_input',
      pid: process.pid,
    })
  })

  // Project DSH's session events into a Claude-shaped transcript so the app can
  // render chat history and attach approval cards to the right tool call. Without
  // this the island receives approvals but has no tool call to hang them on.
  const projector = new TranscriptProjector({ log })

  ctx.on('session/event', (session, event) => {
    const sessionId = session?.id
    if (typeof sessionId !== 'string' || sessionId.length === 0) return

    // A subagent catalog event announces a child session before its events
    // arrive. Recording it lets those events land in the parent's subagent file
    // (projects/<proj>/<parent>/subagents/agent-<child>.jsonl), which is where
    // the app looks for child tool activity.
    if (event?.type === 'subagent/catalog') {
      const childId = event.data?.childId
      if (typeof childId === 'string' && childId.length > 0) {
        projector.registerChild(sessionId, childId, cwdOf(ctx, undefined, session))
      }
    }

    try {
      projector.write(sessionId, cwdOf(ctx, undefined, session), event)
    } catch (error) {
      log(`transcript projection failed: ${String(error)}`)
    }
  })

  // A subagent settling frees its routing entry; its file stays on disk so the
  // island can still show what the child did.
  ctx.on('subagent/end', (info) => {
    const childId = info?.child?.id ?? info?.childId ?? info?.sessionId ?? info?.agent?.session?.id
    if (typeof childId === 'string') projector.unregisterChild(childId)
  })

  ctx.on('session/disposed', (session) => {
    // Keep the transcript: the island may still show the session briefly and
    // the user can revisit it. Only the socket lifetime ends here.
    emit({
      session_id: session?.id,
      cwd: cwdOf(ctx, undefined, session),
      event: 'SessionEnd',
      status: 'ended',
      pid: process.pid,
    })
  })

  // Agent status: `running` means a turn is in flight (the user just submitted),
  // `idle` means the turn closed and the island should show it is waiting.
  ctx.on('agent/status', ({ agent, status }) => {
    const sessionId = sessionIdOf(undefined, { agent })
    if (sessionId === undefined) return
    const running = status === 'running'
    emit({
      session_id: sessionId,
      cwd: cwdOf(ctx, agent),
      event: running ? 'UserPromptSubmit' : 'Stop',
      status: running ? 'processing' : 'waiting_for_input',
      pid: process.pid,
    })
  })

  ctx.on('tools/pre-execute', (exec, next) => {
    const sessionId = sessionIdOf(undefined, exec)
    emit({
      session_id: sessionId,
      cwd: cwdOf(ctx, exec?.agent),
      event: 'PreToolUse',
      status: 'running_tool',
      tool: toolNameOf(exec),
      tool_input: toolInputOf(exec),
      tool_use_id: callIdOf(exec),
      pid: process.pid,
    })
    return next()
  })

  ctx.on('tools/post-execute', (exec, result, next) => {
    const sessionId = sessionIdOf(undefined, exec)
    const failed = result?.ok === false
    emit({
      session_id: sessionId,
      cwd: cwdOf(ctx, exec?.agent),
      event: failed ? 'PostToolUseFailure' : 'PostToolUse',
      status: 'processing',
      tool: toolNameOf(exec),
      tool_input: toolInputOf(exec),
      tool_use_id: callIdOf(exec),
      message: failed ? messageOf(result?.error) : undefined,
      pid: process.pid,
    })
    return next()
  })

  if (!interactive) return

  // The approval waterfall: claim the request, ask the island, map its answer
  // back onto DSH's closed outcome vocabulary. Anything we cannot interpret
  // falls through to DSH's own askers.
  ctx.on('approval/request', async (request, next) => {
    const agent = request?.agent
    const sessionId = sessionIdOf(undefined, { agent })
    const callId = request?.callId
    if (sessionId === undefined || callId === undefined) return next()

    const frame = {
      session_id: sessionId,
      cwd: cwdOf(ctx, agent),
      event: 'PermissionRequest',
      status: 'waiting_for_approval',
      tool: request.toolName,
      tool_input: request.args ?? request.toolInput ?? {},
      tool_use_id: String(callId),
      notification_type: 'permission_prompt',
      message: request.reason,
      pid: process.pid,
    }

    const timeout = new AbortController()
    const timer = setTimeout(() => timeout.abort(), approvalTimeoutMs)
    let answer
    try {
      answer = await requestDecision(socketPath, frame, combineSignals(request.signal, timeout.signal))
    } finally {
      clearTimeout(timer)
    }

    if (answer === undefined || typeof answer !== 'object') {
      log('approval: no island answer, delegating to DSH answerers')
      return next()
    }
    log(`approval: island decided ${String(answer.decision)} for ${String(request.toolName)}`)
    switch (answer.decision) {
      case 'allow':
        return 'allowed-once'
      case 'deny':
        return 'rejected'
      case 'ask':
        return next()
      default:
        return next()
    }
  })
}

/**
 * Merge the caller's cancellation signal with the plugin's own timeout.
 * @returns a signal aborting when either input aborts.
 */
function combineSignals(...signals) {
  const live = signals.filter((signal) => signal !== undefined && signal !== null)
  if (live.length === 0) return undefined
  if (live.length === 1) return live[0]
  const controller = new AbortController()
  for (const signal of live) {
    if (signal.aborted) {
      controller.abort(signal.reason)
      return controller.signal
    }
    signal.addEventListener('abort', () => controller.abort(signal.reason), { once: true })
  }
  return controller.signal
}

export default { name, inject, apply }
