// Plan 015 slice 14: the draft commit. The chain is current, lint passes, each new answer is proposed to the bank, and
// draft/commit.json records the ledger hash. No timeline line: application/staged carries draft_sha.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { paths } from '../root.mjs'
import { evidenceBinding } from '../evidence.mjs'
import { withLock } from '../lock.mjs'
import { writeRecord, readExtra, ledger } from '../assess/records.mjs'
import { voiceProblems } from '../campaign-voice.mjs'
import { normalise } from '../assess/facts.mjs'
import { mustBeCurrent } from '../oldcopies.mjs'

const KIND = { answer: 'answers', cover: 'cover', message: 'outreach' }
const STEP = { answers: 'draft-answers', cover: 'draft-cover', outreach: 'draft-outreach' }
const FILE = { answers: 'answers.md', cover: 'cover.md', outreach: 'outreach.md' }
const read = (root, appId, step) => readExtra(root, appId, step).record?.data ?? null
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/[ \t]+/g, ' ').trim()
const sentences = (s) => strip(s).split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean)

export function draftSha(root, appId) {
  return createHash('sha256').update(ledger(root, appId).map((l) => JSON.stringify(l)).join('\n')).digest('hex')
}

/** Checks the chain and writes the proposals and commit.json. */
export function commitDraft(root, appId, { by = 'agent', model = null, dryRun = false } = {}) {
  const plan = readExtra(root, appId, 'draft-plan'), company = readExtra(root, appId, 'draft-company')
  if (plan.state !== 'ok') throw new Error('draft commit: draft-plan is ' + plan.state + '; run hj draft plan again')
  if (company.state !== 'ok') throw new Error('draft commit: draft-company is ' + company.state + '; run hj draft company again')
  const docs = plan.record.data, factsCompany = company.record.data
  const written = []
  for (const p of docs.pieces) {
    const key = KIND[p.kind] ?? 'answers'
    const r = readExtra(root, appId, STEP[key])
    if (r.state !== 'ok') throw new Error('draft commit: ' + key + ' is ' + r.state + '; write it with hj draft write first')
    written.push({ key, step: STEP[key], sha: r.sha, data: r.record.data })
  }
  const readStep = readExtra(root, appId, 'draft-read')
  const needsRead = docs.pieces.some((p) => p.route === 'new' || p.kind === 'cover' || p.kind === 'message')
  if (needsRead) {
    if (readStep.state !== 'ok') throw new Error('draft commit: the recruiter\'s read-back is ' + readStep.state + '; run hj draft read and record it first')
    for (const key of new Set(written.map((w) => w.key))) {
      if (readStep.record.data.piece_shas?.[key] !== written.find((w) => w.key === key).sha) throw new Error('draft commit: the read-back is stale for ' + key + '; the text changed, read it again')
    }
  }
  for (const w of written) {
    const raw = readFileSync(join(paths(root).applications, appId, FILE[w.key]), 'utf8')
    // A cover is checked without its section heading; the greeting and sign-off are not body paragraphs.
    const body = w.key === 'cover' ? strip(raw.replace(/^##\s+.*$/gm, '')) : strip(raw)
    const errors = voiceProblems(body, { cover: w.key === 'cover' }).filter((x) => !/\(warning\)/.test(x))
    if (errors.length) throw new Error('draft commit: ' + w.key + ' fails the voice rules:\n- ' + errors.join('\n- '))
  }
  mustBeCurrent(root, { appId })
  const proposals = docs.pieces.filter((p) => p.route === 'new').map((p) => {
    const key = KIND[p.kind] ?? 'answers'
    const body = strip(readFileSync(join(paths(root).applications, appId, FILE[key]), 'utf8'))
    const section = body.split(/^## /m).find((s) => normalise(s.split('\n')[0]) === normalise(p.question)) ?? ''
    return { id: 'question/draft-' + p.id, wordings: [p.question], answer_sentences: sentences(section.split('\n').slice(1).join(' ')), answer_from: 'draft', autonomy: 'agent_drafts', source: appId, pending: 'the owner reads and approves it' }
  })
  const proposalsFile = join(paths(root).applications, appId, 'draft', 'bank-proposals.json')
  if (!dryRun) withLock(proposalsFile, () => writeFileSync(proposalsFile, JSON.stringify({ app_id: appId, created: new Date().toISOString(), entries: proposals }, null, 2) + '\n'))
  const binding = evidenceBinding(root, { appId })
  const data = { draft_sha: draftSha(root, appId), model_revision: binding.model_revision, evidence_sha: binding.evidence_sha, pieces: written.map(({ key, step, sha }) => ({ key, step, sha })), proposals: proposals.length, read: needsRead ? readStep.sha : null }
  const rec = writeRecord(root, appId, 'draft-commit', data, { by, model, dryRun })
  return { ...rec, data, proposalsFile }
}

export function asCommitText(r) {
  return [r.dry_run ? 'dry run: would write draft/commit.json; nothing written' : 'wrote ' + r.file + ': draft_sha ' + r.data.draft_sha.slice(0, 12), '  ' + r.data.proposals + ' bank proposal(s) in ' + r.proposalsFile].join('\n')
}
