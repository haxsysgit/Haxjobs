// Plan 028 slice 1: one canonical name, one key and one stable id for every model object.
//
// The person's model has a small registry beside it, model/names.json: for each object id, the key its slug is made
// from, the name a person reads, and the aliases. The registry is generated from the objects, never typed by hand, and
// `hj model check` refuses a registry that is stale, two objects with one name, an alias that collides, a missing
// entry, or an id that does not follow <type>/<slug(key)>. A legacy id whose key does not match its slug is reported
// as a warning and renamed in slice 2; no new object takes that shape.
//
//   slugOf(text)                  the one slug rule
//   buildNames(list)              the registry the objects imply, deterministically
//   loadNames(modelDir)           the registry on disk, or null
//   checkNames(names, list)       every problem with the registry, and the legacy ids it still carries
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TYPE_NAMES } from '../schema/types.mjs'

export const FILE = 'names.json'
export const SCHEMA = 'haxjobs.names/1'
export const ABOUT = 'One canonical name, key and id per model object. Written by hj model names --write; checked by hj model check. Never edit it by hand.'
/** The types that name an entity a person would recognise, so two of them sharing a name is a duplicate. */
export const ENTITY_TYPES = ['experience', 'education', 'project', 'skill']

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const suffixOf = (id) => String(id).split('/')[1] ?? ''
const typeOf = (id) => String(id).split('/')[0]

/** The one slug rule: lower case ASCII words joined by hyphens. */
export function slugOf(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** A slug as a person reads it: `right-to-work` becomes `Right to work`. */
export function humanize(slug) {
  const words = String(slug).split('-').filter(Boolean).join(' ')
  return words ? words[0].toUpperCase() + words.slice(1) : ''
}

/** The candidate short names an object's own name can give, the full name first. */
function candidates(name) {
  if (!isText(name)) return []
  const out = []
  const add = (s) => { const t = String(s).trim(); if (t && !out.includes(t)) out.push(t) }
  add(name)
  for (const part of String(name).split(/[,.(]/)) add(part)
  const words = String(name).split(/\s+/).filter(Boolean)
  for (let i = 1; i <= words.length; i++) add(words.slice(0, i).join(' '))
  return out
}

/** The key a name contributes: the first candidate whose slug is the object's own suffix. */
function matchingKey(name, suffix) {
  for (const candidate of candidates(name)) if (slugOf(candidate) === suffix) return candidate
  return null
}

function employeeGrouping(list) {
  const groups = new Map()
  for (const { obj } of list) {
    if (!obj || !isObj(obj) || !isText(obj.id)) continue
    const v = obj.values ?? {}
    const key = obj.id.startsWith('experience/') ? slugOf(v.employer) : obj.id.startsWith('education/') ? slugOf(v.institution) : null
    if (!key) continue
    groups.set(key, (groups.get(key) ?? 0) + 1)
  }
  return groups
}

function groupOf(obj, groups) {
  const v = obj.values ?? {}
  if (obj.id.startsWith('experience/')) return groups.get(slugOf(v.employer)) ?? 1
  if (obj.id.startsWith('education/')) return groups.get(slugOf(v.institution)) ?? 1
  return 1
}

/** The key, the name a person reads, the aliases and whether the key is a legacy fallback for this object. */
export function nameOf(obj, { groups = new Map() } = {}) {
  const id = String(obj?.id ?? '')
  const type = typeOf(id)
  const suffix = suffixOf(id)
  const v = obj?.values ?? {}
  let canonical = ''
  let actual = ''
  if (type === 'experience') {
    actual = v.employer
    canonical = isText(v.title) && isText(v.employer) ? `${v.title} at ${v.employer}` : (isText(v.employer) ? v.employer : '')
  } else if (type === 'education') {
    actual = v.institution
    canonical = isText(v.qualification) && isText(v.institution) ? `${v.qualification}, ${v.institution}` : (isText(v.institution) ? v.institution : '')
  } else if (type === 'project' || type === 'skill') {
    actual = v.name
    canonical = isText(v.name) ? v.name : ''
  } else if (type === 'achievement') {
    canonical = isText(v.title) ? v.title : humanize(suffix)
  } else if (type === 'view') {
    canonical = isText(v.topic) ? humanize(v.topic) : humanize(suffix)
  } else if (type === 'track') {
    canonical = isText(v.name) ? v.name : humanize(suffix)
  } else if (type === 'gap') {
    canonical = isText(v.what) ? v.what : humanize(suffix)
  } else if (type === 'source') {
    canonical = isText(v.where) ? v.where : humanize(suffix)
  } else {
    canonical = humanize(suffix)
  }
  if (!isText(canonical)) canonical = humanize(suffix)

  let key = null
  let legacy = false
  if (ENTITY_TYPES.includes(type)) {
    const group = groupOf(obj, groups)
    // Two roles at one employer (or two awards at one school) need their title in the key.
    if (group > 1) {
      const second = type === 'experience' ? v.title : v.qualification
      key = isText(actual) && isText(second) ? `${actual} ${second}` : null
      legacy = true
    }
    if (!key) key = isText(actual) ? matchingKey(actual, suffix) : null
    if (!key) {
      key = humanize(suffix)
      legacy = true
    }
  } else {
    key = humanize(suffix)
  }
  if (!isText(key)) key = humanize(suffix)
  if (slugOf(key) !== suffix) legacy = true
  const aliases = [...new Set((Array.isArray(v.aliases) ? v.aliases : []).filter(isText)
    .map((x) => x.trim())
    .filter((x) => slugOf(x) !== slugOf(key) && x.toLowerCase() !== canonical.toLowerCase()))].sort()
  return { key, canonical, aliases, legacy }
}

/** The registry the objects imply, in type order then id. Deterministic. */
export function buildNames(list) {
  const groups = employeeGrouping(list)
  const names = {}
  for (const type of TYPE_NAMES) {
    const objects = list.filter(({ obj, error }) => !error && obj && obj.id && typeOf(obj.id) === type).map(({ obj }) => obj).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    for (const obj of objects) {
      const n = nameOf(obj, { groups })
      names[obj.id] = { key: n.key, canonical: n.canonical, ...(n.aliases.length ? { aliases: n.aliases } : {}), ...(n.legacy ? { legacy: true } : {}) }
    }
  }
  return { schema: SCHEMA, about: ABOUT, names }
}

/** Keep an alias a person added to the registry when the objects regenerate it. Mutates `expected`. */
export function mergeAliases(expected, before) {
  for (const [id, entry] of Object.entries(expected?.names ?? {})) {
    const was = before?.names?.[id]
    if (!was || !Array.isArray(was.aliases)) continue
    const aliases = [...new Set([...(entry.aliases ?? []), ...was.aliases.filter(isText).map((x) => x.trim())])]
      .filter((x) => x.toLowerCase() !== entry.key.toLowerCase() && x.toLowerCase() !== entry.canonical.toLowerCase())
      .sort()
    if (aliases.length) entry.aliases = aliases
    else delete entry.aliases
  }
  return expected
}

export const namesPath = (modelDir) => join(modelDir, FILE)

/** The registry on disk, or null. Throws on a file that cannot be trusted. */
export function loadNames(modelDir) {
  const f = namesPath(modelDir)
  if (!existsSync(f)) return null
  let raw
  try {
    raw = JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`hj: ${f} is not valid JSON (${err.message})`)
  }
  if (!isObj(raw) || raw.schema !== SCHEMA) throw new Error(`hj: ${f} is not a names registry (schema must be "${SCHEMA}")`)
  if (!isObj(raw.names)) throw new Error(`hj: ${f} has no names object`)
  return raw
}

const norm = (s) => String(s ?? '').trim().toLowerCase()

/** Every problem with a registry against the objects, and the legacy ids it still carries. */
export function checkNames(names, list) {
  const problems = []
  const warnings = []
  if (!isObj(names) || names.schema !== SCHEMA) return { problems: [`the names registry has no schema "${SCHEMA}"`], warnings }
  if (!isObj(names.names)) return { problems: ['the names registry has no names object'], warnings }
  const expected = buildNames(list)
  const file = names.names
  const ids = new Set(Object.keys(expected.names))
  for (const id of Object.keys(file)) if (!ids.has(id)) problems.push(`names.json names ${id}, which is not in the model`)
  for (const [id, want] of Object.entries(expected.names)) {
    const got = file[id]
    if (!isObj(got)) { problems.push(`${id} has no entry in names.json; run hj model names --write`); continue }
    if (!isText(got.key)) problems.push(`${id}: key must be a name`)
    if (!isText(got.canonical)) problems.push(`${id}: canonical must be a name`)
    if (got.key !== want.key) problems.push(`${id}: the key is "${got.key}", the objects say "${want.key}"; run hj model names --write`)
    if (got.canonical !== want.canonical) problems.push(`${id}: the canonical name is "${got.canonical}", the objects say "${want.canonical}"; run hj model names --write`)
    if (Boolean(got.legacy) !== Boolean(want.legacy)) problems.push(`${id}: legacy is ${Boolean(got.legacy)}, the objects say ${Boolean(want.legacy)}; run hj model names --write`)
    if (got.aliases !== undefined && !Array.isArray(got.aliases)) problems.push(`${id}: aliases must be a list`)
    const aliases = Array.isArray(got.aliases) ? got.aliases.map(norm) : []
    for (const alias of want.aliases ?? []) if (!aliases.includes(norm(alias))) problems.push(`${id} has the alias "${alias}" in the objects, and names.json does not list it; run hj model names --write`)
    if (want.legacy) {
      // A key taken from the id itself (a short form such as oop or py) already matches the id: the gap is that the
      // object's own name gives another id, so say that, not "it would be" the id it already has.
      const fromId = `${typeOf(id)}/${slugOf(want.key)}` === id
      warnings.push(fromId
        ? `${id}: the object's own name "${want.canonical}" does not give this id (it would be ${typeOf(id)}/${slugOf(want.canonical)}); rename it with hj model rename, or keep the id`
        : `${id}: the id does not follow from the key "${want.key}" (it would be ${typeOf(id)}/${slugOf(want.key)}); rename it with hj model rename`)
    }
    if (id !== `${typeOf(id)}/${slugOf(want.key)}` && !want.legacy) problems.push(`${id}: the id must be ${typeOf(id)}/${slugOf(want.key)}`)
  }

  // One key, one canonical name and one alias per type.
  for (const type of TYPE_NAMES) {
    const entries = Object.entries(file).filter(([id]) => typeOf(id) === type).sort(([a], [b]) => (a < b ? -1 : 1))
    const keys = new Map(), canon = new Map(), aliasMap = new Map()
    for (const [id, e] of entries) {
      if (!isObj(e)) continue
      if (isText(e.key)) {
        const k = slugOf(e.key)
        if (keys.has(k)) problems.push(`${id} and ${keys.get(k)} share the key "${e.key}"`)
        else keys.set(k, id)
      }
      if (isText(e.canonical) && ENTITY_TYPES.includes(type)) {
        const c = norm(e.canonical)
        if (canon.has(c)) problems.push(`${id} and ${canon.get(c)} share the canonical name "${e.canonical}"`)
        else canon.set(c, id)
      }
      for (const alias of Array.isArray(e.aliases) ? e.aliases.filter(isText) : []) {
        const a = norm(alias)
        if (aliasMap.has(a) && aliasMap.get(a).id !== id) problems.push(`${id} and ${aliasMap.get(a).id} share the alias "${alias}"`)
        else aliasMap.set(a, { id, alias })
      }
    }
    for (const [a, { id, alias }] of aliasMap) {
      if (keys.has(slugOf(a)) && keys.get(slugOf(a)) !== id) problems.push(`${id} has the alias "${alias}", which is ${keys.get(slugOf(a))}'s key`)
      if (canon.has(a) && canon.get(a) !== id) problems.push(`${id} has the alias "${alias}", which is ${canon.get(a)}'s canonical name`)
    }
  }
  return { problems, warnings }
}
