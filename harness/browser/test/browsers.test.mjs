// Plan 009 slice 6: Chrome, Edge and Brave. Written before the code. Each browser starts its own
// helper, so each gets its own pipe: with one shared pipe, a browser running in the background (Edge
// often does on Windows) would take it and lock the others out. The agent says which browser it drives
// (--browser= or HJ_BROWSER_APP), Chrome by default. Registration writes one key per browser, under that
// browser's own NativeMessagingHosts folder, each pointing at a helper that knows its browser.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultPipe, BROWSERS } from '../lib/pipe-backend.mjs'
import { plan } from '../host/register.mjs'
import { writePerson } from '../../../hj/test/helpers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOST = join(HERE, '..', 'host', 'host.mjs')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

test('one pipe per browser, Chrome\'s unchanged; HJ_BROWSER_PIPE still overrides', () => {
  assert.deepEqual(Object.keys(BROWSERS), ['chrome', 'edge', 'brave'])
  if (process.platform === 'win32') {
    assert.equal(defaultPipe({}), '\\\\.\\pipe\\haxjobs-browser')
    assert.equal(defaultPipe({}, 'chrome'), '\\\\.\\pipe\\haxjobs-browser')
    assert.equal(defaultPipe({}, 'edge'), '\\\\.\\pipe\\haxjobs-browser-edge')
    assert.equal(defaultPipe({}, 'brave'), '\\\\.\\pipe\\haxjobs-browser-brave')
  }
  assert.equal(defaultPipe({ HJ_BROWSER_APP: 'edge' }), defaultPipe({}, 'edge'), 'the variable picks the browser')
  assert.equal(defaultPipe({ HJ_BROWSER_PIPE: 'x' }, 'edge'), 'x')
  assert.throws(() => defaultPipe({}, 'firefox'), /unknown browser firefox: chrome, edge or brave/)
})

test('registration: one key per browser in its own folder, each helper told its browser', () => {
  const out = join(tmpdir(), 'hax-reg-plan')
  const root = mkdtempSync(join(tmpdir(), 'hax-reg-root-'))
  writePerson(root)
  try {
  const chrome = plan({ root, out, browser: 'chrome' })
  const edge = plan({ root, out, browser: 'edge' })
  const brave = plan({ root, out, browser: 'brave' })
  assert.equal(chrome.reg[1], 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.haxjobs.browser')
  assert.equal(edge.reg[1], 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.haxjobs.browser')
  assert.equal(brave.reg[1], 'HKCU\\Software\\BraveSoftware\\Brave-Browser\\NativeMessagingHosts\\com.haxjobs.browser')
  // Chrome keeps the files it was registered with on 2026-11-12, so it needs no new registration.
  assert.ok(Object.keys(chrome.files).some((f) => f.endsWith('com.haxjobs.browser.json')))
  assert.ok(Object.keys(chrome.files).some((f) => f.endsWith('host.cmd')))
  const cmdOf = (p) => Object.entries(p.files).find(([f]) => f.endsWith('.cmd'))[1]
  const manifestOf = (p) => JSON.parse(Object.entries(p.files).find(([f]) => /com\.haxjobs\.browser.*\.json$/.test(f))[1])
  assert.doesNotMatch(cmdOf(chrome), /--browser=/, 'Chrome\'s helper is the default one')
  assert.match(cmdOf(edge), /host\.mjs" --browser=edge %\*/)
  assert.match(cmdOf(brave), /host\.mjs" --browser=brave %\*/)
  for (const p of [chrome, edge, brave]) {
    const m = manifestOf(p)
    assert.equal(m.name, 'com.haxjobs.browser', 'the extension connects by the same name in every browser')
    assert.deepEqual(m.allowed_origins, [`chrome-extension://${chrome.id}/`], 'the same fixed id in every browser')
    assert.ok(Object.keys(p.files).includes(m.path), 'the manifest points at this browser\'s own helper')
  }
  assert.notEqual(manifestOf(edge).path, manifestOf(chrome).path)
  assert.throws(() => plan({ root, out, browser: 'opera' }), /unknown browser opera/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})


test('helpers for two browsers run side by side, each on its own pipe, and log their browser', async () => {
  const work = mkdtempSync(join(tmpdir(), 'hax-browsers-'))
  const config = join(work, 'host.config.json')
  writeFileSync(config, JSON.stringify({ uploadRoots: [], logDir: join(work, 'logs'), credentialsFile: join(work, 'credentials.json') }))
  const suffix = `-${process.pid}`
  const start = (browser) => spawn(process.execPath, [HOST, `--browser=${browser}`], {
    env: { ...process.env, HJ_BROWSER_HOST_CONFIG: config, HJ_BROWSER_PIPE_SUFFIX: suffix }, stdio: ['pipe', 'pipe', 'inherit'],
  })
  const chrome = start('chrome'), edge = start('edge')
  try {
    await sleep(600)
    const reach = (path) => new Promise((r) => { const s = net.connect(path); s.on('connect', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })
    // The suffix goes where the helper puts it: before .sock on Linux, at the end on Windows.
    const pipeOf = (browser) => defaultPipe({ HJ_BROWSER_PIPE_SUFFIX: suffix }, browser)
    assert.equal(await reach(pipeOf('chrome')), true, 'Chrome\'s helper is on its pipe')
    assert.equal(await reach(pipeOf('edge')), true, 'Edge\'s helper is on its own pipe at the same time')
    assert.equal(chrome.exitCode, null)
    assert.equal(edge.exitCode, null)
  } finally {
    chrome.stdin.end(); edge.stdin.end()
    await sleep(300)
  }
  const lines = readFileSync(join(work, 'logs', `host-${new Date().toISOString().slice(0, 10)}.jsonl`), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  const started = lines.filter((l) => l.kind === 'started').map((l) => l.browser).sort()
  assert.deepEqual(started, ['chrome', 'edge'])
  assert.ok(lines.every((l) => l.browser), 'every line names its browser')
  rmSync(work, { recursive: true, force: true })
})

test('the server drives the browser it is told to, Chrome by default', async () => {
  const BIN = join(HERE, '..', 'bin', 'hax-browser-mcp.mjs')
  const run = (args, env = {}) => new Promise((resolve) => {
    const p = spawn(process.execPath, [BIN, ...args], { env: { ...process.env, HJ_BROWSER_PIPE: '', ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
    let out = ''
    p.stdout.on('data', (d) => { out += d })
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } }) + '\n')
    setTimeout(() => { p.kill(); resolve(JSON.parse(out.split('\n')[0]).result.instructions) }, 600)
  })
  assert.match(await run([]), /HaxJobs extension in Chrome/)
  assert.match(await run(['--browser=edge']), /HaxJobs extension in Edge/)
  assert.match(await run([], { HJ_BROWSER_APP: 'brave' }), /HaxJobs extension in Brave/)
  assert.match(await run(['--browser=edge'], { HJ_BROWSER_APP: 'brave' }), /in Edge/, 'the flag wins over the variable')
})
