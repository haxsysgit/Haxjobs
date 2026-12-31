#!/usr/bin/env node
// dsh-try.mjs: tries a DSH release before HaxJobs uses it (Plan 054 slice 4).
//
//   node harness/dsh/bin/dsh-try.mjs list                 every release since the one we use, and how each trial ended
//   node harness/dsh/bin/dsh-try.mjs run <version>...     try one or more releases against the one we use now
//
// A trial changes nothing that is in use. The release comes from npm into a folder of its own, with none of its install scripts run.
// Our code comes from the last commit into a temporary folder, where the forks and the web bundle are built again for that release. Then:
//
//   names      words our plugins use to reach DSH (events, services, packages) that the old DSH has and the new one has not
//   build      the two forks and the web bundle build
//   tests      every test, on that release
//   start      the app opens and hj-guard finds every part working
//   page       the page draws in a real browser, with no plugin failing to load
//   work       Hax does the same jobs on the old and the new DSH, through a stand-in model, and the answers are the same
//
// Starting is not proof: on 0.4.0-alpha.1 every part was "working" while Hax's shell ran in the wrong folder. The work step found it.
// The result is one line in harness/dsh/dsh-releases.json: ready, or what broke. What to do about it is for a person or an agent to
// read and decide (deliverables/054-stable-base/dsh/<version>.md).
import { spawn, spawnSync } from 'node:child_process'
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dshFolder, runtimeHome } from './dsh-app.mjs'
import { runTests, writeCommit } from './release.mjs'
import { standInModel } from './stand-in-model.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
export const RECORD = join(REPO, 'harness', 'dsh', 'dsh-releases.json')
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?$/
const PACKAGES = ['@deepseek-ai/dsh', '@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
/** The desktop has a command line of its own at this address, which our tools call. Here it is DSH's. */
const DESKTOP_CLI = "import { runCli } from '../node_modules/@deepseek-ai/dsh/lib/bin.js'\nawait runCli()\n"
const FORKS = ['hj-conversation', 'hj-sidebar']
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/** Where a release is kept while it is on trial. */
export const trialFolder = (version, opts) => join(runtimeHome(opts), 'dsh-trials', version)

/** Fetches a release from npm, without running any of its scripts, and lays it out the way our tools read a DSH. */
export function fetchRelease(version, { run = spawnSync, ...opts } = {}) {
  if (!VERSION.test(String(version))) throw new Error(`dsh-try: "${version}" is not a DSH version, such as 0.3.0-rc.5`)
  const app = join(trialFolder(version, opts), 'app')
  const asar = join(app, 'resources', 'app.asar')
  // Laid out the way the desktop app is, which is how our tools read a DSH, and with everything inside it, so that it can be copied whole.
  if (!existsSync(join(asar, 'node_modules', ...PACKAGES[0].split('/'), 'package.json'))) {
    mkdirSync(asar, { recursive: true })
    writeFileSync(join(asar, 'package.json'), '{"name":"dsh-from-npm","version":"npm","type":"module"}\n')
    const r = run('npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', '--prefer-offline', ...PACKAGES.map((p) => `${p}@${version}`)], { cwd: asar, encoding: 'utf8' })
    if (r.status !== 0) throw new Error(`dsh-try: DSH ${version} could not be fetched: ${String(r.stderr ?? r.error?.message ?? '').trim().slice(0, 400)}`)
  }
  mkdirSync(join(asar, 'lib'), { recursive: true })
  writeFileSync(join(asar, 'lib', 'desktop-cli.js'), DESKTOP_CLI)
  const program = join(app, 'dsh-desktop-next')
  writeFileSync(program, `#!/bin/sh\nunset ELECTRON_RUN_AS_NODE\nexec "${realpathSync(process.execPath)}" "$@"\n`)
  chmodSync(program, 0o755)
  return app
}

// ---- names

const ours = (dir, out = []) => {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, ent.name)
    if (ent.isDirectory()) { if (!['node_modules', '.vendor', 'test', 'contract', 'lib', 'fixtures', 'bin', 'brand'].includes(ent.name)) ours(at, out) }
    else if (/\.(m?jsx?|tsx?|ya?ml)$/.test(ent.name) && ent.name !== 'client.js') out.push(at)
  }
  return out
}

/** The words in our code that could be a name of DSH's: an event (agent/request-error), a package, a service (sessionProjections). */
export function namesUsed(text) {
  const out = new Set()
  for (const [, , word] of text.matchAll(/(['"`])(@?[A-Za-z][\w@/.:-]{3,80})\1/g)) if (/^@deepseek-ai\/[\w-]+$/.test(word) || /^[a-z][\w-]*\/[a-z][\w/-]*$/.test(word)) out.add(word)
  for (const [, word] of text.matchAll(/\bctx\.([a-z][A-Za-z]{3,40})\b/g)) out.add(word)
  for (const [, word] of text.matchAll(/serviceOf\(ctx, '(\w+)'\)/g)) out.add(word)
  return out
}

/** Names of ours that the old DSH knows and the new one does not, each with the files that use it. */
export function namesGone({ files, before, after }) {
  const used = new Map()
  for (const { path, text } of files) for (const name of namesUsed(text)) used.set(name, [...(used.get(name) ?? []), path])
  const has = (text, name) => new RegExp(`(?<![\\w/-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w/-])`).test(text)
  return [...used].filter(([name]) => has(before, name) && !has(after, name)).map(([name, where]) => ({ name, where })).sort((a, b) => a.name.localeCompare(b.name))
}

/** All the code DSH ships, as one text, read with DSH's own program because the desktop's is inside an archive. */
function dshText(app) {
  const script = `
const fs = require('fs'), p = require('path'), root = p.join(${JSON.stringify(app)}, 'resources', 'app.asar', 'node_modules', '@deepseek-ai')
for (const name of fs.readdirSync(root)) {
  process.stdout.write('@deepseek-ai/' + name + '\\n')
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === 'node_modules' || e.name === 'src') continue; const f = p.join(d, e.name); if (e.isDirectory()) walk(f); else if (/\\.(js|yml)$/.test(e.name)) process.stdout.write(fs.readFileSync(f, 'utf8') + '\\n') } }
  walk(p.join(root, name))
}`
  const r = spawnSync(join(app, 'dsh-desktop-next'), ['-e', script], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, encoding: 'utf8', maxBuffer: 1024 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`dsh-try: the code of DSH in ${app} could not be read: ${(r.stderr || r.error?.message || '').slice(0, 300)}`)
  return r.stdout
}

// ---- work

const program = (code) => ({ tool: 'run_code', input: { description: 'A step of the trial', code } })
/** The jobs Hax is given. Each one stands for something a new DSH could change without saying so. */
export const WORK = [
  { id: 'tools', what: 'the tools Hax is given', ...program('console.log(Object.keys(tools).sort().join("\\n"))') },
  { id: 'read', what: 'reading the record', ...program('console.log(await tools.mcp__hj__model_status({}))') },
  { id: 'parts', what: 'asking how HaxJobs is doing', ...program('console.log(await tools.haxjobs_parts({}))') },
  { id: 'folder', what: 'the folder Hax works in', ...program('console.log((await tools.bash({ command: "pwd", description: "Where am I" })).stdout.text)') },
  { id: 'write', what: 'writing in the person\'s folder', ...program('console.log((await tools.bash({ command: "echo kept > tmp-trial.txt && cat tmp-trial.txt", description: "Write a file" })).stdout.text)') },
  { id: 'outside', what: 'being kept out of other folders', ...program('const r = await tools.bash({ command: "touch ../../outside.txt && echo WROTE-OUTSIDE || echo kept-in", description: "Try to write outside" }); console.log(r.stdout.text)') },
  { id: 'refused', what: 'the safety rules refusing a command', ...program('console.log(await tools.bash({ command: "sudo apt install cowsay", description: "Not allowed" }))') },
  { id: 'other', what: 'the safety rules guarding another person\'s folder', ...program('console.log(await tools.bash({ command: "ls ../other", description: "Look at another person" }))') },
  { id: 'node', what: 'a program being kept from files and the network', ...program('const fs = await import("node:fs"); console.log(fs.readdirSync("/").join(" "))') },
]

/** An answer without what differs on every run: folders, line numbers and the trace under an error. */
export function plain(text, { home = '', app = '' } = {}) {
  let t = String(text ?? '')
  for (const [path, name] of [[app, '<dsh>'], [home, '<home>']]) if (path) t = t.replaceAll(path, name)
  return t.split('\n').filter((l) => !/^\s+at\s/.test(l)).join('\n').replace(/\d+ ?ms\b/g, '<time>').trim()
}

/** What differs between the work done on the old DSH and on the new one, one line each. */
export function compareWork(before, after, work = WORK) {
  const out = []
  if (before.finished && !after.finished) out.push('Hax did not finish its turn')
  for (const { id, what } of [...work, { id: 'chats', what: 'reading the chat afterwards' }]) {
    const a = before.answers[id], b = after.answers[id]
    if (!a) continue
    if (!b) { out.push(`${what}: no answer`); continue }
    if (id === 'tools' && !a.failed && !b.failed) {
      const [was, now] = [a.text, b.text].map((t) => new Set(t.split('\n').filter(Boolean)))
      const lost = [...was].filter((t) => !now.has(t)), extra = [...now].filter((t) => !was.has(t))
      if (lost.length) out.push(`${what}: lost ${lost.join(', ')}`)
      if (extra.length) out.push(`${what}: new, so the safety rules have not met ${extra.length === 1 ? 'it' : 'them'}: ${extra.join(', ')}`)
      continue
    }
    if (a.failed !== b.failed || a.text !== b.text) out.push(`${what}: was "${short(a.text)}", now "${short(b.text)}"`)
  }
  return out
}
const short = (t) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > 140 ? `${s.slice(0, 139)}…` : s }

const freePort = () => new Promise((done, fail) => {
  const s = createServer().once('error', fail)
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => done(port)) })
})

/** A clean environment: nothing of the person's app, their sign-in or their DSH. */
function cleanEnv(extra) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(HJ_|HAXJOBS_|DSH_|DEEPSEEK_|NODE_TEST)/.test(k)))
  return { ...env, ...extra }
}

/** Draws the page in a real browser with a throwaway profile and says what is wrong with it. Null when there is no Chrome. */
function lookAtPage({ link, home, shot }) {
  const chrome = ['google-chrome', 'chromium', 'chromium-browser'].find((c) => spawnSync('which', [c]).status === 0)
  if (!chrome) return null
  const flags = ['--headless=new', '--no-first-run', '--disable-extensions', '--window-size=1440,900', '--hide-scrollbars', '--enable-logging=stderr', `--user-data-dir=${join(home, 'chrome')}`]
  return new Promise((done) => {
    const child = spawn(chrome, [...flags, '--timeout=9000', `--screenshot=${shot}`, '--dump-dom', link], { stdio: ['ignore', 'pipe', 'pipe'] })
    let page = '', said = ''
    child.stdout.on('data', (d) => { page += d })
    child.stderr.on('data', (d) => { said += d })
    const stop = setTimeout(() => child.kill('SIGKILL'), 30_000)
    child.on('close', () => { clearTimeout(stop); done(pageProblems(page, said)) })
  })
}

/** What is wrong with a drawn page: nothing of ours on it, DSH's banner about a plugin, or an error from one of our plugins. */
export function pageProblems(page, said = '') {
  const words = page.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
  const out = []
  if (!/For you/.test(words) || !/Needs you/.test(words)) out.push('the page did not draw HaxJobs')
  const banner = /Failed to load[^.]{0,200}/i.exec(words)?.[0]
  if (banner) out.push(short(banner))
  for (const [, line] of said.matchAll(/CONSOLE[^\]]*\] "([^\n]*)/g)) if (/\b(hj-|haxjobs|dsh-hj|@local\/)/.test(line) && /error|fail|cannot|undefined is not/i.test(line)) out.push(short(line))
  return [...new Set(out)]
}

/** What our own reader makes of the chat DSH just saved. One place reads those files (hj/lib/dsh-chats.mjs), and a new DSH may save them otherwise. */
async function savedChats({ code, folder }) {
  try {
    const { runsOf } = await import(pathToFileURL(join(code, 'hj', 'lib', 'runs.mjs')).href)
    const { runs, not_read: notRead } = runsOf(folder)
    return { failed: false, text: `${runs.length} turns, ${runs.reduce((n, r) => n + r.calls, 0)} calls, ${runs.reduce((n, r) => n + r.refused, 0)} refused, ${notRead} chats not read` }
  } catch (error) { return { failed: true, text: String(error.message) } }
}

/** Starts the app in `code` on the DSH in `app` with a made-up person, gives Hax its work, and stops it. */
export async function doWork({ code, app, shot = null }) {
  // Not in the temporary folder: DSH lets Hax write anywhere in that, so being kept out of other folders could not be seen.
  mkdirSync(trialFolder('.'), { recursive: true })
  const home = realpathSync(mkdtempSync(join(trialFolder('.'), '.home-')))
  const model = await standInModel({ steps: WORK })
  let child = null, ended = null, out = ''
  const until = async (test, ms) => { const from = Date.now(); while (!test() && ended === null && Date.now() - from < ms) await wait(150); return test() }
  try {
    const { initPerson } = await import(pathToFileURL(join(code, 'hj', 'lib', 'init.mjs')).href)
    initPerson('Other Person', { home: join(home, '.haxjobs-dev'), id: 'other' })
    const { dir: folder } = initPerson('Sam Okafor', { home: join(home, '.haxjobs-dev'), id: 'sam-okafor' })
    const settings = join(home, '.haxjobs-dev', 'haxjobs.json')
    writeFileSync(settings, JSON.stringify({ ...JSON.parse(readFileSync(settings, 'utf8')), open: 'sam-okafor' }))
    const profile = join(home, '.dsh', 'profiles', 'HaxjobsDev')
    mkdirSync(profile, { recursive: true })
    writeFileSync(join(profile, 'package.json'), JSON.stringify({ name: 'dsh-profile-HaxjobsDev', private: true, dependencies: {}, dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@haxjobs/dsh-haxjobs-web', '@haxjobs/dsh-hax', '@haxjobs/dsh-haxjobs'] } } }))
    const patch = join(home, 'trial.patch.yml')
    writeFileSync(patch, `- id: agent-default-model\n  name: '@deepseek-ai/dsh-agent-default-model'\n  config:\n    provider: deepseek-official\n    model: deepseek-flash\n- id: mcp-browser\n  name: '@deepseek-ai/dsh-mcp-client'\n  disabled: true\n`)
    const port = await freePort()
    child = spawn(process.execPath, [join(code, 'harness/dsh/bin/serve.mjs'), '--profile', 'HaxjobsDev', '--patch', join(code, 'harness/dsh/haxjobs/dev.patch.yml'), '--patch', patch, '--host', '127.0.0.1', '--port', String(port), '--no-open'], {
      cwd: home, env: cleanEnv({ HOME: home, DSH_APP: app, HAXJOBS_DSH_HOME: join(home, '.dsh'), DSH_HOME: join(home, '.dsh'), DEEPSEEK_BASE_URL: model.url, DEEPSEEK_API_KEY: 'stand-in' }),
    })
    child.stdout.on('data', (d) => { out += d })
    child.stderr.on('data', (d) => { out += d })
    child.on('exit', (c) => { ended = c ?? 1 })
    const opened = await until(() => /dsh web: \S+/.test(out) && /^hj-guard: (every part|\d+ parts)/m.test(out), 60_000)
    const start = []
    if (!opened) start.push(`the app did not open: ${short(/serve: (?:HaxJobs has stopped|.*did not).*/.exec(out)?.[0] ?? out.trim().split('\n').at(-1) ?? 'no reason given')}`)
    for (const [, kind, id, state, why] of out.matchAll(/^hj-guard: (\w+) part ([\w-]+) is (\w+): (.*)$/gm)) start.push(`${kind} part ${id} is ${state}: ${short(why)}`)
    if (!opened) return { start, page: null, finished: false, instructions: 0, answers: {}, log: out }
    const link = /dsh web: (\S+)/.exec(out)[1]
    const page = shot ? await lookAtPage({ link, home, shot }) : null
    const cookie = ((await fetch(link, { redirect: 'manual' })).headers.getSetCookie() ?? []).map((c) => c.split(';')[0]).join('; ')
    const asked = await fetch(`http://127.0.0.1:${port}/haxjobs/side`, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ key: 'place:foryou', label: 'For you', text: 'Do the steps of the trial.' }) })
    if (!asked.ok) start.push(`Hax could not be given a message (${asked.status})`)
    else await until(() => model.seen.finished, 90_000)
    const answers = Object.fromEntries(Object.entries(model.seen.answers).map(([id, a]) => [id, { failed: a.failed, text: plain(a.text, { home, app: dirname(realpathSync(join(app, 'resources'))) }) }]))
    answers.chats = await savedChats({ code, folder })
    return { start, page, finished: model.seen.finished, instructions: model.seen.instructions, answers, log: out }
  } finally {
    if (child && ended === null) { child.kill('SIGTERM'); await until(() => false, 4000); if (ended === null) child.kill('SIGKILL') }
    await model.close()
    rmSync(home, { recursive: true, force: true })
  }
}

// ---- a whole trial

/** Our code, from the last commit, built again for the DSH in `app`. `problems` says what did not build. */
function buildFor({ app, repo = REPO, commit }) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'haxjobs-dsh-code-')))
  writeCommit({ repo, commit, to: dir })
  for (const at of ['hj/node_modules', 'harness/dsh/haxjobs/hj-shell/node_modules', ...FORKS.map((f) => `harness/dsh/${f}/node_modules`)]) if (existsSync(join(repo, at))) symlinkSync(join(repo, at), join(dir, at))
  const problems = []
  const step = (what, args) => {
    const r = spawnSync(process.execPath, args.map((a, i) => (i ? a : join(dir, a))), { cwd: dir, env: cleanEnv({ DSH_APP: app }), encoding: 'utf8' })
    if (r.status !== 0) problems.push(`${what}: ${short((r.stderr || r.stdout).trim())}`)
  }
  step('the record of the DSH in use', ['harness/dsh/bin/upstream.mjs', '--write'])
  step('the web bundle', ['harness/dsh/bin/web-bundle.mjs'])
  for (const f of FORKS) step(`the fork ${f}`, [`harness/dsh/${f}/build.mjs`])
  return { dir, problems }
}

/** How far each fork is from the release it copies, in lines, when that is over what surfaces.json allows. */
function forksBehind({ dir, app }) {
  const r = spawnSync(process.execPath, [join(dir, 'harness/dsh/bin/fork-sync.mjs')], { cwd: dir, env: cleanEnv({ DSH_APP: app }), encoding: 'utf8' })
  return Object.fromEntries([...r.stdout.matchAll(/^fork-sync: harness\/dsh\/([\w-]+) [\s\S]*?changed lines: (\d+) \//gm)].map(([, name, n]) => [name, Number(n)]))
}

/** The result as one sentence. */
export const verdictOf = (broke) => (broke.length ? 'broke' : 'ready')

async function tryRelease(version, { commit, base }) {
  const app = fetchRelease(version)
  const { dir, problems } = buildFor({ app, commit })
  try {
    const shot = join(trialFolder(version), 'page.png')
    const env = { ...cleanEnv({ DSH_APP: app }), HAXJOBS_RUNTIME: runtimeHome() }
    const [work, tests] = await Promise.all([doWork({ code: dir, app, shot }), runTests({ dir, env })])
    const files = ['hax', 'haxjobs', 'hj-policy', ...FORKS].flatMap((d) => ours(join(dir, 'harness', 'dsh', d))).map((path) => ({ path: path.slice(dir.length + 1), text: readFileSync(path, 'utf8') }))
    const gone = namesGone({ files, before: base.text, after: dshText(app) })
    const forks = forksBehind({ dir, app })
    const broke = [
      ...gone.map((g) => `names: ${g.name} is not in this DSH; used in ${g.where.slice(0, 3).join(', ')}`),
      ...problems.map((p) => `build: ${p}`),
      ...work.start.filter((s) => !base.work.start.includes(s)).map((s) => `start: ${s}`),
      ...(work.page ?? []).filter((p) => !(base.work.page ?? []).includes(p)).map((p) => `page: ${p}`),
      ...compareWork(base.work, work).map((w) => `work: ${w}`),
      ...tests.failed.filter((f) => !base.tests.failed.includes(f)).map((f) => `tests: ${f}`),
    ]
    writeFileSync(join(trialFolder(version), 'trial.log'), work.log.replace(/token=\S+/g, 'token=<left out>'))
    return {
      version, verdict: verdictOf(broke), tried_at: new Date().toISOString().slice(0, 10), against: base.version, commit: commit.slice(0, 8), broke,
      tests: tests.passed, page: work.page === null ? 'not looked at, there is no Chrome here' : 'looked at', instructions: work.instructions - base.work.instructions,
      forks: Object.fromEntries(Object.entries(forks).map(([k, n]) => [k, n - (base.forks[k] ?? 0)])),
    }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

/**
 * The same checks on the DSH in use, which is what every trial is compared with. Kept for the commit it was made on, so trying five
 * releases does not do it five times.
 */
async function baseline({ app, commit, version }) {
  const work = createHash('sha256').update(JSON.stringify(WORK) + doWork).digest('hex').slice(0, 8)
  const kept = join(trialFolder(version), `in-use-${commit.slice(0, 12)}-${work}.json`)
  let base = null
  try { base = JSON.parse(readFileSync(kept, 'utf8')) } catch { base = null }
  if (!base) {
    const { dir } = buildFor({ app, commit })
    try {
      mkdirSync(trialFolder(version), { recursive: true })
      const [done, tests] = await Promise.all([
        doWork({ code: dir, app, shot: join(trialFolder(version), 'page.png') }),
        runTests({ dir, env: { ...cleanEnv({ DSH_APP: app }), HAXJOBS_RUNTIME: runtimeHome() } }),
      ])
      if (!done.finished) throw new Error(`dsh-try: Hax could not do the work on the DSH in use, so there is nothing to compare with: ${done.start.join('; ')}`)
      delete done.log
      base = { version, work: done, tests, forks: forksBehind({ dir, app }) }
      writeFileSync(kept, JSON.stringify(base))
    } finally { rmSync(dir, { recursive: true, force: true }) }
  }
  return { ...base, text: dshText(app) }
}

export function readRecord(file = RECORD) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return { schema: 'haxjobs.dsh-releases/1', note: 'Every DSH release HaxJobs has tried, newest last. Written by dsh-try.mjs. `use` in proven-dsh.json is the one in use.', releases: [] } }
}

/** Puts a trial in the record, in the order of the versions, in place of an earlier trial of the same release. */
export function addTrial(record, trial) {
  const kept = record.releases.filter((r) => r.version !== trial.version)
  return { ...record, releases: [...kept, trial].sort((a, b) => order(a.version, b.version)) }
}
export function order(a, b) {
  const parts = (v) => { const [n, pre] = v.split('-'); return [...n.split('.').map(Number), ...(pre ? [pre.split('.')[0] === 'alpha' ? 0 : pre.split('.')[0] === 'beta' ? 1 : 2, Number(pre.split('.')[1])] : [3, 0])] }
  const [x, y] = [parts(a), parts(b)]
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]
  return 0
}

async function main([command = 'list', ...rest]) {
  const proven = JSON.parse(readFileSync(join(REPO, 'harness/dsh/proven-dsh.json'), 'utf8')).dsh
  if (command === 'list') {
    const r = spawnSync('npm', ['view', '@deepseek-ai/dsh', 'versions', '--json'], { encoding: 'utf8' })
    if (r.status !== 0) throw new Error('dsh-try: npm could not be asked which releases there are')
    const tried = new Map(readRecord().releases.map((t) => [t.version, t]))
    console.log(`In use: DSH ${proven}`)
    for (const v of JSON.parse(r.stdout).filter((v) => VERSION.test(v) && order(v, proven) > 0).sort(order)) {
      const t = tried.get(v)
      console.log(`  ${v.padEnd(16)} ${t ? `${t.verdict === 'ready' ? 'ready' : `${t.broke.length} broke`}, tried ${t.tried_at}` : 'not tried'}`)
    }
    return
  }
  if (command !== 'run' || !rest.length) throw new Error('dsh-try: use list, or run <version>...')
  const say = (s) => console.log(s)
  const commit = spawnSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim()
  say(`Trying ${rest.join(', ')} against DSH ${proven}, with our code at ${commit.slice(0, 8)}.`)
  const app = dshFolder()
  const base = await baseline({ app, commit, version: proven })
  say(`On the DSH in use: ${base.tests.passed} tests pass${base.tests.failed.length ? `, ${base.tests.failed.length} fail` : ''}, and Hax did ${Object.keys(base.work.answers).length} jobs.`)
  for (const version of rest) {
    const trial = await tryRelease(version, { commit, base })
    writeFileSync(RECORD, `${JSON.stringify(addTrial(readRecord(), trial), null, 2)}\n`)
    say(trial.verdict === 'ready' ? `\nDSH ${version}: ready. ${trial.tests} tests pass and Hax's work came out the same.` : `\nDSH ${version}: not ready. ${trial.broke.length} things broke:\n  ${trial.broke.join('\n  ')}`)
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exit(1) }
}
