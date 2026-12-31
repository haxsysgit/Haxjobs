// Plan 058 slice 2: a due step gets one run, a missing requirement blocks it without waking Hax, and the two wired
// abilities act only under the host's active run and leave one run record with evidence and cost.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'
import { runDueChores } from '../lib/wakeworker.mjs'
import { readQueue } from '../lib/wakequeue.mjs'
import { readRecord } from '../lib/teamrecord.mjs'
import { readRun, readRuns, checkJobTool, claimRunForWake, claimOwnerRun, finishActiveRun, isJobTool, startOwnerRun } from '../lib/strategyrun.mjs'
import { activeRun } from '../lib/runcontext.mjs'
import { lookBack } from '../lib/strategyreview.mjs'
import { strategyResults } from '../lib/strategyrecord.mjs'
import { listRecords } from '../lib/mail/store.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { paths } from '../lib/root.mjs'
import { showContacts } from '../lib/contact.mjs'

const SERVER = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const NOW = new Date(Date.now() - 60 * 60_000)
const AFTER = new Date(NOW.getTime() + 1000)
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function root() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-runs-'))
  made.push(dir)
  writePerson(dir)
  return dir
}

function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-runs-protected-'))
  made.push(dir)
  return dir
}

function readJson(file) { return JSON.parse(readFileSync(file, 'utf8')) }
function writeJson(file, value) { writeFileSync(file, JSON.stringify(value, null, 2) + '\n') }

function fillBasics(dir) {
  const manifest = readJson(join(dir, 'hax.person.json'))
  const model = readJson(join(dir, manifest.paths.applicant_model))
  model.objects = {
    'experience/one': { id: 'experience/one', values: { title: 'Test work' }, history: [] },
    'track/one': { id: 'track/one', values: { name: 'Test work' }, history: [] },
    'preference/location': { id: 'preference/location', values: { city: 'London' }, history: [] },
    'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'I can work in the UK.' }, history: [] },
  }
  writeJson(join(dir, manifest.paths.applicant_model), model)
}

function addMail(dir) {
  const file = join(dir, 'hax.person.json')
  const manifest = readJson(file)
  manifest.paths.mail = 'campaign/mail'
  writeJson(file, manifest)
  mkdirSync(join(dir, 'campaign', 'mail'), { recursive: true })
  writeJson(join(dir, 'campaign', 'mail', 'accounts.json'), [{ label: 'apply', user: 'applicant@example.test', provider: 'stub' }])
}

function browserEnv(dir, connected) {
  const saved = { pipe: process.env.HJ_BROWSER_PIPE, token: process.env.HJ_BROWSER_TOKEN_FILE, profile: process.env.HAXJOBS_PROFILE }
  const sock = join(dir, connected ? 'browser.sock' : 'missing.sock')
  const token = join(dir, connected ? 'browser.token' : 'missing.token')
  if (connected) {
    writeFileSync(sock, '')
    writeFileSync(token, 'test-token\n', { mode: 0o600 })
    chmodSync(token, 0o600)
  }
  process.env.HJ_BROWSER_PIPE = sock
  process.env.HJ_BROWSER_TOKEN_FILE = token
  delete process.env.HAXJOBS_PROFILE
  return () => {
    if (saved.pipe === undefined) delete process.env.HJ_BROWSER_PIPE; else process.env.HJ_BROWSER_PIPE = saved.pipe
    if (saved.token === undefined) delete process.env.HJ_BROWSER_TOKEN_FILE; else process.env.HJ_BROWSER_TOKEN_FILE = saved.token
    if (saved.profile === undefined) delete process.env.HAXJOBS_PROFILE; else process.env.HAXJOBS_PROFILE = saved.profile
  }
}

function call(rootDir, name, args) {
  const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) + '\n'
  const out = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', cwd: rootDir, env: { ...process.env, HJ_ROOT: rootDir }, timeout: 60_000 })
  const line = (out.stdout ?? '').trim().split('\n').filter(Boolean).at(-1)
  if (!line) throw new Error(`no response for ${name}: ${out.stderr ?? ''}`)
  const msg = JSON.parse(line)
  const text = msg.result?.content?.[0]?.text ?? msg.error?.message ?? ''
  let json = null
  try { json = JSON.parse(text) } catch { /* an error is plain text */ }
  return { isError: Boolean(msg.result?.isError || msg.error), text, json }
}

function draft(over = {}) {
  return {
    id: 'run-plan', title: 'Run plan', goal: 'Find work', tracks: ['test'],
    why: {
      kind: 'research', says: 'Roles are advertised.', confidence: 'medium',
      sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }],
    },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [
      { id: 'find-people', label: 'Find people', actor: 'agent', ability: 'people', starts: { on: 'agreed' } },
      { id: 'read-replies', label: 'Read replies', actor: 'agent', ability: 'mail-read', starts: { on: 'agreed' }, done: { says: 'Replies read', proof: { by: 'mail' } } },
    ] }],
    signs: [{ id: 'interviews', label: 'Interviews', rung: 'interview', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
    ...over,
  }
}

function simpleDraft() {
  return {
    id: 'research-plan', title: 'Research plan', goal: 'Find work', tracks: ['test'],
    why: {
      kind: 'research', says: 'Roles are advertised.', confidence: 'medium',
      sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }],
    },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'look-up', label: 'Look up employers', actor: 'agent', ability: 'research', starts: { on: 'agreed' } }] }],
    signs: [{ id: 'interviews', label: 'Interviews', rung: 'interview', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
}

test('058: a clean person due steps make blocked runs, record why and wake nobody', () => {
  const dir = root()
  fillBasics(dir)
  const restore = browserEnv(dir, false)
  try {
    addStrategy(dir, draft(), { now: NOW, by: 'hax', model: 'test-model' })
    agreeStrategy(dir, 'run-plan', { now: AFTER, by: 'person', model: null, words: 'Yes, try this.' })
    const done = runDueChores(dir, { now: AFTER })
    assert.equal(done, 0)
    const runs = readRuns(dir, { strategy: 'run-plan' })
    assert.equal(runs.length, 2)
    for (const run of runs) {
      assert.equal(run.status, 'blocked')
      assert.equal(run.outcome.kind, 'blocked')
      assert.equal(run.cost.actions, 0)
      assert.ok(run.blocked_by.length > 0)
      assert.ok(run.requirements.some((r) => r.state === 'missing' && r.action))
    }
    const browser = runs.find((r) => r.ability === 'people')
    const mail = runs.find((r) => r.ability === 'mail-read')
    assert.deepEqual(browser.blocked_by, ['connection:browser'])
    assert.deepEqual(mail.blocked_by, ['connection:mail'])
    assert.deepEqual(readQueue(dir), [])
    assert.equal(readRecord(dir).some((entry) => entry.data?.due === 'step'), false)

    // The same missing requirements on the next tick reuse the blocked runs; they do not pile up or wake Hax.
    assert.equal(runDueChores(dir, { now: new Date(AFTER.getTime() + 60_000) }), 0)
    assert.equal(readRuns(dir, { strategy: 'run-plan' }).length, 2)
  } finally { restore() }
})

test('058: connecting the requirements lets the next runs act, with evidence, cost and a review that counts them', () => {
  const dir = root()
  fillBasics(dir)
  const restore = browserEnv(dir, false)
  try {
    addStrategy(dir, draft(), { now: NOW, by: 'hax', model: 'test-model' })
    agreeStrategy(dir, 'run-plan', { now: AFTER, by: 'person', model: null, words: 'Yes, try this.' })
    runDueChores(dir, { now: AFTER })
    assert.equal(readRuns(dir, { strategy: 'run-plan', status: 'blocked' }).length, 2)

    // Connect the browser helper and let the mail be the stub account already added. The next tick makes two open runs
    // and wakes Hax for them.
    addMail(dir)
    const connect = browserEnv(dir, true)
    try {
      const woke = runDueChores(dir, { now: new Date(AFTER.getTime() + 60_000) })
      assert.equal(woke, 2)
      const open = readRuns(dir, { strategy: 'run-plan', status: 'open' })
      assert.equal(open.length, 2)
      const notes = readRecord(dir).filter((entry) => entry.data?.due === 'step')
      assert.equal(notes.length, 2)
      for (const run of open) assert.ok(notes.some((entry) => entry.data.run === run.id), `a due note carries run ${run.id}`)

      for (const run of open) {
        const claim = claimRunForWake(dir, run.id, { now: new Date() })
        assert.equal(claim.ok, true, claim.error)
        if (run.ability === 'people') {
          const result = call(dir, 'contact_add', { name: 'Sam Example', role: 'Hiring manager', company: 'Example Co', kind: 'hiring_manager', found_via: 'public_source', reason: 'Found in a public post.', by: 'agent', model: 'deepseek-flash' })
          assert.equal(result.isError, false, result.text)
          const acted = finishActiveRun(dir, { now: new Date() })
          assert.equal(acted.status, 'acted')
          assert.equal(acted.outcome.kind, 'acted')
          assert.equal(acted.actions.length, 1)
          assert.equal(acted.actions[0].tool, 'contact_add')
          assert.ok(acted.evidence.some((e) => e.kind === 'contact' && e.id === result.json.id))
          assert.equal(acted.cost.actions, 1)
          assert.ok(acted.cost.tool_ms >= 0)
          assert.ok(acted.cost.time_ms >= 0)
          const contact = showContacts(dir).contacts.find((c) => c.id === result.json.id)
          assert.equal(contact?.run, run.id, 'the contact record carries the run id')
          const line = readTimeline(paths(dir).timeline).events.find((e) => e.event === 'contact/found')
          assert.ok(line.labels.some((l) => l.run === run.id), 'the contact line carries the run id')
        } else {
          const result = call(dir, 'mail_live', { model: 'deepseek-flash' })
          assert.equal(result.isError, false, result.text)
          const record = listRecords(paths(dir).mail)[0]
          assert.ok(record?.message_id, 'the live mail read stored a message')
          assert.equal(record.run, run.id, 'the mail record carries the run id')
          const proof = call(dir, 'strategy_prove', { id: 'run-plan', name: 'read-replies', ref: record.message_id, model: 'deepseek-flash' })
          assert.equal(proof.isError, false, proof.text)
          const done = readRun(dir, run.id)
          assert.equal(done.status, 'done')
          assert.equal(done.outcome.kind, 'done')
          assert.equal(done.actions.length, 1)
          assert.equal(done.actions[0].tool, 'mail_live')
          assert.ok(done.evidence.some((e) => e.kind === 'mail' && e.tool === 'mail_live'))
          assert.ok(done.evidence.some((e) => e.kind === 'proof'))
          assert.equal(done.cost.actions, 1)
        }
        assert.equal(activeRun(dir, { now: new Date() }), null)
      }

      const all = readRuns(dir, { strategy: 'run-plan' })
      assert.equal(all.length, 4)
      assert.equal(all.filter((r) => r.status === 'blocked').length, 2)
      assert.equal(all.filter((r) => r.status === 'acted').length, 1)
      assert.equal(all.filter((r) => r.status === 'done').length, 1)
      for (const run of all) {
        assert.equal(run.strategy, 'run-plan')
        assert.equal(run.version, 2)
        assert.equal(run.actor, 'agent')
        assert.ok(Array.isArray(run.requirements))
        assert.ok(run.subject === null)
      }

      const review = lookBack(dir, 'run-plan', { now: new Date(Date.now() + 1000) })
      assert.equal(review.runs.total, 4)
      assert.equal(review.runs.blocked, 2)
      assert.equal(review.runs.acted, 1)
      assert.equal(review.runs.done, 1)
      assert.equal(review.cost.run_actions, 2)
      assert.ok(review.cost.run_time_ms >= 0)
      const result = strategyResults(dir, { id: 'run-plan', now: new Date() })[0]
      assert.equal(result.runs.total, 4)

      // No action outside a run, for either wired ability.
      const noRunAdd = call(dir, 'contact_add', { name: 'Another Person', role: 'Recruiter', company: 'Example Two', kind: 'agency_recruiter', found_via: 'public_source', reason: 'Found in a public post.', by: 'agent', model: 'deepseek-flash' })
      assert.equal(noRunAdd.isError, true)
      assert.match(noRunAdd.text, /No active strategy run/)
      const noRunMail = call(dir, 'mail_live', { model: 'deepseek-flash' })
      assert.equal(noRunMail.isError, true)
      assert.match(noRunMail.text, /No active strategy run/)
    } finally { connect() }
  } finally { restore() }
})

test('058: the active run context is host-sealed in a real person folder and cannot be widened by editing the file', () => {
  const base = tempDir()
  const dir = join(base, 'people', 'test')
  writePerson(dir)
  addStrategy(dir, simpleDraft(), { now: NOW, by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'research-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })
  runDueChores(dir, { now: AFTER })
  const open = readRuns(dir, { strategy: 'research-plan', status: 'open' })
  assert.equal(open.length, 1)
  const claim = claimRunForWake(dir, open[0].id, { now: new Date() })
  assert.equal(claim.ok, true, claim.error)
  assert.equal(activeRun(dir, { now: new Date() })?.run_id, open[0].id)

  const file = join(dir, 'campaign', 'strategies', 'runs', 'active.json')
  const doc = readJson(file)
  writeJson(file, { ...doc, step: 'forged-step' })
  assert.equal(activeRun(dir, { now: new Date() }), null, 'an edited context does not match the host register')
  assert.equal(finishActiveRun(dir, { now: new Date() }), null)
})

test('058: a requirement that goes missing before the wake blocks the run and wakes nobody', () => {
  const dir = root()
  fillBasics(dir)
  const restore = browserEnv(dir, true)
  try {
    addMail(dir)
    addStrategy(dir, draft(), { now: NOW, by: 'hax', model: 'test-model' })
    agreeStrategy(dir, 'run-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })
    const woke = runDueChores(dir, { now: AFTER })
    assert.equal(woke, 2)
    const open = readRuns(dir, { strategy: 'run-plan', status: 'open' })
    const browserRun = open.find((run) => run.ability === 'people')
    assert.ok(browserRun)
    // The browser helper goes away between the due tick and the wake.
    const disconnect = browserEnv(dir, false)
    try {
      const claim = claimRunForWake(dir, browserRun.id, { now: new Date() })
      assert.equal(claim.ok, false)
      assert.equal(claim.blocked, true)
      assert.equal(activeRun(dir, { now: new Date() }), null)
      const after = readRun(dir, browserRun.id)
      assert.equal(after.status, 'blocked')
      assert.equal(after.outcome.kind, 'blocked')
    } finally { disconnect() }
  } finally { restore() }
})

test('058: a direct owner request is host-recorded, checked, limited to its role and cleared with its session', () => {
  const dir = root()
  fillBasics(dir)
  const role = '2026-12-31-example-role'
  const other = '2026-12-30-other-role'
  const restore = browserEnv(dir, false)
  try {
    // No CV and no browser: the request is accepted as a blocked owner run and nothing can act.
    const blocked = startOwnerRun(dir, { subject: { kind: 'job', id: role, name: 'Example role' }, action: 'job_apply', abilities: ['apply'], ownerWords: 'Please apply to this one.', now: NOW })
    assert.equal(blocked.ok, false)
    assert.equal(blocked.blocked, true)
    assert.equal(blocked.run.source, 'owner')
    assert.equal(blocked.run.strategy, null)
    assert.equal(blocked.run.owner_request.by, 'person')
    assert.equal(blocked.run.owner_request.role, role)
    assert.ok(blocked.run.blocked_by.includes('connection:browser'))
    assert.ok(blocked.run.blocked_by.includes('document:cv'))
    assert.ok(blocked.run.requirements.some((r) => r.key === 'approval:submit' && r.state === 'gate'), 'the submit approval stays a gate at the action')
    assert.ok(blocked.run.requirements.some((r) => r.key === 'permission:submit' && r.state === 'gate'), 'the submit permission stays a gate at the action')

    // Connect the browser and add a CV: the same direct request now opens and carries a host-sealed context.
    const connect = browserEnv(dir, true)
    try {
      mkdirSync(join(dir, 'campaign', 'cv'), { recursive: true })
      writeFileSync(join(dir, 'campaign', 'cv', 'base.md'), '# Base CV\n\nTest work.\n')
      const started = startOwnerRun(dir, { subject: { kind: 'job', id: role, name: 'Example role' }, action: 'job_apply', abilities: ['apply'], ownerWords: 'Please apply to this one.', now: NOW })
      assert.equal(started.ok, true)
      assert.equal(started.run.status, 'open')
      const claim = claimOwnerRun(dir, started.run.id, { sessionId: 'owner-session-1', now: new Date() })
      assert.equal(claim.ok, true, claim.error)
      const active = activeRun(dir, { now: new Date() })
      assert.equal(active.source, 'owner')
      assert.equal(active.session_id, 'owner-session-1')
      assert.equal(active.subject.id, role)
      assert.equal(checkJobTool(dir, 'site_fill', { args: { app_id: role } }).ok, true)
      assert.equal(checkJobTool(dir, 'site_fill', { args: { app_id: other } }).ok, false)

      // A job tool for the named role runs and is recorded in the owner run.
      const allowed = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: role, fields: { observation: 'The person asked Hax to apply to this role.' }, by: 'agent', model: 'deepseek-flash' })
      assert.equal(allowed.isError, false, allowed.text)
      // Another role is outside the one named in the request.
      const wrong = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: other, fields: { observation: 'Another role.' }, by: 'agent', model: 'deepseek-flash' })
      assert.equal(wrong.isError, true)
      assert.match(wrong.text, /direct request is for 2026-12-31-example-role only/)

      // Another agent's turn ending does not clear the owner's run.
      assert.equal(finishActiveRun(dir, { now: new Date(), sessionId: 'some-other-session' }), null)
      assert.equal(activeRun(dir, { now: new Date() })?.run_id, started.run.id)

      // The host ends the session's turn: the run is completed as acted and the context is cleared.
      const ended = finishActiveRun(dir, { now: new Date(), reason: 'completed', sessionId: 'owner-session-1' })
      assert.equal(ended.status, 'acted')
      assert.equal(ended.source, 'owner')
      assert.equal(ended.actions.length, 1)
      assert.equal(ended.actions[0].tool, 'timeline_add')
      assert.ok(ended.evidence.some((e) => e.kind === 'timeline' && e.app_id === role))
      assert.equal(activeRun(dir, { now: new Date() }), null)

      // With no active context the same tool is refused.
      const none = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: role, fields: { observation: 'No run now.' }, by: 'agent', model: 'deepseek-flash' })
      assert.equal(none.isError, true)
      assert.match(none.text, /No active strategy run/)
    } finally { connect() }
  } finally { restore() }
})

test('058: a job tool outside the two mapped abilities needs the active strategy run too', () => {
  const dir = root()
  const role = '2026-12-31-example-role'
  addStrategy(dir, simpleDraft(), { now: NOW, by: 'hax', model: 'test-model' })
  agreeStrategy(dir, 'research-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })
  const before = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: role, fields: { observation: 'Before any run.' }, by: 'agent', model: 'deepseek-flash' })
  assert.equal(before.isError, true)
  assert.match(before.text, /No active strategy run/)

  runDueChores(dir, { now: AFTER })
  const [open] = readRuns(dir, { strategy: 'research-plan', status: 'open' })
  assert.ok(open)
  assert.equal(claimRunForWake(dir, open.id, { now: new Date() }).ok, true)
  const allowed = call(dir, 'timeline_add', { event: 'strategy/observed', app_id: role, fields: { observation: 'Inside the research step.' }, by: 'agent', model: 'deepseek-flash' })
  assert.equal(allowed.isError, false, allowed.text)
  const ended = finishActiveRun(dir, { now: new Date() })
  assert.equal(ended.status, 'acted')
  assert.equal(ended.actions[0].tool, 'timeline_add')
  assert.ok(ended.evidence.some((e) => e.kind === 'timeline' && e.event === 'strategy/observed'))
})

test('058: the boundary classifies job work apart from setup, record and strategy work', () => {
  for (const name of ['assess_facts', 'assess_score', 'draft_write', 'pack_cv', 'timeline_add', 'site_fill', 'mail_live', 'contact_add', 'contact_research', 'op_run']) {
    assert.equal(isJobTool(name, name === 'op_run' ? { name: 'job_get_ready', app_id: '2026-12-31-example-role' } : {}), true, name)
  }
  assert.equal(isJobTool('op_run', { name: 'mail_connect' }), false)
  assert.equal(isJobTool('op_run', { name: 'contest_gate', app_id: '2026-12-31-example-role' }), false)
  for (const name of ['brief', 'next', 'model_set', 'strategy_save', 'strategy_prove', 'app_open', 'log_entry', 'document_add', 'team_message', 'creator_route', 'onboard_gaps', 'foryou_tell']) {
    assert.equal(isJobTool(name, {}), false, name)
  }
})
