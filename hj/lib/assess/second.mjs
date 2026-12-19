// Plan 015 slice 5: the second reader.
//
// When the facts ask for a second reader, hj assess second prints a blind brief: the posting, the duty sentences and the
// entry-bar quote, with no agent label and no class. The agent gives it to a fresh-context subagent and records the
// answer. Per duty, a second label that equals the agent's or that the work-type lexicon reads stands; anything else is
// uncertain. The record keeps the agent's label, the second's and the lexicon's.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'
import { DUTY_TYPES } from './facts.mjs'

const TYPES = new Set(DUTY_TYPES)

/** The blind brief a fresh reader gets: posting, numbered duties, entry-bar quote, and the answer shape. */
export function secondBrief(posting, facts) {
  const duties = facts?.duties ?? []
  const lines = [
    '# Second reading, blind',
    '',
    'You are a fresh reader. Read the posting and the numbered duty sentences below. Do not use any earlier label or class:',
    'none is shown to you. For each duty, name the work it does, from this list only:',
    DUTY_TYPES.join(', ') + '.',
    '',
    'Answer with JSON and nothing else, one entry per duty:',
    '{"labels": [{"duty": 1, "type": "operate"}]}',
    '',
    '## The posting',
    '',
    String(posting ?? '').trim(),
    '',
    '## The duty sentences',
    '',
    ...duties.map((d, i) => (i + 1) + '. ' + d.text),
    '',
    '## The entry bar',
    '',
    facts?.entry_bar?.quote ?? '(no entry-bar sentence was quoted)',
  ]
  return lines.join('\n') + '\n'
}

/** Resolves the second labels against the agent's and the lexicon. Returns { labels, uncertain }. */
export function resolveSecond(facts, labels) {
  const duties = facts?.duties ?? []
  if (!Array.isArray(labels)) throw new Error('second: the labels must be a JSON list of { duty, type }')
  const seen = new Set()
  const out = []
  const uncertain = []
  for (let i = 0; i < duties.length; i++) {
    const found = labels.filter((x) => Number(x?.duty) === i + 1)
    if (found.length !== 1) throw new Error('second: every duty needs exactly one label; duty ' + (i + 1) + ' has ' + found.length)
    if (seen.has(i + 1)) throw new Error('second: duty ' + (i + 1) + ' is labelled more than once')
    seen.add(i + 1)
    const second = found[0].type
    if (!TYPES.has(second)) throw new Error('second: duty ' + (i + 1) + ' type must be one of ' + DUTY_TYPES.join(', '))
    const agent = duties[i].type
    const lexicon = duties[i].lexicon ?? []
    const resolved = second === agent ? agent : lexicon.includes(second) ? second : 'uncertain'
    if (resolved === 'uncertain') uncertain.push(i + 1)
    out.push({ duty: i + 1, text: duties[i].text, agent, second, lexicon, resolved })
  }
  for (const x of labels) if (!Number.isInteger(Number(x?.duty)) || Number(x.duty) < 1 || Number(x.duty) > duties.length) throw new Error('second: duty ' + x?.duty + ' is not one of the ' + duties.length + ' duties')
  return { labels: out, uncertain }
}

/** Reads the facts and posting a brief needs. */
export function briefFor(root, appId) {
  const chain = readChain(root, appId)
  requireStep(chain, 'facts')
  const role = join(paths(root).applications, appId)
  const posting = readFileSync(join(role, 'posting.md'), 'utf8')
  const facts = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8')).data
  return { chain, posting, facts, brief: secondBrief(posting, facts) }
}

/** Resolves and records the second reading, keyed to the facts record. */
export function saveSecond(root, appId, labels, { reader, by = 'agent', model = null, ts = null, dryRun = false } = {}) {
  if (typeof reader !== 'string' || !reader.trim()) throw new Error('second: --reader names who read it, for example "deepseek-flash, fresh context"')
  const chain = readChain(root, appId)
  requireStep(chain, 'facts')
  const facts = JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', 'facts.json'), 'utf8')).data
  if (!Array.isArray(facts.needs_second) || !facts.needs_second.length) throw new Error('second: the facts do not ask for a second reader')
  const resolved = resolveSecond(facts, labels)
  const data = { reader: reader.trim(), ...resolved }
  const r = writeRecord(root, appId, 'second', data, { by, model, ts, dryRun })
  return { ...r, data }
}

export function asSecondText(r) {
  const lines = [r.dry_run ? 'dry run: would write the second reading; nothing written' : 'wrote ' + r.file]
  for (const x of r.data.labels) lines.push('  ' + x.duty + '. ' + x.resolved + (x.resolved === 'uncertain' ? ' (agent ' + x.agent + ', second ' + x.second + ', code ' + (x.lexicon.join(', ') || 'none') + ')' : ''))
  if (r.data.uncertain.length) lines.push('uncertain duties: ' + r.data.uncertain.join(', ') + '; the class step treats them as uncertain')
  return lines.join('\n')
}
