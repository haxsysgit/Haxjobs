#!/usr/bin/env node
// release.mjs: numbered versions of HaxJobs, and the way back (Plan 054 slice 3). The app the person uses runs from a locked folder
// made from one commit, so an edit in the working folder cannot reach it.
//
//   node harness/dsh/bin/release.mjs                      the versions, and which one is used
//   node harness/dsh/bin/release.mjs cut --says "<what is new, in plain words>" [--says ...] [--commit <commit>]
//                                                         test that commit and make the next version from it
//   node harness/dsh/bin/release.mjs use <number>         start this one from now on
//   node harness/dsh/bin/release.mjs back [--knowing]     start the one before again
//   node harness/dsh/bin/release.mjs check <number>       read every file of a version again and compare
//
// Versions are in ~/.local/share/haxjobs/app/<number>, and `current` beside them is a link to the one used. They hold code and no
// person's data. Before a change of version the open person's folder is saved in the app home's backups. A running app
// changes at its next start, or at once from Settings.
import { spawn, spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync, realpathSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { openPerson } from '@haxsys/hj/lib/home.mjs'
import { snapshotCampaign } from '@haxsys/hj/lib/data/snapshot.mjs'
import { checkCopy, copyPath, digest, runtimeHome, setLock, walk } from './dsh-app.mjs'
import { linkWorkspacePackages } from './package-links.mjs'

export const REPO = resolve(import.meta.dirname, '..', '..', '..')
export const MANIFEST = 'haxjobs-version.json'
/** What a version is made of. The rest of the repository is plans, records of work and the archived search. */
export const PARTS = ['harness', 'hj', 'campaign/bin', '.agents']
/** Installed packages the app needs when it runs. They are not in git, so they come from the working folder. */
const PACKAGES = ['hj/node_modules']
/** Installed packages the tests need as well. */
const TEST_PACKAGES = [...PACKAGES, 'harness/dsh/haxjobs/hj-shell/node_modules', 'harness/dsh/hj-conversation/node_modules', 'harness/dsh/hj-conversation/.vendor', 'harness/dsh/hj-sidebar/node_modules', 'harness/dsh/hj-sidebar/.vendor']
// Public CI also runs the private model fixtures and the git-dependent new-person tests; a version copy has no
// private fixtures and no git history, so those stay in the public checkout check.
const TESTS = [
  ['hj/test', 'hj/sites/test'],
  ['harness/dsh/haxjobs/test', 'harness/browser/test'],
  ['harness/dsh/hj-policy/test', 'harness/dsh/hax/test', 'campaign/test/feeds.test.mjs'],
]
const WORKER = 'haxjobs-worker.service'

const refuse = (message, code) => Object.assign(new Error(message), { code })
const appFolder = (opts) => join(runtimeHome(opts), 'app')
const folderOf = (number, opts) => join(appFolder(opts), String(number))
const read = (folder) => { try { return JSON.parse(readFileSync(join(folder, MANIFEST), 'utf8')) } catch { return null } }

/** What a code folder says it is: its version's record, or null for a working folder. */
export const versionOf = (code) => read(code)

/** Every version there is, oldest first. */
export function versions(opts = {}) {
  let names = []
  try { names = readdirSync(appFolder(opts)) } catch { return [] }
  return names.filter((n) => /^[1-9]\d*$/.test(n)).map((n) => read(folderOf(n, opts))).filter(Boolean).sort((a, b) => a.number - b.number)
}

/** The number in use, or null before the first. */
export function currentNumber(opts = {}) {
  try { return Number(readlinkSync(join(appFolder(opts), 'current'))) || null } catch { return null }
}

/** The numbers used on the way to now, oldest first. Going back takes the last one off, so back again goes one further. */
function trail(opts) {
  const out = []
  let lines = []
  try { lines = readFileSync(join(appFolder(opts), 'history.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) } catch { lines = [] }
  for (const e of lines) {
    if (e.how === 'back') while (out.length && out.at(-1) !== e.to) out.pop()
    if (out.at(-1) !== e.to) out.push(e.to)
  }
  return out
}

/** The version used before `number`, or null. */
export function previousTo(number, opts = {}) {
  const used = trail(opts)
  const at = used.lastIndexOf(number)
  const before = (at < 0 ? used : used.slice(0, at)).filter((n) => n !== number && read(folderOf(n, opts)))
  return before.at(-1) ?? null
}

/** The shape number of each kind of record the code writes, such as { 'hax.strategy': 2 }, read from the code itself. */
export function shapesOf(code) {
  const out = {}
  const look = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      const at = join(dir, ent.name)
      if (ent.isDirectory()) { if (!['node_modules', 'test', 'fixtures', 'hj-shell'].includes(ent.name)) look(at) }
      else if (/\.m?js$/.test(ent.name)) for (const [, name, n] of readFileSync(at, 'utf8').matchAll(/['"`]((?:hax|haxjobs)(?:\.[a-z][a-z.-]*)?)\/(\d+)['"`]/g)) out[name] = Math.max(out[name] ?? 0, Number(n))
    }
  }
  for (const at of ['hj', 'harness/dsh/haxjobs']) if (existsSync(join(code, at))) look(join(code, at))
  return Object.fromEntries(Object.entries(out).sort())
}

/** The kinds of record `from` writes in a newer shape than `to` knows. */
export const movedOn = (from, to) => Object.entries(from?.shapes ?? {}).filter(([name, n]) => to?.shapes?.[name] && n > to.shapes[name]).map(([name]) => name.replace(/^hax(jobs)?\./, ''))

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts })
  if (r.error || r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}: ${(r.error?.message ?? r.stderr ?? '').trim().slice(0, 600)}`)
  return r.stdout.trim()
}

/** Writes a commit's files, or some folders of it, into `to`. */
export function writeCommit({ repo, commit, to, parts = [] }) {
  mkdirSync(to, { recursive: true })
  const tar = join(to, '.commit.tar')
  run('git', ['-C', repo, 'archive', '--format=tar', `--output=${tar}`, commit, ...(parts.length ? ['--', ...parts] : [])])
  run('tar', ['-xf', tar, '-C', to])
  rmSync(tar)
  linkWorkspacePackages({ root: to })
}

/** A DSH home of its own for `code`, with profiles that load that code. Some tests start the app, and must start this one. */
async function trialHome(code) {
  const home = join(code, '.trial-home')
  const bundles = ['@deepseek-ai/dsh-base', '@haxsys/dsh-haxjobs-web', '@haxsys/dsh-hax', '@haxsys/dsh-haxjobs']
  const { linkProfile } = await import(pathToFileURL(join(code, 'harness', 'dsh', 'bin', 'profile-links.mjs')).href)
  for (const name of ['Haxjobs', 'HaxjobsDev']) {
    const profile = join(home, 'profiles', name)
    mkdirSync(profile, { recursive: true })
    writeFileSync(join(profile, 'package.json'), JSON.stringify({ name: `dsh-profile-${name}`, private: true, dependencies: {}, dsh: { profile: { bundles } } }))
    linkProfile({ profile, code })
  }
  return home
}

/** The test files that exist in a checkout. A public checkout has fewer folders than the full workspace, so absent ones are skipped. */
export function testGroups(dir, tests = TESTS) {
  return tests.map((group) => group.flatMap((at) => {
    const path = join(dir, at)
    if (!existsSync(path)) return []
    return at.endsWith('.mjs') ? [at] : readdirSync(path).filter((f) => f.endsWith('.test.mjs')).map((f) => `${at}/${f}`)
  })).filter((files) => files.length)
}

/** Runs every test on the code in `dir`, all at once, with a DSH home of its own. */
export async function runTests({ dir, env: extra = {} }) {
  const env = { ...process.env }
  for (const name of Object.keys(env)) if (/^(HJ_|HAXJOBS_|NODE_TEST|DSH_)/.test(name)) delete env[name]
  const dshHome = await trialHome(dir)
  Object.assign(env, extra, { DSH_HOME: dshHome, HAXJOBS_DSH_HOME: dshHome })
  const groups = testGroups(dir)
  if (!groups.length) throw new Error('release: no test files were found in this checkout')
  const results = await Promise.all(groups.map((files) => new Promise((done, fail) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: dir, env, stdio: ['ignore', 'pipe', 'ignore'] })
    let text = ''
    child.stdout.on('data', (c) => { text += c })
    child.on('error', fail)
    child.on('close', (code) => done({ code, passed: Number(/^# pass (\d+)/m.exec(text)?.[1] ?? 0), failed: [...text.matchAll(/^ *not ok \d+ - (.*)$/gm)].map((m) => m[1]) }))
  })))
  return { passed: results.reduce((n, r) => n + r.passed, 0), failed: results.flatMap((r) => r.failed.length || r.code === 0 ? r.failed : ['a group of tests did not finish']) }
}

/** Runs every test on a copy of the commit itself, so an edit that is not in the commit can neither help nor harm. */
export async function testCommit({ repo = REPO, commit, runtime }) {
  const dir = mkdtempSync(join(tmpdir(), 'haxjobs-cut-'))
  try {
    writeCommit({ repo, commit, to: dir })
    for (const at of TEST_PACKAGES) if (existsSync(join(repo, at))) { mkdirSync(dirname(join(dir, at)), { recursive: true }); symlinkSync(join(repo, at), join(dir, at)) }
    return await runTests({ dir, env: { HAXJOBS_RUNTIME: runtime } })
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

/** Makes the next version from a commit whose tests pass. It appears under its number only once it is whole. Nothing starts it. */
export async function cut({ repo = REPO, commit = 'HEAD', says = [], test = testCommit, proven = null, guard = null, now = new Date(), ...opts } = {}) {
  const words = says.map((s) => String(s).trim()).filter(Boolean)
  if (!words.length) throw new Error('release: say what is new for the person, in plain words: --says "..."')
  const full = run('git', ['-C', repo, 'rev-parse', '--verify', `${commit}^{commit}`])
  const already = versions(opts).find((v) => v.commit === full)
  if (already) throw new Error(`release: version ${already.number} is already made from that commit`)
  const dsh = proven ?? JSON.parse(run('git', ['-C', repo, 'show', `${full}:harness/dsh/proven-dsh.json`]))
  const dshAt = copyPath(dsh, opts)
  if (!existsSync(dshAt)) throw new Error(`release: HaxJobs has no copy of DSH ${dsh.dsh}, which that commit runs on. Make it with: node harness/dsh/bin/dsh-app.mjs take`)
  const result = await test({ repo, commit: full, runtime: runtimeHome(opts) })
  if (result.failed.length || !result.passed) throw new Error(`release: no version was made, because ${result.failed.length || 'all'} tests failed:\n  ${result.failed.slice(0, 10).join('\n  ')}`)
  if (typeof guard === 'function') await guard({ repo, commit: full, passed: result.passed })
  const number = Math.max(0, ...versions(opts).map((v) => v.number)) + 1
  const folder = folderOf(number, opts)
  const part = `${folder}.part-${process.pid}`
  try {
    writeCommit({ repo, commit: full, to: part, parts: PARTS.filter((at) => spawnSync('git', ['-C', repo, 'cat-file', '-e', `${full}:${at}`]).status === 0) })
    for (const at of PACKAGES) {
      if (!existsSync(join(repo, at))) throw new Error(`release: ${at} is not installed in ${repo}, and mail needs it`)
      cpSync(join(repo, at), join(part, at), { recursive: true, verbatimSymlinks: true })
    }
    linkWorkspacePackages({ root: part })
    const files = {}
    for (const path of walk(part, '', MANIFEST)) {
      const at = join(part, path)
      let link = null
      try { link = readlinkSync(at) } catch { link = null }
      files[path] = link === null ? { size: statSync(at).size, sha256: digest(at) } : { link }
    }
    const made = { schema: 'haxjobs.version/1', number, commit: full, made_at: now.toISOString(), dsh: { dsh: dsh.dsh, app: dsh.app }, says: words, tests: result.passed, shapes: shapesOf(part), files }
    writeFileSync(join(part, MANIFEST), JSON.stringify(made, null, 1) + '\n')
    renameSync(part, folder)
    setLock(folder, true)
    return { ...made, folder }
  } catch (error) {
    rmSync(part, { recursive: true, force: true })
    throw error
  }
}

/** Saves the open person's folder. Mail and secrets are left out, as in every save. Null when nobody is set up yet. */
function savePerson({ home, label, now }) {
  const open = openPerson(home)
  if (!open || !existsSync(join(open.dir, 'hax.person.json'))) return null
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  return snapshotCampaign(open.dir, { to: join(home, 'backups', `${open.id}-${stamp}-${label}`), now }).dir
}

/** The background worker runs from the version in use, so it starts again on the new one. One that runs from elsewhere is left alone. */
function restartWorker(opts) {
  const unit = join(process.env.XDG_CONFIG_HOME || join(opts.home ?? homedir(), '.config'), 'systemd', 'user', WORKER)
  try { if (!readFileSync(unit, 'utf8').includes(join(appFolder(opts), 'current'))) return false } catch { return false }
  return spawnSync('systemctl', ['--user', 'try-restart', WORKER]).status === 0
}

/**
 * Puts a version in use from the next start. The version and its DSH are looked over first, then the person's folder is saved, and
 * only then does anything change. A step to a version that does not know the newer shape of some record needs `knowing`.
 */
export function useVersion(number, { appHome = null, how = 'use', knowing = false, save = savePerson, worker = restartWorker, now = new Date(), ...opts } = {}) {
  const n = Number(number)
  const to = Number.isInteger(n) && n > 0 ? read(folderOf(n, opts)) : null
  if (!to) throw refuse(`there is no version ${number}`, 'missing')
  const from = currentNumber(opts)
  const { problems } = checkCopy(folderOf(n, opts), { full: true, name: MANIFEST })
  if (problems.length) throw refuse(`version ${n} is damaged: ${problems.slice(0, 3).join('; ')}`, 'damaged')
  if (!existsSync(copyPath(to.dsh, opts))) throw refuse(`version ${n} runs on DSH ${to.dsh.dsh}, and HaxJobs has no copy of it`, 'dsh')
  if (from === n) return { from, to: n, saved: null, moved: [], already: true }
  const moved = from ? movedOn(read(folderOf(from, opts)), to) : []
  if (moved.length && !knowing) throw refuse(`version ${from} saves some records in a newer form than version ${n} knows: ${moved.join(', ')}. Version ${n} may not read those`, 'records')
  const saved = save({ home: resolve(appHome || process.env.HAXJOBS_HOME || join(opts.home ?? homedir(), '.haxjobs')), label: `before-version-${n}`, now })
  const link = join(appFolder(opts), 'current')
  rmSync(`${link}.next`, { force: true })
  symlinkSync(String(n), `${link}.next`)
  renameSync(`${link}.next`, link)
  appendFileSync(join(appFolder(opts), 'history.jsonl'), JSON.stringify({ at: now.toISOString(), how, from, to: n, saved, ...(moved.length ? { moved } : {}) }) + '\n')
  worker(opts)
  return { from, to: n, saved, moved, already: false }
}

/** Puts the version before this one in use again. */
export function goBack(opts = {}) {
  const from = currentNumber(opts)
  const to = from && previousTo(from, opts)
  if (!to) throw refuse('there is no earlier version to go back to', 'missing')
  return useVersion(to, { ...opts, how: 'back' })
}

/** What Settings shows, for an app running version `running`. Null for one that runs from a working folder. */
export function versionInfo(running, { env = process.env, ...opts } = {}) {
  if (!running) return null
  const all = versions({ env, ...opts })
  const me = all.find((v) => v.number === Number(running))
  if (!me) return null
  const brief = (v) => v && { number: v.number, made_at: v.made_at, says: v.says }
  const before = all.find((v) => v.number === previousTo(me.number, { env, ...opts }))
  const newest = all.at(-1)
  return {
    ...brief(me),
    previous: before ? { ...brief(before), moved: movedOn(me, before) } : null,
    // What is new since this one, so nothing said about a version that was passed over is lost.
    newer: newest.number > me.number ? { ...brief(newest), says: all.filter((v) => v.number > me.number).flatMap((v) => v.says) } : null,
    did_not_start: Number(env.HAXJOBS_DID_NOT_START) || null,
  }
}

/** Which DSH this code runs on, and how the newer releases did when they were tried (dsh-try.mjs), for Settings. */
export function candidateInfo({ env = process.env, home = homedir() } = {}) {
  try {
    const state = JSON.parse(readFileSync(join(runtimeHome({ env, home }), 'dsh-candidates', 'candidates.json'), 'utf8'))
    const candidates = (state.candidates ?? []).map((c) => ({ version: c.version, report: c.report ?? null }))
    const selected = state.current ? candidates.find((c) => c.version === state.current) ?? null : null
    return { selected: selected?.version ?? null, candidates }
  } catch {
    return { selected: null, candidates: [] }
  }
}

/** The owner review page recorded for a candidate, or null when there is none or it is missing. */
export function candidateReport(version, { env = process.env, home = homedir() } = {}) {
  try {
    const state = JSON.parse(readFileSync(join(runtimeHome({ env, home }), 'dsh-candidates', 'candidates.json'), 'utf8'))
    const candidate = (state.candidates ?? []).find((c) => c.version === version)
    if (!candidate?.report || !existsSync(candidate.report)) return null
    return { version, path: candidate.report, text: readFileSync(candidate.report, 'utf8') }
  } catch {
    return null
  }
}

export function dshInfo(code = REPO) {
  const at = (name) => { try { return JSON.parse(readFileSync(join(code, 'harness', 'dsh', name), 'utf8')) } catch { return null } }
  return {
    version: at('proven-dsh.json')?.dsh ?? null,
    tried: (at('dsh-releases.json')?.releases ?? []).map((r) => ({ version: r.version, ready: r.verdict === 'ready', on: r.tried_at })),
    candidate: candidateInfo(),
  }
}

const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

async function main([command = 'list', ...rest]) {
  const flag = (name) => rest.flatMap((a, i) => (a === name ? [rest[i + 1]] : []))
  if (command === 'list') {
    const all = versions()
    if (!all.length) return console.log('There is no version yet. Make one with: node harness/dsh/bin/release.mjs cut --says "<what is new>"')
    for (const v of all) console.log(`${v.number === currentNumber() ? '*' : ' '} ${v.number}  ${day(v.made_at)}  ${v.commit.slice(0, 8)}  ${v.says.join(' ')}`)
    return
  }
  if (command === 'cut') {
    const dirty = run('git', ['-C', REPO, 'status', '--porcelain', '--', ...PARTS])
    if (dirty) console.log(`Not in this version, because they are not committed:\n${dirty}`)
    const v = await cut({ says: flag('--says'), commit: flag('--commit')[0] ?? 'HEAD' })
    return console.log(`Made version ${v.number} from ${v.commit.slice(0, 8)}, with ${v.tests} tests passed. Nothing uses it yet.\nUse it from Settings, Desktop and app, or with: node harness/dsh/bin/release.mjs use ${v.number}`)
  }
  if (command === 'use' || command === 'back') {
    const knowing = rest.includes('--knowing')
    const r = command === 'back' ? goBack({ knowing }) : useVersion(rest[0], { knowing })
    if (r.already) return console.log(`Version ${r.to} is already the one used.`)
    return console.log(`HaxJobs uses version ${r.to} from its next start.${r.saved ? ` The person's folder was saved in ${r.saved}.` : ''}`)
  }
  if (command === 'check') {
    const { manifest, problems } = checkCopy(folderOf(Number(rest[0])), { full: true, name: MANIFEST })
    if (problems.length) throw new Error(problems.join('\n'))
    return console.log(`All ${Object.keys(manifest.files).length} files of version ${manifest.number} are as they were made.`)
  }
  throw new Error('release: use list, cut, use, back or check')
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await main(process.argv.slice(2)) } catch (error) { console.error(error.message + (error.code === 'records' ? '. To do it anyway, add --knowing' : '')); process.exit(1) }
}
