// hj model: read the built applicant model (named by hax.person.json, paths.applicant_model; Plan 010 shape
// hax.model/3, objects keyed by id).
//   usable(root)                 the values outgoing text may use, one line per field or detail
//   get(root, path)              one object, field or detail, with the meta that governs it
//   findDetails(root, opts)      details by theme and/or skill, the strongest evidence first
//   cited(root, path)            files that cite a path, marking roles already sent
import { readFileSync } from 'node:fs'
import { paths } from './root.mjs'
import { resolve, find, usableValues } from '../model/lib/objects.mjs'
import { SCHEMA } from '../model/schema/types.mjs'
import { citedBy } from '../model/lib/cited.mjs'

export function loadModel(root) {
  const m = JSON.parse(readFileSync(paths(root).model, 'utf8').replace(/^﻿/, ''))
  if (m.schema !== SCHEMA) throw new Error(`${paths(root).model} is not a built model (${SCHEMA}): run hj model build or hj model migrate`)
  return m
}

export const usable = (root) => usableValues(loadModel(root))

/**
 * Plan 012.6: the usable values without the token bill. By default a summary (counts by type and usage, and how to ask
 * for less); `type` lists one type's values, `theme` the details with that theme, `all` the whole list (39,000
 * characters on 2026-11-20, which is why it is no longer the default).
 */
export function usableView(root, { all = false, type = null, theme = null } = {}) {
  const m = loadModel(root)
  const u = usableValues(m)
  if (all) return u
  if (type || theme) {
    const inTheme = theme ? new Set(find(m, { theme }).map((d) => d.path)) : null
    const items = u.items.filter((i) => (!type || i.path.startsWith(`${type}/`)) && (!inTheme || inTheme.has(i.path)))
    return { revision: u.revision, type, theme, items }
  }
  const by_type = {}, by_usage = {}
  for (const i of u.items) { const t = i.path.split('/')[0]; by_type[t] = (by_type[t] ?? 0) + 1; by_usage[i.usage] = (by_usage[i.usage] ?? 0) + 1 }
  return { revision: u.revision, total: u.items.length, by_type, by_usage,
    hint: 'Ask for less: --type <type> (one type), --theme <theme> (details with that theme), model find --theme/--skill (strongest evidence first), model get <path> (one value); --all for every value.' }
}

export function get(root, path) {
  const r = resolve(loadModel(root), path)
  if (!r.ok) return { ok: false, error: r.error }
  const { object, ...rest } = r
  return { ...rest, ...(r.kind === 'object' ? { linked: object.linked ?? {}, history: object.history } : {}) }
}

export const findDetails = (root, { theme = null, skill = null } = {}) => ({ theme, skill, details: find(loadModel(root), { theme, skill }) })

export const cited = (root, path) => ({ path, files: citedBy(paths(root).root, path) })

const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v))

/** One line per value: path, value, and the usage (with its note) when it is not plain "usable". */
export const asText = ({ revision, items }) =>
  [`model revision ${revision}: ${items.length} usable values`,
    ...items.map((c) => `${c.path}  ${show(c.value)}${c.usage && c.usage !== 'usable' ? `  [${c.usage}${c.usage_note ? `: ${c.usage_note}` : ''}]` : ''}`)].join('\n')
