// Plan 053e slice 1: the typed job contract and router between Hax and the dedicated builder, Creator Hax.
//
// One job is one extension request for one person, kept under <app home>/creator/jobs, outside the person's folder.
// Hax decides the need and the shape and submits; only Creator Hax accepts and builds; only the host records a person
// decision, verifies a grant and activates an extension. Later dedicated agents register their own job types and
// shapes through the same registry. No message text, secret or another person's data is kept here.
import { createHash, randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  appendLine, assertSafe, cleanError, cleanSlug, cleanText, creatorDir, holdsSecret, isoOf, readJsonLines,
} from './creator/store.mjs'
import { withLock } from './lock.mjs'

export const JOB_SCHEMA = 'haxjobs.agentjob/1'
export const EVENT_SCHEMA = 'haxjobs.agentjob.event/1'
export const CAPABILITY_SCHEMA = 'haxjobs.agentjob.capabilities/1'
export const HOST_ACTOR = 'host'
export const JOB_TYPES = Object.freeze(['extension'])
export const SHAPE_ORDER = Object.freeze(['rule', 'source', 'site', 'role', 'skill', 'tool', 'view', 'candidate'])
export const EVIDENCE_KINDS = Object.freeze(['chat', 'fault', 'site', 'tool', 'role', 'person', 'record', 'preference'])
export const STATUSES = Object.freeze([
  'requested', 'returned', 'accepted', 'building', 'tested', 'awaiting_yes', 'active', 'declined', 'failed',
  'removed', 'candidate_opened',
])
/** Statuses that count as a job still in progress for the one-extension and per-person caps. */
export const ACTIVE_STATUSES = Object.freeze(['requested', 'accepted', 'building', 'tested', 'awaiting_yes'])
export const RETURNABLE = Object.freeze(['requested'])
export const CANDIDATE_FROM = Object.freeze(['tested', 'returned', 'failed'])

export class AgentJobError extends Error {
  constructor(message, { code = 'agentjob', details = null } = {}) {
    super(`agentjobs: ${message}`)
    this.name = 'AgentJobError'
    this.code = code
    this.details = details
  }
}

export const CAPABILITIES = Object.freeze({
  rule: Object.freeze({
    open: true, title: 'A personal rule',
    plain: 'A check or promise Hax keeps for this person',
    mechanism: 'existing additive person rules',
  }),
  source: Object.freeze({
    open: true, title: 'A new source',
    plain: 'A place Hax watches for roles',
    mechanism: 'existing watch and source code',
  }),
  site: Object.freeze({
    open: true, title: 'A site recipe',
    plain: 'How Hax reads or helps with a site',
    mechanism: 'existing site recipes and skills',
  }),
  role: Object.freeze({
    open: true, title: 'A specialist role',
    plain: 'A helper with its own focus for this person',
    mechanism: 'existing team agents',
  }),
  skill: Object.freeze({
    open: true, title: 'A guide',
    plain: 'Written guidance for a sector or task',
    mechanism: 'existing skills',
  }),
  tool: Object.freeze({
    open: false, title: 'A made tool',
    plain: 'A small helper program for this person',
    mechanism: 'made-tool frame',
    reason: 'waits for the made-tool frame (Plan 055 and 053b slice 7b)',
  }),
  view: Object.freeze({
    open: false, title: 'A page',
    plain: 'A small page for this person',
    mechanism: 'declarative view renderer',
    reason: 'waits for a declarative view renderer',
  }),
  candidate: Object.freeze({
    open: false, title: 'A change to shipped HaxJobs code',
    plain: 'A change to the app itself',
    mechanism: 'candidate and numbered version',
    reason: 'the last resort, owner only, and not in the first wave',
  }),
})

export const DEFAULT_AGENTS = Object.freeze({
  hax: Object.freeze({ id: 'hax', role: 'job-search', submits: Object.freeze(['extension']), accepts: Object.freeze([]) }),
  'creator-hax': Object.freeze({
    id: 'creator-hax', role: 'creator', submits: Object.freeze([]), accepts: Object.freeze(['extension']),
    shapes: Object.freeze(['rule', 'source', 'site', 'role', 'skill']),
  }),
})

export const DEFAULT_ROUTES = Object.freeze([
  Object.freeze({ type: 'extension', from: 'hax', to: 'creator-hax' }),
])

const INPUT_FIELDS = new Set([
  'type', 'need', 'why', 'shape', 'evidence', 'reads', 'contacts', 'acceptance', 'constraints', 'priority', 'extension',
])
const RESULT_FIELDS = new Set(['card', 'tests', 'revision', 'rule', 'recipe', 'site', 'role', 'skill'])
const CARD_FIELDS = new Set(['noticed', 'change', 'reads', 'contacts', 'checked'])
const PLAIN_TERMS = [
  /\bplugins?\b/i, /\bcordis\b/i, /\bmcp\b/i, /\bmanifests?\b/i, /\bschemas?\b/i, /\bjson\b/i,
  /\bcode\b/i, /\bmodules?\b/i, /\bfunctions?\b/i, /\bapis?\b/i, /\bendpoints?\b/i, /\bdatabases?\b/i,
  /\bprompts?\b/i, /\btokens?\b/i, /\byaml\b/i, /\bnpm\b/i, /\brepos?\b/i, /\brepositories\b/i,
  /\.m(?:js|cjs|ts)\b/i, /\bNode\b/, /\bDSH\b/, /\bHMR\b/, /\bLoader\b/,
  /\b(?:shape|kind)\s+(?:rule|source|site|role|skill|tool|view|candidate)\b/i,
  /\b(?:rule|source|site|role|skill|tool|view|candidate)\s+(?:plugin|shape|kind|extension)\b/i,
]
const PLAIN_PATTERNS = [
  /(^|\s)(?:~|\.{0,2})?\/\S+/, /https?:\/\//i, /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
]

const bad = (message, code = 'invalid_job', details = null) => { throw new AgentJobError(message, { code, details }) }
const isPlain = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
const clone = (value) => structuredClone(value)

function word(value, field, max, { allowEmpty = false } = {}) {
  try { return cleanText(value, { field, max, allowEmpty }) } catch (error) { bad(error.message.replace(/^creator:\s*/, '')) }
}
function slug(value, field, max = 64) {
  try { return cleanSlug(value, field, max) } catch (error) { bad(error.message.replace(/^creator:\s*/, '')) }
}
function safe(value, where) {
  try { return assertSafe(value, { where }) } catch (error) { bad(error.message.replace(/^creator:\s*/, '')) }
}
function words(value, field, { min = 0, max = 20, itemMax = 240, unique = false } = {}) {
  if (!Array.isArray(value)) bad(`${field} must be a list`)
  if (value.length < min || value.length > max) bad(`${field} must have ${min === max ? min : `${min} to ${max}`} items`)
  const out = value.map((item, n) => word(item, `${field}[${n}]`, itemMax))
  return unique ? [...new Set(out)].sort() : out
}
function requireKeys(value, field, allowed) {
  if (!isPlain(value)) bad(`${field} must be a plain object`)
  const extra = Object.keys(value).filter((key) => !allowed.has(key))
  if (extra.length) bad(`${field} has fields it may not set: ${extra.join(', ')}`, 'unknown_field', { fields: extra })
}
function personOf(value, field = 'person') { return slug(value, field, 64) }
function actorOf(value) { return slug(value, 'actor', 64) }

function openShapesFor(agent, capabilities) {
  if (!Array.isArray(agent?.shapes)) return []
  return agent.shapes.filter((shape) => capabilities[shape]?.open === true)
}

/** The text the person reads, for the plain-word check. */
function cardStrings(card) {
  const out = []
  for (const key of ['noticed', 'change', 'checked']) out.push(String(card[key]))
  for (const key of ['reads', 'contacts']) {
    const value = card[key]
    if (Array.isArray(value)) out.push(...value.map(String))
    else out.push(String(value))
  }
  return out
}

/** Problems in a plain card. Empty means the person can read it without a code word. */
export function plainCardProblems(card) {
  const problems = []
  if (!isPlain(card)) return ['the card must be a plain object']
  try { requireKeys(card, 'card', CARD_FIELDS) } catch (error) { problems.push(error.message.replace(/^agentjobs:\s*/, '')); return problems }
  for (const key of ['noticed', 'change', 'reads', 'contacts', 'checked']) {
    if (card[key] === undefined || card[key] === null) problems.push(`the card needs ${key}`)
  }
  if (problems.length) return problems
  try {
    if (typeof card.noticed !== 'string' || typeof card.change !== 'string' || typeof card.checked !== 'string') problems.push('noticed, change and checked must be words')
    else for (const key of ['noticed', 'change', 'checked']) if (!card[key].trim()) problems.push(`${key} must not be empty`)
    for (const key of ['reads', 'contacts']) {
      const value = card[key]
      if (typeof value === 'string') { if (!value.trim()) problems.push(`${key} must not be empty`) }
      else if (Array.isArray(value)) { if (!value.length) problems.push(`${key} must not be empty`); value.forEach((item, n) => { if (typeof item !== 'string' || !item.trim()) problems.push(`${key}[${n}] must be words`) }) }
      else problems.push(`${key} must be words or a list of words`)
    }
    safe(card, 'card')
  } catch (error) {
    problems.push(error.message.replace(/^agentjobs:\s*/, ''))
    return problems
  }
  for (const text of cardStrings(card)) {
    if (text.length > 400) problems.push('a card line is longer than 400 characters')
    if (holdsSecret(text)) problems.push('the card looks like it holds a secret')
    for (const re of PLAIN_TERMS) if (re.test(text)) problems.push(`the card names a technical thing: ${text.slice(0, 120)}`)
    for (const re of PLAIN_PATTERNS) if (re.test(text)) problems.push(`the card names a path or address: ${text.slice(0, 120)}`)
  }
  return [...new Set(problems)]
}

export function assertPlainCard(card) {
  const problems = plainCardProblems(card)
  if (problems.length) bad(`the card is not plain enough: ${problems.join('; ')}`, 'card_not_plain', { problems })
  return card
}

/**
 * The router for one app home. `agents`, `routes` and `capabilities` are code-owned; tests may pass a fake registered
 * agent or job type to prove the registry is generic. `verifyGrant(grant, scope)` is supplied by the host and must be
 * synchronous; it returns true only for a grant the host issued for that exact person, extension and scope.
 */
export function openRouter({
  appHome, agents = DEFAULT_AGENTS, routes = DEFAULT_ROUTES, capabilities = CAPABILITIES,
  verifyGrant = null, maxActivePerPerson = 2, now = () => new Date(), id = null,
} = {}) {
  if (typeof appHome !== 'string' || !appHome.trim()) bad('an app home folder is needed for the job records')
  if (!isPlain(agents) || !Object.keys(agents).length) bad('the agent registry is empty')
  if (!isPlain(capabilities)) bad('the capability catalogue must be a plain object')
  if (!Array.isArray(routes) || !routes.length) bad('the route list is empty')
  if (verifyGrant !== null && typeof verifyGrant !== 'function') bad('verifyGrant must be a function')
  if (!Number.isInteger(maxActivePerPerson) || maxActivePerPerson < 1) bad('maxActivePerPerson must be a whole number of one or more')
  if (typeof now !== 'function') bad('now must be a function')
  if (id !== null && typeof id !== 'function') bad('id must be a function')

  for (const [key, agent] of Object.entries(agents)) {
    if (!isPlain(agent) || agent.id !== key) bad(`agent ${key} must have the same id as its registry key`)
    slug(key, 'agent id', 64)
    if (agent.submits !== undefined && !Array.isArray(agent.submits)) bad(`agent ${key} submits must be a list`)
    if (agent.accepts !== undefined && !Array.isArray(agent.accepts)) bad(`agent ${key} accepts must be a list`)
    for (const shape of agent.shapes ?? []) {
      if (!capabilities[shape]) bad(`agent ${key} names shape ${shape}, which is not in the capability catalogue`)
    }
  }
  for (const route of routes) {
    if (!isPlain(route)) bad('a route must be a plain object')
    const type = slug(route.type, 'route type', 64)
    const from = slug(route.from, 'route from', 64)
    const to = slug(route.to, 'route to', 64)
    if (!agents[from]) bad(`route ${type} starts at unknown agent ${from}`)
    if (!agents[to]) bad(`route ${type} ends at unknown agent ${to}`)
    if (!(agents[from].submits ?? []).includes(type)) bad(`agent ${from} does not submit ${type}`)
    if (!(agents[to].accepts ?? []).includes(type)) bad(`agent ${to} does not accept ${type}`)
    if (agents[to].shapes !== undefined && !agents[to].shapes.length) bad(`agent ${to} accepts ${type} but names no shapes`)
  }

  const dir = join(creatorDir(appHome), 'jobs')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const eventsFile = join(dir, 'events.jsonl')
  const sequence = { n: 0 }
  const makeId = () => {
    if (id) return slug(id(), 'job id', 80)
    const day = isoOf(now(), 'now').slice(0, 10).replaceAll('-', '')
    sequence.n += 1
    return `job-${day}-${sequence.n}-${randomBytes(3).toString('hex')}`
  }

  const fold = (events) => {
    const jobs = new Map()
    for (const event of events) {
      if (event.schema !== EVENT_SCHEMA) bad('the job event log has an event with the wrong shape', 'bad_log')
      if (typeof event.job !== 'string') bad('the job event log has an event with no job', 'bad_log')
      const status = EVENT_STATUS[event.type]
      if (!status) bad(`the job event log has an unknown event ${String(event.type)}`, 'bad_log')
      if (event.type === 'job_submitted') {
        if (jobs.has(event.job)) bad(`the job event log has two submissions for ${event.job}`, 'bad_log')
        if (!isPlain(event.data?.job) || event.data.job.id !== event.job) bad('the job event log has a malformed submission', 'bad_log')
        const job = { ...clone(event.data.job), status: 'requested', history: [] }
        job.history.push({ at: event.at, actor: event.actor, from: null, to: 'requested', note: null })
        jobs.set(job.id, job)
        continue
      }
      const job = jobs.get(event.job)
      if (!job) bad(`the job event log has an event for unknown job ${event.job}`, 'bad_log')
      const before = job.status
      const data = isPlain(event.data) ? clone(event.data) : {}
      Object.assign(job, data)
      job.status = status
      job.updated_at = event.at
      job.history.push({ at: event.at, actor: event.actor, from: before, to: status, note: data.note ?? data.reason ?? null })
    }
    return jobs
  }

  const readEvents = () => readJsonLines(eventsFile, { label: 'agent job event log', schema: EVENT_SCHEMA })

  function transact(fn) {
    return withLock(eventsFile, () => {
      const jobs = fold(readEvents())
      const append = (type, job, actor, data = {}) => {
        const event = { schema: EVENT_SCHEMA, at: isoOf(now(), 'now'), type, job: job.id, actor, data }
        try { assertSafe(event, { where: `job event ${type}` }) } catch (error) { bad(error.message.replace(/^creator:\s*/, ''), 'unsafe_record') }
        appendLine(eventsFile, event)
        const before = jobs.get(job.id) ?? null
        const base = before ?? { ...clone(job), history: [] }
        const next = {
          ...base,
          ...(type === 'job_submitted' ? {} : clone(data)),
          status: EVENT_STATUS[type],
          updated_at: event.at,
          history: [...(base.history ?? []), { at: event.at, actor, from: before?.status ?? null, to: EVENT_STATUS[type], note: data.note ?? data.reason ?? null }],
        }
        jobs.set(next.id, next)
        return event
      }
      return fn({ jobs, append })
    })
  }

  function hostOf(host, { hostOnly = false } = {}) {
    if (!isPlain(host)) bad('a host context is needed', 'actor_not_allowed')
    let actor
    try { actor = actorOf(host.actor) } catch { bad('the host did not name an actor', 'actor_not_allowed') }
    let person
    try { person = personOf(host.person) } catch { bad('the host did not name a person', 'actor_not_allowed') }
    if (hostOnly) {
      if (actor !== HOST_ACTOR) bad(`${actor} cannot make a host decision`, 'actor_not_allowed')
    } else if (actor !== HOST_ACTOR && !agents[actor]) {
      bad(`${actor} is not a registered agent`, 'actor_not_allowed')
    }
    return { actor, person }
  }

  function jobIn(jobs, jobId, host) {
    const key = slug(jobId, 'job id', 80)
    const job = jobs.get(key)
    if (!job) bad(`there is no job called ${key}`, 'job_not_found')
    if (job.person !== host.person) bad('this job belongs to another person', 'other_person')
    return job
  }

  function actorIsBuilder(host, job) {
    if (host.actor === HOST_ACTOR || !agents[host.actor]?.accepts?.includes(job.type) || job.to !== host.actor) {
      bad(`${host.actor} cannot build this job`, 'actor_not_allowed')
    }
  }

  function needStatus(job, expected, event) {
    if (job.status !== expected) bad(`job ${job.id} is ${job.status}, not ${expected}`, 'bad_status', { status: job.status, expected, event })
  }

  function normaliseEvidence(value, person) {
    if (!Array.isArray(value) || !value.length || value.length > 8) bad('evidence must have one to eight references')
    return value.map((item, n) => {
      requireKeys(item, `evidence[${n}]`, new Set(['kind', 'ref', 'says']))
      safe(item, `evidence[${n}]`)
      const kind = word(item.kind, `evidence[${n}].kind`, 40)
      if (!EVIDENCE_KINDS.includes(kind)) bad(`evidence[${n}].kind must be one of ${EVIDENCE_KINDS.join(', ')}`)
      const ref = word(item.ref, `evidence[${n}].ref`, 200)
      if (kind === 'person' && ref !== person) bad(`evidence[${n}] names another person`, 'other_person')
      return { kind, ref, ...(item.says === undefined ? {} : { says: word(item.says, `evidence[${n}].says`, 200) }) }
    })
  }

  function normaliseCard(card) {
    assertPlainCard(card)
    return clone(card)
  }

  function normaliseTests(tests) {
    if (!Array.isArray(tests) || !tests.length || tests.length > 20) bad('result.tests must have one to twenty tests')
    return tests.map((test, n) => {
      safe(test, `result.tests[${n}]`)
      requireKeys(test, `result.tests[${n}]`, new Set(['name', 'ok', 'says']))
      if (typeof test.ok !== 'boolean') bad(`result.tests[${n}].ok must be true or false`)
      return { name: word(test.name, `result.tests[${n}].name`, 120), ok: test.ok, ...(test.says === undefined ? {} : { says: word(test.says, `result.tests[${n}].says`, 200) }) }
    })
  }

  function extensionKey(person, shape, need, acceptance) {
    const hash = createHash('sha256').update(JSON.stringify([person, shape, need.trim().toLowerCase(), acceptance.map((a) => a.trim().toLowerCase())])).digest('hex')
    return `ext-${hash.slice(0, 12)}`
  }

  function activeFor(jobs, person) {
    return [...jobs.values()].filter((job) => job.person === person && ACTIVE_STATUSES.includes(job.status))
  }

  function grantScope(job) {
    return {
      person: job.person,
      extension: job.extension,
      reads: [...job.reads].sort(),
      contacts: [...job.contacts].sort(),
    }
  }

  function publicJob(job) { return clone(job) }

  return Object.freeze({
    schema: JOB_SCHEMA,
    dir,
    events: eventsFile,
    agents,
    routes,
    capabilities,
    maxActivePerPerson,

    /** The shape catalogue Hax reads: what Creator Hax can build now and what waits. */
    catalogue() {
      return clone({
        schema: CAPABILITY_SCHEMA,
        shapes: SHAPE_ORDER.map((id) => ({ id, ...capabilities[id] })),
        agents: Object.entries(agents).map(([key, agent]) => ({
          id: key, role: agent.role ?? null, submits: [...(agent.submits ?? [])], accepts: [...(agent.accepts ?? [])],
          shapes: [...(agent.shapes ?? [])],
        })),
        routes: routes.map((route) => ({ type: route.type, from: route.from, to: route.to })),
      })
    },

    /** Hax (or a later registered submitter) sends one job. */
    submit(host, input) {
      const h = hostOf(host)
      if (h.actor === HOST_ACTOR) bad('the host does not submit jobs; Hax does', 'actor_not_allowed')
      requireKeys(input, 'job', INPUT_FIELDS)
      const type = input.type === undefined ? 'extension' : slug(input.type, 'type', 64)
      if (!(agents[h.actor]?.submits ?? []).includes(type)) bad(`${h.actor} cannot submit a ${type} job`, 'actor_not_allowed')
      const route = routes.find((r) => r.type === type && r.from === h.actor)
      if (!route) bad(`there is no route for ${h.actor} to submit a ${type} job`, 'route_not_found', { type, from: h.actor })
      const target = agents[route.to]
      if (!target || !(target.accepts ?? []).includes(type)) bad(`the route for ${type} ends at an agent that cannot accept it`, 'agent_not_configured')
      const allowedShapes = openShapesFor(target, capabilities)
      let shape = null
      if (target.shapes !== undefined) {
        if (input.shape === undefined || input.shape === null) bad(`shape is required for a ${type} job`, 'shape_required', { allowed: allowedShapes })
        shape = slug(input.shape, 'shape', 64)
        if (!capabilities[shape]) bad(`shape ${shape} is not in the catalogue`, 'shape_not_allowed', { allowed: allowedShapes })
        if (capabilities[shape].open !== true) bad(`shape ${shape} is not open yet: ${capabilities[shape].reason ?? 'not in the catalogue'}`, 'shape_unavailable', { allowed: allowedShapes })
        if (!target.shapes.includes(shape)) bad(`shape ${shape} is not one Creator Hax may build now`, 'shape_not_allowed', { allowed: allowedShapes })
      } else if (input.shape !== undefined && input.shape !== null) {
        bad(`a ${type} job does not take a shape`, 'shape_not_allowed', { allowed: [] })
      }
      if (input.extension !== undefined && type !== 'extension') bad('only an extension job may name an extension id', 'invalid_job')
      const need = word(input.need, 'need', 500)
      const why = word(input.why, 'why', 300)
      const evidence = normaliseEvidence(input.evidence, h.person)
      const reads = words(input.reads, 'reads', { min: 1, max: 12, itemMax: 160, unique: true })
      const contacts = words(input.contacts, 'contacts', { min: 0, max: 12, itemMax: 160, unique: true })
      const acceptance = words(input.acceptance, 'acceptance', { min: 1, max: 8, itemMax: 300 })
      if (acceptance.some((line) => line.length < 8)) bad('each acceptance test must be a testable sentence of at least eight characters')
      const constraints = input.constraints === undefined ? [] : words(input.constraints, 'constraints', { min: 0, max: 12, itemMax: 240 })
      const priority = input.priority === undefined ? 'normal' : word(input.priority, 'priority', 20)
      if (!['normal', 'urgent'].includes(priority)) bad('priority must be normal or urgent')
      const extension = input.extension === undefined ? null : slug(input.extension, 'extension', 64)
      const at = isoOf(now(), 'now')
      const job = {
        schema: JOB_SCHEMA, id: makeId(), person: h.person, from: h.actor, to: route.to, type,
        need, why, shape, evidence, reads, contacts, acceptance, constraints, priority,
        extension: type === 'extension' ? (extension ?? extensionKey(h.person, shape, need, acceptance)) : (extension ?? null),
        created_at: at, updated_at: at,
      }
      if (type === 'extension' && !job.extension) bad('an extension job needs an extension id', 'invalid_job')
      safe(job, 'job')

      return transact(({ jobs, append }) => {
        const active = activeFor(jobs, h.person)
        const duplicate = job.extension ? active.find((row) => row.extension === job.extension) : null
        if (duplicate) return { ...publicJob(duplicate), duplicate: true }
        if (active.length >= maxActivePerPerson) bad(`this person already has ${active.length} extension jobs in progress; wait for one to finish`, 'cap_reached', { max: maxActivePerPerson })
        if (jobs.has(job.id)) bad(`job id ${job.id} is already used`, 'id_in_use')
        append('job_submitted', job, h.actor, { job: clone(job) })
        return publicJob(jobs.get(job.id))
      })
    },

    /** Creator Hax accepts a queued job. */
    accept(host, jobId) {
      const h = hostOf(host)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        actorIsBuilder(h, job)
        needStatus(job, 'requested', 'accept')
        append('job_accepted', job, h.actor)
        return publicJob(jobs.get(job.id))
      })
    },

    /** Creator Hax returns a queued job to Hax: wrong or unavailable shape, or a smaller shape fits. */
    returnJob(host, jobId, { reason, allowed = [] } = {}) {
      const h = hostOf(host)
      const why = word(reason, 'reason', 240)
      if (!Array.isArray(allowed) || allowed.length > SHAPE_ORDER.length) bad('allowed must be a list of shapes')
      const shapes = [...new Set(allowed.map((shape, n) => slug(shape, `allowed[${n}]`, 64)))]
      for (const shape of shapes) if (!capabilities[shape]) bad(`allowed names unknown shape ${shape}`)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        actorIsBuilder(h, job)
        needStatus(job, 'requested', 'return')
        append('job_returned', job, h.actor, { returned: { reason: why, allowed: shapes }, note: why })
        return publicJob(jobs.get(job.id))
      })
    },

    /** Creator Hax starts building an accepted job. */
    startBuilding(host, jobId) {
      const h = hostOf(host)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        actorIsBuilder(h, job)
        needStatus(job, 'accepted', 'build')
        append('job_building', job, h.actor)
        return publicJob(jobs.get(job.id))
      })
    },

    /** Creator Hax records a built, tested result. The card must be plain; every test must pass. */
    finishTested(host, jobId, result) {
      const h = hostOf(host)
      requireKeys(result, 'result', RESULT_FIELDS)
      const card = normaliseCard(result.card)
      const tests = normaliseTests(result.tests)
      if (tests.some((test) => test.ok !== true)) bad('a tested result needs every test to pass; use fail for a failed build', 'tests_failed')
      const revision = result.revision === undefined ? null : slug(result.revision, 'revision', 64)
      const extras = {}
      for (const key of ['rule', 'recipe', 'site', 'role', 'skill']) {
        if (result[key] === undefined) continue
        const value = safe(result[key], `result.${key}`)
        if (!isPlain(value)) bad(`result.${key} must be a plain object`)
        extras[key] = clone(value)
      }
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        actorIsBuilder(h, job)
        needStatus(job, 'building', 'finish')
        append('job_tested', job, h.actor, { result: { card, tests, revision, ...extras } })
        return publicJob(jobs.get(job.id))
      })
    },

    /** Creator Hax records a failed build or test. Nothing becomes active. */
    fail(host, jobId, { reason } = {}) {
      const h = hostOf(host)
      const why = word(reason, 'reason', 240)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        actorIsBuilder(h, job)
        needStatus(job, 'building', 'fail')
        append('job_failed', job, h.actor, { reason: why, note: why })
        return publicJob(jobs.get(job.id))
      })
    },

    /** The host turns a tested job into a waiting card. No grant yet, nothing active. */
    awaitYes(host, jobId) {
      const h = hostOf(host, { hostOnly: true })
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        needStatus(job, 'tested', 'await_yes')
        assertPlainCard(job.result?.card)
        append('job_awaiting_yes', job, h.actor)
        return publicJob(jobs.get(job.id))
      })
    },

    /**
     * The host activates a waiting job after the person said yes. `grant` is a host-issued grant object with an id.
     * A job that widens the reads or contacts needs a fresh grant; an unchanged scope may reuse the active grant.
     */
    activate(host, jobId, { grant } = {}) {
      const h = hostOf(host, { hostOnly: true })
      if (!verifyGrant) bad('no grant verifier is configured; the host must verify a grant before activation', 'grant_verifier_missing')
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        needStatus(job, 'awaiting_yes', 'activate')
        const scope = grantScope(job)
        const previous = [...jobs.values()].filter((row) => row.person === job.person && row.extension === job.extension && row.status === 'active' && row.grant)
        const same = previous.find((row) => JSON.stringify(grantScope(row)) === JSON.stringify(scope))
        let grantId = null
        let reused = false
        if (grant !== undefined && grant !== null) {
          safe(grant, 'grant')
          if (!isPlain(grant)) bad('grant must be a plain object')
          grantId = word(grant.id, 'grant.id', 80)
          let ok = false
          try { ok = verifyGrant(grant, clone(scope)) === true } catch (error) { bad(`grant verification failed: ${cleanError(error)}`, 'grant_refused') }
          if (!ok) bad('the host did not accept this grant for this job', 'grant_refused')
          reused = Boolean(same && previous.some((row) => row.grant.id === grantId))
        } else if (same) {
          grantId = same.grant.id
          reused = true
          let ok = false
          try { ok = verifyGrant({ id: grantId }, clone(scope)) === true } catch (error) { bad(`grant verification failed: ${cleanError(error)}`, 'grant_refused') }
          if (!ok) bad('the old grant is not valid for this scope; a fresh grant is needed', 'grant_required')
        } else {
          bad('a fresh host grant is needed for this job before it can become active', 'grant_required')
        }
        const record = { id: grantId, binding: clone(scope), reused }
        append('job_active', job, h.actor, { grant: record, note: reused ? 'same scope, old grant kept' : 'fresh grant' })
        for (const old of previous) {
          if (old.id === job.id) continue
          append('job_removed', old, h.actor, { reason: 'replaced by a newer revision', replaced_by: job.id, note: 'replaced' })
        }
        return publicJob(jobs.get(job.id))
      })
    },

    /** The person said no. Nothing becomes active. */
    decline(host, jobId, { reason } = {}) {
      const h = hostOf(host, { hostOnly: true })
      const why = word(reason, 'reason', 240)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        needStatus(job, 'awaiting_yes', 'decline')
        append('job_declined', job, h.actor, { reason: why, note: why })
        return publicJob(jobs.get(job.id))
      })
    },

    /** The host opens a shipped-code candidate as the last resort. Nothing becomes active. */
    openCandidate(host, jobId, { reason } = {}) {
      const h = hostOf(host, { hostOnly: true })
      const why = word(reason, 'reason', 240)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        if (!CANDIDATE_FROM.includes(job.status)) bad(`job ${job.id} is ${job.status}; only tested, returned or failed jobs may become a candidate`, 'bad_status')
        append('job_candidate_opened', job, h.actor, { reason: why, note: why })
        return publicJob(jobs.get(job.id))
      })
    },

    /** The host switches an active extension off or removes it. The old revision is kept by the extension store. */
    remove(host, jobId, { reason = 'removed' } = {}) {
      const h = hostOf(host, { hostOnly: true })
      const why = word(reason, 'reason', 240)
      return transact(({ jobs, append }) => {
        const job = jobIn(jobs, jobId, h)
        needStatus(job, 'active', 'remove')
        append('job_removed', job, h.actor, { reason: why, note: why })
        return publicJob(jobs.get(job.id))
      })
    },

    /** Read one job for its person. Hax, Creator Hax and the host may read; another person cannot. */
    read(host, jobId) {
      const h = hostOf(host)
      return transact(({ jobs }) => publicJob(jobIn(jobs, jobId, h)))
    },

    /** List this person's jobs, optionally by status. */
    list(host, { status = null } = {}) {
      const h = hostOf(host)
      if (status !== null && !STATUSES.includes(status)) bad(`status must be one of ${STATUSES.join(', ')}`)
      return transact(({ jobs }) => [...jobs.values()]
        .filter((job) => job.person === h.person && (status === null || job.status === status))
        .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.id.localeCompare(b.id))
        .map(publicJob))
    },
  })
}

const EVENT_STATUS = Object.freeze({
  job_submitted: 'requested',
  job_returned: 'returned',
  job_accepted: 'accepted',
  job_building: 'building',
  job_tested: 'tested',
  job_awaiting_yes: 'awaiting_yes',
  job_active: 'active',
  job_declined: 'declined',
  job_failed: 'failed',
  job_removed: 'removed',
  job_candidate_opened: 'candidate_opened',
})

/** A plain card for tests and tools: the fields Hax shows the person. */
export function cardFor(job) {
  if (!isPlain(job?.result?.card)) bad('this job has no card yet')
  return clone(job.result.card)
}
