// Plan 045: redaction for browser logs and error lines. URLs lose their credentials, query string and fragment, and
// path tokens, emails and long opaque ids are masked; error text loses secrets and those same URL parts. Credential
// masks such as {{cred:work-main}} are names, not secrets, and stay readable.
import { redactSecrets } from './fence.mjs'

const MASK = /\{\{cred:[^}]+\}\}/gi
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const LONG = /\b[A-Za-z0-9_-]{24,}\b/g

export function redactUrl(raw) {
  const text = String(raw ?? '')
  try {
    const u = new URL(text)
    const path = u.pathname.split('/').map((part) => (/^[A-Za-z0-9_-]{24,}$/.test(part) ? '[redacted]' : part)).join('/')
    return `${u.protocol}//${u.host}${path}${u.pathname.endsWith('/') && path ? '' : ''}${u.search || u.hash ? '[redacted]' : ''}`
  } catch {
    return redactText(text)
  }
}

/** Redact a string for a log or error line; keeps credential masks readable. */
export function redactText(input) {
  const raw = String(input ?? '')
  const masks = []
  let text = raw.replace(MASK, (m) => { masks.push(m); return `\u0000MASK${masks.length - 1}\u0000` })
  text = text.replace(/https?:\/\/[^\s"'<>]+/g, (u) => redactUrl(u))
  text = redactSecrets(text)
  text = text.replace(EMAIL, '[email]')
  text = text.replace(LONG, (m) => (/^[A-Za-z]+$/.test(m) ? m : '[redacted]'))
  return text.replace(/\u0000MASK(\d+)\u0000/g, (_, i) => masks[Number(i)] ?? '[redacted]')
}

/** Apply redactText to every string in a plain object/array, for a log row. */
export function redactDeep(value) {
  if (typeof value === 'string') return redactText(value)
  if (Array.isArray(value)) return value.map(redactDeep)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, redactDeep(v)]))
  return value
}
