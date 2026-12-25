// Plan 033 UI-4: the credential manager's pure helpers. Passwords are made in the owner's browser; the screen never
// asks Hax to make or read one. Hosts suggest a mask name; nothing here invents a saved credential.
const LOWER = 'abcdefghijkmnopqrstuvwxyz'
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
const DIGIT = '23456789'
const SYMBOLS = '!@#$%^&*-_=+?'
const PREFIXES = new Set(['www', 'careers', 'career', 'jobs', 'job', 'apply', 'applications', 'my', 'portal', 'accounts', 'account', 'auth', 'login', 'signin', 'secure', 'candidate', 'candidates', 'talent', 'recruitment', 'recruiting', 'hire', 'hiring'])
const SUFFIXES = new Set(['co', 'com', 'org', 'net', 'edu', 'gov', 'ac', 'uk', 'io', 'ai', 'app', 'dev', 'co.uk', 'org.uk', 'com.au', 'co.nz'])

/** A 20-character password with at least one of each class; `symbols: false` leaves symbols out for sites that refuse them. */
export function generatePassword({ length = 20, symbols = true, rng = null } = {}) {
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

/** The host a row is grouped by: the first saved site, without a scheme, www or path. */
export function primaryHost(entry) {
  const raw = String(entry?.hosts?.[0] ?? '').trim().toLowerCase()
  if (!raw) return ''
  return raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split('/')[0].replace(/^www\./, '').replace(/:\d+$/, '')
}

/** A short site mark for a list row, from the credential name or host: "acme" gives AC, "work-main" gives WM. */
export function siteMark(entry) {
  const name = String(entry?.name ?? primaryHost(entry) ?? '').replace(/[^a-zA-Z0-9]+/g, ' ').trim()
  const words = name.split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return words[0].slice(0, 2).toUpperCase()
}

/** A mask name suggested from the host: careers.example.com suggests example, jobs.acme.co.uk suggests acme. */
export function suggestCredentialName(host, existing = []) {
  const clean = String(host ?? '').trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split('/')[0].replace(/:\d+$/, '').replace(/\.$/, '')
  const labels = clean.split('.').filter(Boolean)
  while (labels.length && SUFFIXES.has(labels.join('.'))) labels.pop()
  while (labels.length && PREFIXES.has(labels[0])) labels.shift()
  while (labels.length > 1 && SUFFIXES.has(labels[labels.length - 1])) labels.pop()
  const base = (labels[0] ?? clean.split('.')[0] ?? 'login').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'login'
  const taken = new Set((Array.isArray(existing) ? existing : []).map((x) => String(x)))
  if (!taken.has(base)) return base
  for (let n = 2; n < 100; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`
  return `${base}-${Date.now().toString(36)}`
}

/** Today as the manager shows it: 17 Dec 2026. */
export function credDay(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}
