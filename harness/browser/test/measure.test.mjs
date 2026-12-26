// Plan 009 slice 8, item 2 (owner, 2026-11-14: "i still need actual proof that using the extension is better
// than the other alternatives"). The comparison is measured from the logs, not judged: one run is one agent
// filling one form through one route, between two times, and the measure is what its log says.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { measureRun, routeOf, table } from '../compare/measure.mjs'

const dir = () => mkdtempSync(join(tmpdir(), 'hj-measure-'))
const lines = (rows) => rows.map((r) => JSON.stringify(r)).join('\n') + '\n'

// Claude Code's activity log: second precision, PostToolUse or PostToolUseFailure, no duration per call.
const CLAUDE = [
  { ts: '2026-11-14T10:00:00Z', session: 's1', event: 'PostToolUse', tool: 'Bash', ok: true, input: {} },
  { ts: '2026-11-14T10:00:05Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hax-browser__new_page', ok: true, input: { url: 'https://x.test/apply' } },
  { ts: '2026-11-14T10:00:09Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hax-browser__take_snapshot', ok: true, input: {} },
  { ts: '2026-11-14T10:00:20Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hax-browser__fill_form', ok: true, input: { elements: [1, 2, 3] } },
  { ts: '2026-11-14T10:00:30Z', session: 's1', event: 'PostToolUseFailure', tool: 'mcp__hax-browser__upload_file', ok: false, input: { uid: '9' } },
  { ts: '2026-11-14T10:00:40Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hax-browser__upload_file', ok: true, input: { uid: '9' } },
  { ts: '2026-11-14T10:01:35Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hax-browser__take_snapshot', ok: true, input: {} },
  { ts: '2026-11-14T10:01:50Z', session: 's1', event: 'PostToolUse', tool: 'mcp__hj__fill_record', ok: true, input: {} },
  { ts: '2026-11-14T10:05:00Z', session: 's2', event: 'PostToolUse', tool: 'mcp__hax-browser__click', ok: true, input: {} },
]

// Hax's log: millisecond precision, with the time each call took and the policy decision.
const HAX = [
  { ts: '2026-11-14T11:00:00.000Z', session: 'h1', tool: 'mcp__browser__new_page', decision: 'allow', ok: true, ms: 400 },
  { ts: '2026-11-14T11:00:03.500Z', session: 'h1', tool: 'mcp__browser__fill', decision: 'allow', ok: true, ms: 5100 },
  { ts: '2026-11-14T11:00:10.000Z', session: 'h1', tool: 'mcp__browser__click', decision: 'deny', ok: false, ms: 1 },
  { ts: '2026-11-14T11:00:40.000Z', session: 'h1', tool: 'mcp__browser__take_snapshot', decision: 'allow', ok: true, ms: 900 },
]

test('a run is measured between its two times: calls, browser calls, failures, retries and elapsed time', () => {
  const d = dir()
  try {
    const log = join(d, 'a.jsonl'); writeFileSync(log, lines(CLAUDE))
    const m = measureRun({ log, session: 's1', from: '2026-11-14T10:00:05Z', to: '2026-11-14T10:01:35Z' })
    assert.equal(m.elapsed_s, 90)
    assert.equal(m.calls, 6, 'only calls inside the window and the session')
    assert.equal(m.browser_calls, 6)
    assert.equal(m.failures, 1)
    assert.equal(m.retries, 1, 'the same tool with the same input straight after a failure is a retry')
    assert.equal(m.route, 'extension')
    assert.equal(m.tool_ms, null, "Claude Code's log has no duration per call")
    assert.deepEqual(m.by_tool['mcp__hax-browser__take_snapshot'], 2)
  } finally { rmSync(d, { recursive: true, force: true }) }
})

test("Hax's log gives tool time and refusals; the slowest calls are named", () => {
  const d = dir()
  try {
    const log = join(d, 'h.jsonl'); writeFileSync(log, lines(HAX))
    const m = measureRun({ log, session: 'h1', route: 'harness' })
    assert.equal(m.elapsed_s, 40)
    assert.equal(m.calls, 4)
    assert.equal(m.refused, 1)
    assert.equal(m.tool_ms, 6401)
    assert.equal(m.slowest[0].tool, 'mcp__browser__fill')
    assert.equal(m.slowest[0].ms, 5100)
    assert.equal(m.route, 'harness', 'mcp__browser__ is ambiguous (harness or extension), so the run names it')
  } finally { rmSync(d, { recursive: true, force: true }) }
})

test('the route is read from the tool names where they are unambiguous', () => {
  assert.equal(routeOf(['mcp__hax-browser__click']), 'extension')
  assert.equal(routeOf(['mcp__claude-in-chrome__computer', 'Bash']), 'claude-in-chrome')
  assert.equal(routeOf(['mcp__browser__click']), null)
  assert.throws(() => measureRun({ log: join(tmpdir(), 'nope-does-not-exist.jsonl') }), /no log/)
})

test("an extension run takes the browser's own time from the helper log, so agent thinking and browser time are apart", () => {
  const d = dir()
  try {
    const log = join(d, 'a.jsonl'); writeFileSync(log, lines(CLAUDE))
    const host = join(d, 'host.jsonl')
    writeFileSync(host, lines([
      { ts: '2026-11-14T10:00:05.100Z', browser: 'chrome', kind: 'done', cmd: 'newPage', ms: 144, ok: true },
      { ts: '2026-11-14T10:00:20.100Z', browser: 'chrome', kind: 'done', cmd: 'click', ms: 279, ok: true },
      { ts: '2026-11-14T10:00:21.100Z', browser: 'chrome', kind: 'done', cmd: 'click', ms: 120, ok: true },
      { ts: '2026-11-14T10:00:22.100Z', browser: 'chrome', kind: 'cmd', cmd: 'click' },
      { ts: '2026-11-14T10:09:00.000Z', browser: 'chrome', kind: 'done', cmd: 'click', ms: 9000, ok: true },
      { ts: '2026-11-14T10:00:30.000Z', browser: 'edge', kind: 'done', cmd: 'click', ms: 7000, ok: true },
    ]))
    const m = measureRun({ log, host, session: 's1', from: '2026-11-14T10:00:05Z', to: '2026-11-14T10:01:35Z' })
    assert.equal(m.tool_ms, 543, 'only Chrome commands inside the window count')
    assert.deepEqual(m.slowest_cmd, { cmd: 'click', ms: 279 })
  } finally { rmSync(d, { recursive: true, force: true }) }
})

test('the table puts runs side by side, one row per run, with the observed columns', () => {
  const t = table([
    { form: 'exampleco18', agent: 'claude-code', route: 'extension', elapsed_s: 90, calls: 6, browser_calls: 6, failures: 1, retries: 1, tool_ms: null, fields_right: '9/9', upload: 'yes' },
    { form: 'exampleco18', agent: 'claude-code', route: 'claude-in-chrome', elapsed_s: 200, calls: 30, browser_calls: 28, failures: 0, retries: 0, tool_ms: null, fields_right: '9/9', upload: 'no' },
  ])
  const rows = t.trim().split('\n')
  assert.match(rows[0], /^\| Form \| Agent \| Route \| Time \| Calls/)
  assert.equal(rows.length, 4)
  assert.match(rows[2], /\| exampleco18 \| claude-code \| extension \| 1m 30s \| 6 \|/)
  assert.match(rows[3], /\| claude-in-chrome \| 3m 20s \| 30 \|/)
})
