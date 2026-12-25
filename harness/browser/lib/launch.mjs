// Plan 042 S7 follow-up: start the owner's Chrome with the HaxJobs extension when the HaxJobs browser helper is not
// running. The owner asked that Hax open Chrome itself rather than the owner opening it. If Chrome is already open the
// normal helper connection is used first and this is never called; this is only the fallback for a closed browser.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = resolve(HERE, '..', '..', '..')

const BINARIES = {
  chrome: ['google-chrome', 'google-chrome-stable', '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'],
  edge: ['microsoft-edge', 'microsoft-edge-stable', '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'],
  brave: ['brave-browser', 'brave', '/usr/bin/brave-browser', '/usr/bin/brave'],
}

/** The browser executable to start: an explicit env override, then common Linux paths, then a plain name for PATH. */
export function browserBinary(browser = 'chrome', env = process.env) {
  const explicit = env.HJ_BROWSER_BIN || env.HJ_CHROME_BIN
  if (explicit) return { bin: explicit, exists: existsSync(explicit) || !explicit.includes('/') }
  for (const candidate of BINARIES[browser] ?? BINARIES.chrome) {
    if (candidate.startsWith('/') && existsSync(candidate)) return { bin: candidate, exists: true }
  }
  const name = (BINARIES[browser] ?? BINARIES.chrome).find((x) => !x.startsWith('/'))
  return { bin: name ?? 'google-chrome', exists: false }
}

/** Arguments for the start: load the unpacked HaxJobs extension in the owner's normal profile if Chrome was closed. */
export function launchArgs({ browser = 'chrome', repo = REPO } = {}) {
  const extension = join(repo, 'harness', 'browser', 'extension')
  return [`--load-extension=${extension}`, '--new-window', 'about:blank']
}

/**
 * Start the browser in the background. Returns `{ launched, bin, args }` or `{ launched: false, error }`. Never waits
 * for the window; the browser backend waits for the helper to connect. `spawnImpl` is injectable for tests.
 */
export async function launchOwnerBrowser({ browser = 'chrome', env = process.env, repo = REPO, spawnImpl = spawn } = {}) {
  if (env.HJ_BROWSER_LAUNCH === '0') return { launched: false, skipped: true, reason: 'launch is off' }
  const found = browserBinary(browser, env)
  if (!found.exists) return { launched: false, error: `Could not find ${browser}: ${found.bin}` }
  const args = launchArgs({ browser, repo })
  try {
    const child = spawnImpl(found.bin, args, { detached: true, stdio: 'ignore', env })
    child?.unref?.()
    return { launched: true, bin: found.bin, args }
  } catch (error) {
    return { launched: false, error: String(error?.message ?? error).slice(0, 200) }
  }
}
