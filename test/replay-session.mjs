/**
 * Replay a real DSH session log through the projector and report what the island
 * would see. This is the check that matters: unit tests use synthetic events,
 * this uses whatever DSH actually wrote to disk.
 *
 * Usage:
 *   node test/replay-session.mjs [path/to/session.v4.jsonl.zstd]
 *
 * Without an argument it picks the most recently modified session log.
 * DSH compresses sessions with zstd, so this shells out to `zstd -dc`; if zstd is
 * unavailable the test skips instead of failing.
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { projectEvent, transcriptPathFor } from '../dsh-plugin/transcript.js'

/** Find the newest session log under ~/.dsh/sessions. */
function newestSessionLog() {
  const root = path.join(os.homedir(), '.dsh', 'sessions')
  if (!fs.existsSync(root)) return undefined
  let best
  let bestTime = -1
  const scan = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) scan(full)
      else if (entry.name.endsWith('.jsonl.zstd')) {
        const time = fs.statSync(full).mtimeMs
        if (time > bestTime) { bestTime = time; best = full }
      }
    }
  }
  scan(root)
  return best
}

/** Decompress a DSH session log to text. */
function readLog(file) {
  try {
    return execFileSync('zstd', ['-dc', file], { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 })
  } catch {
    return undefined
  }
}

const file = process.argv[2] ?? newestSessionLog()
if (file === undefined || !fs.existsSync(file)) {
  process.stdout.write('skip: no DSH session log found\n')
  process.exit(0)
}

const text = readLog(file)
if (text === undefined) {
  process.stdout.write('skip: zstd unavailable or log unreadable\n')
  process.exit(0)
}

const counts = new Map()
const records = []
let sessionId
let cwd

for (const line of text.split('\n')) {
  if (line.trim().length === 0) continue
  let event
  try { event = JSON.parse(line) } catch { continue }
  if (event.type === 'session') { sessionId = event.id; cwd = event.cwd; continue }
  counts.set(event.type, (counts.get(event.type) ?? 0) + 1)
  for (const record of projectEvent(event)) records.push(record)
}

process.stdout.write(`log: ${file}\n`)
process.stdout.write(`session: ${sessionId}\ncwd: ${cwd}\n\n`)
process.stdout.write('DSH event types seen:\n')
for (const [type, n] of [...counts].sort((a, b) => b[1] - a[1])) {
  process.stdout.write(`  ${String(n).padStart(4)}  ${type}\n`)
}

const byType = records.reduce((acc, r) => { acc[r.type] = (acc[r.type] ?? 0) + 1; return acc }, {})
process.stdout.write(`\nprojected transcript records: ${records.length}\n`)
for (const [type, n] of Object.entries(byType)) process.stdout.write(`  ${String(n).padStart(4)}  ${type}\n`)

const toolUses = records.flatMap((r) => (r.message?.content ?? []).filter((b) => b.type === 'tool_use'))
const toolResults = records.flatMap((r) => (r.message?.content ?? []).filter((b) => b.type === 'tool_result'))
process.stdout.write(`\ntool_use: ${toolUses.length}   tool_result: ${toolResults.length}\n`)

// The app attaches an approval card by matching tool_use ids, so a tool call
// without a matching tool_use block is exactly the bug we set out to fix.
const resultIds = new Set(toolResults.map((b) => b.tool_use_id))
const unmatched = toolUses.filter((b) => !resultIds.has(b.id))
process.stdout.write(`tool_use without a result (still running / interrupted): ${unmatched.length}\n`)

if (sessionId !== undefined && cwd !== undefined) {
  process.stdout.write(`\nwould write to: ${transcriptPathFor(sessionId, cwd)}\n`)
}

const ok = records.length > 0 && toolUses.length > 0
process.stdout.write(ok ? '\nreplay OK: the island would see messages and tool calls\n'
  : '\nreplay FAILED: no tool calls projected\n')
process.exit(ok ? 0 : 1)
