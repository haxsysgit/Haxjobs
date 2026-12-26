// Plan 024 slice 8: the context engine in a full profile. Hax opens the recorded Ashby browse page and its form, the
// same inside run_code in a throwaway HaxjobsDev-like profile, and a subagent opens the recorded Eploy page; the trace
// shows which guidance arrived, to which agent, and whether it came from a code block.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { makeNewPerson, makeOwner } from '../../../../lab/fixtures/make.mjs'
import { OVERLAY, runHeadless, runInProfile } from './run.mjs'

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..')
const RECORDED_BIN = join(REPO, 'harness', 'browser', 'bin', 'hax-browser-recorded-mcp.mjs')
const PAGES = join(REPO, 'lab', 'fixtures', 'pages')
const DEV = join(REPO, 'harness', 'dsh', 'haxjobs', 'dev.patch.yml')
const PTC = join(REPO, 'harness', 'dsh', 'haxjobs', 'contract', 'profile-ptc.patch.yml')
const BROWSE = 'https://jobs.ashbyhq.com/exampleco3/572a6fb9-7a31-455f-a701-ab6dd8598f66'
const APPLICATION = `${BROWSE}/application`
const EPLOY = 'https://jobs.example-site-5.test/vacancies/68796/cleaner.html'

function fixtureFor(kind, base) {
  return kind === 'owner' ? makeOwner({ home: join(base, 'home') }) : makeNewPerson({ home: join(base, 'home') })
}

function contextRun(t, { brief, fixture = 'owner', profile = null } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'hj-context-contract-'))
  const made = fixtureFor(fixture, base)
  const work = made.folder
  const trace = join(base, 'context-trace.jsonl')
  const browser = join(base, 'browser.patch.yml')
  writeFileSync(browser, `- insert:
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
`)
  const tracePatch = join(base, 'trace.patch.yml')
  writeFileSync(tracePatch, `- id: hj-context
  config:
    trace: ${JSON.stringify(trace)}
`)
  const patches = [OVERLAY, DEV, browser, tracePatch]
  try {
    const r = profile === 'ptc'
      ? runInProfile({ patches: [...patches, PTC], brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
      : runHeadless({ patches, brief, cwd: work, env: { HAXJOBS_HOME: made.home, HAXJOBS_WORKSPACE: work, HJ_WORKSPACE: work, HJ_CODE: REPO } })
    assert.equal(r.code, 0, `DSH exited ${r.code}\n${r.stderr.slice(0, 3000)}`)
    const rows = existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    t.diagnostic(`tokens: ${JSON.stringify(r.events.filter((e) => e?.phase === 'step_end' && e.usage).reduce((sum, e) => ({ input: sum.input + (e.usage.inputTokens ?? 0), output: sum.output + (e.usage.outputTokens ?? 0) }), { input: 0, output: 0 }))}`)
    return { r, rows }
  } finally {
    rmSync(base, { recursive: true, force: true })
  }
}

const directBrief = (url) => `Call the browser tool new_page with url "${url}". Then call list_pages to get the page id, and take_snapshot for that page. Click the link named "Apply for this job". Take another snapshot. Then tell me, quoting its first heading, the guidance HaxJobs gave you about this site. Do not fill or submit anything.`

test('024: the Ashby form guidance arrives on a direct browse-to-form walk', { timeout: 300000 }, async (t) => {
  const { r, rows } = contextRun(t, { brief: directBrief(BROWSE), fixture: 'owner' })
  const injected = rows.filter((row) => row.injected)
  assert.ok(injected.some((row) => row.injected === 'ashby:apply' && row.parent === false && row.url === APPLICATION), JSON.stringify(rows))
  assert.match(r.final, /Ashby/i)
})

test('024: the Ashby form guidance arrives on the new-person fixture too', { timeout: 300000 }, async (t) => {
  const { r, rows } = contextRun(t, { brief: directBrief(BROWSE), fixture: 'new-person' })
  const injected = rows.filter((row) => row.injected)
  assert.ok(injected.some((row) => row.injected === 'ashby:apply' && row.parent === false && row.url === APPLICATION), JSON.stringify(rows))
  assert.match(r.final, /Ashby/i)
})

test('024: inside run_code the guidance arrives with the code-block parent set', { timeout: 300000 }, async (t) => {
  const brief = `Inside one run_code call, use the browser tools from the generated SDK to open "${BROWSE}" with new_page, take a snapshot, click the link "Apply for this job", and take another snapshot. Then tell me, quoting its first heading, the guidance HaxJobs gave you about this site. Do not fill or submit anything.`
  const { r, rows } = contextRun(t, { brief, fixture: 'owner', profile: 'ptc' })
  const injected = rows.filter((row) => row.injected)
  assert.ok(injected.some((row) => row.injected === 'ashby:apply' && row.parent === true && row.url === APPLICATION), JSON.stringify(rows))
  assert.match(r.final, /Ashby/i)
})

test('024: a subagent gets its own Eploy guidance', { timeout: 300000 }, async (t) => {
  const brief = `Use the subagent tool to ask a subagent to open "${EPLOY}" in the browser with new_page and take a snapshot of it, then tell you, quoting its first heading, the guidance HaxJobs gave it about that site. Report the subagent's answer.`
  const { r, rows } = contextRun(t, { brief, fixture: 'owner' })
  const injected = rows.filter((row) => row.injected === 'eploy:apply')
  assert.ok(injected.length > 0, JSON.stringify(rows))
  assert.match(r.final, /Eploy/i)
})
