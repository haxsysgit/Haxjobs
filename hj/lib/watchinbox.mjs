// Plan 032 S4: the watch inbox as data. The watch tower writes campaign/watch/inbox/<day>.json beside the markdown it
// has always written, and this module reads and merges it for `hj watch inbox --json` and `hj jobs`. The JSON shape is
// the one in 032-contracts.md section 3: day, run, at, read{boards,sites,notices}, roles, dropped.
//
//   readWatchInbox(root, { day })          the day's record (latest when no day), or null when there is none
//   watchInboxForRead(root, { day, now })  the read's exact JSON shape; throws when a named day is missing
//   writeWatchInbox(root, day, record)     write one day's file whole, under its lock
//   mergeWatchInbox(root, entry)           merge one run into the day: read counts summed, roles de-duplicated by URL,
//                                          dropped counts summed by reason, run and at latest. Markdown is left to writers.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const WATCH_INBOX_DAY = /^(\d{4})-(\d{2})-(\d{2})$/
const READ_KEYS = ['boards', 'sites', 'notices']
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const text = (v) => (typeof v === 'string' && v.trim() ? v : null)
const count = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.trunc(Number(v)) : 0)

/** True when day is a real day written YYYY-MM-DD (UTC calendar). */
export function isWatchDay(day) {
  if (typeof day !== 'string') return false
  const m = WATCH_INBOX_DAY.exec(day)
  if (!m) return false
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (y < 100 || mo < 1 || mo > 12 || d < 1) return false
  return d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()
}

/** The absolute inbox folder for this person (the manifest's watch_inbox path). */
export function inboxDir(root) {
  return paths(root).watchInbox
}

/** Every day that has a JSON inbox, oldest first. */
export function inboxDayList(root) {
  const dir = inboxDir(root)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f) && isWatchDay(f.slice(0, 10)))
    .map((f) => f.slice(0, 10))
    .sort()
}

const normaliseRead = (r) => ({
  boards: count(r?.boards),
  sites: count(r?.sites),
  notices: count(r?.notices),
})

const normaliseRole = (r) => ({
  app_id: text(r?.app_id),
  company: text(r?.company),
  role: text(r?.role ?? r?.title),
  url: text(r?.url),
  place: text(r?.place ?? r?.location),
  pay: r?.pay === undefined || r?.pay === null || r?.pay === '' ? null : r.pay,
  hours: r?.hours === undefined || r?.hours === null || r?.hours === '' ? null : r.hours,
  first_look: text(r?.first_look),
  note: typeof r?.note === 'string' ? r.note : '',
  source: text(r?.source),
})

const normaliseDropped = (d) => ({ reason: text(d?.reason) ?? 'Other', count: count(d?.count) })

/** One record in the contract shape, with every field present and old or partial files tolerated. */
export function normaliseWatchRecord(raw, day = null) {
  const recordDay = isWatchDay(raw?.day) ? raw.day : isWatchDay(day) ? day : null
  return {
    day: recordDay,
    run: text(raw?.run),
    at: text(raw?.at),
    read: normaliseRead(raw?.read),
    roles: (Array.isArray(raw?.roles) ? raw.roles : []).map(normaliseRole).filter((r) => r.company || r.role || r.url),
    dropped: (Array.isArray(raw?.dropped) ? raw.dropped : []).map(normaliseDropped).filter((d) => d.reason),
  }
}

/** The day's record as stored, or null when the file is missing or unreadable. */
export function readWatchInbox(root, { day = null } = {}) {
  if (day !== null && day !== undefined) {
    if (!isWatchDay(day)) throw new Error(`hj watch inbox: --day must be a real day like 2026-12-14, got "${day}"`)
    const file = join(inboxDir(root), `${day}.json`)
    if (!existsSync(file)) return null
    try { return normaliseWatchRecord(JSON.parse(readFileSync(file, 'utf8')), day) } catch { return null }
  }
  const days = inboxDayList(root)
  if (!days.length) return null
  for (let i = days.length - 1; i >= 0; i--) {
    const dayFile = days[i]
    try {
      const rec = normaliseWatchRecord(JSON.parse(readFileSync(join(inboxDir(root), `${dayFile}.json`), 'utf8')), dayFile)
      if (rec) return rec
    } catch { /* an unreadable latest file falls back to the day before */ }
  }
  return null
}

/** The empty read: the contract shape when no watch has written a JSON inbox yet. */
export function emptyWatchInbox(now = new Date()) {
  return { day: null, run: null, at: noMs(now), read: { boards: 0, sites: 0, notices: 0 }, roles: [], dropped: [] }
}

/**
 * The read `hj watch inbox --json` prints. With a day, that day's file or an error when there is none; without one,
 * the latest, or the empty shape so the caller never draws null fields.
 */
export function watchInboxForRead(root, { day = null, now = new Date() } = {}) {
  if (day !== null && day !== undefined) {
    if (!isWatchDay(day)) throw new Error(`hj watch inbox: --day must be a real day like 2026-12-14, got "${day}"`)
    const rec = readWatchInbox(root, { day })
    if (!rec) throw new Error(`hj watch inbox: no inbox for ${day}`)
    return rec
  }
  const rec = readWatchInbox(root)
  return rec ?? emptyWatchInbox(now)
}

/** Write one day's record whole, under its lock, with the exact contract keys. */
export function writeWatchInbox(root, day, record) {
  if (!isWatchDay(day)) throw new Error(`hj watch inbox: "${day}" is not a day like 2026-12-14`)
  const dir = inboxDir(root)
  mkdirSync(dir, { recursive: true })
  const file = join(dir, `${day}.json`)
  const data = normaliseWatchRecord({ ...record, day }, day)
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(data, null, 2) + '\n')
    renameSync(temp, file)
  })
  return data
}

/**
 * Plan 042 watch fix: one shared posting-address key for every comparison. Empty input gives null. An http(s) address
 * loses its scheme, hash, tracking parameters (utm_*, fbclid, gclid, ref), trailing path slashes and letter case in
 * host and path; remaining query parameters are sorted by key. A non-http(s) address is trimmed, lower-cased and loses
 * trailing slashes. Two addresses that differ only by case, scheme or those details give the same key.
 */
export function urlKey(url) {
  if (typeof url !== 'string') return null
  const t = url.trim()
  if (!t) return null
  let u
  try { u = new URL(t) } catch { return t.toLowerCase().replace(/\/+$/, '') }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return t.toLowerCase().replace(/\/+$/, '')
  u.hash = ''
  const drop = new Set(['fbclid', 'gclid', 'ref'])
  const keep = [...u.searchParams.entries()].filter(([key]) => !/^utm_/i.test(key) && !drop.has(key.toLowerCase()))
  keep.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
  const search = new URLSearchParams(keep).toString()
  let path = u.pathname.toLowerCase()
  if (path.length > 1) path = path.replace(/\/+$/, '') || '/'
  return `${u.host.toLowerCase()}${path}${search ? `?${search}` : ''}`
}
const roleKey = (r) => {
  const key = r.url ? urlKey(r.url) : null
  return key ? `url:${key}` : `name:${r.company ?? ''}|${r.role ?? ''}`
}

/**
 * Merge one run into its day: read counts summed, roles appended once (by URL, or company and role when there is no
 * URL), dropped counts summed by reason, and run/at taken from the run being merged. The day's markdown is untouched.
 */
export function mergeWatchInbox(root, entry, { now = new Date() } = {}) {
  const day = isWatchDay(entry?.day) ? entry.day : (isWatchDay(String(entry?.at ?? '').slice(0, 10)) ? String(entry.at).slice(0, 10) : noMs(now).slice(0, 10))
  const existing = (() => { try { return readWatchInbox(root, { day }) } catch { return null } })() ?? normaliseWatchRecord({}, day)
  const add = normaliseWatchRecord({ ...entry, day }, day)
  const read = Object.fromEntries(READ_KEYS.map((k) => [k, count(existing.read?.[k]) + count(add.read?.[k])]))
  const roles = [...existing.roles]
  const seen = new Set(roles.map(roleKey))
  for (const r of add.roles) {
    const key = roleKey(r)
    if (seen.has(key)) continue
    seen.add(key)
    roles.push(r)
  }
  const dropped = existing.dropped.map((d) => ({ ...d }))
  for (const d of add.dropped) {
    const hit = dropped.find((x) => x.reason === d.reason)
    if (hit) hit.count += d.count
    else dropped.push({ ...d })
  }
  const merged = {
    day,
    run: add.run ?? existing.run ?? null,
    at: add.at ?? existing.at ?? noMs(now),
    read,
    roles,
    dropped,
  }
  return writeWatchInbox(root, day, merged)
}
