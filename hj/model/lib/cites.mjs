// Plan 010 B4: what lint checks in a sentence that cites the model (design.md section 8).
//
// A claim-bearing sentence ends with `<!-- claims: path path -->`. For each one:
//   1. every cited path exists, may go out, and is not form-only (a form-only value never goes into prose);
//      confirm_first and qualify_if_used pass with a warning that names the usage note;
//   2. every technology the sentence names is a skill of a cited path, so "FastAPI" cannot ride along on a
//      citation that does not support it, and a technology the person has no skill object for can never appear.
// Numbers stay lint's own check (any number a usable value states), as before.
import { resolve, mayGoOut, backedSkills } from './objects.mjs'
import { NAMED_KINDS } from '../schema/types.mjs'

export const TAG = /<!--\s*claims:([^>]*)-->/g

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Name to skill id (null when the person has no skill object for it): the vocabulary plus the person's own skills. */
export function namedSkills(model, technologies = []) {
  const names = new Map(technologies.map((n) => [n, null]))
  for (const o of Object.values(model.objects ?? {})) {
    if (!o.id.startsWith('skill/') || !NAMED_KINDS.includes(o.values.kind)) continue
    for (const n of [o.values.name, ...(o.values.aliases ?? [])]) if (n) names.set(n, o.id)
  }
  return [...names].map(([name, id]) => ({ name, id, re: new RegExp(`(?<![\\w.+#-])${esc(name)}(?![\\w+#]|\\.[a-z])`) }))
}

/**
 * Checks every cited sentence of a text. opts.renamed maps old claim ids to paths, so a stale draft is told what
 * to write. Returns { errors, warnings }.
 */
export function checkCitations(text, model, { technologies = [], renamed = {} } = {}) {
  const errors = []
  const warnings = []
  const names = namedSkills(model, technologies)
  let from = 0
  for (const m of String(text).matchAll(TAG)) {
    const lineStart = text.lastIndexOf('\n', m.index) + 1
    const sentence = text.slice(Math.max(from, lineStart), m.index).replace(/<!--[\s\S]*?-->/g, ' ')
    from = m.index + m[0].length
    const paths = m[1].trim().split(/\s+/).filter(Boolean)
    const backed = new Set()
    for (const path of paths) {
      const r = resolve(model, path)
      if (!r.ok) {
        errors.push(Object.hasOwn(renamed, path) ? `old claim id: ${path} is now ${[renamed[path]].flat().join(' or ')}` : `unknown path: ${path} (${r.error})`)
        continue
      }
      const why = mayGoOut(r.meta)
      if (why) { errors.push(`${path} ${why}`); continue }
      if (r.meta.usage === 'form_only') { errors.push(`${path} is form_only: it goes into a form field that asks for it, never into prose`); continue }
      if (r.meta.usage !== 'usable') warnings.push(`${path} is ${r.meta.usage}${r.meta.usage_note ? `: "${r.meta.usage_note}"` : ''}`)
      for (const s of backedSkills(model, path)) backed.add(s)
    }
    for (const { name, id, re } of names) {
      if (!re.test(sentence)) continue
      if (!id) errors.push(`"${name}" is named, but the model has no skill for it`)
      else if (!backed.has(id)) errors.push(`"${name}" is named, but no cited path backs ${id}: cite a detail that uses it, or ${id} itself`)
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}
