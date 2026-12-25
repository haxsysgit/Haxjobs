// Plan 042 S7: protected one-time code lookup. A code is found in a recent message from the site's own domain, held in
// the in-memory code vault for ten minutes, and returned to the host as an opaque [credential:<uuid>] reference. The
// code value and the vault token never go to the model, notes, logs or errors. This module sends nothing.
import { exactOrigin, createCodeVault, CODE_PURPOSES } from './code-vault.mjs'

export const CODE_LOOKUP_SCHEMA = 'hax.codeLookup/1'
export const DEFAULT_WINDOW_MS = 15 * 60_000
const CODE_WORD = /\b(?:code|verification|verify|one[-\s]?time|security|passcode|sign[-\s]?in|log[-\s]?in|confirm|pin)\b/i
const FROM = /<?\s*[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*>?/
const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const noSecret = (text) => String(text ?? '').replace(/\b\d{4,8}\b/g, '[code]').replace(/\b[A-Z0-9]{6,8}\b/g, '[code]').slice(0, 240)

function domainOf(message) {
  const from = clean(message?.from ?? message?.sender ?? '')
  // Trust the address inside angle brackets first; a display name that looks like an address must not pass the sender check.
  const angle = /<\s*([^<>\s]+@[^<>\s]+)\s*>/.exec(from)
  const m = angle ? /@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\s*$/.exec(angle[1]) : FROM.exec(from)
  return m ? m[1].toLowerCase() : ''
}
function senderMatches(domain, host) {
  if (!domain || !host) return false
  return domain === host || host.endsWith(`.${domain}`) || domain.endsWith(`.${host}`)
}
function timeOf(message) {
  const t = message?.received_at ?? message?.at ?? message?.date
  const ms = Date.parse(t ?? '')
  return Number.isFinite(ms) ? ms : null
}

/** Candidate codes in one message, nearest a code word. Returns distinct normalized values in text order. */
export function codesInMessage(message, { now = new Date(), withinMs = DEFAULT_WINDOW_MS } = {}) {
  const text = clean(message?.text ?? message?.body ?? message?.snippet ?? '')
  if (!text) return []
  const at = timeOf(message)
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (at === null || at > nowMs + 60_000 || nowMs - at > withinMs) return []
  if (!CODE_WORD.test(text)) return []
  const out = []
  const patterns = [/\b(\d{3})[ -](\d{3})\b/g, /\b(\d{4,8})\b/g, /\b([A-Z0-9]{5,8})\b/g]
  for (const re of patterns) {
    let m
    while ((m = re.exec(text))) {
      const raw = m[0]
      const value = /^\d{3}[ -]\d{3}$/.test(raw) ? raw.replace(/[ -]/g, '') : raw
      if (/^\d{4}$/.test(value) && Number(value) >= 1900 && Number(value) <= 2100) continue
      if (/^\d+$/.test(value) && value.length < 4) continue
      if (!/\d/.test(value)) continue
      const before = text.slice(Math.max(0, m.index - 120), m.index)
      const after = text.slice(m.index + raw.length, m.index + raw.length + 120)
      if (!CODE_WORD.test(before + ' ' + after)) continue
      if (!out.some((x) => x.value === value)) out.push({ value, index: m.index })
    }
  }
  return out.sort((a, b) => a.index - b.index).map((x) => x.value)
}

/**
 * Find one recent code from the site's own sender, hold it in the vault for ten minutes, and return only the opaque
 * reference and expiry to the caller. `vault` defaults to a fresh in-memory vault; pass the run's vault to keep the code
 * usable by the host step. By default the result never holds the token or the code; a host-only caller that needs to
 * take the code later passes `keepToken: true` and keeps the token out of every model-facing result.
 */
export function lookupOneTimeCode(messages, {
  origin,
  purpose = 'one_time',
  now = new Date(),
  withinMs = DEFAULT_WINDOW_MS,
  vault = null,
  keepToken = false,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const nowMs = at.getTime()
  if (!Number.isFinite(nowMs)) throw new Error('code lookup: now must be a valid time')
  const siteOrigin = exactOrigin(origin)
  const host = new URL(siteOrigin).hostname.toLowerCase()
  if (!CODE_PURPOSES.includes(purpose)) throw new Error('code lookup: purpose must be one_time or reset')
  if (!Array.isArray(messages)) throw new Error('code lookup: messages must be a list')
  const matches = []
  for (const message of messages) {
    if (!message || typeof message !== 'object') continue
    if (!senderMatches(domainOf(message), host)) continue
    for (const value of codesInMessage(message, { now: at, withinMs })) matches.push({ value, message_id: clean(message.id) || null })
  }
  const distinct = [...new Map(matches.map((m) => [m.value, m])).values()]
  if (!distinct.length) return { ok: false, error: 'No recent one-time code was found from this site. Nothing was held.', purpose }
  if (distinct.length > 1) return { ok: false, error: 'More than one recent code was found from this site, so none was held. Ask the person or try again.', purpose }
  const found = distinct[0]
  const box = vault ?? createCodeVault({ now: () => at })
  let held
  try { held = box.create({ value: found.value, origin: siteOrigin, purpose, ttlMs: 10 * 60_000 }) } catch (error) { return { ok: false, error: noSecret(`The code could not be held: ${String(error?.message ?? error)}`), purpose } }
  const base = { ok: true, reference: held.reference, expires_at: held.expires_at, purpose, message_id: found.message_id, host }
  return keepToken === true ? { ...base, vault_token: held.token } : base
}
