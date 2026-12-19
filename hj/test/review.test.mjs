// Plan 013.5 H: a public piece reaches the owner only with a passing fresh-context review of its current text
// (person rules 21). Written before the CLI and MCP wiring.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, appendFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { recordReview, checkReview } from '../lib/review.mjs'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const LINT = join(REPO, 'campaign', 'bin', 'lint.mjs')
const POST = '<!-- public: linkedin post -->\n\nI like building software close to real operations, where the system has to match how people actually work.\n'
const GOOD = {
  reviewer: 'a fresh subagent', freshContext: true, reader: 'an engineering lead hiring for agent work',
  doesForHim: 'shows how he tests an agent, so a lead wants to talk', readBefore: ['his HaxJobs intro post', 'the FRAME series'],
  research: ['what engineering posts on LinkedIn get replies'], verdict: 'pass', model: 'claude-opus-5-5',
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-review-'))
  writePerson(root)
  const dir = join(root, 'campaign', 'surfaces', 'linkedin', 'posts')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'Test_Person_Answer_Bank.json'), JSON.stringify({ bank_id: 'test', revision: 0, model_file: 'model/build.json', model_revision: 18, entries: [] }))
  writeFileSync(join(root, 'campaign', 'surfaces', 'policy.json'), JSON.stringify({ person: 'Test Person', retired_emails: [], never_reintroduce: [] }))
  const draft = 'campaign/surfaces/linkedin/posts/2026-11-30-evaluation.md'
  writeFileSync(join(root, draft), POST)
  return { root, draft, file: join(root, draft) }
}

test('a public piece with no review is not ready, and says how to get one', () => {
  const c = campaign()
  const r = checkReview(c.root, c.draft)
  assert.equal(r.public, true)
  assert.equal(r.ready_for_owner, false)
  assert.match(r.problems[0], /no review: a fresh-context reviewer/)
  rmSync(c.root, { recursive: true, force: true })
})

test('a passing review of the current text makes it ready; an edit afterwards makes it stale', () => {
  const c = campaign()
  const r = recordReview(c.root, { draft: c.draft, ...GOOD })
  assert.equal(r.ready_for_owner, true, r.problems.join('; '))
  assert.ok(existsSync(join(c.root, 'campaign/surfaces/linkedin/posts/2026-11-30-evaluation.review.json')))
  appendFileSync(c.file, 'One more line.\n')
  const after = checkReview(c.root, c.draft)
  assert.equal(after.ready_for_owner, false)
  assert.match(after.problems.join(' '), /changed after its review/)
  rmSync(c.root, { recursive: true, force: true })
})

test('a revise verdict, a reviewer who wrote it, or a missing step each keep it from the owner', () => {
  const c = campaign()
  assert.match(recordReview(c.root, { draft: c.draft, ...GOOD, verdict: 'revise' }).problems.join(' '), /verdict is "revise"/)
  assert.match(recordReview(c.root, { draft: c.draft, ...GOOD, freshContext: false }).problems.join(' '), /fresh context/)
  assert.match(recordReview(c.root, { draft: c.draft, ...GOOD, readBefore: [] }).problems.join(' '), /already published/)
  assert.match(recordReview(c.root, { draft: c.draft, ...GOOD, research: [] }).problems.join(' '), /no research/)
  assert.match(recordReview(c.root, { draft: c.draft, ...GOOD, reader: '' }).problems.join(' '), /no reader/)
  rmSync(c.root, { recursive: true, force: true })
})

test('a draft in a posts folder without the public mark is refused; other files are not public pieces', () => {
  const c = campaign()
  writeFileSync(c.file, 'No mark here.\n')
  assert.throws(() => recordReview(c.root, { draft: c.draft, ...GOOD }), /no public mark/)
  assert.match(checkReview(c.root, c.draft).problems[0], /starts with a mark/)
  const other = 'campaign/notes.md'
  writeFileSync(join(c.root, other), 'Just notes.\n')
  assert.deepEqual(checkReview(c.root, other), { draft: other, public: false, ready_for_owner: true, problems: [] })
  rmSync(c.root, { recursive: true, force: true })
})

test('a dry run writes no review file', () => {
  const c = campaign()
  const r = recordReview(c.root, { draft: c.draft, ...GOOD, dryRun: true })
  assert.equal(r.dry_run, true)
  assert.ok(!existsSync(join(c.root, 'campaign/surfaces/linkedin/posts/2026-11-30-evaluation.review.json')))
  rmSync(c.root, { recursive: true, force: true })
})

test('lint refuses a public piece until its review passes, then passes it', () => {
  const c = campaign()
  const before = spawnSync(process.execPath, [LINT, '--root', c.root, c.file], { cwd: REPO, encoding: 'utf8' })
  assert.equal(before.status, 1)
  assert.match(before.stdout, /ERROR: no review/)
  recordReview(c.root, { draft: c.draft, ...GOOD })
  const after = spawnSync(process.execPath, [LINT, '--root', c.root, c.file], { cwd: REPO, encoding: 'utf8' })
  assert.equal(after.status, 0, after.stdout)
  rmSync(c.root, { recursive: true, force: true })
})
