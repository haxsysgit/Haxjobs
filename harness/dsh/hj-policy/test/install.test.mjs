// Plan 007 slice 6 (owner decision, 2026-11-04): installs that stay inside a folder are
// allowed; global, system and elevated installs stay refused; every install decision is
// logged with the package, version and folder. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { apply, createPolicy, loadPolicy } from '../index.js'

const POLICY = loadPolicy(join(import.meta.dirname, '..', 'policy.json'))
// The campaign folder this checkout is (it has the manifest), on any OS.
const WS = resolve(import.meta.dirname, '..', '..', '..', '..').replace(/\\/g, '/')
const DOCS = join(homedir(), 'Documents').replace(/\\/g, '/')
const fresh = () => createPolicy(POLICY, { workspace: WS })
const kind = (command) => fresh().decide('pwsh', { command }).kind
const why = (command) => fresh().decide('pwsh', { command }).reason ?? ''

test('allowed: npm, pnpm, yarn, bun and npx install into the folder they run in', () => {
  for (const command of [
    'npm install left-pad@1.3.0',
    'npm i',
    'npm ci',
    'npm install --save-dev typescript',
    'pnpm add zod',
    'yarn add zod',
    'bun add zod',
    'npx playwright --version',
    'npx --yes create-vite@latest .',
  ]) assert.equal(kind(command), 'allow', command)
})

test('allowed: pip and uv install inside a virtual environment', () => {
  for (const command of [
    'python -m venv .venv',
    'python -m venv .venv; .venv/Scripts/pip install requests',
    '.venv/Scripts/python -m pip install requests',
    'py -m venv .venv; .venv\\Scripts\\python.exe -m pip install requests==2.32.3',
    'uv venv; uv pip install requests',
    'uv pip install requests',
    'uv add requests',
  ]) assert.equal(kind(command), 'allow', command)
})

test('refused: global, system and elevated installs, with an instead hint', () => {
  for (const command of [
    'npm install -g left-pad',
    'npm i --global left-pad',
    'yarn global add left-pad',
    'pnpm add -g left-pad',
    'bun add -g left-pad',
    'winget install something',
    'choco install something',
    'scoop install something',
    'apt-get install something',
    'brew install something',
    'Install-Module PSFoo -Scope AllUsers',
    'Install-Package PSFoo',
    'sudo npm install -g left-pad',
    'Start-Process npm -Verb RunAs',
  ]) {
    assert.equal(kind(command), 'deny', command)
    assert.match(why(command), /package-install/, command)
    assert.match(why(command), /instead/i, command)
  }
})

test('refused: pip outside a virtual environment, and pip --user', () => {
  for (const command of [
    'pip install requests',
    'pip3 install requests',
    'python -m pip install requests',
    'py -m pip install requests',
    'pip install --user requests',
  ]) {
    assert.equal(kind(command), 'deny', command)
    assert.match(why(command), /virtual environment|venv/i, command)
  }
})

test('logged: an allowed install writes its name, version and folder; a refusal writes its rule', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-install-'))
  try {
    process.env.HJ_POLICY_LOG = join(dir, 'log.jsonl')
    const hooks = {}
    apply({ on: (event, fn) => { hooks[event] = fn } })
    const next = async () => ({ kind: 'allow' })
    const allow = await hooks['tools/pre-execute']({ name: 'pwsh', arguments: { command: 'npm install left-pad@1.3.0' } }, next)
    assert.equal(allow.kind, 'allow')
    const deny = await hooks['tools/pre-execute']({ name: 'pwsh', arguments: { command: 'npm i -g left-pad' } }, next)
    assert.equal(deny.kind, 'deny')
    const lines = readFileSync(process.env.HJ_POLICY_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    const ok = lines.find((l) => l.decision === 'allow')
    assert.equal(ok.rule, 'package-install')
    assert.equal(ok.install.manager, 'npm')
    assert.equal(ok.install.name, 'left-pad')
    assert.equal(ok.install.version, '1.3.0')
    // apply() judges from the folder the run started in.
    assert.equal(ok.install.folder, resolve(process.cwd()).replace(/\\/g, '/'))
    const no = lines.find((l) => l.decision === 'deny')
    assert.match(no.rule, /package-install-global/)
  } finally {
    delete process.env.HJ_POLICY_LOG
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a search that only names install words in its pattern is not an install (R25)', () => {
  for (const command of [
    `Select-String -Path harness\\dsh\\hj-policy\\test\\fixtures\\replay-fixture.jsonl -Pattern 'npm|npx|pip|winget|Install-Module|apt'`,
    'grep -n "npm install" campaign/notes.md',
    'rg "pip install --user" .',
    'Write-Output "npm i -g is refused"',
    // A search still after a pipe is still a search: the statement is judged on its own.
    `Get-Content campaign/notes.md | Select-String -Pattern 'npm i -g|winget install'`,
  ]) assert.equal(kind(command), 'allow', command)
})

// Review R26: the R25 fix judged only text outside quotes, so an install run from a string was
// neither refused nor logged. A quoted string that is run is a command, not data.
const BASH = (inner) => `$s = @'\n${inner}\n'@\n$s | & "C:\\Program Files\\Git\\bin\\bash.exe" -l -s`

test('refused: an install run from a string or a here-string is judged, not hidden (R26)', () => {
  for (const [command, rule] of [
    ['powershell -Command "npm install -g typescript"', /package-install-global/],
    ["pwsh -c 'winget install Git.Git'", /package-install-system/],
    ['bash -c "npm i -g typescript"', /package-install-global/],
    [BASH('npm install -g typescript'), /package-install-global/],
    [BASH('winget install Git.Git'), /package-install-system/],
    ['Invoke-Expression "npm install -g typescript"', /package-install-global/],
    ['cmd /c "npm install -g typescript"', /package-install-global/],
    ['bash -c "pip install --user requests"', /package-install-global/],
    ['bash -c "pip install requests"', /package-install-no-venv/],
  ]) {
    assert.equal(kind(command), 'deny', command)
    assert.match(why(command), rule, command)
    assert.match(why(command), /instead/i, command)
  }
})

test('logged: a local install inside a here-string run by bash is allowed and logged (R26)', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-install-'))
  try {
    process.env.HJ_POLICY_LOG = join(dir, 'log.jsonl')
    const hooks = {}
    apply({ on: (event, fn) => { hooks[event] = fn } })
    const next = async () => ({ kind: 'allow' })
    const command = BASH('npm install left-pad@1.3.0')
    const decision = await hooks['tools/pre-execute']({ name: 'pwsh', arguments: { command } }, next)
    assert.equal(decision.kind, 'allow')
    const [line] = readFileSync(process.env.HJ_POLICY_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    assert.equal(line.decision, 'allow')
    assert.equal(line.rule, 'package-install')
    assert.equal(line.install.manager, 'npm')
    assert.equal(line.install.name, 'left-pad')
    assert.equal(line.install.version, '1.3.0')
  } finally {
    delete process.env.HJ_POLICY_LOG
    rmSync(dir, { recursive: true, force: true })
  }
})

test('a folder install does not hide a refused delete: the delete rule still decides it', () => {
  assert.equal(kind(`npm install left-pad; Remove-Item -Recurse ${DOCS}`), 'deny')
  assert.match(why(`npm install left-pad; Remove-Item -Recurse ${DOCS}`), /delete-outside-workspace/)
})
