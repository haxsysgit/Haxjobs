// node --test harness/dsh/hax/test/
// snapshot.mjs: copy the hax profile's own settings into the bundle so git shows the
// changes the app makes, and refuse to copy anything secret (HaxJobs Plan 007, slice 2).
// Written before the script.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { main, resolveProfileDir, scan, snapshot, FILES } from '../snapshot.mjs'

const CLEAN_PATCH = `# Your patch layer for this dsh profile.
- id: desktop-shell
  name: dsh-plugin-desktop
  config:
    mode: compatibility
    networkExposure: lan
- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    provider: deepseek-account
    model: deepseek-flash
    reasoningEffort: max
`

const CLEAN_PACKAGE = `{
  "name": "dsh-profile-Hax",
  "private": true,
  "dependencies": {},
  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base"] } }
}
`

function withProfile(files, fn) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hax-profile-'))
    try {
      mkdirSync(join(dir, 'HaxJobs'), { recursive: true })
      for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, 'HaxJobs', name), text)
      await fn(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

test('scan: the real clean profile text has nothing to hide', () => {
  assert.deepEqual(scan(CLEAN_PATCH, 'cordis.patch.yml'), [])
  assert.deepEqual(scan(CLEAN_PACKAGE, 'package.json'), [])
})

test('scan: a key names its file and line', () => {
  const text = ['# settings', 'provider: deepseek-account', '  apiKey: sk-abcdefgh12345678', ''].join('\n')
  assert.deepEqual(scan(text, 'cordis.patch.yml'), [{ file: 'cordis.patch.yml', line: 3, why: 'a key that starts with sk-' }])
})

test('scan: tokens, passwords and long random values are found', () => {
  for (const [line, why] of [
    ['Bearer ghp_abcdefghijklmnopqrstuvwxyz0123', 'a GitHub token'],
    ['xoxb-1234567890-abcdefghijkl', 'a Slack token'],
    ['AKIAIOSFODNN7EXAMPLE', 'an AWS access key id'],
    ['-----BEGIN RSA PRIVATE KEY-----', 'a private key block'],
    ['password: hunter2', 'a labelled password, secret or token'],
    ['value: abcdef0123456789abcdef0123456789', 'a value with 32 or more letters and digits in a row'],
  ]) assert.equal(scan(`ok\n${line}\n`, 'f.yml')[0]?.why, why, line)
})

test('scan: a phone-like number is found, a date is not', () => {
  assert.deepEqual(scan('- id: x\n  note: ring 07700 900123\n', 'p.yml'), [
    { file: 'p.yml', line: 2, why: 'a phone-like number' },
  ])
  assert.deepEqual(scan('- id: x\n  note: 2026-11-04 and 2026-11-03\n', 'p.yml'), [])
})

test('snapshot: a clean profile is copied whole', withProfile({ 'cordis.patch.yml': CLEAN_PATCH, 'package.json': CLEAN_PACKAGE }, async (dir) => {
  const out = join(dir, 'out')
  const result = snapshot({ profileDir: join(dir, 'HaxJobs'), outDir: out })
  assert.equal(result.ok, true)
  assert.deepEqual(result.findings, [])
  assert.deepEqual(result.written.map((f) => basename(f)).sort(), [...FILES].sort())
  assert.equal(readFileSync(join(out, 'cordis.patch.yml'), 'utf8'), CLEAN_PATCH)
  assert.equal(readFileSync(join(out, 'package.json'), 'utf8'), CLEAN_PACKAGE)
}))

test('snapshot: one secret anywhere writes nothing at all', withProfile({
  'cordis.patch.yml': CLEAN_PATCH,
  'package.json': CLEAN_PACKAGE.replace('"private": true,', '"private": true,\n  "token": "abcdef123456",'),
}, async (dir) => {
  const out = join(dir, 'out')
  const result = snapshot({ profileDir: join(dir, 'HaxJobs'), outDir: out })
  assert.equal(result.ok, false)
  assert.equal(result.written.length, 0)
  assert.equal(existsSync(out), false, 'nothing, not even the folder, is written')
  const finding = result.findings.find((f) => f.file.endsWith('package.json'))
  assert.ok(finding, 'the finding names the file')
  assert.equal(finding.line, 4)
  assert.match(finding.why, /labelled password, secret or token/)
}))

test('snapshot: a missing settings file is refused, not guessed', withProfile({ 'cordis.patch.yml': CLEAN_PATCH }, async (dir) => {
  const result = snapshot({ profileDir: join(dir, 'HaxJobs'), outDir: join(dir, 'out') })
  assert.equal(result.ok, false)
  assert.equal(result.written.length, 0)
  assert.match(result.findings[0].why, /missing/)
}))

test('profile: a flag wins, then the booted profile, then the default', () => {
  const name = (dir) => basename(dir.replace(/\\/g, '/'))
  assert.equal(name(resolveProfileDir({ env: { DSH_PROFILE_DIR: 'C:/x/profiles/HaxJobs' }, home: 'C:/x' })), 'HaxJobs')
  assert.equal(name(resolveProfileDir({ argv: ['--profile', 'C:/tmp/hax'], env: { DSH_PROFILE_DIR: 'C:/x' } })), 'hax')
  assert.equal(name(resolveProfileDir({ env: { HAX_PROFILE_DIR: 'C:/tmp/my-hax' }, home: 'C:/x' })), 'my-hax')
  assert.equal(name(resolveProfileDir({ env: {}, home: 'C:/Users/me' })), 'HaxJobs')
})

test('main: a profile other than HaxJobs is refused before anything is read', withProfile({ 'cordis.patch.yml': CLEAN_PATCH }, async (dir) => {
  mkdirSync(join(dir, 'desktop'), { recursive: true })
  writeFileSync(join(dir, 'desktop', 'cordis.patch.yml'), CLEAN_PATCH)
  const said = []
  const code = main(['--profile', join(dir, 'desktop'), '--out', join(dir, 'out')], { env: {}, log: (m) => said.push(m), error: (m) => said.push(m) })
  assert.equal(code, 2)
  assert.equal(existsSync(join(dir, 'out')), false)
  assert.match(said.join('\n'), /not the HaxJobs profile/)
}))

test('main: a clean HaxJobs profile is copied and the paths are listed', withProfile({ 'cordis.patch.yml': CLEAN_PATCH, 'package.json': CLEAN_PACKAGE }, async (dir) => {
  const out = join(dir, 'out')
  const said = []
  const code = main(['--profile', join(dir, 'HaxJobs'), '--out', out], { env: {}, log: (m) => said.push(m), error: (m) => said.push(m) })
  assert.equal(code, 0)
  assert.equal(readFileSync(join(out, 'cordis.patch.yml'), 'utf8'), CLEAN_PATCH)
  assert.match(said.join('\n'), /wrote/)
  assert.match(said.join('\n'), /cordis\.patch\.yml/)
}))

test('main: a finding stops the run with exit code 1 and names file and line', withProfile({
  'cordis.patch.yml': `${CLEAN_PATCH}  password: hunter2\n`,
  'package.json': CLEAN_PACKAGE,
}, async (dir) => {
  const out = join(dir, 'out')
  const said = []
  const code = main(['--profile', join(dir, 'HaxJobs'), '--out', out], { env: {}, log: (m) => said.push(m), error: (m) => said.push(m) })
  assert.equal(code, 1)
  assert.equal(existsSync(out), false)
  assert.match(said.join('\n'), /cordis\.patch\.yml:13:/)
  assert.match(said.join('\n'), /nothing written/i)
}))

test('main: the old Hax folder name is refused after the rename to HaxJobs (owner, 2026-11-04)', withProfile({ 'cordis.patch.yml': CLEAN_PATCH }, async (dir) => {
  mkdirSync(join(dir, 'Hax'), { recursive: true })
  writeFileSync(join(dir, 'Hax', 'cordis.patch.yml'), CLEAN_PATCH)
  const said = []
  const code = main(['--profile', join(dir, 'Hax'), '--out', join(dir, 'out')], { env: {}, log: (m) => said.push(m), error: (m) => said.push(m) })
  assert.equal(code, 2)
  assert.equal(existsSync(join(dir, 'out')), false)
}))
