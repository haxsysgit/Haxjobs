// Plan 017a S5: haxapp-shell, the front door. Written before the code. The client is a classic ModuleLoader module, so
// it is loaded here in a VM with a stand-in loader and a stand-in React; the shaping helpers it returns are tested as
// plain functions, and apply() is run against a recording ctx.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'haxapp-shell')
// Objects made inside the VM have the VM's own prototypes, so compare them as plain data.
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient() {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } } }
  const React = { createElement: (...a) => a, useState: (v) => [v, () => {}], useEffect: () => {}, Fragment: 'F' }
  vm.runInNewContext(readFileSync(join(DIR, 'client.js'), 'utf8'), { window, globalThis: window, setTimeout, console })
  assert.equal(mod.id, '@local/dsh-haxapp-shell')
  return mod.factory((name) => { assert.equal(name, 'react'); return React })
}

const HELD = [
  { match: '2026-11-23-mitie-', why: 'Mitie batch, on hold (owner, 2026-11-23)' },
  { match: '2026-11-23-trainline-', why: 'Trainline, on hold (owner, 2026-11-23)' },
]
const NEXT = {
  steps: [
    { app_id: '2026-11-23-mitie-cleaning-and-waste-operative-106910', state: 'replied', due: '2026-11-26T12:00', step: 'reply: hiring_manager, by 2026-11-26T12:00. Prepare it' },
    { app_id: '2026-11-20-ocs-cleaning-operative-se-london-69155', state: 'replied', due: null, step: 'reply: an interview. Prepare it' },
    { app_id: '2026-11-23-mitie-cleaner-107157', state: 'to_send', due: '2026-11-26T00:00:00Z', step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-23-trainline-machine-learning-engineer', state: 'to_send', due: null, step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-24-acme-data-analyst', state: 'to_send', due: null, step: 'APPLY: draft and pack it' },
    { app_id: '2026-11-19-ocs-cleaner-london-70043', state: 'waiting', due: null, step: 'sent 2026-11-19, no reply' },
  ],
  inbox: { unscored: 2, roles: [
    { url: 'https://x/1', line: 'Plaid: New Business Associate | London Office | 11.9h old | verified | https://x/1' },
    { url: 'https://x/2', line: 'Version 1: Business Analyst | Edinburgh | 2h old | verified | https://x/2' },
  ] },
}
const BRIEF = { roles: { total: 171 }, mail: { to_decide: 18 }, questions: [{ app_id: 'handoff', text: 'Mitie needs a time' }], overdue: [] }
const PEOPLE = { contacts: [{ id: 'a', name: 'A', stage: 'messaged' }, { id: 'b', name: 'B', stage: 'found' }, { id: 'c', name: 'C', stage: 'messaged' }] }

test('the client declares what it injects and names its module', () => {
  const plugin = loadClient()
  assert.deepEqual(plain([...plugin.inject].sort()), ['layout', 'locale', 'slots'])
})

test('humanise: an app_id reads as words, without the date', () => {
  const { humanise } = loadClient().shape
  assert.equal(humanise('2026-11-23-mitie-cleaning-and-waste-operative-106910'), 'Mitie cleaning and waste operative 106910')
  assert.equal(humanise('handoff'), 'Handoff')
})

test('an inbox line splits into company, role and place', () => {
  const { inboxRole } = loadClient().shape
  assert.deepEqual(plain(inboxRole(NEXT.inbox.roles[0])), { company: 'Plaid', role: 'New Business Associate', place: 'London Office', url: 'https://x/1' })
})

test('held: only a role still to send is held; an interview from a held company never is', () => {
  const { isHeld } = loadClient().shape
  assert.ok(isHeld(NEXT.steps[2], HELD))
  assert.ok(isHeld(NEXT.steps[3], HELD))
  assert.equal(isHeld(NEXT.steps[0], HELD), false, 'the Mitie interview stays in view')
  assert.equal(isHeld(NEXT.steps[4], HELD), false)
})

test('waiting: replies first, then new roles, mail, questions, roles to send; held ones folded and counted', () => {
  const { waiting } = loadClient().shape
  const w = waiting({ next: NEXT, brief: BRIEF, held: HELD })
  assert.deepEqual(plain(w.groups.map((g) => g.id)), ['replies', 'inbox', 'mail', 'questions', 'to_send'])
  assert.equal(w.groups[0].items.length, 2)
  assert.equal(w.groups[0].items[0].app_id, '2026-11-23-mitie-cleaning-and-waste-operative-106910')
  assert.equal(w.groups.find((g) => g.id === 'to_send').items.length, 1, 'only the role not held')
  assert.equal(w.held.length, 2)
  assert.equal(w.count, 2 + 1 + 1 + 1 + 1, 'replies 2, inbox 1 card, mail 1, questions 1, to send 1')
})

test('waiting: empty groups are left out', () => {
  const { waiting } = loadClient().shape
  const w = waiting({ next: { steps: [], inbox: { roles: [] } }, brief: { mail: { to_decide: 0 }, questions: [] }, held: [] })
  assert.deepEqual(plain(w.groups), [])
  assert.equal(w.count, 0)
})

test('counts for the sidebar come from the reads', () => {
  const { counts } = loadClient().shape
  const c = counts({ next: NEXT, brief: BRIEF, people: PEOPLE, held: HELD })
  assert.equal(c.roles, 171)
  assert.equal(c.people, 3)
  assert.equal(c.replies, 2)
  assert.equal(c.sent_no_reply, 1)
  assert.equal(c.on_hold, 2)
})

test('apply registers the page in main, an entry in the sidebar, a locale, and opens the page once', async () => {
  const plugin = loadClient()
  const calls = { register: [], locale: [], select: [] }
  const ctx = {
    effect: (fn) => fn(),
    slots: { inject: (_name, fn) => { const r = fn(); if (r && typeof r.next === 'function') for (const _ of r); }, register: (opts, comp) => { calls.register.push({ opts, comp }); return () => {} } },
    locale: { register: (ns, dicts) => { calls.locale.push({ ns, dicts }); return () => {} } },
    layout: { selectPanel: (id) => calls.select.push(id) },
  }
  plugin.apply(ctx)
  await new Promise((r) => setTimeout(r, 50))
  const main = calls.register.find((c) => c.opts.name === 'main')
  assert.equal(main.opts.key, 'haxapp')
  const entry = calls.register.find((c) => c.opts.name === 'sidebar.panellist')
  assert.equal(entry.opts.id, 'haxapp')
  assert.equal(typeof entry.opts.label === 'function' ? entry.opts.label() : entry.opts.label, 'HaxApp')
  assert.equal(calls.locale[0].ns, 'haxapp')
  assert.ok(calls.locale[0].dicts.en, 'a map of locale ids to dictionaries (dsh-client-plugin skill, rule 3)')
  assert.deepEqual(calls.select, ['haxapp'])
})

test('the client reads only the S3 route, and never with a method that writes', () => {
  const src = readFileSync(join(DIR, 'client.js'), 'utf8')
  for (const m of src.matchAll(/fetch\(([^)]*)\)/g)) assert.match(m[1], /\/haxapp\/read/)
  assert.doesNotMatch(src, /method\s*:/)
})

test('the host half publishes the held list and the call key to the page', async () => {
  const host = await import('../haxapp-shell/index.js')
  const table = []
  const on = {}
  host.apply({ on: (ev, fn) => { on[ev] = fn } }, { held: HELD, callKey: null })
  on['webserver/index-inject'](table)
  assert.deepEqual(table, [{ kind: 'global', name: '__HAXAPP_CONFIG__', value: { held: HELD, callKey: null } }])
})

test('the package and the patch row are in place', () => {
  const pkg = JSON.parse(readFileSync(join(DIR, 'package.json'), 'utf8'))
  assert.equal(pkg.name, '@local/dsh-haxapp-shell')
  assert.match(pkg.version, /^\d+\.\d+\.\d+/)
  assert.equal(pkg.exports['./client'], './client.js')
  for (const p of ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-ui-layout', '@deepseek-ai/dsh-client-locale']) assert.ok(pkg.dsh.client.inject.includes(p), p)
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxapp-shell\n\s+name: file:\/\/.*\/harness\/dsh\/haxapp\/haxapp-shell\/index\.js/)
  assert.match(patch, /match: 2026-11-23-mitie-/)
})

test('the chat is one click away: openChat() hands main back to the conversation (S1 gate (b))', async () => {
  const plugin = loadClient()
  const select = []
  const ctx = {
    effect: (fn) => fn(),
    slots: { inject: (_n, fn) => fn(), register: () => () => {} },
    locale: { register: () => () => {} },
    layout: { selectPanel: (id) => select.push(id) },
  }
  plugin.apply(ctx)
  await new Promise((r) => setTimeout(r, 20))
  plugin.openChat()
  assert.deepEqual(plain(select), ['haxapp', null])
  assert.match(readFileSync(join(DIR, 'client.js'), 'utf8'), /label: 'Chat'/)
})
