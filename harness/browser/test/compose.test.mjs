// Plan 013.5 H: one call types a message and reads it back (Hax spent 68 finds on seven LinkedIn messages on
// 2026-11-23). `compose` clicks the box, requires focus, types, compares what the box holds with the text, clears and
// types once more on a mismatch, and presses Send only after the read-back matches. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBrowserServer } from '../lib/server.mjs'
import { createHuman, DEFAULT_REGISTRY } from '../lib/human.mjs'
import { TOOLS, HAXJOBS_TOOLS } from '../lib/tools.mjs'

const REGISTRY = JSON.parse(readFileSync(DEFAULT_REGISTRY, 'utf8'))
const work = mkdtempSync(join(tmpdir(), 'hax-compose-'))
test.after(() => rmSync(work, { recursive: true, force: true }))

const MSG = 'How do you stop your review agents agreeing with the author? I built a golden set for mine (it caught two drifts).'

// A messaging page: a box that takes focus on the first or a later click, may drop a chunk of the typing, and two
// buttons whose names are close to each other.
function messaging({ url = 'https://www.linkedin.com/messaging/thread/new/', focusOnClick = 1, drops = [], prefilled = '', sendNames = ['Send', 'Open send options'] } = {}) {
  const log = []
  const box = { ref: 'box', role: 'textbox', name: 'Write a message…', props: { multiline: true, ...(prefilled ? { value: prefilled } : {}) }, children: [] }
  const state = { focused: null, clicks: 0, value: prefilled, typed: 0 }
  const page = { pageId: 7, url, title: 'Messaging | LinkedIn', selected: true }
  const tree = () => ({ ref: 'root', role: 'RootWebArea', name: page.title, props: { url: page.url }, children: [
    { ...box, props: { ...box.props, value: state.value || undefined, focused: state.focused === 'box' || undefined } },
    ...sendNames.map((n, i) => ({ ref: `b${i}`, role: 'button', name: n, props: {}, children: [] })),
  ] })
  const backend = {
    pages: async () => [{ ...page }],
    snapshot: async () => ({ url: page.url, title: page.title, root: tree() }),
    click: async (id, ref, o) => {
      log.push(['click', ref, o])
      if (ref === 'box' && ++state.clicks >= focusOnClick) state.focused = 'box'
      if (ref === 'b0') state.sent = state.value
    },
    typeText: async (id, text, submit, o) => {
      log.push(['type', text, o])
      if (state.focused !== 'box') return
      const drop = drops[state.typed++]
      state.value += drop ? text.slice(0, drop[0]) + text.slice(drop[1]) : text
    },
    pressKey: async (id, k, o) => {
      log.push(['key', k, o])
      if (k === 'Control+a') state.selected = true
      if (k === 'Backspace' && state.selected) { state.value = ''; state.selected = false }
    },
    evaluate: async () => ({ value: null }),
    navigate: async () => ({ url: page.url }),
  }
  return { backend, log, state, page }
}

let n = 0
function setup(opts = {}) {
  const fake = messaging(opts)
  const clock = { t: Date.parse('2026-11-30T12:00:00Z') }
  const human = opts.human === false ? null : createHuman({ registry: REGISTRY, dir: join(work, `d${++n}`), now: () => new Date(clock.t), sleep: async (ms) => { clock.t += ms }, random: () => 0.5, policy: { browser: { sites: { linkedin: { owner_presses: ['^submit( application)?$'] } } } } })
  const server = createBrowserServer({ backend: fake.backend, human })
  const call = async (name, args = {}) => {
    const r = await server.call(name, { pageId: 7, ...args })
    return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
  }
  const uid = async (label) => (await call('find', { query: label })).text.match(new RegExp(`uid=(\\S+) \\S+ "${label}`))[1]
  return { ...fake, call, uid }
}

test('compose is listed as a HaxJobs tool with the box, the text and an optional send button', () => {
  const t = TOOLS.find((x) => x.name === 'compose')
  assert.ok(t, 'compose is in the tool list')
  assert.ok(HAXJOBS_TOOLS.includes('compose'))
  assert.deepEqual(t.inputSchema.required, ['pageId', 'uid', 'text'])
  assert.ok(t.inputSchema.properties.send)
})

test('types, reads back and sends in one call in human mode, key by key', async () => {
  const s = setup()
  const box = await s.uid('Write a message')
  const r = await s.call('compose', { uid: box, text: MSG, send: 'Send' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /read back: matches/i)
  assert.match(r.text, /Clicked button "Send"/)
  assert.equal(s.state.sent, MSG)
  const typed = s.log.filter((l) => l[0] === 'type')
  assert.equal(typed.length, 1)
  assert.ok(typed[0][2]?.human, 'typed with the site\'s human pace')
  assert.ok(!s.log.some((l) => l[0] === 'click' && l[1] === 'b1'), 'never the send options button')
})

test('a dropped chunk is caught, the box cleared and the message typed again before Send', async () => {
  const s = setup({ drops: [[40, 60]] })
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG, send: 'Send' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /did not match .* typed again/i)
  assert.equal(s.state.sent, MSG)
  assert.equal(s.log.filter((l) => l[0] === 'type').length, 2)
})

test('a second mismatch stops before Send and says what the box holds', async () => {
  const s = setup({ drops: [[40, 60], [10, 12]] })
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG, send: 'Send' })
  assert.equal(r.isError, true)
  assert.match(r.text, /not sent/i)
  assert.match(r.text, /the box holds/i)
  assert.equal(s.state.sent, undefined)
})

test('a box that will not take focus is clicked once more, and if it still will not, nothing is typed', async () => {
  const late = setup({ focusOnClick: 2 })
  const ok = await late.call('compose', { uid: await late.uid('Write a message'), text: MSG })
  assert.equal(ok.isError, false, ok.text)
  assert.equal(late.state.value, MSG)

  const never = setup({ focusOnClick: 99 })
  const r = await never.call('compose', { uid: await never.uid('Write a message'), text: MSG })
  assert.equal(r.isError, true)
  assert.match(r.text, /did not take focus/i)
  assert.equal(never.log.filter((l) => l[0] === 'type').length, 0)
})

test('text already in the box is cleared first', async () => {
  const s = setup({ prefilled: 'old draft ' })
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG })
  assert.equal(r.isError, false, r.text)
  assert.equal(s.state.value, MSG)
})

test('without send it stops after the read-back; with a send name that is not one button it refuses to guess', async () => {
  const s = setup()
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG })
  assert.equal(r.isError, false)
  assert.equal(s.state.sent, undefined)

  const two = setup({ sendNames: ['Send', 'Send'] })
  const r2 = await two.call('compose', { uid: await two.uid('Write a message'), text: MSG, send: 'Send' })
  assert.equal(r2.isError, true)
  assert.match(r2.text, /typed and checked/i)
  assert.equal(two.state.sent, undefined)
  assert.equal(two.state.value, MSG, 'the checked message stays in the box for a click')
})

test('a button the owner presses is refused in human mode before anything is typed', async () => {
  const s = setup({ url: 'https://www.linkedin.com/jobs/view/1/apply/', sendNames: ['Submit application'] })
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG, send: 'Submit application' })
  assert.equal(r.isError, true)
  assert.match(r.text, /owner's to press/)
  assert.equal(s.log.filter((l) => l[0] === 'type').length, 0)
  assert.ok(!s.log.some((l) => l[0] === 'click' && l[1] === 'b0'))
})

test('outside human mode it works the same, without the pace', async () => {
  const s = setup({ human: false, url: 'https://mail.example.com/compose' })
  const r = await s.call('compose', { uid: await s.uid('Write a message'), text: MSG, send: 'Send' })
  assert.equal(r.isError, false, r.text)
  assert.equal(s.state.sent, MSG)
})

test('outside human mode every backend call gets an options object, never undefined (live proof, 2026-11-30)', async () => {
  // Over the extension's pipe an undefined argument arrives as null, and the core's `{ human } = {}` then fails with
  // "Cannot read properties of null (reading 'dblClick')": Gmail's Subject box, first live run.
  const s = setup({ url: 'https://mail.google.com/mail/u/0/#inbox?compose=new', human: false })
  const box = await s.uid('Write a message')
  const r = await s.call('compose', { uid: box, text: MSG, prefilled: '' })
  assert.ok(!r.isError, r.text)
  for (const l of s.log) assert.equal(typeof l[2], 'object', `${l[0]} got ${l[2]}`)
  for (const l of s.log) assert.notEqual(l[2], null, `${l[0]} got null`)
})
