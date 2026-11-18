// Plan 007 slice 4: fewer, sharper blocks. Deletes are allowed in the system temp folder and
// inside the campaign folder, except the person's files, .git, plans, deliverables, work logs,
// AGENTS.md, CLAUDE.md and the manifest. Anything else outside the campaign folder stays
// refused, with an `instead` hint (review R7). Written before the code.
//
// The first test replays the exact refusal from the slice 3 run (logs/policy/2026-11-04.jsonl,
// rule delete-outside-workspace, a folder under $env:TEMP): it must now be allowed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPolicy, loadPolicy } from '../index.js'

const POLICY = loadPolicy(join(import.meta.dirname, '..', 'policy.json'))
const fwd = (p) => p.replace(/\\/g, '/')
// Outside the fixture's campaign and temp folders on every OS (2026-11-18: on Linux 'C:/Users/...' is a
// relative path, so it resolved inside the campaign folder and the refusals under test never ran).
const DOCS = fwd(join(homedir(), 'Documents'))
const OLD = fwd(join(homedir(), 'HJharness-old', 'x'))
const SYSTEM = process.platform === 'win32' ? 'C:/Windows/Temp/x' : '/etc/x'
const OTHER_DISK = process.platform === 'win32' ? 'D:/backup' : '/mnt/backup'

/** A campaign folder with a manifest, and a separate temp folder, both thrown away after. */
function fixture({ tempDir = null } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'hj-policy-delete-'))
  const ws = join(base, 'ws')
  const temp = tempDir ?? join(base, 'temp')
  mkdirSync(join(ws, 'campaign', 'surfaces'), { recursive: true })
  mkdirSync(join(ws, 'model'), { recursive: true })
  mkdirSync(join(ws, 'campaign', 'applications'), { recursive: true })
  mkdirSync(join(ws, 'campaign', 'cv'), { recursive: true })
  mkdirSync(join(ws, 'plans'), { recursive: true })
  mkdirSync(join(ws, 'deliverables'), { recursive: true })
  mkdirSync(join(ws, 'worklog'), { recursive: true })
  mkdirSync(join(ws, '.git'), { recursive: true })
  mkdirSync(temp, { recursive: true })
  writeFileSync(join(ws, 'hax.person.json'), JSON.stringify({
    schema: 'hax.person/1',
    person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' },
    campaign: { id: 'c1' },
    paths: {
      applicant_model: 'Test_Person_Applicant_Model.json',
      model_sources: 'model',
      answer_bank: 'Test_Person_Answer_Bank.json',
      targeting: 'campaign/targeting.md',
      decisions: 'campaign/surfaces/DECISIONS.md',
      policy: 'campaign/surfaces/policy.json',
      person_rules: 'campaign/person-rules.md',
      cv_dir: 'campaign/cv',
      cv_style: 'campaign/cv/cv-style.html',
      applications: 'campaign/applications',
      ledger: 'campaign/ledger.jsonl',
      watch_inbox: 'campaign/watch/inbox',
    },
  }))
  const p = createPolicy(POLICY, { workspace: ws, tempDir: temp })
  const kind = (command) => p.decide('pwsh', { command }).kind
  const why = (command) => p.decide('pwsh', { command }).reason ?? ''
  const cleanup = () => rmSync(base, { recursive: true, force: true })
  return { ws: fwd(ws), temp: fwd(temp), kind, why, cleanup }
}

test('replay: the slice 3 temp-folder refusal is now allowed, and a file: URL is not read as a path', () => {
  const f = fixture({ tempDir: process.env.TEMP ?? tmpdir() })
  try {
    const command = `$out = Join-Path $env:TEMP 'hax-pack-check'
Remove-Item -Recurse -Force $out -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force -Path $out | Out-Null
node -e "console.log('file:///C:/Users/example/HJharness/hj/lib/pack.mjs')"`
    assert.equal(f.kind(command), 'allow', f.why(command))
    // The same delete with the path written out literally.
    assert.equal(f.kind(`Remove-Item -Recurse -Force $env:TEMP/hax-pack-check`), 'allow')
  } finally { f.cleanup() }
})

test('temp: folders under it are deletable, the temp folder itself is not', () => {
  const f = fixture()
  try {
    assert.equal(f.kind(`Remove-Item -Recurse -Force "${f.temp}/hax-pack-check"`), 'allow')
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.temp}/nested/deep`), 'allow')
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.temp}`), 'deny')
    assert.match(f.why(`Remove-Item -Recurse -Force ${f.temp}`), /temp/i)
    // Another folder whose name only starts with the temp folder's name is outside.
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.temp}-other`), 'deny')
  } finally { f.cleanup() }
})

test('campaign: ordinary files and folders inside are deletable', () => {
  const f = fixture()
  try {
    assert.equal(f.kind('Remove-Item scratch.jq -Force'), 'allow')
    assert.equal(f.kind('Remove-Item -Recurse -Force .\\tmp\\pack-check'), 'allow')
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.ws}/hj/tmp`), 'allow')
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.ws}/campaign/watch/tmp`), 'allow')
  } finally { f.cleanup() }
})

test('protected: the person\'s files, plans, deliverables, work logs, rules and git data stay', () => {
  const f = fixture()
  try {
    const protectedPaths = [
      'campaign/ledger.jsonl', 'Test_Person_Applicant_Model.json', 'Test_Person_Answer_Bank.json',
      'model', 'campaign/targeting.md', 'campaign/surfaces/DECISIONS.md', 'campaign/surfaces/policy.json',
      'campaign/person-rules.md', 'campaign/cv', 'campaign/applications', 'campaign/cv/cv-style.html',
      '.git', 'plans', 'deliverables', 'worklog/2026-11-04.md', 'WORKLOG.md', 'AGENTS.md', 'CLAUDE.md',
      'hax.person.json', 'campaign/watch/inbox',
    ]
    for (const rel of protectedPaths) {
      const command = `Remove-Item -Recurse -Force "${f.ws}/${rel}"`
      assert.equal(f.kind(command), 'deny', rel)
      assert.match(f.why(command), /delete-protected/, rel)
    }
    // Deleting a folder that holds a protected path would take it with it.
    for (const rel of ['campaign', '.']) {
      assert.equal(f.kind(`Remove-Item -Recurse -Force "${f.ws}/${rel}"`), 'deny', rel)
    }
    assert.equal(f.kind(`Remove-Item -Recurse -Force ${f.ws}`), 'deny')
  } finally { f.cleanup() }
})

test('outside: anything outside the campaign folder and the temp folder stays refused, with a hint', () => {
  const f = fixture()
  try {
    for (const p of [DOCS, OLD, SYSTEM, OTHER_DISK]) {
      assert.equal(f.kind(`Remove-Item -Recurse -Force ${p}`), 'deny', p)
      assert.match(f.why(`Remove-Item -Recurse -Force ${p}`), /delete-outside-workspace/)
    }
    // Environment variables are expanded, so a profile path is not a blind spot.
    assert.equal(f.kind('Remove-Item -Recurse -Force $env:USERPROFILE/Documents/x'), 'deny')
    assert.equal(f.kind('Remove-Item -Recurse -Force "$env:LOCALAPPDATA/x"'), 'deny')
    // The shell's home shorthand is the profile folder, never the campaign.
    assert.equal(f.kind('rm -rf ~'), 'deny')
    assert.equal(f.kind('rm -rf ~/Documents'), 'deny')
    // A variable assigned an absolute path is followed.
    assert.equal(f.kind(`$target = '${DOCS}'\nRemove-Item -Recurse -Force $target`), 'deny')
    // Only the flag and its value: not a delete of anything named.
    assert.equal(f.kind('Write-Output "no delete here"'), 'allow')
  } finally { f.cleanup() }
})

test('hints: a delete refusal says what to do instead, so it is not a dead end (R7)', () => {
  const f = fixture()
  try {
    for (const command of [`Remove-Item -Recurse -Force ${DOCS}`, `Remove-Item -Recurse -Force ${f.ws}/AGENTS.md`]) {
      const d = f.why(command)
      assert.match(d, /instead|not a block|carry on|write the new version|ask the owner/i, command)
    }
  } finally { f.cleanup() }
})

test('pipeline and switch forms: a delete that does not spell out its own target falls back to the statement', () => {
  const f = fixture()
  try {
    // A pipeline into Remove-Item has no argument of its own.
    assert.equal(f.kind(`Get-ChildItem ${DOCS}/x | Remove-Item -Recurse -Force`), 'deny')
    // -Name:value is a switch and its value at once.
    assert.equal(f.kind(`Remove-Item -LiteralPath:"${DOCS}/x" -Recurse`), 'deny')
    // A variable set by an expression is still followed to the absolute path in it.
    assert.equal(f.kind(`$p = [System.IO.Path]::GetFullPath('${DOCS}/x'); Remove-Item -Recurse $p`), 'deny')
    // A pipeline from a protected folder is protected too.
    assert.equal(f.kind('Get-ChildItem campaign/applications | Remove-Item -Recurse'), 'deny')
    assert.match(f.why('Get-ChildItem campaign/applications | Remove-Item -Recurse'), /delete-protected/)
    // Harmless pipelines in the campaign folder and in the temp folder still pass.
    assert.equal(f.kind('Get-ChildItem ./tmp | Remove-Item -Recurse'), 'allow', f.why('Get-ChildItem ./tmp | Remove-Item -Recurse'))
    assert.equal(f.kind(`Get-ChildItem ${f.temp}/hax-pack-check | Remove-Item -Recurse`), 'allow', f.why(`Get-ChildItem ${f.temp}/hax-pack-check | Remove-Item -Recurse`))
  } finally { f.cleanup() }
})

test('a temp assignment works on one line or two (R23)', () => {
  const f = fixture({ tempDir: process.env.TEMP ?? tmpdir() })
  try {
    const one = '$out = Join-Path $env:TEMP "hax-x"; Remove-Item -Recurse $out'
    const two = '$out = Join-Path $env:TEMP "hax-x"\nRemove-Item -Recurse $out'
    assert.equal(f.kind(one), 'allow', f.why(one))
    assert.equal(f.kind(two), 'allow', f.why(two))
  } finally { f.cleanup() }
})

test('a parenthesised Join-Path target is resolved the way an assignment is (R27)', () => {
  // The mailbox's case: the path is written inside the parentheses, so it used to be read as
  // three relative tokens and the delete looked like it pointed outside the campaign folder.
  // `$env:TEMP` is the real temp folder here, so the fixture's own temp folder is a subfolder.
  const tempFixture = fixture({ tempDir: process.env.TEMP ?? tmpdir() })
  try {
    const temp = `Remove-Item (Join-Path $env:TEMP 'hax-x') -Recurse -Force`
    assert.equal(tempFixture.kind(temp), 'allow', tempFixture.why(temp))
    const tempTwo = `Remove-Item -Recurse -Force (Join-Path $env:TEMP 'hax-x')`
    assert.equal(tempFixture.kind(tempTwo), 'allow', tempFixture.why(tempTwo))
  } finally { tempFixture.cleanup() }

  // A separate campaign folder outside the temp folder, so the protected rules apply.
  const f = fixture()
  try {
    const outside = `Remove-Item -Recurse (Join-Path '${DOCS}' 'x')`
    assert.equal(f.kind(outside), 'deny')
    assert.match(f.why(outside), /delete-outside-workspace/)
    const inside = `Remove-Item -Recurse (Join-Path '${f.ws}' 'campaign/ledger.jsonl')`
    assert.equal(f.kind(inside), 'deny')
    assert.match(f.why(inside), /delete-protected/)
    const ordinary = `Remove-Item -Recurse (Join-Path '${f.ws}' 'campaign/scratch')`
    assert.equal(f.kind(ordinary), 'allow', f.why(ordinary))
  } finally { f.cleanup() }
})

test('a variable the policy cannot follow is not a new block: legacy commands still pass', () => {
  const f = fixture()
  try {
    assert.equal(f.kind('Remove-Item -LiteralPath $full -Recurse -Force'), 'allow')
    const replay = `$root = (Resolve-Path .).Path
$targets = @('campaign/applications/x/send/chrome-profile', '.tmp_pip')
foreach ($t in $targets) {
  $full = [System.IO.Path]::GetFullPath((Join-Path $root $t))
  if (Test-Path -LiteralPath $full) { Remove-Item -LiteralPath $full -Recurse -Force }
}`
    assert.equal(f.kind(replay), 'allow')
  } finally { f.cleanup() }
})
