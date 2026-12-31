#!/usr/bin/env node
// Pack the public HaxJobs DSH packages into tarballs without publishing them.
//
//   node scripts/pack-packages.mjs [--out <directory>]
//
// The files are the installed profile packages: three bundles, the two client forks and the safety policy.
// A caller can pass a temporary output folder; nothing leaves this computer.
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** The packages installed into a HaxJobs DSH profile, in dependency-safe order. */
export const PACKAGES = [
  { name: '@haxsys/skills', folder: '.agents' },
  { name: '@haxsys/hj', folder: 'hj' },
  { name: '@haxsys/hax-browser', folder: 'harness/browser' },
  { name: '@haxsys/dsh-runtime', folder: 'harness/dsh' },
  { name: '@haxsys/dsh-hj-policy', folder: 'harness/dsh/hj-policy' },
  { name: '@haxsys/dsh-hax', folder: 'harness/dsh/hax' },
  { name: '@haxsys/dsh-hj-conversation', folder: 'harness/dsh/hj-conversation' },
  { name: '@haxsys/dsh-hj-sidebar', folder: 'harness/dsh/hj-sidebar' },
  { name: '@haxsys/dsh-haxjobs-web', folder: 'harness/dsh/haxjobs-web' },
  { name: '@haxsys/dsh-haxjobs', folder: 'harness/dsh/haxjobs' },
]

/** Pack every package into `out`; return the tarball paths and npm's own file list. */
export function packAll({ out = mkdtempSync(join(tmpdir(), 'haxjobs-pack-')), npm = process.env.NPM || 'npm', packages = PACKAGES } = {}) {
  mkdirSync(out, { recursive: true })
  const packed = []
  for (const pkg of packages) {
    const report = spawnSync(npm, ['pack', '--json', '--ignore-scripts', '--pack-destination', out], {
      cwd: join(REPO, pkg.folder),
      env: { ...process.env, npm_config_update_notifier: 'false' },
      encoding: 'utf8',
    })
    if (report.error) throw new Error(`pack: could not run ${npm} for ${pkg.name}: ${report.error.message}`)
    if (report.status !== 0) {
      throw new Error(`pack: ${pkg.name} did not pack: ${(report.stderr || report.stdout || '').trim().slice(0, 500)}`)
    }
    let result
    try {
      ;[result] = JSON.parse(report.stdout)
    } catch {
      throw new Error(`pack: ${pkg.name} did not print readable npm output`)
    }
    packed.push({
      ...pkg,
      version: result.version,
      filename: result.filename,
      tarball: join(out, result.filename),
      files: (result.files ?? []).map((file) => file.path),
    })
  }
  return { out, packages: packed }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const at = process.argv.indexOf('--out')
  const out = at >= 0 ? resolve(process.argv[at + 1] ?? '') : undefined
  if (at >= 0 && !process.argv[at + 1]) {
    console.error('pack-packages: --out needs a folder')
    process.exit(2)
  }
  const packed = packAll(out ? { out } : {})
  console.log(JSON.stringify(packed, null, 2))
}
