// Plan 042 S7: per-site always-allow for sign-ins.
//
// The owner can allow sign-ins for one exact site, so the same site is approved once, not for every attempt. The list
// lives in the person folder at campaign/actions/signin-rules.json. It never holds a password or a code. Reads fail
// closed: a missing file allows nothing, and a corrupt or foreign file reads as empty and is marked closed. Only the
// owner can allow or revoke a site. An owner-approved sign-in card adds the site here automatically; sign-up and
// password reset still need their own card (see isCoveredBySigninAllow).
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { recordOwner, ownerSays } from './owner-register.mjs'

export const SIGNIN_RULES_SCHEMA = 'hax.signin-rules/1'
export const SIGNIN_RULES_FILE = 'campaign/actions/signin-rules.json'
// Sign-in methods covered by the allow list: saved login, Google, email link and one-time sign-in code. Sign-up and
// password reset are not covered and still need their own card.
export const SIGNIN_ALLOW_COVERED_KINDS = Object.freeze(['sign_in', 'saved_sign_in', 'signin', 'google', 'link_share', 'code_share'])
export const MAX_NOTE = 300

const DOC_KEYS = Object.freeze(['schema', 'sites'])
const ENTRY_KEYS = Object.freeze(['host', 'allowed', 'set_at', 'set_by', 'note'])
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const CONTROL = /[\u0000-\u001f\u007f]/

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const noMs = (date) => date.toISOString().replace(/\.\d{3}Z$/, 'Z')

/** The rules file for one person folder. */
export function signinRulesPath(root) {
  return join(paths(root).root, ...SIGNIN_RULES_FILE.split('/'))
}

/**
 * The exact host name for a site: lower-case, no wildcard, no port, no path, no user name, and one trailing dot
 * removed. It never matches a subdomain of the returned host; callers compare the exact value.
 */
export function exactHost(value) {
  if (typeof value !== 'string') throw new Error('a site host must be text, such as careers.example.com')
  let text = value.trim().toLowerCase()
  if (!text) throw new Error('a site host is needed, such as careers.example.com')
  if (text.endsWith('.')) text = text.slice(0, -1)
  if (!text) throw new Error('a site host is needed, such as careers.example.com')
  if (text.includes('://') || text.includes('/') || text.includes(':')) {
    throw new Error('a site host must be an exact host name only, with no web address, path or port')
  }
  if (/[\s*?#@]/.test(text)) {
    throw new Error('a site host must be an exact host name only, with no wildcard, spaces or user name')
  }
  if (text.startsWith('.') || text.endsWith('.') || text.includes('..')) {
    throw new Error('a site host must not have an empty label')
  }
  if (text.length > 253) throw new Error('a site host is longer than 253 characters')
  for (const label of text.split('.')) {
    if (label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      throw new Error('a site host must use letters, digits and hyphens only, with no leading or trailing hyphen in a label')
    }
  }
  return text
}

function atOf(now) {
  const date = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(date.getTime())) throw new Error('sign-in rules: now must be a date, an ISO time or epoch milliseconds')
  return noMs(date)
}

function assertOwner(by, action) {
  if (by !== 'owner') throw new Error(`only the owner can ${action} a saved sign-in site; nothing was changed`)
}

function noteText(note, existing = null) {
  if (note === undefined) return existing ?? null
  if (note === null) return null
  if (typeof note !== 'string') throw new Error('a sign-in note must be text or left out')
  const text = note.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text) return null
  if (text.length > MAX_NOTE) throw new Error(`a sign-in note may be at most ${MAX_NOTE} characters`)
  return text
}

/** Checks one full document. Returns { doc } or { error } with a plain line; never includes a password. */
function validateDoc(doc) {
  if (!isPlainObject(doc)) return { error: `${SIGNIN_RULES_FILE} must hold a JSON object` }
  const extra = Object.keys(doc).filter((k) => !DOC_KEYS.includes(k))
  if (extra.length) return { error: `${SIGNIN_RULES_FILE} has unknown field(s) ${extra.map((k) => JSON.stringify(k)).join(', ')}` }
  if (doc.schema !== SIGNIN_RULES_SCHEMA) {
    return { error: doc.schema === undefined ? `${SIGNIN_RULES_FILE} has no schema; expected "${SIGNIN_RULES_SCHEMA}"` : `${SIGNIN_RULES_FILE} has schema ${JSON.stringify(doc.schema)}; expected "${SIGNIN_RULES_SCHEMA}"` }
  }
  if (!isPlainObject(doc.sites)) return { error: `${SIGNIN_RULES_FILE} needs a sites object` }
  const sites = {}
  for (const [key, entry] of Object.entries(doc.sites)) {
    let host
    try { host = exactHost(key) } catch (err) { return { error: `${SIGNIN_RULES_FILE} has an invalid host key (${err.message})` } }
    if (host !== key) return { error: `${SIGNIN_RULES_FILE} host key must be lower-case and exact, got ${JSON.stringify(key)}` }
    if (!isPlainObject(entry)) return { error: `${SIGNIN_RULES_FILE} entry for ${key} must be an object` }
    const extraEntry = Object.keys(entry).filter((k) => !ENTRY_KEYS.includes(k))
    if (extraEntry.length) return { error: `${SIGNIN_RULES_FILE} entry for ${key} has unknown field(s) ${extraEntry.map((k) => JSON.stringify(k)).join(', ')}` }
    if (ENTRY_KEYS.some((k) => !Object.hasOwn(entry, k))) return { error: `${SIGNIN_RULES_FILE} entry for ${key} must hold host, allowed, set_at, set_by and note` }
    if (entry.host !== key) return { error: `${SIGNIN_RULES_FILE} entry for ${key} has a different host` }
    if (typeof entry.allowed !== 'boolean') return { error: `${SIGNIN_RULES_FILE} entry for ${key} must set allowed to true or false` }
    if (typeof entry.set_at !== 'string' || !ISO.test(entry.set_at) || Number.isNaN(Date.parse(entry.set_at))) {
      return { error: `${SIGNIN_RULES_FILE} entry for ${key} needs a set_at ISO time` }
    }
    if (entry.set_by !== 'owner') return { error: `${SIGNIN_RULES_FILE} entry for ${key} must be set_by owner` }
    if (!(entry.note === null || (typeof entry.note === 'string' && entry.note.length <= MAX_NOTE && !CONTROL.test(entry.note)))) {
      return { error: `${SIGNIN_RULES_FILE} entry for ${key} needs a note of plain text or null` }
    }
    sites[key] = { host: key, allowed: entry.allowed, set_at: entry.set_at, set_by: entry.set_by, note: entry.note }
  }
  return { doc: { schema: SIGNIN_RULES_SCHEMA, sites } }
}

function loadRaw(root) {
  const file = signinRulesPath(root)
  let text
  try { text = readFileSync(file, 'utf8') } catch (err) {
    if (err?.code === 'ENOENT') return { kind: 'missing', file }
    return { kind: 'invalid', file, error: `${SIGNIN_RULES_FILE} cannot be read (${err?.message ?? err})` }
  }
  let doc
  try { doc = JSON.parse(text.replace(/^\uFEFF/, '')) } catch (err) {
    return { kind: 'invalid', file, error: `${SIGNIN_RULES_FILE} is not valid JSON (${err?.message ?? err})` }
  }
  const checked = validateDoc(doc)
  if (checked.error) return { kind: 'invalid', file, error: checked.error }
  return { kind: 'ok', file, doc: checked.doc }
}

function writeDoc(file, doc) {
  const temp = `${file}.${process.pid}.tmp`
  try {
    writeFileSync(temp, `${JSON.stringify(doc, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 })
    renameSync(temp, file)
  } catch (err) {
    try { unlinkSync(temp) } catch { /* never written */ }
    throw err
  }
}

/**
 * Reads the rules without trusting them. Missing is a valid empty list. A corrupt, unreadable or foreign file reads
 * as empty and closed (`valid: false`, `closed: true`, `sites: []`) so no site is allowed.
 */
export function readSigninRules(root) {
  const loaded = loadRaw(root)
  if (loaded.kind === 'missing') {
    return { schema: SIGNIN_RULES_SCHEMA, file: SIGNIN_RULES_FILE, state: 'missing', valid: true, closed: false, sites: [] }
  }
  if (loaded.kind === 'invalid') {
    return { schema: SIGNIN_RULES_SCHEMA, file: SIGNIN_RULES_FILE, state: 'invalid', valid: false, closed: true, sites: [], error: loaded.error }
  }
  const sites = Object.values(loaded.doc.sites)
    .filter((entry) => entry.allowed === true && ownerSays(root, 'signin', entry.host, true))
    .sort((a, b) => a.host.localeCompare(b.host))
    .map((entry) => ({ ...entry }))
  return { schema: SIGNIN_RULES_SCHEMA, file: SIGNIN_RULES_FILE, state: 'saved', valid: true, closed: false, sites }
}

/** Whether this exact host may use a saved sign-in without a card. False when the file is closed or the host is bad. */
export function isSigninAllowed(root, host) {
  let wanted
  try { wanted = exactHost(host) } catch { return false }
  try {
    const view = readSigninRules(root)
    if (!view.valid || view.closed) return false
    return view.sites.some((site) => site.host === wanted && site.allowed === true)
  } catch { return false }
}

/** The allowed sites, sorted by host. Empty when the file is missing, corrupt or foreign. Never holds secrets. */
export function listSigninSites(root) {
  try { return readSigninRules(root).sites } catch { return [] }
}

/**
 * Allows a saved sign-in for one exact host. Only the owner may call this. Refuses to overwrite a corrupt or foreign
 * file. Runs under the rules file lock. Returns the stored entry.
 */
export function allowSigninSite(root, host, { by, now = new Date(), note = undefined } = {}) {
  assertOwner(by, 'allow')
  const site = exactHost(host)
  const at = atOf(now)
  const file = signinRulesPath(root)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  return withLock(file, () => {
    const loaded = loadRaw(root)
    if (loaded.kind === 'invalid') throw new Error(`sign-in rules: ${loaded.error}; nothing was written`)
    const raw = loaded.kind === 'ok' ? loaded.doc.sites : {}
    const cleanNote = noteText(note, raw[site]?.note ?? null)
    const entry = { host: site, allowed: true, set_at: at, set_by: 'owner', note: cleanNote }
    const merged = Object.fromEntries(Object.entries({ ...raw, [site]: entry }).sort(([a], [b]) => a.localeCompare(b)))
    const out = { schema: SIGNIN_RULES_SCHEMA, sites: merged }
    const checked = validateDoc(out)
    if (checked.error) throw new Error(`sign-in rules: ${checked.error}; nothing was written`)
    recordOwner(root, 'signin', site, true, { now })
    writeDoc(file, out)
    return { ...entry }
  })
}

/**
 * Revokes a site's allow rule. Only the owner may call this. Refuses to overwrite a corrupt or foreign file. Runs
 * under the rules file lock. Returns { ok, host, removed }.
 */
export function revokeSigninSite(root, host, { by, now = new Date() } = {}) {
  assertOwner(by, 'revoke')
  const site = exactHost(host)
  atOf(now)
  // Taking a yes back is always safe, so it goes ahead even where the register cannot be written.
  try { recordOwner(root, 'signin', site, false, { now }) } catch { /* the file below still removes the site */ }
  const file = signinRulesPath(root)
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  return withLock(file, () => {
    const loaded = loadRaw(root)
    if (loaded.kind === 'invalid') throw new Error(`sign-in rules: ${loaded.error}; nothing was written`)
    if (loaded.kind === 'missing' || !Object.hasOwn(loaded.doc.sites, site)) return { ok: true, host: site, removed: false }
    const remaining = Object.fromEntries(
      Object.entries(loaded.doc.sites).filter(([key]) => key !== site).sort(([a], [b]) => a.localeCompare(b)),
    )
    const out = { schema: SIGNIN_RULES_SCHEMA, sites: remaining }
    const checked = validateDoc(out)
    if (checked.error) throw new Error(`sign-in rules: ${checked.error}; nothing was written`)
    writeDoc(file, out)
    return { ok: true, host: site, removed: true }
  })
}

/**
 * Whether a kind of action may be covered by the sign-in allow list. Only using a saved sign-in is covered. Account
 * sign-up, password reset, one-time code sharing and every other or unknown kind return false, so they always need
 * their own card. The host must also call isSigninAllowed(root, host) for the exact host.
 */
export function isCoveredBySigninAllow(host, kind) {
  try { exactHost(host) } catch { return false }
  const name = typeof kind === 'string' ? kind.trim().toLowerCase() : ''
  return SIGNIN_ALLOW_COVERED_KINDS.includes(name)
}
