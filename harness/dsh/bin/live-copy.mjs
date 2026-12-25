#!/usr/bin/env node
// live-copy.mjs: a copy of the person's own app to test on (Plan 054 slice 4; owner, 25 December 2026: "we need to find a way to test the
// live app"). HaxjobsDev has made-up and older people, so it cannot show what a change does to the real search. This runs the version
// in use on a fresh copy of the open person's folder and chats, so a test in it is not in their record, and nothing they do is in it.
//
//   node harness/dsh/bin/live-copy.mjs make                    take a new copy, in place of the last one
//   node harness/dsh/bin/live-copy.mjs start [--port 3186]     open the version in use on it
//       --code <folder>    another version, or the working folder, on the same copy
//       --dsh <version>    a DSH that dsh-try.mjs has fetched; it has no sign-in, so Hax does not answer there
//   node harness/dsh/bin/live-copy.mjs remove                  delete the copy
//
// The copy is ~/.haxjobs-copy, readable by its owner only. What is left out is what could reach the outside world or stand for the
// person: mail and its sign-in, saved passwords, and every approval they gave. The copy has no browser and does not look for jobs on
// its own. So nothing can be sent or applied for from it. Hax answers there with the same model and sign-in as the live app.
import { spawn } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { constants, zstdCompressSync, zstdDecompressSync } from 'node:zlib'
import { snapshotCampaign } from '../../../hj/lib/data/snapshot.mjs'
import { initRepo } from '../../../hj/lib/git.mjs'
import { openPerson, readSettings } from '../../../hj/lib/home.mjs'
import { rolloverNotesFile } from '../haxjobs/hj-data/rollover.mjs'
import { dshFolderName } from './chat-store.mjs'
import { runtimeHome } from './dsh-app.mjs'
import { haxjobsDshHome } from './dsh-home.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export const PROFILE = 'HaxjobsCopy'
const NOTE = 'this-is-a-copy.json'
export const copyHome = (home = homedir()) => join(home, '.haxjobs-copy')

/** Packs a chat as DSH does: the first line in a piece of its own, which is all DSH reads to list the chats, and a checksum on each. */
function pack(text) {
  const cut = text.indexOf('\n') + 1
  return Buffer.concat([text.slice(0, cut), text.slice(cut)].filter(Boolean).map((part) => zstdCompressSync(Buffer.from(part), { params: { [constants.ZSTD_c_checksumFlag]: 1 } })))
}

/** A saved chat with every mention of the person's folder changed to the copy's, so opening it cannot work in the real one. */
export function moveChat(file, from, to) {
  const packed = file.endsWith('.zstd')
  const raw = readFileSync(file)
  const text = (packed ? zstdDecompressSync(raw) : raw).toString('utf8')
  // A whole folder name only: /people/sam must not match /people/samir.
  const moved = text.replace(new RegExp(`${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'g'), () => to)
  if (moved !== text) writeFileSync(file, packed ? pack(moved) : moved, { mode: 0o600 })
}

function copyChats({ from, to, live, copy }) {
  const store = join(to, dshFolderName(copy))
  mkdirSync(store, { recursive: true, mode: 0o700 })
  const chats = join(from, dshFolderName(live))
  let n = 0
  if (existsSync(chats)) for (const chat of readdirSync(chats, { withFileTypes: true })) {
    if (!chat.isDirectory()) continue
    cpSync(join(chats, chat.name), join(store, chat.name), { recursive: true, preserveTimestamps: true, filter: (p) => !p.endsWith('session.lock') })
    for (const name of readdirSync(join(store, chat.name), { recursive: true })) {
      const file = join(store, chat.name, name)
      if (/\.jsonl(\.zstd)?$/.test(name) && statSync(file).isFile()) moveChat(file, live, copy)
    }
    n += 1
  }
  // The note chat-store.mjs looks for: nothing is to be fetched from DSH's shared store.
  writeFileSync(join(to, '.brought.json'), `${JSON.stringify({ from: chats, copied: n, at: new Date().toISOString() })}\n`, { mode: 0o600 })
  return n
}

/** Takes the copy. The real folder is only read. The new one takes the old one's place once it is whole. */
export function makeCopy({ home = homedir(), appHome = join(home, '.haxjobs'), now = new Date() } = {}) {
  const at = copyHome(home)
  if (existsSync(at) && !existsSync(join(at, NOTE))) throw new Error(`live-copy: ${at} was not made by this command, so it is left alone`)
  const open = openPerson(appHome)
  if (!open || !existsSync(join(open.dir, 'hax.person.json'))) throw new Error(`live-copy: nobody is set up in ${appHome}`)
  const next = `${at}.next`
  rmSync(next, { recursive: true, force: true })
  mkdirSync(join(next, 'people'), { recursive: true, mode: 0o700 })
  chmodSync(next, 0o700)
  writeFileSync(join(next, NOTE), `${JSON.stringify({ schema: 'haxjobs.live-copy/1', of: open.dir, taken_at: now.toISOString() }, null, 2)}\n`)
  const settings = readSettings(appHome)
  writeFileSync(join(next, 'haxjobs.json'), `${JSON.stringify({ ...settings, people: settings.people.filter((p) => p.id === open.id), open: open.id }, null, 2)}\n`)
  const folder = join(next, 'people', open.id)
  snapshotCampaign(open.dir, { to: folder, now })
  rmSync(join(folder, 'snapshot.json'))
  const person = join(at, 'people', open.id)
  const chats = copyChats({ from: join(appHome, 'sessions', open.id), to: join(next, 'sessions', open.id), live: open.dir, copy: person })
  initRepo(folder, { subject: 'A copy of the live app, to test on', home: next })
  rmSync(at, { recursive: true, force: true })
  renameSync(next, at)
  // Which chat is Hax's own, and how each day follows the last.
  const notes = rolloverNotesFile(open.dir, home)
  if (existsSync(notes)) {
    const to = rolloverNotesFile(person, home)
    writeFileSync(to, readFileSync(notes, 'utf8').replaceAll(open.dir, person), { mode: 0o600 })
  }
  return { at, person, id: open.id, chats }
}

/** The settings that make it a copy: no browser, no looking for jobs by itself, and a strip along the top that says so. */
export const PATCH = `# Written by live-copy.mjs on every start.
- id: mcp-browser
  name: '@deepseek-ai/dsh-mcp-client'
  disabled: true
- id: mcp-browser-owner
  name: '@deepseek-ai/dsh-mcp-client'
  disabled: true
- id: hj-data
  config:
    root: !!js "process.env.HAXJOBS_WORKSPACE"
    code: !!js "process.env.HJ_CODE"
    workspace: !!js "process.env.HAXJOBS_WORKSPACE"
    agentPreset: hax
    permissionPreset: campaign
    title: Today
    watchSchedule: false
- id: hj-shell
  config:
    callKey: null
    appName: HaxJobs
    workspace: !!js "process.env.HAXJOBS_WORKSPACE"
- insert:
    - id: copy-label
      name: ${pathToFileURL(join(HERE, 'copy-label.mjs')).href}
      config:
        says: A copy of your app, for testing. Nothing here is saved to your search
`

/** What to run to open the copy: the program, its arguments and its environment. The live profile's settings are copied each time. */
export function startPlan({ home = homedir(), port = 3186, code = null, dsh = null, env = process.env } = {}) {
  const at = copyHome(home)
  if (!existsSync(join(at, NOTE))) throw new Error('live-copy: there is no copy yet. Take one with: node harness/dsh/bin/live-copy.mjs make')
  if ([3181, 3182, 3184].includes(Number(port))) throw new Error(`live-copy: port ${port} belongs to the app itself`)
  const from = resolve(code ?? join(runtimeHome({ env, home }), 'app', 'current'))
  if (!existsSync(join(from, 'harness', 'dsh', 'bin', 'serve.mjs'))) throw new Error(`live-copy: there is no HaxJobs in ${from}`)
  // A DSH on trial gets a home of its own, so it cannot change the settings or the sign-in the real one uses.
  const dshHome = dsh ? join(at, 'dsh') : haxjobsDshHome({ env, home })
  const profile = join(dshHome, 'profiles', PROFILE)
  mkdirSync(profile, { recursive: true, mode: 0o700 })
  const live = join(haxjobsDshHome({ env, home }), 'profiles', 'Haxjobs')
  const pkg = JSON.parse(readFileSync(join(live, 'package.json'), 'utf8'))
  writeFileSync(join(profile, 'package.json'), `${JSON.stringify({ ...pkg, name: `dsh-profile-${PROFILE}`, dependencies: {} }, null, 2)}\n`, { mode: 0o600 })
  const saved = join(live, 'cordis.patch.yml')
  if (existsSync(saved)) writeFileSync(join(profile, 'cordis.patch.yml'), readFileSync(saved, 'utf8').replaceAll(live, profile), { mode: 0o600 })
  const patch = join(at, 'copy.patch.yml')
  writeFileSync(patch, PATCH)
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(HJ_|HAXJOBS_(?!RUNTIME)|DSH_)/.test(k)))
  return {
    args: [join(from, 'harness', 'dsh', 'bin', 'serve.mjs'), '--profile', PROFILE, '--patch', patch, '--no-open', '--host', '127.0.0.1', '--port', String(port)],
    env: { ...clean, HOME: home, HAXJOBS_HOME: at, HAXJOBS_DSH_HOME: dshHome, DSH_HOME: dshHome, ...(dsh ? { DSH_APP: join(runtimeHome({ env, home }), 'dsh-trials', dsh, 'app') } : {}) },
  }
}

export function removeCopy({ home = homedir() } = {}) {
  const at = copyHome(home)
  if (!existsSync(at)) return false
  if (!existsSync(join(at, NOTE))) throw new Error(`live-copy: ${at} was not made by this command, so it is left alone`)
  rmSync(at, { recursive: true, force: true })
  return true
}

function main([command, ...rest]) {
  const flag = (name) => { const i = rest.indexOf(name); return i < 0 ? undefined : rest[i + 1] }
  if (command === 'make') {
    const r = makeCopy()
    return console.log(`Copied ${r.id}'s folder and ${r.chats} chats to ${r.at}. Open it with: node harness/dsh/bin/live-copy.mjs start`)
  }
  if (command === 'remove') return console.log(removeCopy() ? 'The copy is deleted.' : 'There is no copy.')
  if (command !== 'start') throw new Error('live-copy: use make, start or remove')
  const plan = startPlan({ port: flag('--port'), code: flag('--code'), dsh: flag('--dsh') })
  const child = spawn(process.execPath, plan.args, { env: plan.env, stdio: 'inherit' })
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig))
  child.on('exit', (code) => process.exit(code ?? 0))
}

if (process.argv[1] && realpathSync(process.argv[1]) === join(HERE, 'live-copy.mjs')) {
  try { main(process.argv.slice(2)) } catch (error) { console.error(error.message); process.exit(1) }
}
