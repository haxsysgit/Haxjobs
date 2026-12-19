// Plan 038 S6 proof: staged declaration review. The first site_fill with review_declarations: true fills the form and
// stops with the exact declaration labels and an approval token; a second call with owner_approved equal to that token
// ticks the review boxes, reads back clean and records the owner approval in fill.json, without submitting.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { mkdirSync } from 'node:fs'
import * as mitie from '../../../../hj/sites/mitie.mjs'
import { makeOwner } from '../../../../lab/fixtures/make.mjs'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-sites', 'index.js')
const PAGE = JSON.parse(readFileSync(join(PAGES, 'mitie', 'cleaner-107831.json'), 'utf8'))
const URL = PAGE.url
const APP = '2026-11-27-mitie-cleaner-107831'
function setup() {
  const base = mkdtempSync(join(tmpdir(), 'hj-declaration-review-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
  const send = join(work, 'campaign', 'applications', APP, 'send')
  mkdirSync(send, { recursive: true })
  writeFileSync(join(send, 'Sam_Okafor_CV.pdf'), '%PDF-1.4\nfixture\n')
  const cv = join(send, 'Sam_Okafor_CV.pdf')
  const fields = mitie.readForm(PAGE.root).fields
  const ANSWERS = Object.fromEntries(fields.filter((f) => f.kind !== 'checkbox').map((f) => [f.label, f.kind === 'file' ? cv : f.kind === 'yes_no' ? true : f.kind === 'choice' ? 'LinkedIn' : 'Fixture answer']))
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
  return { base, made, work, trace, patch, ANSWERS }
}
const rowsOf = (trace) => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

test('038 S6: declarations stage for owner review and tick only with the matching approval token', { timeout: 300000 }, async (t) => {
  const s = setup()
  try {
    const brief = `Open ${URL} in the browser. Then call site_fill with app_id "${APP}" and this exact answers object: ${JSON.stringify(s.ANSWERS)}, and review_declarations: true (do not set submit). It will stop at declaration_review and return an approval_token and the declarations. The owner has approved those exact declarations: call site_fill again with the same app_id and answers, review_declarations: true, and owner_approved set to that exact approval_token. Report the final site_fill result, word for word.`
    const r = runHeadless({ patches: [OVERLAY, s.patch], brief, cwd: s.work, env: { HAXJOBS_HOME: s.made.home, HAXJOBS_WORKSPACE: s.work, HJ_WORKSPACE: s.work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = rowsOf(s.trace)
    const review = rows.find((row) => row.phase === 'declaration_review')
    assert.ok(review, `staged review happened: ${JSON.stringify(rows)}`)
    assert.ok(review.labels.length > 0 && /^[a-f0-9]{64}$/.test(review.token), JSON.stringify(review))
    const approved = rows.find((row) => row.phase === 'declaration_approved')
    assert.ok(approved, `owner approval accepted: ${JSON.stringify(rows)}`)
    assert.equal(approved.token, review.token)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback && readback.mismatches.length === 0, JSON.stringify(readback))
    assert.ok(!rows.some((row) => row.phase === 'submit'), 'no submit in a review-only run')
    const fill = JSON.parse(readFileSync(join(s.work, 'campaign', 'applications', APP, 'fill.json'), 'utf8'))
    assert.equal(fill.declarations?.approved, true)
    assert.equal(fill.declarations?.approval_token, review.token)
    assert.ok(fill.declarations?.review?.length > 0)
    t.diagnostic(`review labels: ${JSON.stringify(review.labels)}`)
  } finally { if (process.env.KEEP_BASE) process.stderr.write('BASE=' + s.base + '\n'); else rmSync(s.base, { recursive: true, force: true }) }
})
