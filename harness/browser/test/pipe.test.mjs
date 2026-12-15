// Plan 009 slice 2: the link from the MCP server to the native helper (the named pipe slice 1 proved),
// tested against a fake helper with no Chrome. Written before the code. Every failure becomes one
// plain line, never a timeout: no helper, busy with another driver, the extension went away, and
// stopped by the owner.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeBackend, defaultPipe } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'

let n = 0
const pipeName = () => process.platform === 'win32'
  ? `\\\\.\\pipe\\hax-browser-test-${process.pid}-${++n}`
  : join(tmpdir(), `hax-browser-test-${process.pid}-${++n}.sock`)

// A helper as slice 3 will build it: one driver at a time, commands forwarded to the "extension"
// (here the fake browser), events pushed without an id.
function fakeHelper(path, browser = fakeBrowser()) {
  let holder = null
  const sockets = new Set()
  const hellos = []
  const server = net.createServer((s) => {
    sockets.add(s)
    let buf = '', me = null
    s.on('close', () => { sockets.delete(s); if (holder === s) holder = null })
    s.on('error', () => {})
    s.on('data', async (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1)
        if (!me) {
          hellos.push(m)
          if (holder) { s.end(JSON.stringify({ error: 'busy', holder: holder.label }) + '\n'); return }
          me = m.hello; s.label = m.label ?? m.hello; holder = s
          s.write(JSON.stringify({ ok: true }) + '\n')
          continue
        }
        try {
          const result = await browser[m.cmd](...(m.args ?? []))
          s.write(JSON.stringify({ id: m.id, result: result ?? null }) + '\n')
        } catch (e) { s.write(JSON.stringify({ id: m.id, error: e.message }) + '\n') }
      }
    })
  })
  const listen = () => new Promise((res) => server.listen(path, res))
  return {
    browser, hellos, listen,
    push: (event) => { for (const s of sockets) s.write(JSON.stringify(event) + '\n') },
    // The helper lets an idle holder go (slice 8): it says so, then closes that one connection.
    release: () => { for (const s of sockets) if (s === holder) { s.write(JSON.stringify({ event: 'released', reason: 'idle' }) + '\n'); holder = null; s.end() } },
    drop: () => new Promise((res) => { for (const s of sockets) s.destroy(); server.close(() => res()) }),
    close: () => new Promise((res) => { for (const s of sockets) s.destroy(); server.close(() => res()) }),
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const text = (r) => r.content.map((c) => c.text ?? '').join('\n')

test('the default pipe is the HaxJobs one, overridable by HJ_BROWSER_PIPE', () => {
  assert.match(defaultPipe({}), /haxjobs-browser/)
  assert.equal(defaultPipe({ HJ_BROWSER_PIPE: 'x' }), 'x')
})

test('with no helper running, a call says so at once in one line', async () => {
  const t0 = Date.now()
  const backend = pipeBackend({ path: pipeName(), driver: 'claude-code', label: 'Claude Code' })
  const r = await createBrowserServer({ backend }).call('list_pages', {})
  assert.equal(r.isError, true)
  assert.match(text(r), /The HaxJobs browser extension is not running/)
  assert.ok(Date.now() - t0 < 2000, 'no long wait when it never ran')
  backend.close()
})

test('a call goes through the helper and back, with the driver named in the hello', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const backend = pipeBackend({ path, driver: 'hax', label: 'Hax, HaxJobs profile' })
  const server = createBrowserServer({ backend })
  const r = await server.call('take_snapshot', { pageId: 101 })
  assert.equal(r.isError, false, text(r))
  assert.match(text(r), /textbox "Name\*" required/)
  assert.deepEqual(h.hellos[0], { hello: 'hax', label: 'Hax, HaxJobs profile' })
  // One connection for the whole session: a second call does not say hello again (slice 1 finding).
  await server.call('list_pages', {})
  assert.equal(h.hellos.length, 1)
  backend.close(); await h.close()
})

test('a second driver is told who holds the browser', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const hax = pipeBackend({ path, driver: 'hax', label: 'Hax, HaxJobs profile' })
  const cc = pipeBackend({ path, driver: 'claude-code', label: 'Claude Code', busyWaitMs: 0 })
  assert.equal((await createBrowserServer({ backend: hax }).call('list_pages', {})).isError, false)
  const r = await createBrowserServer({ backend: cc }).call('list_pages', {})
  assert.equal(r.isError, true)
  assert.match(text(r), /The browser is in use by Hax, HaxJobs profile/)
  hax.close(); await sleep(100)
  const again = await createBrowserServer({ backend: cc }).call('list_pages', {})
  assert.equal(again.isError, false, 'the next driver gets it once the holder leaves')
  cc.close(); await h.close()
})

// Slice 8, two agents: a driver told the browser is busy waits and tries again for a while before saying so.
test('a second driver waits for the browser and gets it when the holder lets go', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const hax = pipeBackend({ path, driver: 'hax', label: 'Hax' })
  const cc = pipeBackend({ path, driver: 'claude-code', label: 'Claude Code', busyWaitMs: 3000, retryMs: 50 })
  assert.equal((await createBrowserServer({ backend: hax }).call('list_pages', {})).isError, false)
  setTimeout(() => hax.close(), 300)
  const t0 = Date.now()
  const r = await createBrowserServer({ backend: cc }).call('list_pages', {})
  assert.equal(r.isError, false, text(r))
  assert.ok(Date.now() - t0 >= 250, 'it waited for the holder')
  cc.close(); await h.close()
})

test('a driver waiting for the browser keeps waiting through an extension reload, then gets in', async () => {
  const path = pipeName()
  const browser = fakeBrowser()
  let h = fakeHelper(path, browser); await h.listen()
  const hax = pipeBackend({ path, driver: 'hax', label: 'Hax' })
  const cc = pipeBackend({ path, driver: 'claude-code', label: 'Claude Code', busyWaitMs: 3000, retryMs: 50 })
  await createBrowserServer({ backend: hax }).call('list_pages', {})
  // The holder is let go and the extension reloads itself while Claude Code waits.
  setTimeout(async () => { await h.drop(); setTimeout(async () => { h = fakeHelper(path, browser); await h.listen() }, 300) }, 200)
  const r = await createBrowserServer({ backend: cc }).call('list_pages', {})
  assert.equal(r.isError, false, text(r))
  hax.close(); cc.close(); await h.close()
})

test('a driver that waits too long is told who holds the browser and how long it waited', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const hax = pipeBackend({ path, driver: 'hax', label: 'Hax' })
  const cc = pipeBackend({ path, driver: 'claude-code', label: 'Claude Code', busyWaitMs: 300, retryMs: 50 })
  await createBrowserServer({ backend: hax }).call('list_pages', {})
  const r = await createBrowserServer({ backend: cc }).call('list_pages', {})
  assert.equal(r.isError, true)
  assert.match(text(r), /The browser is in use by Hax\. Waited \d+ s/)
  hax.close(); cc.close(); await h.close()
})

test('a session let go for being idle joins again on its next call, without an error', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const hax = pipeBackend({ path, driver: 'hax', label: 'Hax' })
  const server = createBrowserServer({ backend: hax })
  assert.equal((await server.call('list_pages', {})).isError, false)
  h.release(); await sleep(100)
  const r = await server.call('list_pages', {})
  assert.equal(r.isError, false, text(r))
  assert.equal(h.hellos.length, 2, 'it said hello again')
  hax.close(); await h.close()
})

test('when the extension goes away and comes back, the call waits for it and goes through', async () => {
  const path = pipeName()
  const browser = fakeBrowser()
  let h = fakeHelper(path, browser); await h.listen()
  const backend = pipeBackend({ path, driver: 'hax', label: 'Hax', returnWaitMs: 3000, retryMs: 100 })
  const server = createBrowserServer({ backend })
  assert.equal((await server.call('list_pages', {})).isError, false)
  await h.drop(); await sleep(100) // the extension went away a moment before the next call
  setTimeout(async () => { h = fakeHelper(path, browser); await h.listen() }, 500)
  const r = await server.call('list_pages', {})
  assert.equal(r.isError, false, text(r))
  backend.close(); await h.close()
})

test('when the extension does not come back, the call says so in one line', async () => {
  const path = pipeName()
  const h = fakeHelper(path); await h.listen()
  const backend = pipeBackend({ path, driver: 'hax', label: 'Hax', returnWaitMs: 400, retryMs: 100 })
  const server = createBrowserServer({ backend })
  await server.call('list_pages', {})
  await h.drop(); await sleep(100)
  const r = await server.call('list_pages', {})
  assert.equal(r.isError, true)
  assert.match(text(r), /The browser extension went away and did not come back/)
  backend.close()
})

test('a call in flight when the link drops is answered, not left hanging', async () => {
  const path = pipeName()
  const browser = fakeBrowser()
  browser.waitFor = () => new Promise(() => {}) // never answers
  const h = fakeHelper(path, browser); await h.listen()
  const backend = pipeBackend({ path, driver: 'hax', label: 'Hax', returnWaitMs: 200, retryMs: 50 })
  const server = createBrowserServer({ backend })
  await server.call('list_pages', {})
  const pending = server.call('wait_for', { pageId: 101, text: ['x'] })
  await sleep(100); await h.drop()
  const r = await pending
  assert.equal(r.isError, true)
  assert.match(text(r), /The browser extension went away/)
  backend.close()
})

test('Stop pressed by the owner ends the task in hand: this call and any call in the hold say so; after the hold the browser comes back', async () => {
  const path = pipeName()
  const browser = fakeBrowser()
  browser.waitFor = () => new Promise(() => {})
  const h = fakeHelper(path, browser); await h.listen()
  const backend = pipeBackend({ path, driver: 'hax', label: 'Hax', stopHoldMs: 300 })
  const server = createBrowserServer({ backend })
  await server.call('list_pages', {})
  const pending = server.call('wait_for', { pageId: 101, text: ['x'] })
  await sleep(50)
  h.push({ event: 'stopped', by: 'owner' })
  let r = await pending
  assert.equal(r.isError, true)
  assert.match(text(r), /Stopped by the owner/)
  assert.match(text(r), /new instruction/)
  // a retry straight away is refused: the agent cannot carry the stopped task on
  r = await server.call('list_pages', {})
  assert.equal(r.isError, true)
  assert.match(text(r), /Stopped by the owner/)
  // after the hold, the next call (the owner's next instruction) connects again, with no restart
  await sleep(350)
  r = await server.call('list_pages', {})
  assert.notEqual(r.isError, true)
  assert.equal(h.hellos.length, 2)
  backend.close(); await h.close()
})
