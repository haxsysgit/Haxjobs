// Plan 011 slice 3: where mail lives on this machine. Records are under the pack's mail folder
// (paths.mail, default campaign/mail/), which git ignores: it holds other people's names and addresses.
//
//   accounts.json            the inboxes: label, provider, host/port, user (written by the owner or by OAuth connect)
//   <label>/cursor.json      where the last read stopped: uidValidity, lastUid, synced_at
//   <label>/<yyyy-mm>/<id>.json   one record per message
//
// Plan 041 P0-9: the IMAP app passwords live outside the person folder, in the app's per-person secrets folder
// (<app home>/secrets/<person>/.secrets.env, the same folder as the Gmail tokens). A legacy campaign/mail/.secrets.env
// or campaign/mail/secrets.env is still read as a fallback with a warning; this code never writes a secret file.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { secretsDir as personSecretsDir } from '../home.mjs'
import { loadPerson } from '../person.mjs'
import { activeRun } from '../runcontext.mjs'

const LABEL = /^[a-z][a-z0-9-]{0,23}$/
const PROVIDERS = new Set(['imap', 'gmail', 'stub'])
export const MAIL_SECRETS_FILE = '.secrets.env'
const LEGACY_SECRET_FILES = ['.secrets.env', 'secrets.env']
const warnedLegacy = new Set()

/** Where the app keeps the mail app passwords for one person: <app home>/secrets/<id>/.secrets.env. */
export function mailSecretsPath(secretsDir) {
  return join(secretsDir, MAIL_SECRETS_FILE)
}

/** The app secrets folder for the person whose mail folder this is, or null when no home can be found safely. */
export function secretsDirForMail(mailDir) {
  if (!mailDir) return null
  let dir = resolve(String(mailDir))
  for (;;) {
    if (existsSync(join(dir, 'hax.person.json'))) {
      try {
        const person = loadPerson(dir)
        const parent = dirname(dir)
        let home = null
        if (process.env.HAXJOBS_HOME && process.env.HAXJOBS_HOME.trim()) home = resolve(process.env.HAXJOBS_HOME)
        else if (basename(parent) === 'people') {
          const candidate = dirname(parent)
          if (existsSync(join(candidate, 'haxjobs.json'))) home = candidate
        }
        return home ? personSecretsDir(person.person.id, home) : null
      } catch {
        return null
      }
    }
    const up = dirname(dir)
    if (up === dir) break
    dir = up
  }
  return null
}

function warnLegacy(file, primary, how, warn) {
  const target = primary ? `the app secrets folder at ${primary}` : 'the app secrets folder (<home>/secrets/<person>/.secrets.env)'
  const message = `mail: warning: legacy secrets file ${file} is inside the person folder and ${how}; move it to ${target} and delete the old file`
  if (typeof warn === 'function') { warn(message); return }
  if (warnedLegacy.has(message)) return
  warnedLegacy.add(message)
  console.error(message)
}

/** Reads accounts.json. Returns [] when there is none yet. Throws naming the problem, never a value. */
export function loadAccounts(mailDir) {
  const file = join(mailDir, 'accounts.json')
  if (!existsSync(file)) return []
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) } catch (err) { throw new Error(`mail: accounts.json is not valid JSON (${err.message})`) }
  const list = Array.isArray(raw) ? raw : raw.accounts
  if (!Array.isArray(list)) throw new Error('mail: accounts.json must hold a list of accounts, or { "accounts": [...] }')
  const seen = new Set()
  return list.map((a, i) => {
    const where = `accounts.json entry ${i + 1}`
    if (!a || typeof a !== 'object') throw new Error(`mail: ${where} is not an object`)
    if (!LABEL.test(a.label ?? '')) throw new Error(`mail: ${where} needs a label of lower-case letters, digits or hyphens (for example "apply"), never an address`)
    if (seen.has(a.label)) throw new Error(`mail: the label "${a.label}" is used twice`)
    seen.add(a.label)
    const provider = a.provider ?? 'imap'
    if (!PROVIDERS.has(provider)) throw new Error(`mail: ${where} ("${a.label}") has provider ${JSON.stringify(a.provider)}; it must be imap, gmail or stub`)
    if (typeof a.user !== 'string' || !a.user.includes('@')) throw new Error(`mail: ${where} ("${a.label}") needs user, the address to sign in as`)
    if ('password' in a) throw new Error(`mail: ${where} ("${a.label}") holds a password; app passwords go in the app secrets folder's .secrets.env only`)
    const host = a.host ?? (provider === 'imap' ? (/@(gmail|googlemail)\.com$/i.test(a.user) ? 'imap.gmail.com' : null) : null)
    if (provider === 'imap' && !host) throw new Error(`mail: ${where} ("${a.label}") needs host, the IMAP server`)
    return { label: a.label, user: a.user, provider, host, port: a.port ?? 993, secure: a.secure ?? true, mailboxes: a.mailboxes ?? ['INBOX'] }
  })
}

/** Writes accounts.json in its plain list shape after checking every entry through loadAccounts. */
export function writeAccounts(mailDir, accounts) {
  mkdirSync(mailDir, { recursive: true })
  const file = join(mailDir, 'accounts.json')
  // Validate the candidate text before replacing the file, so a bad entry never leaves a broken file behind.
  writeFileSync(`${file}.tmp`, JSON.stringify(accounts, null, 2) + '\n')
  try {
    loadAccountsFor(mailDir, `${file}.tmp`)
    renameSync(`${file}.tmp`, file)
  } catch (err) {
    rmSync(`${file}.tmp`, { force: true })
    throw err
  }
  return loadAccounts(mailDir)
}

function loadAccountsFor(mailDir, file) {
  // The same checks as loadAccounts, on the candidate file; loadAccounts always reads accounts.json.
  const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''))
  const list = Array.isArray(raw) ? raw : raw.accounts
  if (!Array.isArray(list)) throw new Error('mail: accounts.json must hold a list of accounts, or { "accounts": [...] }')
  const seen = new Set()
  for (const [i, a] of list.entries()) {
    const where = `accounts.json entry ${i + 1}`
    if (!a || typeof a !== 'object') throw new Error(`mail: ${where} is not an object`)
    if (!LABEL.test(a.label ?? '')) throw new Error(`mail: ${where} needs a label of lower-case letters, digits or hyphens (for example "apply"), never an address`)
    if (seen.has(a.label)) throw new Error(`mail: the label "${a.label}" is used twice`)
    seen.add(a.label)
    const provider = a.provider ?? 'imap'
    if (!PROVIDERS.has(provider)) throw new Error(`mail: ${where} ("${a.label}") has provider ${JSON.stringify(a.provider)}; it must be imap, gmail or stub`)
    if (typeof a.user !== 'string' || !a.user.includes('@')) throw new Error(`mail: ${where} ("${a.label}") needs user, the address to sign in as`)
    if ('password' in a) throw new Error(`mail: ${where} ("${a.label}") holds a password; app passwords go in the app secrets folder's .secrets.env only`)
    if (provider === 'imap' && !a.host && !/@(gmail|googlemail)\.com$/i.test(a.user)) throw new Error(`mail: ${where} ("${a.label}") needs host, the IMAP server`)
  }
}

/** Adds or replaces one account by label (used by the Gmail connect flow). Returns the checked account list. */
export function upsertAccount(mailDir, entry) {
  const file = join(mailDir, 'accounts.json')
  let raw = []
  if (existsSync(file)) {
    try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) } catch { raw = [] }
  }
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.accounts) ? raw.accounts : [])
  const at = list.findIndex((a) => a?.label === entry.label)
  if (at >= 0) list[at] = { ...list[at], ...entry }
  else list.push(entry)
  return writeAccounts(mailDir, list)
}

/** Removes one account by label (used when the person disconnects). Returns the checked account list. */
export function removeAccount(mailDir, label) {
  const file = join(mailDir, 'accounts.json')
  if (!existsSync(file)) return []
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) } catch { raw = [] }
  const list = (Array.isArray(raw) ? raw : (Array.isArray(raw?.accounts) ? raw.accounts : [])).filter((a) => a?.label !== label)
  return writeAccounts(mailDir, list)
}

/**
 * The app password for one label. Plan 041 P0-9: read from the app secrets folder (`secretsDir` when given, else the
 * person's app secrets folder found from `mailDir`). A legacy `.secrets.env` or `secrets.env` in the mail folder is
 * used only as a warned fallback. `options.warn` lets tests capture the warning. Only the fetch step calls this.
 */
export function secretFor(mailDir, label, { secretsDir = null, warn = null } = {}) {
  const key = `MAIL_PASSWORD_${label.toUpperCase().replace(/-/g, '_')}`
  const appDir = secretsDir ?? secretsDirForMail(mailDir)
  const primary = appDir ? mailSecretsPath(appDir) : null
  const existingPrimary = appDir ? [MAIL_SECRETS_FILE, 'secrets.env'].map((name) => join(appDir, name)).find((f) => existsSync(f)) ?? null : null
  const legacy = LEGACY_SECRET_FILES.map((name) => join(mailDir, name))
  const existingLegacy = legacy.find((f) => existsSync(f)) ?? null
  let file
  if (existingPrimary) {
    file = existingPrimary
    if (existingLegacy) warnLegacy(existingLegacy, existingPrimary, 'is ignored because the app secrets file exists', warn)
  } else if (existingLegacy) {
    file = existingLegacy
    warnLegacy(existingLegacy, primary, 'is used as a legacy fallback', warn)
  } else {
    throw new Error(`mail: no mail secrets file at ${primary ?? '<home>/secrets/<person>/.secrets.env'} (or legacy ${legacy[0]}); the owner adds ${key}=<app password> there`)
  }
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && m[1] === key) {
      const v = m[2].replace(/^["']|["']$/g, '').replace(/\s+/g, '') // Google shows app passwords in groups of four
      if (v) return v
    }
  }
  throw new Error(`mail: ${file} has no ${key}; the owner adds it`)
}

/** Whether a password is set for the label, without reading it into the caller. */
export function hasSecret(mailDir, label, options = {}) {
  try { secretFor(mailDir, label, options); return true } catch { return false }
}

export function readCursor(mailDir, label) {
  const file = join(mailDir, label, 'cursor.json')
  if (!existsSync(file)) return null
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

export function writeCursor(mailDir, label, cursor) {
  mkdirSync(join(mailDir, label), { recursive: true })
  writeFileSync(join(mailDir, label, 'cursor.json'), JSON.stringify(cursor, null, 2) + '\n')
}

/** A short, stable file id for a message: from its Message-ID header, or from account, mailbox and uid. */
export function recordId(messageId, fallback) {
  return createHash('sha256').update(messageId || fallback).digest('hex').slice(0, 16)
}

export function recordPath(mailDir, label, date, id) {
  const month = (date && !Number.isNaN(Date.parse(date)) ? new Date(date) : new Date()).toISOString().slice(0, 7)
  return join(mailDir, label, month, `${id}.json`)
}

/** Writes a record once. Returns false (and writes nothing) when it is already there. */
export function writeRecord(mailDir, record) {
  const file = recordPath(mailDir, record.account, record.date, record.id)
  if (existsSync(file)) return false
  mkdirSync(join(file, '..'), { recursive: true })
  let saved = record
  try {
    if (basename(dirname(resolve(mailDir))) === 'campaign' && !record.run) {
      const run = activeRun(dirname(dirname(resolve(mailDir))))
      if (run) saved = { ...record, run: run.run_id }
    }
  } catch { /* a mail record still saves when the run context cannot be read */ }
  writeFileSync(file, JSON.stringify(saved, null, 2) + '\n')
  return true
}

/** Every record for a label (or all labels), oldest first. */
export function listRecords(mailDir, label = null) {
  if (!existsSync(mailDir)) return []
  const labels = label ? [label] : readdirSync(mailDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
  const out = []
  for (const l of labels) {
    const dir = join(mailDir, l)
    if (!existsSync(dir)) continue
    for (const m of readdirSync(dir, { withFileTypes: true })) {
      if (!m.isDirectory() || !/^\d{4}-\d{2}$/.test(m.name)) continue
      for (const f of readdirSync(join(dir, m.name))) {
        if (!f.endsWith('.json')) continue
        try { out.push(JSON.parse(readFileSync(join(dir, m.name, f), 'utf8'))) } catch { /* reported by mail check later */ }
      }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

/** Updates the decision part of a record already written (stages 3 and 4 add to it; the mail itself never changes). */
export function updateRecord(mailDir, record, patch) {
  const file = recordPath(mailDir, record.account, record.date, record.id)
  const now = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : record
  let run = null
  try {
    if (basename(dirname(resolve(mailDir))) === 'campaign' && !now.run) run = activeRun(dirname(dirname(resolve(mailDir))))
  } catch { run = null }
  const next = { ...now, ...patch, ...(run ? { run: run.run_id } : {}) }
  writeFileSync(file, JSON.stringify(next, null, 2) + '\n')
  return next
}
