#!/usr/bin/env node
// Check the local HaxJobs developer install: Node, DSH, profile, linked bundles, dependencies and repository hygiene.
//
//   node scripts/doctor.mjs [--profile Haxjobs] [--home ~/.local/share/haxjobs/dsh-home]
//
// Exit 0 when no check failed; warnings point at optional pieces. It never starts a server or writes anything.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ownDshHome } from '../harness/dsh/bin/dsh-home.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name, fallback = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] ?? fallback : fallback }
const profile = flag('--profile', 'Haxjobs')
const home = resolve(flag('--home', ownDshHome()))
const dshApp = process.env.DSH_APP || '/opt/DSH NEXT'
let failed = 0
const ok = (text) => console.log(`ok    ${text}`)
const warn = (text) => console.log(`warn  ${text}`)
const bad = (text) => { failed++; console.log(`fail  ${text}`) }

const major = Number(process.versions.node.split('.')[0])
if (major >= 24) ok(`Node ${process.versions.node}`)
else bad(`Node ${process.versions.node} is too old; Node 24 or later is needed`)

if (existsSync(join(REPO, 'hj', 'bin', 'hj.mjs')) && existsSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'cordis.patch.yml'))) ok(`checkout ${REPO}`)
else bad(`checkout at ${REPO} does not look complete`)

if (existsSync(dshApp)) ok(`DSH install ${dshApp}`)
else warn(`DSH install not found at ${dshApp}; set DSH_APP to your DSH Next install to run the app`)

const dir = join(home, 'profiles', profile)
const manifest = join(dir, 'package.json')
if (existsSync(manifest)) {
  try {
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
    const bundles = pkg?.dsh?.profile?.bundles ?? []
    for (const name of ['@haxjobs/dsh-hax', '@haxjobs/dsh-haxjobs', '@haxjobs/dsh-haxjobs-web']) {
      if (!bundles.includes(name)) warn(`profile ${profile} does not list ${name} in dsh.profile.bundles`)
    }
    if (bundles.includes('@changfenhuang/dsh-annotation')) warn(`profile ${profile} still lists @changfenhuang/dsh-annotation`)
    for (const name of ['@haxjobs/dsh-hj-conversation', '@haxjobs/dsh-hj-sidebar', '@haxjobs/dsh-hj-policy']) {
      if (!pkg?.dependencies?.[name]) warn(`profile ${profile} does not depend on ${name}`)
    }
    ok(`profile ${profile} at ${dir}`)
    if (existsSync(join(dir, 'node_modules'))) ok('profile dependencies installed')
    else warn(`profile dependencies are not installed; run: pnpm install --dir ${dir}`)
  } catch (error) {
    bad(`profile manifest is not readable JSON: ${error.message}`)
  }
} else {
  warn(`profile ${profile} not installed at ${dir}; run: node scripts/install-profile.mjs --profile ${profile}`)
}

for (const [name, rel] of Object.entries({
  'hj dependencies': 'hj/node_modules',
  'shell dependencies': 'harness/dsh/haxjobs/hj-shell/node_modules',
})) {
  if (existsSync(join(REPO, rel))) ok(name)
  else warn(`${name} are not installed at ${rel}`)
}

let privatePaths = 0
for (const rel of ['harness/dsh/hax/cordis.patch.yml', 'harness/dsh/haxjobs/cordis.patch.yml', 'harness/dsh/haxjobs-web/cordis.patch.yml']) {
  const text = readFileSync(join(REPO, rel), 'utf8')
  if (/\/home\/haxsys|\/opt\/haxjobs|\/opt\/hax-tools/.test(text)) { bad(`${rel} still carries an absolute checkout path`); privatePaths++ }
}
if (!privatePaths) ok('bundle patches carry no absolute checkout paths')

console.log(failed ? `doctor: ${failed} check(s) failed` : 'doctor: ok')
process.exit(failed ? 1 : 0)
