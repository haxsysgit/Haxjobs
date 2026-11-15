// Plan 005.5 slice 4: the activity hook tags lines from tries and dry runs (owner,
// 2026-11-04: "Tag them"). Every line is still written; the tag only lets a reader hide them.
// Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { tryTag, duringTry } from '../../.claude/hooks/activity_log.mjs'

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.claude', 'hooks', 'activity_log.mjs')
const NOW = new Date('2026-11-04T12:00:00Z')

function root(marker) {
  const r = mkdtempSync(join(tmpdir(), 'hj-act-'))
  mkdirSync(join(r, 'logs'))
  if (marker) writeFileSync(join(r, 'logs', '.try-active'), JSON.stringify(marker))
  return r
}

test('tryTag: dry runs and hj try commands are tagged; ordinary calls are not', () => {
  const r = root()
  assert.equal(tryTag({ command: 'node hj/bin/hj.mjs pack 2026-11-02-x-y --dry-run' }), 'dry-run')
  assert.equal(tryTag({ command: 'HJ_DRY_RUN=1 node hj/bin/hj.mjs timeline add role/scored' }), 'dry-run')
  assert.equal(tryTag({ app_id: '2026-11-02-x-y', dry_run: true }), 'dry-run')
  assert.equal(tryTag({ command: 'node hj/bin/hj.mjs try https://jobs.example.com/1' }), 'try')
  assert.equal(tryTag({ command: 'node hj/bin/hj.mjs timeline status' }), null)
  assert.equal(tryTag({ file_path: 'C:/x/plans/005.5-dry-runs.md' }), null) // a file named dry-runs is not a dry run
  assert.equal(tryTag(undefined), null)
})

test('duringTry: while a try runs, other calls carry its id separately; a stale marker is ignored', () => {
  const live = root({ id: 'try-20261104-115500', started: '2026-11-04T11:55:00Z' })
  assert.equal(duringTry(live, NOW), 'try-20261104-115500')
  assert.equal(tryTag({ command: 'git status' }), null) // real work during a try is not a rehearsal
  const stale = root({ id: 'try-20261103-090000', started: '2026-11-03T09:00:00Z' })
  assert.equal(duringTry(stale, NOW), null)
  assert.equal(duringTry(root(), NOW), null)
})

test('the hook still writes the line, with the tag', () => {
  const r = root({ id: 'try-x', started: new Date().toISOString() })
  const event = { session_id: 's', hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_use_id: 't', tool_input: { command: 'ls' }, tool_response: 'ok', cwd: r }
  execFileSync(process.execPath, [HOOK], { input: JSON.stringify(event), env: { ...process.env, CLAUDE_PROJECT_DIR: r } })
  const day = new Date().toISOString().slice(0, 10)
  const line = JSON.parse(readFileSync(join(r, 'logs', 'activity', `${day}.jsonl`), 'utf8').trim())
  assert.equal(line.during_try, 'try-x')
  assert.equal(line.try, undefined)
  assert.equal(line.tool, 'Bash')
})

// Owner, 2026-11-04: "fix the log hook". Connector calls (Indeed search_jobs and others) were
// logged as field names only, so the search terms were lost.
test('summariseInput keeps short plain fields any tool sends, still hides form values', async () => {
  const { summariseInput } = await import('../../.claude/hooks/activity_log.mjs')
  const s = summariseInput({ search: 'AI Engineer', location: 'London', country_code: 'GB', job_type: null })
  assert.deepEqual(s, { search: 'AI Engineer', location: 'London', country_code: 'GB' })
  assert.deepEqual(summariseInput({ job_id: 'JOBSEARCH_100045' }), { job_id: 'JOBSEARCH_100045' })
  const f = summariseInput({ ref: 'ref_1', value: 'secret answer' })
  assert.equal(f.value, undefined)
  assert.equal(f.value_len, 13)
  assert.equal(summariseInput({ note: 'call me on 07700 900123' }).note, 'call me on <phone>')
  const nested = summariseInput({ fields: { company: 'Acme' }, dry_run: true, score: 80 })
  assert.equal(nested.dry_run, true)
  assert.equal(nested.score, 80)
  assert.equal(nested.fields, '{"company":"Acme"}')
})
