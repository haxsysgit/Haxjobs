// Plan 035: the canonical campaign-state contract. One versioned JSON document, rebuilt deterministically from the
// campaign files, with entity invariants and projection consistency checks. The timeline keeps its own per-event
// validator in hj/lib/timeline.mjs; this module validates the canonical state and exports the JSON Schema for tools.
import crypto from 'node:crypto'
import { EVENTS } from '../timeline.mjs'

export const STATE_SCHEMA = 'hax.campaign-state/1'
export const AUDIT_SCHEMA = 'hax.data-audit/1'
export const LEASE_SCHEMA = 'haxjobs.datalease/1'
export const TABS = Object.freeze(['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])
export const ROLE_STATES = Object.freeze(['new', 'worth', 'ready', 'sent', 'back', 'saved', 'held', 'skipped', 'closed', 'other'])
export const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const int = (v) => Number.isInteger(v) && v >= 0

/** Stable JSON: object keys sorted, arrays kept in order. Used for digests and checksums. */
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}
export const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex')

/** The hash of the canonical entities and projections, independent of `at` and formatting. */
export function stateDigest(state) {
  return sha256(stableStringify({ schema: state.schema, campaign: state.campaign, entities: state.entities, projections: state.projections }))
}

/** The checksum of the whole state without its checksum field. */
export function stateChecksum(state) {
  const { checksum, ...rest } = state
  return sha256(stableStringify(rest))
}

/** The action facts of a role: which bucket it is in and which detailed state explains an aside. */
export function countsFromRoles(roles = []) {
  const list = Array.isArray(roles) ? roles : []
  const c = { total: list.length, new: 0, worth: 0, ready: 0, sent: 0, back: 0, later: 0, aside: 0, to_send: 0, overdue: 0, waiting: 0, replied: 0, saved: 0, held: 0, skipped: 0, closed: 0, other: 0 }
  for (const r of list) {
    // Tab names and state names overlap (new, worth, ready, sent, back); count the tab once, and count only the
    // detailed aside states separately. The rest of aside is `other`.
    if (TABS.includes(r.tab)) c[r.tab]++
    if (r.to_send === true) c.to_send++
    if (r.overdue === true && ['new', 'worth', 'ready'].includes(r.tab)) c.overdue++
    if (r.state === 'held') c.held++
    else if (r.state === 'skipped') c.skipped++
    else if (r.state === 'closed') c.closed++
  }
  c.waiting = c.sent
  c.replied = c.back
  c.saved = c.later
  c.other = c.aside - (c.held + c.skipped + c.closed)
  if (c.other < 0) c.other = 0
  return c
}

/** Problems in the canonical state; empty means it satisfies the contract. */
export function validateState(state) {
  const p = []
  if (!isObj(state)) return ['state must be a JSON object']
  if (state.schema !== STATE_SCHEMA) p.push(`schema must be "${STATE_SCHEMA}"`)
  if (!ISO.test(state.at ?? '')) p.push('at must be a UTC ISO time')
  if (!isText(state.campaign)) p.push('campaign must be a non-empty id')
  if (!isObj(state.sources)) p.push('sources must be an object')
  if (!isObj(state.entities)) p.push('entities must be an object')
  if (!isObj(state.projections)) p.push('projections must be an object')
  const e = state.entities ?? {}
  const pr = state.projections ?? {}
  if (!Array.isArray(e.roles)) p.push('entities.roles must be a list')
  else {
    const seen = new Set()
    for (const r of e.roles) {
      if (!isObj(r)) { p.push('a role is not an object'); continue }
      if (!APP_ID.test(r.app_id ?? '')) p.push(`role app_id is not valid: ${JSON.stringify(r.app_id)}`)
      if (seen.has(r.app_id)) p.push(`duplicate role ${r.app_id}`)
      seen.add(r.app_id)
      if (!TABS.includes(r.tab)) p.push(`role ${r.app_id} has an unknown tab ${JSON.stringify(r.tab)}`)
      if (!ROLE_STATES.includes(r.state)) p.push(`role ${r.app_id} has an unknown state ${JSON.stringify(r.state)}`)
      if (!['timeline', 'watch'].includes(r.source)) p.push(`role ${r.app_id} has an unknown source ${JSON.stringify(r.source)}`)
    }
  }
  if (!Array.isArray(e.applications)) p.push('entities.applications must be a list')
  else {
    const seen = new Set()
    for (const a of e.applications) {
      if (!isObj(a) || !APP_ID.test(a.app_id ?? '')) { p.push('an application has no valid app_id'); continue }
      if (seen.has(a.app_id)) p.push(`duplicate application ${a.app_id}`)
      seen.add(a.app_id)
      if (typeof a.dir_exists !== 'boolean') p.push(`application ${a.app_id} needs dir_exists boolean`)
    }
  }
  if (!isObj(e.followups) || !Array.isArray(e.followups.ways)) p.push('entities.followups.ways must be a list')
  if (!isObj(e.network)) p.push('entities.network must be an object')
  if (!isObj(e.mail)) p.push('entities.mail must be an object')
  if (!isObj(e.rules)) p.push('entities.rules must be an object')
  if (!isObj(e.bank)) p.push('entities.bank must be an object')
  if (!isObj(e.model)) p.push('entities.model must be an object')

  // Role buckets, the brief line and the For you pipeline must all come from the same role rows.
  const c = countsFromRoles(e.roles ?? [])
  const jobs = pr.jobs ?? {}
  if (!Array.isArray(jobs.tabs)) p.push('projections.jobs.tabs must be a list')
  else {
    const tabs = Object.fromEntries(jobs.tabs.map((t) => [t.id, t.count]))
    for (const id of TABS) if (tabs[id] !== c[id]) p.push(`jobs tab ${id} is ${tabs[id]} but responsibilities give ${c[id]}`)
    if (jobs.total !== c.total) p.push(`jobs total is ${jobs.total}, roles are ${c.total}`)
  }
  const b = pr.brief?.roles ?? {}
  for (const k of ['total', 'new', 'worth', 'ready', 'sent', 'back', 'later', 'aside', 'to_send', 'overdue', 'waiting', 'replied', 'saved', 'held', 'skipped', 'closed', 'other']) {
    if (b[k] !== c[k]) p.push(`brief.roles.${k} is ${b[k]}, canonical is ${c[k]}`)
  }
  if (c.total !== c.new + c.worth + c.ready + c.sent + c.back + c.later + c.aside) p.push('role counts do not sum to total')
  if (c.aside !== c.held + c.skipped + c.closed + c.other) p.push('aside counts do not partition')
  const pipe = pr.foryou?.pipeline ?? {}
  if (pipe.decide !== c.new + c.worth) p.push(`foryou decide is ${pipe.decide}, new+worth is ${c.new + c.worth}`)
  if (pipe.ready !== c.ready || pipe.sent !== c.sent || pipe.back !== c.back) p.push('foryou pipeline differs from the jobs tabs')

  // Follow-ups and the Network summary.
  const net = e.network?.counts ?? {}
  const np = pr.network ?? {}
  for (const k of ['people', 'dueNow', 'overdue', 'talking', 'waiting', 'stale', 'start', 'closed']) {
    if (np[k] !== net[k]) p.push(`projections.network.${k} is ${np[k]}, canonical is ${net[k]}`)
  }
  const fp = pr.foryou?.people ?? {}
  if (fp.total !== net.people || fp.overdue !== net.overdue || fp.dueNow !== net.dueNow || fp.talking !== net.talking) p.push('foryou people differs from the network summary')
  const ways = e.followups?.ways ?? []
  const openWays = ways.filter((w) => w.state === 'open').length
  const overdueWays = ways.filter((w) => w.state === 'open' && w.overdue).length
  if (e.followups?.counts?.open !== openWays || e.followups?.counts?.overdue !== overdueWays) p.push('followup counts differ from the way rows')

  // Mail: to_decide is the union of the three needs; a message can need a decision for two reasons at once (e.g. a
  // rule-flagged suspicious reply with no settled match), so the union lies between the largest need and their sum.
  const m = e.mail ?? {}
  for (const k of ['records', 'noise', 'tied', 'unsorted', 'ambiguous', 'unmatched_replies', 'suspicious', 'to_decide']) if (!int(m[k])) p.push(`entities.mail.${k} must be a whole number`)
  const mailSum = (m.unsorted ?? 0) + (m.unmatched_replies ?? 0) + (m.suspicious ?? 0)
  const mailMax = Math.max(m.unsorted ?? 0, m.unmatched_replies ?? 0, m.suspicious ?? 0)
  if (m.to_decide < mailMax || m.to_decide > mailSum) p.push(`mail to_decide (${m.to_decide}) must be the union of unsorted, unmatched replies and suspicious (between ${mailMax} and ${mailSum})`)
  const mp = pr.mail ?? {}
  for (const k of ['to_decide', 'unsorted', 'ambiguous', 'unmatched_replies', 'suspicious', 'records']) if (mp[k] !== m[k]) p.push(`projections.mail.${k} differs from entities.mail.${k}`)
  const bm = pr.brief?.mail ?? {}
  if (bm.to_decide !== m.to_decide) p.push('brief mail to_decide differs from the mail summary')

  // Rules, bank and model wiring.
  const rules = e.rules ?? {}
  if (!int(rules.standing) || !int(rules.right_to_work) || !int(rules.voice) || !int(rules.nameable)) p.push('entities.rules needs four whole-number section counts')
  if (pr.rules?.standing !== rules.standing || pr.rules?.right_to_work !== rules.right_to_work || pr.rules?.voice !== rules.voice || pr.rules?.nameable !== rules.nameable) p.push('rules projection differs from entities.rules')
  if (!int(e.bank?.entries)) p.push('entities.bank.entries must be a whole number')
  if (pr.bank?.total !== e.bank?.entries || pr.bank?.revision !== e.bank?.revision) p.push('bank projection differs from entities.bank')
  if (!int(e.model?.revision)) p.push('entities.model.revision must be a whole number')
  if (pr.model?.revision !== e.model?.revision) p.push('model projection differs from entities.model')
  // A bank may lag the model (model edits do not rewrite the bank); it must never be ahead of it. The audit warns when
  // the two differ, so a lagging bank is visible without making every model edit invalidate the canonical state.
  if (e.bank?.model_revision !== null && e.bank?.model_revision !== undefined && e.bank.model_revision > 0 && e.model?.revision > 0 && e.bank.model_revision > e.model.revision) p.push(`bank model_revision is ${e.bank.model_revision}, newer than model revision ${e.model.revision}`)

  for (const [name, fn] of [['digest', stateDigest], ['checksum', stateChecksum]]) {
    if (state[name] !== fn(state)) p.push(`${name} does not match the state`)
  }
  return p
}

/** A JSON Schema (2020-12) for the canonical state, an entity summary for docs/tools, and the event vocabulary. */
export function schemaDocument() {
  const countKeys = ['total', 'new', 'worth', 'ready', 'sent', 'back', 'later', 'aside', 'to_send', 'overdue', 'waiting', 'replied', 'saved', 'held', 'skipped', 'closed', 'other']
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://haxjobs.local/schema/campaign-state-1.json',
    title: 'HaxJobs canonical campaign state',
    description: 'Plan 035. Built deterministically by `hj data rebuild` from the campaign files. The event envelope and per-event rules are validated by hj/lib/timeline.mjs; this schema defines the canonical entities and projections.',
    type: 'object',
    required: ['schema', 'at', 'campaign', 'sources', 'entities', 'projections', 'digest', 'checksum'],
    properties: {
      schema: { const: STATE_SCHEMA },
      at: { type: 'string', pattern: ISO.source },
      campaign: { type: 'string', minLength: 1 },
      sources: {
        type: 'object', required: ['timeline', 'model', 'bank'],
        properties: { timeline: { type: 'object', required: ['lines', 'sha256'] }, model: { type: 'object', required: ['revision'] }, bank: { type: 'object', required: ['revision', 'entries'] } },
      },
      entities: {
        type: 'object', required: ['roles', 'applications', 'contacts', 'followups', 'network', 'mail', 'rules', 'bank', 'model'],
        properties: {
          roles: { type: 'array', items: { $ref: '#/$defs/Role' } },
          applications: { type: 'array', items: { $ref: '#/$defs/Application' } },
          contacts: { type: 'array', items: { type: 'object', required: ['id'] } },
          followups: { type: 'object', required: ['ways', 'counts'], properties: { ways: { type: 'array', items: { $ref: '#/$defs/Followup' } }, counts: { type: 'object' } } },
          network: { type: 'object', required: ['counts'] },
          mail: { $ref: '#/$defs/MailSummary' },
          rules: { type: 'object', required: ['standing', 'right_to_work', 'voice', 'nameable'] },
          bank: { type: 'object', required: ['revision', 'entries'] },
          model: { type: 'object', required: ['revision', 'objects'] },
        },
      },
      projections: {
        type: 'object', required: ['brief', 'jobs', 'foryou', 'network', 'mail', 'rules', 'bank', 'model'],
        properties: {
          brief: { type: 'object', required: ['roles', 'mail'], properties: { roles: { type: 'object', required: countKeys, properties: Object.fromEntries(countKeys.map((k) => [k, { type: 'integer', minimum: 0 }])) }, mail: { type: 'object', required: ['to_decide'] } } },
          jobs: { type: 'object', required: ['tabs', 'total'], properties: { tabs: { type: 'array', items: { type: 'object', required: ['id', 'label', 'count'], properties: { id: { enum: TABS }, count: { type: 'integer', minimum: 0 } } } }, total: { type: 'integer', minimum: 0 } } },
          foryou: { type: 'object', required: ['pipeline', 'people'] },
          network: { type: 'object', required: ['people', 'overdue', 'dueNow', 'talking'] },
          mail: { type: 'object', required: ['to_decide', 'records'] },
          rules: { type: 'object' },
          bank: { type: 'object' },
          model: { type: 'object' },
        },
      },
      digest: { type: 'string', pattern: '^[a-f0-9]{64}$' },
      checksum: { type: 'string', pattern: '^[a-f0-9]{64}$' },
    },
    $defs: {
      Role: {
        type: 'object', required: ['app_id', 'source', 'tab', 'state'],
        properties: {
          app_id: { type: 'string', pattern: APP_ID.source }, company: { type: ['string', 'null'] }, role: { type: ['string', 'null'] },
          source: { enum: ['timeline', 'watch'] }, tab: { enum: TABS }, state: { enum: ROLE_STATES },
          verdict: { enum: ['APPLY', 'MAYBE', 'SKIP', null] }, score: { type: ['number', 'null'] },
          to_send: { type: 'boolean' }, overdue: { type: 'boolean' }, first_seen_at: { type: ['string', 'null'] }, due: { type: ['string', 'null'] },
        },
      },
      Application: {
        type: 'object', required: ['app_id', 'dir_exists', 'role_exists'],
        properties: { app_id: { type: 'string', pattern: APP_ID.source }, dir_exists: { type: 'boolean' }, role_exists: { type: 'boolean' }, files: { type: 'integer', minimum: 0 }, scored: { type: 'boolean' }, staged: { type: 'boolean' }, submitted: { type: 'boolean' } },
      },
      Followup: {
        type: 'object', required: ['app_id', 'state', 'overdue'],
        properties: { app_id: { type: 'string' }, state: { enum: ['open', 'closed', 'binned'] }, due: { type: ['string', 'null'] }, overdue: { type: 'boolean' }, actor: { enum: ['agent', 'owner', null] } },
      },
      MailSummary: {
        type: 'object', required: ['records', 'noise', 'tied', 'unsorted', 'ambiguous', 'unmatched_replies', 'suspicious', 'to_decide'],
        properties: Object.fromEntries(['records', 'noise', 'non_noise', 'tied', 'by_timeline', 'logged', 'ambiguous', 'unsorted', 'unmatched_replies', 'suspicious', 'to_decide'].map((k) => [k, { type: 'integer', minimum: 0 }])),
      },
    },
    'x-event-vocabulary': Object.keys(EVENTS),
    'x-count-invariants': [
      'jobs tabs = roles by tab; jobs.total = roles.length',
      'brief.roles = jobs tabs + to_send/overdue + aside partition (held+skipped+closed+other)',
      'foryou.pipeline.decide = new + worth; ready/sent/back = jobs tabs',
      'foryou.people = network summary; network overdue = stale + late waiting (due < today)',
      'mail.to_decide is the union of unsorted, unmatched_replies and suspicious (categories may overlap); ambiguous is a placement flag, not an addend',
      'rules counts from the manifest person_rules file; bank entries/revision from answer_bank; model revision from applicant_model',
    ],
  }
}
