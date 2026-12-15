// Plan 015 slice 9: the case against, written by the agent and checked.
//
// Code lists the negative facts first: every part under half its maximum, every cost item, every flag and every open
// question. The agent writes exactly three reasons, each resting on one candidate, and one of them must be the largest
// negative. Legitimacy flags are always in the record, whatever the agent writes.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'

const read = (root, appId, f) => JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', f), 'utf8')).data

/** The negative facts, largest first. Each has an id the agent's reasons name. */
export function againstCandidates(score, legitimacy, gates) {
  const out = []
  const max = score.kind === 'stopgap' ? { R: 30, T: 20, H: 25, W: 10, Q: 10, K: 0 } : { E: 35, S: 25, P: 15, Q: 10, K: 0 }
  for (const [k, v] of Object.entries(score.parts)) {
    if (k === 'K') continue
    const ceiling = max[k] ?? 0
    out.push({ id: 'part:' + k, kind: 'part', text: k + ' is ' + v.points + ' of ' + ceiling + ': ' + v.why, points: v.points, weight: ceiling - v.points })
  }
  for (const item of score.parts.K?.items ?? []) out.push({ id: 'cost:' + item.id, kind: 'cost', text: item.why, points: item.points, weight: Math.abs(item.points) })
  for (const id of legitimacy.flags ?? []) {
    const rule = (legitimacy.rules ?? []).find((r) => r.id === id)
    out.push({ id: 'flag:' + id, kind: 'flag', text: rule?.evidence ?? id, points: 0, weight: 1 })
  }
  for (const g of (gates.gates ?? []).filter((x) => x.result === 'flag')) out.push({ id: 'flag:gate:' + g.gate, kind: 'flag', text: g.detail, points: 0, weight: 1 })
  for (const [i, q] of (score.open_questions ?? []).entries()) out.push({ id: 'open:' + i, kind: 'open', text: q, points: 0, weight: 1 })
  out.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id))
  return { candidates: out, largest: out[0]?.id ?? null }
}

/** Checks the three reasons against the candidates. */
export function checkAgainst(score, legitimacy, gates, input) {
  const { candidates, largest } = againstCandidates(score, legitimacy, gates)
  const problems = []
  const reasons = Array.isArray(input?.reasons) ? input.reasons : Array.isArray(input) ? input : null
  if (!reasons) return { problems: ['against: the input needs a "reasons" list of three { text, fact }'], data: null }
  if (reasons.length !== 3) problems.push('against: exactly three reasons are needed, not ' + reasons.length)
  const ids = new Set(candidates.map((x) => x.id))
  for (const [i, r] of reasons.entries()) {
    if (!r || typeof r.text !== 'string' || !r.text.trim()) problems.push('against[' + i + '].text is required')
    if (!r?.fact || !ids.has(r.fact)) problems.push('against[' + i + '].fact must be one of the candidates: ' + [...ids].join(', '))
  }
  if (largest && !reasons.some((r) => r?.fact === largest)) problems.push('against: one reason must be the largest negative (' + largest + ')')
  if (problems.length) return { problems, data: null }
  return { problems: [], data: { reasons, candidates, largest, flags: legitimacy.flags ?? [] } }
}

/** Reads the score and gates, checks the reasons and writes against.json. */
export function saveAgainst(root, appId, input, { by = 'agent', model = null, dryRun = false } = {}) {
  const chain = readChain(root, appId)
  requireStep(chain, 'score')
  const score = read(root, appId, 'score.json'), legitimacy = read(root, appId, 'legitimacy.json'), gates = read(root, appId, 'gates.json')
  const r = checkAgainst(score, legitimacy, gates, input)
  if (r.problems.length) throw new Error('against: the input was refused, nothing written:\n- ' + r.problems.join('\n- '))
  const rec = writeRecord(root, appId, 'against', r.data, { by, model, dryRun })
  return { ...rec, data: r.data }
}

export function asAgainstText(r) {
  return [r.dry_run ? 'dry run: would write against.json; nothing written' : 'wrote ' + r.file, '  largest: ' + (r.data.largest ?? 'none'), ...r.data.reasons.map((x, i) => '  ' + (i + 1) + '. ' + x.text + ' [' + x.fact + ']')].join('\n')
}
