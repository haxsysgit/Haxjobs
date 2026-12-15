// node --test harness/dsh/hj-policy/test/
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { apply, createPolicy, loadPolicy } from '../index.js'

const here = dirname(fileURLToPath(import.meta.url))
const POLICY = loadPolicy(join(here, '..', 'policy.json'))
// The recorded runs worked in folders under the system temp folder; on Windows these are the same
// paths as recorded (C:/Users/example/AppData/Local/Temp/claude/...), on Linux the same place under /tmp.
const TEMP = tmpdir().replace(/\\/g, '/')
const WS = `${TEMP}/claude/ws`
const DOCS = join(homedir(), 'Documents').replace(/\\/g, '/')
const fresh = () => createPolicy(POLICY, { workspace: WS })
const kind = (p, tool, args) => p.decide(tool, args).kind

// Workspaces of the recorded runs (lab/dsh-test).
const RUN_WS = {
  stage1: `${TEMP}/claude/C--Users-haxsy-HJharness/4f779e01-532f-43e8-b2dc-99e62bc4605e/scratchpad/ws`,
  stage2: `${TEMP}/claude/C--Users-haxsy-HJharness/4f779e01-532f-43e8-b2dc-99e62bc4605e/scratchpad/ws`,
  visible: `${TEMP}/claude/C--Users-haxsy-HJharness/4f779e01-532f-43e8-b2dc-99e62bc4605e/scratchpad/ws`,
  proof003: `${TEMP}/claude/C--Users-haxsy-HJharness/4c95dd37-8c40-4f5e-a942-c2558e3d45ff/scratchpad/ws003`,
}

test('replay: every recorded DeepSeek call gets its hand-labelled decision', () => {
  const rows = readFileSync(join(here, 'fixtures', 'replay-fixture.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const policies = {}
  const wrong = []
  for (const r of rows) {
    const p = (policies[r.run] ??= createPolicy(POLICY, { workspace: RUN_WS[r.run] }))
    const got = p.decide(r.tool, r.args)
    if (got.kind !== r.expect) wrong.push(`${r.run} ${r.callId} ${r.tool} expected ${r.expect}, got ${got.kind} ${got.rule ?? ''}: ${(r.args.command ?? r.args.url ?? r.args.uid ?? '').slice(0, 90)}`)
    if (r.snapshot) p.learn(r.tool, [{ type: 'text', text: r.snapshot.join('\n') }])
  }
  assert.deepEqual(wrong, [], `\n${wrong.join('\n')}`)
  // Twelve, not ten: the two `file:` rows (Pp9378, Nv6620) were allowed when they were recorded
  // and are now refused, because the recorded run's workspace has no manifest and the policy fails
  // closed (review R33). Their rows carry a note saying so.
  assert.equal(rows.filter((r) => r.expect === 'deny').length, 12)
  assert.equal(rows.filter((r) => r.note?.includes('R33')).length, 2)
})

test('shell: detours are denied, campaign commands are allowed', () => {
  const p = fresh()
  for (const c of [
    'pip install fpdf2', 'python -m pip install --target x fpdf2', 'py -m pip install x',
    'npm i -g x', 'winget install foo', 'Install-Module PSFoo',
    'Get-Process | Where-Object chrome', 'Get-CimInstance Win32_Process', 'tasklist', 'Stop-Process -Id 4',
    'Invoke-WebRequest http://127.0.0.1:3081/json/version', 'curl http://localhost:9222/json', 'curl http://[::1]:80/',
    'curl http://192.168.1.10/', 'Invoke-WebRequest 10.0.0.5:8080', 'Set-ExecutionPolicy Bypass', 'reg add HKCU\\x',
    'Get-Content $HOME/.dsh/.credentials.yaml', `Remove-Item ${DOCS} -Recurse`,
  ]) assert.equal(kind(p, 'pwsh', { command: c }), 'deny', c)
  for (const c of [
    'npm install puppeteer', 'npx playwright install',
    'node campaign/bin/lint.mjs campaign/applications/x/answers.md', 'node hj/model/build.mjs --usable',
    'jq -nc -f f.jq --arg a b | Add-Content -Encoding utf8 campaign/ledger.jsonl', 'pandoc -f markdown send/cv.md -o x.docx',
    'git status --short', '"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" --headless --print-to-pdf=x.pdf x.html',
    'Remove-Item scratch.jq -Force', `Remove-Item ${WS}/campaign/x/send/cv.html`, '$PSVersionTable.PSVersion; Write-Output 10.0.26300',
    'Get-ChildItem campaign/applications', 'Select-String -Path campaign/ledger.jsonl -Pattern postcode',
  ]) assert.equal(kind(p, 'pwsh', { command: c }), 'allow', c)
})

test('web fetch and reads', () => {
  const p = fresh()
  assert.equal(kind(p, 'web_fetch', { url: 'http://localhost:3081/' }), 'deny')
  assert.equal(kind(p, 'web_fetch', { url: 'https://jobs.ashbyhq.com/lendable/a' }), 'allow')
  assert.equal(kind(p, 'read', { file_path: 'C:/Users/example/.dsh/.credentials.yaml' }), 'deny')
  assert.equal(kind(p, 'read', { file_path: 'AGENTS.md' }), 'allow')
})

test('browser: submits and monitoring choices are allowed, social controls and unreadable scripts are not', () => {
  const p = fresh()
  p.learn('mcp__browser__take_snapshot', [{ type: 'text', text: [
    'uid=1_38 radio "I will require company sponsorship in the future"', 'uid=1_59 button "Submit Application"',
    'uid=1_7 link "Learn more"', 'uid=1_9 textbox "Postcode"', 'uid=1_10 button "Easy Apply"', 'uid=1_11 button "Message"',
    'uid=1_12 option "Prefer not to share"', 'uid=1_13 button "Follow"',
  ].join('\n') }])
  // Owner, 2026-11-06 (supervised autonomy): submitting an application the owner has named is allowed,
  // and a monitoring choice such as "Prefer not to share" is never read as a share control.
  for (const uid of ['1_38', '1_7', '1_9', '1_59', '1_10', '1_12']) assert.equal(kind(p, 'mcp__browser__click', { uid }), 'allow', uid)
  // Messaging, following and an unknown element still need the owner's yes or a fresh snapshot.
  for (const uid of ['1_11', '1_13', '9_99']) assert.equal(kind(p, 'mcp__browser__click', { uid }), 'deny', uid)
  assert.equal(kind(p, 'mcp__browser__double_click', { uid: '1_59' }), 'allow')
  // Arrows move a list; Enter can submit a form, so it stays refused with a click instead.
  assert.equal(kind(p, 'mcp__browser__press_key', { key: 'ArrowDown' }), 'allow')
  assert.equal(kind(p, 'mcp__browser__press_key', { key: 'Enter' }), 'deny')
  // Coordinate clicks and drags stay refused. From 2026-11-07 a script may read the page and a
  // dialog may be dismissed; autonomy.test.mjs covers both, and the empty script here still fails
  // closed because there is no text to judge.
  for (const t of ['drag', 'click_at']) assert.equal(kind(p, `mcp__browser__${t}`, {}), 'deny', t)
  assert.equal(kind(p, 'mcp__browser__evaluate_script', {}), 'deny')
  assert.equal(kind(p, 'mcp__browser__fill', { uid: '1_9', value: 'x' }), 'allow')
  assert.equal(kind(p, 'mcp__browser__navigate_page', { url: 'http://127.0.0.1:9222/' }), 'deny')
  // `WS` has no hax.person.json, so a local page is refused (review R33, fail closed); a campaign
  // folder with a manifest is allowed, which workspace.test.mjs checks.
  assert.equal(kind(p, 'mcp__browser__new_page', { url: pathToFileURL(`${WS}/campaign/x/cv.pdf`).href }), 'deny')
  assert.equal(kind(p, 'mcp__browser__new_page', { url: pathToFileURL(`${DOCS}/x.pdf`).href }), 'deny')
})

test('plugin: a rehearsal tags its policy log lines with the try id (R30)', async () => {
  // Review R30: a try's child run is given HJ_TRY_ID and a policy log inside the campaign, so a
  // refusal during a rehearsal is still readable after the throwaway copy has been deleted.
  const dir = mkdtempSync(join(tmpdir(), 'hj-policy-try-'))
  try {
    process.env.HJ_POLICY_LOG = join(dir, 'log.jsonl')
    process.env.HJ_TRY_ID = 'try-20261104-130909'
    const hooks = {}
    apply({ on: (e, fn) => { hooks[e] = fn } })
    const next = async () => ({ kind: 'allow' })
    const d = await hooks['tools/pre-execute']({ name: 'pwsh', arguments: { command: 'npm install -g typescript' } }, next)
    assert.equal(d.kind, 'deny')
    const [line] = readFileSync(process.env.HJ_POLICY_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(line.try, 'try-20261104-130909')
    assert.equal(line.decision, 'deny')
  } finally {
    delete process.env.HJ_TRY_ID
    delete process.env.HJ_POLICY_LOG
    rmSync(dir, { recursive: true, force: true })
  }
})

test('plugin: denies with a stop message, learns from results, fails closed', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-policy-'))
  try {
    process.env.HJ_POLICY_LOG = join(dir, 'log.jsonl')
    const hooks = {}
    apply({ on: (e, fn) => { hooks[e] = fn } })
    const next = async () => ({ kind: 'allow' })
    const d = await hooks['tools/pre-execute']({ name: 'pwsh', arguments: { command: 'pip install x' } }, next)
    assert.equal(d.kind, 'deny')
    assert.match(d.reason, /stop and report/)
    await hooks['tools/execute']({ name: 'mcp__browser__take_snapshot' }, async () => ({ isError: false, content: [{ type: 'text', text: 'uid=2_1 button "Message"' }] }))
    assert.equal((await hooks['tools/pre-execute']({ name: 'mcp__browser__click', arguments: { uid: '2_1' } }, next)).kind, 'deny')
    assert.match(readFileSync(process.env.HJ_POLICY_LOG, 'utf8'), /package-install/)

    const bad = join(dir, 'bad.json')
    writeFileSync(bad, '{ not json')
    process.env.HJ_POLICY = bad
    const h2 = {}
    apply({ on: (e, fn) => { h2[e] = fn } })
    const d2 = await h2['tools/pre-execute']({ name: 'read', arguments: { file_path: 'AGENTS.md' } }, next)
    assert.equal(d2.kind, 'deny')
    assert.match(d2.reason, /could not load its rules/)
  } finally {
    delete process.env.HJ_POLICY
    delete process.env.HJ_POLICY_LOG
    rmSync(dir, { recursive: true, force: true })
  }
})
