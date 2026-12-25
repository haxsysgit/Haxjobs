// node --test "harness/dsh/haxjobs/test/*.test.mjs"
// Plan 017a S2: Haxjobs's snapshot copies the Haxjobs profile's settings into the repo, and refuses every other
// profile, HaxJobs above all, before reading a file. Written before the script.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test } from 'node:test'
import { main, resolveProfileDir, snapshot, scan, FILES, PROFILE } from '../snapshot.mjs'
import { scan as haxScan } from '../../hax/snapshot.mjs'

const PATCH = '# Haxjobs patch layer\n- id: ui-chat\n  name: "@deepseek-ai/dsh-client-ui-chat"\n  config:\n    transcriptView: detailed\n'
const PACKAGE = '{\n  "name": "dsh-profile-Haxjobs",\n  "private": true,\n  "dsh": { "profile": { "bundles": ["@deepseek-ai/dsh-base"] } }\n}\n'

function withProfiles(names, files, fn) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'haxjobs-profile-'))
    try {
      for (const name of names) {
        mkdirSync(join(dir, name), { recursive: true })
        for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, name, file), text)
      }
      await fn(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}
const run = (argv) => { const said = []; const code = main(argv, { env: {}, log: (m) => said.push(m), error: (m) => said.push(m) }); return { code, said: said.join('\n') } }

test('the profile is Haxjobs, and the secret check is the HaxJobs one, not a weaker copy', () => {
  assert.equal(PROFILE, 'Haxjobs')
  assert.equal(scan, haxScan)
})

test('main: HaxJobs is refused before anything is read', withProfiles(['HaxJobs'], { 'cordis.patch.yml': PATCH, 'package.json': PACKAGE }, async (dir) => {
  const { code, said } = run(['--profile', join(dir, 'HaxJobs'), '--out', join(dir, 'out')])
  assert.equal(code, 2)
  assert.equal(existsSync(join(dir, 'out')), false)
  assert.match(said, /not the Haxjobs profile/)
}))

test('main: desktop, web and a near miss are refused', withProfiles(['desktop', 'web', 'HaxjobsX'], { 'cordis.patch.yml': PATCH, 'package.json': PACKAGE }, async (dir) => {
  for (const name of ['desktop', 'web', 'HaxjobsX']) assert.equal(run(['--profile', join(dir, name), '--out', join(dir, 'out')]).code, 2, name)
  assert.equal(existsSync(join(dir, 'out')), false)
}))

test('main: a clean Haxjobs profile is copied whole', withProfiles(['Haxjobs'], { 'cordis.patch.yml': PATCH, 'package.json': PACKAGE }, async (dir) => {
  const out = join(dir, 'out')
  const { code, said } = run(['--profile', join(dir, 'Haxjobs'), '--out', out])
  assert.equal(code, 0)
  for (const f of FILES) assert.ok(existsSync(join(out, f)), f)
  assert.equal(readFileSync(join(out, 'cordis.patch.yml'), 'utf8'), PATCH)
  assert.match(said, /wrote/)
}))

test('snapshot: one secret writes nothing at all', withProfiles(['Haxjobs'], { 'cordis.patch.yml': `${PATCH}  apiKey: sk-abcdefgh12345678\n`, 'package.json': PACKAGE }, async (dir) => {
  const out = join(dir, 'out')
  const result = snapshot({ profileDir: join(dir, 'Haxjobs'), outDir: out })
  assert.equal(result.ok, false)
  assert.equal(existsSync(out), false)
  assert.match(result.findings[0].why, /sk-/)
}))

test('profile: a flag wins, then HAXJOBS_PROFILE_DIR, then the default; the booted DSH_PROFILE_DIR is not used', () => {
  const name = (d) => basename(d)
  assert.equal(name(resolveProfileDir({ argv: ['--profile', '/tmp/x/Haxjobs'], env: {} })), 'Haxjobs')
  assert.equal(name(resolveProfileDir({ env: { HAXJOBS_PROFILE_DIR: '/tmp/y/Haxjobs' } })), 'Haxjobs')
  // The workbench runs in HaxJobs, so the booted profile is the wrong one to copy from here.
  assert.equal(name(resolveProfileDir({ env: { DSH_PROFILE_DIR: '/home/me/.dsh/profiles/HaxJobs' }, home: '/home/me' })), 'Haxjobs')
  assert.equal(resolveProfileDir({ env: {}, home: '/home/me' }), '/home/me/.local/share/haxjobs/dsh-home/profiles/Haxjobs')
  assert.equal(resolveProfileDir({ env: { HAXJOBS_DSH_HOME: '/tmp/trial' }, home: '/home/me' }), '/tmp/trial/profiles/Haxjobs')
})
