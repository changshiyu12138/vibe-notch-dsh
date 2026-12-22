/**
 * Transcript projection tests: DSH session events -> Claude Code transcript.
 *
 * Verifies the exact shapes ConversationParser.swift consumes, so the island can
 * render history and attach approval cards to real tool calls.
 *
 * Run with: node test/transcript.test.mjs
 */

import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  dataDir,
  projectDirFor,
  projectEvent,
  transcriptPathFor,
  subagentTranscriptPathFor,
  TranscriptProjector,
} from '../dsh-plugin/transcript.js'

let failed = 0
const test = (name, fn) => {
  try {
    fn()
    process.stdout.write(`PASS ${name}\n`)
  } catch (error) {
    failed += 1
    process.stdout.write(`FAIL ${name}: ${error?.message ?? error}\n`)
  }
}

test('projectDir escapes slashes and dots like ConversationParser', () => {
  // ConversationParser: cwd.replacingOccurrences(of: "/", with: "-")
  //                           .replacingOccurrences(of: ".", with: "-")
  assert.equal(
    projectDirFor('/Users/csy/Documents/deepseek-harness/default-workspace'),
    '-Users-csy-Documents-deepseek-harness-default-workspace',
  )
  assert.equal(projectDirFor('/a.b/c'), '-a-b-c')
})

test('transcriptPathFor targets ~/.dsh/vibenotch/projects/<escaped>/<id>.jsonl', () => {
  const p = transcriptPathFor('session-abc', '/Users/csy/proj')
  assert.equal(p, path.join(dataDir(), 'projects', '-Users-csy-proj', 'session-abc.jsonl'))
  assert.ok(!p.includes('/.claude/'), `must not write into Claude Code data: ${p}`)
})

test('Swift and JavaScript share the same data-root contract', () => {
  const swift = fs.readFileSync(
    new URL('../ClaudeIsland/Core/VibeNotchPaths.swift', import.meta.url),
    'utf8',
  )
  assert.ok(swift.includes('VIBENOTCH_DATA_DIR'), 'Swift must honour the shared override')
  assert.ok(swift.includes('.dsh/vibenotch'), 'Swift must default to the DSH-owned directory')
  assert.ok(!swift.includes('.claude'), 'Swift must not fall back to Claude Code data')
})

test('dataDir expands a leading tilde like the Swift app', () => {
  const previous = process.env.VIBENOTCH_DATA_DIR
  process.env.VIBENOTCH_DATA_DIR = '~/vibenotch-test'
  try {
    assert.equal(dataDir(), path.join(os.homedir(), 'vibenotch-test'))
  } finally {
    if (previous === undefined) delete process.env.VIBENOTCH_DATA_DIR
    else process.env.VIBENOTCH_DATA_DIR = previous
  }
})

test('user/message projects to a user record with a text block', () => {
  const records = projectEvent({
    type: 'user/message',
    seq: 10,
    time: 1797664689609,
    data: {
      id: 'msg-1',
      source: { kind: 'user' },
      content: [{ type: 'text', text: 'hello world' }],
    },
  })
  assert.equal(records.length, 1)
  const r = records[0]
  assert.equal(r.type, 'user')
  assert.equal(r.uuid, 'msg-1')
  assert.match(r.timestamp, /^\d{4}-\d{2}-\d{2}T/)
  assert.deepEqual(r.message.content, [{ type: 'text', text: 'hello world' }])
})

test('user/message with a non-user source is ignored', () => {
  const records = projectEvent({
    type: 'user/message',
    data: { source: { kind: 'system' }, content: [{ type: 'text', text: 'x' }] },
  })
  assert.equal(records.length, 0)
})

test('assistant/message maps tool-call arguments (a JSON string) to an object', () => {
  // This is the shape that makes approval cards work: the app keys cards by
  // tool_use id, and DSH stores arguments as a JSON *string*.
  const records = projectEvent({
    type: 'assistant/message',
    seq: 20,
    time: 1797664694177,
    data: {
      message: {
        id: 'asst-1',
        content: [
          { type: 'text', text: 'running a command' },
          {
            type: 'tool-call',
            id: 'call_00_abc',
            name: 'bash',
            arguments: '{"command":"ls -la"}',
          },
        ],
      },
    },
  })
  assert.equal(records.length, 1)
  const r = records[0]
  assert.equal(r.type, 'assistant')
  const toolUse = r.message.content.find((b) => b.type === 'tool_use')
  assert.ok(toolUse, 'expected a tool_use block')
  assert.equal(toolUse.id, 'call_00_abc')
  assert.equal(toolUse.name, 'bash')
  assert.deepEqual(toolUse.input, { command: 'ls -la' })
})

test('assistant/message keeps thinking blocks', () => {
  const records = projectEvent({
    type: 'assistant/message',
    data: { message: { content: [{ type: 'thinking', thinking: 'pondering' }] } },
  })
  assert.equal(records[0].message.content[0].type, 'thinking')
})

test('tool/result projects to tool_result with stdout', () => {
  const records = projectEvent({
    type: 'tool/result',
    seq: 22,
    time: 1797664695904,
    data: {
      toolCallId: 'call_00_abc',
      message: {
        id: 'tool-1',
        role: 'tool',
        toolCallId: 'call_00_abc',
        content: [{ type: 'text', text: 'file1\nfile2' }],
        isError: false,
      },
    },
  })
  assert.equal(records.length, 1)
  const r = records[0]
  assert.equal(r.type, 'user')
  const block = r.message.content[0]
  assert.equal(block.type, 'tool_result')
  assert.equal(block.tool_use_id, 'call_00_abc')
  assert.equal(block.content, 'file1\nfile2')
  assert.equal(block.is_error, false)
  assert.deepEqual(r.toolUseResult, { stdout: 'file1\nfile2' })
})

test('tool/result marks errors', () => {
  const records = projectEvent({
    type: 'tool/result',
    data: {
      toolCallId: 'call_x',
      message: { content: [{ type: 'text', text: 'boom' }], isError: true },
    },
  })
  assert.equal(records[0].message.content[0].is_error, true)
  assert.deepEqual(records[0].toolUseResult, { stderr: 'boom' })
})

test('irrelevant events project to nothing', () => {
  for (const type of ['permission/preset', 'step/start', 'job/registered', 'turn/start', 'approval/asked']) {
    assert.equal(projectEvent({ type, data: {} }).length, 0, type)
  }
})

test('projector appends newline-delimited JSON that round-trips', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibenotch-projector-'))
  const previous = process.env.VIBENOTCH_DATA_DIR
  process.env.VIBENOTCH_DATA_DIR = tmp
  try {
    const projector = new TranscriptProjector({ log: () => {} })
    const cwd = '/Users/csy/proj'
    projector.write('sess-1', cwd, {
      type: 'user/message', seq: 1, time: 1,
      data: { id: 'u1', source: { kind: 'user' }, content: [{ type: 'text', text: 'hi' }] },
    })
    projector.write('sess-1', cwd, {
      type: 'assistant/message', seq: 2, time: 2,
      data: { message: { id: 'a1', content: [{ type: 'text', text: 'yo' }] } },
    })

    const file = transcriptPathFor('sess-1', cwd)
    assert.ok(fs.existsSync(file), 'transcript should exist')
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n')
    assert.equal(lines.length, 2)
    assert.equal(JSON.parse(lines[0]).type, 'user')
    assert.equal(JSON.parse(lines[1]).type, 'assistant')

    projector.remove('sess-1', cwd)
    assert.equal(fs.existsSync(file), false, 'remove deletes the transcript')
  } finally {
    if (previous === undefined) delete process.env.VIBENOTCH_DATA_DIR
    else process.env.VIBENOTCH_DATA_DIR = previous
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('subagentTranscriptPathFor nests under the parent session', () => {
  const p = subagentTranscriptPathFor('parent-1', 'child-9', '/Users/csy/proj')
  assert.ok(p.endsWith('/projects/-Users-csy-proj/parent-1/subagents/agent-child-9.jsonl'), p)
})

test('a registered child writes to the parent subagent file', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vibenotch-child-'))
  const previous = process.env.VIBENOTCH_DATA_DIR
  process.env.VIBENOTCH_DATA_DIR = tmp
  try {
    const projector = new TranscriptProjector({ log: () => {} })
    const cwd = '/Users/csy/proj'
    projector.registerChild('parent-1', 'child-9', cwd)
    const written = projector.write('child-9', cwd, {
      type: 'assistant/message', seq: 3, time: 3,
      data: { message: { id: 'c1', content: [
        { type: 'tool-call', id: 'call_child', name: 'grep', arguments: '{"pattern":"x"}' },
      ] } },
    })
    assert.equal(written, subagentTranscriptPathFor('parent-1', 'child-9', cwd))
    assert.ok(fs.existsSync(written), 'subagent transcript should exist')
    const rec = JSON.parse(fs.readFileSync(written, 'utf8').trim())
    assert.equal(rec.message.content[0].type, 'tool_use')

    // After the child settles it routes like an ordinary session again.
    projector.unregisterChild('child-9')
    const after = projector.write('child-9', cwd, {
      type: 'assistant/message', seq: 4, time: 4,
      data: { message: { id: 'c2', content: [{ type: 'text', text: 'done' }] } },
    })
    assert.equal(after, transcriptPathFor('child-9', cwd))
  } finally {
    if (previous === undefined) delete process.env.VIBENOTCH_DATA_DIR
    else process.env.VIBENOTCH_DATA_DIR = previous
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

process.stdout.write(failed === 0 ? '\nall transcript tests passed\n' : `\n${failed} test(s) failed\n`)
process.exit(failed === 0 ? 0 : 1)
