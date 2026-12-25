#!/usr/bin/env node
// The DSH upgrade loop, part 2: fork sync. Written 13 December 2026 against desktop 2.0.25-next and kernel
// 0.2.3-alpha.4.
//
//   node harness/dsh/bin/fork-sync.mjs            the fork report (exit 1 when a fork is over budget or DSH moved)
//   node harness/dsh/bin/fork-sync.mjs --json     the same report as JSON
//
// A fork is a copy of an installed DSH package's `src` tree inside this repo, with a declared line budget in
// `harness/dsh/surfaces.json`. The point of the budget is that an upgrade cannot quietly grow the divergence: every
// file that differs, is missing upstream, or is only upstream is counted, and the count is compared with the budget.
//
// The installed package's sources live inside the desktop app's app.asar, which plain Node cannot read, so they are
// read through the app's own Electron binary in run-as-Node mode, the route `harness/dsh/bin/upstream.mjs` takes. The
// local side is a plain folder walk: `<path>/src` when the fork keeps DSH's layout, the folder itself otherwise.
//
// Exit codes: 0 every fork within budget and the installed DSH is the proven one; 1 over budget or a version moved;
// 2 the script could not judge (no surfaces.json, no proven record, no installed sources).
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { INSTALL, REPO, readSurfaces } from './port-verdict.mjs'

export const PROVEN = join(REPO, 'harness', 'dsh', 'proven-dsh.json')
// Type notes (.d.ts) are never built, and only the npm packages ship them.
export const TEXT = /(?<!\.d)\.(?:js|mjs|cjs|ts|tsx|jsx|json|css|scss|md|yml|yaml)$/
const MAX_FILE_BYTES = 2 * 1024 * 1024

const relativeTo = (root, path) => {
  const base = resolve(root)
  return path === base || path.startsWith(base + sep) ? relative(base, path).split(sep).join('/') : path.split(sep).join('/')
}

/** The proven versions the last contract tests passed on. */
export function readProven(file = PROVEN) {
  if (!existsSync(file)) throw new Error(`${file} is missing; run: node harness/dsh/bin/upstream.mjs --write`)
  try {
    return JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw new Error(`${file} is not JSON: ${error.message}`)
  }
}

/** The installed app and kernel versions, through the Electron run-as-Node route upstream.mjs uses. */
export async function readInstalledVersions({ install = INSTALL } = {}) {
  const script = `
const fs = require('fs')
const root = ${JSON.stringify(join(install, 'resources', 'app.asar'))}
const read = (p) => { try { return JSON.parse(fs.readFileSync(root + '/' + p, 'utf8')) } catch { return null } }
const app = read('package.json')
const dsh = read('node_modules/@deepseek-ai/dsh/package.json')
process.stdout.write(JSON.stringify({ app: app && app.version, dsh: dsh && dsh.version }))
`
  const report = spawnSync(join(install, 'dsh-desktop-next'), ['-e', script], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
  })
  if (report.error) throw new Error(`fork-sync: the installed DSH was not readable: ${report.error.message}`)
  if (report.status !== 0) throw new Error(`fork-sync: the installed DSH was not readable: ${String(report.stderr ?? '').trim().slice(0, 400)}`)
  const line = String(report.stdout ?? '').trim().split('\n').filter(Boolean).pop()
  if (!line) throw new Error('fork-sync: DSH printed no version line')
  return JSON.parse(line)
}

/** One installed package's `src` tree, read through Electron: `{ version, files: [{ path, text }] }`. */
export function readInstalledSource(pkg, { install = INSTALL } = {}) {
  const script = `
const fs = require('fs')
const pkgRoot = ${JSON.stringify(join(install, 'resources', 'app.asar'))} + '/node_modules/' + ${JSON.stringify(pkg)}
let version = null
try { version = JSON.parse(fs.readFileSync(pkgRoot + '/package.json', 'utf8')).version ?? null } catch { version = null }
const files = []
const exts = new RegExp(${JSON.stringify(TEXT.source)})
const limit = ${MAX_FILE_BYTES}
const root = pkgRoot + '/src'
const walk = (dir, rel) => {
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return }
  for (const entry of entries) {
    const path = dir + '/' + entry.name
    const name = rel === '' ? entry.name : rel + '/' + entry.name
    if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(path, name); continue }
    if (!exts.test(entry.name)) continue
    let stat
    try { stat = fs.statSync(path) } catch { continue }
    if (stat.size > limit) continue
    try { files.push({ path: name, text: fs.readFileSync(path, 'utf8') }) } catch { continue }
  }
}
walk(root, '')
process.stdout.write(JSON.stringify({ version, root: 'src', files }))
`
  const report = spawnSync(join(install, 'dsh-desktop-next'), ['-e', script], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (report.error) throw new Error(`fork-sync: the installed sources of ${pkg} were not readable: ${report.error.message}`)
  if (report.status !== 0) {
    throw new Error(`fork-sync: the installed sources of ${pkg} were not readable: ${String(report.stderr ?? '').trim().slice(0, 400)}`)
  }
  const line = String(report.stdout ?? '').trim().split('\n').filter(Boolean).pop()
  if (!line) throw new Error(`fork-sync: the installed sources of ${pkg} printed nothing`)
  return JSON.parse(line)
}

/** A local fork's `src` tree: `{ root, files }`. Pure apart from the directory read. */
export function readLocalSource(dir) {
  const src = join(dir, 'src')
  const root = existsSync(src) ? src : dir
  const files = []
  const walk = (current) => {
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const path = join(current, entry.name)
      if (entry.isDirectory()) {
        if (entry.name !== 'node_modules' && entry.name !== '.git') walk(path)
        continue
      }
      if (!TEXT.test(entry.name)) continue
      let text
      try {
        if (statSync(path).size > MAX_FILE_BYTES) continue
        text = readFileSync(path, 'utf8')
      } catch {
        continue
      }
      files.push({ path: relativeTo(root, path), text })
    }
  }
  walk(root)
  return { root: relativeTo(REPO, root), files }
}

/** The edit distance of two line arrays, or -1 when it is above `maxD`. */
export function lineDistance(a, b, maxD = 20000) {
  const n = a.length
  const m = b.length
  if (n === 0) return m
  if (m === 0) return n
  const limit = Math.min(n + m, maxD)
  const v = new Map()
  v.set(1, 0)
  for (let d = 0; d <= limit; d++) {
    for (let k = -d; k <= d; k += 2) {
      const previous = v.get(k - 1) ?? -Infinity
      const next = v.get(k + 1) ?? -Infinity
      let x
      if (k === -d || (k !== d && previous < next)) x = next
      else x = previous + 1
      let y = x - k
      while (x < n && y < m && a[x] === b[y]) {
        x++
        y++
      }
      v.set(k, x)
      if (x >= n && y >= m) return d
    }
  }
  return -1
}

/** Lines added and removed between two texts. `approximate` is true when the cap hid the exact distance. */
export function lineDiff(before, after, { maxD = 20000 } = {}) {
  if (before === after) return { added: 0, removed: 0, changed: 0, exact: true }
  const a = String(before).split('\n')
  const b = String(after).split('\n')
  const distance = lineDistance(a, b, maxD)
  if (distance < 0) {
    return { added: b.length, removed: a.length, changed: a.length + b.length, exact: false }
  }
  const delta = b.length - a.length
  return { added: (distance + delta) / 2, removed: (distance - delta) / 2, changed: distance, exact: true }
}

/** File trees `[{ path, text }]` compared by path. Pure. */
export function diffTrees(ours, installed) {
  const mine = new Map((ours ?? []).map((file) => [file.path, file.text]))
  const theirs = new Map((installed ?? []).map((file) => [file.path, file.text]))
  const filesOnlyOurs = [...mine.keys()].filter((path) => !theirs.has(path)).sort()
  const filesOnlyUpstream = [...theirs.keys()].filter((path) => !mine.has(path)).sort()
  const filesChanged = []
  let differingLines = 0
  let exact = true
  for (const path of [...mine.keys()].filter((name) => theirs.has(name)).sort()) {
    if (mine.get(path) === theirs.get(path)) continue
    // Upstream is the before side, so `added` is what the fork adds and `removed` is what it takes away.
    const diff = lineDiff(theirs.get(path), mine.get(path))
    exact = exact && diff.exact
    filesChanged.push({ path, added: diff.added, removed: diff.removed })
    differingLines += diff.added + diff.removed
  }
  // A whole file only on one side is divergence too, and the budget exists to bound divergence: count its lines.
  const addedFileLines = filesOnlyOurs.reduce((sum, path) => sum + countLines(mine.get(path)), 0)
  const removedFileLines = filesOnlyUpstream.reduce((sum, path) => sum + countLines(theirs.get(path)), 0)
  const changedLines = differingLines + addedFileLines + removedFileLines
  return { filesOnlyOurs, filesOnlyUpstream, filesChanged, differingLines, addedFileLines, removedFileLines,
    changedLines, exact }
}

function countLines(text) {
  const value = String(text ?? '')
  if (value === '') return 0
  return value.split('\n').length - (value.endsWith('\n') ? 1 : 0)
}

/** One fork's verdict from its two trees. Pure: the test hands it fixture trees. */
export function judgeFork(fork, ours, installed, { installedVersion = null, installedError = null } = {}) {
  const budgetLines = Number.isFinite(Number(fork.budgetLines)) ? Number(fork.budgetLines) : null
  if (!ours) {
    return { ...fork, budgetLines, installedVersion, ok: false, error: `the fork's folder ${fork.path} is not in this checkout` }
  }
  if (!installed) {
    return { ...fork, budgetLines, installedVersion, ok: false,
      error: `the installed package ${fork.package} has no src tree to diff${installedError ? `: ${installedError}` : ''}` }
  }
  const diff = diffTrees(ours.files, installed.files)
  const overBudget = budgetLines === null || diff.changedLines > budgetLines
  return {
    ...fork,
    budgetLines,
    installedVersion: installedVersion ?? installed.version ?? null,
    root: ours.root,
    filesOurs: ours.files.length,
    filesUpstream: installed.files.length,
    ...diff,
    overBudget,
    ok: !overBudget,
    error: budgetLines === null ? 'the fork declares no budgetLines in surfaces.json' : null,
  }
}

/** The whole report. Pure: installed versions, proven versions and the trees are handed in. */
export function judgeForks(surfaces, { proven, installed, trees = {} }) {
  const versionMoved = (proven?.dsh ?? null) !== (installed?.dsh ?? null)
  const forks = (surfaces.forks ?? []).map((fork) => {
    const tree = trees[fork.path] ?? {}
    return judgeFork(fork, tree.ours ?? null, tree.installed ?? null,
      { installedVersion: tree.installedVersion ?? null, installedError: tree.installedError ?? null })
  })
  const ok = !versionMoved && forks.every((fork) => fork.ok)
  return {
    ok,
    versionMoved,
    installed: { dsh: installed?.dsh ?? null, app: installed?.app ?? null },
    proven: { dsh: proven?.dsh ?? null, app: proven?.app ?? null },
    forks,
    totalChangedLines: forks.reduce((sum, fork) => sum + (fork.changedLines ?? 0), 0),
    note: ok
      ? forks.length
        ? `All ${forks.length} forks are within budget and the installed DSH is the proven one (${installed?.dsh}).`
        : `No forks are declared, and the installed DSH is the proven one (${installed?.dsh}).`
      : versionMoved
        ? `The installed DSH moved: ${proven?.dsh ?? 'missing'} -> ${installed?.dsh ?? 'missing'}. Re-run the contract tests, then record it with upstream.mjs --write.`
        : `A fork is over budget: ${forks.filter((fork) => !fork.ok).map((fork) => fork.path).join(', ')}.`,
  }
}

const list = (items, empty = 'none') => (items.length ? items.join(', ') : empty)

/** The report as the terminal shows it: one block per fork, then one line saying whether the loop is clean. */
export function formatForkReport(report, surfaces) {
  const lines = []
  const moved = report.versionMoved ? '  (MOVED)' : ''
  lines.push(`fork-sync: installed DSH ${report.installed.dsh ?? 'missing'} (app ${report.installed.app ?? 'missing'}); ` +
    `proven ${report.proven.dsh ?? 'missing'} (app ${report.proven.app ?? 'missing'})${moved}`)
  if (!report.forks.length) {
    lines.push('fork-sync: no forks declared in harness/dsh/surfaces.json')
    if (surfaces?.forksNote) lines.push(`  ${surfaces.forksNote}`)
  }
  for (const fork of report.forks) {
    lines.push(`fork-sync: ${fork.path} (${fork.package}${fork.installedVersion ? ` ${fork.installedVersion}` : ''}, ` +
      `budget ${fork.budgetLines ?? 'missing'} lines)`)
    if (fork.error) {
      lines.push(`  ${fork.error}`)
      continue
    }
    lines.push(`  files only ours: ${fork.filesOnlyOurs.length}${fork.filesOnlyOurs.length ? ` (${list(fork.filesOnlyOurs)})` : ''}`)
    lines.push(`  files only upstream: ${fork.filesOnlyUpstream.length}${fork.filesOnlyUpstream.length ? ` (${list(fork.filesOnlyUpstream)})` : ''}`)
    lines.push(`  files differing: ${fork.filesChanged.length}${fork.filesChanged.length
      ? ` (${fork.filesChanged.map((file) => `${file.path} +${file.added} -${file.removed}`).join(', ')})` : ''}`)
    lines.push(`  changed lines: ${fork.changedLines} / ${fork.budgetLines} - ${fork.overBudget ? 'OVER BUDGET' : 'within'}` +
      ` (${fork.differingLines} differing, ${fork.addedFileLines} in files only ours, ${fork.removedFileLines} in files only upstream` +
      `${fork.exact ? '' : ', approximate'})`)
  }
  lines.push(report.ok ? `fork-sync: OK (${report.forks.length} fork${report.forks.length === 1 ? '' : 's'}, ` +
    `${report.totalChangedLines} changed lines)` : `fork-sync: FAILED - ${report.note}`)
  return lines.join('\n')
}

/** Read the two trees of every fork, through Electron for the installed side and the disk for ours. */
export function readForkTrees(surfaces, { install = INSTALL, repo = REPO } = {}) {
  const trees = {}
  for (const fork of surfaces.forks ?? []) {
    const dir = join(repo, fork.path)
    const ours = existsSync(dir) ? readLocalSource(dir) : null
    let installed = null
    let installedError = null
    try {
      installed = readInstalledSource(fork.package, { install })
    } catch (error) {
      installed = null
      installedError = error.message.replace(/^fork-sync: /, '')
    }
    trees[fork.path] = { ours, installed, installedVersion: installed?.version ?? null, installedError }
  }
  return trees
}

async function main() {
  const json = process.argv.includes('--json')
  const surfaces = readSurfaces()
  const proven = readProven()
  const installed = await readInstalledVersions()
  const trees = readForkTrees(surfaces)
  const report = judgeForks(surfaces, { proven, installed, trees })
  console.log(formatForkReport(report, surfaces))
  if (json) console.log(JSON.stringify(report, null, 2))
  process.exitCode = report.ok ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main()
  } catch (error) {
    console.error(error.message.startsWith('fork-sync:') ? error.message : `fork-sync: ${error.message}`)
    process.exit(2)
  }
}
