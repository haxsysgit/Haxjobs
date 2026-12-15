// Plan 015 slice 9: the fresh review a high APPLY asks for.
//
// review_required on the score (APPLY at the person's review_from) opens a brief for a fresh-context reviewer: the posting,
// the records and the instruction to read as the person's advocate against the role. The answer is keyed to the score
// record; a disagree caps the verdict at MAYBE and its notes become open questions.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'

const read = (root, appId, f) => JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', f), 'utf8')).data

export function reviewBrief(root, appId) {
  const chain = readChain(root, appId)
  requireStep(chain, 'score')
  const score = read(root, appId, 'score.json')
  if (!score.review_required) throw new Error('review: the score does not ask for a review')
  const role = join(paths(root).applications, appId)
  const posting = readFileSync(join(role, 'posting.md'), 'utf8')
  const facts = read(root, appId, 'facts.json')
  const lines = [
    '# Fresh review, as the person\'s advocate',
    '',
    'Read the posting and the record of the assessment below. You are the person\'s advocate: argue against taking this role.',
    'Name what is wrong, what is unproven and what the score does not see. Answer with JSON:',
    '{"verdict": "agree" or "disagree", "notes": "why"}',
    '', '## The posting', '', posting.trim(), '',
    '## The score', '', JSON.stringify({ verdict: score.verdict, score: score.score, class: score.class, profile: score.profile, parts: score.parts, open_questions: score.open_questions }, null, 2), '',
    '## The role in the person\'s facts', '', JSON.stringify({ employer: facts.employer, title: facts.title, pay: facts.pay, hours: facts.hours, schedule: facts.schedule, entry_bar: facts.entry_bar }, null, 2),
  ]
  return lines.join('\n') + '\n'
}

export function saveReview(root, appId, { verdict, notes, reviewer, by = 'agent', model = null, dryRun = false } = {}) {
  if (!['agree', 'disagree'].includes(verdict)) throw new Error('review: --verdict must be agree or disagree')
  if (typeof notes !== 'string' || !notes.trim()) throw new Error('review: --notes is what the reviewer found')
  if (typeof reviewer !== 'string' || !reviewer.trim()) throw new Error('review: --reviewer names who read it, for example "deepseek-flash, fresh context"')
  const chain = readChain(root, appId)
  requireStep(chain, 'score')
  requireStep(chain, 'against')
  const score = read(root, appId, 'score.json')
  if (!score.review_required) throw new Error('review: the score does not ask for a review')
  const scoreSha = chain.steps.find((x) => x.step === 'score').sha
  const data = { verdict, notes, reviewer, score_sha: scoreSha }
  const r = writeRecord(root, appId, 'review', data, { by, model, dryRun })
  return { ...r, data }
}

export function asReviewText(r) {
  return [r.dry_run ? 'dry run: would write review.json; nothing written' : 'wrote ' + r.file + ': ' + r.data.verdict, '  ' + r.data.notes].join('\n')
}
