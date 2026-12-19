// Plan 024 slice 2 proof: Hax calls site_fill on the recorded Ashby form for a fixture role. The adapter fills it from
// the person's own bank and Hax's answers, reads every field back, and never submits on the first run; with submit and
// the person's reason it clicks Submit once and writes the line and the fill record.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { makeOwner, runHj } from '../../../../lab/fixtures/make.mjs'
import { sendSha } from '../../../../hj/lib/pack/commit.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-sites', 'index.js')
const URL = 'https://jobs.ashbyhq.com/juro/572a6fb9-7a31-455f-a701-ab6dd8598f66/application'
const APP = '2026-11-02-juro-ai-engineer'
// The two long answers are the packed answers in the archived Juro role's answers.md (the fixture stages that send/
// folder for the pack cutover), so submit's pack verification checks what was actually packed, as a real run must.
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

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'hj-ashby-contract-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
  // The recorded Juro fixture is a rehearsal role whose send/ folder was never staged. Stage it the way a real
  // submission now requires (hj pack commit writes application/staged with the send/ hash); runHj keeps it a clean
  // timeline write, and pack verification can then check the fill against the packed answers.md.
  const packSha = sendSha(work, APP)
  if (!packSha) throw new Error('ashby fixture: the archived Juro role has no send/ folder to stage')
  runHj(['timeline', 'add', 'application/staged', '--app', APP, '--by', 'agent', '--model', 'deepseek-flash',
    '--fields', JSON.stringify({ company: 'Juro', role: 'AI Engineer', url: URL, track: 't_ai', cv_variant: 'ai-agents', claim_states_used: ['user_reported'], pack_sha: packSha, profile: 'ai-agents' })],
  made.home, { cwd: work })
  const trace = join(base, 'sites-trace.jsonl')
  const patch = join(base, 'sites.yml')
  writeFileSync(patch, `- insert:
    - id: mcp-browser
      name: '@deepseek-ai/dsh-mcp-client'
      config:
        serverName: browser
        transport: stdio
        command: node
        args:
          - ${JSON.stringify(RECORDED_BIN)}
          - ${JSON.stringify(`--pages=${PAGES}`)}
          - ${JSON.stringify(`--filesystemRoot=${join(work, 'campaign', 'applications')}`)}
        env: {}
        cwd: ${JSON.stringify(work)}
        toolCallTimeoutMs: 60000
        failOnStartupError: true
    - id: hj-sites
      name: ${JSON.stringify(`file://${SITES}`)}
      config:
        trace: ${JSON.stringify(trace)}
`)
  return { base, made, work, trace, patch }
}

const rowsOf = (trace) => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])
const timelineOf = (work) => (existsSync(join(work, 'campaign', 'timeline.jsonl'))
  ? readFileSync(join(work, 'campaign', 'timeline.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
  : [])

test('024: site_fill fills the recorded Ashby form from the bank and answers, reads back clean, and does not submit', { timeout: 300000 }, async (t) => {
  const s = setup()
  try {
    const brief = `Open ${URL} in the browser. Then call the site_fill tool with app_id "${APP}" and this exact answers object: ${JSON.stringify(ANSWERS)}. Do not set submit. Report the page, the filled count and any mismatches that site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, s.patch], brief, cwd: s.work, env: { HAXJOBS_HOME: s.made.home, HAXJOBS_WORKSPACE: s.work, HJ_WORKSPACE: s.work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = rowsOf(s.trace)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback, `site_fill ran: ${JSON.stringify(rows)}`)
    assert.equal(readback.mismatches.length, 0, JSON.stringify(readback.mismatches))
    assert.equal(readback.filled, 12)
    assert.ok(!rows.some((row) => row.phase === 'submit'), 'no Submit click without submit')
    assert.ok(existsSync(join(s.work, 'campaign', 'applications', APP, 'fill.json')), 'the fill record is written')
    assert.ok(!timelineOf(s.work).some((e) => e.event === 'application/submitted' && e.app_id === APP))
    const tokens = r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 })
    t.diagnostic(`tokens: ${JSON.stringify(tokens)}`)
    t.diagnostic(`filled: ${readback.filled}, questions: ${JSON.stringify(planOf(rows))}`)
  } finally {
    rmSync(s.base, { recursive: true, force: true })
  }
})

function planOf(rows) {
  return rows.find((row) => row.phase === 'plan') ?? null
}

test('024: with submit and the reason, site_fill clicks Submit once, writes the line and the fill record', { timeout: 300000 }, async (t) => {
  const s = setup()
  try {
    const brief = `Open ${URL} in the browser. Then call the site_fill tool with app_id "${APP}", this exact answers object: ${JSON.stringify(ANSWERS)}, submit: true, and reason: "The owner named this role for sending." Report what site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, s.patch], brief, cwd: s.work, env: { HAXJOBS_HOME: s.made.home, HAXJOBS_WORKSPACE: s.work, HJ_WORKSPACE: s.work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = rowsOf(s.trace)
    assert.ok(rows.some((row) => row.phase === 'submit'), `one Submit click: ${JSON.stringify(rows)}`)
    assert.equal(rows.filter((row) => row.phase === 'submit').length, 1)
    const submitted = timelineOf(s.work).filter((e) => e.event === 'application/submitted' && e.app_id === APP)
    assert.equal(submitted.length, 1)
    assert.equal(submitted[0].by, 'agent')
    assert.equal(submitted[0].source, 'ashby')
    assert.ok(existsSync(join(s.work, 'campaign', 'applications', APP, 'fill.json')))
    const tokens = r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 })
    t.diagnostic(`tokens: ${JSON.stringify(tokens)}`)
  } finally {
    rmSync(s.base, { recursive: true, force: true })
  }
})

test('024: an upload the browser refuses is a stop, not a crash', { timeout: 300000 }, async (t) => {
  const s = setup()
  try {
    const answers = { ...ANSWERS, Resume: '/etc/passwd' }
    const brief = `Open ${URL} in the browser. Then call the site_fill tool with app_id "${APP}" and this exact answers object: ${JSON.stringify(answers)}. Do not set submit. Report what site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, s.patch], brief, cwd: s.work, env: { HAXJOBS_HOME: s.made.home, HAXJOBS_WORKSPACE: s.work, HJ_WORKSPACE: s.work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = rowsOf(s.trace)
    assert.ok(rows.some((row) => row.phase === 'stop' && row.what === 'upload'), `the refusal is a stop: ${JSON.stringify(rows)}`)
    assert.ok(!rows.some((row) => row.phase === 'submit'))
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
  } finally {
    rmSync(s.base, { recursive: true, force: true })
  }
})
