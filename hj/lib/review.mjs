// Plan 013.5 H: the review of a public piece, written beside it (see campaign/bin/lib/review.mjs for the rule).
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve, relative, isAbsolute } from 'node:path'
import { REVIEW_SCHEMA, PUBLIC_MARK, draftHash, reviewPathOf, reviewProblems, isPublicPiece } from '../../campaign/bin/lib/review.mjs'

const clean = (xs) => (Array.isArray(xs) ? xs : xs ? [xs] : []).map((x) => String(x).trim()).filter(Boolean)

function draftFile(root, draft) {
  if (!draft) throw new Error('review needs the draft file')
  const f = resolve(root, draft)
  const rel = relative(root, f)
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error(`${draft} is outside the campaign`)
  if (!existsSync(f)) throw new Error(`no file ${draft}`)
  return { file: f, rel: rel.split('\\').join('/') }
}

/** Writes <draft>.review.json for the draft as it is now. Refuses a file that is not marked as a public piece. */
export function recordReview(root, { draft, reviewer, freshContext, reader, doesForHim, readBefore, research, verdict, notes = '', by = 'agent', model, now = new Date(), dryRun = false }) {
  const { file, rel } = draftFile(root, draft)
  const text = readFileSync(file, 'utf8')
  if (!PUBLIC_MARK.test(text)) throw new Error(`${rel} has no public mark; a public piece starts with <!-- public: <surface> <kind> -->, for example <!-- public: linkedin post -->`)
  if (!['pass', 'revise'].includes(verdict)) throw new Error('verdict is pass or revise')
  if (!model) throw new Error('review needs --model (the model of the agent recording it, or owner)')
  const review = {
    schema: REVIEW_SCHEMA,
    draft: rel,
    draft_sha256: draftHash(text),
    surface: text.match(PUBLIC_MARK)[1],
    reviewer: String(reviewer ?? '').trim(),
    fresh_context: freshContext === true,
    reader: String(reader ?? '').trim(),
    does_for_him: String(doesForHim ?? '').trim(),
    read_before: clean(readBefore),
    research: clean(research),
    verdict,
    notes: String(notes ?? '').trim(),
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    by,
    model,
  }
  const out = reviewPathOf(file)
  if (!dryRun) writeFileSync(out, JSON.stringify(review, null, 1) + '\n')
  const problems = dryRun ? [] : reviewProblems(file, text)
  return { review: relative(root, out).split('\\').join('/'), dry_run: dryRun, verdict, ready_for_owner: !dryRun && problems.length === 0, problems }
}

/** Whether a draft may reach the owner: its review passes and names the text as it is now. */
export function checkReview(root, draft) {
  const { file, rel } = draftFile(root, draft)
  const text = readFileSync(file, 'utf8')
  if (!isPublicPiece(file, text)) return { draft: rel, public: false, ready_for_owner: true, problems: [] }
  const problems = reviewProblems(file, text)
  return { draft: rel, public: true, ready_for_owner: problems.length === 0, problems }
}
