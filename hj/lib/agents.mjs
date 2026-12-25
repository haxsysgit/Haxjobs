// Plan 042 S2: named agents, areas and Hax's team proposals.
//
// A named agent is a saved record: name, purpose, instructions, area, notes, state and owned jobs.
// Only Hax makes agents (owner, 23 December): it proposes and the person says yes or no. The person can edit,
// pause or remove an agent they already have. Every change goes into the agent's own history and into one
// append-only team change log with who did it and why.
//
// `kinds` are the kinds of job it takes (ids from campaign/profiles.json) and `words` narrow them to jobs whose title
// or employer has one of those words. They decide which new jobs reach it (jobteam.mjs teamTracks). `based_on` is what
// Hax looked at before suggesting it. The rules for when an agent may be suggested are in team-life.mjs.
//
// An agent's `id` and `name` are what the team uses inside. Its `team_name` is the short plain alias the
// person sees on screen: Hax chooses it from the role when it proposes the agent.
//
// Files live under the person folder, named by its manifest (paths(root).root):
//   campaign/agents/agents.json      the roster of saved agents (schema hax.agents/1)
//   campaign/agents/proposals.json   proposals from Hax, waiting or decided (schema hax.agents/1)
//   campaign/agents/changes.jsonl    the plain team change log, one JSON line per change
//
// owned_jobs is a usable list on each record; the lead keeps the job ledger as the authority for
// a job's state. This module simply refuses to let two agents own the same job at once.
// Reads never write. Writes take one lock for the whole folder and write whole files by rename.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths, assertWritableRoot } from './root.mjs'
import { withLock } from './lock.mjs'
import { COLOUR_NAMES, FACES, TONES, faceFor } from './agent-looks.mjs'

export const AGENTS_SCHEMA = 'hax.agents/1'
export const AGENTS_DIR = 'campaign/agents'
export const AGENTS_FILE = `${AGENTS_DIR}/agents.json`
export const PROPOSALS_FILE = `${AGENTS_DIR}/proposals.json`
export const CHANGES_FILE = `${AGENTS_DIR}/changes.jsonl`
export const AGENT_STATES = Object.freeze(['active', 'paused', 'removed'])
export const PROPOSAL_KINDS = Object.freeze(['team', 'add', 'edit', 'pause', 'resume', 'remove', 'merge', 'replace'])
export const CHANGE_KINDS = Object.freeze(['add', 'edit', 'pause', 'resume', 'remove', 'merge', 'replace'])
export const PROPOSAL_STATES = Object.freeze(['proposed', 'accepted', 'rejected'])

const AGENT_ID = /^[a-z][a-z0-9-]{0,39}$/
const PROPOSAL_ID = /^[a-z0-9][a-z0-9-]{0,59}$/
const JOB_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/
const ACTOR = /^[a-z][a-z0-9-]*(?::[a-z0-9-]+)?$/

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanText = (v) => (typeof v === 'string'
  ? v.replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/[ \t]+$/, '')).join('\n').trim()
  : '')
// Older track text may carry long dashes; save them as plain punctuation.
const cleanDash = (v) => String(v ?? '').replace(/\s*\u2014\s*/g, ' - ').replace(/\u2013/g, '-')

const iso = (now) => {
  const d = now instanceof Date ? now : new Date(now)
  if (Number.isNaN(d.getTime())) throw new Error('agents: the time given is not a valid date')
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z')
}
const day = (now) => iso(now).slice(0, 10)

function timeOf(value, where = 'a time') {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return iso(value)
  if (typeof value !== 'string' || !value.trim() || Number.isNaN(Date.parse(value))) {
    throw new Error(`agents: ${where} needs a valid date and time`)
  }
  return value.trim()
}

function actorOf(value, fallback, label = 'who') {
  const who = clean(value) || fallback
  if (!ACTOR.test(who) || who.length > 60) {
    throw new Error(`agents: ${label} must be "person", "hax" or "agent:<agent id>", got ${JSON.stringify(value ?? '')}`)
  }
  return who
}

function personOnly(by, action) {
  const actor = actorOf(by, 'person')
  if (actor !== 'person') throw new Error(`agents: only the person can ${action}; Hax proposes and the person decides`)
  return actor
}

function haxProposer(by) {
  const actor = actorOf(by, 'hax')
  if (actor !== 'hax') throw new Error('agents: only Hax makes a proposal; the person accepts, rejects or changes the team directly')
  return actor
}

function reasonWhy(why, fallback, where) {
  const text = clean(why)
  if (!text) {
    if (fallback !== undefined && fallback !== null) return clean(fallback)
    throw new Error(`agents: a reason is needed for ${where}`)
  }
  if (text.length > 600) throw new Error(`agents: the reason for ${where} is too long (at most 600 characters)`)
  return text
}

function agentIdOf(value) {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!AGENT_ID.test(id) || id.endsWith('-')) {
    throw new Error(`agents: ${JSON.stringify(value ?? '')} is not an agent id (use a lower-case word with hyphens, for example ai-software)`)
  }
  return id
}

function proposalIdOf(value) {
  const id = typeof value === 'string' ? value.trim() : ''
  if (!PROPOSAL_ID.test(id) || id.endsWith('-')) {
    throw new Error(`agents: ${JSON.stringify(value ?? '')} is not a proposal id (use lower-case letters, digits and hyphens)`)
  }
  return id
}

function nameOf(value, where) {
  const name = clean(value)
  if (!name) throw new Error(`agents: ${where} needs a name`)
  if (name.length > 80) throw new Error(`agents: the name for ${where} is too long (at most 80 characters)`)
  return name
}

/** What the team calls the agent: a short word or two. Empty when none was chosen. */
function teamNameOf(value, where) {
  const name = clean(value)
  if (name.length > 24) throw new Error(`agents: the team name for ${where} is too long (at most 24 characters)`)
  if (name.toLowerCase() === 'hax') throw new Error('agents: Hax is already called Hax; choose another team name')
  return name
}

const teamNameGiven = (value, where) => (clean(value) ? { team_name: teamNameOf(value, where) } : {})

/** A colour says which agent you are looking at, so two on the team never share one. */
function colourFree(agents, tone, aid) {
  const holder = tone && agents.find((a) => a.id !== aid && a.state !== 'removed' && a.tone === tone)
  if (holder) throw new Error(`agents: ${COLOUR_NAMES[tone]} is already ${holder.team_name || holder.name}'s colour; choose another`)
}

/** The face and colour, when one was chosen. Each must be one the app can draw. */
function faceGiven(raw, where) {
  const out = {}
  for (const [key, known] of [['look', FACES], ['tone', TONES]]) {
    const value = clean(raw?.[key])
    if (!value) continue
    if (!known.includes(value)) throw new Error(`agents: the ${key} of ${where} must be one of ${known.join(', ')}, got ${JSON.stringify(value)}`)
    out[key] = value
  }
  return out
}

const KIND_ID = /^[a-z][a-z0-9-]{0,39}$/
const listGiven = (raw, key, where, check) => {
  if (raw?.[key] === undefined || raw[key] === null) return {}
  if (!Array.isArray(raw[key]) || raw[key].length > 40) throw new Error(`agents: the ${key} of ${where} must be a list of at most 40`)
  return { [key]: [...new Set(raw[key].map(check))] }
}

/** Which jobs reach it: kinds of job, narrowed by words when it shares a kind with another agent. */
const jobsGiven = (raw, where) => ({
  ...listGiven(raw, 'kinds', where, (v) => { const k = clean(v); if (!KIND_ID.test(k)) throw new Error(`agents: ${JSON.stringify(v)} is not a kind of job for ${where}`); return k }),
  ...listGiven(raw, 'words', where, (v) => { const w = clean(v).toLowerCase(); if (w.length < 3 || w.length > 60) throw new Error(`agents: each of the words of ${where} needs 3 to 60 characters`); return w }),
})

/** What Hax looked at: a reference and what it says. */
const basisGiven = (raw, where) => listGiven(raw, 'based_on', where, (v) => {
  const ref = clean(v?.ref), says = clean(v?.says)
  if (!ref || !says || says.length > 300) throw new Error(`agents: each thing ${where} is based on needs a ref and what it says (at most 300 characters)`)
  return { ref, says }
})

function teamNameFree(agents, name, id) {
  const same = name && agents.find((a) => a.id !== id && a.state !== 'removed' && clean(a.team_name).toLowerCase() === name.toLowerCase())
  if (same) throw new Error(`agents: ${name} is already on the team; choose another team name`)
}

function purposeOf(value, where) {
  if (typeof value !== 'string' || /[\r\n]/.test(value.trim())) {
    throw new Error(`agents: ${where} needs a purpose as one plain sentence with no line breaks`)
  }
  const purpose = clean(value)
  if (!purpose) throw new Error(`agents: ${where} needs a purpose as one plain sentence`)
  if (purpose.length > 240) throw new Error(`agents: the purpose for ${where} is too long (one plain sentence, at most 240 characters)`)
  return purpose
}

function instructionsOf(value, where) {
  const text = cleanText(value)
  if (!text) throw new Error(`agents: ${where} needs instructions`)
  if (text.length > 12000) throw new Error(`agents: the instructions for ${where} are too long (at most 12000 characters)`)
  return text
}

function areaOf(value, where) {
  if (typeof value !== 'string' || /[\r\n]/.test(value.trim())) {
    throw new Error(`agents: ${where} needs an area on one line (a short label or plain text saying what it owns)`)
  }
  const area = clean(value)
  if (!area) throw new Error(`agents: ${where} needs an area (a short label or plain text saying what it owns)`)
  if (area.length > 240) throw new Error(`agents: the area for ${where} is too long (at most 240 characters)`)
  return area
}

function reasonOf(value, where) {
  if (typeof value !== 'string' || /[\r\n]/.test(value.trim())) {
    throw new Error(`agents: ${where} needs a plain reason on one line`)
  }
  const reason = clean(value)
  if (!reason) throw new Error(`agents: ${where} needs a plain reason`)
  if (reason.length > 1000) throw new Error(`agents: the reason for ${where} is too long (at most 1000 characters)`)
  return reason
}

function summaryOf(value) {
  const summary = clean(value)
  if (!summary) throw new Error('agents: a proposal needs a short summary')
  if (summary.length > 300) throw new Error('agents: the proposal summary is too long (at most 300 characters)')
  return summary
}

function stateOf(value, fallback) {
  const state = clean(value ?? fallback)
  if (!AGENT_STATES.includes(state)) {
    throw new Error(`agents: state must be active, paused or removed, got ${JSON.stringify(value ?? '')}`)
  }
  return state
}

function jobIdOf(value) {
  const job = typeof value === 'string' ? value.trim() : ''
  if (!JOB_ID.test(job)) {
    throw new Error(`agents: ${JSON.stringify(value ?? '')} is not a job id (plain letters, digits, dots, dashes and underscores, no spaces)`)
  }
  return job
}

function normaliseJobs(raw, where) {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new Error(`agents: the owned jobs for ${where} must be a list of job ids`)
  const out = []
  for (const value of raw) {
    const job = jobIdOf(value)
    if (out.includes(job)) throw new Error(`agents: the owned jobs for ${where} list ${job} twice`)
    out.push(job)
  }
  return out
}

/** The last day a note counts, or nothing when it stands until another says otherwise. */
function untilOf(value, where) {
  if (value === undefined || value === null || value === '') return {}
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) throw new Error(`agents: the last day of ${where} must be a real day as YYYY-MM-DD`)
  return { until: value }
}

/** Notes that still count on this day. */
export const notesNow = (notes, now = new Date()) => (Array.isArray(notes) ? notes : []).filter((n) => !n.until || n.until >= day(now))

function noteInput(raw, { at: fallbackAt, who: fallbackWho, where }) {
  if (typeof raw === 'string') {
    const text = cleanDash(clean(raw))
    if (!text) throw new Error(`agents: ${where} needs some text`)
    if (text.length > 1000) throw new Error(`agents: ${where} is too long (at most 1000 characters)`)
    return { at: fallbackAt, who: fallbackWho, text }
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`agents: ${where} must be a note with text (and optional at and who)`)
  }
  const at = raw.at === undefined ? fallbackAt : timeOf(raw.at, where)
  const who = raw.who === undefined ? fallbackWho : actorOf(raw.who, fallbackWho, `the who of ${where}`)
  const text = cleanDash(clean(raw.text))
  if (!text) throw new Error(`agents: ${where} needs some text`)
  if (text.length > 1000) throw new Error(`agents: ${where} is too long (at most 1000 characters)`)
  return { at, who, text, ...untilOf(raw.until, where) }
}

function inputNotes(raw, { at, who, where }) {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) throw new Error(`agents: ${where} must be a list of notes`)
  return raw.map((note, i) => noteInput(note, { at, who, where: `note ${i + 1} in ${where}` }))
}

function savedNote(raw, where) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`agents: ${where} must be a note with at, who and text`)
  }
  const at = timeOf(raw.at, where)
  const who = actorOf(raw.who, undefined, `the who of ${where}`)
  const text = cleanDash(clean(raw.text))
  if (!text) throw new Error(`agents: ${where} has no text`)
  if (text.length > 1000) throw new Error(`agents: ${where} is too long (at most 1000 characters)`)
  return { at, who, text, ...untilOf(raw.until, where) }
}

function savedHistory(raw, where) {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) throw new Error(`agents: the history of ${where} is not a list`)
  return raw.map((entry, i) => {
    const label = `history entry ${i + 1} of ${where}`
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`agents: ${label} is not an object`)
    const out = { ...entry }
    out.at = timeOf(entry.at, label)
    out.who = actorOf(entry.who, undefined, `the who of ${label}`)
    out.change = clean(entry.change)
    if (!out.change) throw new Error(`agents: ${label} needs a change label`)
    out.why = clean(entry.why)
    if (!out.why) throw new Error(`agents: ${label} needs a reason`)
    return out
  })
}

function checkSavedAgent(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`agents: saved agent ${index + 1} is not an object`)
  const id = agentIdOf(raw.id)
  const where = `saved agent ${id}`
  if (!Array.isArray(raw.notes ?? [])) throw new Error(`agents: the notes of ${where} are not a list`)
  const notes = (raw.notes ?? []).map((note, i) => savedNote(note, `note ${i + 1} of ${where}`))
  return {
    id,
    name: nameOf(raw.name, where),
    ...teamNameGiven(raw.team_name, where),
    ...faceGiven(raw, where),
    ...jobsGiven(raw, where),
    ...basisGiven(raw, where),
    purpose: purposeOf(raw.purpose, where),
    instructions: instructionsOf(raw.instructions, where),
    area: areaOf(raw.area, where),
    notes,
    state: stateOf(raw.state, undefined),
    owned_jobs: normaliseJobs(raw.owned_jobs, where),
    created_at: timeOf(raw.created_at, `the created time of ${where}`),
    updated_at: timeOf(raw.updated_at, `the updated time of ${where}`),
    history: savedHistory(raw.history, where),
  }
}

function checkSavedProposal(raw, index) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`agents: saved proposal ${index + 1} is not an object`)
  const id = proposalIdOf(raw.id)
  const where = `saved proposal ${id}`
  if (!PROPOSAL_KINDS.includes(raw.kind)) throw new Error(`agents: ${where} has an unknown kind ${JSON.stringify(raw.kind)}`)
  if (!PROPOSAL_STATES.includes(raw.state)) throw new Error(`agents: ${where} has an unknown state ${JSON.stringify(raw.state)}`)
  const summary = summaryOf(raw.summary)
  const proposed_by = actorOf(raw.proposed_by, undefined, `the proposed_by of ${where}`)
  const proposed_at = timeOf(raw.proposed_at, `the proposed_at of ${where}`)
  if (!Array.isArray(raw.agents)) throw new Error(`agents: ${where} has no agents list`)
  const agents = raw.agents.map((entry, i) => {
    const label = `agent ${i + 1} in ${where}`
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) throw new Error(`agents: ${label} is not an object`)
    agentIdOf(entry.id)
    if (raw.kind === 'merge') agentIdOf(entry.into)
    if (raw.kind === 'replace') {
      if (!entry.with || typeof entry.with !== 'object' || Array.isArray(entry.with)) {
        throw new Error(`agents: ${label} needs a replacement record with id, name, purpose, instructions and area`)
      }
      agentIdOf(entry.with.id)
    }
    return { ...entry }
  })
  return { ...raw, id, summary, proposed_by, proposed_at, agents }
}

// Paths always sit under the person folder named by the manifest.
const rootOf = (root) => paths(root).root
const agentsPath = (root) => join(rootOf(root), AGENTS_FILE)
const proposalsPath = (root) => join(rootOf(root), PROPOSALS_FILE)
const changesPath = (root) => join(rootOf(root), CHANGES_FILE)

function readJsonFile(file, label) {
  let text
  try { text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '') } catch (err) {
    throw new Error(`agents: cannot read ${label}: ${err.message}`)
  }
  try { return JSON.parse(text) } catch (err) {
    throw new Error(`agents: ${label} is not valid JSON: ${err.message}`)
  }
}

function writeJsonAtomic(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(value, null, 2) + '\n')
  renameSync(temp, file)
}

function appendChange(root, entry) {
  const file = changesPath(root)
  appendFileSync(file, JSON.stringify(entry) + '\n')
}

// One lock for the whole team folder, so the roster, proposals and change log always agree.
function withTeamLock(root, fn) {
  const base = rootOf(root)
  assertWritableRoot(base, 'a team change')
  const dir = join(base, AGENTS_DIR)
  mkdirSync(dir, { recursive: true })
  return withLock(join(dir, 'team'), fn)
}

// ----- reading -----

/** The saved roster. An absent file is a valid roster with no agents: Hax alone. */
export function readRoster(root) {
  const file = agentsPath(root)
  if (!existsSync(file)) return { schema: AGENTS_SCHEMA, updated_at: null, agents: [] }
  const doc = readJsonFile(file, 'the agent roster')
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('agents: the saved roster is not a JSON object')
  if (doc.schema !== AGENTS_SCHEMA) {
    throw new Error(`agents: the saved roster has schema ${JSON.stringify(doc.schema)}; expected "${AGENTS_SCHEMA}"`)
  }
  if (!Array.isArray(doc.agents)) throw new Error('agents: the saved roster has no agents list')
  const agents = doc.agents.map((raw, i) => checkSavedAgent(raw, i))
  const ids = new Set()
  const owners = new Map()
  for (const agent of agents) {
    if (ids.has(agent.id)) throw new Error(`agents: the saved roster lists agent ${agent.id} twice`)
    ids.add(agent.id)
    for (const job of agent.owned_jobs) {
      if (owners.has(job)) throw new Error(`agents: job ${job} is owned by both ${owners.get(job)} and ${agent.id} in the saved roster`)
      owners.set(job, agent.id)
    }
  }
  const updated_at = doc.updated_at === undefined || doc.updated_at === null ? null : timeOf(doc.updated_at, 'the roster updated time')
  return { schema: AGENTS_SCHEMA, updated_at, agents }
}

/** Every saved agent, or only those in one state. */
export function listAgents(root, { state } = {}) {
  const agents = readRoster(root).agents
  if (state === undefined) return agents
  const wanted = stateOf(state)
  return agents.filter((agent) => agent.state === wanted)
}

/** One saved agent by id, or null when there is no such agent. */
export function getAgent(root, id) {
  const aid = agentIdOf(id)
  return readRoster(root).agents.find((agent) => agent.id === aid) ?? null
}

/** Saved proposals, oldest first, waiting and decided. */
export function readProposals(root, { state } = {}) {
  const file = proposalsPath(root)
  if (!existsSync(file)) return { schema: AGENTS_SCHEMA, updated_at: null, proposals: [] }
  const doc = readJsonFile(file, 'the team proposals')
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('agents: the saved proposals file is not a JSON object')
  if (doc.schema !== AGENTS_SCHEMA) {
    throw new Error(`agents: the saved proposals have schema ${JSON.stringify(doc.schema)}; expected "${AGENTS_SCHEMA}"`)
  }
  if (!Array.isArray(doc.proposals)) throw new Error('agents: the saved proposals file has no proposals list')
  const proposals = doc.proposals.map((raw, i) => checkSavedProposal(raw, i))
  const ids = new Set()
  for (const proposal of proposals) {
    if (ids.has(proposal.id)) throw new Error(`agents: the saved proposals list ${proposal.id} twice`)
    ids.add(proposal.id)
  }
  const updated_at = doc.updated_at === undefined || doc.updated_at === null ? null : timeOf(doc.updated_at, 'the proposals updated time')
  const wanted = state === undefined ? null : stateOfProposal(state)
  return { schema: AGENTS_SCHEMA, updated_at, proposals: wanted ? proposals.filter((p) => p.state === wanted) : proposals }
}

function stateOfProposal(value) {
  const state = clean(value)
  if (!PROPOSAL_STATES.includes(state)) {
    throw new Error(`agents: a proposal state must be proposed, accepted or rejected, got ${JSON.stringify(value ?? '')}`)
  }
  return state
}

/** One proposal by id, or null. */
export function getProposal(root, id) {
  const pid = proposalIdOf(id)
  return readProposals(root).proposals.find((proposal) => proposal.id === pid) ?? null
}

/** The whole team change log, oldest first. Append-only: this only reads. */
export function readChangeLog(root) {
  const file = changesPath(root)
  if (!existsSync(file)) return []
  const text = readFileSync(file, 'utf8')
  const out = []
  let n = 0
  for (const line of text.split('\n')) {
    n++
    if (!line.trim()) continue
    let entry
    try { entry = JSON.parse(line) } catch {
      throw new Error(`agents: line ${n} of the team change log is not valid JSON`)
    }
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`agents: line ${n} of the team change log is not an object`)
    }
    for (const key of ['at', 'who', 'action', 'why']) {
      if (typeof entry[key] !== 'string' || !entry[key].trim()) {
        throw new Error(`agents: line ${n} of the team change log has no ${key}`)
      }
    }
    out.push(entry)
  }
  return out
}

// ----- proposal validation -----

function suggestionShape(kind, raw, index) {
  const where = `suggested agent ${index + 1}`
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`agents: ${where} is not an object`)
  const id = agentIdOf(raw.id)
  const label = `agent ${id}`
  const reason = reasonOf(raw.reason, label)
  switch (kind) {
    case 'team':
    case 'add':
      return {
        id,
        name: nameOf(raw.name, label),
        ...teamNameGiven(raw.team_name, label),
        ...faceGiven(raw, label),
        ...jobsGiven(raw, label),
        ...basisGiven(raw, label),
        ...(clean(raw.changed) ? { changed: reasonOf(raw.changed, label) } : {}),
        purpose: purposeOf(raw.purpose, label),
        instructions: instructionsOf(raw.instructions, label),
        area: areaOf(raw.area, label),
        reason,
      }
    case 'edit': {
      const entry = { id, reason }
      if (raw.name !== undefined) entry.name = nameOf(raw.name, label)
      Object.assign(entry, teamNameGiven(raw.team_name, label), faceGiven(raw, label), jobsGiven(raw, label))
      if (raw.purpose !== undefined) entry.purpose = purposeOf(raw.purpose, label)
      if (raw.instructions !== undefined) entry.instructions = instructionsOf(raw.instructions, label)
      if (raw.area !== undefined) entry.area = areaOf(raw.area, label)
      if (Object.keys(entry).length === 2) {
        throw new Error(`agents: the suggested change to ${id} changes nothing; give a name, team name, colour, kinds of job, words, purpose, instructions or area`)
      }
      return entry
    }
    case 'pause':
    case 'resume':
    case 'remove':
      return { id, reason }
    case 'merge': {
      const into = agentIdOf(raw.into)
      if (into === id) throw new Error(`agents: ${id} cannot be merged into itself`)
      return { id, into, reason }
    }
    case 'replace': {
      if (!raw.with || typeof raw.with !== 'object' || Array.isArray(raw.with)) {
        throw new Error(`agents: the suggested replacement for ${id} needs a "with" record (id, name, purpose, instructions, area)`)
      }
      const newId = agentIdOf(raw.with.id)
      if (newId === id) throw new Error(`agents: the replacement for ${id} has the same id; edit the agent instead of replacing it`)
      const target = `the replacement for ${id}`
      return {
        id,
        reason,
        with: {
          id: newId,
          name: nameOf(raw.with.name, target),
          ...teamNameGiven(raw.with.team_name, target),
          ...faceGiven(raw.with, target),
          ...jobsGiven(raw.with, target),
          ...basisGiven(raw.with, target),
          purpose: purposeOf(raw.with.purpose, target),
          instructions: instructionsOf(raw.with.instructions, target),
          area: areaOf(raw.with.area, target),
        },
      }
    }
    default:
      throw new Error(`agents: kind must be one of ${PROPOSAL_KINDS.join(', ')}, got ${JSON.stringify(kind)}`)
  }
}

function checkAgainstRoster(kind, entries, roster) {
  const byId = new Map(roster.agents.map((agent) => [agent.id, agent]))
  const seen = new Set()
  const newIds = new Set()
  for (const entry of entries) {
    if (seen.has(entry.id)) throw new Error(`agents: the proposal lists agent ${entry.id} more than once`)
    seen.add(entry.id)
    switch (kind) {
      case 'team':
      case 'add':
        if (byId.has(entry.id)) throw new Error(`agents: agent ${entry.id} already exists; edit it or choose a new id`)
        break
      case 'edit': {
        const agent = byId.get(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed; bring it back before editing it`)
        break
      }
      case 'pause': {
        const agent = byId.get(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed`)
        if (agent.state === 'paused') throw new Error(`agents: agent ${entry.id} is paused already`)
        break
      }
      case 'resume': {
        const agent = byId.get(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (agent.state === 'active') throw new Error(`agents: agent ${entry.id} is working already`)
        teamNameFree(roster.agents, agent.team_name, agent.id)
        break
      }
      case 'remove': {
        const agent = byId.get(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed already`)
        break
      }
      case 'merge': {
        const agent = byId.get(entry.id)
        const target = byId.get(entry.into)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (!target) throw new Error(`agents: merge target ${entry.into} is not in the team`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed`)
        if (target.state === 'removed') throw new Error(`agents: merge target ${entry.into} is removed`)
        break
      }
      case 'replace': {
        const agent = byId.get(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed`)
        if (byId.has(entry.with.id)) throw new Error(`agents: agent ${entry.with.id} already exists; pick a new id for the replacement`)
        if (newIds.has(entry.with.id)) throw new Error(`agents: the proposal creates agent ${entry.with.id} more than once`)
        newIds.add(entry.with.id)
        break
      }
    }
  }
  if (kind === 'merge') {
    const sources = new Set(entries.map((entry) => entry.id))
    for (const entry of entries) {
      if (sources.has(entry.into)) throw new Error(`agents: ${entry.into} cannot be both a merge target and merged away in the same proposal`)
    }
  }
}

// ----- proposals -----

const newAgents = (kind, entries) => (kind === 'team' || kind === 'add' ? entries : kind === 'replace' ? entries.map((entry) => entry.with) : [])

/** Every new agent in a proposal needs its alias, and no two on the team may share one. */
function checkNames(kind, entries, roster) {
  const leaving = new Set(kind === 'replace' ? entries.map((entry) => entry.id) : [])
  const staying = roster.agents.filter((agent) => !leaving.has(agent.id))
  const chosen = []
  for (const agent of newAgents(kind, entries)) {
    if (!agent.team_name) {
      throw new Error(`agents: agent ${agent.id} needs a team_name, the short plain name the person will see, taken from its role (for example Software, or Office IT)`)
    }
    teamNameFree([...staying, ...chosen], agent.team_name, agent.id)
    chosen.push({ ...agent, state: 'active' })
  }
  if (kind === 'edit') for (const entry of entries) {
    if (entry.team_name) teamNameFree(staying, entry.team_name, entry.id)
    colourFree(staying, entry.tone, entry.id)
  }
}

function makeProposal(root, { kind, agents, summary, id, by, now, model = null }) {
  const at = iso(now)
  const actor = haxProposer(by)
  const cleanSummary = summaryOf(summary)
  if (!Array.isArray(agents)) throw new Error('agents: the proposal needs a list of suggested agents')
  if (kind !== 'team' && agents.length === 0) throw new Error(`agents: a ${kind} proposal needs at least one agent`)
  const entries = agents.map((raw, i) => suggestionShape(kind, raw, i))
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    checkAgainstRoster(kind, entries, roster)
    checkNames(kind, entries, roster)
    const settled = [...roster.agents]
    for (const agent of newAgents(kind, entries)) {
      Object.assign(agent, faceFor(agent, settled))
      settled.push({ ...agent, created_at: '9999' })
    }
    const doc = readProposals(root)
    const waiting = new Set(doc.proposals.filter((p) => p.state === 'proposed').flatMap((p) => newAgents(p.kind, p.agents).map((a) => a.id)))
    const again = newAgents(kind, entries).find((a) => waiting.has(a.id))
    if (again) throw new Error(`agents: agent ${again.id} is already suggested and waiting for the person's answer`)
    let pid
    if (id === undefined || id === null || id === '') {
      const base = `${kind}-${day(now)}`
      pid = base
      let n = 2
      while (doc.proposals.some((p) => p.id === pid)) { pid = `${base}-${n}`; n++ }
    } else {
      pid = proposalIdOf(id)
      if (doc.proposals.some((p) => p.id === pid)) throw new Error(`agents: proposal ${pid} already exists; use a new id`)
    }
    const proposal = {
      id: pid,
      kind,
      summary: cleanSummary,
      proposed_by: actor,
      ...(clean(model) ? { model: clean(model) } : {}),
      proposed_at: at,
      state: 'proposed',
      agents: entries,
    }
    writeJsonAtomic(proposalsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, proposals: [...doc.proposals, proposal] })
    appendChange(root, {
      at, who: actor, action: 'proposal_made', proposal_id: pid, kind, summary: cleanSummary,
      agent_ids: entries.map((entry) => entry.id), why: cleanSummary,
    })
    return {
      said: `Proposed the ${kind} change "${cleanSummary}"; nothing changes until the person accepts it`,
      proposal, file: PROPOSALS_FILE,
    }
  })
}

/** Hax proposes a whole team. The roster does not change until the person accepts. */
export function proposeTeam(root, { agents = [], summary, id, by = 'hax', now = new Date(), model } = {}) {
  return makeProposal(root, { kind: 'team', agents, summary, id, by, now, model })
}

/** Hax proposes one change to the team: add, edit, pause, resume, remove, merge or replace. */
export function proposeChange(root, { kind, agents, summary, id, by = 'hax', now = new Date(), model } = {}) {
  if (kind === 'team') throw new Error('agents: use proposeTeam for a whole team proposal')
  if (!CHANGE_KINDS.includes(kind)) {
    throw new Error(`agents: kind must be one of ${CHANGE_KINDS.join(', ')}, got ${JSON.stringify(kind)}`)
  }
  return makeProposal(root, { kind, agents, summary, id, by, now, model })
}

const sameValue = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')

function createRecord(entry, { at, by, why, proposalId, agents, extra = {} }) {
  teamNameFree(agents, entry.team_name, entry.id)
  return {
    id: entry.id,
    name: entry.name,
    ...teamNameGiven(entry.team_name, entry.id),
    ...faceFor(entry, agents),
    ...jobsGiven(entry, entry.id),
    ...basisGiven(entry, entry.id),
    purpose: entry.purpose,
    instructions: entry.instructions,
    area: entry.area,
    notes: extra.notes ?? [],
    state: 'active',
    owned_jobs: extra.owned_jobs ?? [],
    created_at: at,
    updated_at: at,
    history: [{
      at, who: by, change: 'created', why,
      ...(entry.reason ? { reason: entry.reason } : {}),
      ...(proposalId ? { proposal_id: proposalId } : {}),
      ...(extra.history ?? {}),
    }],
  }
}

// Makes the change a proposal describes on a copy of the roster. Throws before anything is written
// when the roster no longer allows the change.
function applyProposal(roster, proposal, { at, by, why }) {
  const { kind, id: pid, agents: entries } = proposal
  const agents = roster.agents.map((agent) => structuredClone(agent))
  const find = (id) => agents.find((agent) => agent.id === id)
  const logs = []
  const changedIds = []
  const touch = (id) => { if (!changedIds.includes(id)) changedIds.push(id) }
  const logEntry = (action, agentId, extra = {}) => ({ at, who: by, action, agent_id: agentId, why, proposal_id: pid, ...extra })
  const stamp = (agent, entry) => { agent.updated_at = at; agent.history.push(entry) }

  switch (kind) {
    case 'team':
    case 'add': {
      for (const entry of entries) {
        if (find(entry.id)) throw new Error(`agents: agent ${entry.id} already exists; the proposal cannot be accepted as it stands`)
        const record = createRecord(entry, { at, by, why, proposalId: pid, agents })
        agents.push(record)
        touch(record.id)
        logs.push(logEntry('agent_added', record.id, { name: record.name, reason: entry.reason }))
      }
      break
    }
    case 'edit': {
      for (const entry of entries) {
        const agent = find(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team; the proposal cannot be accepted as it stands`)
        const changes = []
        if (entry.team_name) teamNameFree(agents, entry.team_name, agent.id)
        colourFree(agents, entry.tone, agent.id)
        for (const field of ['name', 'team_name', 'look', 'tone', 'kinds', 'words', 'purpose', 'instructions', 'area']) {
          if (entry[field] !== undefined && !sameValue(entry[field], agent[field])) {
            changes.push({ field, from: agent[field], to: entry[field] })
            agent[field] = entry[field]
          }
        }
        if (!changes.length) throw new Error(`agents: the proposed edit to agent ${entry.id} would change nothing; edit or reject the proposal`)
        stamp(agent, { at, who: by, change: 'edited', why, reason: entry.reason, proposal_id: pid, changes })
        touch(agent.id)
        logs.push(logEntry('agent_edited', agent.id, { fields: changes.map((change) => change.field), reason: entry.reason }))
      }
      break
    }
    case 'resume': {
      for (const entry of entries) {
        const agent = find(entry.id)
        if (!agent || agent.state === 'active') throw new Error(`agents: agent ${entry.id} is ${agent ? 'working already' : 'not in the team'}; the proposal cannot be accepted as it stands`)
        const from = agent.state
        // Its colour may have gone to someone else while it was away.
        if (from === 'removed') Object.assign(agent, faceFor(agent, agents.filter((a) => a.id !== agent.id)))
        agent.state = 'active'
        stamp(agent, { at, who: by, change: 'state', from, to: 'active', why, reason: entry.reason, proposal_id: pid })
        touch(agent.id)
        logs.push(logEntry('agent_state', agent.id, { from, to: 'active', reason: entry.reason }))
      }
      break
    }
    case 'pause': {
      for (const entry of entries) {
        const agent = find(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team; the proposal cannot be accepted as it stands`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed; the proposal cannot be accepted as it stands`)
        if (agent.state === 'paused') throw new Error(`agents: agent ${entry.id} is paused already; the proposal cannot be accepted as it stands`)
        const from = agent.state
        agent.state = 'paused'
        stamp(agent, { at, who: by, change: 'state', from, to: 'paused', why, reason: entry.reason, proposal_id: pid })
        touch(agent.id)
        logs.push(logEntry('agent_state', agent.id, { from, to: 'paused', reason: entry.reason }))
      }
      break
    }
    case 'remove': {
      for (const entry of entries) {
        const agent = find(entry.id)
        if (!agent) throw new Error(`agents: agent ${entry.id} is not in the team; the proposal cannot be accepted as it stands`)
        if (agent.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed already; the proposal cannot be accepted as it stands`)
        const from = agent.state
        const released = [...agent.owned_jobs]
        agent.state = 'removed'
        agent.owned_jobs = []
        stamp(agent, {
          at, who: by, change: 'state', from, to: 'removed', why, reason: entry.reason, proposal_id: pid,
          ...(released.length ? { released_jobs: released } : {}),
        })
        touch(agent.id)
        logs.push(logEntry('agent_state', agent.id, { from, to: 'removed', reason: entry.reason, ...(released.length ? { released_jobs: released } : {}) }))
      }
      break
    }
    case 'merge': {
      for (const entry of entries) {
        const source = find(entry.id)
        const target = find(entry.into)
        if (!source) throw new Error(`agents: agent ${entry.id} is not in the team; the proposal cannot be accepted as it stands`)
        if (!target) throw new Error(`agents: merge target ${entry.into} is not in the team; the proposal cannot be accepted as it stands`)
        if (source.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed; the proposal cannot be accepted as it stands`)
        if (target.state === 'removed') throw new Error(`agents: merge target ${entry.into} is removed; the proposal cannot be accepted as it stands`)
        const movedJobs = source.owned_jobs.filter((job) => !target.owned_jobs.includes(job))
        const movedNotes = source.notes.length
        target.owned_jobs = [...target.owned_jobs, ...movedJobs]
        target.notes = [...target.notes, ...source.notes]
        stamp(target, {
          at, who: by, change: 'merged_from', from: source.id, why, reason: entry.reason, proposal_id: pid,
          moved_notes: movedNotes, moved_jobs: movedJobs,
        })
        const from = source.state
        source.notes = []
        source.owned_jobs = []
        source.state = 'removed'
        stamp(source, {
          at, who: by, change: 'merged_into', into: target.id, why, reason: entry.reason, proposal_id: pid,
          moved_notes: movedNotes, moved_jobs: movedJobs,
        })
        touch(source.id)
        touch(target.id)
        logs.push(logEntry('agent_merged', source.id, {
          into: target.id, from, reason: entry.reason, moved_notes: movedNotes, moved_jobs: movedJobs,
        }))
      }
      break
    }
    case 'replace': {
      for (const entry of entries) {
        const old = find(entry.id)
        if (!old) throw new Error(`agents: agent ${entry.id} is not in the team; the proposal cannot be accepted as it stands`)
        if (old.state === 'removed') throw new Error(`agents: agent ${entry.id} is removed; the proposal cannot be accepted as it stands`)
        if (find(entry.with.id)) throw new Error(`agents: agent ${entry.with.id} already exists; the proposal cannot be accepted as it stands`)
        const notes = old.notes
        const jobs = old.owned_jobs
        const from = old.state
        old.notes = []
        old.owned_jobs = []
        old.state = 'removed'
        stamp(old, {
          at, who: by, change: 'replaced_by', with: entry.with.id, why, reason: entry.reason, proposal_id: pid,
          moved_notes: notes.length, moved_jobs: jobs,
        })
        const record = createRecord({ ...entry.with, reason: entry.reason }, {
          at, by, why, proposalId: pid, agents,
          extra: { notes, owned_jobs: jobs, history: { replaces: old.id } },
        })
        agents.push(record)
        touch(old.id)
        touch(record.id)
        logs.push(logEntry('agent_replaced', old.id, {
          with: record.id, from, reason: entry.reason, moved_notes: notes.length, moved_jobs: jobs,
        }))
        logs.push(logEntry('agent_added', record.id, { name: record.name, replaces: old.id, reason: entry.reason }))
      }
      break
    }
    default:
      throw new Error(`agents: cannot apply a proposal of kind ${JSON.stringify(kind)}`)
  }
  return { agents, logs, changed: changedIds.map(find) }
}

/**
 * The part of a waiting proposal the person is answering. `only` names suggested agents in a proposal of new
 * agents; the others stay waiting under the same id.
 */
function answering(doc, pid, only, verb) {
  const proposal = doc.proposals.find((p) => p.id === pid)
  if (!proposal) throw new Error(`agents: no proposal called ${pid}`)
  if (proposal.state !== 'proposed') throw new Error(`agents: proposal ${pid} is ${proposal.state} already; only a waiting proposal can be ${verb}`)
  if (only === undefined || only === null) return { proposal, rest: null }
  if (proposal.kind !== 'team' && proposal.kind !== 'add') throw new Error(`agents: a ${proposal.kind} proposal is answered as a whole`)
  if (!Array.isArray(only) || !only.length) throw new Error('agents: say which suggested agents you are answering')
  const wanted = new Set(only.map(agentIdOf))
  for (const id of wanted) if (!proposal.agents.some((a) => a.id === id)) throw new Error(`agents: proposal ${pid} does not suggest ${id}`)
  const rest = proposal.agents.filter((a) => !wanted.has(a.id))
  if (!rest.length) return { proposal, rest: null }
  let n = 2, id = `${pid.slice(0, 52)}-part`
  while (doc.proposals.some((p) => p.id === id)) id = `${pid.slice(0, 52)}-part-${n++}`
  return { proposal: { ...proposal, id, part_of: pid, agents: proposal.agents.filter((a) => wanted.has(a.id)) }, rest: { ...proposal, agents: rest } }
}

/** The proposals file after an answer: the answered one decided, any rest still waiting where it was. */
const decidedList = (doc, pid, decided, rest) => doc.proposals.flatMap((p) => (p.id !== pid ? [p] : rest ? [decided, rest] : [decided]))

/** The person accepts a waiting proposal. This is the only path from a proposal into the roster. */
export function acceptProposal(root, { id, only, why, by = 'person', now = new Date() } = {}) {
  const at = iso(now)
  const pid = proposalIdOf(id)
  const actor = personOnly(by, 'accept a proposal')
  return withTeamLock(root, () => {
    const doc = readProposals(root)
    const { proposal, rest } = answering(doc, pid, only, 'accepted')
    const roster = readRoster(root)
    const entries = proposal.agents.map((raw, i) => suggestionShape(proposal.kind, raw, i))
    checkAgainstRoster(proposal.kind, entries, roster)
    const reason = reasonWhy(why, `Accepted the proposal: ${proposal.summary}`, `accepting proposal ${pid}`)
    const result = applyProposal(roster, { ...proposal, agents: entries }, { at, by: actor, why: reason })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents: result.agents })
    const decided = { ...proposal, state: 'accepted', decided_at: at, decided_by: actor, decision_why: reason }
    writeJsonAtomic(proposalsPath(root), {
      schema: AGENTS_SCHEMA, updated_at: at,
      proposals: decidedList(doc, pid, decided, rest),
    })
    const first = {
      at, who: actor, action: 'proposal_accepted', proposal_id: pid, kind: proposal.kind,
      summary: proposal.summary, agent_ids: result.changed.map((agent) => agent.id), why: reason,
    }
    for (const entry of [first, ...result.logs]) appendChange(root, entry)
    return {
      said: `Accepted the ${proposal.kind} proposal: ${proposal.summary}`,
      proposal: decided, agents: result.changed, roster: result.agents, file: AGENTS_FILE,
    }
  })
}

/** The person turns down a waiting proposal. The roster does not change. */
export function rejectProposal(root, { id, only, why, by = 'person', now = new Date() } = {}) {
  const at = iso(now)
  const pid = proposalIdOf(id)
  const actor = personOnly(by, 'reject a proposal')
  return withTeamLock(root, () => {
    const doc = readProposals(root)
    const { proposal, rest } = answering(doc, pid, only, 'rejected')
    const reason = reasonWhy(why, `Rejected the proposal: ${proposal.summary}`, `rejecting proposal ${pid}`)
    const decided = { ...proposal, state: 'rejected', decided_at: at, decided_by: actor, decision_why: reason }
    writeJsonAtomic(proposalsPath(root), {
      schema: AGENTS_SCHEMA, updated_at: at,
      proposals: decidedList(doc, pid, decided, rest),
    })
    appendChange(root, {
      at, who: actor, action: 'proposal_rejected', proposal_id: pid, kind: proposal.kind,
      summary: proposal.summary, why: reason,
    })
    return { said: `Turned down the proposal: ${proposal.summary}`, proposal: decided, file: PROPOSALS_FILE }
  })
}

// ----- direct changes by the person, notes and owned jobs -----

/**
 * Writes one agent record. Nothing a person, Hax or an agent can reach calls this: in the app, the tools and
 * the command line an agent is made only by accepting Hax's proposal. Kept for test fixtures and imports.
 */
export function addAgent(root, { id, name, team_name, purpose, instructions, area, notes = [], owned_jobs = [], state, why, by = 'person', now = new Date() } = {}) {
  const at = iso(now)
  const actor = personOnly(by, 'add an agent directly')
  const aid = agentIdOf(id)
  const where = `agent ${aid}`
  const reason = reasonWhy(why, undefined, `adding agent ${aid}`)
  const record = {
    id: aid,
    name: nameOf(name, where),
    ...teamNameGiven(team_name, where),
    purpose: purposeOf(purpose, where),
    instructions: instructionsOf(instructions, where),
    area: areaOf(area, where),
    notes: inputNotes(notes, { at, who: actor, where: `the notes for ${where}` }),
    state: stateOf(state, 'active'),
    owned_jobs: normaliseJobs(owned_jobs, where),
    created_at: at,
    updated_at: at,
    history: [{ at, who: actor, change: 'created', why: reason }],
  }
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    if (roster.agents.some((agent) => agent.id === aid)) throw new Error(`agents: agent ${aid} already exists`)
    teamNameFree(roster.agents, record.team_name, aid)
    Object.assign(record, faceFor(record, roster.agents))
    for (const job of record.owned_jobs) {
      const owner = roster.agents.find((agent) => agent.owned_jobs.includes(job))
      if (owner) throw new Error(`agents: job ${job} is already owned by agent ${owner.id}; release it there first`)
    }
    const agents = [...roster.agents, record]
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, { at, who: actor, action: 'agent_added', agent_id: aid, name: record.name, why: reason })
    return { said: `Added the ${record.name} agent`, agent: record, file: AGENTS_FILE }
  })
}

/** The person edits an agent's name, team name, purpose, instructions or area directly. */
export function editAgent(root, { id, name, team_name, look, tone, kinds, words, purpose, instructions, area, why, by = 'person', now = new Date() } = {}) {
  const at = iso(now)
  const actor = personOnly(by, 'edit an agent directly')
  const aid = agentIdOf(id)
  const where = `agent ${aid}`
  const given = {}
  if (name !== undefined) given.name = nameOf(name, where)
  if (team_name !== undefined) given.team_name = teamNameOf(team_name, where)
  Object.assign(given, faceGiven({ look, tone }, where), jobsGiven({ kinds, words }, where))
  if (purpose !== undefined) given.purpose = purposeOf(purpose, where)
  if (instructions !== undefined) given.instructions = instructionsOf(instructions, where)
  if (area !== undefined) given.area = areaOf(area, where)
  if (!Object.keys(given).length) throw new Error(`agents: nothing to change for agent ${aid}; give a name, purpose, instructions or area`)
  const reason = reasonWhy(why, undefined, `editing agent ${aid}`)
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    const agents = roster.agents.map((agent) => structuredClone(agent))
    const agent = agents.find((a) => a.id === aid)
    if (!agent) throw new Error(`agents: no agent called ${aid}`)
    if (agent.state === 'removed') throw new Error(`agents: agent ${aid} is removed; bring it back before editing it`)
    teamNameFree(agents, given.team_name, aid)
    colourFree(agents, given.tone, aid)
    const changes = []
    for (const [field, value] of Object.entries(given)) {
      if (!sameValue(agent[field], value)) {
        changes.push({ field, from: agent[field], to: value })
        // An empty short name takes it off: the agent is then shown by what it looks after.
        if (value === '') delete agent[field]
        else agent[field] = value
      }
    }
    if (!changes.length) throw new Error(`agents: that would change nothing for agent ${aid}`)
    agent.updated_at = at
    agent.history.push({ at, who: actor, change: 'edited', why: reason, changes })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, {
      at, who: actor, action: 'agent_edited', agent_id: aid,
      fields: changes.map((change) => change.field), why: reason,
    })
    return { said: `Updated the ${agent.name} agent`, agent, changed: changes.map((change) => change.field), file: AGENTS_FILE }
  })
}

/** The person sets an agent to active, paused or removed. Removing an agent releases its jobs. */
export function setAgentState(root, { id, state, why, by = 'person', now = new Date() } = {}) {
  const at = iso(now)
  const actor = personOnly(by, 'change an agent state directly')
  const aid = agentIdOf(id)
  const to = stateOf(state)
  const reason = reasonWhy(why, undefined, `changing the state of agent ${aid}`)
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    const agents = roster.agents.map((agent) => structuredClone(agent))
    const agent = agents.find((a) => a.id === aid)
    if (!agent) throw new Error(`agents: no agent called ${aid}`)
    if (agent.state === to) throw new Error(`agents: agent ${aid} is ${to} already`)
    const from = agent.state
    if (from === 'removed') {
      teamNameFree(agents, agent.team_name, aid)
      Object.assign(agent, faceFor(agent, agents.filter((a) => a.id !== aid)))
    }
    const released = to === 'removed' ? [...agent.owned_jobs] : []
    if (to === 'removed') agent.owned_jobs = []
    agent.state = to
    agent.updated_at = at
    agent.history.push({
      at, who: actor, change: 'state', from, to, why: reason,
      ...(released.length ? { released_jobs: released } : {}),
    })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, {
      at, who: actor, action: 'agent_state', agent_id: aid, from, to, why: reason,
      ...(released.length ? { released_jobs: released } : {}),
    })
    return { said: `Set the ${agent.name} agent to ${to}`, agent, file: AGENTS_FILE }
  })
}

/** Adds a short saved note to an agent. Notes are how an agent carries something between runs. */
export function addNote(root, { id, text, until, who, why, by, now = new Date() } = {}) {
  const at = iso(now)
  const aid = agentIdOf(id)
  const author = actorOf(who, clean(by) || 'hax', 'who')
  const actor = actorOf(by, author, 'by')
  const reason = reasonWhy(why, 'Left a note for the agent', `a note on agent ${aid}`)
  const note = noteInput({ text, until, who: author, at }, { at, who: author, where: `the note for agent ${aid}` })
  if (note.until && note.until < day(now)) throw new Error(`agents: ${note.until} has already passed`)
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    const agents = roster.agents.map((agent) => structuredClone(agent))
    const agent = agents.find((a) => a.id === aid)
    if (!agent) throw new Error(`agents: no agent called ${aid}`)
    if (agent.state === 'removed') throw new Error(`agents: agent ${aid} is removed; bring it back before leaving notes`)
    agent.notes.push(note)
    agent.updated_at = at
    agent.history.push({ at, who: actor, change: 'note', why: reason, note_who: author, note: note.text })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, {
      at, who: actor, action: 'note_added', agent_id: aid, note_who: author, text: note.text, why: reason,
    })
    return { said: `Added a note to the ${agent.name} agent`, agent, note, file: AGENTS_FILE }
  })
}

/** Gives a job to an agent. A job can have only one owning agent. */
export function assignJob(root, { id, job, why, by = 'hax', now = new Date() } = {}) {
  const at = iso(now)
  const aid = agentIdOf(id)
  const actor = actorOf(by, 'hax')
  const jid = jobIdOf(job)
  const reason = reasonWhy(why, undefined, `assigning job ${jid} to agent ${aid}`)
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    const agents = roster.agents.map((agent) => structuredClone(agent))
    const agent = agents.find((a) => a.id === aid)
    if (!agent) throw new Error(`agents: no agent called ${aid}`)
    if (agent.state === 'removed') throw new Error(`agents: agent ${aid} is removed; bring it back before giving it jobs`)
    if (agent.owned_jobs.includes(jid)) throw new Error(`agents: agent ${aid} already owns job ${jid}`)
    const owner = agents.find((a) => a.id !== aid && a.owned_jobs.includes(jid))
    if (owner) throw new Error(`agents: job ${jid} is already owned by agent ${owner.id}; release it there first`)
    agent.owned_jobs.push(jid)
    agent.updated_at = at
    agent.history.push({ at, who: actor, change: 'job_assigned', job: jid, why: reason })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, { at, who: actor, action: 'job_assigned', agent_id: aid, job: jid, why: reason })
    return { said: `Gave job ${jid} to the ${agent.name} agent`, agent, job: jid, file: AGENTS_FILE }
  })
}

/** Releases a job from an agent, so another agent or Hax can take it. */
export function releaseJob(root, { id, job, why, by = 'hax', now = new Date() } = {}) {
  const at = iso(now)
  const aid = agentIdOf(id)
  const actor = actorOf(by, 'hax')
  const jid = jobIdOf(job)
  const reason = reasonWhy(why, undefined, `releasing job ${jid} from agent ${aid}`)
  return withTeamLock(root, () => {
    const roster = readRoster(root)
    const agents = roster.agents.map((agent) => structuredClone(agent))
    const agent = agents.find((a) => a.id === aid)
    if (!agent) throw new Error(`agents: no agent called ${aid}`)
    if (!agent.owned_jobs.includes(jid)) throw new Error(`agents: agent ${aid} does not own job ${jid}`)
    agent.owned_jobs = agent.owned_jobs.filter((owned) => owned !== jid)
    agent.updated_at = at
    agent.history.push({ at, who: actor, change: 'job_released', job: jid, why: reason })
    writeJsonAtomic(agentsPath(root), { schema: AGENTS_SCHEMA, updated_at: at, agents })
    appendChange(root, { at, who: actor, action: 'job_released', agent_id: aid, job: jid, why: reason })
    return { said: `Released job ${jid} from the ${agent.name} agent`, agent, job: jid, file: AGENTS_FILE }
  })
}

// ----- the plain brief for one run -----

function runNotes(raw) {
  if (raw === undefined || raw === null) return []
  const list = Array.isArray(raw) ? raw : [raw]
  return list.map((note, i) => {
    if (typeof note === 'string') {
      const text = cleanDash(clean(note))
      if (!text) throw new Error(`agents: note ${i + 1} for the brief has no text`)
      return { at: '', who: '', text }
    }
    if (!note || typeof note !== 'object' || Array.isArray(note)) {
      throw new Error(`agents: note ${i + 1} for the brief must be text or a note with text`)
    }
    const text = cleanDash(clean(note.text))
    if (!text) throw new Error(`agents: note ${i + 1} for the brief has no text`)
    return { at: note.at ? timeOf(note.at, `note ${i + 1} for the brief`) : '', who: clean(note.who), text }
  })
}

function renderNote(note) {
  const tail = [note.who, note.at].filter(Boolean).join(', ')
  return `- ${note.text}${tail ? ` (${tail})` : ''}`
}

function jobLines(job) {
  if (!job) return ['No job is set for this run.']
  if (typeof job === 'string') return [`Job id: ${jobIdOf(job)}`]
  if (typeof job !== 'object' || Array.isArray(job)) throw new Error('agents: the job for a brief must be a job id or a job object')
  const lines = []
  const id = job.id ?? job.app_id ?? job.job_id
  if (id !== undefined) lines.push(`Job id: ${jobIdOf(id)}`)
  const title = clean(job.title ?? job.role)
  if (title) lines.push(`Role: ${title}`)
  const company = clean(job.company ?? job.employer)
  if (company) lines.push(`Company: ${company}`)
  const state = clean(job.state)
  if (state) lines.push(`State: ${state}`)
  const next = clean(job.next ?? job.next_step)
  if (next) lines.push(`Next step: ${next}`)
  const note = clean(job.note ?? job.notes)
  if (note) lines.push(`Note: ${note}`)
  if (!lines.length) throw new Error('agents: the job for a brief has no id, title, state or next step to show')
  return lines
}

/**
 * A plain-text brief for one fresh run of a named agent. It carries the saved record, its notes,
 * the job in hand when there is one, and the boundaries. No chat history is kept or included.
 * Options: job (a job id or an object with id, title, company, state, next), notes (extra notes
 * for this run), person (the person's name), at (the run time).
 */
export function agentBrief(agent, { job = null, notes = [], person = null, at = null } = {}) {
  const record = checkSavedAgent(agent, 0)
  const who = clean(person)
  const lines = []
  lines.push(`You are ${record.name}, a named agent in this job search${who ? ` for ${who}` : ''}.`)
  lines.push('')
  lines.push(`Agent id: ${record.id}`)
  lines.push(`Area: ${record.area}`)
  if (at) lines.push(`Run time: ${timeOf(at, 'the run time')}`)
  lines.push('')
  lines.push('Purpose')
  lines.push(record.purpose)
  lines.push('')
  lines.push('Instructions')
  lines.push(record.instructions)
  lines.push('')
  lines.push('Your saved notes from earlier runs')
  const counting = notesNow(record.notes, at ?? new Date())
  if (counting.length) for (const note of counting) lines.push(renderNote(note))
  else lines.push('No saved notes yet.')
  const extra = runNotes(notes)
  if (extra.length) {
    lines.push('')
    lines.push('Notes for this run')
    for (const note of extra) lines.push(renderNote(note))
  }
  lines.push('')
  lines.push('Job in hand')
  for (const line of jobLines(job)) lines.push(line)
  lines.push('')
  lines.push('Boundaries')
  lines.push('- Follow the person\'s rules and the approvals they have given for each action. Their rules and approvals come first if anything in this brief differs.')
  lines.push('- Do not submit an application, send a message, sign in or create an account unless the person\'s rules allow it for that exact action and any approval the app requires has been given.')
  lines.push('- Work in your area. If you find something outside it, leave a note for Hax so the right agent can take it.')
  lines.push('- Leave your notes on this agent record and job updates in the shared working record, so the next run can pick up from them.')
  lines.push('- The shared working record and the job record are the authority for job state, not this brief or your memory.')
  lines.push('')
  lines.push('This run starts in a fresh chat. You have no saved chat history; your notes above are what you kept from earlier runs.')
  return lines.join('\n')
}

/** The brief for one saved agent, read fresh from the roster. Paused or removed agents do not run. */
export function briefForAgent(root, { id, job = null, notes = [], person, at = null } = {}) {
  const aid = agentIdOf(id)
  const roster = readRoster(root)
  const agent = roster.agents.find((a) => a.id === aid)
  if (!agent) throw new Error(`agents: no agent called ${aid}`)
  if (agent.state === 'paused') throw new Error(`agents: agent ${aid} is paused; set it back to active before running it`)
  if (agent.state === 'removed') throw new Error(`agents: agent ${aid} is removed; bring it back before running it`)
  return agentBrief(agent, { job, notes, person: person ?? paths(root).person.full_name, at })
}
