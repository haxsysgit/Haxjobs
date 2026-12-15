// The app's home folder: ~/.haxjobs by default, or HAXJOBS_HOME when the app sets it (Plan 021).
//
// One place holds every person, each in people/<id>/, and the secrets, never inside a person's
// folder. haxjobs.json names the people that are set up and the one open, so the app and `hj`
// find the same person. Written only here and by `hj init`; readable by the user only.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'

export const SETTINGS = 'haxjobs.json'
export const SCHEMA = 'haxjobs/1'
export const PEOPLE = 'people'
export const SECRETS = 'secrets'
export const ABOUT = 'The people set up in this app folder and the one open. Written by hj init and the app; never edited by hand.'

/** The home folder: HAXJOBS_HOME when it is set and not empty, else ~/.haxjobs. */
export function homeDir() {
  const env = process.env.HAXJOBS_HOME
  if (env && env.trim()) return resolve(env)
  return join(homedir(), '.haxjobs')
}

/** Whether `dir` is the home folder itself (not a person folder inside it). */
export const isHome = (dir, home = homeDir()) => resolve(dir) === resolve(home)

/** Whether `dir` is a person folder under the home. */
export function isUnderHome(dir, home = homeDir()) {
  const target = resolve(dir)
  const root = resolve(home)
  return target !== root && target.startsWith(`${root}${sep}`)
}

export const settingsPath = (dir = homeDir()) => join(dir, SETTINGS)

/** The settings, checked; null when nothing has been set up yet. Throws on a file that cannot be trusted. */
export function readSettings(dir = homeDir()) {
  const file = settingsPath(dir)
  if (!existsSync(file)) return null
  let raw
  try {
    raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`hj: ${file} is not valid JSON (${err.message})`)
  }
  checkSettings(raw, file)
  return raw
}

function checkSettings(raw, file) {
  const bad = (msg) => {
    throw new Error(`hj: ${file} ${msg}`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad('must hold a JSON object')
  if (raw.schema !== SCHEMA) bad(`schema must be "${SCHEMA}", got ${JSON.stringify(raw.schema)}`)
  if (!Array.isArray(raw.people)) bad('needs a people list')
  const seen = new Set()
  for (const p of raw.people) {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(p.id)) bad(`has a person id that is not a folder name: ${JSON.stringify(p?.id)}`)
    if (seen.has(p.id)) bad(`has two people with the id ${p.id}`)
    seen.add(p.id)
    if (typeof p.full_name !== 'string' || !p.full_name.trim()) bad(`has a person ${p.id} with no full name`)
  }
  if (raw.open !== null && raw.open !== undefined && !seen.has(raw.open)) bad(`names ${JSON.stringify(raw.open)} as open, and no person has that id`)
}

/** Writes the settings, readable by the user only. */
export function writeSettings(settings, dir = homeDir()) {
  const file = settingsPath(dir)
  checkSettings(settings, file)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(file, `${JSON.stringify(settings, null, 2)}\n`, { mode: 0o600 })
  return file
}

/** Makes the home folder and an empty settings file, if they are not there yet. */
export function ensureHome(dir = homeDir()) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  mkdirSync(join(dir, SECRETS), { recursive: true, mode: 0o700 })
  if (!existsSync(settingsPath(dir))) writeSettings({ schema: SCHEMA, about: ABOUT, people: [], open: null }, dir)
  return dir
}

/** The open person as {id, full_name, dir}, or null when none is open or nothing is set up. */
export function openPerson(dir = homeDir()) {
  const s = readSettings(dir)
  if (!s || !s.open) return null
  const person = s.people.find((p) => p.id === s.open)
  return person ? { ...person, dir: join(dir, PEOPLE, person.id) } : null
}

/** Where one person's folder is, whether or not it exists. */
export const personDir = (id, dir = homeDir()) => join(dir, PEOPLE, id)

/** Where one person's secrets live: outside every person folder, so a folder can be backed up or shared. */
export const secretsDir = (id, dir = homeDir()) => join(dir, SECRETS, id)
