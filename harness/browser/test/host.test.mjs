// Plan 009 slice 3: the native helper, run as Chrome runs it, with the extension played on its stdio
// by the fake browser, and the slice 2 server and pipe link as the driver. Written with the code.
// Also the registration plan (files and the one registry key), checked without touching the registry.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, existsSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeBackend, tokenPathFor } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { extensionId, plan, REG_KEY } from '../host/register.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOST = join(HERE, '..', 'host', 'host.mjs')
const DEMO = join(HERE, '..', '..', '..', 'lab', 'fixtures', 'demo')
const work = mkdtempSync(join(tmpdir(), 'hax-browser-host-'))
const apps = join(work, 'campaign', 'applications')
mkdirSync(join(apps, 'role'), { recursive: true })
const cv = join(apps, 'role', 'cv.pdf'); writeFileSync(cv, 'pdf')
const secret = join(work, 'secret.txt'); writeFileSync(secret, 'no')
const logDir = join(work, 'logs', 'browser')
const extDir = join(work, 'extension'); mkdirSync(extDir)
const configFile = join(work, 'host.config.json')
const credentialsFile = join(work, 'credentials.json')
writeFileSync(configFile, JSON.stringify({ uploadRoots: [apps], logDir, extensionDir: extDir, credentialsFile }))
test.after(() => rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))

let n = 0
const pipeName = () => (process.platform === 'win32' ? `\\\\.\\pipe\\hax-host-test-${process.pid}-${++n}` : join(tmpdir(), `hax-host-${process.pid}-${++n}.sock`))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const text = (r) => r.content.map((c) => c.text ?? '').join('\n')

// Starts the helper and plays the extension on its stdio, as Chrome would.
async function startHost(extra) {
  const pipe = pipeName()
  let config = configFile
  if (extra) { config = join(work, `host.config.${n}.json`); writeFileSync(config, JSON.stringify({ uploadRoots: [apps], logDir, extensionDir: extDir, credentialsFile, ...extra })) }
  const browser = fakeBrowser()
  const seen = [] // what the "extension" received
  const p = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: pipe, HJ_BROWSER_HOST_CONFIG: config }, stdio: ['pipe', 'pipe', 'inherit'] })
  const send = (msg) => { const b = Buffer.from(JSON.stringify(msg)); const h = Buffer.alloc(4); h.writeUInt32LE(b.length); p.stdin.write(Buffer.concat([h, b])) }
  let buf = Buffer.alloc(0)
  p.stdout.on('data', async (c) => {
    buf = Buffer.concat([buf, c])
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0); if (buf.length < 4 + len) break
      const m = JSON.parse(buf.subarray(4, 4 + len)); buf = buf.subarray(4 + len)
      seen.push(m)
      if (m.id === undefined) continue
      try { send({ id: m.id, result: (await browser[m.cmd](...m.args)) ?? null }) } catch (e) { send({ id: m.id, error: e.message }) }
    }
  })
  // Wait for the pipe to be there.
  for (let i = 0; i < 50; i++) {
    const ok = await new Promise((r) => { const s = net.connect(pipe); s.on('connect', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })
    if (ok) break
    await sleep(50)
  }
  await sleep(50)
  return { p, pipe, browser, seen, send, exit: () => new Promise((r) => { p.on('exit', r); p.stdin.end() }) }
}
const driver = (pipe, name, label, busyWaitMs = 0) => {
  const backend = pipeBackend({ path: pipe, driver: name, label, returnWaitMs: 300, retryMs: 50, busyWaitMs })
  return { backend, server: createBrowserServer({ backend, roots: [apps] }) }
}

test('a tool call goes server, pipe, helper, extension and back; the extension hears who joined and left', async () => {
  const h = await startHost()
  const d = driver(h.pipe, 'hax', 'Hax, HaxJobs profile')
  const r = await d.server.call('take_snapshot', { pageId: 101 })
  assert.equal(r.isError, false, text(r))
  assert.match(text(r), /textbox "Name\*" required/)
  assert.deepEqual(h.seen[0], { cmd: 'driver_joined', label: 'Hax, HaxJobs profile' })
  d.backend.close(); await sleep(150)
  assert.deepEqual(h.seen.at(-1), { cmd: 'driver_left' }, 'the extension detaches when the driver leaves')
  assert.equal(await h.exit(), 0, 'the helper exits when Chrome closes the port')
})

test('a second driver is told who holds the browser, and gets it when the holder leaves', async () => {
  const h = await startHost()
  const hax = driver(h.pipe, 'hax', 'Hax, HaxJobs profile')
  const cc = driver(h.pipe, 'claude-code', 'Claude Code')
  assert.equal((await hax.server.call('list_pages', {})).isError, false)
  const r = await cc.server.call('list_pages', {})
  assert.match(text(r), /The browser is in use by Hax, HaxJobs profile/)
  hax.backend.close(); await sleep(150)
  assert.equal((await cc.server.call('list_pages', {})).isError, false)
  cc.backend.close(); await h.exit()
})

// Slice 8, two agents (owner, 2026-11-14): a session that used the browser once used to hold it for hours.
test('an idle session is let go: the extension hears it left, and the next agent gets in at once', async () => {
  const h = await startHost({ idleMs: 300, tickMs: 50 })
  const hax = driver(h.pipe, 'hax', 'Hax')
  assert.equal((await hax.server.call('list_pages', {})).isError, false)
  await sleep(700)
  assert.deepEqual(h.seen.at(-1), { cmd: 'driver_left' }, 'the glow goes when the session is idle')
  const cc = driver(h.pipe, 'claude-code', 'Claude Code')
  assert.equal((await cc.server.call('list_pages', {})).isError, false, 'the next agent gets in without the first ending')
  assert.match(text(await hax.server.call('list_pages', {})), /The browser is in use by Claude Code/)
  const log = readFileSync(join(logDir, readdirSync(logDir).sort().at(-1)), 'utf8')
  assert.match(log, /"kind":"released".*"reason":"idle"/)
  cc.backend.close(); hax.backend.close(); await h.exit()
})

test('a session is not let go while one of its calls is still running', async () => {
  const h = await startHost({ idleMs: 200, tickMs: 50 })
  h.browser.waitFor = () => new Promise(() => {})
  const hax = driver(h.pipe, 'hax', 'Hax')
  await hax.server.call('list_pages', {})
  hax.server.call('wait_for', { pageId: 101, text: ['x'] })
  await sleep(600)
  assert.equal(h.seen.some((m) => m.cmd === 'driver_left'), false)
  hax.backend.close(); await h.exit()
})

test('the pill names an agent waiting for the browser, and a waiting agent shortens the idle wait', async () => {
  const h = await startHost({ idleMs: 60000, idleWhenWaitedMs: 400, waitingMs: 300, tickMs: 50 })
  const hax = driver(h.pipe, 'hax', 'Hax')
  await hax.server.call('list_pages', {})
  const cc = driver(h.pipe, 'claude-code', 'Claude Code', 5000)
  const t0 = Date.now()
  const r = await cc.server.call('list_pages', {})
  assert.equal(r.isError, false, text(r))
  assert.ok(Date.now() - t0 < 3000, 'the idle holder went once someone was waiting')
  const waits = h.seen.filter((m) => m.cmd === 'waiting')
  assert.deepEqual(waits[0], { cmd: 'waiting', labels: ['Claude Code'] })
  assert.deepEqual(waits.at(-1), { cmd: 'waiting', labels: [] }, 'the line goes once the waiter is in')
  cc.backend.close(); hax.backend.close(); await h.exit()
})

// Slice 8, reload without the owner: a change to the extension's files goes live with no trip to
// chrome://extensions, but never under a driver's feet.
test('a change to the extension files reloads it, but only when no agent is driving', async () => {
  const h = await startHost({ reloadDebounceMs: 100, tickMs: 50 })
  const hax = driver(h.pipe, 'hax', 'Hax')
  await hax.server.call('list_pages', {})
  writeFileSync(join(extDir, 'core.js'), `// ${Date.now()}`)
  await sleep(500)
  assert.equal(h.seen.some((m) => m.cmd === 'reload'), false, 'not while Hax drives')
  hax.backend.close()
  await sleep(500)
  assert.ok(h.seen.some((m) => m.cmd === 'reload'), 'once the browser is free')
  await h.exit()
})

test('the helper refuses an upload outside the upload folder even when the server is bypassed', async () => {
  const h = await startHost()
  // A raw driver on the pipe, with no server in front, as a careless harness might be.
  const s = net.connect(h.pipe)
  const lines = []
  s.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean).map((l) => JSON.parse(l))))
  await new Promise((r) => s.on('connect', r))
  const token = readFileSync(tokenPathFor(h.pipe), 'utf8').trim()
  s.write(JSON.stringify({ hello: 'raw', token }) + '\n'); await sleep(100)
  s.write(JSON.stringify({ id: 1, cmd: 'upload', args: [101, 'cv', [secret]] }) + '\n')
  s.write(JSON.stringify({ id: 2, cmd: 'upload', args: [101, 'cv', [join(apps, '..', '..', 'secret.txt')]] }) + '\n')
  s.write(JSON.stringify({ id: 3, cmd: 'upload', args: [101, 'cv', [cv]] }) + '\n')
  s.write(JSON.stringify({ id: 4, cmd: 'attached', args: [] }) + '\n')
  s.write(JSON.stringify({ id: 5, cmd: 'constructor', args: [] }) + '\n')
  await sleep(300)
  const by = (id) => lines.find((l) => l.id === id)
  assert.match(by(1).error, /outside the folders uploads may come from/)
  assert.match(by(2).error, /outside the folders uploads may come from/)
  assert.equal(by(3).error, undefined, 'a file in the applications folder goes through')
  assert.match(by(4).error, /unknown command attached/)
  assert.match(by(5).error, /unknown command constructor/)
  assert.equal(h.seen.filter((m) => m.cmd === 'upload').length, 1, 'only the allowed upload reached the extension')
  s.destroy(); await h.exit()
})

test('S0 P0-8: the helper needs its local token, and the pipe and token are owner-only', async () => {
  const h = await startHost()
  const raw = async (hello) => {
    const s = net.connect(h.pipe)
    const lines = []
    s.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean).map((l) => JSON.parse(l))))
    await new Promise((r) => s.on('connect', r))
    s.write(JSON.stringify(hello) + '\n')
    await sleep(150)
    return { s, lines }
  }
  const none = await raw({ hello: 'intruder', label: 'intruder' })
  assert.match(none.lines[0]?.error ?? '', /unauthorized/)
  none.s.destroy()
  const wrong = await raw({ hello: 'intruder', label: 'intruder', token: 'not-the-token' })
  assert.match(wrong.lines[0]?.error ?? '', /unauthorized/)
  wrong.s.destroy()
  assert.equal(h.seen.some((m) => m.cmd === 'driver_joined'), false, 'no unknown caller joined the browser')
  const d = driver(h.pipe, 'hax', 'Hax')
  assert.equal((await d.server.call('list_pages', {})).isError, false)
  assert.equal(h.seen.filter((m) => m.cmd === 'driver_joined').length, 1)
  // An unknown caller while Hax holds the browser is refused as unknown, not told who holds it.
  const during = await raw({ hello: 'intruder2', label: 'intruder2' })
  assert.match(during.lines[0]?.error ?? '', /unauthorized/)
  assert.doesNotMatch(JSON.stringify(during.lines), /Hax|busy/)
  during.s.destroy()
  const tokenFile = tokenPathFor(h.pipe)
  assert.equal(existsSync(tokenFile), true)
  if (process.platform !== 'win32') {
    assert.equal(statSync(tokenFile).mode & 0o777, 0o600, 'token file is owner-only')
    assert.equal(statSync(h.pipe).mode & 0o777, 0o600, 'socket is owner-only')
    assert.equal(statSync(tokenFile).uid, process.getuid(), 'token file belongs to the owner')
    assert.equal(statSync(h.pipe).uid, process.getuid(), 'socket belongs to the owner')
  }
  d.backend.close(); await h.exit()
  if (process.platform !== 'win32') assert.equal(existsSync(tokenFile), false, 'the helper removes its token on exit')
})

test('Stop from the extension reaches the driver, ends its session and frees the browser', async () => {
  const h = await startHost()
  h.browser.waitFor = () => new Promise(() => {})
  const hax = driver(h.pipe, 'hax', 'Hax')
  await hax.server.call('list_pages', {})
  const pending = hax.server.call('wait_for', { pageId: 101, text: ['x'] })
  await sleep(100)
  h.send({ event: 'stopped', by: 'owner' })
  assert.match(text(await pending), /Stopped by the owner/)
  assert.match(text(await hax.server.call('list_pages', {})), /Stopped by the owner/)
  const next = driver(h.pipe, 'claude-code', 'Claude Code')
  assert.equal((await next.server.call('list_pages', {})).isError, false, 'a new session may drive again')
  next.backend.close(); hax.backend.close(); await h.exit()
})

test('the helper logs commands and who drove, never the values typed', async () => {
  const h = await startHost()
  const d = driver(h.pipe, 'hax', 'Hax')
  const snap = text(await d.server.call('take_snapshot', { pageId: 101 }))
  const uid = snap.match(/uid=(\S+) textbox "Name\*"/)[1]
  await d.server.call('fill', { pageId: 101, uid, value: 'Ada Lovelace the secret value' })
  d.backend.close(); await h.exit()
  const files = readdirSync(logDir)
  assert.equal(files.length, 1)
  assert.match(files[0], /^host-\d{4}-\d{2}-\d{2}\.jsonl$/)
  const body = readFileSync(join(logDir, files[0]), 'utf8')
  const kinds = body.trim().split('\n').map((l) => JSON.parse(l).kind)
  for (const k of ['started', 'driver_joined', 'cmd', 'done', 'driver_left', 'extension_gone']) assert.ok(kinds.includes(k), k)
  assert.match(body, /"cmd":"fill"/)
  assert.doesNotMatch(body, /Ada Lovelace|secret value/)
})

test('registration: the files name the extension by its fixed id, the upload folder and one registry key', () => {
  const id = extensionId()
  assert.match(id, /^[a-p]{32}$/)
  const out = join(work, 'local')
  const p = plan({ root: DEMO, out, platform: 'win32' })
  const manifest = JSON.parse(p.files[join(out, 'com.haxjobs.browser.json')])
  assert.equal(manifest.name, 'com.haxjobs.browser')
  assert.equal(manifest.type, 'stdio')
  assert.deepEqual(manifest.allowed_origins, [`chrome-extension://${id}/`])
  assert.equal(manifest.path, join(out, 'host.cmd'))
  assert.match(p.files[join(out, 'host.cmd')], /host\.mjs/)
  const config = JSON.parse(p.files[join(out, 'host.config.json')])
  assert.equal(config.uploadRoots.length, 1)
  assert.match(config.uploadRoots[0].replace(/\\/g, '/'), /campaign\/applications$/)
  assert.match(config.logDir.replace(/\\/g, '/'), /logs\/browser$/)
  assert.deepEqual(p.reg.slice(0, 2), ['add', REG_KEY])
  assert.equal(REG_KEY, 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.haxjobs.browser')
  // The dry run writes nothing and touches no registry.
  const outDry = join(work, 'dry')
  const dryConfig = join(work, 'dry-config')
  const said = execFileSync(process.execPath, [join(HERE, '..', 'host', 'register.mjs'), '--dry-run', '--out', outDry], { encoding: 'utf8', env: { ...process.env, HJ_ROOT: DEMO, XDG_CONFIG_HOME: dryConfig } })
  assert.match(said, /Would write/)
  if (process.platform === 'win32') assert.match(said, /Would run: reg add/)
  else assert.match(said, /Would register the helper in/)
  assert.equal(existsSync(outDry), false)
  assert.equal(existsSync(dryConfig), false)
})

test('Linux registration writes per-browser manifests and executable helpers, and removes them on unregister', { skip: process.platform !== 'linux' ? 'Linux only' : false }, () => {
  const home = join(work, 'linux-home')
  const config = join(home, '.config')
  const out = join(work, 'linux-local')
  const env = { ...process.env, HJ_ROOT: DEMO, HOME: home, XDG_CONFIG_HOME: config }
  const id = extensionId()
  const said = execFileSync(process.execPath, [join(HERE, '..', 'host', 'register.mjs'), '--out', out, '--browser', 'all'], { encoding: 'utf8', env })
  assert.match(said, new RegExp(`extension id ${id}`))
  const dirs = { chrome: 'google-chrome', edge: 'microsoft-edge', brave: 'BraveSoftware/Brave-Browser' }
  for (const [browser, dir] of Object.entries(dirs)) {
    const manifestPath = join(config, dir, 'NativeMessagingHosts', browser === 'chrome' ? 'com.haxjobs.browser.json' : `com.haxjobs.browser.${browser}.json`)
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    const helper = join(out, browser === 'chrome' ? 'host.sh' : `host-${browser}.sh`)
    assert.equal(manifest.name, 'com.haxjobs.browser')
    assert.equal(manifest.type, 'stdio')
    assert.deepEqual(manifest.allowed_origins, [`chrome-extension://${id}/`])
    assert.equal(manifest.path, helper)
    const script = readFileSync(helper, 'utf8')
    assert.match(script, /^#!\/bin\/sh\n/)
    assert.match(script, /ELECTRON_RUN_AS_NODE=1 exec/)
    assert.match(script, /host\.mjs/)
    if (browser !== 'chrome') assert.match(script, new RegExp(`--browser=${browser}`))
    assert.ok(statSync(helper).mode & 0o111, 'the helper script is executable')
  }
  assert.ok(existsSync(join(out, 'host.config.json')))
  const removed = execFileSync(process.execPath, [join(HERE, '..', 'host', 'register.mjs'), '--unregister', '--out', out, '--browser', 'all'], { encoding: 'utf8', env })
  assert.match(removed, /removed the native host manifest/)
  for (const [browser, dir] of Object.entries(dirs)) assert.equal(existsSync(join(config, dir, 'NativeMessagingHosts', browser === 'chrome' ? 'com.haxjobs.browser.json' : `com.haxjobs.browser.${browser}.json`)), false)
  for (const browser of Object.keys(dirs)) assert.equal(existsSync(join(out, browser === 'chrome' ? 'host.sh' : `host-${browser}.sh`)), false)
  assert.equal(existsSync(join(out, 'host.config.json')), true, 'the shared config stays')
})

test('the extension asks for the plan\'s permissions and nothing more', () => {
  const m = JSON.parse(readFileSync(join(HERE, '..', 'extension', 'manifest.json'), 'utf8'))
  assert.equal(m.manifest_version, 3)
  assert.deepEqual([...m.permissions].sort(), ['alarms', 'debugger', 'nativeMessaging', 'storage', 'tabGroups', 'tabs'])
  assert.deepEqual(m.host_permissions, ['<all_urls>'])
  for (const no of ['scripting', 'cookies', 'history', 'downloads', 'identity', 'webRequest', 'offscreen']) assert.ok(!m.permissions.includes(no), no)
  assert.match(readFileSync(join(HERE, '..', 'extension', 'PERMISSIONS.md'), 'utf8'), /debugger/)
  assert.equal(m.background.type, 'module')
})

// Linux, 2026-11-18: a Unix socket is a file, and it outlives the helper that made it (a Windows pipe
// does not). The helper exited when the extension went, left /tmp/haxjobs-browser.sock behind, and
// every helper Chrome started after it failed with EADDRINUSE, so the HaxJobs browser was down until
// someone deleted the file. Written before the fix.
const unixOnly = process.platform === 'win32' ? 'Windows pipes leave no file behind' : false

test('a helper leaves no socket file behind when the extension goes', { skip: unixOnly }, async () => {
  const h = await startHost()
  assert.equal(existsSync(h.pipe), true)
  await h.exit()
  assert.equal(existsSync(h.pipe), false, 'the socket file is gone')
})

test('a helper starts over a socket file left by one that died without cleaning up', { skip: unixOnly }, async () => {
  const pipe = pipeName()
  // A helper killed outright: its socket file stays, and nothing listens on it.
  try {
    execFileSync(process.execPath, ['-e', `require('net').createServer().listen(${JSON.stringify(pipe)}, () => process.kill(process.pid, 'SIGKILL'))`], { stdio: 'ignore' })
  } catch { /* killed on purpose */ }
  assert.equal(existsSync(pipe), true, 'the stale socket file is there')
  const p = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: pipe, HJ_BROWSER_HOST_CONFIG: configFile }, stdio: ['pipe', 'pipe', 'inherit'] })
  try {
    let ok = false
    for (let i = 0; i < 40 && !ok; i++) {
      ok = await new Promise((r) => { const s = net.connect(pipe); s.on('connect', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })
      if (!ok) await sleep(50)
    }
    assert.equal(ok, true, 'the new helper listens on the pipe')
    assert.equal(p.exitCode, null, 'and is still running')
    // One start line, not one per try (seen live, 2026-11-18).
    let lines = []
    let mine = []
    for (let i = 0; i < 40; i++) {
      const file = join(logDir, `host-${new Date().toISOString().slice(0, 10)}.jsonl`)
      if (existsSync(file)) {
        try {
          lines = readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l))
          mine = lines.filter((l) => l.pipe === pipe)
          if (mine.some((l) => l.kind === 'started')) break
        } catch { /* the helper may still be writing the line */ }
      }
      await sleep(50)
    }
    assert.equal(mine.filter((l) => l.kind === 'started').length, 1, 'started is logged once')
    assert.equal(lines.filter((l) => l.kind === 'stale_pipe_removed' && l.pipe === pipe).length, 1)
  } finally {
    if (p.exitCode === null && p.signalCode === null) await new Promise((r) => { p.on('exit', r); p.stdin.end() })
    rmSync(pipe, { force: true })
  }
})

test('a second helper does not take a live helper\'s socket', { skip: unixOnly }, async () => {
  const h = await startHost()
  try {
    const second = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: h.pipe, HJ_BROWSER_HOST_CONFIG: configFile }, stdio: ['pipe', 'pipe', 'inherit'] })
    const code = await Promise.race([new Promise((r) => second.on('exit', r)), sleep(5000).then(() => { second.kill(); return 'still running' })])
    assert.equal(code, 3, 'the second helper stops with the in-use code')
    assert.equal(existsSync(h.pipe), true, 'the live helper keeps its socket file')
    const reach = await new Promise((r) => { const s = net.connect(h.pipe); s.on('connect', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })
    assert.equal(reach, true, 'and is still reachable')
  } finally { await h.exit() }
})
