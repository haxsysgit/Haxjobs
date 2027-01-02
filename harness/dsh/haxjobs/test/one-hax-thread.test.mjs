// Plan 033: one thread on screen. Today's conversation with the earlier sessions of the lead line above it, oldest
// first, each London day behind a quiet divider, loaded read-only as the person scrolls up.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  dayKey, previousDayKey, quietDayLabel, leadLineIds,
} from '../hj-shell/app/history.js'
import {
  nodeDaysFromEvents, nodeDaysFromChatSnapshot, dayDividerPlan,
  setEarlierDays, clearEarlierDays, setCurrentDays, clearCurrentDays, decorateDayDividers,
} from '../hj-shell/app/day-dividers.js'
import { triggerView } from '../hj-shell/app/team-mail.js'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (p) => readFileSync(join(APP, p), 'utf8')
const fork = (p) => readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'src', 'client', p), 'utf8')

test('Plan 033 thread: quiet day labels say Today, Yesterday and the date in London', () => {
  assert.equal(dayKey(Date.parse('2026-12-15T23:30:00Z')), '2026-12-15')
  assert.equal(dayKey(Date.parse('2026-12-16T00:30:00Z')), '2026-12-16')
  assert.equal(previousDayKey('2026-12-16'), '2026-12-15')
  assert.equal(previousDayKey('2027-01-01'), '2026-12-31')
  assert.equal(quietDayLabel('2026-12-16', '2026-12-16'), 'Today')
  assert.equal(quietDayLabel('2026-12-15', '2026-12-16'), 'Yesterday')
  assert.equal(quietDayLabel('2026-12-14', '2026-12-16'), '14 Dec')
  assert.equal(quietDayLabel('2025-12-14', '2026-12-16'), '14 Dec 2025')
  assert.equal(quietDayLabel(null, '2026-12-16'), '')
})

test('Plan 033 thread: leadLineIds lists earlier lead-line sessions from DSH\'s session service, oldest first', () => {
  const ws = '/sb/ws'
  const list = {
    byId: {
      current: { id: 'current', cwd: ws, updatedAt: 50, blank: false, origin: undefined, title: 'Today' },
      'session-old': { id: 'session-old', cwd: ws, updatedAt: 10, blank: false },
      'session-newer': { id: 'session-newer', cwd: ws, updatedAt: 20, blank: false },
      'haxjobs-run': { id: 'haxjobs-run', cwd: ws, updatedAt: 30, blank: false },
      'haxjobs-oldhome': { id: 'haxjobs-oldhome', cwd: ws, updatedAt: 5, blank: false, title: 'Today' },
      'session-blank': { id: 'session-blank', cwd: ws, updatedAt: 40, blank: true },
      'session-sub': { id: 'session-sub', cwd: ws, updatedAt: 45, blank: false, origin: 'subagent' },
      'session-archived': { id: 'session-archived', cwd: ws, updatedAt: 15, blank: false },
      'session-other': { id: 'session-other', cwd: '/elsewhere', updatedAt: 1, blank: false },
    },
  }
  const workspaces = {
    items: [{ workspaceId: 'w1', path: ws, sessionIds: Object.keys(list.byId) }],
    archivedSessionIds: ['session-archived'],
  }
  const ids = leadLineIds({ list, workspaces, workspace: ws, currentId: 'current' })
  assert.deepEqual(ids, ['haxjobs-oldhome', 'session-old', 'session-newer'])
  assert.deepEqual(leadLineIds({ list, workspaces, workspace: ws, currentId: 'current', homeId: 'current' }), ids)
  assert.deepEqual(leadLineIds({ list, workspaces, workspace: ws, currentId: null }), [])
})

test('Plan 033 thread: a divider goes wherever the London day changes between messages, never twice in a row', () => {
  const t15 = Date.parse('2026-12-15T15:56:00Z')
  const t16 = Date.parse('2026-12-16T00:35:00Z')
  const t16b = Date.parse('2026-12-16T07:11:00Z')
  const events = [
    { type: 'turn/start', time: t15, data: {} },
    { type: 'user/message', time: t15, data: { id: 'u1', source: { kind: 'user' } } },
    { type: 'assistant/message', time: t15 + 1000, data: { turn: 1, step: 2 } },
    { type: 'user/message', time: t16, data: { id: 'u2', source: { kind: 'user' } } },
    { type: 'assistant/message', time: t16b, data: { turn: 2, step: 1 } },
    { type: 'user/message', time: t16b + 1000, data: { id: 'u3', source: { kind: 'user' } } },
  ]
  const days = nodeDaysFromEvents(events)
  assert.deepEqual([...days.entries()].sort(), [
    ['13:input-messageu1', '2026-12-15'],
    ['13:input-messageu2', '2026-12-16'],
    ['13:input-messageu3', '2026-12-16'],
    ['14:assistant-step1:2', '2026-12-15'],
    ['14:assistant-step2:1', '2026-12-16'],
  ])
  const snapshot = {
    nodes: new Map([
      ['13:input-messageu1', { key: '13:input-messageu1', kind: 'user', data: { time: t15 } }],
      ['14:assistant-step1:2', { key: '14:assistant-step1:2', kind: 'assistant-step', data: { time: t15 + 1000 } }],
      ['13:input-messageu2', { key: '13:input-messageu2', kind: 'user', data: { time: t16 } }],
      ['tool-ignored', { key: 'tool-ignored', kind: 'tool-call', data: { time: t16 } }],
    ]),
  }
  const fromChat = nodeDaysFromChatSnapshot(snapshot)
  assert.deepEqual([...fromChat.entries()].sort(), [
    ['13:input-messageu1', '2026-12-15'],
    ['13:input-messageu2', '2026-12-16'],
    ['14:assistant-step1:2', '2026-12-15'],
  ])
  // The old bug: a session that began on 15 Dec holding messages sent on 16 Dec. Dividers follow each message's day.
  const plan = dayDividerPlan([
    '2026-12-15', '2026-12-15', '2026-12-16', '2026-12-16', '2026-12-16', '2026-12-17',
  ])
  assert.deepEqual(plan, [
    { index: 0, day: '2026-12-15' },
    { index: 2, day: '2026-12-16' },
    { index: 5, day: '2026-12-17' },
  ])
  // A divider before today's first message when the previous displayed message was yesterday.
  assert.deepEqual(dayDividerPlan(['2026-12-15', '2026-12-16']), [
    { index: 0, day: '2026-12-15' },
    { index: 1, day: '2026-12-16' },
  ])
  // Rows without a day yet are skipped without collapsing a later day change.
  assert.deepEqual(dayDividerPlan([null, '2026-12-16', null, '2026-12-16']), [{ index: 1, day: '2026-12-16' }])
})

test('Plan 033 thread: the conversation fork exposes the earlier-days seat above the active Session view', () => {
  const slots = fork('contract/slots.ts')
  assert.match(slots, /'conversation\.history\.before':/)
  assert.match(slots, /ConversationHistoryBeforeOwnerProps/)
  assert.match(slots, /'conversation\.history\.before': \{ kind: 'single'; scope: 'session-maybe' \}/)
  const apply = fork('apply.ts')
  assert.match(apply, /'conversation\.history\.before': \{ kind: 'single', scope: 'session-maybe' \}/)
  const content = fork('skeleton/ConversationContent.tsx')
  assert.match(content, /renderSlot\('conversation\.history\.before', \{/)
  assert.match(content, /renderSessionView: \(\) => renderSlot\('conversation\.session', \{\}\)/)
  assert.match(content, /scopeProvider: SessionProvider/)
  assert.ok(content.indexOf("'conversation.history.before'") < content.indexOf('<Views />'), 'the earlier days sit above the active view')
  const built = readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'lib', 'client.js'), 'utf8')
  assert.ok(built.includes('conversation.history.before'), 'built conversation fork carries the seat')
})

function fakeDocument() {
  const matches = (el, selector) => {
    if (selector === 'span') return el.tag === 'span'
    const attr = /^\[([\w-]+)\]$/.exec(selector)
    return attr ? el.hasAttribute(attr[1]) : false
  }
  const walk = (el) => [el, ...el.children.flatMap(walk)]
  class El {
    constructor(tag, attrs = {}, text = '') {
      this.tag = tag
      this.attrs = { ...attrs }
      this.children = []
      this.parentNode = null
      this.textContent = text
    }
    set className(value) { this.attrs.class = value }
    get className() { return this.attrs.class ?? '' }
    setAttribute(key, value) { this.attrs[key] = String(value) }
    getAttribute(key) { return Object.prototype.hasOwnProperty.call(this.attrs, key) ? this.attrs[key] : null }
    hasAttribute(key) { return Object.prototype.hasOwnProperty.call(this.attrs, key) }
    removeAttribute(key) { delete this.attrs[key] }
    appendChild(child) { child.parentNode = this; this.children.push(child); return child }
    insertBefore(child, ref) {
      child.parentNode = this
      const at = this.children.indexOf(ref)
      if (at < 0) this.children.push(child)
      else this.children.splice(at, 0, child)
      return child
    }
    remove() {
      if (!this.parentNode) return
      const at = this.parentNode.children.indexOf(this)
      if (at >= 0) this.parentNode.children.splice(at, 1)
      this.parentNode = null
    }
    get previousElementSibling() {
      if (!this.parentNode) return null
      const at = this.parentNode.children.indexOf(this)
      return at > 0 ? this.parentNode.children[at - 1] : null
    }
    closest(selector) {
      let node = this
      while (node) { if (matches(node, selector)) return node; node = node.parentNode }
      return null
    }
    querySelector(selector) { return walk(this).slice(1).find((node) => matches(node, selector)) ?? null }
    querySelectorAll(selector) { return walk(this).slice(1).filter((node) => matches(node, selector)) }
  }
  const html = new El('html', { class: 'hax-conversation' })
  const content = new El('div', { 'data-conversation-content': '' })
  html.appendChild(content)
  return {
    documentElement: html,
    content,
    createElement: (tag) => new El(tag),
    querySelectorAll: (selector) => html.querySelectorAll(selector),
  }
}

test('Plan 033 thread: decoration puts dividers inside a session, between sessions and before today, never twice in a row', () => {
  const doc = fakeDocument()
  const earlier = doc.createElement('section')
  earlier.setAttribute('data-hj-earlier-day', 'old')
  const row = (key, kind, attrs = {}) => {
    const el = doc.createElement('div')
    el.setAttribute('data-chat-flow-key', key)
    el.setAttribute('data-chat-node-key', key)
    el.setAttribute('data-chat-flow-kind', kind)
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    return el
  }
  const o1 = row('o1', 'user'); const o2 = row('o2', 'assistant-step', { 'data-chat-group-part': 'response' }); const o3 = row('o3', 'user')
  earlier.appendChild(o1); earlier.appendChild(o2); earlier.appendChild(o3)
  const current = doc.createElement('div')
  const c1 = row('c1', 'user')
  current.appendChild(c1)
  doc.content.appendChild(earlier); doc.content.appendChild(current)
  try {
    setEarlierDays('old', new Map([['o1', '2026-12-15'], ['o2', '2026-12-15'], ['o3', '2026-12-16']]))
    setCurrentDays(new Map([['c1', '2026-12-16']]))
    decorateDayDividers(doc, { today: '2026-12-16' })
    const show = (c) => (c.getAttribute('data-hj-day-divider') ? `[${String(c.children[0]?.textContent ?? c.textContent).split(/[·,]/)[0].trim()}]` : c.getAttribute('data-chat-node-key'))
    assert.deepEqual(earlier.children.map(show), ['[Yesterday]', 'o1', 'o2', '[Today]', 'o3'])
    assert.deepEqual(current.children.map(show), ['c1'], 'same day across the session boundary gets no second Today divider')
    // Idempotent: decorating again adds no nodes.
    const before = doc.querySelectorAll('[data-hj-day-divider]').length
    decorateDayDividers(doc, { today: '2026-12-16' })
    assert.equal(doc.querySelectorAll('[data-hj-day-divider]').length, before)
    // Today's first message on a new day gets its divider after the earlier session's last day.
    setCurrentDays(new Map([['c1', '2026-12-17']]))
    decorateDayDividers(doc, { today: '2026-12-17' })
    assert.deepEqual(current.children.map(show), ['[Today]', 'c1'])
    const all = doc.querySelectorAll('[data-hj-day-divider]')
    for (let i = 1; i < all.length; i += 1) {
      assert.notEqual(all[i].previousElementSibling, all[i - 1], 'never two dividers in a row')
    }
  } finally {
    clearEarlierDays('old'); clearCurrentDays()
  }
})

test('Plan 033 thread: the shell fills the seat with lazy earlier days, quiet dividers and read-only history', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ EarlierDays \} from '\.\/EarlierDays\.jsx'/)
  assert.match(entry, /conversation\.history\.before[\s\S]*name: 'conversation\.history\.before', priority: OURS/)
  assert.match(entry, /inject: \(\) => \(\{ workspace, retain \}\)/)
  const comp = src('EarlierDays.jsx')
  assert.match(comp, /useSessions\(\(s\) => s\)/, 'sessions come from DSH\'s session service')
  assert.match(comp, /leadLineIds\(/)
  assert.match(comp, /loadOne\(false, gen\)/, 'one earlier session loads first')
  assert.match(comp, /cursorRef\.current = index - 1/)
  assert.match(comp, /addEventListener\('wheel'/)
  assert.match(comp, /addEventListener\('touchmove'/)
  assert.match(comp, /scopeProvider: ScopeProvider/)
  assert.match(comp, /<ScopeProvider session=\{ref\}>/)
  assert.match(comp, /HistoryReadOnlyContext\.Provider value=\{true\}/)
  assert.match(comp, /nodeDaysFromEvents\(events\)/)
  assert.match(comp, /setEarlierDays\(id, days\)/)
  assert.match(comp, /decorateDayDividers\(document\)/)
  assert.ok(!comp.includes('className="hj-day-divider"'), 'sessions do not draw a session-level divider')
  const days = src('day-dividers.js')
  assert.match(days, /export function nodeDaysFromEvents/)
  assert.match(days, /export function nodeDaysFromChatSnapshot/)
  assert.match(days, /export function dayDividerPlan/)
  assert.match(days, /data-hj-day-divider/)
  assert.match(days, /row\.previousElementSibling/)
  const css = src('v3/chat.css')
  assert.match(css, /\.hj-day-divider \{/)
  assert.match(css, /\.hj-earlier-day :not\(button\)\[class\*="_frame"\] > :not\(\[class\*="_root"\]\)/)
  assert.match(css, /\.hj-earlier-day button,[\s\S]*pointer-events: none !important;/)
  // Plan 059 3C: Hax's question card is scoped to the open session only, and never reaches into another chat's history.
  const ask = src('v3/HaxQuestion.jsx')
  assert.match(ask, /liveQuestionPages\(state\.artifacts, sessionId\)/)
  assert.match(ask, /questionHistory\(state\.artifacts, sessionId\)/)
  assert.match(ask, /staleQuestionPages\(state\.artifacts, seat\)/)
  const carriers = src('question-carriers.js')
  assert.match(carriers, /record\?\.kind !== 'question'/)
  assert.match(carriers, /record\.session_id/)
  const fences = src('fences.jsx')
  assert.match(fences, /useHistoryReadOnly/)
  assert.match(fences, /Boolean\(sent\) \|\| readOnly/)
  assert.match(fences, /nodeDaysFromChatSnapshot\(snapshot\)/)
  assert.match(fences, /HaxChatStyle\(\{ useChat \} = \{\}\)/)
  assert.match(fences, /decorateDayDividers\(doc\)/)
  const built = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'client.js'), 'utf8')
  for (const needle of ['conversation.history.before', 'hj-day-divider', 'data-hj-day-divider', 'hj-earlier-day', 'hj-history-sentinel', 'EarlierDays']) {
    assert.ok(built.includes(needle), needle)
  }
})


test('Plan 059 conversation: the reading surface stays clean and repeated side notes stay out', () => {
  assert.equal(triggerView({ source: { kind: 'haxjobs-press' } }), null, 'a pressed card does not add a second note')
  assert.equal(triggerView({ source: { kind: 'haxjobs-side' } }), null, 'a side question does not add a second note')
  assert.equal(triggerView({ source: { kind: 'haxjobs-step' } }), null, 'a plan step does not add a second note')
  const team = triggerView({ source: { kind: 'haxjobs-team', said: 'Hello', from: 'Scout', what: 'given', about: 'Warehouse Operative, Synthetic Example' } })
  assert.equal(team.card, true, 'a teammate message still has its card')
  assert.equal(team.from, 'Scout', 'the card shows the real sender')
  assert.equal(team.what, 'given', 'the card shows the real handover kind')
  assert.match(src('TeamMail.jsx'), /Teammate message/)
  assert.match(src('TeamMail.jsx'), /Under the desk/)
  assert.match(src('TeamMail.jsx'), /agentPlace\(agent\.id\)/)
  const card = src('TeamMail.jsx')
  assert.ok(!card.includes('What Scout did'), 'the card does not invent a four-part handover summary')
  assert.ok(!card.includes('What changed'), 'the card does not invent the prototype sections')
  assert.ok(!card.includes('What is left'), 'the card does not invent the prototype sections')
  const days = src('day-dividers.js')
  assert.ok(!days.includes('data-hj-since'), 'the conversation has no since summary card')
  const css = src('v3/chat.css')
  assert.ok(!css.includes('.hj-since'), 'the since card style is gone')
  assert.match(css, /max-width: 650px/, 'the answer prose uses the Kimi reading measure')
  assert.match(css, /max-width: 700px/, 'cards and the reading container keep the Kimi card width')
  const header = src('HaxHeader.jsx')
  assert.match(header, /hax-head-working/, 'the header shows Hax is working from real sessions')
  assert.match(header, /openDeskRun\(sessionId/, 'View opens the real run')
  assert.match(header, /sessionId = null/, 'the header receives the current session')
})
