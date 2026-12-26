// Plan 047 follow-up: import Chrome's saved passwords into the HaxJobs credential bank. The owner runs this from a
// terminal only; no password is printed, logged or sent to the model. Linux Chrome today. The bank stays outside the
// repository and the person folders, as before.
import { createDecipheriv, createHash, pbkdf2Sync } from 'node:crypto'
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { defaultBankPath, isDeniedHost, isValidName, normalizeHost, readBank, setCredential, updateBank } from './cred.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHROME_DIR = () => process.env.HJ_CHROME_DIR || join(homedir(), '.config', 'google-chrome')
const LOGIN_FILES = ['Login Data For Account', 'Login Data']

/** Read the "Chrome Safe Storage" key from the login keyring. Returns { ok, secret } or { ok: false, error }. */
export function chromeSafeStorageKey({ spawnImpl = spawnSync, python = process.env.HJ_PYTHON || 'python3' } = {}) {
  const out = spawnImpl(python, [join(HERE, 'chrome-key.py')], { encoding: 'utf8', timeout: 15000 })
  if (out.error) return { ok: false, error: `could not run ${python}: ${out.error.message}` }
  let parsed
  try { parsed = JSON.parse(String(out.stdout ?? '').trim().split('\n').at(-1) ?? '') } catch { return { ok: false, error: 'the keyring helper returned no usable answer' } }
  if (!parsed?.ok || typeof parsed.secret !== 'string' || !parsed.secret) return { ok: false, error: parsed?.error || 'Chrome Safe Storage could not be read from the keyring' }
  return { ok: true, secret: parsed.secret }
}

/** The AES key Chrome uses on Linux, derived from the Safe Storage secret. */
export function chromeKey(secret) {
  return pbkdf2Sync(String(secret ?? ''), 'saltysalt', 1, 16, 'sha1')
}

/** Decrypt one Chrome password buffer (v10 or v11) for the given host. Returns null when it cannot be read. */
export function decryptChromePassword(buffer, host, key) {
  try {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer ?? [])
    if (buf.length < 4 || !(buf.subarray(0, 3).equals(Buffer.from('v10')) || buf.subarray(0, 3).equals(Buffer.from('v11')))) return null
    const decipher = createDecipheriv('aes-128-cbc', key, Buffer.alloc(16, 0x20))
    decipher.setAutoPadding(false)
    let plain = Buffer.concat([decipher.update(buf.subarray(3)), decipher.final()])
    if (!plain.length) return null
    const pad = plain[plain.length - 1]
    if (pad < 1 || pad > 16) return null
    plain = plain.subarray(0, plain.length - pad)
    const digest = createHash('sha256').update(String(host ?? '')).digest()
    if (plain.length > 32) {
      if (plain.subarray(0, 32).equals(digest)) plain = plain.subarray(32)
      else if ([...plain.subarray(0, 32)].some((b) => b < 0x20 || b === 0x7f || b > 0x7e)) return null
    }
    const text = plain.toString('utf8')
    return text.length ? text : null
  } catch { return null }
}

function chromeProfiles(chromeDir) {
  if (!existsSync(chromeDir)) return []
  return readdirSync(chromeDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && (entry.name === 'Default' || /^Profile \d+$/.test(entry.name)))
    .map((entry) => join(chromeDir, entry.name))
    .sort((a, b) => a.localeCompare(b))
}

function chromeDate(value) {
  const n = Number(value)
  // Chrome stores microseconds since 1601-01-01; a small value is not a usable date.
  if (!Number.isFinite(n) || n <= 0) return ''
  return new Date((n / 1000) - 11644473600000).toISOString()
}

/** Read and decrypt saved Chrome logins from the profile databases. Never writes or logs a password. */
export function readChromeLogins({ chromeDir = CHROME_DIR(), secret, key = null, profiles = null } = {}) {
  if (!secret && !key) throw new Error('readChromeLogins needs the keyring secret or a key')
  const aesKey = key ?? chromeKey(secret)
  const dirs = Array.isArray(profiles) ? profiles : chromeProfiles(chromeDir)
  const found = []
  for (const profile of dirs) {
    for (const name of LOGIN_FILES) {
      const source = join(profile, name)
      if (!existsSync(source)) continue
      let work
      let db
      try {
        work = mkdtempSync(join(tmpdir(), 'hj-chrome-login-'))
        const copy = join(work, 'Login Data.sqlite')
        copyFileSync(source, copy)
        db = new DatabaseSync(copy)
        const rows = db.prepare('SELECT origin_url, username_value, password_value, CAST(date_last_used AS TEXT) AS date_last_used, CAST(date_created AS TEXT) AS date_created FROM logins').all()
        for (const row of rows) {
          let url
          try { url = new URL(String(row.origin_url ?? '')) } catch { continue }
          if (url.protocol !== 'http:' && url.protocol !== 'https:') continue
          const host = normalizeHost(url.hostname)
          const login = String(row.username_value ?? '').trim()
          if (!host || !login || !row.password_value) continue
          const password = decryptChromePassword(row.password_value, host, aesKey)
          if (!password) continue
          found.push({ host, origin: url.origin, login, password, used_at: chromeDate(row.date_last_used), created_at: chromeDate(row.date_created), profile: profile.split('/').at(-1), source: name })
        }
      } catch { /* an unreadable or locked profile is skipped; other profiles still import */ } finally {
        try { db?.close() } catch { /* already closed */ }
        if (work) rmSync(work, { recursive: true, force: true })
      }
    }
  }
  // One login per host and email; keep the most recently used copy.
  const byKey = new Map()
  for (const entry of found) {
    const k = `${entry.host}|${entry.login.toLowerCase()}`
    const prev = byKey.get(k)
    if (!prev || String(entry.used_at).localeCompare(String(prev.used_at)) > 0) byKey.set(k, entry)
  }
  return [...byKey.values()].sort((a, b) => a.host.localeCompare(b.host) || a.login.localeCompare(b.login))
}

function hostSlug(host) {
  return String(host).toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'site'
}
function loginSlug(login) {
  return String(login).toLowerCase().split('@')[0].replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'login'
}
function entryOnHost(entry, host) {
  return (Array.isArray(entry.hosts) ? entry.hosts : []).some((h) => normalizeHost(h) === host)
}
function uniqueName(bank, host, login, existing) {
  const base = `signin-${hostSlug(host)}`
  const taken = (name) => {
    const e = bank.entries[name]
    return Boolean(e) && !(entryOnHost(e, host) && (e.login ?? '').toLowerCase() === login)
  }
  if (!taken(base)) return base
  const withLogin = `${base}-${loginSlug(login)}`.slice(0, 64)
  if (!taken(withLogin) && isValidName(withLogin)) return withLogin
  for (let n = 2; n < 100; n += 1) {
    const candidate = `${base.slice(0, 58)}-${n}`
    if (!taken(candidate) && isValidName(candidate)) return candidate
  }
  throw new Error(`could not make a credential name for ${host}`)
}

/**
 * Import Chrome logins into the HaxJobs bank. Existing entries on the same host and login are updated in place; a new
 * login gets its own `signin-<host>` name. Denied sites are skipped. Pass `dryRun` to plan without writing.
 */
export function importChromeLogins({ bankPath = defaultBankPath(), chromeDir = CHROME_DIR(), secret, key = null, host = null, login = null, dryRun = false, now = new Date(), profiles = null } = {}) {
  if (!secret && !key) {
    const got = chromeSafeStorageKey()
    if (!got.ok) throw new Error(got.error)
    secret = got.secret
  }
  const wantedHost = host ? normalizeHost(host) : null
  if (host && !wantedHost) throw new Error('--host must be an exact site host such as careers.example.com')
  const wantedLogin = login ? String(login).trim().toLowerCase() : null
  const logins = readChromeLogins({ chromeDir, secret, key, profiles })
    .filter((item) => (!wantedHost || item.host === wantedHost) && (!wantedLogin || item.login.toLowerCase() === wantedLogin) && !isDeniedHost(item.host))
  let plan = []
  if (dryRun) {
    const bank = readBank(bankPath)
    plan = logins.map((item) => {
      const same = Object.values(bank.entries ?? {}).find((e) => entryOnHost(e, item.host) && (e.login ?? '').toLowerCase() === item.login.toLowerCase())
      return { host: item.host, login: item.login, name: same?.name ?? uniqueName(bank, item.host, item.login), action: same ? 'update' : 'add' }
    })
    return { ok: true, dry_run: true, found: logins.length, updated: plan.filter((x) => x.action === 'update').length, added: plan.filter((x) => x.action === 'add').length, entries: plan }
  }
  const out = updateBank(bankPath, (bank, at) => {
    let updated = 0, added = 0
    for (const item of logins) {
      const same = Object.values(bank.entries ?? {}).find((e) => entryOnHost(e, item.host) && (e.login ?? '').toLowerCase() === item.login.toLowerCase())
      if (same) {
        setCredential(bank, { name: same.name, hosts: same.hosts, login: same.login ?? item.login, value: item.password, made: 'owner_set', now: at })
        plan.push({ host: item.host, login: item.login, name: same.name, action: 'update' })
        updated += 1
      } else {
        const name = uniqueName(bank, item.host, item.login)
        setCredential(bank, { name, hosts: [item.host], login: item.login, value: item.password, made: 'owner_set', note: 'Imported from Chrome', now: at })
        plan.push({ host: item.host, login: item.login, name, action: 'add' })
        added += 1
      }
    }
    return { changed: updated + added > 0 }
  }, { now })
  return { ok: true, dry_run: false, found: logins.length, updated: out.updated ?? plan.filter((x) => x.action === 'update').length, added: out.added ?? plan.filter((x) => x.action === 'add').length, entries: plan }
}
