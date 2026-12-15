// Plan 015 slice 1: the person's own data for assess, written through checked writers. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { checkProfiles, loadProfiles, setAssess, setCovers, checkAssess } from '../lib/profile.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ADA = join(HERE, 'fixtures', 'person-ada')
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const obj = (id, title) => ({ id, values: { title }, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })

/** A small campaign with one office profile and one hands-on profile, and the model and CVs they name. */
function campaign(profiles) {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-config-'))
  made.push(root)
  writePerson(root)
  const objects = {
    'experience/office-work': obj('experience/office-work', 'Developer'),
    'experience/cleaning': obj('experience/cleaning', 'Cleaner'),
  }
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'cv', 'hands.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify(profiles ?? good(), null, 1))
  return root
}

const goodAssess = () => ({
  version: 1,
  thresholds: { apply: 60, maybe: 45 },
  pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 },
  target_titles: ['AI Engineer', 'Software Engineer'],
  title_words_ignored: ['ai', 'data', 'junior', 'senior', 'engineer'],
  review_from: 70,
  why: 'the owner set these on 2026-12-11',
})

const good = () => ({
  schema: 'hax.profiles/1',
  gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing', why: 'person rules 16' } },
  profiles: [
    { id: 'builder', name: 'Building things', kind: 'office', covers: ['Developer', 'AI Trainer'], themes: ['backend'], lead_with: ['experience/office-work'], cv: ['office.md'], from_tracks: ['t_dev'] },
    { id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], themes: [], lead_with: ['experience/cleaning'], cv: ['hands.md'], from_tracks: ['t_hands'] },
  ],
  assess: goodAssess(),
})

test('slice 1: a good assess key is accepted and loaded', () => {
  const root = campaign()
  assert.deepEqual(checkProfiles(root, good()), [])
  assert.deepEqual(loadProfiles(root).assess, goodAssess())
  assert.match(checkProfiles(root, good(), {}).join('\n'), /^$/)
})

test('slice 1: the assess key is refused with every problem named', () => {
  const root = campaign()
  const cases = []
  const bad = (change, re) => { const p = good(); change(p.assess); cases.push([p, re]) }
  bad((a) => { a.version = 2 }, /assess\.version must be 1/)
  bad((a) => { delete a.thresholds }, /assess\.thresholds/)
  bad((a) => { a.thresholds.maybe = 70 }, /assess\.thresholds\.maybe .*apply/)
  bad((a) => { a.pay.acceptable_min = 55000 }, /assess\.pay\.acceptable_min/)
  bad((a) => { a.pay.target_max = 40000 }, /assess\.pay\.target_max/)
  bad((a) => { a.pay.too_good_hourly = 'forty' }, /assess\.pay\.too_good_hourly/)
  bad((a) => { a.target_titles = [] }, /assess\.target_titles/)
  bad((a) => { a.title_words_ignored = 'ai' }, /assess\.title_words_ignored/)
  bad((a) => { a.review_from = 101 }, /assess\.review_from/)
  bad((a) => { a.why = '' }, /assess\.why/)
  for (const [p, re] of cases) assert.match(checkProfiles(root, p).join('\n'), re)
  assert.match(checkAssess(null).join('\n'), /object/)
})

test('slice 1: setAssess dry-runs, writes, and refuses a bad key', () => {
  const root = campaign()
  const file = join(root, 'campaign', 'profiles.json')
  const before = readFileSync(file, 'utf8')
  const dry = setAssess(root, { assess: goodAssess(), dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(readFileSync(file, 'utf8'), before)
  const r = setAssess(root, { assess: { ...goodAssess(), why: 'changed' }, dryRun: false })
  assert.equal(r.dry_run, false)
  assert.equal(loadProfiles(root).assess.why, 'changed')
  const bad = goodAssess(); bad.thresholds.apply = 10
  assert.throws(() => setAssess(root, { assess: bad }), /thresholds\.apply/)
})

test('slice 1: setCovers removes a title on the owner\'s word, and refuses a blind removal', () => {
  const root = campaign()
  const dry = setCovers(root, { id: 'builder', remove: ['AI Trainer'], why: 'person rules 29', dryRun: true })
  assert.deepEqual(dry.removed, ['AI Trainer'])
  assert.equal(dry.dry_run, true)
  assert.ok(loadProfiles(root).profiles[0].covers.includes('AI Trainer'))
  const r = setCovers(root, { id: 'builder', remove: ['AI Trainer'], why: 'person rules 29' })
  assert.deepEqual(r.removed, ['AI Trainer'])
  assert.ok(!loadProfiles(root).profiles[0].covers.includes('AI Trainer'))
  assert.throws(() => setCovers(root, { id: 'builder', remove: ['Nope'], why: 'why' }), /not in covers/)
  assert.throws(() => setCovers(root, { id: 'builder', remove: ['Developer'], why: '' }), /--why/)
  assert.throws(() => setCovers(root, { id: 'builder', remove: ['Developer'], why: 'cut' }), /covering nothing/)
})

test('slice 1: the two writers on the command line', () => {
  const root = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  const assessFile = join(root, 'assess.json')
  writeFileSync(assessFile, JSON.stringify({ ...goodAssess(), why: 'from the command line' }))
  execFileSync('node', [HJ, 'assess', 'config', '--file', assessFile, '--dry-run'], { env, encoding: 'utf8' })
  assert.equal(loadProfiles(root).assess.why, 'the owner set these on 2026-12-11')
  execFileSync('node', [HJ, 'assess', 'config', '--file', assessFile], { env, encoding: 'utf8' })
  assert.equal(loadProfiles(root).assess.why, 'from the command line')
  execFileSync('node', [HJ, 'profile', 'covers', 'builder', '--remove', 'AI Trainer', '--why', 'person rules 29'], { env, encoding: 'utf8' })
  assert.ok(!loadProfiles(root).profiles[0].covers.includes('AI Trainer'))
})

test('slice 1: the Ada fixture has the assess key and the shifts preference', () => {
  const data = JSON.parse(readFileSync(join(ADA, 'campaign', 'profiles.json'), 'utf8'))
  assert.equal(data.assess.version, 1)
  assert.deepEqual(checkProfiles(ADA, data), [])
  const model = JSON.parse(readFileSync(join(ADA, 'Ada_Example_Applicant_Model.json'), 'utf8'))
  assert.deepEqual(model.objects['preference/shifts'].values.preferred, [['22:00', '05:00'], ['06:00', '15:00']])
  assert.ok(model.objects['preference/shifts'].values.late.length >= 3)
  assert.ok(Array.isArray(model.objects['preference/shifts'].values.held))
  assert.equal(model.revision, 3)
})
