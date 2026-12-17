#!/usr/bin/env node
// serve.mjs: runs a HaxJobs profile's web server and keeps its current sign-in link, so `haxjobs-open` can open the
// app in its own window in one click (owner, 2026-12-08: "why thursday?"). DSH prints a new token on every start and
// has no option to fix it, so the link is read from DSH's own "dsh web: <url>" line.
//
//   node harness/dsh/bin/serve.mjs <dsh arguments...>     (the launch entries `haxjobs` and `haxjobs-dev` use this)
//
// The link is written to ~/.dsh/haxjobs-open/<profile>.url, readable by the owner only, and removed when the server
// stops. It is never printed anywhere else or logged by HaxJobs. Everything DSH prints is passed through unchanged.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const APP = process.env.DSH_APP || '/opt/DSH NEXT'
const args = process.argv.slice(2)
const at = args.indexOf('--profile')
const profile = at >= 0 ? args[at + 1] : null
if (!profile || !/^[A-Za-z0-9_-]+$/.test(profile)) {
  console.error('serve: pass --profile <name>')
  process.exit(2)
}

export const DIR = join(homedir(), '.dsh', 'haxjobs-open')
const file = join(DIR, `${profile}.url`)

const REPO = join(import.meta.dirname, '..', '..', '..')

// Plan 021: the app works in one person's folder under HAXJOBS_HOME, not in the code checkout. The profile decides the
// home (~/.haxjobs for Haxjobs, ~/.haxjobs-dev for HaxjobsDev) unless HAXJOBS_HOME is already set; the open person in
// haxjobs.json is the workspace, and the home itself before anyone is set up. The rows read these variables.
const HOME_FOR = { Haxjobs: '.haxjobs', HaxjobsDev: '.haxjobs-dev' }
const env = { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
if (!env.HAXJOBS_HOME) env.HAXJOBS_HOME = join(homedir(), HOME_FOR[profile] ?? '.haxjobs')
const HOME = env.HAXJOBS_HOME
let workspace = HOME
try {
  const settings = JSON.parse(readFileSync(join(HOME, 'haxjobs.json'), 'utf8').replace(/^\uFEFF/, ''))
  if (settings.open) workspace = join(HOME, 'people', settings.open)
} catch {
  // nothing set up yet: the home is the workspace, and hj init makes the first person
}
if (!existsSync(join(workspace, 'hax.person.json'))) workspace = HOME
env.HAXJOBS_HOME = HOME
env.HAXJOBS_WORKSPACE = workspace
env.HJ_WORKSPACE = workspace
env.HJ_CODE = REPO
console.error(`serve: ${profile} works in ${workspace} (code ${REPO})`)

// Plan 020: Hax reads the person's pack from PERSON.md every turn; bring it up to date with its sources before the
// server starts, so a rule changed in the pack is in the next session. Plan 021: AGENTS.md too, because DSH reads the
// instruction chain from the person folder itself (its .git marks the project root). A failure is said, not fatal.
try {
  const { instructions, agentRules } = await import(join(REPO, 'hj', 'lib', 'instructions.mjs'))
  if (existsSync(join(workspace, 'hax.person.json'))) {
    const r = instructions(workspace, { write: true })
    if (r.written) console.error(`serve: ${r.path} rewritten from the person's pack (${r.bytes} bytes)`)
    const a = agentRules(workspace, { write: true })
    if (a.written) console.error(`serve: ${a.path} rewritten from the code's rules (${a.bytes} bytes)`)
  }
  // Plan 035: the repo's campaign copy is archived read-only; do not rewrite files inside it. Fresh `hj` installs
  // without a campaign in the checkout still refresh their own pack.
  if (existsSync(join(REPO, 'hax.person.json')) && !existsSync(join(REPO, 'campaign', 'ARCHIVED.json'))) {
    const repo = instructions(REPO, { write: true })
    if (repo.written) console.error(`serve: ${repo.path} rewritten from the person's pack (${repo.bytes} bytes)`)
  }
} catch (error) {
  console.error(`serve: instruction files not refreshed: ${error.message}`)
}

const child = spawn(join(APP, 'dsh-desktop-next'), [join(APP, 'resources/app.asar/node_modules/@deepseek-ai/dsh/lib/bin.js'), ...args], {
  env,
  stdio: ['inherit', 'pipe', 'pipe'],
})

let carry = ''
// The link this run wrote; a later failed start must not remove a live server's link.
let URL_THIS_RUN = ''
function watch(chunk, out) {
  out.write(chunk)
  carry = (carry + chunk.toString('utf8')).slice(-4096)
  const m = carry.match(/dsh web: (http:\/\/[^\s]+\?token=[A-Za-z0-9_-]+)/)
  if (m) {
    mkdirSync(DIR, { recursive: true, mode: 0o700 })
    writeFileSync(file, `${m[1]}\n`, { mode: 0o600 })
    URL_THIS_RUN = m[1]
    carry = ''
  }
}
child.stdout.on('data', (c) => watch(c, process.stdout))
child.stderr.on('data', (c) => watch(c, process.stderr))

const stop = (sig) => () => child.kill(sig)
process.on('SIGINT', stop('SIGINT'))
process.on('SIGTERM', stop('SIGTERM'))
// Plan 031: a start that failed (the port was taken, say) must not delete the link of the server still running.
// The file is this run's to remove only while it still holds the link this run wrote.

child.on('exit', (code, signal) => {
  let current = ''
  try { current = readFileSync(file, 'utf8').trim() } catch { current = '' }
  if (URL_THIS_RUN && current === URL_THIS_RUN) rmSync(file, { force: true })
  process.exit(code ?? (signal ? 1 : 0))
})
