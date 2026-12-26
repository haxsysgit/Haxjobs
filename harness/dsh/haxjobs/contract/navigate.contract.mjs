// Plan 022 slice 4: the plugin contract test, live. A HaxJobs plugin is loaded into a real DSH composition with the
// recorded browser, and the test proves the event shapes and the inject message against DSH's own services.
//
// Run it alone (it spends a model call): node --test harness/dsh/haxjobs/contract/*.contract.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { runHeadless } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const OVERLAY = join(REPO, 'lab', 'dsh-test', 'overlay.yml')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const ECHO = join(import.meta.dirname, 'echo-plugin', 'index.js')
const URL = 'https://jobs.ashbyhq.com/exampleco3/572a6fb9-7a31-455f-a701-ab6dd8598f66/application'

function composition() {
  const home = mkdtempSync(join(tmpdir(), 'hj-contract-'))
  const work = join(home, 'ws')
  mkdirSync(work)
  const trace = join(home, 'trace.jsonl')
  const patch = join(home, 'contract.yml')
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
    - id: contract-echo
      name: ${JSON.stringify(`file://${ECHO}`)}
      config:
        trace: ${JSON.stringify(trace)}
`)
  return { home, work, trace, patch }
}

const tokensOf = (events) => events
  .filter((e) => e?.phase === 'step_end' && e.usage)
  .reduce((sum, e) => ({
    input: sum.input + (e.usage.inputTokens ?? 0),
    output: sum.output + (e.usage.outputTokens ?? 0),
    cacheRead: sum.cacheRead + (e.usage.cacheReadTokens ?? 0),
  }), { input: 0, output: 0, cacheRead: 0 })

test('022: a plugin sees a browser call inside real DSH and its line reaches the answer', { timeout: 300000 }, async (t) => {
  const c = composition()
  try {
    // The injected message arrives as a new user message, not inside the page; say so, or a literal model hunts the page.
    const brief = `Call the browser tool mcp__browser__navigate_page with url ${URL}. After that call a new user message beginning "[contract] saw" will arrive. Answer with that line, word for word, and nothing else.`
    const r = runHeadless({ patches: [OVERLAY, c.patch], brief, cwd: c.work })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 2000)}`)
    assert.ok(existsSync(c.trace), 'the plugin wrote its trace')
    const rows = readFileSync(c.trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
    const nav = rows.filter((row) => String(row.name).endsWith('navigate_page'))
    assert.ok(nav.length >= 1, `the plugin saw a navigate_page call: ${JSON.stringify(rows)}`)
    assert.equal(nav[0].url, URL)
    assert.equal(nav[0].parent, false)
    assert.ok(rows.some((row) => row.injected), 'the plugin injected its line')
    assert.match(r.final, /\[contract\] saw https:\/\/jobs\.ashbyhq\.com\/exampleco3\//)
    const tokens = tokensOf(r.events)
    assert.ok(tokens.input > 0, 'the run reported its tokens')
    t.diagnostic(`tokens: ${JSON.stringify(tokens)}`)
  } finally {
    rmSync(c.home, { recursive: true, force: true })
  }
})

test('022: the same call inside run_code reaches the plugin with parent set', { timeout: 300000 }, async (t) => {
  const c = composition()
  try {
    const brief = `Use the run_code tool to call the browser tool mcp__browser__navigate_page with url ${URL}. After that call a new user message beginning "[contract] saw" will arrive. Answer with that line, word for word, and nothing else.`
    const r = runHeadless({ patches: [OVERLAY, c.patch], brief, cwd: c.work })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 2000)}`)
    const rows = existsSync(c.trace) ? readFileSync(c.trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    if (!rows.some((row) => row.name === 'run_code')) {
      t.skip('the headless profile had no run_code tool in this run')
      return
    }
    const nav = rows.filter((row) => String(row.name).endsWith('navigate_page'))
    assert.ok(nav.length >= 1, `the plugin saw a navigate_page call: ${JSON.stringify(rows)}`)
    assert.equal(nav[0].parent, true)
    t.diagnostic(`tokens: ${JSON.stringify(tokensOf(r.events))}`)
  } finally {
    rmSync(c.home, { recursive: true, force: true })
  }
})

test('022: with no DSH account the contract run says it is not signed in', { timeout: 120000 }, async () => {
  const c = composition()
  const home = mkdtempSync(join(tmpdir(), 'hj-noaccount-'))
  try {
    const brief = 'Say one word.'
    await assert.rejects(
      () => Promise.resolve().then(() => runHeadless({ patches: [OVERLAY, c.patch], brief, cwd: c.work, env: { HOME: home, HAXJOBS_DSH_HOME: join(home, '.dsh') } })),
      /not signed in to DeepSeek/i,
    )
  } finally {
    rmSync(c.home, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
