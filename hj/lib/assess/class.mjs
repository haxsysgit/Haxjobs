// Plan 015 slice 6: the class, decided from the agreed duty labels and the legitimacy fails.
//
// Groups: career (build, analyse, decide, support), operator (operate, label, collect) and hands-on (physical, front). The
// shares are over the duties that are not uncertain. Gig and scam come from legitimacy; a third or more uncertain duties,
// or no group at half, is uncertain. The title is not read: AI or data in it count for nothing.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'
import { GROUPS } from './facts.mjs'

const GROUP_OF = Object.fromEntries(Object.entries(GROUPS).flatMap(([g, types]) => types.map((t) => [t, g])))

/** The agreed labels: the agent's, or the second reader's where it was needed (an uncertain duty stays uncertain). */
export function agreedLabels(facts, second = null) {
  if (facts?.needs_second?.length && second?.labels?.length) return second.labels.map((x) => ({ text: x.text, type: x.resolved }))
  return (facts?.duties ?? []).map((d) => ({ text: d.text, type: d.type }))
}

/** The class one role falls in, with the shares and the reasons. */
export function classOf(facts, legitimacy, second = null) {
  const labels = agreedLabels(facts, second)
  const total = labels.length
  const uncertain = labels.filter((x) => x.type === 'uncertain').length
  const n = total - uncertain
  const counts = Object.fromEntries(Object.keys(GROUPS).map((g) => [g, 0]))
  for (const x of labels) if (GROUP_OF[x.type]) counts[GROUP_OF[x.type]]++
  const shares = Object.fromEntries(Object.entries(counts).map(([g, c]) => [g, n ? Math.round((c / n) * 1000) / 1000 : 0]))
  const entry = facts?.entry_bar?.value
  const lowBar = entry === 'none' || entry === 'low'
  const because = []
  let cls = 'uncertain'
  if (legitimacy?.class_hint) {
    cls = legitimacy.class_hint
    because.push('legitimacy fails: ' + (legitimacy.failed ?? []).join(', '))
  } else if (!n) {
    because.push('no duty could be agreed')
  } else if (uncertain / total >= 1 / 3) {
    because.push(uncertain + ' of ' + total + ' duties are uncertain (a third or more)')
  } else if (shares.operator >= 0.5 && lowBar) {
    cls = 'operator'
    because.push(counts.operator + ' of ' + n + ' dated duties are operator work (' + shares.operator + ') and the entry bar is ' + entry)
  } else if (shares['hands-on'] >= 0.5) {
    cls = 'hands-on'
    because.push(counts['hands-on'] + ' of ' + n + ' dated duties are hands-on work (' + shares['hands-on'] + ')')
  } else if (shares.career >= 0.5) {
    cls = 'career'
    because.push(counts.career + ' of ' + n + ' dated duties are career work (' + shares.career + ')')
  } else {
    because.push('no group reaches half: ' + Object.entries(shares).map(([g, s]) => g + ' ' + s).join(', '))
  }
  return { class: cls, because, shares, n, uncertain, total, labels }
}

/** Reads facts, legitimacy and the second reading when facts asked for one, then writes class.json. */
export function saveClass(root, appId, { by = 'agent', model = null, dryRun = false } = {}) {
  const chain = readChain(root, appId)
  requireStep(chain, 'facts')
  requireStep(chain, 'legitimacy')
  const role = join(paths(root).applications, appId)
  const facts = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8')).data
  const legitimacy = JSON.parse(readFileSync(join(role, 'assess', 'legitimacy.json'), 'utf8')).data
  let second = null
  if (facts.needs_second?.length) {
    requireStep(chain, 'second')
    second = JSON.parse(readFileSync(join(role, 'assess', 'second.json'), 'utf8')).data
  }
  const data = classOf(facts, legitimacy, second)
  const r = writeRecord(root, appId, 'class', data, { by, model, dryRun })
  return { ...r, data }
}

export function asClassText(r) {
  const d = r.data
  return [r.dry_run ? 'dry run: would write class.json; nothing written' : 'wrote ' + r.file + ': ' + d.class, '  ' + d.because.join('; '), '  shares: ' + Object.entries(d.shares).map(([g, s]) => g + ' ' + s).join(', ')].join('\n')
}
