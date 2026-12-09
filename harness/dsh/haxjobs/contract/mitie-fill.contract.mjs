// Plan 024 slice 4 proof: the Mitie adapter through site_fill. A recorded quick-apply form, the terms/privacy/right-to-work
// boxes ticked by code, every field read back, no Submit click.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import * as mitie from '../../../../hj/sites/mitie.mjs'
import { makeOwner } from '../../../../lab/fixtures/make.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'haxjobs-sites', 'index.js')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'mitie', 'cleaner-107831.json'), 'utf8'))
const APP = '2026-11-27-mitie-cleaner-107831'

test('024: Mitie filled by code, its declarations ticked and every field read back', { timeout: 300000 }, async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'hj-mitie-contract-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
  const send = join(work, 'campaign', 'applications', APP, 'send')
  mkdirSync(send, { recursive: true })
  writeFileSync(join(send, 'Sam_Okafor_CV.pdf'), '%PDF-1.4\nfixture\n')
  const cv = join(send, 'Sam_Okafor_CV.pdf')
  const fields = mitie.readForm(PAGE.root).fields
  const answers = Object.fromEntries(fields
    .filter((f) => f.kind !== 'checkbox')
    .map((f) => [f.label, f.kind === 'file' ? cv : f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'LinkedIn' : 'Fixture answer']))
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
    const brief = `Open ${PAGE.url} in the browser. Then call the site_fill tool with app_id "${APP}" and this exact answers object: ${JSON.stringify(answers)}. Do not set submit. Report the page, the filled count and any mismatches that site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, patch], brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    const plan = rows.find((row) => row.phase === 'plan')
    assert.ok(plan, `site_fill planned: ${JSON.stringify(rows)}`)
    assert.equal(plan.fields, 16)
    assert.equal(plan.tick, 3)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback, `read-back ran: ${JSON.stringify(rows)}`)
    assert.equal(readback.mismatches.length, 0, JSON.stringify(readback.mismatches))
    assert.equal(readback.filled, plan.steps)
    assert.ok(!rows.some((row) => row.phase === 'submit'))
    assert.ok(existsSync(join(work, 'campaign', 'applications', APP, 'fill.json')))
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
    t.diagnostic(`plan: ${JSON.stringify(plan)}`)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
