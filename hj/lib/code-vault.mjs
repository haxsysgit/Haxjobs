// Plan 042 S7: one-time codes held in memory for one run, never in the password bank and never in the model.
//
// A code from an email, text or authenticator app is kept in memory only. The host hands the model just an opaque
// reference shaped like [credential:<uuid>]. The host keeps the matching consume token. Taking the code needs the exact
// reference, the exact HTTPS origin it is for, the token and the purpose, and it works once. A password reset code has
// its own purpose, so a normal sign-in step can never use it. Nothing is written to disk and nothing is logged.
import { randomUUID } from 'node:crypto'

export const DEFAULT_TTL_MS = 10 * 60_000
export const RESET_MAX_TTL_MS = DEFAULT_TTL_MS
export const CODE_PURPOSES = Object.freeze(['one_time', 'reset', 'link'])
export const MAX_VALUE_LENGTH = 512
export const REFERENCE_RE = /^\[credential:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\]$/

const isoT = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')

/** The exact HTTPS origin of a web address, with no path, query, fragment or user name. */
export function exactOrigin(input) {
  const text = typeof input === 'string' ? input.trim() : ''
  if (!text) throw new Error('a one-time code needs an HTTPS origin, such as https://jobs.example.com')
  let url
  try { url = new URL(text) } catch { throw new Error('a one-time code needs an HTTPS origin, such as https://jobs.example.com') }
  if (url.protocol !== 'https:') throw new Error('a one-time code is only shared with an HTTPS origin')
  if (url.username || url.password) throw new Error('a one-time code origin must not hold a user name or password')
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('a one-time code origin must be the site origin only, with no path, query or fragment')
  return url.origin
}

function cleanValue(value) {
  if (typeof value !== 'string' || value.length === 0) throw new Error('a one-time code value must be non-empty text')
  if (value.length > MAX_VALUE_LENGTH) throw new Error(`a one-time code value may be at most ${MAX_VALUE_LENGTH} characters`)
  if (/[\u0000-\u001f\u007f]/.test(value)) throw new Error('a one-time code value must not hold control characters')
  return value
}

function cleanPurpose(value) {
  const purpose = value === undefined ? 'one_time' : String(value)
  if (!CODE_PURPOSES.includes(purpose)) throw new Error('purpose must be one_time, reset or link')
  return purpose
}

function cleanTtl(value, purpose) {
  if (value === undefined || value === null) return DEFAULT_TTL_MS
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('the code life must be a positive whole number of milliseconds')
  if (purpose === 'reset' && value > RESET_MAX_TTL_MS) throw new Error('a password reset code may live for at most 10 minutes')
  return value
}

/**
 * Make a vault for one run. `now` is a clock for tests. The returned object has only two methods:
 *   create({ value, origin, purpose, ttlMs }) -> { reference, token, expires_at }
 *   take({ reference, origin, token, purpose }) -> { value, reference, origin, purpose }
 * Only `reference` goes to the model. The host keeps `token`. There is no method that lists values.
 */
export function createCodeVault({ now = () => new Date() } = {}) {
  const entries = new Map()
  const used = new Set()
  const clock = typeof now === 'function' ? now : () => now
  const nowMs = () => {
    const t = clock()
    const ms = t instanceof Date ? t.getTime() : new Date(t).getTime()
    if (!Number.isFinite(ms)) throw new Error('the code vault clock gave an invalid time')
    return ms
  }

  function create(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('create needs an object with the code value and its HTTPS origin')
    const value = cleanValue(input.value)
    const origin = exactOrigin(input.origin)
    const purpose = cleanPurpose(input.purpose)
    const ttlMs = cleanTtl(input.ttlMs, purpose)
    const at = nowMs()
    let id = randomUUID()
    let reference = `[credential:${id}]`
    while (entries.has(reference)) {
      id = randomUUID()
      reference = `[credential:${id}]`
    }
    const token = randomUUID()
    entries.set(reference, { value, origin, purpose, token, expiresMs: at + ttlMs })
    return { reference, token, expires_at: isoT(at + ttlMs) }
  }

  function take(input = {}) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('take needs an object with the reference, origin, token and purpose')
    if (typeof input.reference !== 'string' || !input.reference) throw new Error('taking a one-time code needs its reference')
    if (typeof input.token !== 'string' || !input.token) throw new Error('taking a one-time code needs the consume token')
    const purpose = cleanPurpose(input.purpose)
    const origin = exactOrigin(input.origin)
    const entry = entries.get(input.reference)
    if (!entry) {
      if (used.has(input.reference)) throw new Error('that one-time code has already been used')
      throw new Error('no one-time code is held for that reference')
    }
    if (entry.purpose !== purpose) {
      throw new Error(purpose === 'reset' ? 'that code is not for a password reset' : purpose === 'link' ? 'that value is not a sign-in link' : 'that code is for a password reset, not a sign-in step')
    }
    if (entry.origin !== origin) throw new Error('that one-time code is for a different site')
    if (entry.token !== input.token) throw new Error('the consume token does not match that one-time code')
    if (nowMs() >= entry.expiresMs) {
      entries.delete(input.reference)
      throw new Error('that one-time code has expired')
    }
    entries.delete(input.reference)
    used.add(input.reference)
    return { value: entry.value, reference: input.reference, origin: entry.origin, purpose: entry.purpose }
  }

  return Object.freeze({ create, take })
}
