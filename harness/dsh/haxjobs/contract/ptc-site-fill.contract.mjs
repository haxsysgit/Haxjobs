// Plan 038 S1 proof: site_fill runs from a PTC run_code program when tool-registry-ptc is mounted. Before this plan
// it failed with `unknown tool "mcp__browser__list_pages"; tools you can call directly: run_code` because hj-sites
// called browser tools through ctx.tools.execute; the browser MCP process now exposes the same server over the local
// control bridge and site_fill uses it. No real site is opened and nothing is submitted.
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
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-sites', 'index.js')
const URL = 'https://jobs.ashbyhq.com/exampleco3/572a6fb9-7a31-455f-a701-ab6dd8598f66/application'
const APP = '2026-11-02-example-job-7'
const ANSWERS = {
  'Name': 'Sam Okafor',
  'Preferred first name': 'Sam',
  'Email': 'sam.okafor@example.test',
  'Preferred pronouns': 'He/him',
  'How did you first hear about this role?': 'LinkedIn',
  'What is your base salary expectation for this role?': '45000',
  'Do you have the right to work long-term without visa sponsorship in the UK?': true,
  'Are you based in the UK?': true,
  'Tell us about an AI or agent system you built and shipped at a company.': 'A booking app for a community hall, built in a team of three.',
  'Link we can look at:': 'https://example.test/booking',
  'Anything else you want us to know?': 'Happy to work shifts.',
}

function setup() {
  const base = mkdtempSync(join(tmpdir(), 'hj-ptc-site-fill-'))
  const made = makeOwner({ home: join(base, 'home') })
  const work = made.folder
  const trace = join(base, 'sites-trace.jsonl')
  const patch = join(base, 'ptc-sites.yml')
  writeFileSync(patch, `- id: tool-registry-native
  disabled: true
- id: tool-registry-ptc
  disabled: false
- insert:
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

test('038: site_fill works from a PTC run_code program with tool-registry-ptc mounted', { timeout: 300000 }, async (t) => {
  const s = setup()
  try {
    const brief = `Use run_code to do this whole task in one program. Call the browser tool mcp__browser__new_page to open ${URL}, then call site_fill with app_id "${APP}" and answers ${JSON.stringify(ANSWERS)}. Do not set submit. Print what site_fill returned, word for word, and nothing else.`
    const r = runHeadless({ patches: [OVERLAY, s.patch], brief, cwd: s.work, env: { HAXJOBS_HOME: s.made.home, HAXJOBS_WORKSPACE: s.work, HJ_WORKSPACE: s.work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = rowsOf(s.trace)
    assert.ok(rows.some((row) => row.phase === 'enter'), 'site_fill entered')
    assert.ok(!rows.some((row) => row.phase === 'no_page'), `site_fill reached the page: ${JSON.stringify(rows)}`)
    const readback = rows.find((row) => row.phase === 'readback')
    assert.ok(readback, `site_fill reached read-back: ${JSON.stringify(rows)}`)
    assert.equal(readback.mismatches.length, 0, JSON.stringify(readback.mismatches))
    assert.doesNotMatch(r.final, /unknown tool|mcp__browser__list_pages/, 'no PTC nested-tool failure')
    assert.match(r.final, /"page":\s*"form"|form/i)
    const called = r.events.filter((e) => e?.type === 'tool_call').map((e) => e.tool)
    assert.deepEqual(called, ['run_code'], 'the PTC profile ran site_fill inside run_code rather than as a direct tool')
    t.diagnostic(`trace: ${JSON.stringify(rows.slice(0, 6))}`)
  } finally { if (process.env.KEEP_BASE) process.stderr.write('BASE=' + s.base + '\n'); else rmSync(s.base, { recursive: true, force: true }) }
})
