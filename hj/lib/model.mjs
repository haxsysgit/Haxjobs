// hj model: read the built applicant model (named by hax.person.json, paths.applicant_model; Plan 010 shape
// hax.model/2, objects keyed by id).
//   usable(root)                 the values outgoing text may use, one line per field or detail
//   get(root, path)              one object, field or detail, with the meta that governs it
//   findDetails(root, opts)      details by theme and/or skill, the strongest evidence first
//   cited(root, path)            files that cite a path, marking roles already sent
import { readFileSync } from 'node:fs'
import { paths } from './root.mjs'
import { resolve, find, usableValues } from '../../model/lib/objects.mjs'
import { citedBy } from '../../model/lib/cited.mjs'

export function loadModel(root) {
  const m = JSON.parse(readFileSync(paths(root).model, 'utf8').replace(/^﻿/, ''))
  if (m.schema !== 'hax.model/2') throw new Error(`${paths(root).model} is not a built model (hax.model/2): run node model/build.mjs`)
  return m
}

export const usable = (root) => usableValues(loadModel(root))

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
