// Plan 047 (owner, 22 December): the handoff a new Hax session carries. The host builds it when Hax's session is
// replaced (a new day, new instructions, or the person's refresh); this keeps it in the page and hands it to the
// conversation fork, which puts it ahead of the person's first message in the new session. Once only.
import { applyReplies } from './quote-reply.js'
const pending = new Map()

export function setCarry(sessionId, text) {
  if (typeof sessionId !== 'string' || !sessionId) return
  if (typeof text === 'string' && text.trim()) pending.set(sessionId, text.trim())
  else pending.delete(sessionId)
}

export function hasCarry(sessionId) { return pending.has(sessionId) }

/** What the fork sends: the handoff, a blank line, then what the person typed; nothing when no handoff waits. */
export function takeCarry(sessionId, text) {
  const carry = pending.get(sessionId)
  if (!carry) return null
  pending.delete(sessionId)
  const said = String(text ?? '')
  return said ? `${carry}\n\n${said}` : carry
}

// Plan 047 (owner, 22 December): the up arrow brings back the last messages sent from the box, also right after a
// fresh session, whose own log holds none yet. Only what was typed (and quoted replies) is kept, in this browser.
// Kept per person's folder: one browser serves whoever is open, and nobody may recall another person's words.
let owner = ''
export function setSentOwner(folder) { owner = typeof folder === 'string' ? folder.replace(/\/+$/, '') : '' }
/** The open person's folder, or '' when nobody is open. */
export const personFolder = () => owner
/** A browser storage name of this person's own. */
export const personKey = (name) => `${name}.${owner}`
const sentKey = () => personKey('haxjobs.sent.v2')
const readSent = () => {
  try { const list = JSON.parse(globalThis.localStorage?.getItem(sentKey()) ?? '[]'); return Array.isArray(list) ? list.filter((t) => typeof t === 'string') : [] } catch { return [] }
}
const typedOf = (text) => String(text ?? '').replace(/^(?: {0,3}>[^\n]*|\[(?:Quoted from|around:) [^\n]*\])\n?/gm, '').trim()

export function rememberSent(text) {
  const typed = typedOf(text)
  if (!typed) return
  try { globalThis.localStorage?.setItem(sentKey(), JSON.stringify([typed, ...readSent().filter((t) => t !== typed)].slice(0, 30))) } catch { /* no storage */ }
}

/**
 * The fork's recall list (newest first): this session's prompts as typed, then what was sent before it. Entries from
 * the store get numbers below zero, which no session event has.
 */
export function withSentHistory(prompts = []) {
  const own = prompts.map((p) => ({ ...p, text: typedOf(p.text) || p.text }))
  const seen = new Set(own.map((p) => p.text))
  const older = readSent().filter((t) => !seen.has(t)).map((text, i) => ({ text, newest: -(i + 1), oldest: -(i + 1) }))
  return [...own, ...older]
}

/** Everything the message box sends passes here once: quoted replies go under their quote, then a waiting handoff. */
export function outgoing(sessionId, text) {
  const said = applyReplies(text)
  rememberSent(said)
  return takeCarry(sessionId, said) ?? said
}

if (typeof globalThis !== 'undefined') {
  globalThis.__HAXJOBS_CARRY__ = outgoing
  globalThis.__HAXJOBS_PROMPTS__ = withSentHistory
}
