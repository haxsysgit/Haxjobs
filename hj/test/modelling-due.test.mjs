// Plan 025 reworked slice 3: the modelling plan is due when its route fails, its review date passes, the model moves,
// onboarding finishes with no plan, or the person asks. Brief and next name it; an unagreed plan is named as a gate.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { paths } from '../lib/root.mjs'
import { modelAudit } from '../lib/modelaudit.mjs'
import { modellingDue, modellingSet } from '../lib/modelling.mjs'
import { modelSet } from '../lib/modelset.mjs'
import { asBriefText, brief } from '../lib/state.mjs'
import { asNextText, nextSteps } from '../lib/next.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')
const NOW = new Date('2026-12-09T12:00:00Z')
const PLAN_NOW = new Date('2026-12-01T09:00:00Z')

const meta = { default: { source: 'source/new', status: 'user_reported', usage: 'usable' } }
const object = (id, values) => ({ id, values, meta, history: [] })
const OBJECTS = {
  'source/new.json': { id: 'source/new', values: { kind: 'owner_said', date: '2026-11-30', where: 'a note', summary: 'a fresh source' }, meta: { default: { source: 'source/new', status: 'user_reported', usage: 'usable' } }, history: [] },
  'person/identity.json': object('person/identity', { full_name: 'Ada Example', given_name: 'Ada', family_name: 'Example' }),
  'person/contact.json': object('person/contact', { email: 'ada@example.com', city: 'Manchester', country: 'United Kingdom' }),
  'person/right-to-work.json': object('person/right-to-work', { public_wording: 'full right to work in the UK' }),
  'person/availability.json': object('person/availability', { employment_status: { current_employer: 'Acme', form_answer: 'Employed', since: '2026-01-01' }, earliest_start: 'next month' }),
  'preference/location.json': object('preference/location', { home: 'Manchester', places: ['Manchester'] }),
  'preference/pay.json': object('preference/pay', { on_forms: 'Open to discussion', floor: 30000 }),
  'preference/contract.json': object('preference/contract', { type: 'permanent' }),
  'experience/acme.json': object('experience/acme', { employer: 'Acme', title: 'Engineer', summary: 'Built the thing.' }),
  'project/booking-app.json': object('project/booking-app', { name: 'Booking app', purpose: 'Halls book rooms.' }),
  'achievement/booking-app-shipped.json': object('achievement/booking-app-shipped', { of: 'project/booking-app', title: 'Booking app shipped', summary: 'It is in use.', details: [{ key: 'in-use', text: 'The hall team uses it.', skills: ['skill/javascript'], themes: ['llm-applications'] }] }),
  'skill/javascript.json': object('skill/javascript', { name: 'JavaScript', kind: 'language', themes: ['llm-applications'] }),
  'view/direction.json': object('view/direction', { topic: 'direction', words: 'I want to build things that are used.', said_on: '2026-12-01' }),
  'gap/usage.json': object('gap/usage', { what: 'No usage numbers', kind: 'information_missing' }),
}

function planFor(dir, over = {}) {
  const audit = modelAudit(dir)
  const blocks = audit.blocks.map((b) => ({ block: b.block, state: b.state, action: b.state === 'rich' ? 'none' : b.action, ...(b.state === 'rich' ? {} : { why: `fill the ${b.block} block` }) }))
  const base = {
    schema: 'haxjobs.modelling/1', headline: 'A plan for the support step',
    blocks,
    voices: { selected: ['market', 'route'], why: { market: 'the market', route: 'the route' }, contributions: { market: 'support roles exist', route: 'support first' }, missing: [], raised: [] },
    route: [{ step: 1, aim: 'A first-line support role', profile: 'support', from: ['experience/acme', 'profile:support'], why: 'The support step is reachable now.', expect: { kind: 'positive', at_least: 1, of: 3, days: 42 }, review_at: '2027-01-20', status: 'testing' }],
    search: { profiles: ['support'], titles: ['IT Support'], places: ['Manchester'] },
    gaps: [], would_change: [],
  }
  return { ...base, ...over }
}

function person({ plan = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hj-modelling-due-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  for (const [rel, obj] of Object.entries(OBJECTS)) {
    const file = join(made.dir, 'model', rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(obj, null, 2))
  }
  const b = build({ root: made.dir })
  assert.deepEqual(b.problems, [])
  writeFileSync(paths(made.dir).model, b.text)
  const profiles = { schema: 'hax.profiles/1', profiles: [{ id: 'support', name: 'IT support', kind: 'office', covers: ['IT Support'], lead_with: ['experience/acme'], cv: [] }] }
  writeFileSync(join(made.dir, 'campaign', 'profiles.json'), JSON.stringify(profiles, null, 2))
  writeFileSync(join(made.dir, 'elicitation.json'), JSON.stringify({ schema: 'haxjobs.elicitation/1', person: 'ada', goal: { text: 'Get an IT support role', source: 'person', confirmed: true }, hypotheses: [], questions: [], strategy: { id: 'first', status: 'draft', at: '2026-12-01T00:00:00.000Z' } }))
  if (plan) modellingSet(made.dir, planFor(made.dir), { by: 'agent', model: 'deepseek-flash', now: PLAN_NOW })
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const line = (e) => JSON.stringify({ campaign_id: 'ada-1', model_revision: 0, by: 'agent', model: 'deepseek-flash', ...e }) + '\n'
const scored = (app) => ({ ts: '2026-12-02T09:00:00Z', event: 'role/scored', app_id: app, company: 'Acme', role: 'IT Support', url: `https://jobs.example.com/${app}`, first_seen_at: '2026-12-01', verdict: 'APPLY', score: 60, profile: 'support' })
const submitted = (app) => ({ ts: '2026-12-02T10:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-12-02', treatment: 'T1', source: 'traverse:acme', first_seen_at: '2026-12-01' })
const positive = (app) => ({ ts: '2026-12-03T09:00:00Z', event: 'response/received', app_id: app, kind: 'interview', received_at: '2026-12-03' })

test('025 due: no plan after onboarding, and a fresh plan is not due', () => {
  const p = person({ plan: false })
  try {
    const r = modellingDue(p.dir, { now: NOW })
    assert.equal(r.due, true)
    assert.deepEqual(r.reasons.map((x) => x.kind), ['no_plan'])
  } finally {
    p.done()
  }
  const q = person()
  try {
    const r = modellingDue(q.dir, { now: NOW })
    assert.equal(r.due, false)
    assert.equal(r.plan.agreed, null)
  } finally {
    q.done()
  }
})

test('025 due: a model change makes the plan stale, and a failed expectation makes it due', () => {
  const p = person()
  try {
    const changed = modelSet(p.dir, { path: 'person/identity.preferred_name', value: 'Ada B', sourceId: 'source/new', why: 'a test change' })
    assert.equal(changed.ok, true, changed.error)
    const stale = modellingDue(p.dir, { now: NOW })
    assert.equal(stale.due, true)
    assert.ok(stale.reasons.some((x) => x.kind === 'model_changed'))
  } finally {
    p.done()
  }

  const q = person()
  try {
    const events = [scored('2026-12-01-acme-support-1'), scored('2026-12-01-acme-support-2'), scored('2026-12-01-acme-support-3'), submitted('2026-12-01-acme-support-1'), submitted('2026-12-01-acme-support-2'), submitted('2026-12-01-acme-support-3')]
    appendFileSync(join(q.dir, 'campaign', 'timeline.jsonl'), events.map(line).join(''))
    const failed = modellingDue(q.dir, { now: NOW })
    assert.equal(failed.due, true)
    assert.ok(failed.reasons.some((x) => x.kind === 'expectation_failed'), JSON.stringify(failed.reasons))
    appendFileSync(join(q.dir, 'campaign', 'timeline.jsonl'), line(positive('2026-12-01-acme-support-1')))
    const met = modellingDue(q.dir, { now: NOW })
    assert.equal(met.due, false, JSON.stringify(met.reasons))
  } finally {
    q.done()
  }
})

test('025 due: a review date that passed, a step marked failed, and the person asking', () => {
  const p = person()
  try {
    // The plan's review date is 2027-01-20; a plan written with a past one is due on its review.
    modellingSet(p.dir, planFor(p.dir, { route: [{ ...planFor(p.dir).route[0], review_at: '2026-12-02' }] }), { by: 'agent', model: 'deepseek-flash', now: PLAN_NOW })
    const review = modellingDue(p.dir, { now: NOW })
    assert.ok(review.reasons.some((x) => x.kind === 'review_due'), JSON.stringify(review.reasons))
    modellingSet(p.dir, planFor(p.dir, { route: [{ ...planFor(p.dir).route[0], status: 'failed' }] }), { by: 'agent', model: 'deepseek-flash', now: PLAN_NOW })
    const failed = modellingDue(p.dir, { now: NOW })
    assert.ok(failed.reasons.some((x) => x.kind === 'step_failed'), JSON.stringify(failed.reasons))
    assert.ok(modellingDue(p.dir, { now: NOW, asked: true }).reasons.some((x) => x.kind === 'asked'))
  } finally {
    p.done()
  }
})

test('025 due: brief and next name it, and name an unagreed plan as a gate', () => {
  const p = person()
  try {
    const b = brief(p.dir, { now: NOW })
    assert.equal(b.modelling.due, false)
    assert.match(asBriefText(b), /not agreed yet/)
    const n = nextSteps(p.dir, { now: NOW })
    assert.match(asNextText(n), /not agreed yet/)
    // A past review makes both name the plan as due.
    modellingSet(p.dir, planFor(p.dir, { route: [{ ...planFor(p.dir).route[0], review_at: '2026-12-02' }] }), { by: 'agent', model: 'deepseek-flash', now: PLAN_NOW })
    const due = brief(p.dir, { now: NOW })
    assert.equal(due.modelling.due, true)
    assert.match(asBriefText(due), /Modelling: due/)
    assert.match(asNextText(nextSteps(p.dir, { now: NOW })), /modelling plan is due/)
  } finally {
    p.done()
  }
})

test('025 due: the CLI and the MCP tool answer', async () => {
  const p = person()
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const json = JSON.parse(execFileSync(process.execPath, [CLI, 'modelling', 'due', '--json', '--asked'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(json.due, true)
    assert.ok(json.reasons.some((x) => x.kind === 'asked'))
    const text = execFileSync(process.execPath, [CLI, 'modelling', 'due', '--asked'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(text, /The modelling plan is due/)
    const s = await start(p)
    try {
      await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
      const tools = (await s.send('tools/list', {})).result.tools.map((x) => x.name)
      assert.ok(tools.includes('modelling_due'))
      const body = JSON.parse((await s.send('tools/call', { name: 'modelling_due', arguments: { asked: true } })).result.content[0].text)
      assert.equal(body.due, true)
    } finally {
      s.stop()
    }
  } finally {
    p.done()
  }
})

function start(p) {
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [SERVER], { cwd: p.dir, env: { ...process.env, HAXJOBS_HOME: p.home }, stdio: ['pipe', 'pipe', 'pipe'] })
    const waiting = new Map()
    let next = 1
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m
      try { m = JSON.parse(line) } catch { return }
      const w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); w(m) }
    })
    const send = (method, params) => new Promise((res) => {
      const id = next++
      waiting.set(id, res)
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
    resolve({ send, stop: () => proc.kill() })
  })
}
