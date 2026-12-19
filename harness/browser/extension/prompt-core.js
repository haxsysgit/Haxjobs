// Plan 033 UI-4: pure helpers for the owner's credential prompt page, kept apart so Node tests can cover the password
// maker and the site mark without a browser. Nothing here reads or stores a password; the page sends the value once.
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'
const SYMBOLS = '!@#$%^&*-_=+?'

/** A 20-character password with at least one of each class; `symbols: false` leaves symbols out. */
export function makePassword({ length = 20, symbols = true, rng = null } = {}) {
  const random = typeof rng === 'function'
    ? rng
    : () => {
      try { const a = new Uint32Array(1); globalThis.crypto.getRandomValues(a); return a[0] / 4294967296 } catch { return Math.random() }
    }
  const pick = (set) => set[Math.min(set.length - 1, Math.floor(Math.max(0, Math.min(0.999999, random())) * set.length))]
  const sets = symbols ? [LOWER, UPPER, DIGIT, SYMBOLS] : [LOWER, UPPER, DIGIT]
  const pool = sets.join('')
  const n = Math.max(sets.length, Math.min(64, Math.trunc(Number(length)) || 20))
  const chars = sets.map(pick)
  while (chars.length < n) chars.push(pick(pool))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(Math.max(0, Math.min(0.999999, random())) * (i + 1)))
    const t = chars[i]; chars[i] = chars[j]; chars[j] = t
  }
  return chars.join('')
}

/** The two-letter site mark shown beside the host in the prompt window. */
export function markOf(name, host) {
  const text = String(name ?? '').replace(/[^a-zA-Z0-9]+/g, ' ').trim()
  const words = text.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  const h = String(host ?? '').replace(/^www\./, '').split('.')[0] || '?'
  return h.slice(0, 2).toUpperCase()
}

/** The title and button words for a prompt: a new login or replacing a saved one. */
export function promptWords({ exists = false, host = '', name = '' } = {}) {
  return {
    title: exists ? 'Replace the saved password?' : 'Save a password for this site?',
    lead: exists
      ? `A password is already saved for ${host} as {{cred:${name}}}. Choose a new one, or cancel to keep the old one.`
      : `Hax is creating an account or signing in at ${host}. It needs a password, and it must never see it.`,
    button: exists ? 'Replace password' : 'Save password',
  }
}
