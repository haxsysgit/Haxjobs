// Plan 013.5 L: screen recording of a watched run. The frames come from the extension (Page.startScreencast); the
// server takes them every few seconds, writes them with a player page, and stops by itself at a time limit. Written
// before the server code; the real Chrome half is in screencast.chrome.test.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, readdirSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'

const work = mkdtempSync(join(tmpdir(), 'hax-cast-'))
test.after(() => rmSync(work, { recursive: true, force: true }))
const JPEG = Buffer.from('fake-jpeg').toString('base64')

function setup({ now } = {}) {
  const backend = fakeBrowser()
  let queued = []
  let t = 1000
  const log = []
  backend.screencastStart = async (pageId, o) => { log.push(['start', pageId, o]) }
  backend.screencastFrames = async () => { const frames = queued; queued = []; return { frames, dropped: 0, recording: true } }
  backend.screencastStop = async (pageId) => { log.push(['stop', pageId]); const frames = queued; queued = []; return { frames, dropped: 1 } }
  const frame = (n = 1) => { for (let i = 0; i < n; i++) queued.push({ data: JPEG, t: (t += 400) }) }
  const frameAt = (n, gap) => { for (let i = 0; i < n; i++) queued.push({ data: JPEG, t: (t += gap) }) }
  const recordDir = join(work, `rec${Math.random().toString(36).slice(2)}`)
  const server = createBrowserServer({ backend, human: null, recordDir, sessionId: 'sess-42', pullMs: 60000, ffmpeg: () => false, ...(now ? { now } : {}) })
  const call = async (name, args = {}) => {
    const r = await server.call(name, { pageId: 101, ...args })
    return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
  }
  return { call, frame, frameAt, log, recordDir }
}

test('screencast_start and screencast_stop record the page into a folder named with the session, with a player', async () => {
  const s = setup()
  const r = await s.call('screencast_start')
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /never leaves this machine/)
  const [dir] = readdirSync(s.recordDir).filter((d) => d.includes('sess-42-page101'))
  assert.ok(dir, 'a folder named with the session and the page')
  s.frame(3)
  const stop = await s.call('screencast_stop')
  assert.equal(stop.isError, false, stop.text)
  assert.match(stop.text, /3 frame\(s\)/)
  assert.match(stop.text, /1 frame\(s\) dropped/)
  const files = readdirSync(join(s.recordDir, dir))
  assert.deepEqual(files.filter((f) => f.endsWith('.jpg')).sort(), ['000001.jpg', '000002.jpg', '000003.jpg'])
  assert.ok(files.includes('index.html'))
  assert.match(readFileSync(join(s.recordDir, dir, 'frames.js'), 'utf8'), /\["000001\.jpg",0\],\["000002\.jpg",400\]/)
  const index = readFileSync(join(s.recordDir, 'recordings.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(index[0].session, 'sess-42')
  assert.equal(index[0].frames, 3)
})

test('a second start on a page being recorded is refused, and a stop with no recording too', async () => {
  const s = setup()
  await s.call('screencast_start')
  assert.match((await s.call('screencast_start')).text, /already being recorded/)
  await s.call('screencast_stop')
  assert.match((await s.call('screencast_stop')).text, /not being recorded/)
})

test('a folder outside the allowed ones is refused', async () => {
  const s = setup()
  const r = await s.call('screencast_start', { filePath: '/srv/elsewhere-not-allowed' })
  assert.equal(r.isError, true)
  assert.match(r.text, /outside the folders/)
  assert.equal(s.log.length, 0)
})

test('the player is there from the first moment, so a run that ends without a stop is still playable', async () => {
  const s = setup()
  await s.call('screencast_start')
  const [dir] = readdirSync(s.recordDir)
  assert.ok(existsSync(join(s.recordDir, dir, 'index.html')))
  assert.match(readFileSync(join(s.recordDir, dir, 'frames.js'), 'utf8'), /window\.FRAMES = \[\]/)
  await s.call('screencast_stop')
})

test('a recording stops by itself at its time limit', async () => {
  let clock = Date.parse('2026-11-30T12:00:00Z')
  const s = setup({ now: () => new Date(clock) })
  await s.call('screencast_start', { maxMinutes: 1 })
  s.frame(2)
  clock += 61000
  // The server's own pull, as its timer would run it.
  const r = await s.call('screencast_stop')
  assert.match(r.text, /2 frame\(s\)/)
  assert.match(r.text, /time limit was reached/)
  assert.ok(s.log.some((l) => l[0] === 'stop'))
})

test('a page that repaints all the time is kept at about four frames a second, not every repaint (live proof, 2026-11-30)', async () => {
  // The first live recording, a Wikipedia page for 46 seconds, wrote 3,224 frames and 144 MB: at that rate a
  // 30-minute run is several gigabytes. Frames closer than 250 ms to the last kept one are left out and counted.
  const s = setup()
  await s.call('screencast_start')
  s.frameAt(40, 50) // 40 frames 50 ms apart: two seconds of a busy page
  const stop = await s.call('screencast_stop')
  assert.equal(stop.isError, false, stop.text)
  const kept = Number(stop.text.match(/(\d+) frame\(s\),/)[1])
  assert.ok(kept >= 7 && kept <= 9, `kept ${kept} of 40`)
  assert.match(stop.text, /left out to keep about 4 a second/)
})

test('the extension keeps about four frames a second and still acknowledges every one (live proof, 2026-11-30)', async () => {
  // In the owner's Chrome a busy page sent about 70 frames a second; the extension buffered and passed them all on, and
  // its worker restarted mid-recording, which ended the recording. The core now keeps one frame per 250 ms.
  const { createCore, dayTitle } = await import('../extension/core.js')
  const sent = []
  const browser = {
    listGroups: async () => [{ groupId: 1, title: dayTitle(new Date()) }],
    listTabs: async () => [{ tabId: 5, groupId: 1, url: 'https://example.com/', title: 'Example', active: true }],
    attach: async () => {}, detach: async () => {},
    send: async (tabId, method, params) => { sent.push(method); return { result: { value: 'visible' } } },
  }
  const core = createCore({ browser })
  await core.screencastStart(5)
  for (let i = 0; i < 40; i += 1) core.onEvent(5, 'Page.screencastFrame', { data: JPEG, sessionId: i, metadata: { timestamp: 100 + i * 0.05 } })
  await new Promise((r) => setTimeout(r, 10))
  const r = await core.screencastFrames(5)
  assert.ok(r.frames.length >= 7 && r.frames.length <= 9, `kept ${r.frames.length} of 40`)
  assert.equal(sent.filter((m) => m === 'Page.screencastFrameAck').length, 40, 'every frame acknowledged')
})
