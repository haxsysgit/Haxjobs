// Browser helper path and token helpers shared by the campaign engine and the browser tool server.
// The link itself lives in harness/browser/lib/pipe-backend.mjs; these pieces only read the runtime folder,
// choose the browser and read the owner-only token file.
import { homedir } from 'node:os'
import { join as joinPath, basename } from 'node:path'
import { readFileSync, statSync } from 'node:fs'

// The browsers the extension runs in (Plan 009 slice 6). Each starts its own helper, so each has its
// own pipe; Chrome keeps the name it had. `reg` is the browser's own folder under HKCU\Software.
export const BROWSERS = {
  chrome: { name: 'Chrome', pipe: 'haxjobs-browser', reg: 'Google\\Chrome', page: 'chrome://extensions' },
  edge: { name: 'Edge', pipe: 'haxjobs-browser-edge', reg: 'Microsoft\\Edge', page: 'edge://extensions' },
  brave: { name: 'Brave', pipe: 'haxjobs-browser-brave', reg: 'BraveSoftware\\Brave-Browser', page: 'brave://extensions' },
}
/** Which browser: the flag, else HJ_BROWSER_APP, else Chrome. */
export function browserOf(env = process.env, flag) {
  const b = flag || env.HJ_BROWSER_APP || 'chrome'
  if (!BROWSERS[b]) throw new Error(`unknown browser ${b}: chrome, edge or brave`)
  return b
}
/**
 * Plan 045: the helper's socket and token live in an owner-only runtime directory, not in the shared temp folder.
 * Unix uses $XDG_RUNTIME_DIR/haxjobs when the desktop provides one, else ~/.haxjobs/runtime (0700). On Windows,
 * where a pipe is a kernel name, the token sits in the same runtime folder and the pipe keeps its short name.
 * HJ_BROWSER_RUNTIME_DIR overrides the folder, and HJ_BROWSER_PIPE/HJ_BROWSER_TOKEN_FILE override the paths.
 */
export function runtimeDir(env = process.env) {
  if (env.HJ_BROWSER_RUNTIME_DIR) return env.HJ_BROWSER_RUNTIME_DIR
  if (process.platform !== 'win32' && env.XDG_RUNTIME_DIR && env.XDG_RUNTIME_DIR.trim()) return joinPath(env.XDG_RUNTIME_DIR, 'haxjobs')
  return joinPath(homedir(), '.haxjobs', 'runtime')
}
export function defaultPipe(env = process.env, browser) {
  const b = browserOf(env, browser) // checked even when overridden, so a typo is caught
  if (env.HJ_BROWSER_PIPE) return env.HJ_BROWSER_PIPE
  const base = BROWSERS[b].pipe + (env.HJ_BROWSER_PIPE_SUFFIX || '')
  return process.platform === 'win32' ? `\\\\.\\pipe\\${base}` : joinPath(runtimeDir(env), `${base}.sock`)
}
/**
 * Plan 041 S0 P0-8: the owner-only token file beside the helper's pipe. On Unix it sits beside the socket; on
 * Windows (where a pipe is not a file) it sits in the temp folder under the pipe's own name. HJ_BROWSER_TOKEN_FILE
 * overrides both for a test or a managed install. The helper writes it 0600; the driver reads it at each connect.
 */
export function tokenPathFor(pipePath, env = process.env) {
  if (env.HJ_BROWSER_TOKEN_FILE) return env.HJ_BROWSER_TOKEN_FILE
  if (process.platform !== 'win32') return `${pipePath}.token`
  return joinPath(env.HJ_BROWSER_RUNTIME_DIR || joinPath(homedir(), '.haxjobs', 'runtime'), `${basename(String(pipePath).replace(/[\\/]+$/, ''))}.token`)
}
export function readPipeToken(pipePath, env = process.env) {
  try {
    const file = tokenPathFor(pipePath, env)
    if (process.platform !== 'win32') {
      const st = statSync(file)
      if (!st.isFile() || (typeof process.getuid === 'function' && st.uid !== process.getuid()) || (st.mode & 0o077) !== 0) return null
    }
    const token = readFileSync(file, 'utf8').trim()
    return token || null
  } catch { return null }
}
