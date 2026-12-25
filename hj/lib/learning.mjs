// Plan 042 S10: learning records. One record per line in campaign/learning/events.jsonl
// inside the person folder. A record says what happened on a site or form, or what a run
// used, so later checks can use real evidence. Lines are only added, never changed, and
// every write holds the file lock. Secrets never go in: passwords, one-time codes,
// cookies, tokens, page text and credential masks are refused or dropped before writing.
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

/** The strategies a job is on, read straight from its saved record. */
function readJobStrategies(root, appId) {
  if (!/^[a-z0-9-]+$/.test(String(appId))) return []
  try { return JSON.parse(readFileSync(join(paths(root).root, 'campaign', 'jobs', `${appId}.json`), 'utf8')).strategies.map((s) => ({ strategy: s.id, version: s.version })) } catch { return [] }
}

export const LEARNING_SCHEMA = 'hax.learning/1'
export const LEARNING_FILE = 'campaign/learning/events.jsonl'
export const KINDS = Object.freeze([
  'form_seen',
  'fill_result',
  'approval',
  'refusal',
  'correction',
  'outcome',
  'submission',
  'send',
  'run_usage',
  'first_run',
])
export const FIRST_MONTH_DAYS = 30
export const DEFAULT_RUN_SITE = 'haxjobs'
export const READINESS_DEFAULTS = Object.freeze({
  min_successful_fills: 2,
  min_successful_submissions: 1,
  recent_fill_window: 5,
  recent_days: 30,
})

const DAY_MS = 24 * 60 * 60 * 1000
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const SITE = /^[a-z0-9][a-z0-9._:-]{0,99}$/
const OUTCOME = /^[a-z][a-z0-9_-]{0,39}$/
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/
const CONTROL = /[\u0000-\u001f\u007f]/
const CRED_MASK = /\{\{\s*cred\b/i

// Words that mark a key as something secret. These are never written to a learning record.
// input_tokens and output_tokens are counts, not secret tokens, so they stay allowed.
const SAFE_TOKEN_COUNT_KEYS = new Set(['input_tokens', 'output_tokens'])
const SECRET_WORDS = new Set([
  'password', 'passwd', 'passcode', 'passphrase', 'pass', 'secret', 'token', 'tokens',
  'authorization', 'authorisation', 'auth', 'cookie', 'cookies', 'credential',
  'credentials', 'cred', 'creds', 'otp', 'code', 'pin', 'cvv', 'session',
])

// Form field labels that look like secrets are dropped from history. A label such as
// "Postal code" is not a secret, so a bare "code" is not in this list.
const SECRET_LABEL = /(password|passwd|passcode|passphrase|secret|token|authori[sz]ation|cookie|credential|\botp\b|\bcvv\b|\bpin\b|one[ -]?time|verification code|security code|access code|auth code|login code|sms code|email code)/i

const COMMON_KEYS = new Set(['schema', 'at', 'kind', 'site', 'form', 'type', 'app_id', 'summary', 'agent_id', 'note'])
const EXTRA_KEYS = Object.freeze({
  form_seen: ['fields', 'field_count'],
  fill_result: ['ok', 'mismatches', 'mismatch_fields'],
  approval: ['action'],
  refusal: ['by', 'action', 'reason'],
  correction: ['field', 'reason'],
  outcome: ['outcome', 'ok'],
  submission: ['ok'],
  send: ['ok'],
  run_usage: ['run_id', 'input_tokens', 'output_tokens', 'ms', 'outcome', 'labels'],
  first_run: [],
})

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const isoNoMs = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z')
const countOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** A Date or UTC time string as a Date, or null when it is not a valid time. */
function toDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'string' && ISO_TIME.test(value)) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }
  return null
}

/** Split a key into plain words so one_time_code, oneTimeCode and code all look the same. */
function keyParts(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
}

function isSecretKey(key) {
  if (SAFE_TOKEN_COUNT_KEYS.has(key)) return false
  return keyParts(key).some((part) => SECRET_WORDS.has(part))
}

/** The path of the first secret-looking key in a value, or null. */
function findSecretKey(value, where = '') {
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findSecretKey(value[i], `${where}[${i + 1}]`)
      if (found) return found
    }
    return null
  }
  if (!isPlainObject(value)) return null
  for (const [key, child] of Object.entries(value)) {
    const path = where ? `${where}.${key}` : key
    if (isSecretKey(key)) return path
    const found = findSecretKey(child, path)
    if (found) return found
  }
  return null
}

/** The path of the first text that looks like a credential mask, or null. */
function findCredMask(value, where = '') {
  if (typeof value === 'string') return CRED_MASK.test(value) ? (where || 'text') : null
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      const found = findCredMask(value[i], `${where}[${i + 1}]`)
      if (found) return found
    }
    return null
  }
  if (!isPlainObject(value)) return null
  for (const [key, child] of Object.entries(value)) {
    const path = where ? `${where}.${key}` : key
    const found = findCredMask(child, path)
    if (found) return found
  }
  return null
}

/** Read a short plain text value, tidy its spaces and keep it to max characters. */
function readPlain(value, name, max, errors, { required = false, missing = null } = {}) {
  if (value === undefined || value === null) {
    if (required) errors.push(missing ?? `${name} is required`)
    return undefined
  }
  if (typeof value !== 'string') {
    errors.push(`${name} must be plain text`)
    return undefined
  }
  const text = value.replace(/\s+/g, ' ').trim()
  if (!text) {
    errors.push(`${name} must not be empty`)
    return undefined
  }
  if (CONTROL.test(text)) {
    errors.push(`${name} must not hold control characters`)
    return undefined
  }
  if (text.length > max) {
    errors.push(`${name} is too long; keep it to ${max} characters or fewer`)
    return undefined
  }
  return text
}

/** Read a list of short field labels. Secret-looking labels are dropped, never stored. */
function readLabelList(value, name, maxItems, maxLen, errors) {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) {
    errors.push(`${name} must be a list of short labels`)
    return undefined
  }
  if (value.length > maxItems) {
    errors.push(`${name} has too many labels; keep it to ${maxItems} or fewer`)
    return undefined
  }
  const out = []
  for (let i = 0; i < value.length; i += 1) {
    const label = readPlain(value[i], `${name}[${i + 1}]`, maxLen, errors)
    if (label === undefined) continue
    if (SECRET_LABEL.test(label)) continue
    if (!out.includes(label)) out.push(label)
  }
  return out
}

function readCount(value, name, errors) {
  if (!Number.isInteger(value) || value < 0) {
    errors.push(`${name} must be a whole number from 0 up`)
    return undefined
  }
  return value
}

function readTokens(value, name, errors) {
  if (value === undefined || value === null) return null
  if (!Number.isInteger(value) || value < 0) {
    errors.push(`${name} must be a whole number from 0 up, or left out when unknown`)
    return undefined
  }
  return value
}

function readOutcome(value, errors, missing) {
  if (value === undefined || value === null) {
    errors.push(missing)
    return undefined
  }
  if (typeof value !== 'string') {
    errors.push('outcome must be a short lower-case word, like success, offer or budget_stop')
    return undefined
  }
  const word = value.trim().toLowerCase()
  if (!OUTCOME.test(word)) {
    errors.push('outcome must be a short lower-case word, like success, offer or budget_stop')
    return undefined
  }
  return word
}

function readRunId(value, errors) {
  if (value === undefined || value === null) {
    errors.push('run_usage needs run_id: the run id')
    return undefined
  }
  if (typeof value !== 'string' || !RUN_ID.test(value.trim())) {
    errors.push('run_id must be a short id without spaces, like run-2026-12-20-01')
    return undefined
  }
  return value.trim()
}

function readSite(value, errors) {
  if (typeof value !== 'string' || !value.trim()) {
    errors.push('site is required: the host or platform name')
    return undefined
  }
  const site = value.trim().toLowerCase()
  if (!SITE.test(site)) {
    errors.push('site must be a short host or platform name, like jobs.example.com or linkedin.com')
    return undefined
  }
  return site
}

/** The learning file for a person folder, whether or not it exists yet. */
export function learningFile(root) {
  return join(paths(root).root, ...LEARNING_FILE.split('/'))
}

/**
 * Check a record and build the exact line that would be stored. Never throws and never
 * writes. Returns { ok, errors, record }. A secret-looking field or credential mask is
 * refused outright. Unknown fields are refused so page text or cookies cannot slip in.
 */
export function validateRecord(input, { now = new Date() } = {}) {
  if (!isPlainObject(input)) return { ok: false, errors: ['a learning record must be a plain object'], record: null }

  const secretAt = findSecretKey(input)
  if (secretAt) {
    return {
      ok: false,
      errors: [`secret-looking field "${secretAt}" is not stored; keep passwords, one-time codes, tokens, cookies and other secrets out of learning records`],
      record: null,
    }
  }
  const maskAt = findCredMask(input)
  if (maskAt) {
    return {
      ok: false,
      errors: [`text at "${maskAt}" looks like a credential mask; secret values are never stored in learning records`],
      record: null,
    }
  }

  const errors = []
  const baseNow = toDate(now)
  if (!baseNow) errors.push('now must be a valid time')

  const kind = typeof input.kind === 'string' && KINDS.includes(input.kind) ? input.kind : null
  if (!kind) errors.push(`kind must be one of ${KINDS.join(', ')}`)

  if (kind) {
    const allowed = new Set([...COMMON_KEYS, ...EXTRA_KEYS[kind]])
    for (const key of Object.keys(input)) {
      if (!allowed.has(key)) errors.push(`field "${key}" is not allowed in ${kind} records`)
    }
  }

  if (input.schema !== undefined && input.schema !== LEARNING_SCHEMA) {
    errors.push(`schema must be "${LEARNING_SCHEMA}"`)
  }

  let at
  if (input.at === undefined || input.at === null) {
    at = isoNoMs(baseNow ?? new Date())
  } else {
    const date = toDate(input.at)
    if (!date) errors.push('at must be a UTC time like 2026-12-20T12:00:00Z')
    else at = isoNoMs(date)
  }

  const site = readSite(input.site, errors)
  const form = readPlain(input.form, 'form', 80, errors)
  const type = readPlain(input.type, 'type', 80, errors)
  const summary = readPlain(input.summary, 'summary', 400, errors, {
    required: true,
    missing: 'summary is required: a short plain line about what happened',
  })
  const note = readPlain(input.note, 'note', 400, errors)
  const agentId = readPlain(input.agent_id, 'agent_id', 60, errors)

  let appId
  if (input.app_id !== undefined && input.app_id !== null) {
    if (typeof input.app_id !== 'string' || !APP_ID.test(input.app_id.trim())) {
      errors.push('app_id must look like YYYY-MM-DD-company-role (lower case, hyphens)')
    } else {
      appId = input.app_id.trim()
    }
  }

  const extra = {}

  if (kind === 'form_seen') {
    const fields = readLabelList(input.fields, 'fields', 100, 80, errors)
    if (fields && fields.length) extra.fields = fields
    if (input.field_count !== undefined && input.field_count !== null) {
      const count = readCount(input.field_count, 'field_count', errors)
      if (count !== undefined) extra.field_count = count
    } else if (fields !== undefined) {
      extra.field_count = fields.length
    }
  }

  if (kind === 'fill_result') {
    if (typeof input.ok !== 'boolean') errors.push('fill_result needs ok: true or false (did the fill go cleanly?)')
    else extra.ok = input.ok
    const mismatchFields = readLabelList(input.mismatch_fields, 'mismatch_fields', 50, 80, errors)
    let mismatches
    if (input.mismatches !== undefined && input.mismatches !== null) {
      mismatches = readCount(input.mismatches, 'mismatches', errors)
    } else {
      mismatches = mismatchFields ? mismatchFields.length : 0
    }
    if (mismatches !== undefined) extra.mismatches = mismatches
    if (mismatchFields && mismatchFields.length) extra.mismatch_fields = mismatchFields
  }

  if (kind === 'approval') {
    const action = readPlain(input.action, 'action', 60, errors)
    if (action !== undefined) extra.action = action
  }

  if (kind === 'refusal') {
    if (input.by !== undefined && input.by !== null) {
      const by = typeof input.by === 'string' ? input.by.trim().toLowerCase() : ''
      if (!['owner', 'site', 'other'].includes(by)) errors.push('by must be owner, site or other')
      else extra.by = by
    }
    const action = readPlain(input.action, 'action', 60, errors)
    if (action !== undefined) extra.action = action
    const reason = readPlain(input.reason, 'reason', 300, errors)
    if (reason !== undefined) extra.reason = reason
  }

  if (kind === 'correction') {
    let field = readPlain(input.field, 'field', 80, errors)
    if (field !== undefined && SECRET_LABEL.test(field)) field = undefined
    if (field !== undefined) extra.field = field
    const reason = readPlain(input.reason, 'reason', 300, errors)
    if (reason !== undefined) extra.reason = reason
  }

  if (kind === 'outcome') {
    const outcome = readOutcome(input.outcome, errors, 'outcome needs a short word like success, offer, rejection or no_response')
    if (outcome !== undefined) extra.outcome = outcome
    if (typeof input.ok !== 'boolean') errors.push('outcome needs ok: true or false (did it go well?)')
    else extra.ok = input.ok
  }

  if (kind === 'submission' || kind === 'send') {
    let ok = true
    if (input.ok !== undefined && input.ok !== null) {
      if (typeof input.ok !== 'boolean') errors.push(`${kind} ok must be true or false`)
      else ok = input.ok
    }
    extra.ok = ok
  }

  if (kind === 'run_usage') {
    const runId = readRunId(input.run_id, errors)
    if (runId !== undefined) extra.run_id = runId
    if (input.agent_id === undefined || input.agent_id === null) errors.push('run_usage needs agent_id: which agent ran')
    if (input.note === undefined || input.note === null) errors.push('run_usage needs a plain note about the run')
    if (typeof input.ms !== 'number' || !Number.isFinite(input.ms) || input.ms < 0) {
      errors.push('run_usage needs ms: the time taken in milliseconds, a number from 0 up')
    } else {
      extra.ms = input.ms
    }
    const outcome = readOutcome(input.outcome, errors, 'run_usage needs outcome, like ok or budget_stop')
    if (outcome !== undefined) extra.outcome = outcome
    const inputTokens = readTokens(input.input_tokens, 'input_tokens', errors)
    const outputTokens = readTokens(input.output_tokens, 'output_tokens', errors)
    extra.input_tokens = inputTokens === undefined ? null : inputTokens
    extra.output_tokens = outputTokens === undefined ? null : outputTokens
    // Plan 048: which strategy asked for the run, when one did.
    if (input.labels !== undefined) {
      if (!Array.isArray(input.labels) || input.labels.some((l) => typeof l?.strategy !== 'string' || !Number.isInteger(l.version))) errors.push('run_usage labels name a strategy and its version')
      else extra.labels = input.labels.map((l) => ({ strategy: l.strategy, version: l.version }))
    }
  }

  if (errors.length) return { ok: false, errors, record: null }

  const record = { schema: LEARNING_SCHEMA, at, kind, site }
  if (form !== undefined) record.form = form
  if (type !== undefined) record.type = type
  if (appId !== undefined) record.app_id = appId
  if (agentId !== undefined) record.agent_id = agentId
  record.summary = summary
  if (note !== undefined) record.note = note
  Object.assign(record, extra)
  return { ok: true, errors: [], record }
}

function refusal(errors) {
  return new Error(`learning: record refused, nothing written: ${errors.join('; ')}`)
}

function endsWithNewline(file) {
  const size = existsSync(file) ? statSync(file).size : 0
  if (size === 0) return true
  const fd = openSync(file, 'r')
  try {
    const byte = Buffer.alloc(1)
    readSync(fd, byte, 0, 1, size - 1)
    return byte[0] === 0x0a
  } finally {
    closeSync(fd)
  }
}

function appendLine(file, record) {
  const prefix = endsWithNewline(file) ? '' : '\n'
  appendFileSync(file, `${prefix}${JSON.stringify(record)}\n`, 'utf8')
}

function checkStoredRecord(raw) {
  if (!isPlainObject(raw)) return { ok: false, errors: ['a line must hold one plain object'] }
  if (raw.schema !== LEARNING_SCHEMA) return { ok: false, errors: [`schema must be "${LEARNING_SCHEMA}"`] }
  if (raw.at === undefined || raw.at === null) return { ok: false, errors: ['at is required'] }
  return validateRecord(raw, { now: new Date(0) })
}

function readFileRecords(file) {
  if (!existsSync(file)) return { path: file, exists: false, records: [], errors: [] }
  let text
  try {
    text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '')
  } catch (err) {
    return { path: file, exists: true, records: [], errors: [{ line: 0, error: `the file could not be read: ${err.message}` }] }
  }
  const records = []
  const errors = []
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim()
    if (!line) continue
    let raw
    try {
      raw = JSON.parse(line)
    } catch {
      errors.push({ line: i + 1, error: 'not valid JSON' })
      continue
    }
    const checked = checkStoredRecord(raw)
    if (!checked.ok) {
      errors.push({ line: i + 1, error: checked.errors.join('; ') })
      continue
    }
    records.push(raw)
  }
  return { path: file, exists: true, records, errors }
}

/** Read every checked learning record, in file order. A bad line is reported and skipped. */
export function readRecords(root) {
  return readFileRecords(learningFile(root))
}

/**
 * Add one record to the learning file. The record is checked first; bad input writes
 * nothing. One line is added under the file lock and old lines are never changed.
 * With dryRun the record is checked and returned but nothing is written.
 */
export function appendRecord(root, input, { now = new Date(), dryRun = false, lockTimeoutMs } = {}) {
  const file = learningFile(root)
  const checked = validateRecord(input, { now })
  if (!checked.ok) throw refusal(checked.errors)
  if (dryRun) return checked.record
  mkdirSync(dirname(file), { recursive: true })
  const lockOptions = lockTimeoutMs === undefined ? {} : { timeoutMs: lockTimeoutMs }
  return withLock(file, () => {
    appendLine(file, checked.record)
    return checked.record
  }, lockOptions)
}

function earliestFirstRun(records) {
  let first = null
  for (const record of records) {
    if (record.kind !== 'first_run') continue
    if (!first || record.at < first.at) first = record
  }
  return first
}

/**
 * Record the first agent run once. If a first_run record is already there, it is
 * returned and no second line is added. The default site is haxjobs, the platform.
 */
export function recordFirstRun(root, { at, agentId, agent_id, site = DEFAULT_RUN_SITE, summary, now = new Date(), lockTimeoutMs } = {}) {
  const agent = agentId ?? agent_id
  const input = {
    kind: 'first_run',
    site,
    summary: summary ?? (agent ? `First run recorded for ${agent}.` : 'First run recorded.'),
  }
  if (at !== undefined && at !== null) input.at = at
  if (agent !== undefined && agent !== null) input.agent_id = agent
  const checked = validateRecord(input, { now })
  if (!checked.ok) throw refusal(checked.errors)
  const file = learningFile(root)
  mkdirSync(dirname(file), { recursive: true })
  const lockOptions = lockTimeoutMs === undefined ? {} : { timeoutMs: lockTimeoutMs }
  return withLock(file, () => {
    const existing = earliestFirstRun(readFileRecords(file).records)
    if (existing) return existing
    appendLine(file, checked.record)
    return checked.record
  }, lockOptions)
}

/** Record one run's tokens, time and outcome, with a plain note. */
export function recordRunUsage(root, {
  at,
  runId,
  run_id,
  agentId,
  agent_id,
  inputTokens,
  input_tokens,
  outputTokens,
  output_tokens,
  ms,
  outcome,
  note,
  summary,
  site = DEFAULT_RUN_SITE,
  form,
  type,
  app_id,
  now = new Date(),
  dryRun = false,
  lockTimeoutMs,
} = {}) {
  const run = runId ?? run_id
  const agent = agentId ?? agent_id
  const input = inputTokens ?? input_tokens
  const output = outputTokens ?? output_tokens
  const plainNote = note ?? summary
  const inputRecord = {
    kind: 'run_usage',
    site,
    summary: summary ?? plainNote,
    note: plainNote,
    run_id: run,
    agent_id: agent,
    input_tokens: input,
    output_tokens: output,
    ms,
    outcome,
  }
  // The job's strategies say who the run was for.
  const labels = app_id ? readJobStrategies(root, app_id) : []
  if (labels.length) inputRecord.labels = labels
  if (at !== undefined && at !== null) inputRecord.at = at
  if (form !== undefined && form !== null) inputRecord.form = form
  if (type !== undefined && type !== null) inputRecord.type = type
  if (app_id !== undefined && app_id !== null) inputRecord.app_id = app_id
  return appendRecord(root, inputRecord, { now, dryRun, lockTimeoutMs })
}

/** Turn the options into one site/form/type filter, or throw a plain error. */
function queryFilter(site, form, type, fn) {
  if (typeof site !== 'string' || !site.trim()) {
    throw new Error(`learning: ${fn} needs a site: the host or platform to look at`)
  }
  const wantedSite = site.trim().toLowerCase()
  if (!SITE.test(wantedSite)) {
    throw new Error('learning: site must be a short host or platform name, like jobs.example.com or linkedin.com')
  }
  const readOptional = (value, name) => {
    if (value === null || value === undefined) return null
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`learning: ${fn} ${name} must be plain text or left out`)
    }
    return value.trim()
  }
  return { site: wantedSite, form: readOptional(form, 'form'), type: readOptional(type, 'type') }
}

const sameText = (a, b) => typeof a === 'string' && typeof b === 'string' && a.trim().toLowerCase() === b.trim().toLowerCase()

function matchesFilter(record, filter) {
  if (record.site !== filter.site) return false
  if (filter.form !== null && !sameText(record.form, filter.form)) return false
  if (filter.type !== null && !sameText(record.type, filter.type)) return false
  return true
}

function emptyCounts() {
  return Object.fromEntries(KINDS.map((kind) => [kind, 0]))
}

function buildHistory(records, filter) {
  const counts = emptyCounts()
  const lastDates = Object.fromEntries(KINDS.map((kind) => [kind, null]))
  const fields = new Set()
  const forms = new Set()
  const agents = new Set()
  let firstSeen = null
  let lastAt = null
  let total = 0
  let fills = 0
  let cleanFills = 0
  let failedFills = 0
  let mismatches = 0
  let fillsWithMismatches = 0
  let successfulOutcomes = 0
  let successfulSubmissions = 0
  let successfulSends = 0

  for (const record of records) {
    if (!matchesFilter(record, filter)) continue
    total += 1
    counts[record.kind] += 1
    if (!lastDates[record.kind] || record.at > lastDates[record.kind]) lastDates[record.kind] = record.at
    if (!firstSeen || record.at < firstSeen) firstSeen = record.at
    if (!lastAt || record.at > lastAt) lastAt = record.at
    if (record.form) forms.add(record.form)
    if (record.agent_id) agents.add(record.agent_id)
    if (record.kind === 'form_seen') {
      for (const label of record.fields ?? []) fields.add(label)
    }
    if (record.kind === 'fill_result') {
      fills += 1
      const mm = Number.isInteger(record.mismatches) ? record.mismatches : 0
      mismatches += mm
      if (mm > 0) fillsWithMismatches += 1
      if (record.ok === true) {
        if (mm === 0) cleanFills += 1
      } else {
        failedFills += 1
      }
    }
    if (record.kind === 'outcome' && record.ok === true) successfulOutcomes += 1
    if (record.kind === 'submission' && record.ok !== false) successfulSubmissions += 1
    if (record.kind === 'send' && record.ok !== false) successfulSends += 1
  }

  return {
    site: filter.site,
    form: filter.form,
    type: filter.type,
    total,
    counts,
    forms: [...forms].sort(),
    fields: [...fields].sort(),
    agents: [...agents].sort(),
    fills,
    clean_fills: cleanFills,
    failed_fills: failedFills,
    mismatches,
    fills_with_mismatches: fillsWithMismatches,
    corrections: counts.correction,
    approvals: counts.approval,
    refusals: counts.refusal,
    outcomes: counts.outcome,
    successful_outcomes: successfulOutcomes,
    submissions: counts.submission,
    successful_submissions: successfulSubmissions,
    sends: counts.send,
    successful_sends: successfulSends,
    runs: counts.run_usage,
    first_seen_at: firstSeen,
    last_at: lastAt,
    last_dates: lastDates,
  }
}

/** Counts, fills, mismatches, refusals, corrections, outcomes and dates for one site/form. */
export function history(root, { site, form = null, type = null } = {}) {
  const filter = queryFilter(site, form, type, 'history')
  return buildHistory(readRecords(root).records, filter)
}

function wholeOption(value, fallback, name, min) {
  const chosen = value === undefined || value === null ? fallback : value
  if (!Number.isInteger(chosen) || chosen < min) {
    throw new Error(`learning: ${name} must be a whole number from ${min} up`)
  }
  return chosen
}

function numberOption(value, fallback, name) {
  const chosen = value === undefined || value === null ? fallback : value
  if (typeof chosen !== 'number' || !Number.isFinite(chosen) || chosen < 0) {
    throw new Error(`learning: ${name} must be a number from 0 up`)
  }
  return chosen
}

function passedPhrase(day) {
  if (day === 0) return 'less than one full day has passed'
  return day === 1 ? '1 full day has passed' : `${day} full days have passed`
}

function firstMonthFromRecords(records, { now = new Date(), firstRunAt = null } = {}) {
  const nowDate = toDate(now)
  if (!nowDate) throw new Error('learning: firstMonth needs a valid now time')

  let firstRun = null
  let source = 'missing'
  if (firstRunAt !== null && firstRunAt !== undefined) {
    firstRun = toDate(firstRunAt)
    if (!firstRun) throw new Error('learning: firstRunAt must be a UTC time like 2026-01-01T12:00:00Z')
    source = 'supplied'
  } else {
    const first = earliestFirstRun(records)
    if (first) {
      firstRun = toDate(first.at)
      if (!firstRun) throw new Error(`learning: the first_run record has a bad at time: ${first.at}`)
      source = 'recorded'
    }
  }

  const base = {
    first_month_days: FIRST_MONTH_DAYS,
    sign_in_allowed: true,
    account_creation_allowed: true,
    note: 'This rule only decides whether the first month blocks agent submit and send. It never turns sending on. After the first month, other checks still apply.',
  }

  if (!firstRun) {
    return {
      ...base,
      first_run_at: null,
      source: 'missing',
      day: null,
      days_left_in_first_month: FIRST_MONTH_DAYS,
      in_first_month: true,
      agent_submit_blocked: true,
      agent_send_blocked: true,
      reasons: [
        'No first run has been recorded yet, so the person still counts as in the first month.',
        'Agent submit and send stay off until a first run is recorded. Sign-in and account creation are not affected.',
      ],
    }
  }

  const nowMs = nowDate.getTime()
  const elapsedMs = nowMs - firstRun.getTime()
  const day = elapsedMs <= 0 ? 0 : Math.floor(elapsedMs / DAY_MS)
  const inFirstMonth = elapsedMs < FIRST_MONTH_DAYS * DAY_MS
  const firstRunIso = isoNoMs(firstRun)
  const dayOn = firstRunIso.slice(0, 10)
  const reasons = []

  if (inFirstMonth) {
    if (elapsedMs < 0) {
      reasons.push(`The first run is recorded for ${dayOn}, which is later than now. This is treated as the first month, so agent submit and send stay off.`)
    } else {
      reasons.push(`The first run was recorded on ${dayOn} and ${passedPhrase(day)}. The first month covers the first ${FIRST_MONTH_DAYS} days, so agent submit and send stay off.`)
    }
    reasons.push('Sign-in and account creation are not affected by the first-month rule.')
  } else {
    reasons.push(`The first run was recorded on ${dayOn} and ${passedPhrase(day)}. The first ${FIRST_MONTH_DAYS} days have passed, so the first-month rule no longer blocks agent submit or send.`)
    reasons.push("Other rules still apply: only agency and temporary roles, a clean site record, the person's permission, and host approval and freeze.")
  }

  return {
    ...base,
    first_run_at: firstRunIso,
    source,
    day,
    days_left_in_first_month: inFirstMonth ? Math.max(0, FIRST_MONTH_DAYS - day) : 0,
    in_first_month: inFirstMonth,
    agent_submit_blocked: inFirstMonth,
    agent_send_blocked: inFirstMonth,
    reasons,
  }
}

/**
 * The first-month rule. Day 0 is the day of the first run. The first month covers days
 * 0 to 29, so day 30 is past it. With no first_run record the person stays in the first
 * month, and agent submit and send stay off. Sign-in and account creation are not blocked.
 */
export function firstMonth(root, options = {}) {
  return firstMonthFromRecords(readRecords(root).records, options)
}

/**
 * Evidence for automatic sending. It says whether the recorded history looks clean enough
 * under the chosen thresholds. It never turns sending on and never writes a file.
 */
export function readiness(root, {
  site,
  form = null,
  type = null,
  now = new Date(),
  minSuccessfulFills,
  min_successful_fills,
  minSuccessfulSubmissions,
  min_successful_submissions,
  recentFillWindow,
  recent_fill_window,
  recentDays,
  recent_days,
  records = null,
} = {}) {
  const filter = queryFilter(site, form, type, 'readiness')
  const nowDate = toDate(now)
  if (!nowDate) throw new Error('learning: readiness needs a valid now time')
  const minFills = wholeOption(minSuccessfulFills ?? min_successful_fills, READINESS_DEFAULTS.min_successful_fills, 'minSuccessfulFills', 0)
  const minSubs = wholeOption(minSuccessfulSubmissions ?? min_successful_submissions, READINESS_DEFAULTS.min_successful_submissions, 'minSuccessfulSubmissions', 0)
  const fillWindow = wholeOption(recentFillWindow ?? recent_fill_window, READINESS_DEFAULTS.recent_fill_window, 'recentFillWindow', 1)
  const recentWindowDays = numberOption(recentDays ?? recent_days, READINESS_DEFAULTS.recent_days, 'recentDays')

  const relevant = (records ?? readRecords(root).records).filter((record) => matchesFilter(record, filter))
  const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)
  const fills = relevant.filter((record) => record.kind === 'fill_result').sort(byAt)
  const submissions = relevant.filter((record) => record.kind === 'submission').sort(byAt)
  const refusals = relevant.filter((record) => record.kind === 'refusal').sort(byAt)
  const corrections = relevant.filter((record) => record.kind === 'correction').sort(byAt)
  const approvals = relevant.filter((record) => record.kind === 'approval')
  const outcomes = relevant.filter((record) => record.kind === 'outcome')

  const goodFill = (record) => record.ok === true && (Number.isInteger(record.mismatches) ? record.mismatches : 0) === 0
  const goodSubmission = (record) => record.ok !== false
  const successfulFills = fills.filter(goodFill)
  const successfulSubmissions = submissions.filter(goodSubmission)
  const recentFills = fills.slice(-fillWindow)
  const recentMismatches = recentFills.reduce((n, record) => n + (Number.isInteger(record.mismatches) ? record.mismatches : 0), 0)
  const recentFailedFills = recentFills.filter((record) => record.ok !== true).length
  const cleanRecentFills = recentFills.length > 0 && recentMismatches === 0 && recentFailedFills === 0

  const nowMs = nowDate.getTime()
  const cutoff = nowMs - recentWindowDays * DAY_MS
  const isRecent = (record) => {
    const time = Date.parse(record.at)
    return Number.isFinite(time) && time >= cutoff && time <= nowMs
  }
  const recentRefusals = refusals.filter(isRecent).length
  const recentCorrections = corrections.filter(isRecent).length
  const successfulOutcomes = outcomes.filter((record) => record.ok === true).length

  const checks = {
    clean_recent_fills: cleanRecentFills,
    enough_successful_fills: successfulFills.length >= minFills,
    enough_successful_submissions: successfulSubmissions.length >= minSubs,
    no_recent_refusals: recentRefusals === 0,
    no_recent_corrections: recentCorrections === 0,
  }
  const ready = Object.values(checks).every(Boolean)
  const reasons = []
  if (!checks.clean_recent_fills) {
    if (recentFills.length === 0) reasons.push('No fills have been recorded for this site and form yet.')
    else reasons.push(`The last ${countOf(recentFills.length, 'fill')} are not clean: ${countOf(recentMismatches, 'mismatch', 'mismatches')} and ${countOf(recentFailedFills, 'failed fill')}.`)
  }
  if (!checks.enough_successful_fills) {
    reasons.push(`Only ${countOf(successfulFills.length, 'clean fill')} ${successfulFills.length === 1 ? 'is' : 'are'} recorded; at least ${countOf(minFills, 'clean fill')} ${minFills === 1 ? 'is' : 'are'} needed.`)
  }
  if (!checks.enough_successful_submissions) {
    reasons.push(`Only ${countOf(successfulSubmissions.length, 'successful submission')} ${successfulSubmissions.length === 1 ? 'is' : 'are'} recorded; at least ${countOf(minSubs, 'successful submission')} ${minSubs === 1 ? 'is' : 'are'} needed.`)
  }
  if (!checks.no_recent_refusals) reasons.push(`${countOf(recentRefusals, 'refusal')} recorded in the last ${countOf(recentWindowDays, 'day')}.`)
  if (!checks.no_recent_corrections) reasons.push(`${countOf(recentCorrections, 'correction')} recorded in the last ${countOf(recentWindowDays, 'day')}.`)
  if (ready) {
    reasons.push(`The record looks clean enough: ${countOf(successfulFills.length, 'clean fill')} and ${countOf(successfulSubmissions.length, 'successful submission')}, with no recent mismatches, refusals or corrections.`)
  }

  const lastAt = (list) => (list.length ? list[list.length - 1].at : null)
  return {
    site: filter.site,
    form: filter.form,
    type: filter.type,
    ready,
    evidence_only: true,
    note: 'Evidence only. This does not turn sending on. The lead still checks permissions, the first-month rule, that the role is agency or temporary, and the host approval and freeze rules.',
    reasons,
    checks,
    thresholds: {
      min_successful_fills: minFills,
      min_successful_submissions: minSubs,
      recent_fill_window: fillWindow,
      recent_days: recentWindowDays,
    },
    recent_fills: recentFills.length,
    recent_mismatches: recentMismatches,
    recent_failed_fills: recentFailedFills,
    successful_fills: successfulFills.length,
    fills: fills.length,
    successful_submissions: successfulSubmissions.length,
    submissions: submissions.length,
    successful_outcomes: successfulOutcomes,
    approvals: approvals.length,
    recent_refusals: recentRefusals,
    recent_corrections: recentCorrections,
    last_fill_at: lastAt(fills),
    last_successful_fill_at: lastAt(successfulFills),
    last_submission_at: lastAt(submissions),
    last_successful_submission_at: lastAt(successfulSubmissions),
    last_refusal_at: lastAt(refusals),
    last_correction_at: lastAt(corrections),
    as_of: isoNoMs(nowDate),
  }
}

function readDateOnly(value, name) {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value.trim())) {
    throw new Error(`learning: ${name} must be a date like 2026-12-20, or left out`)
  }
  const day = value.trim().slice(0, 10)
  const date = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(date.getTime()) || isoNoMs(date).slice(0, 10) !== day) {
    throw new Error(`learning: ${name} must be a date like 2026-12-20, or left out`)
  }
  return day
}

function emptyUsage() {
  return {
    runs: 0,
    input_tokens: 0,
    output_tokens: 0,
    total_tokens: 0,
    tokens_known_runs: 0,
    tokens_unknown_runs: 0,
    ms: 0,
    budget_stops: 0,
    outcomes: {},
  }
}

function addUsage(bucket, record) {
  bucket.runs += 1
  const input = Number.isInteger(record.input_tokens) ? record.input_tokens : null
  const output = Number.isInteger(record.output_tokens) ? record.output_tokens : null
  if (input !== null) bucket.input_tokens += input
  if (output !== null) bucket.output_tokens += output
  bucket.total_tokens = bucket.input_tokens + bucket.output_tokens
  if (input !== null && output !== null) bucket.tokens_known_runs += 1
  else bucket.tokens_unknown_runs += 1
  if (typeof record.ms === 'number' && Number.isFinite(record.ms)) bucket.ms += record.ms
  const outcome = record.outcome
  bucket.outcomes[outcome] = (bucket.outcomes[outcome] ?? 0) + 1
  if (outcome === 'budget_stop') bucket.budget_stops += 1
}

function sortedObject(value) {
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]))
}

function finishUsage(bucket) {
  return { ...bucket, outcomes: sortedObject(bucket.outcomes) }
}

function usageSummaryFromRecords(records, { agent = null, from = null, to = null } = {}) {
  const fromDay = readDateOnly(from, 'from')
  const toDay = readDateOnly(to, 'to')
  let wantedAgent = null
  if (agent !== null && agent !== undefined) {
    if (typeof agent !== 'string' || !agent.trim()) throw new Error('learning: usageSummary agent must be plain text or left out')
    wantedAgent = agent.trim()
  }
  const totals = emptyUsage()
  const dayMap = new Map()
  const agentMap = new Map()
  for (const record of records) {
    if (record.kind !== 'run_usage') continue
    if (wantedAgent !== null && record.agent_id !== wantedAgent) continue
    const day = typeof record.at === 'string' ? record.at.slice(0, 10) : ''
    if (!day) continue
    if (fromDay && day < fromDay) continue
    if (toDay && day > toDay) continue
    if (!dayMap.has(day)) dayMap.set(day, { day, ...emptyUsage(), agents: new Map() })
    const dayBucket = dayMap.get(day)
    addUsage(dayBucket, record)
    if (!dayBucket.agents.has(record.agent_id)) dayBucket.agents.set(record.agent_id, { agent_id: record.agent_id, ...emptyUsage() })
    addUsage(dayBucket.agents.get(record.agent_id), record)
    if (!agentMap.has(record.agent_id)) agentMap.set(record.agent_id, { agent_id: record.agent_id, ...emptyUsage() })
    addUsage(agentMap.get(record.agent_id), record)
    addUsage(totals, record)
  }
  const days = [...dayMap.values()]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((day) => ({
      ...finishUsage(day),
      agents: [...day.agents.values()].sort((a, b) => a.agent_id.localeCompare(b.agent_id)).map(finishUsage),
    }))
  const by_agent = [...agentMap.values()]
    .sort((a, b) => a.agent_id.localeCompare(b.agent_id))
    .map(finishUsage)
  return { days, by_agent, totals: finishUsage(totals) }
}

/** Run token and time totals, split by UTC day and by agent. */
export function usageSummary(root, options = {}) {
  return usageSummaryFromRecords(readRecords(root).records, options)
}

/** A short plain summary of the whole learning record, for the lead or the owner. */
export function plainSummary(root, { now = new Date() } = {}) {
  const read = readRecords(root)
  const records = read.records
  const kinds = emptyCounts()
  const siteNames = new Set()
  for (const record of records) {
    kinds[record.kind] += 1
    siteNames.add(record.site)
  }
  const sites = [...siteNames].sort().map((site) => buildHistory(records, { site, form: null, type: null }))
  const rule = firstMonthFromRecords(records, { now })
  const usage = usageSummaryFromRecords(records)
  const lines = []
  if (!records.length) {
    lines.push('No learning records yet.')
  } else {
    lines.push(`Learning records: ${countOf(records.length, 'record')} across ${countOf(sites.length, 'site')}.`)
    for (const site of sites) {
      lines.push(`${site.site}: ${countOf(site.fills, 'fill')} (${countOf(site.clean_fills, 'clean fill')}, ${countOf(site.mismatches, 'mismatch', 'mismatches')}), ${countOf(site.submissions, 'submission')}, ${countOf(site.refusals, 'refusal')}, ${countOf(site.corrections, 'correction')}, ${countOf(site.approvals, 'approval')}.`)
    }
  }
  if (read.errors.length) {
    lines.push(`${countOf(read.errors.length, 'line')} in the learning file could not be read and were skipped.`)
  }
  if (rule.in_first_month) {
    lines.push(rule.first_run_at
      ? `First month: still in the first month (day ${rule.day}), so agent submit and send stay off.`
      : 'First month: no first run is recorded yet, so the person still counts as in the first month and agent submit and send stay off.')
  } else {
    lines.push(`First month: past the first month (day ${rule.day}); other rules still apply to agent submit and send.`)
  }
  const totals = usage.totals
  lines.push(`Runs: ${countOf(totals.runs, 'run')}, ${countOf(totals.input_tokens, 'input token')}, ${countOf(totals.output_tokens, 'output token')}, ${countOf(totals.ms, 'millisecond')}, ${countOf(totals.budget_stops, 'budget stop')}.`)
  return {
    total: records.length,
    kinds,
    sites,
    first_month: rule,
    usage: { totals: usage.totals, by_agent: usage.by_agent },
    read_errors: read.errors.length,
    text: lines.join('\n'),
  }
}
