// Plan 047 (owner, 22 December): quoting works like the Claude app. Quote attaches the words to the message box and
// opens a small box for the reply; closing it keeps both, and clicking the quote on the message box opens it again.
// The quote always goes to Hax's current session, also when the words were selected in an earlier day's session.

const STORE = 'haxjobs.quoteReplies.v1'
const FROM_STORE = 'haxjobs.quoteFrom.v1'
let target = null // { inputActions, sessionId } of the current lead session's message box
let open = null // { key, text, top, left } of the reply box on screen
let replies = null // key -> reply, kept in the browser like the draft the quote sits in
const listeners = new Set()
let snap = { target, open, version: 0 }
const emit = () => {
  snap = { target, open, version: snap.version + 1 }
  for (const fn of listeners) { try { fn() } catch { /* a listener's own fault */ } }
}

export function subscribeQuote(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function readQuote() { return snap }

/** A quote is known by its words, whatever the spacing. */
export const quoteKey = (text) => String(text ?? '').replace(/\s+/g, '')

function all() {
  if (replies) return replies
  replies = new Map()
  try { for (const [k, v] of Object.entries(JSON.parse(globalThis.localStorage?.getItem(STORE) ?? '{}'))) if (typeof v === 'string') replies.set(k, v) } catch { /* no storage */ }
  return replies
}
function save() {
  try { globalThis.localStorage?.setItem(STORE, JSON.stringify(Object.fromEntries([...all()].slice(-20)))) } catch { /* no storage */ }
}

export function getReply(key) { return all().get(key) ?? '' }
export function setReply(key, value) {
  if (!key) return
  if (String(value ?? '') === '') all().delete(key)
  else all().set(key, String(value))
  save()
  emit()
}
export const dropReply = (key) => setReply(key, '')

// Plan 047 (owner, 22 December: "add the date and surrounding lines to older quotes"): who said the words and when, and
// for an earlier session, which Hax can no longer see, the lines around them.
let origins = null
function froms() {
  if (origins) return origins
  origins = new Map()
  try { for (const [k, v] of Object.entries(JSON.parse(globalThis.localStorage?.getItem(FROM_STORE) ?? '{}'))) if (v && typeof v.label === 'string') origins.set(k, v) } catch { /* no storage */ }
  return origins
}
export function setQuoteFrom(key, from) {
  if (!key) return
  if (from?.label) froms().set(key, { label: from.label, around: from.around || null })
  else froms().delete(key)
  try { globalThis.localStorage?.setItem(FROM_STORE, JSON.stringify(Object.fromEntries([...froms()].slice(-20)))) } catch { /* no storage */ }
}

const flat = (v) => String(v ?? '').replace(/[[\]]/g, (c) => (c === '[' ? '(' : ')')).replace(/\s+/g, ' ').trim()

/** The words before and after a quote in its message, each cut at a word; null when the quote was all of it. */
export function aroundQuote(message, quote, each = 320) {
  const all = flat(message)
  const q = flat(quote)
  const i = all.indexOf(q)
  if (!q || i < 0) return null
  let before = all.slice(0, i).trim()
  let after = all.slice(i + q.length).trim()
  if (before.length > each) before = `…${before.slice(-each).replace(/^\S*\s/, '')}`
  if (after.length > each) after = `${after.slice(0, each).replace(/\s\S*$/, '')}…`
  if (!before && !after) return null
  return `${before}${before ? ' ' : ''}<the quote>${after ? ' ' : ''}${after}`
}

/** The current session's message box registers itself here; a history view never does. */
export function setQuoteTarget(next) {
  target = next && next.inputActions ? next : null
  emit()
  return () => { if (target === next) { target = null; emit() } }
}

export function openQuoteReply({ text, top = 0, left = 0 } = {}) {
  const clean = String(text ?? '').replace(/\r\n?/g, '\n').trim()
  if (!clean) return false
  open = { key: quoteKey(clean), text: clean, top: Number(top) || 0, left: Number(left) || 0 }
  emit()
  return true
}

export function closeQuoteReply() {
  if (!open) return
  open = null
  emit()
}

/**
 * The message as sent: each quote block says who said it and when, and gets its reply right under it. Both are used
 * once. Text without a known quote comes back unchanged.
 */
export function applyReplies(message) {
  const text = String(message ?? '')
  if ((!all().size && !froms().size) || !text.includes('>')) return text
  let used = false
  const out = text.replace(/^ {0,3}>[^\n]*(?:\n {0,3}>[^\n]*)*/gm, (block) => {
    const key = quoteKey(block.replace(/^ {0,3}>[ \t]?/gm, ''))
    const reply = all().get(key)?.trim()
    const from = froms().get(key)
    if (from) setQuoteFrom(key, null)
    const said = from ? `[Quoted from ${flat(from.label)}]\n${block}${from.around ? `\n[around: ${flat(from.around)}]` : ''}` : block
    if (!reply) return said
    all().delete(key)
    used = true
    return `${said}\n\n${reply}`
  })
  if (used) { save(); emit() }
  return out
}

/** Where the reply box sits: under what it belongs to, or above it near the window's foot. */
export function replyBoxPlace(rect, { width = 380, height = 130, winW = 1280, winH = 800, gap = 8 } = {}) {
  const r = rect ?? { top: winH / 2, bottom: winH / 2, left: winW / 2, right: winW / 2 }
  const left = Math.max(12, Math.min(Math.round(r.left), winW - width - 12))
  const below = Math.round(r.bottom + gap)
  const top = below + height > winH - 12 ? Math.max(12, Math.round(r.top - gap - height)) : below
  return { top, left }
}
