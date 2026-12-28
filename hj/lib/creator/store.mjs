// Plan 053b slices 6 and 7: the records Hax keeps while it tries a change and watches it. They live under the app
// home's own `creator/` folder, never inside a person's folder. The logs are append-only: every record is one line of
// JSON, an event is never changed once written, and the state is worked out by reading the lines in order.
//
// No message text and no secret may be kept here. Every event is checked before it is written: fields named like a
// message, an email or a secret are refused, every word is short and free of control characters, and obvious keys and
// passwords are refused. The caller keeps chat text and page text out of these records; this is the second lock.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'
import { withLock } from '../lock.mjs'

export const CREATOR_DIR = 'creator'
export const EVENTS_FILE = 'events.jsonl'
export const SPEND_FILE = 'spend.jsonl'
export const CREATOR_SCHEMA = 'haxjobs.creator/1'
export const EVENT_SCHEMA = 'haxjobs.creator.event/1'

const FORBIDDEN_KEYS = new Set([
  'text', 'message', 'messages', 'content', 'body', 'email', 'password', 'passwd', 'secret', 'secrets',
  'token', 'tokens', 'api_key', 'apikey', 'authorization', 'cookie', 'cookies',
])
const SECRET_PATTERNS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:sk-(?:proj-|ant-)?|gh[pousr]_|github_pat_|xox[baprs]-)[A-Za-z0-9_-]{12,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret)\s*[:=]\s*['"]?[A-Za-z0-9_\-./+]{12,}/i,
  /\bpassword\s*[:=]\s*['"]?[A-Za-z0-9_\-./+!@#$%^&*]{6,}/i,
]
const MAX_STRING = 1000
const MAX_ARRAY = 200
const MAX_KEYS = 200
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/

const bad = (message) => { throw new Error(`creator: ${message}`) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)

/** Whether a word looks like a key or a password. Records hold neither. */
export function holdsSecret(value) {
  const text = String(value ?? '')
  return SECRET_PATTERNS.some((re) => re.test(text))
}

/** Checks any value that is about to be kept: plain JSON only, short words, no message fields, no secrets. */
export function assertSafe(value, { where = 'record', depth = 0 } = {}) {
  if (depth > 16) bad(`${where} is nested too deeply`)
  if (value === null || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) bad(`${where} holds a number that is not finite`)
    return value
  }
  if (typeof value === 'string') {
    if (/[\u0000-\u001f\u007f]/.test(value)) bad(`${where} holds control characters or a line break`)
    if (value.length > MAX_STRING) bad(`${where} holds a string longer than ${MAX_STRING} characters; records hold short facts, never message text`)
    if (holdsSecret(value)) bad(`${where} looks like it holds a secret, and secrets are never kept in creator records`)
    return value
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY) bad(`${where} holds more than ${MAX_ARRAY} items`)
    value.forEach((item, n) => assertSafe(item, { where: `${where}[${n}]`, depth: depth + 1 }))
    return value
  }
  if (isPlain(value)) {
    const keys = Object.keys(value)
    if (keys.length > MAX_KEYS) bad(`${where} holds more than ${MAX_KEYS} fields`)
    for (const key of keys) {
      if (key.length > 80 || /[\u0000-\u001f\u007f]/.test(key)) bad(`${where} has a field name that cannot be kept`)
      if (FORBIDDEN_KEYS.has(key.toLowerCase())) bad(`${where} has a "${key}" field; message text, email addresses and secrets are never kept in creator records`)
      assertSafe(value[key], { where: `${where}.${key}`, depth: depth + 1 })
    }
    return value
  }
  return bad(`${where} holds a value that is not plain JSON`)
}

/** A short, tidy description. New lines become spaces; edges are trimmed; secrets and overlong text are refused. */
export function cleanText(value, { field = 'text', max = 240, allowEmpty = false } = {}) {
  if (typeof value !== 'string') bad(`${field} must be words`)
  const text = value.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text && !allowEmpty) bad(`${field} must not be empty`)
  if (text.length > max) bad(`${field} must be at most ${max} characters`)
  if (holdsSecret(text)) bad(`${field} looks like it holds a secret, and secrets are never kept in creator records`)
  return text
}

/** A short identifier: lower-case letters, digits, dots, dashes and underscores. */
export function cleanSlug(value, field = 'id', max = 64) {
  if (typeof value !== 'string' || !value.trim()) bad(`${field} must be a short identifier`)
  const text = value.trim()
  if (text.length > max || !/^[a-z0-9][a-z0-9._-]*$/.test(text)) bad(`${field} must be lower-case letters, digits, dots, dashes or underscores, at most ${max} characters`)
  return text
}

/** A whole number between limits. */
export function cleanInt(value, { field = 'number', min = 0, max = 1_000_000_000 } = {}) {
  if (!Number.isInteger(value) || value < min || value > max) bad(`${field} must be a whole number from ${min} to ${max}`)
  return value
}

/** A finite number, never below zero, kept to four decimal places. */
export function cleanAmount(value, field = 'amount') {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) bad(`${field} must be a number that is nought or more`)
  return Math.round(value * 10_000) / 10_000
}

/** A hash of a change's diff, as lower-case hex. */
export function cleanHash(value, field = 'diff_hash') {
  if (typeof value !== 'string' || !/^[a-f0-9]{16,128}$/.test(value)) bad(`${field} must be a hash of at least 16 lower-case hex characters`)
  return value
}

/** A SHA-256 hash of the words of a diff. The diff itself is never kept. */
export function diffHash(diff) {
  if (typeof diff !== 'string') bad('a diff must be words to hash')
  return createHash('sha256').update(diff).digest('hex')
}

/** An ISO time: a Date, or words that parse as a time. */
export function isoOf(value, field = 'at') {
  const time = value instanceof Date ? value.getTime() : typeof value === 'string' ? Date.parse(value) : NaN
  if (!Number.isFinite(time)) bad(`${field} must be a time`)
  return new Date(time).toISOString()
}

export const nowIso = (now = new Date()) => isoOf(now, 'now')

/** An error message safe to keep: one short line, with paths taken out. */
export function cleanError(error, max = 300) {
  return String(error?.message ?? error ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/(^|\s)(~|\.{0,2})?\/\S+/g, '$1<path>').slice(0, max)
}

/** The creator folder in an app home, checked to be outside any person's workspace. */
export function creatorDir(appHome) {
  if (typeof appHome !== 'string' || !appHome.trim()) bad('an app home folder is needed for the creator records')
  const home = resolve(appHome)
  if (existsSync(join(home, 'hax.person.json'))) bad(`${home} is a person's folder, so its creator records would sit inside the person's workspace; use the app home folder instead`)
  return join(home, CREATOR_DIR)
}

/**
 * The creator records for one app home: { appHome, dir, events, spend, personRoot }. `personRoot` is checked, when
 * given, so the records can never land inside that person's folder.
 */
export function openStore(appHome, { personRoot = null } = {}) {
  const dir = creatorDir(appHome)
  const home = resolve(appHome)
  if (personRoot !== null && personRoot !== undefined) {
    if (typeof personRoot !== 'string' || !personRoot.trim()) bad('personRoot must be a folder path')
    const person = resolve(personRoot)
    if (dir === person || dir.startsWith(`${person}${sep}`) || person.startsWith(`${dir}${sep}`)) {
      bad(`the creator records folder ${dir} must stay outside the person's workspace ${person}`)
    }
  }
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  return Object.freeze({
    schema: CREATOR_SCHEMA,
    appHome: home,
    dir,
    events: join(dir, EVENTS_FILE),
    spend: join(dir, SPEND_FILE),
    personRoot: personRoot ? resolve(personRoot) : null,
  })
}

/** A store object, or an app home path to open one for. */
export function resolveStore(store, appHome = null) {
  if (store && typeof store === 'object' && typeof store.dir === 'string') {
    if (appHome && resolve(store.appHome) !== resolve(appHome)) bad('the store belongs to another app home')
    return store
  }
  return openStore(store ?? appHome)
}

/** Reads JSON lines, refusing a line that cannot be read or has the wrong shape. A damaged record is never skipped. */
export function readJsonLines(file, { label = 'record', schema = null } = {}) {
  if (!existsSync(file)) return []
  const out = []
  const lines = readFileSync(file, 'utf8').split(/\r?\n/)
  for (let n = 0; n < lines.length; n += 1) {
    const line = lines[n]
    if (!line.trim()) continue
    let record
    try { record = JSON.parse(line) } catch { bad(`${label} at ${file} line ${n + 1} is not valid JSON; refusing to guess what it said`) }
    if (!isPlain(record)) bad(`${label} at ${file} line ${n + 1} is not a JSON object`)
    if (schema && record.schema !== schema) bad(`${label} at ${file} line ${n + 1} has the wrong shape "${String(record.schema ?? '')}"`)
    out.push(record)
  }
  return out
}

/** Appends one JSON line. The caller holds the lock when it needs to read and write as one step. */
export function appendLine(file, record) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const exists = existsSync(file)
  const text = exists ? readFileSync(file, 'utf8') : ''
  appendFileSync(file, `${text && !text.endsWith('\n') ? '\n' : ''}${JSON.stringify(record)}\n`, 'utf8')
}

/** One checked event, ready to append. */
export function prepareEvent(event, { now = new Date() } = {}) {
  if (!isPlain(event)) bad('an event must be a plain object')
  if (typeof event.type !== 'string' || !/^[a-z][a-z0-9_]*$/.test(event.type)) bad('an event needs a type made of lower-case letters and underscores')
  const prepared = { schema: EVENT_SCHEMA, at: event.at === undefined ? nowIso(now) : isoOf(event.at, 'event time'), ...event }
  prepared.schema = EVENT_SCHEMA
  assertSafe(prepared, { where: `event ${prepared.type}` })
  return prepared
}

/** Every creator event, oldest first. */
export function readEvents(store) {
  const opened = resolveStore(store)
  return readJsonLines(opened.events, { label: 'creator event log', schema: EVENT_SCHEMA })
}

/** Reads the event log and appends under one lock, so two writers cannot both pass the same state check. */
export function transactEvents(store, fn, { now = new Date() } = {}) {
  const opened = resolveStore(store)
  mkdirSync(opened.dir, { recursive: true, mode: 0o700 })
  return withLock(opened.events, () => {
    const events = readJsonLines(opened.events, { label: 'creator event log', schema: EVENT_SCHEMA })
    return fn({
      events,
      append: (event) => {
        const prepared = prepareEvent(event, { now })
        appendLine(opened.events, prepared)
        return prepared
      },
    })
  })
}

/** Appends one checked event. */
export function appendEvent(store, event, { now = new Date() } = {}) {
  return transactEvents(store, ({ append }) => append(event), { now })
}
