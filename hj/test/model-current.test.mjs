// Plan 028 slice 5: the model says what is current. Field-level usage and freshness, the campaign links, and the
// stale interview window / missing Mitie current work that the owner found.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { loadModel } from '../lib/model.mjs'
import { loadProfiles } from '../lib/profile.mjs'
import { paths } from '../lib/root.mjs'
import { modelAudit } from '../lib/modelaudit.mjs'
import { checkModelling } from '../lib/modelling.mjs'
import { modelSet } from '../lib/modelset.mjs'
import { makeOwner } from '../../lab/fixtures/make.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const NOW = new Date('2026-12-09T12:00:00Z')

function stalePerson() {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-current-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  const source = { id: 'source/old', values: { kind: 'document', date: '2026-09-27', where: 'a career graph', summary: 'an old note' }, meta: { default: { source: 'source/old', status: 'document_reported', usage: 'history_only' } }, history: [] }
  const availability = {
    id: 'person/availability',
    values: {
      employment_status: { current_employer: null, form_answer: 'None', since: '2026-11' },
      earliest_start: 'Available immediately.',
      interview_times: 'Weekdays 13:00-18:00 UK time',
    },
    meta: {
      default: { source: 'source/old', status: 'user_reported', usage: 'form_only' },
      employment_status: { source: 'source/old', status: 'user_reported', usage: 'usable' },
      interview_times: { source: 'source/old', status: 'document_reported', usage: 'history_only', usage_note: 'historical_preference' },
    },
    history: [],
  }
  for (const [rel, obj] of Object.entries({ 'source/old.json': source, 'person/availability.json': availability })) {
    const file = join(made.dir, 'model', rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, JSON.stringify(obj, null, 2))
  }
  const b = build({ root: made.dir })
  assert.deepEqual(b.problems, [])
  writeFileSync(paths(made.dir).model, b.text)
  writeFileSync(join(made.dir, 'campaign', 'model-links.json'), JSON.stringify({ schema: 'haxjobs.model-links/1', links: [{ rule: '28', date: '2026-12-08', paths: ['person/availability.work_schedule', 'person/availability.employment_status.current_employer'] }] }, null, 2))
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

test('028 current: a historical field and a rule with no current model fact are reported', () => {
  const p = stalePerson()
  try {
    writeFileSync(join(p.dir, 'campaign', 'profiles.json'), JSON.stringify({ schema: 'hax.profiles/1', profiles: [{ id: 'support', name: 'IT support', kind: 'office', covers: ['IT Support'], lead_with: ['person/availability'], cv: [] }] }, null, 2))
    writeFileSync(join(p.dir, 'campaign', 'model-links.json'), JSON.stringify({ schema: 'haxjobs.model-links/1', links: [
      { rule: '28', date: '2026-12-08', paths: ['person/availability.work_schedule', 'person/availability.employment_status.current_employer'] },
      { rule: 'timeline:mitie', timeline: { event: 'strategy/observed', contains: 'mitie' }, paths: ['person/availability.work_schedule'] },
    ] }, null, 2))
    const a = modelAudit(p.dir, { now: NOW })
    assert.ok(a.historical.some((h) => h.path === 'person/availability.interview_times' && h.usage === 'history_only'), JSON.stringify(a.historical.slice(0, 3)))
    const cross = a.cross.map((x) => `${x.rule}:${x.path}:${x.problem}`)
    assert.ok(cross.includes('28:person/availability.work_schedule:missing'), cross.join('\n'))
    assert.ok(cross.includes('28:person/availability.employment_status.current_employer:missing'), cross.join('\n'))
    assert.ok(cross.includes('timeline:mitie:person/availability.work_schedule:timeline_missing'), cross.join('\n'))
    assert.ok(cross.includes('profile:support:person/availability:historical'), cross.join('\n'))
    assert.equal(a.summary.cross, 4)
  } finally {
    p.done()
  }
})

test('028 current: recording the current work clears the cross-store finding and keeps the history', () => {
  const p = stalePerson()
  try {
    writeFileSync(join(p.dir, 'campaign', 'timeline.jsonl'), JSON.stringify({ ts: '2026-12-08T12:00:00Z', event: 'strategy/observed', app_id: '2026-11-23-mitie-cleaning-and-waste-operative-106910', observation: 'the owner accepted the mitie offer, 14:00 to 22:00' }) + '\n')
    writeFileSync(join(p.dir, 'campaign', 'model-links.json'), JSON.stringify({ schema: 'haxjobs.model-links/1', links: [
      { rule: '28', date: '2026-12-08', paths: ['person/availability.work_schedule', 'person/availability.employment_status.current_employer'] },
      { rule: 'timeline:mitie', timeline: { event: 'strategy/observed', contains: 'mitie' }, paths: ['person/availability.work_schedule'] },
    ] }, null, 2))
    const source = 'owner, 2026-12-08: i have accepted the mitie offer but i still need to keep looking for better shifts'
    const first = modelSet(p.dir, { path: 'person/availability.work_schedule', value: 'Mitie, Amazon DHA2, 14:00 to 22:00, four on two off', source, sourceName: 'mitie', why: 'record the current work', usage: 'usable', status: 'user_reported', date: '2026-12-09' })
    assert.equal(first.ok, true, first.error)
    const second = modelSet(p.dir, { path: 'person/availability.employment_status', value: { current_employer: 'Mitie', form_answer: 'Mitie', since: '2026-12-08' }, sourceId: first.source, why: 'record the current employer', usage: 'usable', status: 'user_reported', date: '2026-12-09' })
    assert.equal(second.ok, true, second.error)
    const a = modelAudit(p.dir, { now: NOW })
    assert.equal(a.cross.length, 0, JSON.stringify(a.cross))
    assert.ok(a.historical.some((h) => h.path === 'person/availability.interview_times'))
    const model = loadModel(p.dir)
    assert.equal(model.objects['person/availability'].values.work_schedule, 'Mitie, Amazon DHA2, 14:00 to 22:00, four on two off')
  } finally {
    p.done()
  }
})

test('028 current: the owner fixture, with the Mitie work recorded in its copy, has no cross-store finding and keeps its interview window historical', () => {
  // Independent of which model the repository holds (028 review M1): the Mitie state is built here, in the copy, the
  // way the owner will record it on live, and never read from the committed model.
  const home = mkdtempSync(join(tmpdir(), 'hj-model-current-owner-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const made = makeOwner({ home, from: ROOT })
    writeFileSync(join(made.folder, 'campaign', 'model-links.json'), JSON.stringify({ schema: 'haxjobs.model-links/1', links: [{ rule: '28', date: '2026-12-08', paths: ['person/availability.work_schedule', 'person/availability.employment_status.current_employer'] }] }, null, 2))
    const before = modelAudit(made.folder, { now: NOW })
    assert.ok(before.historical.some((h) => h.path === 'person/availability.interview_times' && h.usage === 'history_only'))
    const values = loadModel(made.folder).objects['person/availability'].values
    if (values.employment_status?.current_employer !== 'Mitie') {
      assert.ok(before.cross.some((x) => x.rule === '28' && x.problem === 'missing'), JSON.stringify(before.cross))
      const source = 'owner, 2026-12-08: i have accepted the mitie offer but i still need to keep looking for better shifts cos the mitie shift isnt optimal for me 2pm to 10pm'
      const first = modelSet(made.folder, { path: 'person/availability.work_schedule', value: 'Mitie, Amazon DHA2, 14:00 to 22:00, four on two off', source, sourceName: 'mitie', why: 'record the current work; person-rules rule 28', usage: 'usable', status: 'user_reported', date: '2026-12-09' })
      assert.equal(first.ok, true, first.error)
      const second = modelSet(made.folder, { path: 'person/availability.employment_status', value: { current_employer: 'Mitie', form_answer: 'Mitie', since: '2026-12-08' }, sourceId: first.source, why: 'record the current employer; person-rules rule 28', usage: 'usable', status: 'user_reported', date: '2026-12-09' })
      assert.equal(second.ok, true, second.error)
    }
    const a = modelAudit(made.folder, { now: NOW })
    assert.equal(a.cross.length, 0, JSON.stringify(a.cross))
    assert.ok(a.historical.some((h) => h.path === 'person/availability.interview_times' && h.usage === 'history_only'))
    const model = loadModel(made.folder)
    assert.match(model.objects['person/availability'].values.work_schedule, /Mitie/)
    assert.equal(model.objects['person/availability'].values.employment_status.current_employer, 'Mitie')
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 current: a route cannot rest on a history_only field', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-current-plan-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const made = makeOwner({ home, from: ROOT })
    const model = loadModel(made.folder)
    const audit = modelAudit(made.folder, { now: NOW })
    const blocks = audit.blocks.map((b) => ({ block: b.block, state: b.state, action: b.state === 'rich' ? 'none' : b.action, ...(b.state === 'rich' ? {} : { why: 'a reason' }) }))
    const plan = {
      schema: 'haxjobs.modelling/1', revision: 1, written: NOW.toISOString(), model_revision: model.revision,
      headline: 'A test plan for a route',
      blocks,
      voices: { selected: ['market', 'route'], why: { market: 'the market', route: 'the route' }, contributions: { market: 'market words', route: 'route words' }, missing: [], raised: [] },
      route: [{ step: 1, aim: 'A first step', profile: 'ai-agents', from: ['person/availability.interview_times'], why: 'a test', expect: { kind: 'positive', at_least: 1, of: 10, days: 42 }, review_at: '2027-01-20', status: 'testing' }],
      search: { profiles: ['ai-agents'], titles: [], places: [] }, gaps: [], would_change: [],
    }
    const problems = checkModelling(made.folder, plan, { model, profiles: loadProfiles(made.folder), audit })
    assert.ok(problems.some((x) => x.includes('history_only')), problems.join('\n'))
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('028 review N1: a form-only field is current, listed apart from history, and a rule may rest on it', () => {
  const p = stalePerson()
  try {
    const set = modelSet(p.dir, { path: 'person/availability.work_schedule', value: 'Mitie, 14:00 to 22:00', source: 'owner, 2026-12-08: the mitie shift', sourceName: 'mitie', why: 'a test', usage: 'form_only', status: 'user_reported', date: '2026-12-09' })
    assert.equal(set.ok, true, set.error)
    const emp = modelSet(p.dir, { path: 'person/availability.employment_status', value: { current_employer: 'Mitie', form_answer: 'Mitie', since: '2026-12-08' }, sourceId: set.source, why: 'a test', usage: 'usable', status: 'user_reported', date: '2026-12-09' })
    assert.equal(emp.ok, true, emp.error)
    const a = modelAudit(p.dir, { now: NOW })
    assert.equal(a.cross.length, 0, JSON.stringify(a.cross))
    assert.ok(a.historical.every((h) => h.usage !== 'form_only'), JSON.stringify(a.historical))
    assert.ok(a.form_only.some((h) => h.path === 'person/availability.work_schedule'))
  } finally {
    p.done()
  }
})
