#!/usr/bin/env node
// One-time registration of the HaxJobs native helper for Chrome, Edge and Brave (Plan 009 slice 3;
// Linux registration in Plan 044). On Windows it writes the native messaging manifest, host.cmd and
// host.config.json into harness/browser/host/local/ (gitignored) and one per-user registry key per
// browser pointing at the manifest. On Linux it writes host.sh and host.config.json into that folder
// and the native messaging manifest into each browser's own config folder, with no registry key.
// Neither needs admin rights or touches anything else on the machine.
//
//   node harness/browser/host/register.mjs [--dry-run] [--unregister] [--out <folder>] [--no-registry]
//                                         [--browser chrome|edge|brave|all] [--extension-id <id>]
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, realpathSync, chmodSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findRoot, paths } from '@haxsys/hj/lib/root.mjs'
import { BROWSERS } from '../lib/pipe-backend.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const HOST_NAME = 'com.haxjobs.browser'
export const regKey = (browser = 'chrome') => `HKCU\\Software\\${BROWSERS[browser].reg}\\NativeMessagingHosts\\${HOST_NAME}`
export const REG_KEY = regKey('chrome')
/** Where each browser looks for a user-level native messaging manifest on Linux, under XDG_CONFIG_HOME. */
export const LINUX_MANIFEST_DIRS = {
  chrome: 'google-chrome',
  edge: 'microsoft-edge',
  brave: join('BraveSoftware', 'Brave-Browser'),
}
/** The folder Linux Chrome, Edge or Brave reads native messaging manifests from. */
export function linuxManifestDir(browser = 'chrome', { home = homedir(), env = process.env } = {}) {
  if (!LINUX_MANIFEST_DIRS[browser]) throw new Error(`unknown browser ${browser}: chrome, edge or brave`)
  const base = env.XDG_CONFIG_HOME?.trim() || join(home, '.config')
  return join(base, LINUX_MANIFEST_DIRS[browser], 'NativeMessagingHosts')
}

/** The extension id Chrome gives an unpacked extension with this manifest key. */
export function extensionId(manifestPath = join(HERE, '..', 'extension', 'manifest.json'), given = null) {
  if (given) {
    if (!/^[a-p]{32}$/.test(given)) throw new Error(`extension id "${given}" is not 32 lowercase letters a to p`)
    return given
  }
  const { key } = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!key) throw new Error('the extension manifest has no key, so its id is not fixed')
  const hex = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)
  return [...hex].map((h) => String.fromCharCode(97 + parseInt(h, 16))).join('')
}

// Chrome keeps the file names it was first registered with; Edge and Brave get their own manifest and
// a helper that names the browser, so each helper opens its own pipe (slice 6). Linux puts the manifest
// in each browser's own config folder and runs a small shell script that starts Node on host.mjs.
export function plan({
  root = findRoot(),
  out = join(HERE, 'local'),
  node = process.execPath,
  browser = 'chrome',
  platform = process.platform,
  home = homedir(),
  env = process.env,
  extensionId: givenId = null,
  register = true,
} = {}) {
  if (!BROWSERS[browser]) throw new Error(`unknown browser ${browser}: chrome, edge or brave`)
  if (platform !== 'win32' && platform !== 'linux') throw new Error(`native host registration supports Windows and Linux, not ${platform}`)
  const p = paths(root)
  const id = extensionId(undefined, givenId)
  const tag = browser === 'chrome' ? '' : `.${browser}`
  const isWin = platform === 'win32'
  const cmd = join(out, isWin
    ? (browser === 'chrome' ? 'host.cmd' : `host-${browser}.cmd`)
    : (browser === 'chrome' ? 'host.sh' : `host-${browser}.sh`))
  const manifest = isWin || !register
    ? join(out, `${HOST_NAME}${tag}.json`)
    : join(linuxManifestDir(browser, { home, env }), `${HOST_NAME}${tag}.json`)
  const manifestText = JSON.stringify({
      name: HOST_NAME,
      description: 'HaxJobs browser helper: lets one agent session at a time drive the HaxJobs tab group',
      path: cmd,
      type: 'stdio',
      allowed_origins: [`chrome-extension://${id}/`],
    }, null, 2) + '\n'
  // A standalone install may have no system Node and run the helper with its bundled Electron binary as Node.
  // ELECTRON_RUN_AS_NODE=1 makes that work and is ignored by a plain Node binary.
  const helperText = isWin
    ? `@echo off\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${node}" "${resolve(HERE, 'host.mjs')}"${browser === 'chrome' ? '' : ` --browser=${browser}`} %*\r\n`
    : `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec "${node}" "${resolve(HERE, 'host.mjs')}"${browser === 'chrome' ? '' : ` --browser=${browser}`} "$@"\n`
  const files = {
    [manifest]: manifestText,
    [cmd]: helperText,
    [join(out, 'host.config.json')]: JSON.stringify({
      uploadRoots: [resolve(p.applications)],
      logDir: resolve(root, 'logs', 'browser'),
    }, null, 2) + '\n',
  }
  const reg = isWin ? ['add', regKey(browser), '/ve', '/t', 'REG_SZ', '/d', manifest, '/f'] : null
  return { id, out, files, reg, browser, platform, manifest, helper: cmd, executables: isWin ? [] : [cmd] }
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const has = (f) => args.includes(f)
  const outAt = args.indexOf('--out')
  const out = outAt >= 0 ? resolve(args[outAt + 1]) : undefined
  // --browser chrome|edge|brave|all (default chrome).
  const bAt = args.indexOf('--browser')
  const asked = bAt >= 0 ? args[bAt + 1] : 'chrome'
  const browsers = asked === 'all' ? Object.keys(BROWSERS) : [asked]
  const idAt = args.indexOf('--extension-id')
  const givenId = idAt >= 0 ? args[idAt + 1] : null
  for (const browser of browsers) {
    const p = plan({ out, browser, extensionId: givenId, register: !has('--no-registry') })
    const name = BROWSERS[browser].name
    if (has('--unregister')) {
      if (!has('--dry-run')) {
        if (p.platform === 'win32' && !has('--no-registry')) { try { execFileSync('reg', ['delete', regKey(browser), '/f'], { stdio: 'ignore' }) } catch { /* not there */ } }
        // The shared config stays while another browser may still use it.
        for (const f of Object.keys(p.files)) if (existsSync(f) && !f.endsWith('host.config.json')) rmSync(f)
      }
      const where = p.platform === 'win32'
        ? `the registry key ${regKey(browser)}`
        : `the native host manifest in ${dirname(p.manifest)}`
      console.log(`${name}: ${has('--dry-run') ? 'would remove' : 'removed'} ${where} and its files in ${p.out}.`)
      continue
    }
    console.log(`${name}: extension id ${p.id}`)
    for (const [f, body] of Object.entries(p.files)) {
      console.log(`  ${has('--dry-run') ? 'Would write' : 'Writing'} ${f}`)
      if (!has('--dry-run')) {
        mkdirSync(dirname(f), { recursive: true })
        writeFileSync(f, body)
        if (p.executables.includes(f)) chmodSync(f, 0o755)
      }
    }
    if (p.platform === 'win32') {
      console.log(`  ${has('--dry-run') || has('--no-registry') ? 'Would run' : 'Running'}: reg ${p.reg.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`)
      if (!has('--dry-run') && !has('--no-registry')) execFileSync('reg', p.reg, { stdio: 'ignore' })
    } else if (has('--no-registry')) {
      console.log(`  Skipped browser registration; manifest template written in ${p.out}.`)
    } else {
      console.log(`  ${has('--dry-run') ? 'Would register' : 'Registered'} the helper in ${dirname(p.manifest)}`)
    }
    console.log(`  Then load harness/browser/extension in ${BROWSERS[browser].page} (Developer mode, Load unpacked).`)
  }
  // Run from an agent shell inside a packaged app (the Claude desktop app), the key lands in that
  // app's private registry and the browser reports "Specified native messaging host not found".
  if (!has('--unregister')) console.log('On Windows, run this from your own terminal: a key written from inside a packaged app is not seen by the browser.')
}
