// Plan 013.6: the HaxJobs credentials bank and masked credentials.
//
// Hax never sees a password. It types a mask such as {{cred:example}} into a password field; only the native helper
// resolves the mask to its value, for one host and one password field, and scrubs the value back to its mask in
// everything it relays to a session. The owner sets a password in the extension's prompt window or with
// `hj cred set` in a terminal. The bank is one JSON file outside the repository and the campaign (owner-only
// permissions), refused anywhere inside the repository.
//
// This module is read by two callers:
//   - hj (the owner's `hj cred list|set|show|remove`);
//   - the native helper harness/browser/host/host.mjs (resolve a mask for a host, scrub every result, mark last used).
// The browser MCP server imports only the pure rules (parseMask, looksLikeMask, isDeniedHost, hostMatches); it never
// reads the bank itself.
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, chmodSync, realpathSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, resolve, sep } from 'node:path'
import { CODE_ROOT } from './code.mjs'
import { homeDir } from './home.mjs'
import { withLock } from './lock.mjs'
import { loadRegistry, hostGlobMatches } from './sites.mjs'

export const BANK_SCHEMA = 'hax.credentials/1'
export const MADE = Object.freeze(['owner_set', 'generated'])
export const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const MASK_RE = /^\{\{cred:([a-z0-9]+(?:-[a-z0-9]+)*)\}\}$/
const MASK_MENTION = /\{\{\s*cred\s*:/i
const MIN_SCRUB_VALUE = 4

// The accounts that matter, whatever a person's files or the registry say: mail, identity, money, social and the
// signed-in job boards HaxJobs' human mode already treats as high sensitivity. A host matches when it is the
// domain or a subdomain of it. Never widened by any data file.
export const DENY_DOMAINS = Object.freeze([
  // The job boards read in human mode (also marked high in the shared registry).
  'linkedin.com', 'indeed.com', 'glassdoor.com', 'glassdoor.co.uk', 'totaljobs.com',
  // Mail, identity and single sign-on.
  'gmail.com', 'googlemail.com', 'google.com', 'youtube.com', 'microsoft.com', 'microsoftonline.com',
  'live.com', 'outlook.com', 'office.com', 'office365.com', 'apple.com', 'icloud.com', 'me.com',
  'yahoo.com', 'proton.me', 'protonmail.com', 'aol.com', 'github.com', 'gitlab.com', 'bitbucket.org',
  'facebook.com', 'instagram.com', 'x.com', 'twitter.com',
  // Money, government identity and password managers.
  'paypal.com', 'stripe.com', 'wise.com', 'revolut.com', 'monzo.com', 'barclays.co.uk', 'hsbc.co.uk',
  'lloydsbank.com', 'natwest.com', 'santander.co.uk', 'nationwide.co.uk', 'halifax.co.uk', 'gov.uk',
  'nhs.uk', '1password.com', 'bitwarden.com', 'lastpass.com', 'dashlane.com', 'keepersecurity.com',
])

/** {{cred:name}} for a credential name. */
export const maskOf = (name) => `{{cred:${name}}}`

/** The name inside a value that is exactly one valid mask, else null. */
export function parseMask(value) {
  if (typeof value !== 'string') return null
  const m = MASK_RE.exec(value)
  return m ? m[1] : null
}

/** Whether text mentions a credential mask at all (right or wrong), so a server can refuse it outside a password field. */
export const looksLikeMask = (value) => typeof value === 'string' && MASK_MENTION.test(value)

export const isValidName = (name) => typeof name === 'string' && name.length <= 64 && NAME_RE.test(name)

const iso = (d = new Date()) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')

/**
 * A host from a host name or URL, lower-case, without a port, a trailing dot or a leading www. Returns null when the
 * input is not a usable host.
 */
export function normalizeHost(input) {
  let s = String(input ?? '').trim()
  if (!s) return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`
  let url
  try { url = new URL(s) } catch { return null }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
  let host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (host.startsWith('www.')) host = host.slice(4)
  if (!host || host.length > 253 || !/^[a-z0-9.-]+$/.test(host) || host.includes('..') || host.startsWith('.') || host.endsWith('.')) return null
  return host
}

/** Whether a tab's host is one of the entry's hosts (the host itself or a subdomain of it). */
export function hostMatches(host, hosts) {
  const h = normalizeHost(host)
  if (!h) return false
  return (Array.isArray(hosts) ? hosts : [hosts]).map(normalizeHost).filter(Boolean)
    .some((allowed) => h === allowed || h.endsWith(`.${allowed}`))
}

/** High-sensitivity sites from the shared registry, whose host globs match this host. */
function highSiteHost(host, registry) {
  let reg = registry
  if (!reg) { try { reg = loadRegistry() } catch { reg = null } }
  for (const site of reg?.sites ?? []) {
    if (site?.bot_sensitivity !== 'high') continue
    for (const m of [...(site.match ?? []), ...(site.hosts ?? [])]) {
      const g = String(m?.host ?? m ?? '').split('/')[0].trim()
      // A plain host also covers its subdomains (apply.high.example.com); a glob matches as the registry reads it.
      if (g && (hostGlobMatches(host, g) || (!/[*<>]/.test(g) && hostMatches(host, [g])))) return true
    }
  }
  return false
}

/** Whether a host is on the code deny list or marked bot_sensitivity high in the shared registry. */
export function isDeniedHost(host, { registry = null } = {}) {
  const h = normalizeHost(host)
  if (!h) return true
  if (DENY_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`))) return true
  return highSiteHost(h, registry)
}

/** The default bank path: ~/.haxjobs/credentials.json (HAXJOBS_HOME when the app sets it), or APPDATA on Windows. */
export function defaultBankPath({ home = homeDir(), platform = process.platform, env = process.env } = {}) {
  if (platform === 'win32') {
    const appData = env.APPDATA || join(homedir(), 'AppData', 'Roaming')
    return join(appData, 'HaxJobs', 'credentials.json')
  }
  return join(home, 'credentials.json')
}

/**
 * The path the native helper uses: its own config's credentialsFile when it names one (a test or another install),
 * else the live app's bank (~/.haxjobs/credentials.json on Linux, APPDATA on Windows). The helper is started by
 * Chrome, not by the app, so it cannot rely on HAXJOBS_HOME.
 */
export function bankPathForHelper(config = {}, { platform = process.platform, env = process.env } = {}) {
  if (config?.credentialsFile) return resolve(String(config.credentialsFile))
  return defaultBankPath({ home: join(homedir(), '.haxjobs'), platform, env })
}

/** Refuses a bank path inside the code repository (following symlinks of the folder that exists). */
export function assertBankPath(file) {
  if (typeof file !== 'string' || !file.trim()) throw new Error('the credentials bank has no path')
  const given = resolve(file)
  const repo = realpathSync(CODE_ROOT)
  let dir = dirname(given)
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir)
  let realDir = dir
  try { realDir = realpathSync(dir) } catch { /* leave the resolved folder */ }
  const target = join(realDir, basename(given))
  if (target === repo || target.startsWith(`${repo}${sep}`)) {
    throw new Error(`the credentials bank ${given} is inside the repository; it must live outside it`)
  }
  return given
}

const cleanHosts = (hosts) => {
  const out = []
  for (const h of Array.isArray(hosts) ? hosts : [hosts]) {
    const n = normalizeHost(h)
    if (!n) throw new Error(`host "${String(h)}" is not a host name or http(s) URL`)
    if (!out.includes(n)) out.push(n)
  }
  return out
}

/** What is wrong with one entry, as plain errors that never include the password value. */
export function checkEntry(entry, name = entry?.name) {
  const errors = []
  if (!isValidName(name)) errors.push(`name must be lower-case letters, digits and hyphens (at most 64 characters), got "${String(name)}"`)
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return [...errors, 'entry must be an object']
  if (!Array.isArray(entry.hosts) || !entry.hosts.length) errors.push('hosts must name at least one site')
  else for (const h of entry.hosts) if (normalizeHost(h) !== h || !h) errors.push(`host "${String(h)}" is not a normalised host name`)
  if (entry.login !== null && entry.login !== undefined && typeof entry.login !== 'string') errors.push('login must be a string or null')
  if (typeof entry.value !== 'string' || entry.value.length === 0) errors.push('value must be a password')
  if (!MADE.includes(entry.made)) errors.push(`made must be one of ${MADE.join(', ')}`)
  if (entry.note !== null && entry.note !== undefined && (typeof entry.note !== 'string' || entry.note.length > 300)) errors.push('note must be at most 300 characters')
  if (typeof entry.created_at !== 'string' || Number.isNaN(Date.parse(entry.created_at))) errors.push('created_at must be an ISO time')
  if (entry.last_used_at !== null && entry.last_used_at !== undefined && (typeof entry.last_used_at !== 'string' || Number.isNaN(Date.parse(entry.last_used_at)))) errors.push('last_used_at must be an ISO time or null')
  return errors
}

const emptyBank = () => ({ schema: BANK_SCHEMA, entries: {} })

function checkBank(bank) {
  if (!bank || typeof bank !== 'object' || Array.isArray(bank)) throw new Error('the credentials bank must be a JSON object')
  if (bank.schema !== BANK_SCHEMA) throw new Error(`the credentials bank schema must be "${BANK_SCHEMA}"`)
  if (!bank.entries || typeof bank.entries !== 'object' || Array.isArray(bank.entries)) throw new Error('the credentials bank needs an entries object')
  for (const [name, entry] of Object.entries(bank.entries)) {
    const errors = checkEntry(entry, name)
    if (entry?.name !== name) errors.push('name must match its key')
    if (errors.length) throw new Error(`the credentials bank entry "${name}" is not valid: ${errors.join('; ')}`)
  }
  return bank
}

function readBankAt(path) {
  if (!existsSync(path)) return emptyBank()
  let raw
  try { raw = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) } catch { throw new Error(`the credentials bank ${path} is not valid JSON`) }
  return checkBank(raw)
}

function writeBankAt(bank, path) {
  checkBank(bank)
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  const tmp = `${path}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(bank, null, 2)}\n`, { mode: 0o600 })
  try { chmodSync(tmp, 0o600) } catch { /* Windows has no Unix mode */ }
  renameSync(tmp, path)
  try { chmodSync(path, 0o600) } catch { /* Windows has no Unix mode */ }
  return path
}

/** Reads the bank (a missing file is an empty bank). Refuses a path inside the repository. */
export function readBank(file = defaultBankPath()) {
  const path = assertBankPath(file)
  return readBankAt(path)
}

/** Writes the bank atomically with owner-only permissions. Refuses a path inside the repository. */
export function writeBank(bank, file = defaultBankPath()) {
  const path = assertBankPath(file)
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  return withLock(path, () => writeBankAt(bank, path))
}

/**
 * Runs `fn(bank, now)` under the bank's lock and writes the bank only when the result says `changed: true`.
 * Used by `hj cred set|remove` and by the helper to mark last_used_at.
 */
export function updateBank(file, fn, { now = new Date() } = {}) {
  const path = assertBankPath(file)
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  return withLock(path, () => {
    const bank = readBankAt(path)
    const out = fn(bank, now)
    if (out?.changed) writeBankAt(bank, path)
    return out
  })
}

/** Adds or replaces one entry. Returns the stored entry (with its value; only the caller decides whether to show it). */
export function setCredential(bank, { name, hosts, login = null, value, made = 'owner_set', note = undefined, now = new Date() } = {}) {
  if (!isValidName(name)) throw new Error(`credential name must be lower-case letters, digits and hyphens (at most 64 characters), got "${String(name)}"`)
  const clean = cleanHosts(hosts)
  if (!clean.length) throw new Error(`credential ${name} needs at least one host`)
  if (typeof value !== 'string' || value.length === 0) throw new Error(`credential ${name} needs a password`)
  if (!MADE.includes(made)) throw new Error(`credential ${name}: made must be one of ${MADE.join(', ')}`)
  const cleanLogin = typeof login === 'string' && login.trim() ? login.trim() : null
  const before = bank.entries[name] ?? null
  const cleanNote = note === undefined ? (before?.note ?? null) : (typeof note === 'string' && note.trim() ? note.trim() : null)
  if (cleanNote !== null && cleanNote.length > 300) throw new Error(`credential ${name}: note must be at most 300 characters`)
  const at = iso(now)
  const entry = {
    name,
    hosts: clean,
    login: cleanLogin,
    value,
    made,
    note: cleanNote,
    created_at: before?.created_at ?? at,
    last_used_at: before && before.value === value ? (before.last_used_at ?? null) : null,
  }
  const errors = checkEntry(entry, name)
  if (errors.length) throw new Error(`credential ${name} is not valid: ${errors.join('; ')}`)
  bank.entries[name] = entry
  return { ...entry }
}

/** Removes one entry; returns whether it was there. */
export function removeCredential(bank, name) {
  if (!isValidName(name)) throw new Error(`credential name must be lower-case letters, digits and hyphens, got "${String(name)}"`)
  if (!Object.hasOwn(bank.entries, name)) return false
  delete bank.entries[name]
  return true
}

/** What `hj cred list` and the agent tool see: never the value. */
export function credentialList(bank) {
  return Object.values(bank.entries ?? {})
    .map((e) => ({ name: e.name, hosts: [...e.hosts], login: e.login ?? null, made: e.made, created_at: e.created_at, last_used_at: e.last_used_at ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

/** A masked login label for the model and logs: never the full address. */
export function maskLogin(login) {
  const text = String(login ?? '').trim()
  if (!text) return null
  const at = text.indexOf('@')
  if (at <= 0) return text.length <= 2 ? '***' : `${text[0]}***${text.at(-1)}`
  const local = text.slice(0, at), domain = text.slice(at + 1)
  const dot = domain.lastIndexOf('.')
  const host = dot > 0 ? domain.slice(0, dot) : domain
  const tld = dot > 0 ? domain.slice(dot) : ''
  const mask = (s) => s.length <= 2 ? '***' : `${s[0]}***${s.at(-1)}`
  return `${local.length <= 2 ? '***' : `${local[0]}***${local.at(-1)}`}@${mask(host)}${tld}`
}

/**
 * What the model and the browser helper see for saved logins: metadata only, with the login masked. No password, hash
 * or key is ever in this list.
 */
export function credentialAgentList(bank) {
  return credentialList(bank).map((e) => ({ ...e, login: maskLogin(e.login), login_masked: true }))
}

/** What the owner's manager screen sees: the list plus its note and mask, still never a password value. */
export function credentialOwnerList(bank) {
  return credentialList(bank).map((e) => ({ ...e, mask: maskOf(e.name), note: bank.entries[e.name]?.note ?? null }))
}

/** Marks an entry as used now. Returns whether the entry existed. */
export function markCredentialUsed(file, name, now = new Date()) {
  return updateBank(file, (bank) => {
    const entry = bank.entries[name]
    if (!entry) return { changed: false, found: false }
    entry.last_used_at = iso(now)
    return { changed: true, found: true }
  }, { now })
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every value in the bank that may be scrubbed (8 characters or more), longest first. */
function scrubbable(bank) {
  return Object.values(bank?.entries ?? {})
    .filter((e) => typeof e.value === 'string' && e.value.length >= MIN_SCRUB_VALUE)
    .map((e) => ({ value: e.value, mask: maskOf(e.name) }))
    .sort((a, b) => b.value.length - a.value.length || a.mask.localeCompare(b.mask))
}

/** Replaces every bank value of 8 or more characters in `text` with its mask. */
export function scrubText(text, bank) {
  if (typeof text !== 'string') return text
  const items = scrubbable(bank)
  if (!items.length) return text
  const byValue = new Map()
  for (const { value, mask } of items) if (!byValue.has(value)) byValue.set(value, mask)
  const re = new RegExp([...byValue.keys()].map(escapeRe).join('|'), 'g')
  return text.replace(re, (hit) => byValue.get(hit))
}

/** Scrubs every string in a JSON-like value (results the helper relays to a session). */
export function scrubDeep(value, bank) {
  if (typeof value === 'string') return scrubText(value, bank)
  if (Array.isArray(value)) return value.map((v) => scrubDeep(v, bank))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = scrubDeep(v, bank)
    return out
  }
  return value
}

/**
 * Resolves a mask for one host. Used only by the native helper, just before typing into a password field.
 * Throws a plain error naming the reason (never the value) when the mask is missing, the host is not the entry's, or
 * the host is one of the accounts HaxJobs never signs in to.
 */
export function resolveMask(bank, value, host, { registry = null } = {}) {
  const name = parseMask(value)
  if (!name) throw new Error('not a credential mask such as {{cred:example}}')
  const entry = bank?.entries?.[name]
  if (!entry) throw new Error(`no credential is saved for ${maskOf(name)}`)
  const h = normalizeHost(host)
  if (!h) throw new Error('the page has no host to check the credential against')
  if (isDeniedHost(h, { registry })) throw new Error(`HaxJobs never signs in or signs up on ${h}; that account is the owner's own`)
  if (!entry.hosts?.length) throw new Error(`credential ${maskOf(name)} has no host yet`)
  if (!hostMatches(h, entry.hosts)) throw new Error(`credential ${maskOf(name)} is only for ${entry.hosts.join(', ')}, not ${h}`)
  return { name, mask: maskOf(name), value: entry.value, length: entry.value.length, hosts: [...entry.hosts], login: entry.login ?? null }
}
