// Plan 041 S4 follow-up: one-window sign-in. When the owner saves or generates a password inside the app's sign-in
// approval card, the host records a one-time result here (never the password) so the next credential_request call
// returns success without opening the extension's separate prompt window. A result is consumed once and expires soon;
// a missing or unreadable record simply falls back to the existing prompt.
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'
import { maskLogin } from './cred.mjs'

export const CREDENTIAL_RESULT_FILE = 'campaign/actions/credential-prompts.jsonl'
const pathOf = (root) => join(root, ...CREDENTIAL_RESULT_FILE.split('/'))
const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const nowMsOf = (now) => (now instanceof Date ? now.getTime() : new Date(now).getTime())

export function recordCredentialResult(root, { id = null, name, host, login = null, status = 'set', approval_id = null, now = new Date() } = {}) {
  if (status !== 'set' && status !== 'generated') throw new Error('credential result status must be set or generated')
  if (typeof name !== 'string' || !name.trim() || typeof host !== 'string' || !host.trim()) throw new Error('credential result needs a name and host')
  const file = pathOf(root)
  mkdirSync(dirname(file), { recursive: true })
  const at = new Date(now)
  const ref = id || `cpr_${randomBytes(9).toString('hex')}`
  const row = { schema: 'hax.credential-prompt/1', event: 'result', id: ref, name: name.trim(), host: host.trim(), login: login ? maskLogin(login) : null, status, at: at.toISOString().replace(/\.\d{3}Z$/, 'Z'), ...(approval_id ? { approval_id } : {}) }
  return withLock(file, () => { appendFileSync(file, JSON.stringify(row) + '\n', { encoding: 'utf8', mode: 0o600 }); return row })
}

/** Take one fresh, unconsumed result for this name and host. Returns null when none matches; never returns a password. */
export function takeCredentialResult(root, { name, host, now = new Date(), withinMs = 10 * 60_000 } = {}) {
  const file = pathOf(root)
  if (!existsSync(file)) return null
  const n = String(name ?? '').trim(), h = String(host ?? '').trim()
  if (!n || !h) return null
  return withLock(file, () => {
    if (!existsSync(file)) return null
    const result = new Map(), used = new Set()
    for (const line of readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
      if (!line.trim()) continue
      let row
      try { row = JSON.parse(line) } catch { continue }
      if (!isPlain(row) || row.schema !== 'hax.credential-prompt/1') continue
      if (row.event === 'consumed') { if (typeof row.id === 'string') used.add(row.id); continue }
      if (row.event !== 'result' || typeof row.id !== 'string') continue
      if (row.name === n && row.host === h && (row.status === 'set' || row.status === 'generated')) result.set(row.id, row)
    }
    const nowMs = nowMsOf(now)
    const hit = [...result.values()].reverse().find((row) => !used.has(row.id) && Number.isFinite(Date.parse(row.at)) && nowMs - Date.parse(row.at) <= withinMs)
    if (!hit) return null
    appendFileSync(file, JSON.stringify({ schema: 'hax.credential-prompt/1', event: 'consumed', id: hit.id, at: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z') }) + '\n', 'utf8')
    return { id: hit.id, name: hit.name, host: hit.host, login: hit.login ?? null, status: hit.status, at: hit.at, approval_id: hit.approval_id ?? null }
  })
}
