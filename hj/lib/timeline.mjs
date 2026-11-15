// The campaign timeline: validate, append, read, report.
// Append-only: this module never rewrites or reorders a line (AGENTS.md, Timeline).
// Event vocabulary: campaign/targeting.md §7, plus role/scored (the fit skill).
// The campaign id is not a constant: it comes from hax.person.json (campaign.id, Plan 007
// slice 3), so the same code serves a second person with a different campaign.
import { readFileSync, appendFileSync, existsSync, statSync, openSync, readSync, closeSync } from 'node:fs'
import { withLock } from './lock.mjs'

// Lines before this date were written by hand or by jq under older rules (by "claude", no
// model, fewer fields). They stay as written; only their structure is checked.
export const LEGACY_BEFORE = '2026-11-03T00:00:00Z'

const oneOf = (...xs) => (v) => xs.includes(v) || `must be one of ${xs.join(', ')}`
const text = (v) => (typeof v === 'string' && v.trim() !== '') || 'must be non-empty text'
const int = (lo, hi) => (v) => (Number.isInteger(v) && v >= lo && v <= hi) || `must be a whole number from ${lo} to ${hi}`
const states = (v) => (Array.isArray(v) && v.length > 0 && v.every((s) => ['user_reported', 'document_reported', 'derived'].includes(s))) ||
  'must be a list of claim statuses (user_reported, document_reported, derived)'

// Required fields per event, each with its check. Other fields (note, reason, source,
// deadline, ...) are allowed and kept as given.
export const EVENTS = {
  'role/scored': { company: text, role: text, url: text, first_seen_at: text, verdict: oneOf('APPLY', 'MAYBE', 'SKIP'), score: int(0, 100) },
  'application/staged': { company: text, role: text, url: text, track: text, cv_variant: text, claim_states_used: states },
  'application/submitted': { submitted_at: text, treatment: oneOf('T1', 'T2', 'T3', 'T4'), source: text, first_seen_at: text },
  'outreach/sent': { channel: text, recipient_role: text, referenced_project: text, message_id: text },
  'response/received': { kind: oneOf('rejection', 'screen', 'interview', 'no_response'), received_at: text },
  'interview/scheduled': { stage: text, date: text, interviewer_role: text },
  'outcome/recorded': { outcome: oneOf('offer', 'rejection', 'withdrawn', 'ghosted'), reason: text },
  'strategy/observed': { observation: text },
}

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Returns a list of problems; empty means the event may go in the timeline. `campaignId` comes from the manifest. */
export function validate(e, campaignId) {
  const errs = []
  if (!e || typeof e !== 'object' || Array.isArray(e)) return ['not a JSON object']
  if (typeof campaignId !== 'string' || campaignId.trim() === '') errs.push('the campaign id is missing (it comes from hax.person.json)')
  if (!TS.test(e.ts ?? '')) errs.push('ts must be a UTC time like 2026-11-04T09:00:00Z')
  if (!EVENTS[e.event]) errs.push(`unknown event "${e.event}" (allowed: ${Object.keys(EVENTS).join(', ')})`)
  if (!APP_ID.test(e.app_id ?? '')) errs.push('app_id must look like YYYY-MM-DD-company-role (lower case, hyphens)')
  if (e.campaign_id !== campaignId) errs.push(`campaign_id must be "${campaignId}"`)
  if (!Number.isInteger(e.model_revision)) errs.push('model_revision must be a whole number')
  const legacy = TS.test(e.ts ?? '') && e.ts < LEGACY_BEFORE
  if (legacy) {
    if (!['claude', 'owner', 'agent'].includes(e.by)) errs.push('by must be claude, agent or owner')
    return errs
  }
  if (e.by !== 'agent' && e.by !== 'owner') errs.push('by must be "agent" or "owner"')
  if (typeof e.model !== 'string' || !e.model.trim()) errs.push('model must name the agent model (for example deepseek-flash), or "owner"')
  else if (e.by === 'owner' && e.model !== 'owner') errs.push('model must be "owner" when by is "owner"')
  else if (e.by === 'agent' && e.model === 'owner') errs.push('model must name the agent model when by is "agent"')
  for (const [field, ok] of Object.entries(EVENTS[e.event] ?? {})) {
    if (e[field] === undefined || e[field] === null) { errs.push(`${field} is required for ${e.event}`); continue }
    const r = ok(e[field])
    if (r !== true) errs.push(`${field} ${r}`)
  }
  return errs
}

/** Reads every line. CRLF endings are fine; a line that is not JSON is reported, not dropped. */
export function readTimeline(path) {
  const raw = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const events = [], bad = []
  raw.split('\n').forEach((line, i) => {
    const l = line.replace(/\r$/, '').replace(/^﻿/, '')
    if (!l.trim()) return
    try { events.push(JSON.parse(l)) } catch (err) { bad.push({ line: i + 1, error: `not valid JSON: ${err.message}` }) }
  })
  return { events, bad }
}

/** Checks the whole timeline without changing it. */
export function check(path, campaignId) {
  const raw = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const errors = [], legacy = { lines: 0 }
  let lines = 0
  raw.split('\n').forEach((line, i) => {
    const l = line.replace(/\r$/, '')
    if (!l.trim()) return
    lines++
    let e
    try { e = JSON.parse(l.replace(/^﻿/, '')) } catch (err) { errors.push({ line: i + 1, error: `not valid JSON: ${err.message}` }); return }
    const errs = validate(e, campaignId)
    if (errs.length) errors.push({ line: i + 1, app_id: e.app_id, event: e.event, error: errs.join('; ') })
    else if (e.ts < LEGACY_BEFORE) legacy.lines++
  })
  return { path, lines, legacy: legacy.lines, errors }
}

const same = (a, b) => {
  const strip = ({ ts, ...rest }) => JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]))
  return strip(a) === strip(b)
}

function endsWithNewline(path) {
  const size = existsSync(path) ? statSync(path).size : 0
  if (size === 0) return true
  const fd = openSync(path, 'r')
  const b = Buffer.alloc(1)
  readSync(fd, b, 0, 1, size - 1)
  closeSync(fd)
  return b[0] === 0x0a
}

/**
 * Validates the event and appends it as one UTF-8 line ending in LF. Throws (and writes
 * nothing) if the event is invalid or repeats the role's latest event field for field.
 * `campaignId`, from the manifest, is the only campaign id this timeline accepts.
 * Returns the line written (without its newline). With { dryRun: true } it runs every check
 * and returns the line it would write, but writes nothing (Plan 005.5).
 */
export function append(path, e, { dryRun = false, campaignId } = {}) {
  const errs = validate(e, campaignId)
  if (errs.length) throw new Error(`timeline: event refused, nothing written: ${errs.join('; ')}`)
  const write = () => {
    const { events } = readTimeline(path)
    const last = events.filter((x) => x.app_id === e.app_id).at(-1)
    if (last && same(last, e)) throw new Error(`timeline: duplicate of the latest ${e.event} for ${e.app_id}; nothing written`)
    const line = JSON.stringify(e)
    if (dryRun) return line
    appendFileSync(path, (endsWithNewline(path) ? '' : '\n') + line + '\n', 'utf8')
    return line
  }
  // Two agents may add at once (Plan 009 slice 3): the read, the duplicate check and the write are
  // one step under the timeline's lock. A rehearsal writes nothing, so it takes no lock.
  return dryRun ? write() : withLock(path, write)
}

/** Latest event per role, as in the AGENTS.md jq query (ties: the later line wins). */
export function inFlight(events) {
  const latest = new Map()
  for (const e of events) {
    const cur = latest.get(e.app_id)
    if (!cur || e.ts >= cur.ts) latest.set(e.app_id, e)
  }
  return [...latest.values()]
    .sort((a, b) => (a.app_id < b.app_id ? -1 : a.app_id > b.app_id ? 1 : 0))
    .map(({ app_id, event, ts }) => ({ app_id, event, ts }))
}

const HOUR = 3600e3
const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s)

/**
 * Roles scored APPLY or MAYBE (by their latest score) and not yet submitted, with the
 * deadline first_seen_at + 72 hours (targeting §6). Split into overdue and open.
 */
export function status(events, now = new Date()) {
  const roles = new Map()
  for (const e of events) {
    const r = roles.get(e.app_id) ?? { app_id: e.app_id, events: [] }
    r.events.push(e)
    roles.set(e.app_id, r)
  }
  const overdue = [], open = []
  for (const r of roles.values()) {
    const kinds = new Set(r.events.map((e) => e.event))
    if (kinds.has('application/submitted') || kinds.has('outcome/recorded')) continue
    const score = r.events.filter((e) => e.event === 'role/scored').at(-1)
    if (!score || !['APPLY', 'MAYBE'].includes(score.verdict)) continue
    const seen = r.events.map((e) => e.first_seen_at).find(Boolean) ?? r.app_id.slice(0, 10)
    const start = Date.parse(day(seen))
    if (Number.isNaN(start)) continue
    const due = new Date(start + 72 * HOUR).toISOString().replace('.000Z', 'Z')
    const row = { app_id: r.app_id, company: score.company, role: score.role, verdict: score.verdict, score: score.score, latest: r.events.at(-1).event, due }
    ;(Date.parse(due) < now.getTime() ? overdue : open).push(row)
  }
  const byDue = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)
  return { overdue: overdue.sort(byDue), open: open.sort(byDue) }
}
