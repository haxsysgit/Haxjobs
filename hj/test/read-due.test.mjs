// Plan 025 slice 4: when the read is written again. `hj read due` is true after onboarding finishes with no read,
// after 10 new submissions since the last revision, after 5 rejections in the same profile, when the person changes a
// preference, and when the person asks; `hj brief` and `hj next` name it. Written before the code.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { readDue, readSet } from '../lib/read.mjs'
import { brief, asBriefText } from '../lib/state.mjs'
import { asNextText, nextSteps } from '../lib/next.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const NOW = new Date('2026-12-09T12:00:00Z')

const MODEL = {
  schema: 'hax.model/2', revision: 3, themes: [], changes: [],
  objects: { 'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'full right to work in the UK' }, meta: { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }, history: [] } },
}
const PROFILES = {
  schema: 'hax.profiles/1',
  profiles: [{ id: 'support', name: 'IT support', kind: 'office', covers: ['Support Analyst'], lead_with: ['person/right-to-work.public_wording'], cv: [] }],
}
const READ = {
  schema: 'haxjobs.read/1',
  headline: 'Ada is ready for a first IT support role',
  situation: [{ text: 'Ada has full right to work in the UK.', cites: ['person/right-to-work.public_wording'] }],
  needs_now: [{ text: 'A first paid role on a service desk.', cites: [], inferred: true }],
  route: [{ step: 1, aim: 'IT support or service desk in Manchester', why: 'It is reachable now.', evidence: ['person: experience/helpdesk'], until: 'first offer or 6 weeks' }],
  search: { profiles: ['support'], titles: ['IT Support'], places: ['Manchester'] },
  would_change: ['A software offer would move the route on'],
}

function person({ done = true } = {}) {
  const home = mkdtempSync(join(tmpdir(), 'hj-read-due-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  writeFileSync(join(made.dir, 'model', 'build.json'), JSON.stringify(MODEL, null, 2))
  mkdirSync(join(made.dir, 'campaign'), { recursive: true })
  writeFileSync(join(made.dir, 'campaign', 'profiles.json'), JSON.stringify(PROFILES, null, 2))
  const manifest = JSON.parse(readFileSync(join(made.dir, 'hax.person.json'), 'utf8'))
  writeFileSync(join(made.dir, 'onboarding.json'), JSON.stringify({ schema: 'haxjobs.onboarding/1', person: manifest.person.id, state: done ? 'done' : 'material', started: '2026-12-01', updated: '2026-12-01', questions_asked: 0 }))
  return {
    home, dir: made.dir, campaign: manifest.campaign.id,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const base = (e) => ({
  campaign_id: '', model_revision: 0, by: 'agent', model: 'deepseek-flash', ...e,
})
const writeEvents = (p, events) => appendFileSync(join(p.dir, 'campaign', 'timeline.jsonl'), events.map((e) => `${JSON.stringify(base({ campaign_id: p.campaign, ...e }))}\n`).join(''))
const scored = (app, profile = 'support') => ({ ts: '2026-12-01T08:00:00Z', event: 'role/scored', app_id: app, company: 'Acme', role: 'Support Analyst', url: `https://jobs.example.com/${app}`, first_seen_at: '2026-12-01', verdict: 'APPLY', score: 60, profile })
const submitted = (app, ts) => ({ ts, event: 'application/submitted', app_id: app, submitted_at: ts.slice(0, 10), treatment: 'T1', source: 'traverse:acme', first_seen_at: '2026-12-01' })
const rejected = (app, ts) => ({ ts, event: 'response/received', app_id: app, kind: 'rejection', received_at: ts.slice(0, 10) })
const setRead = (p) => readSet(p.dir, READ, { by: 'agent', model: 'deepseek-flash', now: new Date('2026-12-01T09:00:00Z') })

test('025 due: after onboarding finishes with no read, and not before', () => {
  const p = person({ done: false })
  try {
    assert.equal(readDue(p.dir, { now: NOW }).due, false)
    writeFileSync(join(p.dir, 'onboarding.json'), JSON.stringify({ schema: 'haxjobs.onboarding/1', person: 'ada', state: 'done', started: '2026-12-01', updated: '2026-12-01', questions_asked: 0 }))
    const r = readDue(p.dir, { now: NOW })
    assert.equal(r.due, true)
    assert.deepEqual(r.reasons.map((x) => x.kind), ['no_read'])
    assert.equal(r.onboarding, 'done')
  } finally {
    p.done()
  }
})

test('025 due: a fresh read is not due, and 10 submissions after it are', () => {
  const p = person()
  try {
    setRead(p)
    assert.equal(readDue(p.dir, { now: NOW }).due, false)
    writeEvents(p, [scored('2026-12-01-acme-support')])
    for (let i = 0; i < 9; i++) writeEvents(p, [submitted(`2026-12-01-acme-support-${i}`, `2026-12-02T0${i}:00:00Z`)])
    assert.equal(readDue(p.dir, { now: NOW }).due, false, 'nine is not ten')
    writeEvents(p, [submitted('2026-12-01-acme-support-9', '2026-12-02T09:00:00Z')])
    const r = readDue(p.dir, { now: NOW })
    assert.equal(r.due, true)
    assert.deepEqual(r.reasons.map((x) => [x.kind, x.count]), [['submitted', 10]])
  } finally {
    p.done()
  }
})

test('025 due: five rejections in the same profile are a pattern; four are not', () => {
  const p = person()
  try {
    setRead(p)
    const events = []
    for (let i = 0; i < 5; i++) events.push(scored(`2026-12-01-acme-support-${i}`))
    for (let i = 0; i < 4; i++) events.push(rejected(`2026-12-01-acme-support-${i}`, '2026-12-02T09:00:00Z'))
    writeEvents(p, events)
    assert.equal(readDue(p.dir, { now: NOW }).due, false)
    writeEvents(p, [rejected('2026-12-01-acme-support-4', '2026-12-03T09:00:00Z')])
    const r = readDue(p.dir, { now: NOW })
    assert.equal(r.due, true)
    const reason = r.reasons.find((x) => x.kind === 'rejections')
    assert.equal(reason.profile, 'support')
    assert.equal(reason.count, 5)
  } finally {
    p.done()
  }
})

test('025 due: a preference changed after the read, and not one the read already rests on', () => {
  const p = person()
  try {
    setRead(p)
    // A change at the model revision the read was written from is not after it (the 2026-12-09 new-person run's
    // false "preference changed" minutes after the read).
    writeFileSync(join(p.dir, 'model', 'CHANGES.jsonl'), `${JSON.stringify({ revision: 3, date: '2026-12-02', action: 'corrected', paths: ['preference/location.home'], why: 'the same revision' })}\n`)
    assert.equal(readDue(p.dir, { now: NOW }).due, false)
    writeFileSync(join(p.dir, 'model', 'CHANGES.jsonl'), `${JSON.stringify({ revision: 4, date: '2026-12-02', action: 'corrected', paths: ['preference/location.home'], why: 'the person moved to Leeds' })}\n`)
    const r = readDue(p.dir, { now: NOW })
    assert.equal(r.due, true)
    assert.ok(r.reasons.some((x) => x.kind === 'preference' && x.paths.includes('preference/location.home')))
    const asked = readDue(p.dir, { now: NOW, asked: true })
    assert.ok(asked.reasons.some((x) => x.kind === 'asked'))
  } finally {
    p.done()
  }
})

test('025 due: hj brief and hj next name an out-of-date read', () => {
  const p = person()
  try {
    setRead(p)
    for (let i = 0; i < 10; i++) writeEvents(p, [submitted(`2026-12-01-acme-support-${i}`, `2026-12-02T09:00:00Z`)])
    const b = brief(p.dir, { now: NOW })
    assert.equal(b.read.due, true)
    assert.match(asBriefText(b), /Read: out of date.*10 applications sent/)
    const n = nextSteps(p.dir, { now: NOW })
    assert.equal(n.read.due, true)
    assert.match(asNextText(n), /read is out of date.*10 applications sent/)
  } finally {
    p.done()
  }
})

test('025 due: the CLI says why, in text and JSON, and takes --asked', () => {
  const p = person({ done: false })
  try {
    const env = { ...process.env, HAXJOBS_HOME: p.home }
    const none = execFileSync(process.execPath, [CLI, 'read', 'due'], { cwd: p.dir, env, encoding: 'utf8' })
    assert.match(none, /The read is not due/)
    const asked = JSON.parse(execFileSync(process.execPath, [CLI, 'read', 'due', '--json', '--asked'], { cwd: p.dir, env, encoding: 'utf8' }))
    assert.equal(asked.due, true)
    assert.ok(asked.reasons.some((x) => x.kind === 'asked'))
  } finally {
    p.done()
  }
})
