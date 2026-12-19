// Plan 041 S0: P0-6 submit ordering and P0-7 browser-action external logging, driven through site_fill itself
// against the recorded Ashby page. No model and no real site: the tool runs directly with a recorded browser backend
// and a spy session, so every assertion is about site_fill's own behaviour.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { makeOwner, runHj } from '../../../../lab/fixtures/make.mjs'
import { sendSha } from '../../../../hj/lib/pack/commit.mjs'
import { readTimeline } from '../../../../hj/lib/timeline.mjs'
import { createBrowserServer } from '../../../browser/lib/server.mjs'
import { recordedBackend } from '../../../browser/lib/recorded-backend.mjs'
import { startBrowserControl, serialQueue, readControlActions } from '../../../browser/lib/control.mjs'
import { apply as applySites, preflightSubmitPack, writeSubmitted, SUBMIT_PENDING } from '../hj-sites/index.js'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const URL = 'https://jobs.ashbyhq.com/juro/572a6fb9-7a31-455f-a701-ab6dd8598f66/application'
const APP = '2026-11-02-juro-ai-engineer'
const INDEED = JSON.parse(readFileSync(join(PAGES, 'indeed', 'muji-form.json'), 'utf8'))
const ANSWERS = {
  'Name': 'Sam Okafor',
  'Preferred first name': 'Sam',
  'Email': 'sam.okafor@example.test',
  'Preferred pronouns': 'He/him',
  'How did you first hear about this role?': 'LinkedIn',
  'What is your base salary expectation for this role?': '45000',
  'Do you have the right to work long-term without visa sponsorship in the UK?': true,
  'Are you based in the UK?': true,
  'Tell us about an AI or agent system you built and shipped at a company.': 'At Vigilis Pharmacy I was the only developer of the system the pharmacy runs its invoicing, stock and expiry checks on, with an agent built into it that the staff use day to day. I built the whole thing, from the OCR that reads supplier invoices to the FastAPI backend and the React screens, and it is still in use.',
  'Link we can look at:': 'https://github.com/haxsysgit/Weaver',
  'Anything else you want us to know?': 'Happy to work shifts.',
}

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function fixture() {
  const base = mkdtempSync(join(tmpdir(), 'hj-site-submit-'))
  made.push(base)
  const owner = makeOwner({ home: join(base, 'home') })
  return { base, work: owner.folder, home: owner.home }
}

function stage(work, home) {
  const packSha = sendSha(work, APP)
  runHj(['timeline', 'add', 'application/staged', '--app', APP, '--by', 'agent', '--model', 'deepseek-flash',
    '--fields', JSON.stringify({ company: 'Juro', role: 'AI Engineer', url: URL, track: 't_ai', cv_variant: 'ai-agents', claim_states_used: ['user_reported'], pack_sha: packSha, profile: 'ai-agents' })],
  home, { cwd: work })
  return packSha
}

function toolFor(trace) {
  let tool = null
  const ctx = {
    tools: {
      register(t) { tool = t; return () => {} },
      async execute() { throw new Error('browser tools should go through the bridge in this test') },
    },
    effect(fn) { fn() },
  }
  applySites(ctx, { trace })
  return tool
}

function spyExec() {
  const appends = []
  const exec = { agent: { session: { id: 'site-submit-test', append: async (...args) => { appends.push(args) } } } }
  return { exec, appends }
}

async function withWorkspace(work, fn) {
  const previous = process.env.HAXJOBS_WORKSPACE
  process.env.HAXJOBS_WORKSPACE = work
  try { return await fn() } finally {
    if (previous === undefined) delete process.env.HAXJOBS_WORKSPACE
    else process.env.HAXJOBS_WORKSPACE = previous
  }
}

async function openBridge(work, { onClick = null } = {}) {
  const backend = recordedBackend({ pagesDir: PAGES })
  if (onClick) {
    const click = backend.click.bind(backend)
    backend.click = async (pageId, ref) => {
      const out = await click(pageId, ref)
      await onClick({ pageId, ref })
      return out
    }
  }
  const server = createBrowserServer({ backend, roots: [join(work, 'campaign', 'applications')], driver: 'recorded' })
  const enqueue = serialQueue()
  const call = (tool, args) => enqueue(() => server.call(tool, args))
  const control = await startBrowserControl({ call, server, driver: 'recorded', workspace: work })
  return { close: async () => { await control.close() } }
}

const rowsOf = (file) => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const submittedOf = (work) => readTimeline(join(work, 'campaign', 'timeline.jsonl')).events.filter((e) => e.app_id === APP && e.event === 'application/submitted')
const clickRows = (work) => readControlActions({ workspace: work }).filter((r) => /__click$/.test(r.tool ?? ''))

test('041 S0 P0-6: submit refuses before any click when the staged pack is missing', async () => {
  const { work } = fixture()
  const trace = join(work, 'logs', 'site-trace.jsonl')
  const bridge = await openBridge(work)
  try {
    const { exec, appends } = spyExec()
    const result = await withWorkspace(work, () => toolFor(trace).execute({ app_id: APP, url: URL, answers: ANSWERS, submit: true, reason: 'The owner named this role.' }, exec))
    assert.equal(result.ok, false)
    assert.equal(result.stopped, 'preflight')
    assert.match(result.error, /no staged pack/)
    assert.match(result.error, /hj pack commit/)
    const actions = readControlActions({ workspace: work })
    assert.ok(actions.length > 0, 'the browser was opened')
    assert.ok(!actions.some((r) => /__(click|fill_form|upload_file|select_option)$/.test(r.tool ?? '')), `no click or fill before refusal: ${JSON.stringify(actions)}`)
    const rows = rowsOf(trace)
    assert.ok(!rows.some((r) => ['submit', 'click', 'plan'].includes(r.phase)), `no click or submit phase: ${JSON.stringify(rows)}`)
    assert.equal(submittedOf(work).length, 0)
    assert.equal(appends.length, 0, 'no custom session event')
  } finally { await bridge.close() }
})

test('041 S0 P0-6: submit refuses before any click when the staged pack is stale', async () => {
  const { work, home } = fixture()
  const staged = stage(work, home)
  const sendAnswers = join(work, 'campaign', 'applications', APP, 'send', 'answers.md')
  writeFileSync(sendAnswers, readFileSync(sendAnswers, 'utf8') + '\nchanged after staging\n')
  assert.notEqual(sendSha(work, APP), staged, 'the send files changed after staging')
  const trace = join(work, 'logs', 'site-trace.jsonl')
  const bridge = await openBridge(work)
  try {
    const { exec, appends } = spyExec()
    const result = await withWorkspace(work, () => toolFor(trace).execute({ app_id: APP, url: URL, answers: ANSWERS, submit: true, reason: 'The owner named this role.' }, exec))
    assert.equal(result.ok, false)
    assert.equal(result.stopped, 'preflight')
    assert.match(result.error, /stale/)
    assert.match(result.error, /hj pack commit again/)
    const actions = readControlActions({ workspace: work })
    assert.ok(!actions.some((r) => /__(click|fill_form|upload_file|select_option)$/.test(r.tool ?? '')), `no click or fill before refusal: ${JSON.stringify(actions)}`)
    const rows = rowsOf(trace)
    assert.ok(!rows.some((r) => ['submit', 'click', 'plan'].includes(r.phase)), `no click or submit phase: ${JSON.stringify(rows)}`)
    assert.equal(submittedOf(work).length, 0)
    assert.equal(appends.length, 0, 'no custom session event')
  } finally { await bridge.close() }
})

test('041 S0 P0-6/P0-7: submit records once, the bridge writes the external action log, and no session.append happens', async () => {
  const { work, home } = fixture()
  const staged = stage(work, home)
  const trace = join(work, 'logs', 'site-trace.jsonl')
  const bridge = await openBridge(work)
  try {
    const { exec, appends } = spyExec()
    const result = await withWorkspace(work, () => toolFor(trace).execute({ app_id: APP, url: URL, answers: ANSWERS, submit: true, reason: 'The owner named this role.' }, exec))
    assert.equal(result.ok, true)
    assert.equal(result.submitted, true)
    assert.equal(result.record_pending, undefined)
    assert.equal(result.confirmed, false, 'the recorded Submit click stays on the form page')
    const sent = submittedOf(work)
    assert.equal(sent.length, 1)
    assert.equal(sent[0].by, 'agent')
    assert.equal(sent[0].source, 'ashby')
    assert.equal(sent[0].pack_sha, staged)
    assert.ok(!existsSync(join(work, 'campaign', 'applications', APP, SUBMIT_PENDING)), 'the pending marker is cleared once recorded')
    // P0-7: the browser steps are in the external workspace action log and never in the session log.
    const actions = readControlActions({ workspace: work })
    assert.ok(actions.some((r) => r.tool === 'mcp__browser__fill_form'), 'the external action log has the form fill')
    assert.ok(actions.some((r) => r.tool === 'mcp__browser__click'), 'the external action log has the Submit click')
    assert.ok(existsSync(join(work, 'logs', 'browser', 'tool-actions.jsonl')))
    assert.equal(appends.length, 0, 'site_fill did not call session.append')
    // A repeat write for the same app and pack is idempotent, and a second site_fill submit is refused before clicking.
    const again = writeSubmitted(work, { app_id: APP }, URL, 'ashby')
    assert.equal(JSON.parse(again).event, 'application/submitted')
    assert.equal(submittedOf(work).length, 1, 'no duplicate application/submitted line')
    assert.throws(() => preflightSubmitPack(work, APP), /already marked submitted/)
  } finally { await bridge.close() }
})

test('041 S0 P0-6: a recording failure after the Submit click returns submitted:true + record_pending, and a retry refuses a second click', async () => {
  const { work, home } = fixture()
  const staged = stage(work, home)
  const trace = join(work, 'logs', 'site-trace.jsonl')
  const fillFile = join(work, 'campaign', 'applications', APP, 'fill.json')
  let savedFill = null
  const bridge = await openBridge(work, {
    onClick: ({ ref }) => {
      // Simulate the record basis disappearing at the moment of the click: preflight passed, the click happens, then
      // the timeline write's verifyPack can no longer find the fill record.
      if (ref === 'submit' && existsSync(fillFile)) { savedFill = readFileSync(fillFile, 'utf8'); rmSync(fillFile) }
    },
  })
  try {
    const { exec, appends } = spyExec()
    const result = await withWorkspace(work, () => toolFor(trace).execute({ app_id: APP, url: URL, answers: ANSWERS, submit: true, reason: 'The owner named this role.' }, exec))
    assert.equal(result.submitted, true, 'never submitted:false after a click')
    assert.equal(result.record_pending, true)
    assert.equal(result.ok, true)
    assert.match(result.error, /submitted/i)
    assert.match(result.error, /recording application\/submitted failed/i)
    assert.equal(submittedOf(work).length, 0, 'the failed record wrote no line')
    const pending = join(work, 'campaign', 'applications', APP, SUBMIT_PENDING)
    assert.ok(existsSync(pending), 'the pending marker remains')
    assert.deepEqual(JSON.parse(readFileSync(pending, 'utf8')).pack_sha, staged)
    const rows = rowsOf(trace)
    assert.ok(rows.some((r) => r.phase === 'submit'), 'the click happened')
    assert.ok(rows.some((r) => r.phase === 'record_pending'), 'the recording failure is traced')
    assert.equal(appends.length, 0, 'no custom session event')
    // A second submit call must refuse before clicking and leave the click count alone.
    const clicks = clickRows(work).length
    const retry = await withWorkspace(work, () => toolFor(trace).execute({ app_id: APP, url: URL, answers: ANSWERS, submit: true, reason: 'The owner named this role.' }, exec))
    assert.equal(retry.ok, false)
    assert.equal(retry.stopped, 'preflight')
    assert.match(retry.error, /pending recording/)
    assert.equal(clickRows(work).length, clicks, 'no second Submit click')
    // Restoring the recording basis lets the idempotent record path settle it once and clear the marker.
    writeFileSync(fillFile, savedFill)
    writeSubmitted(work, { app_id: APP }, URL, 'ashby', staged)
    assert.equal(submittedOf(work).length, 1)
    assert.ok(!existsSync(pending), 'the marker clears after recording')
    writeSubmitted(work, { app_id: APP }, URL, 'ashby', staged)
    assert.equal(submittedOf(work).length, 1, 'repeat recovery does not duplicate')
    assert.equal(appends.length, 0)
  } finally { await bridge.close() }
})

test('041 S0 P0-6: a human-mode owner-press site keeps filling to review and refuses Submit without a pack', async () => {
  const { work } = fixture()
  const trace = join(work, 'logs', 'site-trace.jsonl')
  const timeline = join(work, 'campaign', 'timeline.jsonl')
  const bridge = await openBridge(work)
  try {
    const { exec, appends } = spyExec()
    const appId = '2026-11-22-muji-python-developer'
    const before = readFileSync(timeline, 'utf8')
    const result = await withWorkspace(work, () => toolFor(trace).execute({
      app_id: appId, url: INDEED.url, submit: true, reason: 'The owner named this role.',
      answers: { 'First name': 'Sam', 'Last name': 'Okafor', 'Phone number': '07700 900000', expectedFields: 5, expectedSteps: 3 },
    }, exec))
    assert.equal(result.ok, false)
    assert.equal(result.stopped, 'owner_presses')
    const rows = rowsOf(trace)
    assert.ok(rows.some((r) => r.phase === 'plan'), 'the site still filled the form')
    assert.ok(rows.some((r) => r.phase === 'next'), 'it kept filling to the review step')
    assert.ok(!rows.some((r) => r.phase === 'submit'), 'no Submit click on an owner-press site')
    const actions = readControlActions({ workspace: work })
    assert.ok(!actions.some((r) => r.tool === 'mcp__browser__upload_file'), 'no upload on a human site')
    assert.equal(readFileSync(timeline, 'utf8'), before, 'the timeline is unchanged')
    assert.equal(appends.length, 0)
  } finally { await bridge.close() }
})
