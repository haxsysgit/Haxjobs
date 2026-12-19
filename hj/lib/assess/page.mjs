// Plan 015 slice 9: the assessment page, a reading copy built from the records. Nothing reads it back.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { readChain } from './records.mjs'

const read = (root, appId, f) => { try { return JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', f), 'utf8')).data } catch { return null } }
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')

export function pageText(root, appId) {
  const chain = readChain(root, appId)
  const facts = read(root, appId, 'facts.json')
  const cls = read(root, appId, 'class.json')
  const gates = read(root, appId, 'gates.json')
  const score = read(root, appId, 'score.json')
  const evidence = read(root, appId, 'evidence.json')
  const against = read(root, appId, 'against.json')
  const review = read(root, appId, 'review.json')
  const L = []
  L.push('# Assessment: ' + (facts?.employer?.name ?? '') + ' ' + (facts?.title ?? ''), '')
  if (score) L.push('**' + score.verdict + ' ' + score.score + '** (' + score.class + ', profile ' + score.profile + ')', '')
  else L.push('The score is not written yet.', '')
  if (cls) L.push('## Class', '', cls.class + ': ' + (cls.because ?? []).join('; '), '')
  if (gates) {
    L.push('## Gates', '', '| Gate | Result | Detail |', '|---|---|---|')
    for (const g of gates.gates ?? []) L.push('| ' + cell(g.gate) + ' | ' + cell(g.result) + ' | ' + cell(g.detail) + ' |')
    if (gates.open_questions?.length) L.push('', 'Open: ' + gates.open_questions.join('; '))
    L.push('')
  }
  if (score) {
    L.push('## Parts', '', '| Part | Points | Why |', '|---|---|---|')
    for (const [k, v] of Object.entries(score.parts)) L.push('| ' + k + ' | ' + v.points + ' | ' + cell(v.why) + ' |')
    L.push('')
  }
  if (evidence) {
    L.push('## Evidence', '', '| Requirement or duty | State | Cites | Missing |', '|---|---|---|---|')
    for (const q of [...(evidence.requirements ?? []), ...(evidence.duties ?? [])]) L.push('| ' + cell(q.text) + ' | ' + cell(q.state ?? 'duty') + ' | ' + cell((q.cites ?? []).join(', ')) + ' | ' + cell(q.missing ?? '') + ' |')
    L.push('')
  }
  if (against) {
    L.push('## The case against', '')
    for (const [i, r] of (against.reasons ?? []).entries()) L.push((i + 1) + '. ' + r.text + ' [' + r.fact + ']')
    L.push('')
  }
  if (review) L.push('## The fresh review', '', review.verdict + ': ' + review.notes + ' (' + review.reviewer + ')', '')
  L.push('## Open questions', '')
  for (const q of score?.open_questions ?? gates?.open_questions ?? []) L.push('- ' + q)
  L.push('', '## The chain', '', '| Step | State | Hash |', '|---|---|---|')
  for (const s of chain.steps) L.push('| ' + s.step + ' | ' + s.state + ' | ' + (s.sha ? s.sha.slice(0, 12) : '-') + ' |')
  L.push('')
  return L.join('\n')
}

/** Writes assess.md beside the role's records. Returns the file and its text. */
export function writePage(root, appId, { dryRun = false } = {}) {
  const text = pageText(root, appId)
  const file = join(paths(root).applications, appId, 'assess.md')
  if (!dryRun) withLock(file, () => writeFileSync(file, text))
  return { file: display(root, file), text, dry_run: dryRun }
}
