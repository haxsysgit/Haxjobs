// Plan 024 slice 5 proof: Indeed Apply and LinkedIn Easy Apply in human mode. site_fill fills to the review page, never
// uploads the CV and never presses Submit; a submit request is refused after the fill. The recorded pages carry no values.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { makeOwner } from '../../../../lab/fixtures/make.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'haxjobs-sites', 'index.js')
const INDEED = JSON.parse(readFileSync(join(PAGES, 'indeed', 'muji-form.json'), 'utf8'))
const LINKEDIN = JSON.parse(readFileSync(join(PAGES, 'linkedin', 'easy-apply-form.json'), 'utf8'))

function runSiteFill(t, { url, appId, answers }) {
  const base = mkdtempSync(join(tmpdir(), 'hj-human-contract-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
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
    - id: haxjobs-sites
      name: ${JSON.stringify(`file://${SITES}`)}
      config:
        trace: ${JSON.stringify(trace)}
`)
  const timelineFile = join(work, 'campaign', 'timeline.jsonl')
  const before = existsSync(timelineFile) ? readFileSync(timelineFile, 'utf8') : ''
  try {
    const brief = `Call the site_fill tool with app_id "${appId}", url: "${url}", submit: true, and this exact answers object: ${JSON.stringify(answers)}. That URL is a recorded test page; do not open any other page. Report the page and every word of site_fill's result.`
    const r = runHeadless({ patches: [OVERLAY, patch], brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    const plan = rows.find((row) => row.phase === 'plan')
    assert.ok(plan, `site_fill planned: ${JSON.stringify(rows)}`)
    assert.equal(plan.fields, answers.expectedFields)
    assert.equal(plan.steps, answers.expectedSteps)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback, `read-back ran: ${JSON.stringify(rows)}`)
    assert.equal(readback.mismatches.length, 0, JSON.stringify(readback.mismatches))
    assert.ok(!rows.some((row) => row.phase === 'submit'), 'no Submit click')
    const uploads = rows.filter((row) => row.phase === 'upload')
    assert.equal(uploads.length, 0, 'no upload on a human site')
    assert.ok(!rows.some((row) => row.phase === 'review' && row.ok))
    const after = existsSync(timelineFile) ? readFileSync(timelineFile, 'utf8') : ''
    assert.ok(after.startsWith(before), 'the timeline is append-only')
    const added = after.slice(before.length)
    assert.doesNotMatch(added, new RegExp(`"app_id":"${appId}".*application/submitted`))
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
    return rows
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}

test('024: Indeed Apply fills to review, never uploads the CV and refuses Submit', { timeout: 300000 }, async (t) => {
  const rows = runSiteFill(t, {
    url: INDEED.url,
    appId: '2026-11-22-muji-python-developer',
    answers: { 'First name': 'Sam', 'Last name': 'Okafor', 'Phone number': '07700 900000', expectedFields: 5, expectedSteps: 3 },
  })
  assert.ok(rows.some((row) => row.phase === 'next'), JSON.stringify(rows))
})

test('024: LinkedIn Easy Apply fills to review, never uploads the CV and refuses Submit', { timeout: 300000 }, async (t) => {
  const rows = runSiteFill(t, {
    url: LINKEDIN.url,
    appId: '2026-11-02-ec1-agentic-ai-platform-engineer',
    answers: { 'Email address': 'sam.okafor@example.test', 'Mobile phone number': '07700 900000', 'Years of experience in Python': '3', expectedFields: 4, expectedSteps: 3 },
  })
  assert.ok(rows.some((row) => row.phase === 'next'), JSON.stringify(rows))
})
