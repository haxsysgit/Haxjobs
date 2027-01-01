// Plan 033: quiet date dividers follow the day each message was sent in the person's zone, inside an earlier session, between
// sessions and before today's first message. A divider appears wherever the day changes between message rows and
// never twice in a row.
import { dayKey } from './history.js'
import { dayLineLabel } from './day-line.js'

/** The date line just above a row. */
function dividerBefore(row) {
  const el = row ? row.previousElementSibling : null
  return el && el.getAttribute?.('data-hj-day-divider') != null ? el : null
}

const earlierDays = new Map()
let currentDays = new Map()

/** Resolve every rendered message row's day from a session event log. */
export function nodeDaysFromEvents(events = []) {
  const days = new Map()
  for (const event of Array.isArray(events) ? events : []) {
    const time = Number(event?.time)
    if (!Number.isFinite(time)) continue
    const day = dayKey(time)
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

/** Resolve every rendered message row's day from the active conversation's Chat snapshot. */
export function nodeDaysFromChatSnapshot(snapshot) {
  const days = new Map()
  const nodes = snapshot?.nodes
  if (!nodes || typeof nodes.values !== 'function') return days
  for (const node of nodes.values()) {
    if (!node || typeof node !== 'object') continue
    if (node.kind !== 'user' && node.kind !== 'steering' && node.kind !== 'assistant-step' && node.kind !== 'turn-trigger') continue
    const time = Number(node.data?.time)
    if (!Number.isFinite(time) || typeof node.key !== 'string' || !node.key) continue
    const day = dayKey(time)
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

/** Decorate message rows with their day and place quiet dividers wherever the day changes. */
export function decorateDayDividers(doc = typeof document !== 'undefined' ? document : null, { today = dayKey(Date.now()) } = {}) {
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
      parent.insertBefore(divider, row)
    } else {
      const label = dayLineLabel(day, today)
      const span = typeof divider.querySelector === 'function' ? divider.querySelector('span') : null
      if (span && span.textContent !== label) span.textContent = label
      if (divider.getAttribute('aria-label') !== label) divider.setAttribute('aria-label', label)
    }
    kept.add(divider)
  }
  for (const divider of allDividers()) {
    if (!kept.has(divider)) { try { divider.remove() } catch { /* ignore */ } }
  }
}
