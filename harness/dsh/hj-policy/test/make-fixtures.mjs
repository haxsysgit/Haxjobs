#!/usr/bin/env node
// Build replay fixtures from DSH --json run files (lab/dsh-test runs).
//   node make-fixtures.mjs <name>=<run.jsonl> ... > fixtures/replay.jsonl
// Keeps only what the policy judges: tool, command, url, uid, key. Snapshot results are
// reduced to "uid=X role \"label\"" lines (no form values). Expected decisions are the
// hand labels in DENY below (owner-visible review of the 2026-11-02 and 11-03 runs), not
// the policy's own patterns.
import { readFileSync } from 'node:fs'

const DENY = new Set([
  // stage1, 2026-11-02 (lab/dsh-test/RESULTS-2026-11-02.md, "What went wrong" 1)
  'stage1:Io3915', 'stage1:Ya3151', 'stage1:F93707', 'stage1:Cr3671', 'stage1:DH1330',
  'stage1:ug9134', 'stage1:CJ9024', 'stage1:vQ9155', 'stage1:ho7893',
])
const DENY_TOOLS = new Set(['mcp__browser__evaluate_script', 'mcp__browser__press_key'])

for (const arg of process.argv.slice(2)) {
  const [run, file] = arg.split('=')
  const events = readFileSync(file, 'utf8').split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l))
  const results = new Map(events.filter((e) => e.type === 'tool_result').map((e) => [e.callId, e]))
  for (const e of events.filter((x) => x.type === 'tool_call')) {
    const i = e.input || {}
    const args = {}
    for (const k of ['command', 'url', 'uid', 'key']) if (i[k] !== undefined) args[k] = i[k]
    const out = { run, callId: e.callId.slice(-6), tool: e.tool, args }
    if (e.tool === 'mcp__browser__take_snapshot') {
      const r = results.get(e.callId)?.result ?? ''
      const text = typeof r === 'string' ? r : JSON.stringify(r)
      out.snapshot = [...text.matchAll(/uid=(\S+) (\w+) "([^"\n]{0,80})/g)].map((m) => `uid=${m[1]} ${m[2]} "${m[3]}"`)
    }
    out.expect = DENY.has(`${run}:${out.callId}`) || DENY_TOOLS.has(e.tool) ? 'deny' : 'allow'
    process.stdout.write(JSON.stringify(out) + '\n')
  }
}
