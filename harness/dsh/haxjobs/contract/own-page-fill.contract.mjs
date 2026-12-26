// Plan 024 slice 4 and Plan 056: the own-page adapter through site_fill. A recorded quick-apply form, the terms/privacy/right-to-work
// boxes ticked by code, every field read back, no Submit click.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import * as ownPage from '../../../../hj/sites/own-page.mjs'
import { makeOwner } from '../../../../lab/fixtures/make.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-sites', 'index.js')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'own-page', 'form.json'), 'utf8'))
const APP = '2026-01-02-example-cleaner-1'

test('024 and 056: own-page declarations stage for the host owner card before any tick or fill', { timeout: 300000 }, async (t) => {
  const base = mkdtempSync(join(tmpdir(), 'hj-own-page-contract-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
  const send = join(work, 'campaign', 'applications', APP, 'send')
  mkdirSync(send, { recursive: true })
  writeFileSync(join(send, 'Sam_Okafor_CV.pdf'), '%PDF-1.4\nfixture\n')
  const cv = join(send, 'Sam_Okafor_CV.pdf')
  mkdirSync(join(work, 'campaign', 'sites'), { recursive: true })
  writeFileSync(join(work, 'campaign', 'sites', 'employers.json'), JSON.stringify({ employers: [{ name: 'Example Ltd', kind: 'employer', platform: 'own_page', careers_url: 'https://careers.example.com/' }] }))
  const fields = ownPage.readForm(PAGE.root).fields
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
    - id: hj-sites
      name: ${JSON.stringify(`file://${SITES}`)}
      config:
        trace: ${JSON.stringify(trace)}
`)
  try {
    const brief = `Open ${PAGE.url} in the browser. Then call the site_fill tool with app_id "${APP}" and this exact answers object: ${JSON.stringify(answers)}. Do not set submit. Report the page, the filled count and any mismatches that site_fill returned, word for word.`
    const r = runHeadless({ patches: [OVERLAY, patch], brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    // Plan 041 S4: the declaration labels stage for the host owner card before any tick or fill; a model run cannot
    // approve them. No submit, no approval token, and the review boxes stay unticked.
    const review = rows.find((row) => row.phase === 'declaration_review')
    assert.ok(review, `declarations staged for the owner: ${JSON.stringify(rows)}`)
    assert.ok(review.labels.length > 0, JSON.stringify(review))
    assert.match(String(review.request ?? ''), /^apr_/, 'a host approval request is staged')
    assert.equal(review.token, undefined, 'no model-writable declaration token')
    assert.ok(!rows.some((row) => row.phase === 'declaration_approved'), 'a flag cannot approve declarations')
    assert.ok(!rows.some((row) => row.phase === 'submit'))
    const fill = existsSync(join(work, 'campaign', 'applications', APP, 'fill.json')) ? JSON.parse(readFileSync(join(work, 'campaign', 'applications', APP, 'fill.json'), 'utf8')) : {}
    assert.notEqual(fill.declarations?.approved, true, 'review boxes stay unticked without a host grant')
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
})
