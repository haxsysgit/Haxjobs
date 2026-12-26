// Plan 015 slice 4: facts, the agent's reading checked by code. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { checkFacts, saveFacts, normalise, lexiconOf, entryLexicon } from '../lib/assess/facts.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const FIX = join(HERE, 'fixtures', 'assess')
const APP = '2026-12-09-example-job-29'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function fixture(id) {
  const dir = join(FIX, id)
  const posting = readFileSync(join(dir, 'posting.md'), 'utf8')
  const input = JSON.parse(readFileSync(join(dir, 'facts.input.json'), 'utf8'))
  const sources = {}
  const sdir = join(dir, 'assess', 'sources')
  if (existsSync(sdir)) for (const f of readdirSync(sdir)) sources[f] = readFileSync(join(sdir, f), 'utf8')
  const formFile = join(dir, 'assess', 'form.md')
  const form = existsSync(formFile) ? readFileSync(formFile, 'utf8') : null
  return { dir, posting, input, sources, form }
}

const offline = async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' })

async function exampleAi(change = () => {}) {
  const f = fixture(APP)
  change(f.input)
  return checkFacts({ posting: f.posting, input: f.input, form: f.form, sources: f.sources, now: new Date('2026-12-11T12:00:00Z'), fetchImpl: offline })
}

test('slice 4: a quote that is not in the posting is refused', async () => {
  const r = await exampleAi((i) => { i.duties[0].text = 'Teleoperate submarines in the North Sea.' })
  assert.equal(r.data, null)
  assert.match(r.problems.join('\n'), /duties\[0\]\.text is not in the posting/)
})

test('slice 4: pay numbers are parsed from the quote, never taken from the input', async () => {
  const r = await exampleAi((i) => { i.pay.min = 1; i.pay.max = 2 })
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.pay.min, 26000)
  assert.equal(r.data.pay.max, 32000)
  assert.equal(r.data.pay.unit, 'year', 'a four-figure band with no unit is a yearly salary')
  assert.equal(r.data.hours.per_week, null, 'shifts are not a week')
  assert.equal(r.data.entry_bar.lexicon, 'none')
})

test('slice 4: a duty from the company pitch gets no operator lexicon', () => {
  const text = "That's why we've set out on a mission to build the world's most capable, commercially-scalable, and safe example-ai robots."
  const lex = lexiconOf(text)
  assert.ok(lex.includes('build'), lex.join(', '))
  for (const x of ['operate', 'label', 'collect']) assert.ok(!lex.includes(x), x + ' in ' + lex.join(', '))
})

test('slice 4: normalise folds curly quotes, dashes and entities for quoting', () => {
  assert.equal(normalise('Workplace: OnSite'), 'workplace: onsite')
  assert.equal(normalise('06:30 am \u2013 2:30 pm'), '06:30 am - 2:30 pm')
  assert.equal(normalise('a\u00a0b &amp; c'), 'a b & c')
})

test('slice 4: unused_signals finds Example AI annotation work when the duties leave it out', async () => {
  const r = await exampleAi((i) => { i.duties = i.duties.filter((d) => d.type !== 'label') })
  assert.deepEqual(r.problems, [])
  assert.ok(r.data.unused_signals.some((s) => /annotation and labeling/.test(s)), r.data.unused_signals.join('\n'))
})

test('slice 4: the four triggers ask for a second reader', async () => {
  const r = await exampleAi((i) => {
    i.duties[1].type = 'build'
    i.entry_bar.value = 'degree'
  })
  assert.deepEqual(r.problems, [])
  const all = r.data.needs_second.join('\n')
  assert.match(all, /duty 2: the agent says build, code reads collect/)
  assert.match(all, /entry bar: the agent says degree, code reads none/)
  assert.equal(entryLexicon('No formal technical education required, full training will be provided.'), 'none')
})

test('slice 4: volume counts the same title on the board and the days live', async () => {
  const f = fixture(APP)
  const jobs = {
    jobs: [
      { id: 'a', title: 'AI Data Collector', publishedAt: '2026-11-01T09:00:00Z' },
      { id: 'b', title: 'AI Data Collector' },
      { id: 'c', title: 'Robotics Engineer' },
    ],
  }
  const fetchImpl = async (url) => ({ ok: true, status: 200, json: async () => jobs, text: async () => JSON.stringify(jobs) })
  const r = await checkFacts({ posting: f.posting, input: f.input, form: f.form, sources: f.sources, url: 'https://jobs.ashbyhq.com/example-ai/5570dc3e-63cd-44f4-8ff2-b6979c25e868', now: new Date('2026-12-11T12:00:00Z'), fetchImpl })
  assert.deepEqual(r.problems, [])
  assert.equal(r.data.volume.board, 'ashby:example-ai')
  assert.equal(r.data.volume.same_title, 2)
  assert.equal(r.data.volume.days_live, 40)
})

test('slice 4: every fixture facts input passes', async () => {
  const dirs = readdirSync(FIX).filter((d) => existsSync(join(FIX, d, 'facts.input.json')))
  assert.ok(dirs.length >= 11, dirs.length + ' fixtures')
  for (const d of dirs) {
    const f = fixture(d)
    const r = await checkFacts({ posting: f.posting, input: f.input, form: f.form, sources: f.sources, now: new Date('2026-12-11T12:00:00Z'), fetchImpl: offline })
    assert.deepEqual(r.problems, [], d + ': ' + r.problems.join('; '))
    assert.ok(r.data.duties.length >= 3, d)
  }
})

test('slice 4: hj assess facts writes the record in a temp campaign', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-facts-'))
  made.push(root)
  writePerson(root)
  const role = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(role, 'assess', 'sources'), { recursive: true })
  const f = fixture(APP)
  writeFileSync(join(role, 'posting.md'), f.posting)
  writeFileSync(join(role, 'assess', 'form.md'), f.form)
  writeFileSync(join(role, 'assess', 'sources', '1-glassdoor-pay.md'), f.sources['1-glassdoor-pay.md'])
  const inputFile = join(root, 'input.json')
  writeFileSync(inputFile, JSON.stringify(f.input))
  const out = execFileSync('node', [HJ, 'assess', 'facts', APP, '--file', inputFile, '--model', 'deepseek-flash'], { env: { ...process.env, HJ_ROOT: root }, encoding: 'utf8' })
  assert.match(out, /wrote/)
  const rec = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8'))
  assert.equal(rec.step, 'facts')
  assert.equal(rec.data.pay.min, 26000)
  assert.deepEqual(rec.after, { posting: rec.posting_sha, form: rec.after.form })
})

// 24 December 2026: a made-up administrator's job was sent nine times with the workplace under a name the tool does not
// read. It was dropped without a word, and the place check failed a Reading job for not being in Reading.
test('a fact in a shape the tool cannot read is refused with the right shape, never dropped', async () => {
  const wrong = [
    [(i) => { i.workplace = { type: 'on-site' } }, /workplace.*"value": "on-site"/],
    [(i) => { i.workplace = 'office' }, /workplace.*"value": "on-site"/],
    [(i) => { i.workplace = [{ type: 'on-site' }] }, /workplace.*"value": "on-site"/],
    [(i) => { i.place = { name: 'Reading' } }, /place.*"city": "Leeds"/],
    [(i) => { i.place = 'Reading' }, /place.*"city": "Leeds"/],
    [(i) => { i.contract = { type: 'permanent' } }, /contract.*"value": "permanent"/],
    [(i) => { i.entry_bar = { text: 'Two years in an office' } }, /entry_bar.*"value": "years"/],
    [(i) => { i.hours = '37.5 a week' }, /hours.*"quote"/],
    [(i) => { i.pay = { min: 27000, max: 28000, unit: 'year' } }, /pay.*"quote"/],
  ]
  for (const [change, says] of wrong) {
    const r = await exampleAi(change)
    assert.equal(r.data, null, String(says)); assert.match(r.problems.join('\n'), says)
  }
  for (const change of [(i) => { i.workplace = { value: null, quote: null } }, (i) => { i.place = { city: null } }, (i) => { delete i.contract }, (i) => { i.hours = null }]) {
    assert.deepEqual((await exampleAi(change)).problems, [], 'what the advert does not say is null or left out')
  }
})
