// Plan 015 slice 15: rewording, checked against the original line.
//
// The agent may rewrite a kept line for this role. Code checks that the new line rests on the same claims or a subset,
// adds no number, technology or proper noun that the original and the plan do not hold, is at most 40% longer, and adds
// at least one of the plan's terms. Wording may change freely: the claims, not the old words, carry the meaning. The
// original and the rewritten line are both kept.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { writeRecord, readExtra, requireExtra } from '../assess/records.mjs'
import { evidenceWords } from '../../../campaign/bin/lib/text.ts'

const TECH = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'model', 'schema', 'technologies.json'), 'utf8')).names
const claimsOf = (s) => [...String(s).matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').trim()
const numbers = (s) => [...String(s).matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)].map((m) => m[0])
// A capitalised word mid-sentence is a name; the first word of a sentence is just a capital.
const proper = (s) => {
  const text = String(s)
  const out = []
  for (const m of text.matchAll(/\b[A-Z][a-z][A-Za-z0-9+#.-]*/g)) {
    const before = text.slice(0, m.index)
    if (/(^|[-*#]\s+|[.!?]\s+|:\s+|\n\s*)$/.test(before)) continue
    out.push(m[0])
  }
  return out
}

/** Checks one reworded line. Returns the problems; empty means it may stand. */
export function checkReword(unit, text, plan) {
  const problems = []
  const original = strip(unit.text)
  const next = strip(text)
  if (!next) return ['reword: the new line is empty']
  const before = new Set(claimsOf(unit.raw ?? unit.text))
  const after = new Set(claimsOf(text))
  for (const c of after) if (!before.has(c)) problems.push('reword: the new line adds the claim ' + c + ', which the original does not carry')
  const oldN = new Set(numbers(original)), newN = new Set(numbers(next))
  for (const n of newN) if (!oldN.has(n)) problems.push('reword: the new line adds the number ' + n)
  const oldT = new Set(TECH.filter((t) => new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(original)))
  const newT = new Set(TECH.filter((t) => new RegExp('\\b' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(next)))
  for (const t of newT) if (!oldT.has(t)) problems.push('reword: the new line adds the technology ' + t)
  const oldW = evidenceWords(original), newW = new Set(evidenceWords(next))
  // A proper noun is a fact too: it may not appear unless the original or the plan already names it.
  const oldProper = new Set(proper(original))
  const planProper = new Set(proper((plan.requirements ?? []).map((r) => r.text).join(' ')))
  for (const w of proper(next)) if (!oldProper.has(w) && !planProper.has(w)) problems.push('reword: the new line adds the name ' + w)
  if (next.length > Math.ceil(original.length * 1.4)) problems.push('reword: the new line is more than 40% longer')
  const terms = new Set((plan.requirements ?? []).flatMap((r) => evidenceWords(r.text)))
  const added = [...newW].some((w) => terms.has(w) && !oldW.includes(w))
  if (!added) problems.push('reword: the new line adds none of the posting\'s terms, so the change is pointless')
  return problems
}

/** Puts the reworded lines into cv.md and writes pack/rewords.json. */
export function saveRewords(root, appId, list, { by = 'agent', model = null, dryRun = false } = {}) {
  requireExtra(root, appId, 'pack-cv')
  const cvPlan = readExtra(root, appId, 'pack-cv').record.data
  const plan = JSON.parse(readFileSync(join(paths(root).applications, appId, 'draft', 'plan.json'), 'utf8')).data
  const units = new Map((cvPlan.units ?? []).map((u) => [u.id, u]))
  const problems = []
  const kept = []
  for (const item of Array.isArray(list) ? list : []) {
    const unit = units.get(item?.unit)
    if (!unit) { problems.push('reword: no kept unit ' + item?.unit); continue }
    const p = checkReword({ text: unit.text, raw: unit.raw ?? unit.text, claims: unit.claims ?? [] }, item.text, plan)
    if (p.length) problems.push(...p.map((x) => item.unit + ': ' + x))
    kept.push({ unit: item.unit, original: unit.text, text: strip(item.text), claims: claimsOf(item.text) })
  }
  if (problems.length) throw new Error('reword: the lines were refused, nothing written:\n- ' + problems.join('\n- '))
  const file = join(paths(root).applications, appId, 'cv.md')
  let text = readFileSync(file, 'utf8')
  for (const k of kept) {
    const u = units.get(k.unit)
    const at = text.indexOf(u.text)
    if (at < 0) continue
    // Keep the claims the new line actually uses; a subset is allowed, and the original claims only fill an untagged line.
    const claims = (k.claims ?? []).length ? k.claims : (u.claims ?? [])
    const tags = claims.length ? ' <!-- claims: ' + claims.join(' ') + ' -->' : ''
    // Replace the whole line so the old tags go with it, and keep a bullet marker the new text does not repeat.
    const start = text.lastIndexOf('\n', at) + 1
    const end = text.indexOf('\n', at)
    const line = text.slice(start, end < 0 ? text.length : end)
    const prefix = /^(\s*[-*]\s+)/.exec(line)?.[1] ?? ''
    const body = k.text.replace(/^\s*[-*]\s+/, '')
    const next = prefix + body + tags
    text = text.slice(0, start) + next + text.slice(end < 0 ? text.length : end)
  }
  const rec = writeRecord(root, appId, 'pack-reword', { rewords: kept }, { by, model, dryRun })
  if (!dryRun) withLock(file, () => writeFileSync(file, text))
  return { ...rec, data: { rewords: kept }, file }
}

export function asRewordText(r) {
  return [r.dry_run ? 'dry run: would write the rewords; nothing written' : 'wrote ' + r.file + ': ' + r.data.rewords.length + ' line(s)', ...r.data.rewords.map((x) => '  ' + x.unit + ': ' + x.text)].join('\n')
}
