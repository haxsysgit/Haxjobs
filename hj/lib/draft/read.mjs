// Plan 015 slice 14: the recruiter's read-back, and the draft commit.
//
// When a piece is new, or there is a cover or a message, the agent gives a fresh reader the posting and the outgoing text
// with every tag removed, nothing from the model or the plan. The reader says what each answer told them, what reads
// generic, what they doubt and what they would ask; code checks the quoted posting sentence against the requirements the
// plan gave that piece, and refuses a generic answer. A rewrite makes the reading stale.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readExtra } from '../assess/records.mjs'
import { overlapCount } from '../../../campaign/bin/lib/text.ts'
import { normalise } from '../assess/facts.mjs'

const KIND = { answer: 'answers', cover: 'cover', message: 'outreach' }
const STEP = { answers: 'draft-answers', cover: 'draft-cover', outreach: 'draft-outreach' }
const FILE = { answers: 'answers.md', cover: 'cover.md', outreach: 'outreach.md' }
const read = (root, appId, step) => readExtra(root, appId, step).record?.data ?? null
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+/g, ' ').trim()

const needed = (plan) => plan.pieces.filter((p) => p.kind === 'cover' || p.kind === 'message' || p.route === 'new')
const pieceKey = (p) => KIND[p.kind] ?? 'answers'

/** The brief: the posting and the outgoing text with every tag removed, and the answer shape. */
export function readBrief(root, appId) {
  const plan = read(root, appId, 'draft-plan')
  if (!plan) throw new Error('draft read: no plan for ' + appId + '; run hj draft plan first')
  const role = join(paths(root).applications, appId)
  const posting = readFileSync(join(role, 'posting.md'), 'utf8')
  const pieces = needed(plan)
  const texts = []
  for (const key of [...new Set(pieces.map(pieceKey))]) {
    const file = join(role, FILE[key])
    try { texts.push(strip(readFileSync(file, 'utf8'))) } catch { /* not written yet */ }
  }
  const lines = [
    '# Read this as the person who screens it',
    '',
    'You see the posting and the text that will go out, nothing else: no model, no plan, no notes. For each section, answer',
    'what it told you, in JSON:',
    '{"sections": [{"question": "...", "posting_sentence": "the posting sentence it answers, quoted", "reply_line": "the one line that would make you reply", "generic": "anything that could have been sent to any employer, or empty", "doubt": "any claim you doubt, or empty", "interview_question": "what you would ask"}]}',
    '', '## The posting', '', posting.trim(), '', '## The text that goes out', '', texts.join('\n\n').trim() || '(no piece is written yet)',
  ]
  return lines.join('\n') + '\n'
}

/** Checks the reading against the plan: every needed piece, a quoted posting sentence it answers, no generic answer. */
export function checkReading(plan, reading) {
  const errors = []
  const list = Array.isArray(reading?.sections) ? reading.sections : null
  if (!list) return ['draft read: the reading needs a "sections" list']
  for (const p of needed(plan)) {
    const s = list.find((x) => normalise(x?.question) === normalise(p.question))
    if (!s) { errors.push('draft read: no reading for "' + p.question + '"'); continue }
    if (s.generic && String(s.generic).trim()) errors.push('draft read: "' + p.question + '" reads generic: ' + s.generic) }
  for (const s of list) {
    if (!s?.posting_sentence || !String(s.posting_sentence).trim()) { errors.push('draft read: "' + (s?.question ?? '?') + '" names no posting sentence'); continue }
    const p = needed(plan).find((x) => normalise(x.question) === normalise(s.question))
    if (!p) { errors.push('draft read: "' + s.question + '" is not a piece the plan has'); continue }
    const reqs = (p.requirements ?? []).map((t) => plan.requirements.find((r) => r.text === t)).filter(Boolean)
    const hit = reqs.some((r) => normalise(s.posting_sentence).includes(normalise(r.text)) || normalise(r.text).includes(normalise(s.posting_sentence)) || overlapCount(s.posting_sentence, r.text) >= 2)
    if (reqs.length && !hit) errors.push('draft read: the reader did not see ' + reqs.map((r) => '"' + r.text + '"').join(' or ') + ' in "' + s.question + '"')
  }
  return errors
}

export function saveRead(root, appId, reading, { reader, by = 'agent', model = null, dryRun = false } = {}) {
  if (typeof reader !== 'string' || !reader.trim()) throw new Error('draft read: --reader names who read it, for example "deepseek-flash, fresh context"')
  const plan = read(root, appId, 'draft-plan')
  if (!plan) throw new Error('draft read: no plan for ' + appId)
  const errors = checkReading(plan, reading)
  if (errors.length) throw new Error('draft read: the reading was refused, nothing written:\n- ' + errors.join('\n- '))
  const shas = {}
  for (const key of [...new Set(needed(plan).map(pieceKey))]) {
    const r = readExtra(root, appId, STEP[key])
    if (r.state !== 'ok') throw new Error('draft read: ' + key + ' is ' + r.state + '; write it first')
    shas[key] = r.sha
  }
  const data = { reader, sections: reading.sections, piece_shas: shas }
  const rec = writeRecord(root, appId, 'draft-read', data, { by, model, dryRun })
  return { ...rec, data }
}

export function asReadText(r) {
  const kept = r.data.sections.filter((s) => s.doubt || s.interview_question)
  return [r.dry_run ? 'dry run: would write draft/read.json; nothing written' : 'wrote ' + r.file + ' (' + r.data.sections.length + ' sections)', ...kept.map((s) => '  ' + s.question + ': ' + [s.doubt, s.interview_question].filter(Boolean).join(' / '))].join('\n')
}
