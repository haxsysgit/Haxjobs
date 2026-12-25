// Plan 047 step 2: how the team talks. One agent messages another, or hands a job over. Every message is a line in the
// shared record (teamrecord.mjs), and the app wakes whoever it is for (hj-data/team-mail.mjs).
//
// Who may move a job: Hax gives any job to any agent. An agent may only offer its own job, and it moves when the other
// takes it. So no agent can push work on another or pull work from one, and two agents never both think a job is theirs.
import { agentLooks, withLooks } from './agent-looks.mjs'
import { addNote, readRoster } from './agents.mjs'
import { readJobClaim } from './jobclaim.mjs'
import { readJob, updateJob } from './jobteam.mjs'
import { addRecord, readRecord } from './teamrecord.mjs'
import { agentName, giveJob, ownerOf, restingReason, takeBackJob } from './roles.mjs'

const JOB_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const actor = (id) => (id === 'hax' ? 'hax' : `agent:${id}`)
export const senderOf = (entry) => (String(entry?.by ?? '').startsWith('agent:') ? entry.by.slice(6) : String(entry?.by ?? ''))

/** What the team calls 'hax' or an agent: Switch, not "Office and IT bridge". */
export function teamName(root, id) {
  if (id === 'hax') return 'Hax'
  if (id === 'person') return 'The person'
  try { return agentLooks(readRoster(root).agents).get(id)?.team_name ?? id } catch { return id }
}

/** Finds who a message is for by id or by name, and refuses anyone who cannot be reached. */
function recipient(root, value) {
  const asked = agentName(String(value ?? '').trim())
  if (!String(value ?? '').trim()) throw new Error('say who it is for: "hax" or an agent')
  if (asked.toLowerCase() === 'hax') return 'hax'
  const agents = withLooks(readRoster(root).agents).filter((a) => a.state !== 'removed'), said = asked.toLowerCase()
  const found = agents.find((a) => a.id === asked) ?? agents.find((a) => a.team_name.toLowerCase() === said) ?? agents.find((a) => a.name.toLowerCase() === said)
  if (!found) throw new Error(`nobody on the team is called "${asked}". The team is: hax${agents.map((a) => `, ${a.id}`).join('')}`)
  const resting = restingReason(root, found.id)
  if (resting) throw new Error(resting)
  return found.id
}

const jobOf = (root, value) => {
  const id = String(value ?? '').trim()
  if (!JOB_ID.test(id) || (!readJob(root, id) && !ownerOf(root, id))) throw new Error(`there is no job called "${id}"`)
  return id
}

/** Sends one message. It is kept in the shared record and the other agent is woken. */
export function tell(root, { by = 'hax', to, text, about = null, reply_to = null, now = new Date(), dryRun = false } = {}) {
  const from = agentName(by), who = recipient(root, to)
  if (who === from) throw new Error('that message is to yourself; keep a note instead')
  const out = addRecord(root, { kind: 'note', by: actor(from), text, marks: [who], ...(about ? { about } : {}), ...(reply_to ? { reply_to } : {}) }, { now, dryRun })
  return { entry: out.entry, to: who, said: `Sent to ${teamName(root, who)}. Do not wait for an answer: finish your turn, and an answer will wake you.` }
}

/** Moves the job so the roster and the job's own record agree. */
function moveJob(root, { job, to, why, by, now }) {
  for (const a of readRoster(root).agents) if (a.id !== to && a.owned_jobs.includes(job)) takeBackJob(root, { id: a.id, job, why, by, now })
  if (to === 'hax') { if (readJob(root, job)) updateJob(root, job, { agent: 'hax', given_to: 'hax' }, { now, by }); return }
  if (readRoster(root).agents.find((a) => a.id === to)?.owned_jobs.includes(job)) updateJob(root, job, { agent: to, given_to: to }, { now, by })
  else giveJob(root, { id: to, job, why, by, now })
}

const busyNow = (root, job, now) => {
  if (readJobClaim(root, job, { now })) throw new Error(`someone is working on ${job} right now. Wait until that has finished, then hand it over. Nothing was changed`)
}

/** Hands a job over: Hax gives it at once; an agent offers its own, and it moves when the other takes it. */
export function handOver(root, { by = 'hax', to, job, text, now = new Date(), dryRun = false } = {}) {
  const from = agentName(by), who = recipient(root, to), id = jobOf(root, job), owner = ownerOf(root, id)
  if (who === from) throw new Error('you cannot hand a job to yourself')
  if (owner === who) throw new Error(`${teamName(root, who)} already has ${id}. Send a message about it instead`)
  if (from !== 'hax' && owner !== from) throw new Error(owner ? `${id} belongs to ${teamName(root, owner)}, so only they or Hax can hand it over. Nothing was changed` : `nobody has ${id} yet, so Hax decides who gets it. Send Hax a message about it`)
  busyNow(root, id, now)
  const given = from === 'hax'
  const entry = { kind: 'handover', by: actor(from), text, marks: [who], about: id, data: { handover: given ? 'given' : 'offered', from: owner ?? 'nobody' } }
  addRecord(root, entry, { now, dryRun: true }) // the words are checked before the job moves
  if (dryRun) return { to: who, job: id, given, said: `Would ${given ? 'give' : 'offer'} ${id} to ${teamName(root, who)}.` }
  if (given) moveJob(root, { job: id, to: who, why: 'Handed over by Hax.', by: 'hax', now })
  const out = addRecord(root, entry, { now })
  return { entry: out.entry, to: who, job: id, given, said: given ? `${id} now belongs to ${teamName(root, who)}. They will be woken to work on it.` : `Offered ${id} to ${teamName(root, who)}. It stays yours until they take it.` }
}

/** Takes a job this agent was offered. The newest handover decides, and only while the one who offered still has it. */
export function takeJob(root, { by = 'hax', job, now = new Date() } = {}) {
  const me = agentName(by), id = jobOf(root, job), owner = ownerOf(root, id)
  if (owner === me) throw new Error(`${id} is already yours`)
  const last = readRecord(root, { appId: id, kind: 'handover' }).at(-1)
  // Hax decides who has a job, so it may take one back without an offer.
  if (me !== 'hax' && (!last || last.data?.handover !== 'offered' || !last.marks.includes(me) || senderOf(last) !== owner)) throw new Error(`${id} has not been offered to you, so it stays with ${owner ? teamName(root, owner) : 'nobody'}. Nothing was changed`)
  busyNow(root, id, now)
  moveJob(root, { job: id, to: me, why: me === 'hax' ? 'Taken back by Hax.' : `Offered by ${teamName(root, owner)} and taken.`, by: 'hax', now })
  const out = addRecord(root, { kind: 'job_update', by: actor(me), text: `Took this job from ${owner ? teamName(root, owner) : 'nobody'}.`, about: id, ...(me === 'hax' && owner ? { marks: [owner].filter((o) => !restingReason(root, o)) } : {}), ...(last ? { reply_to: last.id } : {}) }, { now })
  return { entry: out.entry, job: id, from: owner, said: `${id} is now yours.` }
}

/** Hax leaves an agent a note it follows from its next step: for good, or until a day. The person sees it on Team. */
export function noteFor(root, { by = 'hax', to, text, until, now = new Date() } = {}) {
  if (agentName(by) !== 'hax') throw new Error('only Hax leaves notes on an agent. Send a message with team_message instead')
  const who = recipient(root, to)
  if (who === 'hax') throw new Error('that note is to yourself; what you learn about the person goes in their record')
  const { note } = addNote(root, { id: who, text, until, who: 'hax', by: 'hax', why: 'Left by Hax.', now })
  return { to: who, said: `${teamName(root, who)} follows this from its next step${note.until ? ` until ${note.until}` : ''}. It is not woken for it: send team_message as well if work should start now.` }
}
