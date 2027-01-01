#!/usr/bin/env node
// Local auto-updater for a source checkout of HaxJobs.
//
// It keeps the checkout on public main, makes a numbered version when the app code changed, and switches to that
// version when the live app is closed and the background worker is not running a job. A running app keeps its own
// copy; the new version is used from the next start. Nothing here changes the DSH copy or the person's records.
//
//   node harness/dsh/bin/auto-update.mjs run        one update pass (the systemd timer runs this)
//   node harness/dsh/bin/auto-update.mjs check      say what a pass would do, without cutting, switching or notifying
//   node harness/dsh/bin/auto-update.mjs install    write and enable the user timer on this computer
//   node harness/dsh/bin/auto-update.mjs status     show the timer and its last run
//   node harness/dsh/bin/auto-update.mjs uninstall  stop and remove the user timer
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { cut, currentNumber, useVersion, versions } from './release.mjs'
import { runtimeHome } from './dsh-app.mjs'
import { openPerson } from '../../../hj/lib/home.mjs'
import { queueCounts } from '../../../hj/lib/wakequeue.mjs'

export const REPO = resolve(import.meta.dirname, '..', '..', '..')
/** What a version is made of, the same list release.mjs uses. */
export const PARTS = ['harness', 'hj', 'campaign/bin', '.agents']
/** The packages this checkout runs and tests from. Other lockfiles do not affect the auto-updated app. */
export const INSTALL_DIRS = ['hj', 'harness/dsh/haxjobs/hj-shell']
export const UNIT_SERVICE = 'haxjobs-auto-update.service'
export const UNIT_TIMER = 'haxjobs-auto-update.timer'
/** A new change waits this long on main so a work lane can cut its own version first. */
export const SETTLE_MS = 10 * 60 * 1000

const q = (value) => (/^[A-Za-z0-9_@%+=:,./-]+$/.test(value) ? value : `"${String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)

function exec(cmd, args, { cwd = REPO, env = process.env, allowFail = false } = {}) {
  const result = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (result.error || result.status !== 0) {
    if (allowFail) return result
    const detail = (result.stderr || result.error?.message || '').trim().slice(0, 500)
    throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}: ${detail}`)
  }
  return result
}

function git(repo, args, options = {}) {
  return exec('git', ['-C', repo, ...args], options)
}

/** Whether any app-code file differs between two commits. Docs and workflows alone do not need a new version. */
export function productChanged(repo, from, to) {
  if (!from) return true
  const result = git(repo, ['diff', '--quiet', `${from}..${to}`, '--', ...PARTS], { allowFail: true })
  if (result.status === 0) return false
  if (result.status === 1) return true
  throw new Error(`git diff ${from}..${to}: ${(result.stderr || '').trim().slice(0, 300)}`)
}

/** Which installed package folders need npm ci for these changed files. */
export function installDirsForLockChanges(files) {
  const changed = new Set(files)
  return INSTALL_DIRS.filter((dir) => changed.has(`${dir}/package-lock.json`))
}

/** Plain sentences for the update, taken from the commit subjects that touched app code. */
export function saysFor(repo, from, to, env = process.env) {
  let output = ''
  if (from) {
    const ancestor = git(repo, ['merge-base', '--is-ancestor', from, to], { env, allowFail: true })
    output = ancestor.status === 0
      ? git(repo, ['log', '--reverse', '--format=%s', `${from}..${to}`, '--', ...PARTS], { env }).stdout
      : ''
  } else {
    output = git(repo, ['log', '--reverse', '-n', '8', '--format=%s', to, '--', ...PARTS], { env }).stdout
  }
  let lines = output.trim().split('\n').map((line) => line.trim()).filter(Boolean)
  if (!lines.length) {
    const subject = git(repo, ['log', '-1', '--format=%s', to], { env }).stdout.trim()
    if (subject) lines = [subject]
  }
  if (!lines.length) lines = ['Automatic update']
  return lines.slice(-8).map((line) => (line.length > 160 ? `${line.slice(0, 157)}...` : line))
}

/** Where serve.mjs writes the live app's sign-in link while it is open. */
export function openMarkerPath({ home = homedir(), env = process.env } = {}) {
  const dir = env.HAXJOBS_OPEN_DIR?.trim() || join(home, '.dsh', 'haxjobs-open')
  return join(dir, 'Haxjobs.url')
}

/**
 * Cutting and testing a version waits for the live app to be closed and the worker to be idle. Switching to a version
 * that already exists only waits for the worker: a running app keeps its own copy, and the next start uses the new one.
 */
export function safeToSwitch({ home = homedir(), env = process.env, now = new Date(), appClosed = true } = {}) {
  if (appClosed && existsSync(openMarkerPath({ home, env }))) return { ok: false, why: 'the live HaxJobs app is open' }
  try {
    const appHome = env.HAXJOBS_HOME?.trim() || join(home, '.haxjobs')
    const person = openPerson(appHome)
    if (person) {
      const counts = queueCounts(person.dir, { now })
      if (counts.active_running > 0) return { ok: false, why: 'the background worker is running a job' }
    }
  } catch (error) {
    return { ok: false, why: `the worker state could not be read: ${error.message}` }
  }
  return { ok: true, why: null }
}

/**
 * A read-only look at what the next update pass would do. It fetches public main so it can compare commits, but it
 * does not fast-forward, install dependencies, cut a version, switch, write a lock or send a notice.
 */
export async function inspect({ repo = REPO, home = homedir(), env = process.env, now = new Date() } = {}) {
  const branch = git(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { env, allowFail: true })
  const branchName = branch.status === 0 ? branch.stdout.trim() : null
  const dirty = git(repo, ['status', '--porcelain'], { env }).stdout.trim()
  const installed = versions({ env, home })
  const latest = installed.at(-1) ?? null
  const current = currentNumber({ env, home })
  const base = { branch: branchName, dirty: Boolean(dirty), currentVersion: current, latestVersion: latest }
  if (branchName !== 'main') return { ...base, status: 'skipped', why: `the checkout is on ${branchName || 'a detached commit'}; auto-update only runs on main` }
  if (dirty) return { ...base, status: 'skipped', why: 'the checkout has uncommitted changes; auto-update would skip' }
  git(repo, ['fetch', 'origin', 'main'], { env })
  const before = git(repo, ['rev-parse', 'HEAD'], { env }).stdout.trim()
  const remote = git(repo, ['rev-parse', 'origin/main'], { env }).stdout.trim()
  let at = before
  let fastForward = false
  if (before !== remote) {
    const canMove = git(repo, ['merge-base', '--is-ancestor', before, remote], { env, allowFail: true }).status === 0
    if (!canMove) return { ...base, remote, status: 'skipped', why: 'local main has commits that are not on origin/main; auto-update would skip' }
    at = remote
    fastForward = true
  }
  const safeCut = safeToSwitch({ home, env, now })
  const safeAfterCut = safeToSwitch({ home, env, now, appClosed: false })
  const atMs = Number(git(repo, ['show', '-s', '--format=%ct', at], { env }).stdout.trim()) * 1000
  const waitMs = settlingMs(atMs, now.getTime())
  let status, why = null, nextVersion = null, words = [], installDirs = []
  if (latest && latest.commit === at) {
    const currentVersion = installed.find((v) => v.number === current) ?? null
    if (current === latest.number) {
      status = 'current'
    } else if (currentVersion && currentVersion.commit !== latest.commit
      && git(repo, ['merge-base', '--is-ancestor', latest.commit, currentVersion.commit], { env, allowFail: true }).status === 0) {
      status = 'older'
      nextVersion = current
      why = `version ${current} is newer than version ${latest.number} in code; auto-update would not switch`
    } else if (safeAfterCut.ok) {
      status = 'would-switch'
      nextVersion = latest.number
      words = latest.says ?? []
    } else {
      status = 'waiting-switch'
      nextVersion = latest.number
      why = safeAfterCut.why
    }
  } else {
    const changed = latest ? productChanged(repo, latest.commit, at) : true
    if (!changed) {
      status = 'no-version-needed'
      why = 'new commits do not change app code; auto-update would make no version'
    } else {
      nextVersion = (latest?.number ?? 0) + 1
      words = saysFor(repo, latest?.commit, at, env)
      const files = latest ? git(repo, ['diff', '--name-only', `${latest.commit}..${at}`], { env }).stdout.trim().split('\n').filter(Boolean) : []
      installDirs = latest ? installDirsForLockChanges(files) : [...INSTALL_DIRS]
      if (!safeCut.ok) {
        status = 'waiting-cut'
        why = safeCut.why
      } else if (waitMs > 0) {
        status = 'settling'
        why = `new app code is still settling; about ${Math.ceil(waitMs / 60000)} min left`
      } else {
        status = 'would-cut'
        if (!safeAfterCut.ok) why = `after the cut it would wait to switch because ${safeAfterCut.why}`
      }
    }
  }
  return {
    ...base, remote, at, fastForward, appChanged: status === 'would-cut' || status === 'waiting-cut' || status === 'settling',
    says: words, installDirs, safeToCut: safeCut, safeToSwitch: safeAfterCut, nextVersion, status, ...(why ? { why } : {}),
  }
}

function checkText(result) {
  const lines = []
  lines.push(`checkout: ${result.branch ?? 'detached'}${result.dirty ? ', with uncommitted changes' : ', clean'}`)
  if (result.remote) lines.push(`public main: ${result.remote.slice(0, 8)}${result.fastForward ? ' (the checkout would fast-forward to it)' : ''}`)
  lines.push(`version in use: ${result.currentVersion ?? 'none'}; latest installed: ${result.latestVersion?.number ?? 'none'}`)
  if (result.nextVersion) lines.push(`next version if cut: ${result.nextVersion}`)
  if (result.says?.length) lines.push(`words: ${result.says.join('; ')}`)
  if (result.installDirs?.length) lines.push(`dependencies to install before a cut: ${result.installDirs.join(', ')}`)
  const meaning = {
    skipped: 'not moving (auto-update would skip)',
    current: 'up to date',
    older: 'not switching back to an older version',
    'would-switch': 'would switch to the latest version',
    'waiting-switch': 'the latest version is ready but would wait to switch',
    'no-version-needed': 'no new version needed',
    'waiting-cut': 'new app code is ready but a cut would wait',
    settling: 'new app code is still settling before a cut',
    'would-cut': 'would cut the next version, run its tests and then switch when safe',
  }[result.status] ?? result.status
  lines.push(`result: ${meaning}${result.why ? ` (${result.why})` : ''}`)
  return lines.join('\n')
}

const NOTIFIED = 'auto-update-notified.json'

/** The words of a desktop notification. */
export function updateNotice(kind, { number, says = [], why = '' } = {}) {
  const words = says.map((s) => String(s).trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ')
  const clip = words.length > 180 ? `${words.slice(0, 177)}...` : words
  if (kind === 'ready') {
    const tail = /app is open/.test(why) ? 'Close HaxJobs and open it again to use it.' : 'It will switch at a quiet moment.'
    return { title: 'HaxJobs update ready', body: `Version ${number} is ready${clip ? `: ${clip}` : ''}. ${tail}` }
  }
  if (kind === 'switched') {
    return { title: 'HaxJobs updated', body: `Version ${number} will be used next time you open HaxJobs${clip ? `: ${clip}` : ''}.` }
  }
  throw new Error(`unknown notification kind: ${kind}`)
}

function readNotified({ home, env }) {
  try { return JSON.parse(readFileSync(join(runtimeHome({ env, home }), NOTIFIED), 'utf8')) } catch { return {} }
}

/** Sends one desktop notification for this version and state. It never makes an update fail. */
function notifyDesktop({ home, env, kind, number, says, why = '', say }) {
  const state = readNotified({ home, env })
  const key = kind === 'ready' ? 'ready' : 'switched'
  if (state[key] === number) return false
  const notice = updateNotice(kind, { number, says, why })
  const result = spawnSync('notify-send', ['-a', 'HaxJobs', '-u', 'normal', '-i', 'dialog-information', notice.title, notice.body], {
    env, encoding: 'utf8', timeout: 5000,
  })
  if (result.error || result.status !== 0) {
    const detail = (result.stderr || result.error?.message || '').trim().slice(0, 200)
    say(`desktop notification could not be sent: ${detail}`)
    return false
  }
  try {
    writeFileSync(join(runtimeHome({ env, home }), NOTIFIED), JSON.stringify({ ...state, [key]: number }) + '\n')
  } catch (error) {
    say(`notification state could not be saved: ${error.message}`)
  }
  say(`desktop notification sent: ${notice.title}: ${notice.body}`)
  return true
}

/** The two user unit files. Kept as a function so a test can read them without writing anything. */
export function unitTexts({ repo = REPO, home = homedir(), node = process.execPath, env = process.env } = {}) {
  const appHome = env.HAXJOBS_HOME?.trim() || join(home, '.haxjobs')
  const script = join(repo, 'harness', 'dsh', 'bin', 'auto-update.mjs')
  const path = [dirname(node), '/usr/local/bin', '/usr/bin', '/bin'].join(':')
  const service = `# HaxJobs local auto-update. Generated by harness/dsh/bin/auto-update.mjs install.
[Unit]
Description=Keep HaxJobs and its numbered versions up to date
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=${q(repo)}
Environment=${q(`HAXJOBS_HOME=${appHome}`)}
Environment=${q(`PATH=${path}`)}
ExecStart=${q(node)} ${q(script)} run
TimeoutStartSec=20min
Nice=10
NoNewPrivileges=true
SyslogIdentifier=haxjobs-auto-update
`
  const timer = `# HaxJobs local auto-update timer. Generated by harness/dsh/bin/auto-update.mjs install.
[Unit]
Description=Check for HaxJobs updates every 10 minutes

[Timer]
OnActiveSec=2min
OnUnitActiveSec=10min
AccuracySec=1min
Unit=${UNIT_SERVICE}

[Install]
WantedBy=timers.target
`
  return { service, timer }
}

export function unitPaths({ home = homedir(), env = process.env, configHome = null } = {}) {
  const base = configHome?.trim() || env.XDG_CONFIG_HOME?.trim() || join(home, '.config')
  const dir = join(base, 'systemd', 'user')
  return { dir, service: join(dir, UNIT_SERVICE), timer: join(dir, UNIT_TIMER) }
}

function systemctl(args, options = {}) {
  return exec('systemctl', ['--user', ...args], options)
}

/** How much longer a new main commit should settle before the updater cuts a version itself. */
export function settlingMs(commitMs, now = Date.now(), settleMs = SETTLE_MS) {
  return Math.max(0, settleMs - (now - commitMs))
}

/** One update pass. Exported for tests; the CLI runs it with the real repository and homes. */
export async function run({
  repo = REPO,
  home = homedir(),
  env = process.env,
  log = (line) => console.log(line),
  now = new Date(),
} = {}) {
  const say = (message) => log(`auto-update: ${message}`)
  const lock = join(runtimeHome({ env, home }), 'auto-update.lock')
  mkdirSync(dirname(lock), { recursive: true })
  let fd = null
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      fd = openSync(lock, 'wx')
      writeFileSync(lock, `${process.pid}\n`)
      break
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      let pid = 0
      let stale = false
      try { pid = Number(readFileSync(lock, 'utf8').trim()) } catch { pid = 0 }
      try { stale = Date.now() - statSync(lock).mtimeMs > 45 * 60 * 1000 } catch { stale = true }
      let alive = false
      if (Number.isInteger(pid) && pid > 0) {
        try { process.kill(pid, 0); alive = true } catch (error2) { alive = error2.code === 'EPERM' }
      }
      if (alive && !stale) {
        say('another update is already running; skipping')
        return { status: 'busy' }
      }
      rmSync(lock, { force: true })
    }
  }
  if (fd === null) {
    say('another update is already running; skipping')
    return { status: 'busy' }
  }
  try {
    return await runLocked({ repo, home, env, say, now })
  } finally {
    closeSync(fd)
    rmSync(lock, { force: true })
  }
}

async function runLocked({ repo, home, env, say, now }) {
  const branch = git(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD'], { env, allowFail: true })
  if (branch.status !== 0 || branch.stdout.trim() !== 'main') {
    say(`the checkout is on ${branch.status === 0 ? branch.stdout.trim() : 'a detached commit'}; skipping`)
    return { status: 'skipped', why: 'not on main' }
  }
  const dirty = git(repo, ['status', '--porcelain'], { env }).stdout.trim()
  if (dirty) {
    say('the checkout has uncommitted changes; skipping')
    return { status: 'skipped', why: 'dirty checkout' }
  }

  git(repo, ['fetch', 'origin', 'main'], { env })
  const before = git(repo, ['rev-parse', 'HEAD'], { env }).stdout.trim()
  const remote = git(repo, ['rev-parse', 'origin/main'], { env }).stdout.trim()
  if (before !== remote) {
    const canMove = git(repo, ['merge-base', '--is-ancestor', before, remote], { env, allowFail: true }).status === 0
    if (!canMove) {
      say('local main has commits that are not on origin/main; skipping')
      return { status: 'skipped', why: 'local main is not behind origin/main' }
    }
    git(repo, ['merge', '--ff-only', 'origin/main'], { env })
    say(`checkout moved to ${git(repo, ['rev-parse', '--short', 'HEAD'], { env }).stdout.trim()}`)
  }

  const at = git(repo, ['rev-parse', 'HEAD'], { env }).stdout.trim()
  let latest = versions({ env, home }).at(-1) ?? null
  if (!latest || latest.commit !== at) {
    let mayCut = true
    if (latest && !productChanged(repo, latest.commit, at)) {
      say('new commits do not change app code; no new version needed')
      mayCut = false
    }
    if (mayCut) {
      const waitFor = safeToSwitch({ home, env, now })
      if (!waitFor.ok) {
        say(`new app code is on main but has no version yet; waiting because ${waitFor.why}`)
        mayCut = false
      } else {
        const madeAt = Number(git(repo, ['show', '-s', '--format=%ct', at], { env }).stdout.trim()) * 1000
        const waitMs = settlingMs(madeAt, now.getTime())
        if (waitMs > 0) {
          say(`new app code is still settling; no version made yet (about ${Math.ceil(waitMs / 60000)} min left)`)
          mayCut = false
        }
      }
    }
    if (mayCut) {
      const from = latest?.commit ?? null
      const priorNumber = latest?.number ?? 0
      const changed = from
        ? git(repo, ['diff', '--name-only', `${from}..${at}`], { env }).stdout.trim().split('\n').filter(Boolean)
        : []
      const dirs = from ? installDirsForLockChanges(changed) : [...INSTALL_DIRS]
      for (const dir of dirs) {
        say(`installing dependencies in ${dir}`)
        exec('npm', ['ci', '--prefix', dir, '--no-audit', '--no-fund'], { cwd: repo, env })
      }
      const says = saysFor(repo, from, at, env)
      say(`making a version from ${at.slice(0, 8)}: ${says.join('; ')}`)
      let made
      try {
        made = await cut({
          repo,
          commit: at,
          says,
          env,
          home,
          now,
          guard: async () => {
            const remote = git(repo, ['ls-remote', 'origin', 'refs/heads/main'], { env }).stdout.split(/\s+/)[0]
            if (remote !== at) throw Object.assign(new Error('origin/main moved while the version tests ran; no version was made'), { code: 'auto_abort' })
            const newest = versions({ env, home }).at(-1)
            if (newest && newest.number > priorNumber) {
              throw Object.assign(new Error(`version ${newest.number} was made while the version tests ran; no version was made`), { code: 'auto_abort' })
            }
          },
        })
      } catch (error) {
        if (error.code === 'auto_abort') {
          say(error.message)
          latest = versions({ env, home }).at(-1) ?? latest
        } else {
          throw error
        }
      }
      if (made) {
        latest = made
        say(`made version ${made.number} with ${made.tests} tests passed`)
      }
    }
  }

  if (!latest) return { status: 'no-version' }
  const current = currentNumber({ env, home })
  if (current === latest.number) {
    say(`version ${latest.number} is in use; up to date`)
    return { status: 'current', version: latest.number }
  }
  if (current && current > latest.number) {
    say(`version ${current} is newer than version ${latest.number}; leaving it`)
    return { status: 'newer', version: current }
  }
  const inMain = git(repo, ['merge-base', '--is-ancestor', latest.commit, at], { env, allowFail: true }).status === 0
  if (!inMain) {
    say(`version ${latest.number} was cut from a commit that is not in main; not switching`)
    return { status: 'skipped', why: 'version is not from main' }
  }
  if (current) {
    const currentVersion = versions({ env, home }).find((v) => v.number === current)
    if (currentVersion && currentVersion.commit !== latest.commit
      && git(repo, ['merge-base', '--is-ancestor', latest.commit, currentVersion.commit], { env, allowFail: true }).status === 0) {
      say(`version ${latest.number} is older than version ${current} in code; not switching`)
      return { status: 'older', version: current }
    }
  }
  const safe = safeToSwitch({ home, env, now, appClosed: false })
  if (!safe.ok) {
    say(`version ${latest.number} is ready; waiting to switch because ${safe.why}`)
    notifyDesktop({ home, env, kind: 'ready', number: latest.number, says: latest.says, why: safe.why, say })
    return { status: 'waiting', version: latest.number }
  }
  const used = useVersion(latest.number, { how: 'auto', env, home, now })
  say(`version ${used.to} will be used from the next app start`)
  notifyDesktop({ home, env, kind: 'switched', number: used.to, says: latest.says, say })
  return { status: 'switched', version: used.to }
}

function install({ home = homedir(), env = process.env, node = process.execPath, repo = REPO } = {}) {
  const paths = unitPaths({ home, env })
  const texts = unitTexts({ repo, home, node, env })
  mkdirSync(paths.dir, { recursive: true })
  writeFileSync(paths.service, texts.service)
  writeFileSync(paths.timer, texts.timer)
  systemctl(['daemon-reload'], { env })
  systemctl(['enable', '--now', UNIT_TIMER], { env })
  console.log(`HaxJobs auto-update installed.\n  timer: ${paths.timer}\n  service: ${paths.service}\nIt runs every 10 minutes and logs to: journalctl --user -u ${UNIT_SERVICE}`)
}

function uninstall({ home = homedir(), env = process.env } = {}) {
  const paths = unitPaths({ home, env })
  systemctl(['disable', '--now', UNIT_TIMER], { env, allowFail: true })
  rmSync(paths.timer, { force: true })
  rmSync(paths.service, { force: true })
  systemctl(['daemon-reload'], { env, allowFail: true })
  console.log('HaxJobs auto-update removed. Versions already made are kept.')
}

function status({ env = process.env } = {}) {
  const timer = spawnSync('systemctl', ['--user', 'list-timers', UNIT_TIMER, '--no-pager'], { env, stdio: 'inherit' })
  spawnSync('systemctl', ['--user', 'status', UNIT_SERVICE, '--no-pager', '-n', '12'], { env, stdio: 'inherit' })
  return timer.status ?? 0
}

async function main([command = 'run', ...rest]) {
  if (command === 'run') {
    await run()
    return
  }
  if (command === 'check') {
    const result = await inspect()
    if (rest.includes('--json')) console.log(JSON.stringify(result))
    else console.log(checkText(result))
    return
  }
  if (command === 'install') {
    install()
    return
  }
  if (command === 'uninstall') {
    uninstall()
    return
  }
  if (command === 'status') {
    process.exitCode = status()
    return
  }
  throw new Error('use run, check, install, status or uninstall')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2))
  } catch (error) {
    console.error(`auto-update: ${error.message}`)
    process.exitCode = 1
  }
}
