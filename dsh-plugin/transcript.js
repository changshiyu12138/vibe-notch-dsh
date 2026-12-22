/**
 * DSH -> Claude Code session log projector.
 *
 * The Vibe Notch app renders chat history and approval cards by parsing Claude
 * Code transcripts at:
 *
 *   ~/.dsh/vibenotch/projects/<cwd with / and . -> ->/<sessionId>.jsonl
 *
 * Its parser (ConversationParser.swift) is hard-coded to Claude's block
 * vocabulary: `{"type":"assistant","message":{"content":[{"type":"tool_use",
 * "id":…,"name":…,"input":…}]}}` and `{"type":"user","message":{"content":
 * [{"type":"tool_result","tool_use_id":…}]}}`.
 *
 * DSH writes a different, zstd-framed event log. Rather than teach 1100 lines
 * of Swift a second format, this module projects DSH's session events into the
 * Claude shape under Vibe Notch's own data directory. The parser is shared, but
 * no data is mixed into Claude Code's ~/.claude directory.
 *
 * Only the subset the app actually consumes is projected (user text, assistant
 * text, tool calls, tool results, thinking). Everything else is ignored.
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** Home directory used to resolve ~/.dsh/vibenotch. */
const HOME = os.homedir()

/**
 * Root for projected transcripts. The Swift app reads the same variable.
 * Default: ~/.dsh/vibenotch
 */
export function dataDir() {
  const override = process.env.VIBENOTCH_DATA_DIR
  if (!override) return path.join(HOME, '.dsh', 'vibenotch')
  // Match Swift's NSString.expandingTildeInPath so both halves resolve the
  // same override even when it is written as ~/... in a shell profile.
  if (override === '~') return HOME
  if (override.startsWith('~/')) return path.join(HOME, override.slice(2))
  return override
}

/**
 * Claude Code's project-directory escape: every `/` and `.` becomes `-`.
 * Must match ConversationParser's `projectDir` computation exactly.
 */
export function projectDirFor(cwd) {
  return String(cwd).replace(/\//g, '-').replace(/\./g, '-')
}

/** Absolute transcript path for one DSH session. */
export function transcriptPathFor(sessionId, cwd) {
  return path.join(dataDir(), 'projects', projectDirFor(cwd), `${sessionId}.jsonl`)
}

/**
 * Absolute path of a subagent transcript.
 *
 * Claude Code nests child transcripts under the parent session:
 *   projects/<proj>/<parentSessionId>/subagents/agent-<childId>.jsonl
 * which is exactly what ConversationParser.subagentFilePath() looks for. DSH
 * identifies children by their own session id, so the mapping is 1:1.
 */
export function subagentTranscriptPathFor(parentSessionId, childId, cwd) {
  return path.join(
    dataDir(),
    'projects',
    projectDirFor(cwd),
    parentSessionId,
    'subagents',
    `agent-${childId}.jsonl`,
  )
}

/** ISO-8601 with milliseconds, the format the Swift ISO formatter expects. */
function isoTime(ms) {
  const date = Number.isFinite(ms) ? new Date(ms) : new Date()
  return date.toISOString()
}

/** Coerce DSH content parts into the OpenAI/Claude text shape the app reads. */
function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content
    .filter((part) => part?.type === 'text' && typeof part.text === 'string')
    .map((part) => part.text)
    .join('\n')
}

/**
 * Project one DSH session event into zero or more Claude transcript records.
 * @param event - one parsed DSH session event.
 * @returns transcript records ready to append, oldest first.
 */
export function projectEvent(event) {
  const time = isoTime(event?.time)
  const data = event?.data ?? {}

  switch (event?.type) {
    case 'user/message': {
      // Only genuine human input belongs in the transcript; DSH also logs
      // tool-role and steered messages under other event types.
      const source = data.source?.kind
      if (source !== undefined && source !== 'user') return []
      const text = textOf(data.content)
      if (text.length === 0) return []
      return [{
        type: 'user',
        uuid: data.id ?? `user-${event.seq}`,
        timestamp: time,
        cwd: data.cwd,
        message: { role: 'user', content: [{ type: 'text', text }] },
      }]
    }

    case 'assistant/message': {
      const message = data.message ?? {}
      const blocks = []
      for (const part of Array.isArray(message.content) ? message.content : []) {
        switch (part?.type) {
          case 'text':
            if (typeof part.text === 'string' && part.text.length > 0) {
              blocks.push({ type: 'text', text: part.text })
            }
            break
          case 'thinking':
            if (typeof part.thinking === 'string' && part.thinking.length > 0) {
              blocks.push({ type: 'thinking', thinking: part.thinking })
            }
            break
          case 'tool-call': {
            // DSH stores arguments as a JSON string; the app expects an object.
            let input = {}
            try {
              input = typeof part.arguments === 'string' && part.arguments.length > 0
                ? JSON.parse(part.arguments)
                : (part.arguments ?? {})
            } catch {
              input = { raw: part.arguments }
            }
            blocks.push({
              type: 'tool_use',
              id: part.id,
              name: part.name,
              input,
            })
            break
          }
          default:
            break
        }
      }
      if (blocks.length === 0) return []
      return [{
        type: 'assistant',
        uuid: message.id ?? `assistant-${event.seq}`,
        timestamp: time,
        message: { role: 'assistant', content: blocks },
      }]
    }

    case 'tool/result': {
      const message = data.message ?? {}
      const callId = data.toolCallId ?? message.toolCallId
      if (typeof callId !== 'string' || callId.length === 0) return []
      const text = textOf(message.content)
      const isError = message.isError === true
      return [{
        type: 'user',
        uuid: message.id ?? `tool-result-${event.seq}`,
        timestamp: time,
        message: {
          role: 'user',
          content: [{
            type: 'tool_result',
            tool_use_id: callId,
            content: text,
            is_error: isError,
          }],
        },
        toolUseResult: isError ? { stderr: text } : { stdout: text },
      }]
    }

    default:
      return []
  }
}

/**
 * Appends projected records to a session transcript, one JSON object per line.
 *
 * Writes are serialized per transcript so interleaved events cannot corrupt a
 * line. A failed write is logged and dropped: the island is a viewer, and must
 * never throw back into the harness.
 */
export class TranscriptProjector {
  /** @param options.socketlessLog - sink for non-fatal write errors. */
  constructor(options = {}) {
    this.log = options.log ?? (() => {})
    /** @type {Map<string, {fd: number|null}>} */
    this.files = new Map()
    /**
     * childId -> { parentSessionId, cwd }. Populated from subagent/catalog, which
     * is how a child's own session events are routed to the parent's subagent
     * file instead of a top-level transcript.
     * @type {Map<string, {parentSessionId: string, cwd: string}>}
     */
    this.children = new Map()
  }

  /** Remember which parent a child session belongs to. */
  registerChild(parentSessionId, childId, cwd) {
    if (typeof childId !== 'string' || childId.length === 0) return
    this.children.set(childId, { parentSessionId, cwd })
  }

  /** Forget a child once it settles. */
  unregisterChild(childId) {
    this.children.delete(childId)
  }

  /**
   * Resolve the write target for a session id: the parent's subagent file when
   * the id is a known child, else the session's own transcript.
   */
  targetFor(sessionId, cwd) {
    const child = this.children.get(sessionId)
    if (child !== undefined) {
      return subagentTranscriptPathFor(child.parentSessionId, sessionId, child.cwd)
    }
    return transcriptPathFor(sessionId, cwd)
  }

  /**
   * Append projected records for one event.
   * @returns the transcript path written, or undefined when nothing was produced.
   */
  write(sessionId, cwd, event) {
    const records = projectEvent(event)
    if (records.length === 0) return undefined
    const target = this.targetFor(sessionId, cwd)
    try {
      fs.mkdirSync(path.dirname(target), { recursive: true })
      // Append with a single write so concurrent readers never see half a line.
      fs.appendFileSync(target, records.map((record) => JSON.stringify(record)).join('\n') + '\n')
      return target
    } catch (error) {
      this.log(`transcript write failed for ${target}: ${String(error)}`)
      return undefined
    }
  }

  /** Remove a session's transcript (called on session/disposed). */
  remove(sessionId, cwd) {
    try {
      fs.rmSync(transcriptPathFor(sessionId, cwd), { force: true })
    } catch {
      // best effort
    }
  }
}

/**
 * Definitions of a transcript file on disk.
 * @returns true when a transcript already exists for the session.
 */
export function hasTranscript(sessionId, cwd) {
  return fs.existsSync(transcriptPathFor(sessionId, cwd))
}
