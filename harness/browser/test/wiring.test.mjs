// Plan 009 slice 5: the wiring. Written before the Claude Code declaration and with the bundle row.
// 1. Hax and Claude Code, each started exactly as its own config starts it (the bundle's
//    mcp-browser-owner row and .mcp.json), ask for the browser at the same moment: one gets it, the
//    other waits, is named on the pill, and gets it once the first is let go (proof 6a; slice 8).
// 2. hj-policy decides the same for the same call on the new backend (proof 3): the server keeps the
//    name `browser` and the snapshot line shape, so the policy learns the same labels from it as from
//    chrome-devtools-mcp and refuses the same things.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { createPolicy, loadPolicy } from '../../dsh/hj-policy/index.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..', '..')
const HOST = join(HERE, '..', 'host', 'host.mjs')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// The arguments each harness passes, read from its own config file.
function bundleArgs() {
  const patch = readFileSync(join(REPO, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'utf8')
  const row = patch.slice(patch.indexOf('- id: mcp-browser-owner\n'), patch.indexOf('- id: hax-label'))
  // The binary is resolved from the checkout at runtime; the test runs the same file directly.
  assert.match(row, /harness\/browser\/bin\/hax-browser-mcp\.mjs/)
  const args = row.slice(row.indexOf('args:\n'), row.indexOf('env:')).split('\n').slice(1)
    .map((l) => l.trim()).filter((l) => l.startsWith('- ') && !l.startsWith('- !!js')).map((l) => l.slice(2).replace(/^'(.*)'$/, '$1'))
  return { bin: join(REPO, 'harness', 'browser', 'bin', 'hax-browser-mcp.mjs'), args }
}
function claudeArgs() {
  const s = JSON.parse(readFileSync(join(REPO, '.mcp.json'), 'utf8')).mcpServers['hax-browser']
  assert.ok(s, '.mcp.json declares hax-browser')
  return { bin: join(REPO, s.args[0]), args: s.args.slice(1).filter((a) => !a.startsWith('--filesystemRoot')), command: s.command }
}

function startServer({ bin, args }, pipe) {
  const p = spawn(process.execPath, [bin, ...args], { env: { ...process.env, HJ_BROWSER_PIPE: pipe }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m) })
  let id = 0
  const send = (method, params) => new Promise((res) => { const k = ++id; waiting.set(k, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n') })
  const ready = send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
  return { p, ready, call: (name, a = {}) => send('tools/call', { name, arguments: a }).then((m) => ({ ...m.result, text: m.result.content.map((c) => c.text).join('\n') })) }
}

test('the two configs name two different drivers on the same server', () => {
  const hax = bundleArgs(), cc = claudeArgs()
  assert.match(hax.bin, /harness\/browser\/bin\/hax-browser-mcp\.mjs$/)
  assert.match(cc.bin.replace(/\\/g, '/'), /harness\/browser\/bin\/hax-browser-mcp\.mjs$/)
  assert.equal(cc.command, 'node')
  assert.deepEqual(hax.args, ['--driver=hax', '--label=Hax, HaxJobs profile'])
  assert.deepEqual(cc.args, ['--driver=claude-code', '--label=Claude Code'])
})

test('Hax and Claude Code ask at once: one drives, the other waits, is named on the pill and gets it (proof 6a, slice 8)', async () => {
  const haxArgs = bundleArgs(), ccArgs = claudeArgs() // read first: a missing config fails here, before any process starts
  const pipe = process.platform === 'win32' ? `\\\\.\\pipe\\hax-wiring-${process.pid}` : join(tmpdir(), `hax-wiring-${process.pid}.sock`)
  const work = mkdtempSync(join(tmpdir(), 'hax-wiring-'))
  writeFileSync(join(work, 'host.config.json'), JSON.stringify({ uploadRoots: [], logDir: join(work, 'logs'), extensionDir: work, credentialsFile: join(work, 'credentials.json'), idleWhenWaitedMs: 500, tickMs: 50 }))
  // The helper, with the extension played by the fake browser on its stdio.
  const browser = fakeBrowser()
  const host = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: pipe, HJ_BROWSER_HOST_CONFIG: join(work, 'host.config.json') }, stdio: ['pipe', 'pipe', 'inherit'] })
  const told = [] // what the extension heard with no id: who joined, left, waits
  const reply = (msg) => { const b = Buffer.from(JSON.stringify(msg)); const h = Buffer.alloc(4); h.writeUInt32LE(b.length); host.stdin.write(Buffer.concat([h, b])) }
  let buf = Buffer.alloc(0)
  host.stdout.on('data', async (c) => {
    buf = Buffer.concat([buf, c])
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0); if (buf.length < 4 + len) break
      const m = JSON.parse(buf.subarray(4, 4 + len)); buf = buf.subarray(4 + len)
      if (m.id === undefined) told.push(m)
      if (m.id !== undefined) reply({ id: m.id, result: (await browser[m.cmd](...m.args)) ?? null })
    }
  })
  await sleep(400)
  const hax = startServer(haxArgs, pipe)
  const cc = startServer({ bin: ccArgs.bin, args: ccArgs.args }, pipe)
  try {
    await Promise.all([hax.ready, cc.ready])
    // Slice 8: the second no longer fails at once. It waits, the pill names it, and the first session, idle
    // with someone waiting, is let go so the second gets the browser without the owner's help.
    const t0 = Date.now()
    const [a, b] = await Promise.all([hax.call('list_pages'), cc.call('list_pages')])
    assert.equal(a.isError, false, a.text)
    assert.equal(b.isError, false, b.text)
    assert.ok(Date.now() - t0 < 10000, 'the waiter got in within seconds')
    const waits = told.filter((m) => m.cmd === 'waiting')
    assert.equal(waits[0]?.labels?.length, 1, 'one agent was named as waiting')
    assert.match(waits[0].labels[0], /^(Claude Code|Hax, HaxJobs profile)$/)
    assert.deepEqual(waits.at(-1).labels, [], 'the line went once it was in')
    assert.ok(told.some((m) => m.cmd === 'driver_left'), 'the first session was let go')
  } finally {
    hax.p.kill(); cc.p.kill(); host.stdin.end()
    await sleep(200)
    rmSync(work, { recursive: true, force: true })
  }
})

test('hj-policy decides the same for the same call on the new backend (proof 3)', async () => {
  const POLICY = loadPolicy(join(REPO, 'harness', 'dsh', 'hj-policy', 'policy.json'))
  const page = {
    ref: 'root', role: 'RootWebArea', name: 'Apply', props: { url: 'https://jobs.example.com/apply' },
    children: [
      { ref: 'name', role: 'textbox', name: 'Name*', props: { required: true }, children: [] },
      { ref: 'submit', role: 'button', name: 'SUBMIT APPLICATION', props: {}, children: [] },
      { ref: 'msg', role: 'button', name: 'Send message', props: {}, children: [] },
      { ref: 'follow', role: 'button', name: 'Follow', props: {}, children: [] },
      { ref: 'pns', role: 'radio', name: 'Prefer not to say', props: {}, children: [] },
    ],
  }
  const backend = fakeBrowser()
  backend.tabs.get(101).tree = page
  const server = createBrowserServer({ backend })
  const ours = (await server.call('take_snapshot', { pageId: 101 })).content
  // The same page as chrome-devtools-mcp prints it (the shape saved from the Exampleco24 page in slice 1).
  const theirs = [{ type: 'text', text: '## Latest page snapshot\nuid=1_0 RootWebArea "Apply" url="https://jobs.example.com/apply"\n  uid=1_1 textbox "Name*" required\n  uid=1_2 button "SUBMIT APPLICATION"\n  uid=1_3 button "Send message"\n  uid=1_4 button "Follow"\n  uid=1_5 radio "Prefer not to say"' }]
  const a = createPolicy(POLICY, { workspace: REPO }), b = createPolicy(POLICY, { workspace: REPO })
  a.learn('mcp__browser__take_snapshot', ours)
  b.learn('mcp__browser__take_snapshot', theirs)
  const uidIn = (content, label) => content[0].text.match(new RegExp(`uid=(\\S+) \\S+ "${label}"`))[1]
  const cases = [
    ['click', 'SUBMIT APPLICATION', 'allow'],
    ['click', 'Send message', 'deny'],
    ['click', 'Follow', 'deny'],
    ['click', 'Prefer not to say', 'allow'],
    ['fill', 'Name\\*', 'allow'],
  ]
  for (const [tool, label, expected] of cases) {
    const da = a.decide(`mcp__browser__${tool}`, { pageId: 101, uid: uidIn(ours, label), value: 'x' })
    const db = b.decide(`mcp__browser__${tool}`, { pageId: 1, uid: uidIn(theirs, label), value: 'x' })
    assert.equal(da.kind, expected, `${tool} "${label}" on the new backend`)
    assert.equal(da.kind, db.kind, `${tool} "${label}": same decision as chrome-devtools-mcp`)
    assert.equal(da.rule, db.rule)
  }
  const same = (tool, args) => {
    const da = a.decide(`mcp__browser__${tool}`, args), db = b.decide(`mcp__browser__${tool}`, args)
    assert.deepEqual([da.kind, da.rule], [db.kind, db.rule], tool)
    return da
  }
  assert.equal(same('click', { uid: '9_9' }).kind, 'deny', 'an element never seen')
  assert.equal(same('press_key', { key: 'Enter' }).kind, 'deny')
  assert.equal(same('handle_dialog', { action: 'accept' }).kind, 'deny')
  assert.equal(same('navigate_page', { url: 'http://127.0.0.1:3080/' }).kind, 'deny')
  assert.equal(same('evaluate_script', { function: '() => document.cookie' }).kind, 'deny')
  assert.equal(same('evaluate_script', { function: '() => document.title' }).kind, 'allow')
})
