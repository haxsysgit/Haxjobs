// The agent writes the CV for this employer; code checks it against the model and the base CVs.
//
// The CV is reused from a base, so every pack needs a tailored copy. This is the free-writing path: wording and
// structure may change completely. Code checks the hard facts only: a number, technology or proper noun in the new CV
// must already be in the model, the base CVs or the posting. Claims tags are optional here; lint checks any that are
// present when the pack is built.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { cvShape } from './cv-plan.mjs'
import { loadProfiles } from '../profile.mjs'
import { readExtra, requireExtra, writeRecord } from '../assess/records.mjs'

const TECH = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'model', 'schema', 'technologies.json'), 'utf8')).names
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').trim()
const numbers = (s) => [...String(s).matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)].map((m) => m[0])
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

function corpus(root, appId) {
  const person = paths(root)
  const parts = [readFileSync(person.model, 'utf8'), readFileSync(join(person.applications, appId, 'posting.md'), 'utf8')]
  if (existsSync(person.cvDir)) for (const f of readdirSync(person.cvDir).filter((x) => x.endsWith('.md'))) parts.push(readFileSync(join(person.cvDir, f), 'utf8'))
  const plan = readExtra(root, appId, 'draft-plan').record?.data
  if (plan) parts.push(JSON.stringify(plan))
  const cvPlan = readExtra(root, appId, 'pack-cv').record?.data
  if (cvPlan) parts.push(JSON.stringify(cvPlan))
  return parts.join('\n').toLowerCase()
}

/** The base CV of the job's profile, for a job with no CV plan yet. */
function baseOf(root, appId) {
  const id = readExtra(root, appId, 'draft-plan').record?.data?.profile
  return loadProfiles(root).profiles.find((p) => p.id === id)?.cv?.[0] ?? null
}

/** The problems with a tailored CV; empty means it may be written. */
export function checkTailor(root, appId, text) {
  const problems = []
  const body = String(text ?? '').trim()
  if (!body) return ['tailor: the CV is empty']
  const known = corpus(root, appId)
  for (const n of new Set(numbers(strip(body)))) if (!known.includes(n.toLowerCase())) problems.push('tailor: the CV adds the number ' + n)
  for (const t of TECH) {
    if (!new RegExp('\\b' + t.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + '\\b', 'i').test(body)) continue
    if (!known.includes(t.toLowerCase())) problems.push('tailor: the CV adds the technology ' + t)
  }
  for (const w of new Set(proper(strip(body)))) if (!known.includes(w.toLowerCase())) problems.push('tailor: the CV adds the name ' + w)
  // The shape is checked against the base this CV came from: a CV once went out with no contact details (GitLab, 11 December 2026).
  const skeleton = readExtra(root, appId, 'pack-cv').record?.data?.skeleton ?? baseOf(root, appId)
  const base = skeleton && join(paths(root).cvDir, skeleton)
  if (base && existsSync(base)) for (const p of cvShape(body, { like: readFileSync(base, 'utf8') })) problems.push('tailor: ' + p)
  return problems
}

/** Writes the tailored CV and its record; refuses a new number, technology or name, or a CV that changed nothing. */
export function saveTailor(root, appId, text, { by = 'agent', model = null, dryRun = false } = {}) {
  requireExtra(root, appId, 'pack-cv')
  const problems = checkTailor(root, appId, text)
  const file = join(paths(root).applications, appId, 'cv.md')
  if (existsSync(file) && readFileSync(file, 'utf8').trim() === String(text).trim()) problems.push('tailor: the CV is the base CV unchanged; rewrite it for this role')
  if (problems.length) throw new Error('tailor: the CV was refused, nothing written:\n- ' + problems.join('\n- '))
  const body = String(text).trim() + '\n'
  const data = { cv_sha: createHash('sha256').update(body).digest('hex'), text: body, lines: body.split(/\n/).filter((x) => x.trim()).length }
  const rec = writeRecord(root, appId, 'pack-tailor', data, { by, model, dryRun })
  if (!dryRun) withLock(file, () => writeFileSync(file, body))
  return { ...rec, data, file }
}

export function asTailorText(r) {
  return [r.dry_run ? 'dry run: would write cv.md; nothing written' : 'wrote ' + r.file + ': ' + r.data.lines + ' lines', '  cv_sha ' + r.data.cv_sha.slice(0, 12)].join('\n')
}
