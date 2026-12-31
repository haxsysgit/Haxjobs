// Plan 015 slice 2: the assess records and the chain. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writePerson } from './helpers.mjs'
import { writeRecord, readChain, postingSha, ledger, toolVersion, requireStep, STEPS } from '../lib/assess/records.mjs'
import { modelRevision } from '../lib/root.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const HJ_VERSION = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')).version
const APP = '2026-12-09-example-job-29'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const sha = (b) => createHash('sha256').update(b).digest('hex')

/** A campaign with a saved posting, the role folder, and nothing else. */
function campaign(posting = '# Posting\n\nAI Data Collector at Example AI. Teleoperate robots and label data.\n') {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-records-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), posting)
  return root
}

const at = (ts) => ({ by: 'agent', model: 'deepseek-flash', ts })
const steps = (root) => readChain(root, APP).steps.map((s) => [s.step, s.state])

/** Every record a role can have before its commit, in order. */
function fullChain(root) {
  writeRecord(root, APP, 'facts', { employer: { name: 'Example AI' }, needs_second: [] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', { rules: [] }, at('2026-12-11T18:01:00Z'))
  writeRecord(root, APP, 'class', { class: 'operator' }, at('2026-12-11T18:02:00Z'))
  writeRecord(root, APP, 'gates', { verdict: 'pass' }, at('2026-12-11T18:03:00Z'))
  writeRecord(root, APP, 'evidence', { profile: 'operator' }, at('2026-12-11T18:04:00Z'))
  writeRecord(root, APP, 'score', { verdict: 'SKIP', score: 23, review_required: false }, at('2026-12-11T18:05:00Z'))
  writeRecord(root, APP, 'against', { reasons: [] }, at('2026-12-11T18:06:00Z'))
}

test('slice 2: a record carries every envelope field, and its own hash is of its bytes', () => {
  const root = campaign()
  const poster = readFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'))
  assert.equal(postingSha(root, APP), sha(poster))
  const r = writeRecord(root, APP, 'facts', { hello: 'world' }, at('2026-12-11T18:00:00Z'))
  assert.equal(r.sha, sha(readFileSync(r.file)))
  const rec = JSON.parse(readFileSync(r.file, 'utf8'))
  assert.deepEqual(Object.keys(rec).sort(), ['after', 'app_id', 'by', 'data', 'evidence_sha', 'model', 'model_revision', 'posting_sha', 'schema', 'step', 'tool', 'tool_version', 'ts'].sort())
  assert.equal(rec.model_revision, modelRevision(root))
  assert.match(rec.evidence_sha, /^[0-9a-f]{64}$/)
  assert.equal(rec.schema, 'hax.assess/1')
  assert.equal(rec.app_id, APP)
  assert.equal(rec.step, 'facts')
  assert.equal(rec.posting_sha, sha(poster))
  assert.deepEqual(rec.after, { posting: sha(poster) })
  assert.equal(rec.tool, 'hj assess facts')
  assert.match(rec.tool_version, new RegExp(`^${HJ_VERSION.replaceAll('.', '\\.')}\\+[0-9a-f]{12}$`))
  assert.equal(rec.tool_version, toolVersion(root))
  assert.equal(rec.by, 'agent')
  assert.equal(rec.model, 'deepseek-flash')
  assert.equal(rec.ts, '2026-12-11T18:00:00Z')
  assert.deepEqual(rec.data, { hello: 'world' })
  assert.equal(ledger(root, APP).length, 1)
  assert.deepEqual(ledger(root, APP)[0], { ts: rec.ts, step: 'facts', sha: r.sha, by: 'agent', model: 'deepseek-flash' })
})

test('slice 2: the chain reads every step, and says which next', () => {
  const root = campaign()
  fullChain(root)
  const chain = readChain(root, APP)
  assert.equal(chain.posting_ok, true)
  const s = Object.fromEntries(chain.steps.map((x) => [x.step, x.state]))
  assert.equal(s.posting, 'ok')
  assert.equal(s.form, 'optional')
  assert.equal(s.second, 'not-asked')
  assert.equal(s.facts, 'ok')
  assert.equal(s.legitimacy, 'ok')
  assert.equal(s.class, 'ok')
  assert.equal(s.gates, 'ok')
  assert.equal(s.evidence, 'ok')
  assert.equal(s.score, 'ok')
  assert.equal(s.against, 'ok')
  assert.equal(s.review, 'not-asked')
  assert.equal(s.commit, 'missing')
  assert.equal(chain.next, 'commit')
  assert.equal(chain.ok, false)
  assert.deepEqual(requireStep(chain, 'facts').state, 'ok')
  assert.throws(() => requireStep(chain, 'commit'), /commit is missing/)
  assert.deepEqual(STEPS.map((x) => x.step), ['posting', 'form', 'facts', 'legitimacy', 'second', 'class', 'gates', 'evidence', 'score', 'against', 'review', 'commit'])
})

test('slice 2: editing a record by hand makes it unlogged, and the later steps stale', () => {
  const root = campaign()
  fullChain(root)
  const file = join(root, 'campaign', 'applications', APP, 'assess', 'facts.json')
  writeFileSync(file, readFileSync(file, 'utf8').replace('"world"', '"world" ') + '\n')
  const s = Object.fromEntries(steps(root))
  assert.equal(s.facts, 'unlogged')
  assert.equal(s.legitimacy, 'stale')
  assert.equal(s.score, 'stale')
})

test('slice 2: changing posting.md makes every record stale', () => {
  const root = campaign()
  fullChain(root)
  writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), '# Posting\n\nChanged wording.\n')
  for (const [step, state] of steps(root)) {
    if (['posting', 'form', 'commit', 'second', 'review'].includes(step)) continue
    assert.equal(state, 'stale', step)
  }
})

test('slice 2: re-running a step replaces its file and makes the later steps stale', () => {
  const root = campaign()
  fullChain(root)
  const before = readFileSync(join(root, 'campaign', 'applications', APP, 'assess', 'facts.json'), 'utf8')
  const again = writeRecord(root, APP, 'facts', { employer: { name: 'Example AI' }, needs_second: [] , more: true }, at('2026-12-11T18:10:00Z'))
  assert.notEqual(readFileSync(again.file, 'utf8'), before)
  const s = Object.fromEntries(steps(root))
  assert.equal(s.facts, 'ok')
  assert.equal(s.legitimacy, 'stale')
  assert.equal(s.against, 'stale')
  assert.equal(ledger(root, APP).filter((l) => l.step === 'facts').length, 2)
})

test('slice 2: a step refuses while a step it needs is missing', () => {
  const root = campaign()
  assert.throws(() => writeRecord(root, APP, 'legitimacy', {}, at('2026-12-11T18:00:00Z')), /facts is missing/)
  writeRecord(root, APP, 'facts', { needs_second: [] }, at('2026-12-11T18:00:00Z'))
  assert.throws(() => writeRecord(root, APP, 'class', { class: 'career' }, at('2026-12-11T18:01:00Z')), /legitimacy is missing/)
  assert.throws(() => writeRecord(root, APP, 'score', {}, at('2026-12-11T18:02:00Z')), /legitimacy is missing/)
})

test('slice 2: a second reader is required only when facts ask for one', () => {
  const root = campaign()
  writeRecord(root, APP, 'facts', { needs_second: ['duty 1'] }, at('2026-12-11T18:00:00Z'))
  writeRecord(root, APP, 'legitimacy', {}, at('2026-12-11T18:00:30Z'))
  assert.equal(readChain(root, APP).steps.find((x) => x.step === 'second').state, 'missing')
  assert.throws(() => writeRecord(root, APP, 'class', {}, at('2026-12-11T18:02:00Z')), /second is missing/)
  writeRecord(root, APP, 'second', { labels: [] }, at('2026-12-11T18:01:00Z'))
  const r = writeRecord(root, APP, 'class', {}, at('2026-12-11T18:02:00Z'))
  assert.equal(r.record.after.second, sha(readFileSync(join(root, 'campaign', 'applications', APP, 'assess', 'second.json'))))
})

test('slice 2: hj assess status prints the chain and the next step', () => {
  const root = campaign()
  fullChain(root)
  const env = { ...process.env, HJ_ROOT: root }
  const out = execFileSync('node', [HJ, 'assess', 'status', APP], { env, encoding: 'utf8' })
  for (const step of ['posting', 'facts', 'legitimacy', 'class', 'gates', 'evidence', 'score', 'against', 'commit']) assert.match(out, new RegExp(step))
  assert.match(out, /next: commit/)
  assert.match(out, /missing/)
  const json = JSON.parse(execFileSync('node', [HJ, 'assess', 'status', APP, '--json'], { env, encoding: 'utf8' }))
  assert.equal(json.next, 'commit')
  assert.equal(json.steps.find((x) => x.step === 'facts').state, 'ok')
})
