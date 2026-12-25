#!/usr/bin/env node
// The DSH upgrade loop, part 1: the port verdict. Written 13 December 2026 against desktop 2.0.25-next and kernel
// 0.2.3-alpha.4.
//
//   node harness/dsh/bin/port-verdict.mjs            the verdict (exit 1 when any surface is MISSING)
//   node harness/dsh/bin/port-verdict.mjs --json     the same verdict as JSON, with the evidence of every check
//
// An upgrade is judged by the surfaces HaxJobs ships on, listed once in `harness/dsh/surfaces.json`. A surface that
// goes MISSING is a port, not a patch: it is where the upgrade broke us, and the loop names it before the owner finds
// it in the window.
//
// What is checked, and where the evidence comes from:
//   rows      the composed HaxjobsDev tree, from `dsh --profile HaxjobsDev --patch dev.patch.yml --dump-config`.
//             Every row named must be there by id and name, enabled. `file:` names are compared through realpath,
//             because the checkout is reached both as HJHarness (a symlink) and as HJharness (the real folder).
//   services  a failed boot is the only boot that writes ~/.dsh/logs/startup-<stamp>-<id>.log (DSH writes startup
//             diagnostics on failure only). So the profile is booted on a free port with a short cap: with a log, a
//             service is MISSING when its plugin failed, is not active, or is observed waiting for that service;
//             without a log the boot was clean and services pass, saying so. There is no runtime activation query on
//             a headless boot, and this script does not invent one.
//   slots     the client slot declarations, which live in source rather than in a catalogue file: the installed
//             client packages' sources (read through the app's own Electron, which understands app.asar) plus the
//             app's own client sources (`harness/dsh/**/client.js`). A slot counts as declared when a source has
//             `"<slot>": { kind: ... }` (any quoting) and the evidence is that source path.
//
// Exit codes: 0 every surface is OK; 1 a surface is MISSING or the boot failed; 2 the script could not judge (no
// surfaces.json, no composed tree).
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dshFolder } from './dsh-app.mjs'
import { haxjobsDshHome } from './dsh-home.mjs'
import { guardSays, startVerdict } from './serve.mjs'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const SURFACES = join(REPO, 'harness', 'dsh', 'surfaces.json')
export const INSTALL = dshFolder()
export const DSH = process.env.DSH_BIN || 'dsh'
export const PROFILE = 'HaxjobsDev'
export const PATCH = 'harness/dsh/haxjobs/dev.patch.yml'
export const DSH_HOME = haxjobsDshHome({ env: process.env, home: homedir() })
export const LOGS = join(DSH_HOME, 'logs')

const BOOT_TIMEOUT_MS = Number(process.env.PORT_VERDICT_BOOT_MS) || 25000

/** `'x'` or `"x"` becomes x; anything else is trimmed only. */
export function unquote(value) {
  const text = String(value ?? '').trim()
  const m = /^(['"`])([\s\S]*)\1$/.exec(text)
  return m ? m[2] : text
}

/** A name as it should be compared: package names literally, `file:` paths and paths inside this code through realpath. */
export function normalizeName(value, repo = REPO) {
  let name = unquote(value)
  if (/^[\w.-]+\/.+\.js$/.test(name)) name = pathToFileURL(resolve(repo, name)).href
  if (!name.startsWith('file://')) return name
  let path
  try {
    path = fileURLToPath(name)
  } catch {
    return name
  }
  try {
    path = realpathSync(path)
  } catch {
    // A path that is gone is evidence of its own; compare the spelling.
  }
  return pathToFileURL(path).href
}

/** A dump value that may be a condition as well as `true`. Only a literal false means enabled. */
export function rowDisabled(row) {
  return row?.disabled != null && row.disabled !== 'false' && row.disabled !== false
}

/** The surfaces registry. Throws a sentence the caller can print when it is not there. */
export function readSurfaces(file = SURFACES) {
  if (!existsSync(file)) throw new Error(`${file} is missing; the lead writes it`)
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${file} is not JSON: ${error.message}`)
  }
  for (const key of ['rows', 'services', 'slots', 'forks']) {
    if (data[key] === undefined) data[key] = []
    if (!Array.isArray(data[key])) throw new Error(`${file} has no ${key} list`)
  }
  return data
}

/** The composed profile tree, printed by the installed CLI. Pure once the CLI text arrives. */
export function dumpComposed({ run = spawnSync, dsh = DSH, repo = REPO } = {}) {
  const report = run(dsh, ['--profile', PROFILE, '--patch', PATCH, '--dump-config'], {
    cwd: repo,
    env: { ...process.env, DSH_APP: INSTALL, DSH_HOME },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (report.error) throw new Error(`port-verdict: the composed tree was not readable: ${report.error.message}`)
  if (report.status !== 0) {
    throw new Error(`port-verdict: the composed tree was not readable: ${String(report.stderr ?? '').trim().slice(0, 600)}`)
  }
  if (!String(report.stdout ?? '').trim()) throw new Error('port-verdict: dsh --dump-config printed nothing')
  return String(report.stdout)
}

/** Rows of a composed tree, with the line each came from so the verdict can quote it. */
export function parseComposedConfig(text) {
  const lines = String(text ?? '').split('\n')
  const rows = []
  let current = null
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const id = /^\s*-\s+id:\s*(.+?)\s*$/.exec(line)
    if (id) {
      if (current) rows.push(current)
      current = { id: unquote(id[1]), name: null, disabled: null, line: index + 1 }
      continue
    }
    if (!current) continue
    if (current.name === null) {
      const name = /^\s+name:\s*(.+?)\s*$/.exec(line)
      if (name) {
        current.name = unquote(name[1])
        current.nameLine = index + 1
        current.nameText = line.trim()
        continue
      }
    }
    if (current.disabled === null) {
      const disabled = /^\s+disabled:\s*(.+?)\s*$/.exec(line)
      if (disabled) current.disabled = disabled[1].trim()
    }
  }
  if (current) rows.push(current)
  return { rows }
}

/** The startup failure report as a plain object. The message's summary and the plugin states are both read. */
export function parseStartupDiagnostics(text) {
  const raw = String(text ?? '')
  const failed = []
  const blocked = []
  const plugins = []
  const missingServices = []

  // The summary is a real multi-line message (the second, escaped copy inside [message] is ignored), and it is not
  // followed by a blank line: the stack starts straight after the table, so each section ends at its first
  // non-matching line.
  const lines = raw.split('\n')
  for (let index = 0; index < lines.length; index++) {
    if (/^\s*Failed plugins \(\d+\):/.test(lines[index])) {
      index++
      while (index < lines.length) {
        const id = /^[ \t]{2,}(\S+?)(?: \((required)\))?[ \t]*$/.exec(lines[index])
        const pkg = /^[ \t]+Package: (\S+)/.exec(lines[index + 1] ?? '')
        if (!id || !pkg) break
        failed.push({ id: id[1], required: Boolean(id[2]), module: pkg[1] })
        index += 2
        while (index < lines.length && lines[index].trim() !== '' &&
          !/^[ \t]{2,}\S+?(?: \((required)\))?[ \t]*$/.test(lines[index])) index++
      }
      continue
    }
    if (/^\s*Plugins waiting for services \(\d+\):/.test(lines[index])) {
      index++
      while (index < lines.length) {
        const row = /^[ \t]{2,}(\S+?)(?: \((required)\))?[ \t]{2,}(\S.*?)[ \t]*$/.exec(lines[index])
        if (!row) break
        if (row[1] === 'Plugin') {
          index++
          continue
        }
        blocked.push({ plugin: row[1], required: Boolean(row[2]),
          services: row[3].split(',').map((service) => service.trim()).filter(Boolean) })
        index++
      }
      continue
    }
  }

  const pluginEntry = /\{\n\s+id: ('[^']*'|"[^"]*"),\n\s+module: ('[^']*'|"[^"]*"),\n\s+version: [\s\S]*?,\n\s+state: ('[^']*'|"[^"]*"),/g
  let plugin
  while ((plugin = pluginEntry.exec(raw))) {
    plugins.push({ id: unquote(plugin[1]), module: unquote(plugin[2]), state: unquote(plugin[3]) })
  }

  const serviceEntry = /\{\n\s+consumer: ('[^']*'|"[^"]*"),\n\s+service: ('[^']*'|"[^"]*"),/g
  let service
  while ((service = serviceEntry.exec(raw))) {
    missingServices.push({ consumer: unquote(service[1]), service: unquote(service[2]) })
  }

  return {
    failed,
    blocked,
    plugins,
    missingServices,
    counts: { failed: failed.length, blocked: blocked.length, plugins: plugins.length },
  }
}

/** The client-package sources that declare slots, plus the app's own client sources. */
export function slotNeedles(slot) {
  const quotes = ['"', "'", '`']
  const needles = []
  for (const quote of quotes) {
    needles.push(`${quote}${slot}${quote}:{kind:`, `${quote}${slot}${quote}: { kind:`)
  }
  if (/^[A-Za-z_$][\w$]*$/.test(slot)) needles.push(`${slot}:{kind:`, `${slot}: { kind:`)
  return needles
}

/** Declarations of the given slots in `[{ source, text }]`. Pure: the test hands it fixture sources. */
export function findSlotDeclarations(slots, sources) {
  const hits = {}
  for (const slot of slots) hits[slot] = []
  for (const source of sources) {
    const text = String(source.text ?? '')
    for (const slot of slots) {
      if (hits[slot].length) continue
      for (const needle of slotNeedles(slot)) {
        if (text.includes(needle)) {
          hits[slot].push({ source: source.source, needle })
          break
        }
      }
    }
  }
  return hits
}

/** Every `client.js` under harness/dsh, which is where the app's own slot registrations live. */
export function readLocalSlotSources({ repo = REPO } = {}) {
  const sources = []
  const walk = (dir) => {
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git') walk(path)
        continue
      }
      if (entry.name !== 'client.js' && entry.name !== 'client.mjs') continue
      try {
        sources.push({ source: relativeTo(REPO, path), text: readFileSync(path, 'utf8') })
      } catch {
        // A file that cannot be read cannot declare a slot.
      }
    }
  }
  walk(join(repo, 'harness', 'dsh'))
  return sources
}

/** Read installed client package sources through the app's Electron, which understands asar. */
export function readInstalledSlotSources({ install = INSTALL, slots } = {}) {
  const patterns = Object.fromEntries(slots.map((slot) => [slot, slotNeedles(slot)]))
  const script = `
const fs = require('fs')
const root = ${JSON.stringify(join(install, 'resources', 'app.asar'))}
const patterns = ${JSON.stringify(patterns)}
const hits = {}
for (const slot of Object.keys(patterns)) hits[slot] = []
const exts = /\\.(js|mjs|cjs|ts|tsx|jsx)$/
const walk = (dir, rel) => {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    const path = dir + '/' + entry.name
    const name = rel + '/' + entry.name
    if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(path, name); continue }
    if (!exts.test(entry.name)) continue
    let text
    try { text = fs.readFileSync(path, 'utf8') } catch { continue }
    for (const slot of Object.keys(patterns)) {
      if (hits[slot].length) continue
      for (const needle of patterns[slot]) {
        if (text.includes(needle)) { hits[slot].push({ source: name, needle }); break }
      }
    }
  }
}
let packages = 0
const base = root + '/node_modules/@deepseek-ai'
for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
  if (!entry.isDirectory() || !entry.name.startsWith('dsh-client-')) continue
  packages++
  walk(base + '/' + entry.name, 'node_modules/@deepseek-ai/' + entry.name)
}
process.stdout.write(JSON.stringify({ packages, hits }))
`
  const report = spawnSync(join(install, 'dsh-desktop-next'), ['-e', script], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (report.error) throw new Error(`port-verdict: the installed client sources were not readable: ${report.error.message}`)
  if (report.status !== 0) {
    throw new Error(`port-verdict: the installed client sources were not readable: ${String(report.stderr ?? '').trim().slice(0, 400)}`)
  }
  const line = String(report.stdout ?? '').trim().split('\n').filter(Boolean).pop()
  if (!line) throw new Error('port-verdict: the installed source scan printed nothing')
  return JSON.parse(line)
}

/** Installed hits first (the upgrade's own sources), then the app's. */
export function mergeSlotHits(installed, local) {
  const merged = {}
  for (const [slot, hits] of Object.entries(installed ?? {})) {
    if (hits.length) merged[slot] = hits.map((hit) => ({ ...hit, where: 'installed' }))
  }
  for (const [slot, hits] of Object.entries(local ?? {})) {
    if (hits.length && !merged[slot]?.length) merged[slot] = hits.map((hit) => ({ ...hit, where: 'local' }))
  }
  return merged
}

/** Startup logs present now; the boot compares this list with the one after. */
function listStartupLogs(logs = LOGS) {
  try {
    return readdirSync(logs).filter((name) => name.startsWith('startup-') && name.endsWith('.log')).sort()
  } catch {
    return []
  }
}

function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms))
}

/** Boot the profile on a free port and read the startup diagnostics it writes, if it writes any. */
export async function bootProfile({ timeoutMs = BOOT_TIMEOUT_MS, port = 0, dsh = DSH, repo = REPO, logs = LOGS } = {}) {
  const before = new Set(listStartupLogs(logs))
  const started = Date.now()
  const child = spawn(dsh, ['--profile', PROFILE, '--patch', PATCH, '--host', '127.0.0.1', '--port', String(port), '--no-open'], {
    cwd: repo,
    env: { ...process.env, DSH_APP: INSTALL, DSH_HOME },
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let stdout = ''
  let stderr = ''
  let spawnError = null
  child.stdout?.setEncoding('utf8')
  child.stderr?.setEncoding('utf8')
  child.stdout?.on('data', (chunk) => { stdout += chunk })
  child.stderr?.on('data', (chunk) => { stderr += chunk })
  child.on('error', (error) => { spawnError = error })

  const ended = new Promise((done) => child.on('close', done))
  const outcome = await new Promise((done) => {
    const timer = setInterval(() => {
      if (spawnError) {
        clearInterval(timer)
        done('spawn-error')
      } else if (/dsh web: https?:\/\//.test(stdout)) {
        clearInterval(timer)
        done('listening')
      } else if (/startup failed/i.test(stderr)) {
        clearInterval(timer)
        done('failed')
      } else if (Date.now() - started > timeoutMs) {
        clearInterval(timer)
        done('timeout')
      }
    }, 100)
    ended.then(() => {
      clearInterval(timer)
      done('exited')
    })
  })

  // Plan 054: DSH serves without a plugin that did not load. hj-guard looks at every part and says which core or safety part is not
  // working, so wait for that, as the starter does with a version that was just chosen.
  const verdict = () => startVerdict({ says: guardSays(`${stdout}\n${stderr}`), link: outcome === 'listening', trial: true, waited: Date.now() - listening })
  const listening = Date.now()
  while (outcome === 'listening' && child.exitCode === null && verdict() === 'wait') await sleep(200)
  const unsafe = outcome === 'listening' ? verdict().stop ?? null : null

  // The app keeps running while it serves; stop it and its children. A failed boot has already exited.
  try {
    process.kill(-child.pid, 'SIGTERM')
  } catch {
    // already gone
  }
  await Promise.race([ended, sleep(1500)])
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {
    // already gone
  }

  // The printed URL carries the session token; it is worthless after the boot stops, but it is not evidence and does
  // not belong in a release record, so keep only the origin.
  const printedUrl = /dsh web: (https?:\/\/\S+)/.exec(stdout)?.[1] ?? null
  const url = printedUrl ? printedUrl.replace(/\?.*$/, '') : null
  const failedText = /startup failed/i.test(stderr)
  let diagnosticsPath = null
  if (failedText) {
    const printed = /Full diagnostics: (\S+\.log)/.exec(stderr)?.[1] ?? null
    if (printed && existsSync(printed)) diagnosticsPath = printed
    for (let attempt = 0; attempt < 10 && !diagnosticsPath; attempt++) {
      const fresh = listStartupLogs(logs).filter((name) => !before.has(name))
      if (fresh.length) diagnosticsPath = join(logs, fresh[0])
      else await sleep(200)
    }
  }
  let diagnostics = null
  if (diagnosticsPath) {
    try {
      diagnostics = parseStartupDiagnostics(readFileSync(diagnosticsPath, 'utf8'))
    } catch {
      diagnostics = { failed: [], blocked: [], plugins: [], missingServices: [], unreadable: true }
    }
  }
  const error = spawnError
    ? `dsh would not start: ${spawnError.message}`
    : url
      ? unsafe
      : `no "dsh web:" line within ${timeoutMs} ms (${outcome})`
  return {
    ok: Boolean(url) && !failedText && !unsafe,
    url,
    outcome,
    elapsedMs: Date.now() - started,
    clean: Boolean(url) && !failedText && !unsafe && diagnosticsPath === null,
    diagnosticsPath,
    diagnostics,
    error,
    tail: String(stderr).trim().split('\n').filter(Boolean).slice(-3).join('\n').slice(0, 600),
  }
}

const baseId = (id) => String(id ?? '').replace(/^include:/, '')

/** The row/services/slots verdicts for one surface group. Pure, so the fixtures can drive it. */
export function judgeSurface(name, surfaces, composed, boot, slotHits) {
  const byId = new Map(composed.rows.map((row) => [row.id, row]))
  const bootEvidence = boot?.url
    ? boot.diagnosticsPath
      ? `startup log ${boot.diagnosticsPath}`
      : `clean boot ${boot.url} (no startup diagnostics written)`
    : `boot failed: ${boot?.error ?? 'no "dsh web:" line'}`
  const checks = []

  for (const want of surfaces.rows.filter((row) => row.surface === name)) {
    const row = byId.get(want.id)
    if (!row) {
      checks.push({ kind: 'row', item: want.id, ok: false,
        evidence: `composed tree: ${composed.rows.length} rows, none with id ${want.id}` })
      continue
    }
    const evidence = `dump line ${row.nameLine ?? row.line}: ${row.nameText ?? `- id: ${row.id}`}`
    if (normalizeName(row.name ?? '') !== normalizeName(want.name)) {
      checks.push({ kind: 'row', item: want.id, ok: false,
        evidence: `${evidence}; row names ${unquote(row.name)} not ${want.name}` })
      continue
    }
    if (rowDisabled(row)) {
      checks.push({ kind: 'row', item: want.id, ok: false, evidence: `${evidence}; row is disabled (${row.disabled})` })
      continue
    }
    checks.push({ kind: 'row', item: want.id, ok: true, evidence })
  }

  const diagnostics = boot?.diagnostics ?? null
  for (const want of surfaces.services.filter((entry) => entry.surface === name)) {
    const row = byId.get(want.plugin)
    if (!row) {
      checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
        evidence: `composed tree: no row with id ${want.plugin}` })
      continue
    }
    const rowEvidence = `dump line ${row.nameLine ?? row.line}: ${row.nameText ?? `- id: ${row.id}`}`
    if (rowDisabled(row)) {
      checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
        evidence: `${rowEvidence}; row is disabled (${row.disabled})` })
      continue
    }
    if (diagnostics) {
      const failed = diagnostics.failed.find((entry) => baseId(entry.id) === want.plugin)
      if (failed) {
        checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
          evidence: `startup log ${boot.diagnosticsPath}: ${want.plugin} failed (${failed.module})` })
        continue
      }
      const waiting = diagnostics.blocked.find((entry) =>
        baseId(entry.plugin) === want.plugin && entry.services.includes(want.service))
      const observed = diagnostics.missingServices.find((entry) =>
        baseId(entry.consumer) === want.plugin && entry.service === want.service)
      if (waiting || observed) {
        checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
          evidence: `startup log ${boot.diagnosticsPath}: ${want.plugin} waits for ${want.service}` })
        continue
      }
      const state = diagnostics.plugins.find((entry) => baseId(entry.id) === want.plugin)
      if (state && state.state !== 'active') {
        checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
          evidence: `startup log ${boot.diagnosticsPath}: ${want.plugin} is ${state.state}` })
        continue
      }
      checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: true,
        evidence: `${rowEvidence}; not named failed or blocked in startup log ${boot.diagnosticsPath}` })
      continue
    }
    if (boot && boot.ok === false) {
      checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: false,
        evidence: `${rowEvidence}; the boot failed and wrote no startup diagnostics: ${boot.error ?? 'unknown'}` })
      continue
    }
    checks.push({ kind: 'service', item: `${want.service} (${want.plugin})`, ok: true,
      evidence: `${rowEvidence}; ${bootEvidence}` })
  }

  for (const want of surfaces.slots.filter((entry) => entry.surface === name)) {
    const found = slotHits?.[want.slot] ?? []
    if (!found.length) {
      checks.push({ kind: 'slot', item: want.slot, ok: false,
        evidence: 'no slot declaration in the installed client package sources or the app client sources' })
      continue
    }
    const hit = found[0]
    const where = hit.where === 'local' ? 'app client source' : 'installed client package source'
    checks.push({ kind: 'slot', item: want.slot, ok: true,
      evidence: `${where} ${hit.source}: ${hit.needle}` })
  }

  const rows = checks.filter((check) => check.kind === 'row')
  const services = checks.filter((check) => check.kind === 'service')
  const slots = checks.filter((check) => check.kind === 'slot')
  const missing = checks.filter((check) => !check.ok)
  return {
    name,
    ok: missing.length === 0,
    counts: { rows: rows.length, services: services.length, slots: slots.length },
    rows, services, slots,
    missing,
    evidence: checks.map((check) => `${check.kind === 'slot' ? check.item : `${check.kind} ${check.item}`}: ${check.evidence}`),
  }
}

/** The whole verdict. Pure: composed text, the boot result and the slot hits are all handed in. */
export function judgePort(surfaces, composed, boot, slotHits) {
  const names = [...new Set([
    ...surfaces.rows.map((row) => row.surface),
    ...surfaces.services.map((entry) => entry.surface),
    ...surfaces.slots.map((entry) => entry.surface),
  ])].filter(Boolean)
  const judged = names.map((name) => judgeSurface(name, surfaces, composed, boot, slotHits))
  const bootOk = boot?.ok === true && !boot?.diagnostics?.unreadable
  const ok = bootOk && judged.every((surface) => surface.ok)
  const missing = judged.filter((surface) => !surface.ok).map((surface) => surface.name)
  return {
    ok,
    boot: {
      ok: Boolean(boot?.ok),
      clean: Boolean(boot?.clean),
      url: boot?.url ?? null,
      diagnosticsPath: boot?.diagnosticsPath ?? null,
      failed: boot?.diagnostics?.failed ?? [],
      blocked: boot?.diagnostics?.blocked ?? [],
      error: boot?.error ?? null,
      elapsedMs: boot?.elapsedMs ?? null,
    },
    composed: { rows: composed.rows.length },
    surfaces: judged,
    note: ok
      ? `All ${judged.length} surfaces are in place on the composed HaxjobsDev profile.`
      : `MISSING: ${missing.length ? missing.join(', ') : 'the boot itself (no surface is at fault, the profile did not start clean)'}.`,
  }
}

function formatCounts(list) {
  return list.map((check) => check.item).join(', ')
}

/** One line per surface, as the release record wants it; details only for what is missing. */
export function formatPortVerdict(verdict) {
  const lines = []
  const boot = verdict.boot
  lines.push(boot.clean
    ? `port-verdict: boot ${PROFILE}: clean (${boot.url}; no startup diagnostics written)`
    : boot.ok
      ? `port-verdict: boot ${PROFILE}: started (${boot.url}; startup log ${boot.diagnosticsPath})`
      : `port-verdict: boot ${PROFILE}: failed (${boot.error ?? 'no "dsh web:" line'}` +
        `${boot.diagnosticsPath ? `; startup log ${boot.diagnosticsPath}` : ''})`)
  lines.push(`port-verdict: composed tree: ${verdict.composed.rows} rows (dsh --profile ${PROFILE} --patch ${PATCH} --dump-config)`)
  for (const surface of verdict.surfaces) {
    const state = surface.ok ? 'OK     ' : 'MISSING'
    lines.push(`${state} ${surface.name}: ${surface.counts.rows} rows (${formatCounts(surface.rows) || '-'}), ` +
      `${surface.counts.services} services (${formatCounts(surface.services) || '-'}), ` +
      `${surface.counts.slots} slots (${formatCounts(surface.slots) || '-'})`)
    for (const check of surface.missing) lines.push(`        ${check.kind} ${check.item}: ${check.evidence}`)
  }
  lines.push(verdict.ok ? `port-verdict: OK (${verdict.surfaces.length} surfaces)` :
    `port-verdict: MISSING - ${verdict.note}`)
  return lines.join('\n')
}

async function main() {
  const json = process.argv.includes('--json')
  const surfaces = readSurfaces()
  const composed = parseComposedConfig(dumpComposed())
  let boot
  try {
    boot = await bootProfile()
  } catch (error) {
    boot = { ok: false, error: error.message, diagnostics: null, diagnosticsPath: null }
  }
  const slots = surfaces.slots.map((entry) => entry.slot)
  const installed = slots.length ? readInstalledSlotSources({ slots }) : { packages: 0, hits: {} }
  const local = slots.length ? readLocalSlotSources() : []
  const slotHits = mergeSlotHits(installed.hits, findSlotDeclarations(slots, local))
  const verdict = judgePort(surfaces, composed, boot, slotHits)
  verdict.install = INSTALL
  verdict.slotCatalogue = { installedClientPackages: installed.packages, appClientFiles: local.length }
  console.log(formatPortVerdict(verdict))
  if (json) console.log(JSON.stringify(verdict, null, 2))
  process.exitCode = verdict.ok ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    console.error(error.message.startsWith('port-verdict:') ? error.message : `port-verdict: ${error.message}`)
    process.exit(2)
  }
}

/** A path under `root`, in forward-slash form; used for the app source evidence. */
function relativeTo(root, path) {
  return path.startsWith(root + '/') ? path.slice(root.length + 1) : path
}
