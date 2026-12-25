// Plan 042 S9: the Linux-first background worker service. This prepares a user systemd unit and the commands that
// would enable it at login. Installing it on the owner's machine is a reserved owner gate: nothing here starts a
// service or writes outside the paths the caller passes.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'

export const WORKER_UNIT_NAME = 'haxjobs-worker.service'
export const WORKER_UNIT_SCHEMA = 'hax.workerunit/1'

const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const quote = (s) => (/[\s"'\\]/.test(s) ? `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"` : s)

/** The path for the user's systemd unit; XDG_CONFIG_HOME is respected. */
export function workerUnitPath({ home = homedir(), configHome = process.env.XDG_CONFIG_HOME, unitName = WORKER_UNIT_NAME } = {}) {
  const base = clean(configHome) || join(home, '.config')
  const name = clean(unitName)
  if (!/^[A-Za-z0-9_.@-]+\.service$/.test(name)) throw new Error('worker unit: unit name must be a plain service file name')
  return join(base, 'systemd', 'user', name)
}

/**
 * The user systemd unit text. It starts the worker at login and restarts it on failure. It sets only the app home and
 * code folders; no secrets are written into the unit.
 */
export function workerUnitText({ home = homedir(), code = process.cwd(), node = process.execPath, haxjobsHome = null, root = null, intervalMs = 60_000, unitName = WORKER_UNIT_NAME } = {}) {
  const repo = resolve(clean(code) || process.cwd())
  const nodePath = clean(node) || process.execPath
  const appHome = clean(haxjobsHome) || join(home, '.haxjobs')
  const cli = join(repo, 'hj', 'bin', 'hj.mjs')
  const openRoot = clean(root)
  const ms = Number.isFinite(intervalMs) && intervalMs >= 5000 ? Math.round(intervalMs) : 60_000
  const name = clean(unitName) || WORKER_UNIT_NAME
  if (!/^[A-Za-z0-9_.@-]+\.service$/.test(name)) throw new Error('worker unit: unit name must be a plain service file name')
  return `# HaxJobs background worker (Plan 042 S9). Installed only when the owner asks.
[Unit]
Description=HaxJobs background worker
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${quote(repo)}
Environment=HAXJOBS_HOME=${quote(appHome)}
Environment=HJ_CODE=${quote(repo)}${openRoot ? `\nEnvironment=HJ_ROOT=${quote(resolve(openRoot))}` : ''}
ExecStart=${quote(nodePath)} ${quote(cli)} worker run --interval ${ms}
Restart=on-failure
RestartSec=30
NoNewPrivileges=true

[Install]
WantedBy=default.target
`
}

/** What installing would do: the path, the unit text and the commands to run. It writes only when `write` is true. */
export function planWorkerInstall({ home = homedir(), configHome = process.env.XDG_CONFIG_HOME, code = process.cwd(), node = process.execPath, haxjobsHome = null, root = null, intervalMs = 60_000, write = false } = {}) {
  const path = workerUnitPath({ home, configHome })
  const unit = workerUnitText({ home, code, node, haxjobsHome, root, intervalMs })
  let written = false
  if (write) { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, unit, 'utf8'); written = true }
  return {
    schema: WORKER_UNIT_SCHEMA,
    unit: unit,
    path,
    written,
    exists: existsSync(path),
    commands: [['systemctl', ['--user', 'daemon-reload']], ['systemctl', ['--user', 'enable', '--now', WORKER_UNIT_NAME]]],
    note: 'This only starts the worker at login. The worker only looks and reads; it never submits, sends or signs in.',
  }
}
