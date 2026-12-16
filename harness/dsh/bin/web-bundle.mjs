#!/usr/bin/env node
// Plan 018.5 S1: HaxJobs' web bundle is the installed DSH web app minus the rows the app does not use.
//
//   node harness/dsh/bin/web-bundle.mjs            rebuild harness/dsh/haxjobs-web/cordis.patch.yml
//   node harness/dsh/bin/web-bundle.mjs --check    say what differs and exit 1 (the build's own test)
//
// Why a generator: the 2.0.2x upgrade found the fork 43 rows behind upstream, and nobody could see it because the fork
// was a hand-edited copy. Here the copy is derived from the installed package on every build, so an upgrade is one
// run and its diff is exactly the rows that changed upstream. The cuts are the only hand-written part, and each names
// why it exists. Rows DSH itself switches off rather than removes (its host-plane tools and prompt, moved into the
// Agent presets) are not here either: they come from the shipped web-app patch's own tail, and the Hax presets decide
// which tools an Agent gets.
//
// The installed patch lives inside the desktop app's asar, which plain Node cannot read, so it is read through the
// app's own Electron binary in run-as-Node mode, the same route `harness/dsh/bin/upstream.mjs` takes.
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const OUT = join(REPO, 'harness', 'dsh', 'haxjobs-web', 'cordis.patch.yml')
export const INSTALL = process.env.DSH_APP || '/opt/DSH NEXT'
export const SHIPPED = 'node_modules/@deepseek-ai/dsh-web-app/cordis.patch.yml'

/**
 * Rows this bundle mounts in place of a shipped plugin (Plan 033): the conversation is HaxJobs' own fork of
 * `@deepseek-ai/dsh-client-ui-conversation` 0.3.0-rc.1, mounted by the checkout's file URL so no profile dependency
 * or link is needed. The row id keeps the `hj-*` convention; the client module id is the fork's package name.
 */
export const FORK_ROWS = [
  {
    replaces: 'ui-conversation',
    id: 'hj-conversation',
    url: pathToFileURL(join(REPO, 'harness', 'dsh', 'hj-conversation', 'lib', 'index.js')).href,
    why: 'DSH 0.3.0-rc.1 conversation fork with the HaxJobs compact composer (harness/dsh/hj-conversation)',
  },
  {
    replaces: 'ui-sidebar',
    id: 'hj-sidebar',
    url: pathToFileURL(join(REPO, 'harness', 'dsh', 'hj-sidebar', 'lib', 'index.js')).href,
    why: 'DSH 0.3.0-rc.1 sidebar fork with every New session control removed: the person has one Hax (harness/dsh/hj-sidebar)',
  },
]

/** The rows HaxJobs does not carry, and why. A row here leaves the roster completely. */
export const CUTS = [
  ['terminal-controller', 'the terminal; Hax has no shell in the app'],
  ['ui-schedule', 'DSH\'s Automation tasks page in the column (Plan 032 S1: eight places only); Hax\'s schedule stays on the host'],
  ['entry-customization', 'the column\'s More menu for pinning DSH panels (Plan 032 S1: eight places only)'],
  ['ui-sidebar-browser', 'the right sidebar\'s browser tab'],
  ['ui-sidebar-terminal', 'the right sidebar\'s terminal tab'],
  ['ui-sidebar-files', 'the right sidebar\'s file tree'],
  ['ui-plugin-manager', 'the Plugins page; the app does not manage plugins from inside itself'],
  ['ui-connector-account', 'connector accounts on that page'],
  ['mcp-account', 'MCP connector accounts and their OAuth registration'],
  ['ui-brand-official', 'DSH\'s whale brand frame; HaxJobs draws its own'],
  ['message-feedback', 'DSH\'s message feedback records'],
  ['ui-message-feedback', 'the feedback controls behind Dislike and /feedback'],
  ['action-cards', 'DSH\'s action cards; Hax\'s own views take their place'],
  ['client-ui-action-cards', 'the card renderer'],
  ['creation-recommendations', 'DSH\'s personalized recommendations'],
  ['client-ui-creation-recommendations', 'their card renderer'],
  ['plugin-recommendations', 'DSH\'s plugin recommendations'],
  ['client-ui-plugin-recommendations', 'their card renderer'],
  ['ui-workflow-run', 'workflow runs drawn as chat nodes; Hax runs its own tasks'],
  ['ui-deliverables', 'the coding changed-files card; HaxJobs draws its own receipts and does not review code diffs'],
  ['workspace-changes', 'git working-tree snapshots for that card; the app does not review code changes'],
  ['ui-agent-team', 'agent teams; Hax does not use DSH teams'],
  ['ui-session-panel', 'the session panel; the app\'s own pages take its place'],
  ['ui-agent-preset', 'the preset chip; Hax is the only mode'],
  ['ui-settings-shell', 'the settings shell; the app keeps the settings pages it uses'],
  ['device-hub', 'the desktop\'s device pairing host; the app never pairs a device'],
  ['ui-device-info', 'its pair-a-device settings row'],
  ['deepseek-chat-import', 'DeepSeek chat-history import; the app imports nothing from a chat archive'],
  ['tool-session-control', 'the session_send_message tool; Hax answers in the chat it was asked in'],
]

const HEADER = `# HaxJobs' web bundle: the installed DSH web app, minus the rows this app does not use.
#
# GENERATED. Do not edit. \`node harness/dsh/bin/web-bundle.mjs\` writes it from
# \`@deepseek-ai/dsh-web-app/cordis.patch.yml\` in the installed DSH, applying the cut list in that script.
# \`node harness/dsh/bin/web-bundle.mjs --check\` says what differs, which is also the test that catches an upgrade
# that moved this bundle (Plan 018.5 S1, 2026-12-12: the 0.2.2 fork had fallen 43 rows behind and nobody could see it).
#
# Rows DSH switches off in its own tail below (its host-plane tools and prompt, moved into presets) stay as shipped;
# the Hax presets decide which tools an Agent gets.
# The cut lines below are the only hand-written part; each names why.
#
# Generated from dsh-web-app DSH_PLACEHOLDER.
`

/** Split a patch body into blocks, each with the comment lines that introduce it. */
function blocks(lines) {
  const out = []
  let pending = []
  let current = null
  for (const line of lines) {
    if (/^    - id: /.test(line)) {
      if (current) out.push(current)
      current = { id: line.replace(/^    - id: /, '').trim(), lines: [...pending, line] }
      pending = []
      continue
    }
    if (/^- /.test(line)) {
      // A top-level row ends the insert section; hand the rest back to the caller.
      if (current) out.push(current)
      out.push({ tail: [...pending, line], tailStart: true })
      pending = []
      current = null
      continue
    }
    if (current) current.lines.push(line)
    else pending.push(line)
  }
  if (current) out.push(current)
  if (pending.length) out.push({ trailing: pending })
  return out
}

/** The bundle text for a given installed patch. Pure, so the test can compare without touching the disk. */
export function build(installed, { version = 'unknown', forkRows = FORK_ROWS } = {}) {
  const lines = installed.split('\n')
  const at = lines.findIndex((l) => l === '- insert:')
  if (at < 0) throw new Error('web-bundle: the installed patch has no "- insert:" section')
  const prologue = lines.slice(0, at + 1).filter((l) => !/^# Generated from|^# GENERATED/.test(l))
  const parts = blocks(lines.slice(at + 1))
  const why = new Map(CUTS)
  const out = []
  let run = []
  let inTail = false
  const flush = () => {
    if (!run.length) return
    const ids = run.join(', ')
    const reasons = run.map((id) => why.get(id)).join('; ')
    out.push(`    # Cut by HaxJobs (Plan 018.5 S1): ${ids}. ${reasons}.`)
    run = []
  }
  for (const part of parts) {
    if (part.tailStart) {
      flush()
      inTail = true
      out.push(...part.tail)
      continue
    }
    if (part.trailing) {
      flush()
      out.push(...part.trailing)
      continue
    }
    if (inTail) {
      out.push(...part.lines)
      continue
    }
    const fork = forkRows.find((row) => row.replaces === part.id)
    if (fork !== undefined) {
      flush()
      out.push(`    # Forked by HaxJobs (Plan 033): ${part.id} -> ${fork.id}. ${fork.why}.`)
      for (const line of part.lines) {
        if (/^\s*- id:\s*/.test(line)) out.push(line.replace(`- id: ${part.id}`, `- id: ${fork.id}`))
        else if (/^\s+name:\s*/.test(line)) out.push(`      name: '${fork.url}'`)
        else out.push(line)
      }
      continue
    }
    if (why.has(part.id)) {
      run.push(part.id)
      continue
    }
    flush()
    out.push(...part.lines)
  }
  flush()
  const header = HEADER.replace('DSH_PLACEHOLDER', version)
  return header + '\n' + prologue.join('\n') + '\n' + out.join('\n').replace(/\n+$/, '') + '\n'
}

/** Read the installed web-app patch through the app's Electron binary, which understands asar. */
export function readInstalled({ install = INSTALL, run = spawnSync } = {}) {
  const path = join(install, 'resources', 'app.asar', SHIPPED)
  const report = spawnSync(join(install, 'dsh-desktop-next'), ['-e', `
const fs = require('fs')
const read = (p) => fs.readFileSync(p, 'utf8')
const version = JSON.parse(read(${JSON.stringify(join(install, 'resources', 'app.asar', 'node_modules/@deepseek-ai/dsh-web-app/package.json'))})).version
process.stdout.write(JSON.stringify({ version, patch: read(${JSON.stringify(path)}) }))
`], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })
  if (report.error) throw new Error(`web-bundle: DSH was not readable: ${report.error.message}`)
  if (report.status !== 0) throw new Error(`web-bundle: DSH was not readable: ${(report.stderr ?? '').trim().slice(0, 400)}`)
  const line = String(report.stdout ?? '').trim().split('\n').filter(Boolean).pop()
  if (!line) throw new Error('web-bundle: DSH printed nothing')
  return JSON.parse(line)
}

/** The cut rows a composed tree still names, for the boot test: [] when the bundle is applied. */
export function cutIds() {
  return CUTS.map(([id]) => id)
}

const main = () => {
  const check = process.argv.includes('--check')
  const { version, patch } = readInstalled()
  const next = build(patch, { version })
  let current = ''
  try {
    current = readFileSync(OUT, 'utf8')
  } catch {
    current = ''
  }
  if (next === current) {
    console.log(`web-bundle: current (dsh-web-app ${version}, ${cutIds().length} rows cut)`)
    return
  }
  if (check) {
    const a = current.split('\n')
    const b = next.split('\n')
    const first = a.findIndex((l, i) => l !== b[i])
    console.error(`web-bundle: harness/dsh/haxjobs-web/cordis.patch.yml is not current (dsh-web-app ${version}).`)
    console.error(`  first difference at line ${first + 1}:`)
    console.error(`  file:  ${JSON.stringify(a[first] ?? '(end)').slice(0, 200)}`)
    console.error(`  built: ${JSON.stringify(b[first] ?? '(end)').slice(0, 200)}`)
    console.error('  run: node harness/dsh/bin/web-bundle.mjs')
    process.exit(1)
  }
  writeFileSync(OUT, next)
  console.log(`web-bundle: wrote harness/dsh/haxjobs-web/cordis.patch.yml from dsh-web-app ${version}, ${cutIds().length} rows cut`)
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) main()
