// Plan 033: quiet date dividers follow the London day each message was sent, inside an earlier session, between
// sessions and before today's first message. A divider appears wherever the day changes between message rows and
// never twice in a row.
import { londonDayKey } from './history.js'
import { needsWaitingCount } from './places.js'
import { dayLineLabel, sinceWords, sinceLines } from './day-line.js'

// Plan 047: what the since card under today's line says. Read from the same hub and Needs you reads as For you, at most
// once every two minutes; the card fills in when the read arrives.
const SINCE_TTL_MS = 2 * 60 * 1000
let since = { at: 0, items: null, waiting: 0, loading: false }
function loadSince(doc, today) {
  if (since.loading || Date.now() - since.at < SINCE_TTL_MS || typeof globalThis.fetch !== 'function') return
  since.loading = true
  const read = (q) => globalThis.fetch(`/haxjobs/read?q=${q}`, { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
  Promise.all([read('hub'), read('foryou'), read('approvals')]).then(([hub, fy, approvals]) => {
    const items = hub?.data?.items ?? hub?.items ?? []
    since = { at: Date.now(), items: Array.isArray(items) ? items : [], waiting: needsWaitingCount({ foryou: fy?.data ?? fy, approvals: approvals?.data ?? approvals }).count, loading: false }
    try { decorateDayDividers(doc, { today }) } catch { /* the next change decorates again */ }
  }, () => { since = { ...since, at: Date.now(), loading: false } })
}

let lastEarlierDay = null
/** Plan 047: the last day of the earlier lead sessions, known from the session list before any is scrolled to. */
export function setLastEarlierDay(day) { lastEarlierDay = typeof day === 'string' && day ? day : null }

const SPOKE_KEY = 'haxjobs.lastSpokeDay.v1'
function rememberSpoke(day) {
  try { const was = globalThis.localStorage?.getItem(SPOKE_KEY); if (!was || was < day) globalThis.localStorage?.setItem(SPOKE_KEY, day) } catch { /* storage may be off */ }
}
function recalledSpoke(today) {
  try { const day = globalThis.localStorage?.getItem(SPOKE_KEY); return day && day < today ? day : null } catch { return null }
}

/** The date line just above a row, stepping over the since card between them. */
function dividerBefore(row) {
  let el = row?.previousElementSibling ?? null
  if (el && el.getAttribute?.('data-hj-since') != null) el = el.previousElementSibling
  return el && el.getAttribute?.('data-hj-day-divider') != null ? el : null
}

function placeSince(doc, divider, prevDay, today) {
  const next = divider.nextElementSibling
  let card = next && next.getAttribute?.('data-hj-since') != null ? next : null
  const lines = since.items ? sinceLines({ items: since.items, prevDayKey: prevDay, waiting: since.waiting }) : null
  if (!lines) { if (card) { try { card.remove() } catch { /* ignore */ } } return null }
  const key = `${prevDay}|${lines.join('|')}`
  if (card && card.getAttribute('data-hj-since') === key) return card
  if (!card) {
    card = doc.createElement('div')
    card.className = 'hj-since'
    card.setAttribute('role', 'note')
    divider.parentNode.insertBefore(card, divider.nextSibling)
  }
  card.setAttribute('data-hj-since', key)
  card.textContent = ''
  const head = doc.createElement('b')
  head.textContent = sinceWords(prevDay, today)
  card.appendChild(head)
  const list = doc.createElement('ul')
  for (const line of lines) { const li = doc.createElement('li'); li.textContent = line; list.appendChild(li) }
  card.appendChild(list)
  return card
}

const earlierDays = new Map()
let currentDays = new Map()

/** Resolve every rendered message row's London day from a session event log. */
export function nodeDaysFromEvents(events = []) {
  const days = new Map()
  for (const event of Array.isArray(events) ? events : []) {
    const time = Number(event?.time)
    if (!Number.isFinite(time)) continue
    const day = londonDayKey(time)
    if (!day) continue
    if (event.type === 'user/message') {
      const id = event.data?.id
      if (id !== undefined && id !== null) days.set(`13:input-message${String(id)}`, day)
    } else if (event.type === 'assistant/message') {
      const turn = event.data?.turn
      const step = event.data?.step
      if (turn !== undefined && step !== undefined) days.set(`14:assistant-step${turn}:${step}`, day)
    }
  }
  return days
}

/** Resolve every rendered message row's London day from the active conversation's Chat snapshot. */
export function nodeDaysFromChatSnapshot(snapshot) {
  const days = new Map()
  const nodes = snapshot?.nodes
  if (!nodes || typeof nodes.values !== 'function') return days
  for (const node of nodes.values()) {
    if (!node || typeof node !== 'object') continue
    if (node.kind !== 'user' && node.kind !== 'steering' && node.kind !== 'assistant-step' && node.kind !== 'turn-trigger') continue
    const time = Number(node.data?.time)
    if (!Number.isFinite(time) || typeof node.key !== 'string' || !node.key) continue
    const day = londonDayKey(time)
    if (day) days.set(node.key, day)
  }
  return days
}

/** Where day dividers go: before the first message and before each later message whose day changed. */
export function dayDividerPlan(days = []) {
  const plan = []
  let previous = null
  for (let index = 0; index < days.length; index += 1) {
    const day = days[index]
    if (!day) continue
    if (day !== previous) plan.push({ index, day })
    previous = day
  }
  return plan
}

export function setEarlierDays(sessionId, days) {
  if (typeof sessionId !== 'string' || !sessionId) return
  earlierDays.set(sessionId, days instanceof Map ? days : new Map(Object.entries(days ?? {})))
}

export function clearEarlierDays(sessionId) {
  earlierDays.delete(sessionId)
}

export function setCurrentDays(days) {
  currentDays = days instanceof Map ? days : new Map(Object.entries(days ?? {}))
}

export function clearCurrentDays() {
  currentDays = new Map()
}

function isMessageRow(row) {
  const kind = row.getAttribute?.('data-chat-flow-kind')
  if (kind === 'user' || kind === 'steering') return true
  if (kind === 'assistant-step') return row.getAttribute?.('data-chat-group-part') !== 'reasoning'
  return false
}

function dayOfRow(row) {
  const key = row.getAttribute?.('data-chat-node-key')
  if (!key) return null
  const earlier = typeof row.closest === 'function' ? row.closest('[data-hj-earlier-day]') : null
  if (earlier) {
    const id = earlier.getAttribute?.('data-hj-earlier-day')
    return id ? (earlierDays.get(id)?.get(key) ?? null) : null
  }
  return currentDays.get(key) ?? null
}

/** Decorate message rows with their London day and place quiet dividers wherever the day changes. */
export function decorateDayDividers(doc = typeof document !== 'undefined' ? document : null, { today = londonDayKey(Date.now()) } = {}) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return
  const hax = doc.documentElement?.classList?.contains?.('hax-conversation') ?? true
  const allDividers = () => Array.from(doc.querySelectorAll('[data-hj-day-divider]'))
  if (!hax) {
    for (const divider of allDividers()) { try { divider.remove() } catch { /* ignore */ } }
    return
  }
  const roots = Array.from(doc.querySelectorAll('[data-conversation-content]'))
  const scopeRoots = roots.length ? roots : [doc]
  const rows = []
  for (const root of scopeRoots) {
    if (typeof root.querySelectorAll !== 'function') continue
    for (const row of Array.from(root.querySelectorAll('[data-chat-flow-key]'))) {
      if (!isMessageRow(row)) continue
      const day = dayOfRow(row)
      if (day) {
        if (row.getAttribute('data-hj-day') !== day) row.setAttribute('data-hj-day', day)
      } else if (row.hasAttribute?.('data-hj-day')) {
        row.removeAttribute('data-hj-day')
      }
      rows.push(row)
    }
  }
  const plan = dayDividerPlan(rows.map((row) => row.getAttribute('data-hj-day')))
  const kept = new Set()
  for (const { index, day } of plan) {
    const row = rows[index]
    if (!row) continue
    let divider = dividerBefore(row)
    if (divider && divider.getAttribute('data-hj-day-divider') !== day) {
      try { divider.remove() } catch { /* ignore */ }
      divider = null
    }
    if (!divider) {
      const parent = row.parentNode
      if (!parent || typeof doc.createElement !== 'function' || typeof parent.insertBefore !== 'function') continue
      divider = doc.createElement('div')
      divider.className = 'hj-day-divider'
      divider.setAttribute('role', 'separator')
      divider.setAttribute('data-hj-day-divider', day)
      const label = doc.createElement('span')
      label.textContent = dayLineLabel(day, today)
      divider.appendChild(label)
      divider.setAttribute('aria-label', label.textContent)
      // Before a since card if one sits above the row, so the card stays under its line.
      const before = row.previousElementSibling?.getAttribute?.('data-hj-since') != null ? row.previousElementSibling : row
      parent.insertBefore(divider, before)
    } else {
      const label = dayLineLabel(day, today)
      const span = typeof divider.querySelector === 'function' ? divider.querySelector('span') : null
      if (span && span.textContent !== label) span.textContent = label
      if (divider.getAttribute('aria-label') !== label) divider.setAttribute('aria-label', label)
    }
    kept.add(divider)
  }
  // Under today's line only, when there was an earlier day to compare with.
  const keptCards = new Set()
  const last = plan[plan.length - 1]
  // The last day the person spoke before today: from every message day the app knows for this conversation (the chat
  // draws only the rows near the bottom), else the day remembered the last time an earlier day was known.
  const known = [lastEarlierDay, ...plan.map((p) => p.day), ...currentDays.values(), ...[...earlierDays.values()].flatMap((m) => [...m.values()])]
  const earlierOnScreen = known.filter((d) => d && d < today).sort().at(-1) ?? null
  if (earlierOnScreen) rememberSpoke(earlierOnScreen)
  const prevDay = earlierOnScreen ?? recalledSpoke(today)
  if (last && prevDay && last.day === today) {
    const divider = rows[last.index] ? dividerBefore(rows[last.index]) : null
    if (divider && divider.getAttribute?.('data-hj-day-divider') === today) {
      // The card sums up the whole search, so it belongs to Hax's chat and not to an agent's.
      const forHax = !doc.documentElement?.dataset?.hjTalk
      if (forHax) loadSince(doc, today)
      const card = forHax ? placeSince(doc, divider, prevDay, today) : null
      if (card) keptCards.add(card)
    }
  }
  for (const card of Array.from(doc.querySelectorAll('[data-hj-since]'))) {
    if (!keptCards.has(card)) { try { card.remove() } catch { /* ignore */ } }
  }
  for (const divider of allDividers()) {
    if (!kept.has(divider)) { try { divider.remove() } catch { /* ignore */ } }
  }
}
