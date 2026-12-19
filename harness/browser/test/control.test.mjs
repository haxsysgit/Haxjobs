// Plan 038 S1: the local control bridge beside the browser MCP server. It lets a DSH program-binding tool call the
// same browser server (one driver, upload rules, human mode) without going through ctx.tools, and records safe action
// rows for the browser status.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { startBrowserControl, callBrowserTool, readControl, readControlActions, serialQueue, ControlUnavailableError } from '../lib/control.mjs'

const BIN = join(import.meta.dirname, '..', 'bin', 'hax-browser-recorded-mcp.mjs')

async function startFake() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-control-'))
  const ws = join(dir, 'ws'); mkdirSync(join(ws, 'campaign', 'applications'), { recursive: true })
  const browser = fakeBrowser()
  const server = createBrowserServer({ backend: browser, roots: [join(ws, 'campaign', 'applications')], human: null, driver: 'test' })
  const enqueue = serialQueue()
  const call = (tool, args) => enqueue(() => server.call(tool, args))
  const control = await startBrowserControl({ call, server, driver: 'test', workspace: ws })
  return { dir, ws, browser, server, control, env: { HJ_WORKSPACE: ws }, close: async () => { await control.close(); rmSync(dir, { recursive: true, force: true }) } }
}

test('038: the control bridge calls the same browser server and writes safe action rows', async () => {
  const s = await startFake()
  try {
    const pages = await callBrowserTool({ tool: 'list_pages', args: {}, env: s.env, session: 'sess-1' })
    assert.equal(pages.isError, false)
    assert.match(pages.text, /101: https:\/\/jobs\.example\.com\/fde\/application/)
    const snap = await callBrowserTool({ tool: 'take_snapshot', args: { pageId: 101, interactive: true }, env: s.env, session: 'sess-1' })
    assert.equal(snap.isError, false)
    assert.match(snap.text, /uid=1_1 heading "Forward Deployed Engineer"/)
    // A typed value never reaches the action log, only page metadata.
    const fill = await callBrowserTool({ tool: 'fill', args: { pageId: 101, uid: '1_2', value: 'Private Name' }, env: s.env, session: 'sess-1' })
    assert.equal(fill.isError, false)
    const rows = readControlActions({ env: s.env })
    assert.equal(rows.length, 3)
    assert.deepEqual(rows.map((r) => r.tool), ['mcp__browser__list_pages', 'mcp__browser__take_snapshot', 'mcp__browser__fill'])
    assert.equal(rows[2].session, 'sess-1')
    assert.ok(rows[2].ok === true)
    assert.ok(!JSON.stringify(rows).includes('Private Name'), 'typed value is not in the action log')
    assert.ok(existsSync(join(s.ws, 'logs', 'browser', 'tools-control.json')))
  } finally { await s.close() }
})

test('038: the control bridge keeps the upload allowlist and refuses outside files', async () => {
  const s = await startFake()
  try {
    const outside = join(s.dir, 'outside.pdf'); writeFileSync(outside, 'x')
    const r = await callBrowserTool({ tool: 'upload_file', args: { pageId: 101, uid: '1_5', filePaths: [outside] }, env: s.env })
    assert.equal(r.isError, true)
    assert.match(r.text, /outside the folders uploads may come from|upload/i)
  } finally { await s.close() }
})

test('038: no bridge is a clear unavailable error and a closed bridge removes its control file', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-control-none-'))
  try {
    await assert.rejects(() => callBrowserTool({ tool: 'list_pages', args: {}, env: { HJ_WORKSPACE: dir } }), (e) => e instanceof ControlUnavailableError)
    const s = await startFake()
    const file = join(s.ws, 'logs', 'browser', 'tools-control.json')
    assert.ok(existsSync(file))
    await s.control.close()
    assert.equal(existsSync(file), false)
    rmSync(s.dir, { recursive: true, force: true })
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('038: the recorded browser bin publishes the bridge and serves calls beside stdio', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-control-bin-'))
  const ws = join(dir, 'ws'); mkdirSync(join(ws, 'campaign', 'applications'), { recursive: true })
  const p = spawn(process.execPath, [BIN, '--pages=' + join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')], {
    cwd: ws, env: { ...process.env, HJ_WORKSPACE: ws, HAXJOBS_WORKSPACE: ws, HJ_BROWSER_ACTIONS: join(dir, 'actions.jsonl') }, stdio: ['pipe', 'pipe', 'pipe'],
  })
  const controlFile = join(ws, 'logs', 'browser', 'tools-control.json')
  try {
    // The bin writes its stdio handshake only when asked; wait for the bridge file.
    for (let i = 0; i < 100 && !existsSync(controlFile); i++) await new Promise((r) => setTimeout(r, 30))
    assert.ok(existsSync(controlFile), 'the recorded bin published its control file')
    const out = await callBrowserTool({ tool: 'list_pages', args: {}, env: { HJ_WORKSPACE: ws } })
    assert.equal(out.isError, false)
    const init = await new Promise((resolve) => {
      const rl = createInterface({ input: p.stdout })
      rl.on('line', (line) => { try { resolve(JSON.parse(line)); rl.close() } catch { /* skip */ } })
      p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } }) + '\n')
    })
    assert.equal(init.result.serverInfo.name, 'haxjobs-browser')
    assert.equal(readControl({ env: { HJ_WORKSPACE: ws } }).pid, p.pid)
  } finally { try { p.kill() } catch { /* gone */ } await new Promise((r) => setTimeout(r, 100)); rmSync(dir, { recursive: true, force: true }) }
})
