// Plan 047: an agent's whole life, from the first suggestion to the last job it hands back. agents.mjs keeps the
// records; this file holds the rules for changing the team and moves the jobs when it changes. Everything that changes
// the team comes through here: Hax's tool, the person's buttons and the command line.
//
// Hax suggests; the person answers. A suggestion for a new agent must show what it rests on, name the kinds of job it
// takes, and not repeat one the person turned down unless Hax says what is different now.
import { existsSync } from 'node:fs'
import { COLOUR_NAMES, TONES, withLooks } from './agent-looks.mjs'
import { acceptProposal, proposeChange, proposeTeam, readProposals, readRoster, rejectProposal, setAgentState, editAgent } from './agents.mjs'
import { readJob, readJobs, routeJob, teamTracks, updateJob } from './jobteam.mjs'
import { readRoleUniverse } from './jobs.mjs'
import { trackForRole } from './wayin.mjs'
import { readJobClaim } from './jobclaim.mjs'
import { get } from './model.mjs'
import { loadProfiles } from './profile.mjs'
import { agentName } from './roles.mjs'
import { paths } from './root.mjs'
import { readStrategy } from './strategy.mjs'

/** One colour each, so the team is never bigger than the colours there are. */
export const MOST_AGENTS = TONES.length
const DAY = 86400000
const QUIET_DAYS = 14
const ENOUGH_JOBS = 3

/** What Hax is told before it changes the team. This is the only home of these rules. */
export const TEAM_RULES = Object.freeze({
  suggest_an_agent_when: [
    'The person asked for this kind of work, or their record and direction plainly point to it.',
    'It will go on for weeks, not one job or one afternoon.',
    'It needs its own way of working: different places to look, a different CV or proof, or different hours and pay.',
    'No agent on the team could take it with a small change to its role.',
  ],
  do_not_when: [
    'It is one job or one piece of research: do it yourself or start a helper.',
    'An agent already does something close: suggest an edit to that agent instead.',
    'You are still unsure what they want: ask them first.',
    'They said no before and nothing has changed.',
  ],
  before_you_suggest: [
    'Read their record (model_diagnose) and their agreed strategies (strategy_list), then this review.',
    'Tell them in the chat, in plain words, what you found, whether they need an agent or not, and why. "You do not need one" is a good answer.',
    'Put what you looked at in based_on: their own words, their record, a strategy, or jobs already found.',
    'Start with as few agents as will do. One is fine.',
  ],
  look_again_when: [
    'They agree, change or stop a strategy, or tell you what they want has changed.',
    'They ask whether they need an agent, or how the team is doing.',
    'This review lists something under signals.',
  ],
  change_it: {
    edit: 'its role, kinds of job or instructions no longer match what they want',
    pause: 'the work has stopped for now but may come back',
    resume: 'the work is back',
    merge: 'two agents do nearly the same work',
    replace: 'the role has changed so much that a new agent is clearer',
    remove: 'they no longer want that kind of work',
  },
})

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const newOnes = (kind, agents) => (['team', 'add'].includes(kind) ? agents : kind === 'replace' ? agents.map((a) => a?.with).filter(Boolean) : [])
/** Their kinds of job. A person with none yet has none; a broken file says so instead of looking empty. */
const kindsOf = (root) => (existsSync(paths(root).profiles) ? loadProfiles(root).profiles.map((p) => ({ id: p.id, name: p.name })) : [])
const shownAs = (agent) => clean(agent?.team_name) || agent?.name || agent?.id
const isOpen = (job) => job.state !== 'closed'

/** Whether something a suggestion rests on is really there. The person's own words are taken as given. */
function basisProblem(root, { ref }) {
  const [kind, ...rest] = ref.split(':'), id = rest.join(':').trim()
  if (kind === 'person') return null
  if (kind === 'model') return get(root, id).ok ? null : `there is nothing at ${id} in their record`
  if (kind === 'job') return readJob(root, id) ? null : `there is no job called ${id}`
  if (kind === 'strategy') { try { return readStrategy(root, id) ? null : `there is no strategy called ${id}` } catch { return `there is no strategy called ${id}` } }
  return `${JSON.stringify(ref)} is not something that can be looked up; use person, model:<path>, strategy:<id> or job:<id>`
}

function checkNew(root, kind, agents) {
  const added = newOnes(kind, agents)
  if (!added.length) return
  const roster = readRoster(root).agents.filter((a) => a.state !== 'removed')
  const leaving = kind === 'replace' ? new Set(agents.map((a) => a.id)) : new Set()
  const staying = roster.filter((a) => !leaving.has(a.id))
  if (staying.length + added.length > MOST_AGENTS) throw new Error(`team: a team has at most ${MOST_AGENTS} agents, one for each colour. Suggest merging or removing one first`)
  const known = kindsOf(root), names = known.map((k) => k.id)
  const working = teamTracks(root).filter((t) => !leaving.has(t.id))
  const answered = readProposals(root).proposals.filter((p) => p.state === 'rejected')
  for (const [i, agent] of added.entries()) {
    const id = clean(agent.id) || `number ${i + 1}`
    if (!Array.isArray(agent.kinds) || !agent.kinds.length) throw new Error(`team: say which kinds of job ${id} takes, or no job will ever reach it. Their kinds are: ${names.join(', ') || 'none yet; add one with profile_add first'}`)
    const strange = agent.kinds.find((k) => !names.includes(k))
    if (strange) throw new Error(`team: ${strange} is not one of their kinds of job (${names.join(', ') || 'none yet'}). Add it with profile_add first, or use one of these`)
    // Someone who takes all of these already, or another in the same suggestion: words must say what is different.
    const others = [...working.map((t) => ({ id: t.id, kinds: t.profiles ?? [], words: t.sector_keywords ?? [] })), ...added.slice(0, i).map((a) => ({ id: a.id, kinds: a.kinds, words: a.words ?? [] }))]
    const same = others.find((o) => !o.words.length && agent.kinds.every((k) => o.kinds.includes(k)))
    if (same && !agent.words?.length) throw new Error(`team: ${same.id} already takes ${agent.kinds.join(', ')}. Suggest an edit to that agent, or give words that mark the jobs only ${id} should take`)
    const basis = Array.isArray(agent.based_on) ? agent.based_on.filter((b) => b && typeof b === 'object').map((b) => ({ ref: clean(b.ref), says: clean(b.says) })) : []
    if (!basis.some((b) => b.ref === 'person' || b.ref.startsWith('model:'))) throw new Error(`team: say what ${id} is based on, with at least one thing the person told you (person) or that is on their record (model:<path>). Read model_diagnose first`)
    for (const b of basis) { const problem = basisProblem(root, b); if (problem) throw new Error(`team: ${id} cannot be based on that: ${problem}`) }
    const before = answered.findLast((p) => newOnes(p.kind, p.agents).some((a) => a.id === agent.id || (a.kinds?.length && String([...a.kinds].sort()) === String([...agent.kinds].sort()))))
    if (before && !clean(agent.changed)) throw new Error(`team: they said no to this on ${String(before.decided_at).slice(0, 10)}${noWords(before) ? ` ("${noWords(before)}")` : ''}. Suggest it again only if something has changed, and say what in "changed"`)
  }
}

/** The reason the person gave with a no, without the app's own stand-in. */
const noWords = (p) => (/^(?:Rejected the proposal|Not now|Accepted (?:from|the))/i.test(clean(p.decision_why)) ? '' : clean(p.decision_why))

/** Hax suggests a change to the team. Nothing changes until the person says yes. */
export function suggest(root, { kind = 'add', agents = [], summary, model, now = new Date(), dryRun = false } = {}) {
  if (!Array.isArray(agents)) throw new Error('team: agents must be a list')
  checkNew(root, kind, agents)
  if (kind === 'edit') {
    const known = kindsOf(root).map((k) => k.id)
    for (const k of agents.flatMap((a) => a?.kinds ?? [])) if (!known.includes(k)) throw new Error(`team: ${k} is not one of their kinds of job (${known.join(', ')})`)
  }
  const waiting = readProposals(root, { state: 'proposed' }).proposals.find((p) => p.kind === kind && !['team', 'add'].includes(kind) && p.agents.some((a) => agents.some((b) => b?.id === a.id)))
  if (waiting) throw new Error(`team: the same change is already waiting for their answer: "${waiting.summary}"`)
  if (dryRun) return { dry_run: true, said: `Would suggest: ${clean(summary)}. Nothing was written` }
  const given = { agents, summary, by: 'hax', model, now }
  return kind === 'team' ? proposeTeam(root, given) : proposeChange(root, { ...given, kind })
}

// ----- jobs follow the team -----

const jobsOf = (root, id) => readJobs(root).jobs.filter((j) => isOpen(j) && agentName(j.agent) === id)

/** A piece of work under way would carry on for an agent that is leaving, so the change waits for it. */
function nobodyBusy(root, ids, now) {
  for (const id of ids) {
    const busy = jobsOf(root, id).find((j) => readJobClaim(root, j.app_id, { now }))
    if (busy) throw new Error(`team: ${shownAs(readRoster(root).agents.find((a) => a.id === id))} is working on ${busy.company ?? busy.app_id} right now. Pause it, or try again when that has finished. Nothing was changed`)
  }
}

/** Moves every open job from an agent that left. With nobody named, each goes to whoever takes that kind, or to Hax. */
function moveJobs(root, from, to, now) {
  const moved = []
  for (const job of jobsOf(root, from)) {
    updateJob(root, job.app_id, { agent: to ?? 'hax', given_to: to }, { now, by: 'person' })
    moved.push({ app_id: job.app_id, to: agentName(routeJob(root, job.app_id, { now }).job.agent) })
  }
  return moved
}

/** Jobs Hax holds that nobody has started go to an agent that has just joined, if they are its kind. */
function giveWaitingJobs(root, ids, now) {
  const moved = []
  for (const job of jobsOf(root, 'hax')) {
    if (job.given_to || !['unassigned', 'routed'].includes(job.state)) continue
    const to = agentName(routeJob(root, job.app_id, { now, dryRun: true }).job.agent)
    if (!ids.includes(to)) continue
    routeJob(root, job.app_id, { now }); moved.push({ app_id: job.app_id, to })
  }
  return moved
}

/** The person says yes. The team changes, and the jobs with it. */
export function accept(root, { id, only, why, now = new Date() } = {}) {
  const waiting = readProposals(root).proposals.find((p) => p.id === id)
  const leaving = ['remove', 'merge', 'replace'].includes(waiting?.kind) ? waiting.agents.map((a) => a.id) : []
  nobodyBusy(root, leaving, now)
  const out = acceptProposal(root, { id, only, why, by: 'person', now }), { kind, agents } = out.proposal
  const jobs = leaving.length ? agents.flatMap((a) => moveJobs(root, a.id, kind === 'merge' ? a.into : kind === 'replace' ? a.with.id : null, now))
    : ['team', 'add', 'resume', 'edit'].includes(kind) ? giveWaitingJobs(root, agents.map((a) => a.id), now) : []
  return { ...out, jobs }
}

export const refuse = (root, { id, only, why, now = new Date() } = {}) => rejectProposal(root, { id, only, why, by: 'person', now })

/** The person pauses, starts, removes or brings back an agent. */
export function setState(root, { id, state, why, now = new Date() } = {}) {
  if (state === 'removed') nobodyBusy(root, [id], now)
  if (state === 'active' && readRoster(root).agents.find((a) => a.id === id)?.state === 'removed' && readRoster(root).agents.filter((a) => a.state !== 'removed').length >= MOST_AGENTS) throw new Error(`team: a team has at most ${MOST_AGENTS} agents. Remove one first`)
  const out = setAgentState(root, { id, state, why, by: 'person', now })
  return { ...out, jobs: state === 'removed' ? moveJobs(root, id, null, now) : state === 'active' ? giveWaitingJobs(root, [id], now) : [] }
}

/** The person edits an agent. New kinds of job take effect on waiting jobs at once. */
export function edit(root, { id, now = new Date(), ...given } = {}) {
  const known = kindsOf(root).map((k) => k.id), strange = (given.kinds ?? []).find((k) => !known.includes(k))
  if (strange) throw new Error(`team: ${strange} is not one of your kinds of job`)
  const out = editAgent(root, { id, ...given, by: 'person', now })
  return { ...out, jobs: out.changed.some((f) => f === 'kinds' || f === 'words') ? giveWaitingJobs(root, [id], now) : [] }
}

// ----- how the team is doing -----

/** Jobs found and not started. They have no record yet; when work starts, each goes to the agent named here. */
export function foundJobs(root, { now = new Date() } = {}) {
  const recorded = new Set(readJobs(root).jobs.map((j) => j.app_id)), tracks = teamTracks(root, { now })
  const profiles = existsSync(paths(root).profiles) ? loadProfiles(root) : null
  return readRoleUniverse(root, { now }).rows.filter((r) => ['new', 'worth', 'ready', 'later'].includes(r.tab) && !recorded.has(r.app_id)).map((r) => ({
    app_id: r.app_id, company: r.company, role: r.role, profile: r.path, state: 'routed', checked: r.source === 'timeline',
    agent: trackForRole(tracks, { profile: r.path, role: r.role ?? '', company: r.company ?? '', url: r.url ?? '', profiles })?.agent ?? 'hax',
  }))
}

const countOf = (jobs) => ({
  to_do: jobs.filter((j) => ['unassigned', 'routed', 'preparing', 'ready', 'applying'].includes(j.state)).length,
  needs_the_person: jobs.filter((j) => j.state === 'awaiting_owner').length,
  sent_and_waiting: jobs.filter((j) => ['awaiting_ack', 'tracking'].includes(j.state)).length,
  finished: jobs.filter((j) => j.state === 'closed').length,
})

/** Everything Hax needs to judge the team: who does what, what nobody covers, past answers, and the rules. */
export function review(root, { now = new Date() } = {}) {
  const kinds = kindsOf(root), nameOf = (id) => kinds.find((k) => k.id === id)?.name ?? id
  const all = readRoster(root).agents, roster = withLooks(all.filter((a) => a.state !== 'removed'))
  const jobs = [...readJobs(root).jobs, ...foundJobs(root, { now }).filter((j) => j.checked)], work = new Map(roster.map((a) => [a.id, teamTracks(root, { now, keep: a.id }).find((t) => t.id === a.id)]))
  const ago = (iso) => Math.floor((now.getTime() - Date.parse(iso)) / DAY)
  const signals = []
  const team = roster.map((a) => {
    const own = jobs.filter((j) => agentName(j.agent) === a.id), takes = work.get(a.id)?.profiles ?? [], words = work.get(a.id)?.sector_keywords ?? []
    const last = own.map((j) => j.updated_at).filter(Boolean).sort().at(-1) ?? null
    if (!a.alias) signals.push(`${a.id} has no short name yet. Suggest one from its role (kind edit).`)
    if (!takes.length) signals.push(`${a.id} has no kinds of job, so few or no jobs reach it. Suggest them (kind edit).`)
    if (a.state === 'active' && ago(a.created_at) >= QUIET_DAYS && !own.length) signals.push(`${a.id} has had no job since it started ${ago(a.created_at)} days ago. Widen it, pause it or remove it.`)
    else if (a.state === 'active' && last && ago(last) >= QUIET_DAYS) signals.push(`Nothing has moved on ${a.id}'s jobs for ${ago(last)} days.`)
    if (a.state === 'paused' && ago(a.updated_at) >= QUIET_DAYS) signals.push(`${a.id} has been paused for ${ago(a.updated_at)} days. Ask whether that work is coming back.`)
    return { id: a.id, name: a.name, shown_as: a.team_name, colour: COLOUR_NAMES[a.tone], state: a.state, purpose: a.purpose, kinds: takes.map(nameOf), ...(words.length ? { only_with_words: words } : {}), jobs: countOf(own), last_moved: last, since: a.created_at }
  })
  for (const a of roster) for (const b of roster) {
    const mine = work.get(a.id)?.profiles ?? [], theirs = work.get(b.id)?.profiles ?? []
    if (a.id < b.id && mine.length && String([...mine].sort()) === String([...theirs].sort()) && !(work.get(a.id).sector_keywords?.length || work.get(b.id).sector_keywords?.length)) signals.push(`${a.id} and ${b.id} take the same kinds of job. Merge them, or give one of them words.`)
  }
  const covered = new Set([...work.values()].flatMap((w) => w?.profiles ?? []))
  const held = jobs.filter((j) => isOpen(j) && agentName(j.agent) === 'hax')
  const uncovered = kinds.filter((k) => !covered.has(k.id)).map((k) => ({ kind: k.id, name: k.name, open_jobs: held.filter((j) => j.profile === k.id).length }))
  for (const k of uncovered) if (k.open_jobs >= ENOUGH_JOBS) signals.push(`${k.open_jobs} open jobs are ${k.name}, which no agent takes.`)
  const lost = jobs.filter((j) => isOpen(j) && agentName(j.agent) !== 'hax' && !roster.some((a) => a.id === agentName(j.agent)))
  if (all.length && lost.length) signals.push(`${lost.length} open jobs belong to an agent that has left: ${lost.slice(0, 5).map((j) => j.app_id).join(', ')}. Give them to someone with team_handover.`)
  const proposals = readProposals(root).proposals
  return {
    team, you_hold: countOf(jobs.filter((j) => agentName(j.agent) === 'hax')), kinds_no_agent_takes: uncovered, signals,
    waiting_for_an_answer: proposals.filter((p) => p.state === 'proposed').map((p) => ({ id: p.id, kind: p.kind, summary: p.summary, since: p.proposed_at })),
    past_answers: proposals.filter((p) => p.state !== 'proposed').slice(-12).map((p) => ({ kind: p.kind, summary: p.summary, answer: p.state === 'accepted' ? 'yes' : 'no', on: String(p.decided_at).slice(0, 10), ...(noWords(p) ? { they_said: noWords(p) } : {}) })),
    room_for: Math.max(0, MOST_AGENTS - roster.length), free_colours: TONES.filter((t) => !roster.some((a) => a.tone === t)).map((t) => ({ tone: t, name: COLOUR_NAMES[t] })),
    rules: TEAM_RULES,
  }
}
