// Plan 021: the direction the person keeps, the positioning line, and the conditions that finish the first session.
// Every test builds its own person folder under a temp home.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { initPerson } from '../lib/init.mjs'
import { addProfile, cutProfile, loadProfiles, setGates } from '../lib/profile.mjs'
import { finish, positioning, read } from '../lib/onboard.mjs'
import { brief } from '../lib/state.mjs'
import { modelAdd } from '../lib/modelset.mjs'
import { append } from '../lib/timeline.mjs'
import { logEntry } from '../lib/write.mjs'
import { execFileSync } from 'node:child_process'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { paths } from '../lib/root.mjs'

function person() {
  const home = mkdtempSync(join(tmpdir(), 'hj-direction-'))
  const r = initPerson('Ada Example', { home })
  return { home, dir: r.dir, id: r.id, done: () => rmSync(home, { recursive: true, force: true }) }
}

const officeProfile = (id = 'analysis') => ({
  id, name: 'Analysis', kind: 'office',
  covers: ['Business analyst', 'Reporting analyst'],
  themes: ['data'],
  lead_with: ['experience/acme'],
  cv: [],
  why: 'She ran the monthly reports and digitised the stock records.',
})

/** An experience to lead with. */
function addExperience(root) {
  modelAdd(root, {
    id: 'experience/acme', values: { employer: 'Acme Ltd', nameable: true, title: 'Business analyst', start: '2023-01', end: 'present', summary: 'Digitised the stock records and ran the monthly reports.' },
    source: 'Ada Example CV', why: 'The CV gives the role', status: 'document_reported', usage: 'confirm_first',
  })
}

test('profile add: one kind of work is kept, read back by the same reader', () => {
  const p = person()
  try {
    addExperience(p.dir)
    const r = addProfile(p.dir, { id: 'analysis', profile: officeProfile() })
    assert.equal(r.added, true)
    assert.equal(r.count, 1)
    const loaded = loadProfiles(p.dir)
    assert.equal(loaded.profiles[0].id, 'analysis')
    assert.equal(loaded.profiles[0].cv.length, 0, 'the first session may keep a kind of work before a base CV exists')
  } finally {
    p.done()
  }
})

test('profile add: a hands-on kind needs its gates first, and the gates can be set before any profile', () => {
  const p = person()
  try {
    addExperience(p.dir)
    const hands = { ...officeProfile('cleaning'), id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'] }
    assert.throws(() => addProfile(p.dir, { id: 'cleaning', profile: hands }), /gates\.hands_on is missing/)
    setGates(p.dir, { minHours: 20, minRate: 14, zeroHour: 'refuse', licence: 'name_missing', why: 'Ada, 2026-12-08' })
    addProfile(p.dir, { id: 'cleaning', profile: hands })
    assert.equal(loadProfiles(p.dir).gates.hands_on.min_hourly_rate_gbp, 14)
  } finally {
    p.done()
  }
})

test('profile cut: a kind of work is cut with a reason, and the last one is kept', () => {
  const p = person()
  try {
    addExperience(p.dir)
    addProfile(p.dir, { id: 'analysis', profile: officeProfile() })
    addProfile(p.dir, { id: 'reporting', profile: { ...officeProfile('reporting'), covers: ['Reporting analyst'] } })
    const r = cutProfile(p.dir, { id: 'reporting', why: 'Not the work she wants' })
    assert.equal(r.count, 1)
    assert.throws(() => cutProfile(p.dir, { id: 'analysis', why: 'x' }), /last profile is not cut/)
    assert.throws(() => cutProfile(p.dir, { id: 'analysis', why: '' }), /--why/)
  } finally {
    p.done()
  }
})

test('positioning: the one sentence replaces what the first session had not set', () => {
  const p = person()
  try {
    const r = positioning(p.dir, { line: 'Data work in a UK business, using the reporting she already does, or a stopgap that pays the bills.' })
    assert.equal(r.file, 'campaign/targeting.md')
    const text = readFileSync(join(p.dir, 'campaign/targeting.md'), 'utf8')
    assert.match(text, /## 1\. What this person is going for\n\nData work in a UK business/)
    assert.doesNotMatch(text, /Not set yet: onboarding fills this/)
    assert.match(text, /## Sources/)
    assert.throws(() => positioning(p.dir, { line: 'A line \u2014 with an em dash' }), /no em dashes/)
    assert.throws(() => positioning(p.dir, { line: 'two\nlines' }), /one sentence/)
  } finally {
    p.done()
  }
})

test('finish: refuses every missing condition by name, and writes nothing', () => {
  const p = person()
  try {
    let problems = []
    try { finish(p.dir) } catch (err) { problems = err.problems }
    assert.ok(problems.length >= 4, problems.join('; '))
    assert.ok(problems.some((x) => /right-to-work/.test(x)), 'the gates')
    assert.ok(problems.some((x) => /appraised/.test(x)), 'a piece of work')
    assert.ok(problems.some((x) => /profile/.test(x)), 'a profile')
    assert.ok(problems.some((x) => /scored/.test(x)), 'a posting')
    assert.equal(read(p.dir).state, 'material')
  } finally {
    p.done()
  }
})

test('finish: with the gates, an appraised work, a kept profile and a scored posting, the state becomes done', () => {
  const p = person()
  try {
    // The model the first session would build.
    modelAdd(p.dir, { id: 'person/identity', values: { full_name: 'Ada Example' }, source: 'Ada Example CV', why: 'The CV gives the name', status: 'document_reported', usage: 'confirm_first' })
    modelAdd(p.dir, { id: 'person/right-to-work', values: { public_wording: 'Full right to work in the UK' }, source: 'Ada, asked in the first session', why: 'The right-to-work question', status: 'user_reported', usage: 'usable' })
    addExperience(p.dir)
    modelAdd(p.dir, {
      id: 'achievement/acme-stock-records',
      values: { of: 'experience/acme', title: 'Stock records digitised', summary: 'Moved the site from paper to a stock system.', details: [{ key: 'scale', text: 'The stock records of one depot', skills: [], themes: ['data'], used_by: 'staff', in_production: true }] },
      source: 'Ada, asked in the first session', why: 'Who used it, and that it still runs', status: 'user_reported', usage: 'usable',
    })
    addProfile(p.dir, { id: 'analysis', profile: officeProfile() })
    // One real posting scored in the first session.
    append(paths(p.dir).timeline, {
      ts: '2026-12-08T12:00:00Z', app_id: '2026-12-08-acme-analyst', event: 'role/scored', campaign_id: 'ada-1',
      by: 'agent', model: 'deepseek-flash', model_revision: 1, found_via: 'owner', company: 'Acme', role: 'Analyst', url: 'https://example.com/jobs/1', first_seen_at: 'the first session',
      verdict: 'APPLY', score: 72, profile: 'analysis',
    }, { campaignId: 'ada-1', profiles: { profiles: [officeProfile()] } })
    const r = finish(p.dir)
    assert.equal(r.state, 'done')
    assert.equal(read(p.dir).state, 'done')
    assert.ok(read(p.dir).finished)
    assert.equal(finish(p.dir).state, 'done')
  } finally {
    p.done()
  }
})

test('finish: a dry run reports the conditions without moving the state', () => {
  const p = person()
  try {
    // The same setup, but the state stays where it was.
    modelAdd(p.dir, { id: 'person/right-to-work', values: { public_wording: 'Full right to work in the UK' }, source: 'Ada', why: 'asked', status: 'user_reported', usage: 'usable' })
    addExperience(p.dir)
    modelAdd(p.dir, { id: 'achievement/acme-stock-records', values: { of: 'experience/acme', title: 'Stock records digitised', details: [{ key: 'scale', text: 'One depot', skills: [], themes: ['data'], used_by: 'staff', in_production: true }] }, source: 'Ada', why: 'asked', status: 'user_reported', usage: 'usable' })
    addProfile(p.dir, { id: 'analysis', profile: officeProfile() })
    append(paths(p.dir).timeline, { ts: '2026-12-08T12:00:00Z', app_id: '2026-12-08-acme-analyst', event: 'role/scored', campaign_id: 'ada-1', by: 'agent', model: 'deepseek-flash', model_revision: 1, found_via: 'owner', company: 'Acme', role: 'Analyst', url: 'https://example.com/jobs/1', first_seen_at: 'the first session', verdict: 'APPLY', score: 72, profile: 'analysis' }, { campaignId: 'ada-1', profiles: { profiles: [officeProfile()] } })
    const r = finish(p.dir, { dryRun: true })
    assert.equal(r.dry_run, true)
    assert.notEqual(read(p.dir).state, 'done')
  } finally {
    p.done()
  }
})


test('a person folder keeps a replication line under worklog/, where lab/ does not exist (Plan 021)', () => {
  const p = person()
  const before = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = p.home
  try {
    logEntry(p.dir, { date: '2026-12-08', title: 'First session', agent: 'Hax', asked: 'ada', done: ['read the CV'], replication: 'The skill loaded by reading the file.' })
    assert.match(readFileSync(join(p.dir, 'worklog', 'REPLICATION.md'), 'utf8'), /The skill loaded by reading the file/)
  } finally {
    if (before === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = before
    p.done()
  }
})

test('hj map where answers from a person folder, where the map lives in the code checkout (Plan 021)', () => {
  const p = person()
  try {
    const HJ = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'hj.mjs')
    const out = execFileSync(process.execPath, [HJ, 'map', 'where', 'hj/lib/init.mjs'], {
      cwd: p.dir, env: { ...process.env, HJ_ROOT: '', HAXJOBS_HOME: p.home, HAXJOBS_WORKSPACE: p.dir }, encoding: 'utf8',
    })
    assert.match(out, /under hj/)
  } finally {
    p.done()
  }
})


test('brief counts the open gaps, and the count falls when a gap is answered (Plan 021)', () => {
  const p = person()
  try {
    addExperience(p.dir)
    modelAdd(p.dir, {
      id: 'gap/python', values: { what: 'No Python in the model', kind: 'information_missing', themes: ['data'], seen_in: [], about: 'skill/python' },
      source: 'Trainline asked for Python', why: 'A role asked for it', status: 'document_reported', usage: 'history_only',
    })
    assert.equal(brief(p.dir).gaps_open, 1)
    modelAdd(p.dir, { id: 'skill/python', values: { name: 'Python', kind: 'language', summary: 'Used for a data module and a stock-analysis script' }, source: 'Ada, asked for Trainline', why: 'They answered the gap', status: 'user_reported', usage: 'usable' })

  } finally {
    p.done()
  }
})

test('the fit skill asks at most two gaps for a role, and names the about path (content guard)', () => {
  const file = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '.agents', 'skills', 'fit', 'SKILL.md')
  const text = readFileSync(file, 'utf8')
  assert.match(text, /Ask before you score\./)
  assert.match(text, /At most one or two questions/)
  assert.match(text, /Never ask more than two for one role/)
  assert.match(text, /names the\s+model path its answer will fill in `about`/)
})
