// Plan 024 slice 1: prove a HaxJobs tool can drive the browser through DSH.
// Hax opens the recorded Ashby form, calls site_fill, and site_fill itself calls the browser's MCP tools through
// ctx.tools.execute; the page title comes back in Hax's answer.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { runHeadless, OVERLAY } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const SITES = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-sites', 'index.js')
const URL = 'https://jobs.ashbyhq.com/exampleco3/572a6fb9-7a31-455f-a701-ab6dd8598f66/application'
const TITLE = 'AI Engineer @ Exampleco3'

test('024: a HaxJobs tool can drive the browser through DSH', { timeout: 300000 }, async (t) => {
  const home = mkdtempSync(join(tmpdir(), 'hj-sites-contract-'))
  const work = join(home, 'ws')
  mkdirSync(work)
  const trace = join(home, 'sites-trace.jsonl')
  const patch = join(home, 'sites.yml')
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
    const brief = `Open ${URL} in the browser, then call the site_fill tool with app_id "exampleco3-ai-engineer". Tell me the page and the questions site_fill returned, word for word, and nothing else.`
    const r = runHeadless({ patches: [OVERLAY, patch], brief, cwd: work })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    assert.ok(existsSync(trace), 'the plugin wrote its trace')
    const rows = readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((line) => JSON.parse(line))
    assert.ok(rows.length >= 1, 'site_fill ran')
    assert.ok(rows.some((row) => row.phase === 'plan' && row.fields >= 1), `site_fill read the form: ${JSON.stringify(rows)}`)
    assert.ok(!rows.some((row) => row.phase === 'no_page' && /unknown tool/.test(String(row.error))), 'no nested-tool failure')
    assert.match(r.final, /Resume|question/i)
    t.diagnostic(`trace: ${JSON.stringify(rows).slice(0, 800)}`)
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((s, e) => ({ input: s.input + (e.usage.inputTokens ?? 0), output: s.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
