#!/usr/bin/env node
// Install a source-linked HaxJobs DSH profile into a DSH home.
//
//   node scripts/install-profile.mjs [--profile Haxjobs] [--home ~/.local/share/haxjobs/dsh-home] [--app-home ~/.haxjobs] [--dry-run] [--no-install]
//
// It writes <home>/profiles/<profile>/package.json linking the local bundles from this checkout, copies the profile's
// own patch layer, and (unless --no-install) runs pnpm install in the profile folder. It never overwrites an existing
// profile unless --force is passed, never installs globally and never touches a person's campaign data.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ownDshHome } from '../harness/dsh/bin/dsh-home.mjs'
import { linkPackages } from './link-workspace-packages.mjs'
import { installShippedSkills, migratePersonSkills } from '../hj/lib/skill-install.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name, fallback = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] ?? fallback : fallback }
const has = (name) => args.includes(name)
const profile = flag('--profile', 'Haxjobs')
const appHome = flag('--app-home', null)
const home = resolve(flag('--home', ownDshHome()))
const dryRun = has('--dry-run')
const force = has('--force')
const install = !has('--no-install')

if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(profile)) {
  console.error('install: --profile must be a plain name, for example Haxjobs')
  process.exit(2)
}
const dir = join(home, 'profiles', profile)
const local = {
  '@haxsys/skills': join(REPO, 'skills'),
  '@haxsys/hj': join(REPO, 'hj'),
  '@haxsys/hax-browser': join(REPO, 'harness', 'browser'),
  '@haxsys/dsh-runtime': join(REPO, 'harness', 'dsh'),
  '@haxsys/dsh-hax': join(REPO, 'harness', 'dsh', 'hax'),
  '@haxsys/dsh-haxjobs': join(REPO, 'harness', 'dsh', 'haxjobs'),
  '@haxsys/dsh-haxjobs-web': join(REPO, 'harness', 'dsh', 'haxjobs-web'),
  '@haxsys/dsh-hj-conversation': join(REPO, 'harness', 'dsh', 'hj-conversation'),
  '@haxsys/dsh-hj-sidebar': join(REPO, 'harness', 'dsh', 'hj-sidebar'),
  '@haxsys/dsh-hj-policy': join(REPO, 'harness', 'dsh', 'hj-policy'),
}
linkPackages({ root: REPO })
for (const [name, path] of Object.entries(local)) {
  if (!existsSync(join(path, 'package.json'))) {
    console.error(`install: ${name} is missing at ${path}; run this from a full HaxJobs checkout`)
    process.exit(1)
  }
}

const manifest = {
  name: `dsh-profile-${profile}`,
  private: true,
  dependencies: {
    ...Object.fromEntries(Object.entries(local).map(([name, path]) => [name, `link:${path}`])),
  },
  dsh: {
    profile: {
      bundles: [
        '@deepseek-ai/dsh-base',
        '@haxsys/dsh-haxjobs-web',
        '@haxsys/dsh-hax',
        '@haxsys/dsh-haxjobs',
      ],
    },
    desktopNextScheduleBundle: 2,
    desktopNextPlugins: 1,
  },
}

const manifestText = JSON.stringify(manifest, null, 2) + '\n'
const existing = existsSync(join(dir, 'package.json')) ? readFileSync(join(dir, 'package.json'), 'utf8') : null
if (existing !== null && existing !== manifestText && !force && !dryRun) {
  console.error(`install: ${dir} already has a different profile package.json; nothing written. Use --force to replace it.`)
  process.exit(1)
}
console.log(`install: profile ${profile}`)
console.log(`  home: ${home}`)
console.log(`  dir:  ${dir}`)
console.log(`  repo: ${REPO}`)
if (dryRun) {
  console.log('  dry run: would write package.json, copy profile/cordis.patch.yml' + (appHome ? `, install shipped skills and migrate old person skills into ${resolve(appHome)}` : '') + ' and run pnpm install')
  process.exit(0)
}

mkdirSync(dir, { recursive: true })
writeFileSync(join(dir, 'package.json'), manifestText)
const patch = join(REPO, 'harness', 'dsh', 'haxjobs', 'profile', 'cordis.patch.yml')
if (existsSync(patch) && !existsSync(join(dir, 'cordis.patch.yml'))) copyFileSync(patch, join(dir, 'cordis.patch.yml'))
console.log('  wrote package.json and profile patch')
if (appHome) {
  const target = resolve(appHome)
  const source = join(REPO, 'skills')
  const done = installShippedSkills({ home: target, source })
  console.log(`  shipped skills installed in ${done.dir} (${done.installed.length} new, ${done.updated.length} updated, ${done.removed.length} removed)`)
  try {
    const migrated = migratePersonSkills({ home: target, source })
    const commits = migrated.git.filter((x) => x.committed).length
    if (migrated.changed || migrated.conflicts.length || migrated.left.length) {
      const saved = migrated.backedUp.filter((x) => !x.reused).length
      console.log(`  old person skills: ${saved} backed up, ${migrated.copied.length} guide(s) copied, ${migrated.removed.length} old copies removed, ${migrated.conflicts.length} conflict(s), ${migrated.left.length} left${commits ? `, ${commits} commit(s)` : ''}`)
    }
    for (const g of migrated.git.filter((x) => x.error)) console.error(`  old person skills in ${g.person} were not committed: ${g.error}`)
  } catch (error) {
    console.error(`  old person skills were not migrated: ${error.message}`)
  }
}

if (install) {
  const pnpm = process.env.PNPM || 'pnpm'
  const run = spawnSync(pnpm, ['install', '--dir', dir], { stdio: 'inherit', env: process.env })
  if (run.error) {
    console.error(`install: could not run pnpm (${run.error.message}). Install dependencies yourself: pnpm install --dir ${dir}`)
    process.exit(1)
  }
  if (run.status !== 0) process.exit(run.status ?? 1)
} else {
  console.log(`  skipped install; run: pnpm install --dir ${dir}`)
}
console.log(`install: done. Start it with: node harness/dsh/bin/serve.mjs --profile ${profile} --host 127.0.0.1 --port 3181`)
