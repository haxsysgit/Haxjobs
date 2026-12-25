// Owner, 25 December 2026: "discard the cover letter, there should've been a way to cancel these stuff". Dropping what
// Hax prepared for a job without dropping the job: one paper (the cover letter, the note to a person), or all of it.
//
// Nothing is lost. The papers move to discarded/<when>/ in the job's own folder and Undo moves them back. The timeline is
// only added to: the line that said the papers were ready is voided, and written again for the papers that are left when
// they are still right. Hax reads what was discarded before it prepares the job again, so it does not write it unasked.
//   discardPrep(root, appId, { paper, reason, by, model, dryRun, now })
//   restorePrep(root, appId, { by, model, dryRun, now })
//   discardedOf(root, appId)        what the person last discarded and has not brought back, or null
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { modelRevision, paths } from './root.mjs'
import { append, effective, readTimeline } from './timeline.mjs'
import { claimStatesUsed, sendSha, verifyPack } from './pack/commit.mjs'
import { evidenceBinding } from './evidence.mjs'
import { readJobClaim } from './jobclaim.mjs'
import { readJob, updateJob } from './jobteam.mjs'

/** The papers that can go on their own. A CV and the form's answers are what an application is, so they go together. */
export const PAPERS = Object.freeze({
  'cover.md': Object.freeze({ called: 'the cover letter', record: 'draft/cover.json', sent: /^cover\.|_Cover_Letter\./ }),
  'outreach.md': Object.freeze({ called: 'the note to a person', record: 'draft/outreach.json', sent: /^outreach\./ }),
})
const ALL = ['cv.md', 'cover.md', 'answers.md', 'outreach.md', 'SEND.md', 'send', 'draft', 'pack']
/** Without these the job reads as checked, so the page offers Get it ready and not Apply for me. */
const COMMITTED = 'draft/commit.json'

const folderOf = (root, appId) => join(paths(root).applications, appId)
const noteFile = (root, appId) => join(folderOf(root, appId), 'discarded', 'last.json')
const noMs = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')
export const calledPaper = (paper) => (paper ? PAPERS[paper]?.called ?? null : 'what Hax prepared')

export function discardedOf(root, appId) {
  try { const n = JSON.parse(readFileSync(noteFile(root, appId), 'utf8')); return n?.folder ? n : null } catch { return null }
}

/** One line for whoever prepares the job next, or null. */
export function discardedLine(root, appId) {
  const n = discardedOf(root, appId)
  if (!n) return null
  const why = n.reason ? ` Why, in their words: "${n.reason}".` : ''
  return n.paper
    ? `The person discarded ${calledPaper(n.paper)} for this job on ${n.at.slice(0, 10)}.${why} Do not write another unless they ask for one or the form cannot be sent without it; then say so first.`
    : `The person discarded everything prepared for this job on ${n.at.slice(0, 10)}.${why} Start afresh, do not reuse those papers, and put right what they did not like.`
}

const eventsOf = (root, appId) => effective(readTimeline(paths(root).timeline).events).filter((e) => e.app_id === appId)

/** What can be discarded for this job, or an error in plain words. */
function readyFor(root, appId, now) {
  const events = eventsOf(root, appId)
  if (events.some((e) => e.event === 'application/submitted')) throw new Error('This was already sent, so its papers are kept as they went.')
  if (readJobClaim(root, appId, { now })) throw new Error('Hax is working on it now. Stop it first, then discard.')
  return events.filter((e) => e.event === 'application/staged').at(-1) ?? null
}

function listed(root, appId, paper) {
  const dir = folderOf(root, appId)
  if (!paper) return ALL.filter((f) => existsSync(join(dir, f)))
  const p = PAPERS[paper], send = join(dir, 'send')
  const sent = existsSync(send) ? readdirSync(send).filter((f) => p.sent.test(f)).map((f) => `send/${f}`) : []
  return [...[paper, p.record].filter((f) => existsSync(join(dir, f))), ...sent]
}

/** Moves files, putting back what moved when one of them cannot. */
function move(files, from, to) {
  const done = []
  try {
    for (const f of files) { mkdirSync(dirname(join(to, f)), { recursive: true }); renameSync(join(from, f), join(to, f)); done.push(f) }
  } catch (error) {
    for (const f of done.reverse()) renameSync(join(to, f), join(from, f))
    throw error
  }
}

/** The line that says the papers are ready, for the papers as they are now. Its time is always later than the last one's. */
function stage(root, line, { now, after }) {
  const p = paths(root), { evidence_sha } = evidenceBinding(root, { appId: line.app_id })
  const next = { ...line, ts: noMs(Math.max(now.getTime(), Date.parse(after) + 1000)), model_revision: modelRevision(root), claim_states_used: claimStatesUsed(root, line.app_id), evidence_sha, pack_sha: sendSha(root, line.app_id) }
  append(p.timeline, next, { campaignId: p.campaign.id, verifyPack: (e) => verifyPack(root, e) })
  return next
}

function unstage(root, line, { by, model, now, reason }) {
  const p = paths(root)
  append(p.timeline, {
    ts: noMs(Math.max(now.getTime(), Date.parse(line.ts))), event: 'timeline/corrected', app_id: line.app_id, campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model,
    corrects_ts: line.ts, corrects_event: 'application/staged', void: true, reason,
  }, { campaignId: p.campaign.id })
}

const current = (root, line) => {
  if (!line || line.model_revision !== modelRevision(root) || line.pack_sha !== sendSha(root, line.app_id)) return false
  return !line.evidence_sha || line.evidence_sha === evidenceBinding(root, { appId: line.app_id }).evidence_sha
}

const tellJob = (root, appId, patch, w) => {
  if (!readJob(root, appId)) return
  updateJob(root, appId, patch, { now: w.now, by: w.by, model: w.model })
}

export function discardPrep(root, appId, { paper = null, reason = null, by, model, dryRun = false, now = new Date() } = {}) {
  if (paper && !PAPERS[paper]) throw new Error(`${paper} cannot be discarded on its own; discard everything Hax prepared, or one of ${Object.keys(PAPERS).join(', ')}`)
  const line = readyFor(root, appId, now), called = calledPaper(paper), dir = folderOf(root, appId)
  const files = listed(root, appId, paper)
  if (!files.length) throw new Error(paper ? `There is no ${called.replace(/^the /, '')} for this job.` : 'Hax has not prepared anything for this job yet.')
  // Taking one paper away leaves the rest ready only when the rest was right before, and how to send it does not name it.
  const sendText = existsSync(join(dir, 'SEND.md')) ? readFileSync(join(dir, 'SEND.md'), 'utf8') : ''
  const ready = Boolean(paper) && current(root, line) && !(paper === 'cover.md' && /cover (letter|note)|cover\.md/i.test(sendText))
  if (paper && !ready && existsSync(join(dir, COMMITTED))) files.push(COMMITTED)
  if (dryRun) return { app_id: appId, paper, files, ready, dry_run: true }

  const at = noMs(now.getTime())
  let folder = at.replace(/[:]/g, '')
  for (let n = 2; existsSync(join(dir, 'discarded', folder)); n++) folder = `${at.replace(/[:]/g, '')}-${n}`
  const to = join(dir, 'discarded', folder)
  move(files, dir, to)
  try {
    if (line) unstage(root, line, { by, model, now, reason: `The person discarded ${called} from the app or in the chat.` })
  } catch (error) { move(files, to, dir); throw error }
  let staged = null
  if (ready) { try { staged = stage(root, line, { now, after: line.ts }) } catch (error) { console.warn(`hj prep: ${appId} needs getting ready again`, error?.message ?? error) } }
  const before = readJob(root, appId)
  writeFileSync(noteFile(root, appId), JSON.stringify({
    schema: 'hax.discarded/1', app_id: appId, at, folder, paper, reason: typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : null,
    by, model, files, line: line ?? null, job: before ? { state: before.state, next: before.next ?? null } : null, earlier: discardedOf(root, appId),
  }, null, 2) + '\n')
  if (!staged) tellJob(root, appId, { state: 'routed', next: paper ? 'Get it ready again' : 'The person discarded what was prepared; get it ready only when they ask' }, { by, model, now })
  return { app_id: appId, paper, files, ready: Boolean(staged), dry_run: false }
}

export function restorePrep(root, appId, { by, model, dryRun = false, now = new Date() } = {}) {
  const line = readyFor(root, appId, now), note = discardedOf(root, appId), dir = folderOf(root, appId)
  if (!note) throw new Error('Nothing is discarded for this job.')
  const from = join(dir, 'discarded', note.folder)
  const clash = note.files.filter((f) => existsSync(join(dir, f)))
  if (clash.length) throw new Error(`Hax has prepared this again since (${clash.join(', ')}). Discard that first to bring the earlier one back.`)
  if (dryRun) return { app_id: appId, paper: note.paper, files: note.files, dry_run: true }
  move(note.files, from, dir)
  try {
    if (line) unstage(root, line, { by, model, now, reason: `The person brought ${calledPaper(note.paper)} back.` })
  } catch (error) { move(note.files, dir, from); throw error }
  let staged = null
  if (current(root, note.line)) { try { staged = stage(root, note.line, { now, after: line?.ts ?? note.line.ts }) } catch (error) { console.warn(`hj prep: ${appId} needs getting ready again`, error?.message ?? error) } }
  if (note.earlier) writeFileSync(noteFile(root, appId), JSON.stringify(note.earlier, null, 2) + '\n')
  else rmSync(noteFile(root, appId))
  rmSync(from, { recursive: true, force: true })
  const again = Boolean(note.line) && !staged
  if (note.job) tellJob(root, appId, again ? { state: 'routed', next: 'Get it ready again' } : { state: note.job.state, next: note.job.next }, { by, model, now })
  return { app_id: appId, paper: note.paper, files: note.files, ready: Boolean(staged), again, dry_run: false }
}
