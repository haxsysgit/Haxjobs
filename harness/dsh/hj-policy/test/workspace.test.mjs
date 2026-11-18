// Plan 007, review R33: the policy must fail closed when its workspace is not the campaign folder.
//
// In the desktop app `process.cwd()` is the app's own folder, not the campaign folder, so before
// this fix the policy judged deletes and `file:` pages against the wrong folder: a relative
// `campaign/...` delete resolved inside the app folder, was "under the workspace", hit nothing on
// the protected list, and passed. These tests create a workspace with no manifest, which is
// exactly the state a wrong workspace produces, and require a refusal. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createPolicy, loadPolicy } from '../index.js'

const POLICY = loadPolicy(join(import.meta.dirname, '..', 'policy.json'))
const fwd = (p) => p.replace(/\\/g, '/')

/** A folder with no manifest: the state the desktop app's wrong working folder produces. */
function noManifest({ withManifest = false, tempDir = null } = {}) {
  const base = mkdtempSync(join(tmpdir(), 'hj-policy-workspace-'))
  const ws = join(base, 'ws')
  const temp = tempDir ?? join(base, 'temp')
  mkdirSync(join(ws, 'campaign', 'applications', 'role'), { recursive: true })
  mkdirSync(join(ws, 'model'), { recursive: true })
  mkdirSync(temp, { recursive: true })
  writeFileSync(join(ws, 'campaign', 'ledger.jsonl'), '{"event":"x"}\n')
  if (withManifest) {
    writeFileSync(join(ws, 'hax.person.json'), JSON.stringify({
      schema: 'hax.person/1',
      person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' },
      campaign: { id: 'c1' },
      paths: { ledger: 'campaign/ledger.jsonl', applications: 'campaign/applications' },
    }))
  }
  const p = createPolicy(POLICY, { workspace: ws, tempDir: temp })
  const decide = (command) => p.decide('pwsh', { command })
  const cleanup = () => rmSync(base, { recursive: true, force: true })
  return { ws: fwd(ws), temp: fwd(temp), decide, p, cleanup }
}

test('no manifest: a relative delete inside the workspace is refused, and the reason names the folder', () => {
  const f = noManifest()
  try {
    const d = f.decide('Remove-Item -Recurse -Force campaign/applications/role')
    assert.equal(d.kind, 'deny', d.reason)
    assert.equal(d.rule, 'no-manifest')
    assert.match(d.reason, /hax\.person\.json/)
    assert.ok(d.reason.toLowerCase().includes(f.ws.toLowerCase()), d.reason)
  } finally { f.cleanup() }
})

test('no manifest: the person\'s data by absolute path is refused too', () => {
  const f = noManifest()
  try {
    const d = f.decide(`Remove-Item -Force ${f.ws}/campaign/ledger.jsonl`)
    assert.equal(d.kind, 'deny', d.reason)
    assert.equal(d.rule, 'no-manifest')
  } finally { f.cleanup() }
})

test('no manifest: a delete inside the system temp folder is still allowed', () => {
  const f = noManifest({ tempDir: process.env.TEMP ?? tmpdir() })
  try {
    const d = f.decide(`$p = Join-Path $env:TEMP 'hax-scratch'
Remove-Item -Recurse -Force $p`)
    assert.equal(d.kind, 'allow', d.reason)
  } finally { f.cleanup() }
})

test('no manifest: a target the policy cannot follow is refused, not passed', () => {
  const f = noManifest()
  try {
    const d = f.decide('Get-ChildItem campaign/applications | Remove-Item -Recurse')
    assert.equal(d.kind, 'deny', d.reason)
  } finally { f.cleanup() }
})

test('no manifest: a file: page inside the workspace is refused and names the folder', () => {
  const f = noManifest()
  try {
    const d = f.p.decide('mcp__browser__navigate_page', { url: pathToFileURL(`${f.ws}/campaign/applications/role/cv.html`).href })
    assert.equal(d.kind, 'deny', d.reason)
    assert.equal(d.rule, 'browser-file')
    assert.match(d.reason, /hax\.person\.json/)
  } finally { f.cleanup() }
})

test('with a manifest: a file: page inside the workspace is allowed, one outside is not', () => {
  const f = noManifest({ withManifest: true })
  try {
    const inside = f.p.decide('mcp__browser__navigate_page', { url: pathToFileURL(`${f.ws}/campaign/applications/role/cv.html`).href })
    assert.equal(inside.kind, 'allow', inside.reason)
    const hosts = process.platform === 'win32' ? 'C:/Windows/System32/drivers/etc/hosts' : '/etc/hosts'
    const outside = f.p.decide('mcp__browser__navigate_page', { url: pathToFileURL(hosts).href })
    assert.equal(outside.kind, 'deny', outside.reason)
  } finally { f.cleanup() }
})

test('with a manifest: an ordinary delete inside the workspace is still allowed', () => {
  const f = noManifest({ withManifest: true })
  try {
    const d = f.decide('Remove-Item -Recurse -Force hj-lint-scratch-xyz')
    assert.equal(d.kind, 'allow', d.reason)
  } finally { f.cleanup() }
})
