// Plan 023 slice 3: Hax and the owner ask a URL what it is, and the answer names the action and its skills.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')
const DEMO = join(ROOT, 'lab', 'fixtures', 'demo')
const ENV = { ...process.env, HJ_ROOT: DEMO }
const LINKEDIN = 'https://www.linkedin.com/in/someone/'
const ASHBY = 'https://jobs.ashbyhq.com/exampleco27/123/application'

test('023: site find on a URL names the action and its skills, in text and in JSON', () => {
  const r = JSON.parse(execFileSync(process.execPath, [CLI, 'site', 'find', LINKEDIN, '--json'], { cwd: ROOT, env: ENV, encoding: 'utf8' }))
  assert.equal(r.sites[0]?.platform, 'linkedin')
  assert.equal(r.match?.action, 'connect')
  assert.deepEqual(r.match?.skills, ['site-linkedin-connect'])
  assert.equal(r.match?.via, 'registry')
  const text = execFileSync(process.execPath, [CLI, 'site', 'find', LINKEDIN], { cwd: ROOT, env: ENV, encoding: 'utf8' })
  assert.match(text, /action: connect/)
  assert.match(text, /action skills: site-linkedin-connect/)
})

test('023: site_find over MCP accepts url and returns the match; a bare host still works', async () => {
  const p = spawn(process.execPath, [SERVER], { cwd: ROOT, env: ENV, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  let next = 1
  createInterface({ input: p.stdout }).on('line', (line) => {
    try {
      const m = JSON.parse(line)
      const w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); w(m) }
    } catch { /* stderr carries anything else */ }
  })
  const send = (method, params) => new Promise((res) => {
    const id = next++
    waiting.set(id, res)
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  const body = (r) => JSON.parse(r.result.content[0].text)
  try {
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
    const url = await send('tools/call', { name: 'site_find', arguments: { url: ASHBY } })
    const b = body(url)
    assert.equal(b.match?.platform, 'ashby')
    assert.equal(b.match?.action, 'apply')
    assert.deepEqual(b.match?.skills, ['site-ashby-apply'])
    const host = await send('tools/call', { name: 'site_find', arguments: { host: 'jobs.ashbyhq.com' } })
    assert.ok(body(host).sites.length >= 1)
    assert.equal(body(host).match, undefined)
  } finally {
    p.kill()
  }
})
