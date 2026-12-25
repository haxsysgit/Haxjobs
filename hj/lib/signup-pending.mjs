// Plan 042 S7: a use-once password for a sign-up that is not saved to the bank. It is held briefly in the app's
// secrets folder (never the person folder, never logs or the model) for the host sign-up step to fill once, then
// removed. Metadata only leaves this module; takePendingSignup gives the value only to the exact host and request.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, chmodSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const PENDING_SIGNUP_SCHEMA = 'hax.signup-pending/1'
export const DEFAULT_TTL_MS = 10 * 60 * 1000
const fileOf = (root) => join(paths(root).secrets, 'signup-pending.json')
const ensureDir = (file) => { mkdirSync(dirname(file), { recursive: true, mode: 0o700 }) }
const noMs = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const readDoc = (file) => { try { const d = JSON.parse(readFileSync(file, 'utf8')); return d?.schema === PENDING_SIGNUP_SCHEMA && d.entries && typeof d.entries === 'object' ? d : { schema: PENDING_SIGNUP_SCHEMA, entries: {} } } catch { return { schema: PENDING_SIGNUP_SCHEMA, entries: {} } } }
const writeDoc = (file, doc) => {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', { mode: 0o600 })
  try { chmodSync(tmp, 0o600) } catch { /* platform */ }
  renameSync(tmp, file)
  try { chmodSync(file, 0o600) } catch { /* platform */ }
}

/** Hold a use-once password for one sign-up request; returns metadata only. */
export function putPendingSignup(root, { request_id, name, host, login = null, value, now = new Date(), ttlMs = DEFAULT_TTL_MS } = {}) {
  if (!request_id || !name || !host || !value) throw new Error('signup pending: request, name, host and password are required')
  const file = fileOf(root)
  ensureDir(file)
  const at = now instanceof Date ? now : new Date(now)
  return withLock(file, () => {
    const doc = readDoc(file)
    const entries = Object.fromEntries(Object.entries(doc.entries).filter(([, e]) => Date.parse(e.expires_at) > at.getTime()))
    entries[request_id] = { name, host, login: login || null, value, created_at: noMs(at), expires_at: noMs(at.getTime() + ttlMs) }
    writeDoc(file, { schema: PENDING_SIGNUP_SCHEMA, entries })
    return { request_id, name, host, login: login || null, expires_at: noMs(at.getTime() + ttlMs), stored: true }
  })
}

/** Metadata for one pending sign-up; never the value. */
export function peekPendingSignup(root, request_id, { now = new Date() } = {}) {
  const e = readDoc(fileOf(root)).entries?.[request_id]
  if (!e || Date.parse(e.expires_at) <= (now instanceof Date ? now : new Date(now)).getTime()) return null
  return { request_id, name: e.name, host: e.host, login: e.login ?? null, expires_at: e.expires_at }
}

/** Take the value once for the exact host and request; any mismatch or expiry removes nothing and returns null. */
export function takePendingSignup(root, { request_id, host, now = new Date() } = {}) {
  const file = fileOf(root)
  ensureDir(file)
  const at = now instanceof Date ? now : new Date(now)
  return withLock(file, () => {
    const doc = readDoc(file)
    const e = doc.entries?.[request_id]
    if (!e || e.host !== host || Date.parse(e.expires_at) <= at.getTime()) return null
    delete doc.entries[request_id]
    writeDoc(file, doc)
    return { name: e.name, host: e.host, login: e.login ?? null, value: e.value }
  })
}

/** Drop expired pending sign-ups; returns how many remain. */
export function clearExpiredPendingSignups(root, { now = new Date() } = {}) {
  const file = fileOf(root)
  if (!existsSync(file)) return 0
  ensureDir(file)
  const at = now instanceof Date ? now : new Date(now)
  return withLock(file, () => {
    const doc = readDoc(file)
    const keep = Object.fromEntries(Object.entries(doc.entries).filter(([, e]) => Date.parse(e.expires_at) > at.getTime()))
    const changed = Object.keys(keep).length !== Object.keys(doc.entries).length
    if (changed) writeDoc(file, { schema: PENDING_SIGNUP_SCHEMA, entries: keep })
    return Object.keys(keep).length
  })
}
