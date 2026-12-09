// Plan 024 slice 3 proof: Eploy's registration page, then the OCS form, filled to review by code through the plugin.
// The registration page's Google click leads to the recorded OCS form (the recorded backend's next map); no real site
// and no real account is touched.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import * as eploy from '../../../../hj/sites/eploy.mjs'
import { makeOwner } from '../../../../lab/fixtures/make.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'haxjobs-sites', 'index.js')
const OCS = JSON.parse(readFileSync(join(PAGES, 'eploy', 'ocs-cleaner-dagenham.json'), 'utf8'))
const REGISTER = JSON.parse(readFileSync(join(PAGES, 'eploy', 'registration.json'), 'utf8'))
const APP = '2026-11-19-ocs-cleaner-dagenham-68796'
const ANSWERS = Object.fromEntries(eploy.readForm(OCS.root).fields
  .filter((f) => f.kind !== 'file')
  .map((f) => [f.label, f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'Prefer not to say' : 'Fixture answer']))

test('024: Eploy registers with Google, then fills the OCS form and reads it back clean', { timeout: 300000 }, async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'hj-eploy-contract-'))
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
  try {
    const brief = `Open ${REGISTER.url} in the browser. Then call the site_fill tool with app_id "${APP}" and this exact answers object: ${JSON.stringify(ANSWERS)}. Do not set submit. Report the page, the filled count and any mismatches that site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, patch], brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    assert.ok(rows.some((row) => row.phase === 'google'), `the Google click: ${JSON.stringify(rows)}`)
    const plan = rows.find((row) => row.phase === 'plan')
    assert.ok(plan, `site_fill planned: ${JSON.stringify(rows)}`)
    assert.equal(plan.fields, 28)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback, `read-back ran: ${JSON.stringify(rows)}`)
    assert.equal(readback.mismatches.length, 0, JSON.stringify(readback.mismatches))
    assert.equal(readback.filled, 28)
    assert.ok(!rows.some((row) => row.phase === 'submit'))
    assert.ok(existsSync(join(work, 'campaign', 'applications', APP, 'fill.json')))
    const timeline = existsSync(join(work, 'campaign', 'timeline.jsonl')) ? readFileSync(join(work, 'campaign', 'timeline.jsonl'), 'utf8') : ''
    assert.doesNotMatch(timeline, new RegExp(`"app_id":"${APP}".*application/submitted`))
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
