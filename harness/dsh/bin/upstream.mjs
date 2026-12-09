#!/usr/bin/env node
// Plan 018 slice 11, built in Plan 024 slice 9: the DSH drift check. Compares the installed DSH with the versions HaxJobs'
// hooks were last proven on and, on a difference, names every hook package with its version before and after and says to
// run the contract tests. `promote.mjs --check` includes it.
//
//   node harness/dsh/bin/upstream.mjs            the check (exit 1 when the installed DSH differs)
//   node harness/dsh/bin/upstream.mjs --json     the check as JSON
//   node harness/dsh/bin/upstream.mjs --write    record the installed versions after the contract tests pass
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const PROVEN = join(REPO, 'harness', 'dsh', 'proven-dsh.json')
export const INSTALL = '/opt/DSH NEXT'
export const HOOKS = ['dsh-tools', 'dsh-agent', 'dsh-agent-loop', 'dsh-system-prompt', 'dsh-skill', 'dsh-subagent', 'dsh-schedule', 'dsh-goal']
const ELECTRON = join(INSTALL, 'dsh-desktop-next')

export function readProven(file = PROVEN) {
  return JSON.parse(readFileSync(file, 'utf8'))
}

/** The installed app's version and the hook package versions, read through Electron's asar support. */
export function readInstalled({ install = INSTALL, run = spawnSync } = {}) {
  const asar = join(install, 'resources', 'app.asar')
  const script = `
const fs = require('fs')
const root = ${JSON.stringify(asar)}
const read = (p) => { try { return JSON.parse(fs.readFileSync(root + '/' + p, 'utf8')) } catch { return null } }
const app = read('package.json')
const dsh = read('node_modules/@deepseek-ai/dsh/package.json')
const packages = {}
for (const h of ${JSON.stringify(HOOKS)}) { const j = read('node_modules/@deepseek-ai/' + h + '/package.json'); packages[h] = j ? j.version : null }
console.log(JSON.stringify({ app: app && app.version, dsh: dsh && dsh.version, packages }))
`
  const r = run(join(install, 'dsh-desktop-next'), ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8' })
  if (r.error) throw new Error(`upstream: DSH was not readable: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`upstream: DSH was not readable: ${(r.stderr ?? '').trim().slice(0, 400)}`)
  const line = String(r.stdout ?? '').trim().split('\n').filter(Boolean).pop()
  if (!line) throw new Error('upstream: DSH printed no version line')
  return JSON.parse(line)
}

/** Compare the recorded versions with the installed ones. Pure: both sides are plain objects. */
export function check(proven = readProven(), installed = readInstalled()) {
  const packages = HOOKS.map((name) => ({
    name,
    before: proven?.packages?.[name] ?? null,
    after: installed?.packages?.[name] ?? null,
    changed: (proven?.packages?.[name] ?? null) !== (installed?.packages?.[name] ?? null),
  }))
  const dsh = { before: proven?.dsh ?? null, after: installed?.dsh ?? null, changed: (proven?.dsh ?? null) !== (installed?.dsh ?? null) }
  const changed = dsh.changed || packages.some((p) => p.changed)
  return {
    changed,
    app: { before: proven?.app ?? null, after: installed?.app ?? null },
    dsh,
    packages,
    note: changed
      ? 'The installed DSH differs from the proven one. Run the plugin contract tests and the site-guidance scenario before promoting; then record the new versions with upstream.mjs --write.'
      : `The DSH hooks HaxJobs rests on are the proven ones (${dsh.after}).`,
  }
}

export function formatCheck(result) {
  if (!result.changed) return `DSH drift: ok. ${result.note}`
  return [
    'DSH drift: the installed DSH differs from the proven one.',
    `  app: ${result.app.before ?? 'missing'} -> ${result.app.after ?? 'missing'}${result.app.before === result.app.after ? '' : '  (changed)'}`,
    `  dsh: ${result.dsh.before ?? 'missing'} -> ${result.dsh.after ?? 'missing'}${result.dsh.changed ? '  (changed)' : ''}`,
    ...result.packages.map((p) => `  ${p.name}: ${p.before ?? 'missing'} -> ${p.after ?? 'missing'}${p.changed ? '  (changed)' : ''}`),
    `  ${result.note}`,
  ].join('\n')
}

function main() {
  const arg = process.argv[2] ?? '--check'
  if (arg === '--write') {
    const installed = readInstalled()
    writeFileSync(PROVEN, JSON.stringify({
      schema: 'hax.dsh-proven/1',
      app: installed.app,
      dsh: installed.dsh,
      packages: installed.packages,
      proven_at: new Date().toISOString().slice(0, 10),
      note: 'The versions HaxJobs\' hooks were last proven on. After a DSH update, run the plugin contract tests and the site-guidance scenario, then record the new versions with upstream.mjs --write.',
    }, null, 2) + '\n')
    console.log(`recorded DSH ${installed.dsh} (${installed.app}) and ${HOOKS.length} hooks`)
    return
  }
  const result = check(readProven(), readInstalled())
  console.log(formatCheck(result))
  if (arg === '--json') console.log(JSON.stringify(result, null, 2))
  if (result.changed) process.exitCode = 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main() } catch (error) { console.error(error.message); process.exit(1) }
}
