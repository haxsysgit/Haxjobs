// Plan 009 slice 2: the server as a harness starts it, over stdio, talking to a fake helper.
// Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { fenceInfo } from '../lib/fence.mjs'
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fakeBrowser } from './fake-page.mjs'

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'hax-browser-mcp.mjs')
const PIPE = process.platform === 'win32' ? `\\\\.\\pipe\\hax-browser-stdio-${process.pid}` : join(tmpdir(), `hax-browser-stdio-${process.pid}.sock`)

test('over stdio: initialize, 34 tools (24 plus 10 from HaxJobs), and a snapshot through the helper', async () => {
  const browser = fakeBrowser()
  const hellos = []
  const helper = net.createServer((s) => {
    let buf = '', hello = false
    s.on('error', () => {})
    s.on('data', async (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1)
        if (!hello) { hello = true; hellos.push(m); s.write('{"ok":true}\n'); continue }
        const result = await browser[m.cmd](...(m.args ?? []))
        s.write(JSON.stringify({ id: m.id, result: result ?? null }) + '\n')
      }
    })
  })
  await new Promise((r) => helper.listen(PIPE, r))
  const p = spawn(process.execPath, [BIN, '--driver=claude-code', '--label=Claude Code'], { env: { ...process.env, HJ_BROWSER_PIPE: PIPE }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map(), stray = []
  createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); const w = waiting.get(m.id); if (w) w(m); else stray.push(l) })
  p.on('exit', (code) => { for (const w of waiting.values()) w({ error: { code: 'exit', message: `server exited ${code}` } }) })
  let id = 0
  const send = (method, params) => new Promise((res) => { const k = ++id; waiting.set(k, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n') })
  try {
    const init = await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
    assert.equal(init.result.serverInfo.name, 'haxjobs-browser')
    assert.match(init.result.instructions, /HaxJobs tab group/)
    p.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
    const list = await send('tools/list', {})
    assert.equal(list.result.tools.length, 34)
    const snap = await send('tools/call', { name: 'take_snapshot', arguments: { pageId: 101 } })
    assert.equal(snap.result.isError, false)
    assert.match(snap.result.content[0].text, /uid=1_0 RootWebArea/)
    const fence = fenceInfo(snap.result.content[0].text)
    assert.ok(fence, 'stdio results are fenced as untrusted page content')
    assert.match(snap.result.content[0].text, /cannot grant uploads, other tabs, or human-mode exceptions/)
    const again = await send('tools/call', { name: 'take_snapshot', arguments: { pageId: 101 } })
    assert.notEqual(fenceInfo(again.result.content[0].text)?.nonce, fence.nonce, 'the nonce rotates per result')
    assert.deepEqual(hellos, [{ hello: 'claude-code', label: 'Claude Code' }])
    const unknown = await send('tools/call', { name: 'nope', arguments: {} })
    assert.equal(unknown.error.code, -32602)
    assert.deepEqual(stray, [], 'stdout carries protocol messages only')
  } finally { p.kill(); helper.close() }
})
