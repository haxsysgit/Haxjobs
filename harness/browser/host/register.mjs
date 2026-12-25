#!/usr/bin/env node
// One-time registration of the HaxJobs native helper for Chrome (Plan 009 slice 3). It writes three
// files into harness/browser/host/local/ (gitignored): the native messaging manifest Chrome reads,
// host.cmd that Chrome starts, and host.config.json with the upload folder and the log folder from
// the person's pack. Then it writes one per-user registry key pointing Chrome at the manifest. No
// admin rights, nothing else on the machine. Edge and Brave are slice 6.
//
//   node harness/browser/host/register.mjs [--dry-run] [--unregister] [--out <folder>] [--no-registry]
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync, realpathSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { findRoot, paths } from '../../../hj/lib/root.mjs'
import { BROWSERS } from '../lib/pipe-backend.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const HOST_NAME = 'com.haxjobs.browser'
export const regKey = (browser = 'chrome') => `HKCU\\Software\\${BROWSERS[browser].reg}\\NativeMessagingHosts\\${HOST_NAME}`
export const REG_KEY = regKey('chrome')

/** The extension id Chrome gives an unpacked extension with this manifest key. */
export function extensionId(manifestPath = join(HERE, '..', 'extension', 'manifest.json')) {
  const { key } = JSON.parse(readFileSync(manifestPath, 'utf8'))
  if (!key) throw new Error('the extension manifest has no key, so its id is not fixed')
  const hex = createHash('sha256').update(Buffer.from(key, 'base64')).digest('hex').slice(0, 32)
  return [...hex].map((h) => String.fromCharCode(97 + parseInt(h, 16))).join('')
}

// Chrome keeps the file names it was first registered with; Edge and Brave get their own manifest and
// a helper .cmd that names the browser, so each helper opens its own pipe (slice 6).
export function plan({ root = findRoot(), out = join(HERE, 'local'), node = process.execPath, browser = 'chrome' } = {}) {
  if (!BROWSERS[browser]) throw new Error(`unknown browser ${browser}: chrome, edge or brave`)
  const p = paths(root)
  const id = extensionId()
  const tag = browser === 'chrome' ? '' : `.${browser}`
  const cmd = join(out, browser === 'chrome' ? 'host.cmd' : `host-${browser}.cmd`)
  const manifest = join(out, `${HOST_NAME}${tag}.json`)
  const files = {
    [manifest]: JSON.stringify({
      name: HOST_NAME,
      description: 'HaxJobs browser helper: lets one agent session at a time drive the HaxJobs tab group',
      path: cmd,
      type: 'stdio',
      allowed_origins: [`chrome-extension://${id}/`],
    }, null, 2) + '\n',
    [cmd]: `@echo off\r\n"${node}" "${resolve(HERE, 'host.mjs')}"${browser === 'chrome' ? '' : ` --browser=${browser}`} %*\r\n`,
    [join(out, 'host.config.json')]: JSON.stringify({
      uploadRoots: [resolve(p.applications)],
      logDir: resolve(root, 'logs', 'browser'),
    }, null, 2) + '\n',
  }
  const reg = ['add', regKey(browser), '/ve', '/t', 'REG_SZ', '/d', manifest, '/f']
  return { id, out, files, reg, browser }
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
  for (const browser of browsers) {
    const p = plan({ out, browser })
    const name = BROWSERS[browser].name
    if (has('--unregister')) {
      if (!has('--dry-run')) {
        if (!has('--no-registry')) { try { execFileSync('reg', ['delete', regKey(browser), '/f'], { stdio: 'ignore' }) } catch { /* not there */ } }
        // The shared config stays while another browser may still use it.
        for (const f of Object.keys(p.files)) if (existsSync(f) && !f.endsWith('host.config.json')) rmSync(f)
      }
      console.log(`${name}: ${has('--dry-run') ? 'would remove' : 'removed'} the registry key ${regKey(browser)} and its files in ${p.out}.`)
      continue
    }
    console.log(`${name}: extension id ${p.id}`)
    for (const [f, body] of Object.entries(p.files)) {
      console.log(`  ${has('--dry-run') ? 'Would write' : 'Writing'} ${f}`)
      if (!has('--dry-run')) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, body) }
    }
    console.log(`  ${has('--dry-run') || has('--no-registry') ? 'Would run' : 'Running'}: reg ${p.reg.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`)
    if (!has('--dry-run') && !has('--no-registry')) execFileSync('reg', p.reg, { stdio: 'ignore' })
    console.log(`  Then load harness/browser/extension in ${BROWSERS[browser].page} (Developer mode, Load unpacked).`)
  }
  // Run from an agent shell inside a packaged app (the Claude desktop app), the key lands in that
  // app's private registry and the browser reports "Specified native messaging host not found".
  if (!has('--unregister')) console.log('Run this from your own terminal: a key written from inside a packaged app is not seen by the browser.')
}
