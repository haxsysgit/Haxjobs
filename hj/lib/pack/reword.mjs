// Plan 015 slice 15: rewording, checked against the original line.
//
// The agent may put a kept line into the posting's terms. Code checks the same claims or a subset, no number that is not
// in the original, no technology that is not in the original, at least half the original's content words kept, at most
// 20% longer, and at least one of the plan's terms added. The original and the new line are both kept.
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
  const kept = oldW.filter((w) => newW.has(w)).length
  if (oldW.length && kept < Math.ceil(oldW.length / 2)) problems.push('reword: fewer than half the original\'s content words are kept (' + kept + ' of ' + oldW.length + ')')
  if (next.length > Math.ceil(original.length * 1.2)) problems.push('reword: the new line is more than 20% longer')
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
    kept.push({ unit: item.unit, original: unit.text, text: strip(item.text) })
  }
  if (problems.length) throw new Error('reword: the lines were refused, nothing written:\n- ' + problems.join('\n- '))
  const file = join(paths(root).applications, appId, 'cv.md')
  let text = readFileSync(file, 'utf8')
  for (const k of kept) {
    const u = units.get(k.unit)
    const at = text.indexOf(u.text)
    if (at < 0) continue
    const tags = (u.claims ?? []).length ? ' <!-- claims: ' + (u.claims ?? []).join(' ') + ' -->' : ''
    text = text.slice(0, at) + k.text + tags + text.slice(at + u.text.length)
  }
  const rec = writeRecord(root, appId, 'pack-reword', { rewords: kept }, { by, model, dryRun })
  if (!dryRun) withLock(file, () => writeFileSync(file, text))
  return { ...rec, data: { rewords: kept }, file }
}

export function asRewordText(r) {
  return [r.dry_run ? 'dry run: would write the rewords; nothing written' : 'wrote ' + r.file + ': ' + r.data.rewords.length + ' line(s)', ...r.data.rewords.map((x) => '  ' + x.unit + ': ' + x.text)].join('\n')
}
