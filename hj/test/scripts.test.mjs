// Plan 012.6: knowing what each script was (owner, 2026-11-22: "making script is fine, but we need to know if its one
// off scripts or script for navigating sites"). Written before the code. Nothing is refused; every script is sorted.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { classify, scriptsReport, asScriptsText } from '../lib/scripts.mjs'

const bash = (command) => ({ tool: 'Bash', input: { command } })

test('page scripts and batches are site work', () => {
  assert.equal(classify({ tool: 'mcp__claude-in-chrome__javascript_tool', input: {} }).kind, 'page_script')
  assert.equal(classify({ tool: 'mcp__hax-browser__evaluate_script', input: {} }).kind, 'page_script')
  assert.equal(classify({ tool: 'mcp__browser__evaluate_script', input: '{"function":"() => 1"}' }).kind, 'page_script')
  assert.equal(classify({ tool: 'mcp__claude-in-chrome__browser_batch', input: {} }).kind, 'batch')
  assert.equal(classify({ tool: 'mcp__browser__batch', input: {} }).kind, 'batch')
})

test('an inline script that writes a campaign file is a one-off edit, named with the files and the command that covers them', () => {
  const r = classify(bash(`python3 - <<'EOF'\nimport json\np='campaign/sites/employers.json'; d=json.load(open(p))\nopen(p,'w').write(json.dumps(d))\nEOF`))
  assert.equal(r.kind, 'one_off_edit')
  assert.deepEqual(r.files, ['campaign/sites/employers.json'])
  assert.equal(r.covered_by, 'hj site set')
  assert.equal(classify(bash(`cat >> worklog/2026-11-20.md <<'EOF'\n## entry\nEOF`)).covered_by, 'hj log')
  assert.equal(classify(bash(`python3 - <<'EOF'\np='Ada_Answer_Bank.json'\nopen(p,'w').write('x')\nEOF`)).covered_by, 'hj bank add or hj bank set')
  assert.equal(classify(bash(`sed -i 's/a/b/' model/experience/example-role.json`)).kind, 'one_off_edit')
})

test('an inline script that changes code is a code edit, and one that only reads is a one-off read', () => {
  assert.equal(classify(bash(`python3 - <<'EOF'\np='hj/lib/next.mjs'; s=open(p).read()\nopen(p,'w').write(s)\nEOF`)).kind, 'code_edit')
  assert.equal(classify(bash(`node -e "const t=require('./campaign/timeline.jsonl'); console.log(t.length)"`)).kind, 'one_off_read')
  assert.equal(classify(bash(`python3 -c "import json; print(len(json.load(open('campaign/sites/employers.json'))))"`)).kind, 'one_off_read')
})

test('commands and plain shell are not scripts', () => {
  assert.equal(classify(bash('node hj/bin/hj.mjs next')).kind, 'command')
  assert.equal(classify(bash('node campaign/bin/watch.mjs --only jobs.example-site-5.test 2>&1 | tail -40')).kind, 'command')
  assert.equal(classify(bash('git status --short')).kind, 'shell')
  assert.equal(classify(bash(`python3 - <<'EOF'\nopen('/tmp/p.patch','w').write(d)\nEOF\ngit apply --cached /tmp/p.patch && git commit -q -m x campaign/person-rules.md`)).kind, 'shell')
  assert.equal(classify({ tool: 'Read', input: {} }), null)
  assert.equal(classify({ tool: 'run_code', input: 'Read the brief' }).kind, 'tool_code')
})

test('the report reads both logs for a day and counts by kind, with the one-off edits listed', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-scripts-'))
  try {
    writePerson(root)
    mkdirSync(join(root, 'logs', 'activity'), { recursive: true })
    mkdirSync(join(root, 'logs', 'hax'), { recursive: true })
    const a = [
      { ts: '2026-11-22T10:00:00Z', session: 'cc1', event: 'PostToolUse', tool: 'Bash', tool_use_id: 't1', input: { description: 'Record two employers', command: `python3 - <<'EOF'\nopen('campaign/sites/employers.json','w').write('x')\nEOF` } },
      { ts: '2026-11-22T10:01:00Z', session: 'cc1', event: 'PostToolUse', tool: 'mcp__claude-in-chrome__javascript_tool', tool_use_id: 't2', input: {} },
      { ts: '2026-11-22T10:02:00Z', session: 'cc1', event: 'PostToolUse', tool: 'Bash', tool_use_id: 't3', input: { command: 'node hj/bin/hj.mjs brief' } },
    ]
    writeFileSync(join(root, 'logs', 'activity', '2026-11-22.jsonl'), a.map((x) => JSON.stringify(x)).join('\n') + '\n')
    const h = [{ ts: '2026-11-22T11:00:00Z', session: 'session-hax1', tool: 'mcp__browser__evaluate_script', input: '{}' }, { ts: '2026-11-22T11:01:00Z', session: 'session-hax1', tool: 'run_code', input: 'Read the brief' }]
    writeFileSync(join(root, 'logs', 'hax', '2026-11-22.jsonl'), h.map((x) => JSON.stringify(x)).join('\n') + '\n')
    const r = scriptsReport(root, { date: '2026-11-22' })
    assert.deepEqual(r.by_kind, { one_off_edit: 1, page_script: 2, command: 1, tool_code: 1 })
    assert.equal(r.one_off_edits.length, 1)
    assert.equal(r.one_off_edits[0].covered_by, 'hj site set')
    assert.match(asScriptsText(r), /one-off edits of campaign files: 1/)
    assert.match(asScriptsText(r), /Record two employers.*campaign\/sites\/employers\.json.*hj site set/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
