// Plan 042 S3: the shared team working record and marked wake-ups.
//
// One append-only record for the whole team, kept under the person folder named by its manifest
// (paths(root).root):
//   campaign/team/record.jsonl       the team record, one hax.teamrecord/1 entry per line
//   campaign/team/wakes.jsonl        marked wake-ups, the same hax.wake/1 lines jobstate reads
//   campaign/team/wake-reads.jsonl   append-only read receipts, so a wake is shown once
//
// Everyone on the team can read the whole record. A mark only chooses who is woken: each marked
// active agent and Hax. Hax is always woken for a new entry, once, even when Hax is not marked.
// Nothing here locks the whole team or waits for another agent: a write appends its own line
// under a short file lock, then appends wake lines under the wakes file lock.
//
// Wakes for team marks use the existing hax.wake/1 shape. jobstate.readWakes only accepts a wake
// with a truthy app_id, so a team wake sets app_id to the record id (our host-made id) and also
// carries record_id and job_app_id. That keeps every team wake visible to the existing reader.
// No secret, credential mask, credential link or page body is stored; text is short and checked.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { dirname, join } from 'node:path'
import { paths, assertWritableRoot } from './root.mjs'
import { withLock } from './lock.mjs'
import { readRoster } from './agents.mjs'
import { WAKE_FILE, WAKE_SCHEMA, readWakes } from './jobstate.mjs'

export const RECORD_FILE = 'campaign/team/record.jsonl'
export const RECORD_SCHEMA = 'hax.teamrecord/1'
export const WAKE_READS_FILE = 'campaign/team/wake-reads.jsonl'
export const WAKE_READ_SCHEMA = 'hax.wakeread/1'
export const RECORD_KINDS = Object.freeze(['note', 'handover', 'decision', 'source_finding', 'job_update', 'agent_note'])
export const MAX_TEXT = 1500
const MAX_DATA_KEYS = 12
const MAX_DATA_VALUE = 300
const MAX_DATA_SIZE = 1500

const AGENT_ID = /^[a-z][a-z0-9-]{0,39}$/
const RECORD_ID = /^tr-[a-z0-9][a-z0-9-]{5,59}$/
const DATA_KEY = /^[a-z][a-z0-9_]{0,39}$/
const SAFE_REF = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,119}$/
const INPUT_FIELDS = Object.freeze(['kind', 'text', 'by', 'about', 'marks', 'data', 'reply_to'])
const SAVED_FIELDS = Object.freeze(['schema', 'id', 'at', 'kind', 'by', 'text', 'marks', 'about', 'data', 'reply_to'])

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanText = (v) => (typeof v === 'string'
  ? v.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/[ \t]+$/, '')).join('\n').trim()
  : '')
const isPlain = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

const iso = (now) => {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) throw new Error('team record: the time given is not a valid date')
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function timeOf(value, where = 'a time') {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return iso(value)
  if (typeof value !== 'string' || !value.trim() || Number.isNaN(Date.parse(value))) {
    throw new Error(`team record: ${where} needs a valid date and time`)
  }
  return value.trim()
}

const rootOf = (root) => paths(root).root

// ----- plain checks for secrets, masks, credential links and page bodies -----

const CRED_MASK = /\{\{\s*cred\b/i
const CRED_USERINFO = /[a-z][a-z0-9+.-]*:\/\/[^\s/?#@]+:[^\s/?#@]+@/i
const CRED_QUERY = /[?&](?:access[_-]?token|id[_-]?token|refresh[_-]?token|token|code|password|passwd|passphrase|secret|api[_-]?key|apikey|auth|authorization|authorisation|session|sessionid|sig|signature|otp|credential|reset[_-]?token|magic[_-]?token)=/i
const CRED_PATH = /(?:https?:\/\/|\/)(?:[^\s/?#]+\/)*(?:sign-?in|log-?in|oauth2?|authorize|authorise|auth|verify(?:-?email)?|magic-?link|one-?time-?code|otp|credential|credentials|reset-?password|forgot-?password|set-?password|change-?password)(?:[/?#\s]|$)/i
const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/
const BEARER = /\bbearer\s+[a-z0-9._~+/-]{10,}/i
const PAGE_BODY = /<\s*(?:!doctype\s+html|html|head|body|script|style|form|input|textarea|button)\b/i
const SECRET_CLAIM = /\b(?:password|passwd|passphrase|one[- ]?time\s+code|otp|pin|secret(?:\s+answer)?|security\s+answer|cookie|authorization|authorisation)\s*[:=]\s*\S+/i

function checkTextPolicy(value, where) {
  if (CRED_MASK.test(value)) {
    throw new Error(`team record: ${where} holds a credential mask; save the outcome, never a secret or mask`)
  }
  if (CRED_USERINFO.test(value) || CRED_QUERY.test(value) || CRED_PATH.test(value)) {
    throw new Error(`team record: ${where} holds a sign-in or credential link; save what was done instead`)
  }
  if (JWT.test(value) || BEARER.test(value)) {
    throw new Error(`team record: ${where} looks like it holds a sign-in token; never save tokens`)
  }
  if (PAGE_BODY.test(value)) {
    throw new Error(`team record: ${where} looks like a page body; save a short note instead`)
  }
  if (SECRET_CLAIM.test(value)) {
    throw new Error(`team record: ${where} looks like it holds a password or secret; never save secrets`)
  }
}

const SECRET_PARTS = new Set([
  'password', 'passwd', 'passphrase', 'pass', 'token', 'tokens', 'secret', 'secrets',
  'otp', 'pin', 'pins', 'cookie', 'cookies', 'authorization', 'authorisation', 'auth',
  'credential', 'credentials', 'bearer', 'cvv', 'session', 'sessionid', 'jwt', 'key', 'keys', 'apikey',
])

function secretLikeKey(key) {
  const lower = String(key).toLowerCase()
  if (/api[_-]?key|apikey|private[_-]?key|access[_-]?key|secret[_-]?key|session[_-]?id|card[_-]?number|credit[_-]?card|security[_-]?answer/.test(lower)) return true
  for (const part of lower.split(/[^a-z0-9]+/).filter(Boolean)) if (SECRET_PARTS.has(part)) return true
  if (lower.includes('code')) return true
  return false
}

// ----- field checks -----

function kindOf(value) {
  const kind = clean(value)
  if (!RECORD_KINDS.includes(kind)) {
    throw new Error(`team record: kind must be one of ${RECORD_KINDS.join(', ')}, got ${JSON.stringify(value ?? '')}`)
  }
  return kind
}

const kindLabel = (kind) => String(kind).replace(/_/g, ' ')

function actorLabel(actor) {
  if (actor === 'person') return 'the person'
  if (actor === 'hax') return 'Hax'
  return String(actor).startsWith('agent:') ? `agent ${actor.slice(6)}` : String(actor)
}

function byShape(value, where) {
  const by = clean(value)
  if (by === 'hax' || by === 'person') return by
  if (/^agent:[a-z][a-z0-9-]{0,39}$/.test(by)) return by
  throw new Error(`team record: ${where} must be "hax", "agent:<agent id>" or "person", got ${JSON.stringify(value ?? '')}`)
}

function byOf(root, value) {
  const by = byShape(value, 'by')
  if (by === 'hax' || by === 'person') return by
  const id = by.slice(6)
  const agent = readRoster(root).agents.find((a) => a.id === id)
  if (!agent) throw new Error(`team record: agent ${id} is not in the team and cannot write`)
  if (agent.state === 'removed') throw new Error(`team record: agent ${id} is removed and cannot write`)
  return by
}

function textOf(value) {
  const text = cleanText(value)
  if (!text) throw new Error('team record: the entry needs some text')
  if (text.length > MAX_TEXT) {
    throw new Error(`team record: the text is too long (at most ${MAX_TEXT} characters); save a short note, not a page`)
  }
  checkTextPolicy(text, 'the text')
  return text
}

function marksOf(root, value) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error('team record: marks must be a list of agent ids or "hax"')
  const roster = readRoster(root)
  const out = []
  for (const raw of value) {
    if (typeof raw !== 'string' || !raw.trim()) throw new Error('team record: each mark must be an agent id or "hax"')
    const mark = raw.trim()
    if (mark === 'hax') {
      if (!out.includes('hax')) out.push('hax')
      continue
    }
    if (mark === 'person') throw new Error('team record: mark "person" is not an agent id or "hax"')
    if (!AGENT_ID.test(mark)) throw new Error(`team record: mark ${JSON.stringify(mark)} is not an agent id or "hax"`)
    const agent = roster.agents.find((a) => a.id === mark)
    if (!agent) throw new Error(`team record: mark ${mark} is not in the team; only active agents or Hax can be marked`)
    if (agent.state === 'removed') throw new Error(`team record: agent ${mark} is removed and cannot be marked`)
    if (agent.state !== 'active') throw new Error(`team record: agent ${mark} is paused; only active agents or Hax can be marked`)
    if (!out.includes(mark)) out.push(mark)
  }
  return out
}

function safeRefOf(value, where) {
  const ref = typeof value === 'string' ? value.trim() : ''
  if (!ref || !SAFE_REF.test(ref) || ref.includes('..') || ref.includes('://') || ref.includes('//')) {
    throw new Error(`team record: ${where} must be a job id or a safe short reference (letters, digits, dots, dashes, underscores, colons or slashes, no spaces or links)`)
  }
  checkTextPolicy(ref, where)
  return ref
}

function aboutOf(value) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !value.trim()) throw new Error('team record: about must be a job id or a safe short reference, or be left out')
  return safeRefOf(value, 'about')
}

function dataOf(value) {
  if (value === undefined || value === null) return null
  if (!isPlain(value)) throw new Error('team record: data must be a small plain object of simple values')
  const keys = Object.keys(value)
  if (!keys.length) return null
  if (keys.length > MAX_DATA_KEYS) throw new Error(`team record: data has too many fields (at most ${MAX_DATA_KEYS})`)
  const out = {}
  for (const key of keys) {
    if (!DATA_KEY.test(key)) {
      throw new Error(`team record: data key ${JSON.stringify(key)} must be a lower-case word with underscores (letters, digits and underscores, at most 40)`)
    }
    if (secretLikeKey(key)) {
      throw new Error(`team record: the data field ${JSON.stringify(key)} looks like a secret; secrets stay out of the team record`)
    }
    const item = value[key]
    if (item === null || typeof item === 'boolean') { out[key] = item; continue }
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new Error(`team record: the data field ${JSON.stringify(key)} must be a real number`)
      out[key] = item
      continue
    }
    if (typeof item === 'string') {
      if (/[\r\n]/.test(item)) throw new Error(`team record: the data field ${JSON.stringify(key)} must be one plain line`)
      const text = item.trim()
      if (text.length > MAX_DATA_VALUE) {
        throw new Error(`team record: the data field ${JSON.stringify(key)} is too long (at most ${MAX_DATA_VALUE} characters)`)
      }
      checkTextPolicy(text, `the data field ${JSON.stringify(key)}`)
      out[key] = text
      continue
    }
    throw new Error(`team record: the data field ${JSON.stringify(key)} must be plain text, a number, true or false, or null`)
  }
  if (JSON.stringify(out).length > MAX_DATA_SIZE) {
    throw new Error(`team record: data is too big (at most ${MAX_DATA_SIZE} characters when written out)`)
  }
  return out
}

function recordIdOf(value, where) {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!RECORD_ID.test(id) || id.endsWith('-')) throw new Error(`team record: ${where} is not a record id (they look like tr-20261220-abcdef)`)
  return id
}

function replyToOf(value, existing) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string' || !value.trim()) throw new Error('team record: reply_to must be the id of a saved record, or be left out')
  const id = recordIdOf(value, 'reply_to')
  if (!existing.some((entry) => entry.id === id)) throw new Error(`team record: reply_to ${id} is not a saved record`)
  return id
}

// ----- reading the record -----

function readRecordEntries(root) {
  const file = join(rootOf(root), RECORD_FILE)
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  if (!text.trim()) return []
  const out = []
  const ids = new Set()
  let n = 0
  for (const line of text.split('\n')) {
    n++
    if (!line.trim()) continue
    let raw
    try { raw = JSON.parse(line) } catch {
      throw new Error(`team record: line ${n} is not valid JSON`)
    }
    const entry = checkSavedEntry(raw, n)
    if (ids.has(entry.id)) throw new Error(`team record: record ${entry.id} appears twice`)
    ids.add(entry.id)
    out.push(entry)
  }
  return out
}

function checkSavedEntry(raw, lineNo) {
  const where = `line ${lineNo}`
  if (!isPlain(raw)) throw new Error(`team record: ${where} is not an object`)
  if (raw.schema !== RECORD_SCHEMA) {
    throw new Error(`team record: ${where} has schema ${JSON.stringify(raw.schema)}; expected "${RECORD_SCHEMA}"`)
  }
  const unknown = Object.keys(raw).filter((key) => !SAVED_FIELDS.includes(key))
  if (unknown.length) throw new Error(`team record: ${where} has unknown field${unknown.length === 1 ? '' : 's'} ${unknown.join(', ')}`)
  const id = recordIdOf(raw.id, `the id on ${where}`)
  const at = timeOf(raw.at, `the time on ${where}`)
  const kind = kindOf(raw.kind)
  const by = byShape(raw.by, `the by on ${where}`)
  const text = cleanText(raw.text)
  if (!text) throw new Error(`team record: ${where} has no text`)
  if (text.length > MAX_TEXT) throw new Error(`team record: ${where} has text longer than ${MAX_TEXT} characters`)
  checkTextPolicy(text, `the text on ${where}`)
  if (!Array.isArray(raw.marks)) throw new Error(`team record: ${where} has no marks list`)
  const marks = []
  for (const rawMark of raw.marks) {
    if (typeof rawMark !== 'string' || (rawMark !== 'hax' && !AGENT_ID.test(rawMark))) {
      throw new Error(`team record: ${where} has a mark that is not an agent id or "hax"`)
    }
    if (marks.includes(rawMark)) throw new Error(`team record: ${where} lists the mark ${rawMark} twice`)
    marks.push(rawMark)
  }
  const entry = { schema: RECORD_SCHEMA, id, at, kind, by, text, marks }
  if (raw.about !== undefined) entry.about = safeRefOf(raw.about, `the about on ${where}`)
  if (raw.data !== undefined) {
    const data = dataOf(raw.data)
    if (data) entry.data = data
  }
  if (raw.reply_to !== undefined) entry.reply_to = recordIdOf(raw.reply_to, `the reply_to on ${where}`)
  return entry
}

function agentFilterOf(value) {
  const raw = clean(value)
  if (raw === 'hax') return 'hax'
  if (raw === 'person') throw new Error('team record: agent filter must be "hax" or an agent id, not the person')
  const id = raw.startsWith('agent:') ? raw.slice(6) : raw
  if (!AGENT_ID.test(id)) throw new Error(`team record: agent filter must be "hax" or an agent id, got ${JSON.stringify(value ?? '')}`)
  return id
}

function legacyTrackId(raw) {
  return raw.startsWith('hax-track-') && raw.length > 'hax-track-'.length ? raw.slice('hax-track-'.length) : null
}
function recipientOf(root, value, fallback = 'hax') {
  let raw = clean(value) || fallback
  if (raw === 'person') throw new Error('team record: an inbox belongs to "hax" or an agent id, not the person')
  if (raw === 'hax') return 'hax'
  if (raw.startsWith('agent:')) raw = raw.slice(6)
  if (!AGENT_ID.test(raw)) throw new Error(`team record: ${JSON.stringify(value ?? '')} is not an agent id or "hax"`)
  const roster = readRoster(root).agents
  // Plan 042: old job wakes use hax-track-<track>. If the track has a saved agent, the same inbox name is used;
  // otherwise the legacy id still reads its own wakes, and Hax sees those orphaned wakes too.
  const legacy = legacyTrackId(raw)
  if (legacy && roster.some((a) => a.id === legacy)) return legacy
  if (roster.some((a) => a.id === raw)) return raw
  if (legacy || raw.startsWith('hax-track-')) return raw
  throw new Error(`team record: agent ${raw} is not in the team`)
}
function wakeBelongsTo(root, wake, recipient) {
  if (wake.agent === recipient) return true
  const roster = readRoster(root).agents
  if (legacyTrackId(recipient) === null && roster.some((a) => a.id === recipient)) {
    if (wake.agent === `hax-track-${recipient}`) return true
  }
  if (recipient === 'hax') {
    const legacy = legacyTrackId(String(wake.agent ?? ''))
    if (legacy && !roster.some((a) => a.id === legacy)) return true
  }
  return false
}

/**
 * Reads team record entries oldest first. Filters: appId (entries whose about matches that job
 * or safe reference), agent (entries written by or marked for that agent; "hax" reads the whole
 * record because Hax is always woken and watches the team), kind, since (entries at or after that
 * time) and limit (the newest entries, with the newest last, like a last page).
 */
export function readRecord(root, { appId, agent, kind, since, limit } = {}) {
  let entries = readRecordEntries(root)
  if (appId !== undefined && appId !== null && appId !== '') {
    const ref = safeRefOf(appId, 'appId')
    entries = entries.filter((entry) => entry.about === ref)
  }
  if (agent !== undefined && agent !== null && agent !== '') {
    const who = agentFilterOf(agent)
    entries = who === 'hax'
      ? entries
      : entries.filter((entry) => entry.by === `agent:${who}` || entry.marks.includes(who))
  }
  if (kind !== undefined && kind !== null && kind !== '') {
    const wanted = kindOf(kind)
    entries = entries.filter((entry) => entry.kind === wanted)
  }
  if (since !== undefined && since !== null && since !== '') {
    const from = Date.parse(timeOf(since, 'since'))
    entries = entries.filter((entry) => Date.parse(entry.at) >= from)
  }
  if (limit !== undefined && limit !== null) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error('team record: limit must be a whole number of entries, 1 or more')
    entries = entries.slice(-limit)
  }
  return entries
}

/** Every team record entry about one job or safe reference, oldest first. */
export function recordForJob(root, appId, opts = {}) {
  return readRecord(root, { ...opts, appId })
}

// ----- wakes and read receipts -----

/** The stable key for a wake: its event key when it has one, otherwise a key built from its fields. */
export function wakeKey(wake) {
  if (wake && typeof wake.event_key === 'string' && wake.event_key.trim()) return wake.event_key.trim()
  return `${wake?.kind ?? 'wake'}:${wake?.app_id ?? wake?.record_id ?? ''}:${wake?.agent ?? ''}:${wake?.at ?? ''}`
}

function makeWake(entry, recipient) {
  const flat = clean(entry.text)
  const short = flat.length > 120 ? `${flat.slice(0, 119).trimEnd()}...` : flat
  const message = `A new ${kindLabel(entry.kind)} from ${actorLabel(entry.by)} is in the team record${entry.about ? ` about ${entry.about}` : ''}: ${short}`
  return {
    schema: WAKE_SCHEMA,
    at: entry.at,
    kind: 'team/mark',
    // jobstate.readWakes only accepts a wake with a truthy app_id, so a team wake uses its
    // host-made record id there and keeps the job reference in job_app_id.
    app_id: entry.id,
    record_id: entry.id,
    job_app_id: entry.about ?? null,
    agent: recipient,
    event_key: `team:${entry.id}:${recipient}`,
    state: null,
    from_state: null,
    next: null,
    message,
    read: false,
  }
}

// Appends wake lines under the wakes file lock only, skipping any event key already saved.
function appendWakes(root, wakeFile, wakes) {
  mkdirSync(dirname(wakeFile), { recursive: true })
  return withLock(wakeFile, () => {
    const seen = new Set()
    if (existsSync(wakeFile)) {
      for (const line of readFileSync(wakeFile, 'utf8').split('\n')) {
        if (!line.trim()) continue
        try {
          const saved = JSON.parse(line)
          if (saved?.schema === WAKE_SCHEMA && saved.event_key && saved.agent) {
            seen.add(`${saved.event_key}|${saved.agent}|${saved.app_id ?? ''}`)
          }
        } catch { /* one bad line does not stop a new wake */ }
      }
    }
    const added = []
    for (const wake of wakes) {
      const key = `${wake.event_key}|${wake.agent}|${wake.app_id}`
      if (seen.has(key)) continue
      seen.add(key)
      appendFileSync(wakeFile, JSON.stringify(wake) + '\n')
      added.push(wake)
    }
    return added
  })
}

function readReceipts(root) {
  const file = join(rootOf(root), WAKE_READS_FILE)
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  if (!text.trim()) return []
  const out = []
  let n = 0
  for (const line of text.split('\n')) {
    n++
    if (!line.trim()) continue
    let raw
    try { raw = JSON.parse(line) } catch {
      throw new Error(`team record: line ${n} of the wake read list is not valid JSON`)
    }
    if (!isPlain(raw)) throw new Error(`team record: line ${n} of the wake read list is not an object`)
    if (raw.schema !== WAKE_READ_SCHEMA) {
      throw new Error(`team record: line ${n} of the wake read list has schema ${JSON.stringify(raw.schema)}; expected "${WAKE_READ_SCHEMA}"`)
    }
    if (typeof raw.at !== 'string' || !raw.at.trim()) throw new Error(`team record: line ${n} of the wake read list has no time`)
    if (typeof raw.agent !== 'string' || !raw.agent.trim()) throw new Error(`team record: line ${n} of the wake read list has no agent`)
    if (typeof raw.key !== 'string' || !raw.key.trim()) throw new Error(`team record: line ${n} of the wake read list has no wake key`)
    out.push(raw)
  }
  return out
}

const readKeysFor = (receipts, recipient) => new Set(receipts.filter((row) => row.agent === recipient).map((row) => row.key))

function wakeTimeOk(wake, nowMs) {
  if (!wake.at) return true
  const t = Date.parse(wake.at)
  return Number.isNaN(t) || t <= nowMs
}

/**
 * Unread wakes for one recipient ("hax" or an agent id) from campaign/team/wakes.jsonl, oldest
 * first. This includes team marks written by this module and the job wakes jobstate writes. Each
 * returned wake carries its `key`, which is what ackWakes takes as an id. A wake is shown once:
 * read receipts hide it after ackWakes.
 */
export function readTeamInbox(root, { agent, now = new Date() } = {}) {
  const at = iso(now)
  const nowMs = Date.parse(at)
  const recipient = recipientOf(root, agent, 'hax')
  const reads = readKeysFor(readReceipts(root), recipient)
  const wakes = readWakes(root).wakes
    .filter((wake) => wakeBelongsTo(root, wake, recipient) && wake.read !== true && !reads.has(wakeKey(wake)) && wakeTimeOk(wake, nowMs))
    .map((wake) => ({ ...wake, key: wakeKey(wake) }))
  return { schema: 'hax.teamInbox/1', agent: recipient, at, count: wakes.length, wakes }
}

function keyList(value, name) {
  if (value === undefined || value === null || value === '') return []
  const list = Array.isArray(value) ? value : [value]
  return list.map((item) => {
    if (typeof item !== 'string' || !item.trim()) throw new Error(`team record: ${name} must be a wake key or a list of wake keys`)
    return item.trim()
  })
}

/**
 * Marks wakes as read for one recipient: pass `ids` (the keys from readTeamInbox) or `event_keys`
 * (or both). Receipts go into campaign/team/wake-reads.jsonl, append-only. A wake already marked
 * is reported in `already` and no second line is written.
 */
export function ackWakes(root, { agent, ids, event_keys, now = new Date() } = {}) {
  const at = iso(now)
  const base = rootOf(root)
  const recipient = recipientOf(root, agent, 'hax')
  const idList = keyList(ids, 'ids')
  const eventList = keyList(event_keys, 'event_keys')
  if (!idList.length && !eventList.length) throw new Error('team record: nothing to mark as read; give ids or event_keys')
  const all = readWakes(root).wakes
  const mine = all.filter((wake) => wakeBelongsTo(root, wake, recipient))
  const wanted = []
  const resolve = (token) => {
    const found = mine.find((wake) => wakeKey(wake) === token || wake.event_key === token)
    if (found) return found
    const other = all.find((wake) => wakeKey(wake) === token || wake.event_key === token)
    if (other) throw new Error(`team record: wake ${JSON.stringify(token)} is addressed to ${other.agent}, not ${recipient}`)
    throw new Error(`team record: no wake ${JSON.stringify(token)} is addressed to ${recipient}`)
  }
  for (const token of [...idList, ...eventList]) {
    const wake = resolve(token)
    if (!wanted.some((item) => wakeKey(item) === wakeKey(wake))) wanted.push(wake)
  }
  const already = []
  const pending = []
  const before = readKeysFor(readReceipts(root), recipient)
  for (const wake of wanted) {
    const key = wakeKey(wake)
    if (before.has(key)) already.push(key)
    else pending.push(wake)
  }
  if (!pending.length) {
    return { said: `Those wakes are already marked as read for ${actorLabel(recipient)}`, agent: recipient, acked: [], already, at, file: WAKE_READS_FILE }
  }
  assertWritableRoot(base, 'a wake read receipt')
  const file = join(base, WAKE_READS_FILE)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const locked = readKeysFor(readReceipts(root), recipient)
    const fresh = []
    const skipped = []
    for (const wake of pending) {
      const key = wakeKey(wake)
      if (locked.has(key) || fresh.includes(key)) { skipped.push(key); continue }
      appendFileSync(file, JSON.stringify({
        schema: WAKE_READ_SCHEMA, at, agent: recipient, key, event_key: wake.event_key ?? null, app_id: wake.app_id ?? null,
      }) + '\n')
      fresh.push(key)
    }
    const said = fresh.length
      ? `Marked ${fresh.length} wake${fresh.length === 1 ? '' : 's'} as read for ${actorLabel(recipient)}`
      : `Those wakes are already marked as read for ${actorLabel(recipient)}`
    return { said, agent: recipient, acked: fresh, already: [...already, ...skipped], at, file: WAKE_READS_FILE }
  })
}

/** Unread wake counts per recipient. Defaults to every saved agent plus Hax. */
export function inboxCounts(root, { agents, now = new Date() } = {}) {
  const at = iso(now)
  const nowMs = Date.parse(at)
  let recipients
  if (agents === undefined || agents === null) {
    const roster = readRoster(root)
    recipients = [...new Set([...roster.agents.map((agent) => agent.id), 'hax'])]
  } else {
    if (!Array.isArray(agents)) throw new Error('team record: agents must be a list of agent ids or "hax"')
    recipients = []
    for (const raw of agents) {
      const id = recipientOf(root, raw, 'hax')
      if (!recipients.includes(id)) recipients.push(id)
    }
  }
  const receipts = readReceipts(root)
  const all = readWakes(root).wakes
  const counts = {}
  for (const recipient of recipients) {
    const reads = readKeysFor(receipts, recipient)
    counts[recipient] = all.filter((wake) => wake.agent === recipient && wake.read !== true && !reads.has(wakeKey(wake)) && wakeTimeOk(wake, nowMs)).length
  }
  return counts
}

/**
 * One plain line for a list of record entries or for a set of inbox counts. Never a secret or a
 * page body: it only uses kinds, counts, the newest short text and who wrote it.
 */
export function plainSummary(value) {
  if (Array.isArray(value)) {
    if (!value.length) return 'The team record has no entries yet.'
    const counts = {}
    for (const entry of value) counts[entry.kind] = (counts[entry.kind] ?? 0) + 1
    const parts = RECORD_KINDS.filter((kind) => counts[kind]).map((kind) => `${counts[kind]} ${kindLabel(kind)}${counts[kind] === 1 ? '' : 's'}`)
    const last = value[value.length - 1]
    const flat = clean(last.text)
    const preview = flat.length > 80 ? `${flat.slice(0, 79).trimEnd()}...` : flat
    return `Team record: ${value.length} ${value.length === 1 ? 'entry' : 'entries'} (${parts.join(', ')}). Latest: ${preview} (by ${actorLabel(last.by)}).`
  }
  if (isPlain(value)) {
    const rows = Object.entries(value)
    if (!rows.length || rows.some(([, count]) => !Number.isInteger(count) || count < 0)) {
      throw new Error('team record: plainSummary needs a list of entries or a set of inbox counts')
    }
    const unread = rows.filter(([, count]) => count > 0)
    if (!unread.length) return 'Team inbox: no unread wakes.'
    return `Team inbox: ${unread.map(([who, count]) => `${actorLabel(who)} ${count} unread`).join(', ')}.`
  }
  throw new Error('team record: plainSummary needs a list of entries or a set of inbox counts')
}

// ----- adding an entry and its wakes -----

function freshId(at, taken) {
  const stamp = at.replace(/[^0-9]/g, '').slice(0, 14)
  for (let i = 0; i < 20; i++) {
    const id = `tr-${stamp}-${randomBytes(3).toString('hex')}`
    if (!taken.has(id)) return id
  }
  throw new Error('team record: could not make a fresh record id; try again')
}

function wakeWho(wakes) {
  return wakes.map((wake) => actorLabel(wake.agent)).join(', ')
}

/**
 * Appends one entry to the team record and wakes every marked active agent plus Hax once. The
 * person, Hax or an active or paused agent may write. A mark must name an active agent or Hax.
 * Options: now, dryRun. With dryRun the entry is checked and shown but nothing is written.
 */
export function addRecord(root, input = {}, { now = new Date(), dryRun = false } = {}) {
  const at = iso(now)
  const base = rootOf(root)
  if (!isPlain(input)) throw new Error('team record: the entry must be an object with kind, text and by')
  const unknown = Object.keys(input).filter((key) => !INPUT_FIELDS.includes(key))
  if (unknown.length) {
    const secretField = unknown.find((key) => secretLikeKey(key))
    if (secretField) throw new Error(`team record: the field ${JSON.stringify(secretField)} looks like a secret; secrets stay out of the team record`)
    throw new Error(`team record: unknown field${unknown.length === 1 ? '' : 's'} ${unknown.join(', ')}; allowed fields are kind, text, by, about, marks, data and reply_to`)
  }
  const kind = kindOf(input.kind)
  const by = byOf(root, input.by)
  const text = textOf(input.text)
  const marks = marksOf(root, input.marks)
  const about = aboutOf(input.about)
  const data = dataOf(input.data)
  const existing = readRecordEntries(root)
  const replyTo = replyToOf(input.reply_to, existing)
  const recipients = [...marks, ...(marks.includes('hax') ? [] : ['hax'])]
  const assemble = (id) => {
    const entry = { schema: RECORD_SCHEMA, id, at, kind, by, text, marks }
    if (about) entry.about = about
    if (data) entry.data = data
    if (replyTo) entry.reply_to = replyTo
    return { entry, wakes: recipients.map((recipient) => makeWake(entry, recipient)) }
  }
  if (dryRun) {
    const shown = assemble(freshId(at, new Set(existing.map((entry) => entry.id))))
    return {
      said: `Dry run: would add a ${kindLabel(kind)} to the team record and wake ${wakeWho(shown.wakes)}`,
      entry: shown.entry, wakes: shown.wakes, file: RECORD_FILE, wake_file: WAKE_FILE, dry_run: true,
    }
  }
  assertWritableRoot(base, 'a team record change')
  const recordFile = join(base, RECORD_FILE)
  const wakeFile = join(base, WAKE_FILE)
  mkdirSync(dirname(recordFile), { recursive: true })
  let built = null
  withLock(recordFile, () => {
    const taken = new Set(readRecordEntries(root).map((entry) => entry.id))
    built = assemble(freshId(at, taken))
    appendFileSync(recordFile, JSON.stringify(built.entry) + '\n')
  })
  const wakes = appendWakes(root, wakeFile, built.wakes)
  return {
    said: `Added a ${kindLabel(kind)} to the team record; woke ${wakeWho(wakes)}`,
    entry: built.entry, wakes, file: RECORD_FILE, wake_file: WAKE_FILE,
  }
}
