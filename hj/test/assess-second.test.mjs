// Plan 015 slice 5: the second reader, blind and recorded. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { writeRecord, readChain } from '../lib/assess/records.mjs'
import { secondBrief, saveSecond, resolveSecond } from '../lib/assess/second.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const APP = '2026-12-09-humanoid-ai-data-collector'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const POSTING = '# Posting\n\nSource: https://example.com/jobs/1\n\n---\n\nWe need someone to teleoperate robots and keep the records tidy. No experience is required.\n'
const DUTIES = [
  { text: 'teleoperate robots', type: 'build', lexicon: ['operate'] },
  { text: 'keep the records tidy', type: 'support', lexicon: ['support', 'collect'] },
  { text: 'watch the dashboard', type: 'analyse', lexicon: ['analyse'] },
]
const factsData = () => ({ title: 'Robot Operator', duties: DUTIES, requirements: [], entry_bar: { quote: 'No experience is required.', value: 'none', lexicon: 'none' }, needs_second: ['duty 1: the agent says build, code reads operate'] })

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-second-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), POSTING)
  writeRecord(root, APP, 'facts', factsData(), { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:00:00Z' })
  return root
}

test('slice 5: the brief is blind: the posting, the duties and the entry-bar quote, with no labels and no class', () => {
  const brief = secondBrief(POSTING, factsData())
  assert.match(brief, /teleoperate robots/)
  assert.match(brief, /No experience is required\./)
  assert.doesNotMatch(brief, /agent says|lexicon/i)
  assert.doesNotMatch(brief, /\b(career|hands-on|gig|scam|uncertain)\b/i)
  assert.match(brief, /"duty": 1/)
})

test('slice 5: a second label equal to the agent\'s stands, and one the lexicon confirms replaces a wrong agent label', () => {
  const r = resolveSecond(factsData(), [
    { duty: 1, type: 'operate' },
    { duty: 2, type: 'support' },
    { duty: 3, type: 'analyse' },
  ])
  assert.equal(r.labels[0].resolved, 'operate')
  assert.equal(r.labels[0].agent, 'build')
  assert.equal(r.labels[0].second, 'operate')
  assert.equal(r.labels[1].resolved, 'support')
  assert.equal(r.labels[2].resolved, 'analyse')
  assert.deepEqual(r.uncertain, [])
})

test('slice 5: a three-way disagreement makes the duty uncertain, and every reading is kept', () => {
  const r = resolveSecond(factsData(), [
    { duty: 1, type: 'operate' },
    { duty: 2, type: 'analyse' },
    { duty: 3, type: 'analyse' },
  ])
  assert.equal(r.labels[1].resolved, 'uncertain')
  assert.equal(r.labels[1].agent, 'support')
  assert.equal(r.labels[1].second, 'analyse')
  assert.deepEqual(r.labels[1].lexicon, ['support', 'collect'])
  assert.deepEqual(r.uncertain, [2])
})

test('slice 5: saving the labels records the second and the chain then allows class', () => {
  const root = campaign()
  assert.equal(readChain(root, APP).steps.find((x) => x.step === 'second').state, 'missing')
  const file = join(root, 'labels.json')
  writeFileSync(file, JSON.stringify({ labels: [
    { duty: 1, type: 'operate' },
    { duty: 2, type: 'support' },
    { duty: 3, type: 'analyse' },
  ] }))
  const r = saveSecond(root, APP, [{ duty: 1, type: 'operate' }, { duty: 2, type: 'support' }, { duty: 3, type: 'analyse' }], { reader: 'deepseek-flash, fresh context', by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:01:00Z' })
  assert.equal(r.data.reader, 'deepseek-flash, fresh context')
  const chain = readChain(root, APP)
  assert.equal(chain.steps.find((x) => x.step === 'second').state, 'ok')
  assert.equal(chain.steps.find((x) => x.step === 'second').sha, r.sha)
  writeRecord(root, APP, 'legitimacy', {}, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:02:00Z' })
  const cls = writeRecord(root, APP, 'class', { class: 'operator' }, { by: 'agent', model: 'deepseek-flash', ts: '2026-12-11T18:03:00Z' })
  assert.equal(cls.record.after.second, r.sha)
})

test('slice 5: labels must name every duty once, with a work type', () => {
  const root = campaign()
  assert.throws(() => saveSecond(root, APP, [{ duty: 1, type: 'operate' }], { reader: 'r', by: 'agent', model: 'deepseek-flash' }), /every duty/)
  assert.throws(() => saveSecond(root, APP, [{ duty: 1, type: 'build' }, { duty: 1, type: 'operate' }, { duty: 3, type: 'analyse' }], { reader: 'r', by: 'agent', model: 'deepseek-flash' }), /more than once|every duty/)
  assert.throws(() => saveSecond(root, APP, [{ duty: 1, type: 'nonsense' }, { duty: 2, type: 'support' }, { duty: 3, type: 'analyse' }], { reader: 'r', by: 'agent', model: 'deepseek-flash' }), /type/)
})

test('slice 5: hj assess second prints the brief, and --file records it', () => {
  const root = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  const brief = execFileSync('node', [HJ, 'assess', 'second', APP], { env, encoding: 'utf8' })
  assert.match(brief, /teleoperate robots/)
  assert.doesNotMatch(brief, /\b(career|hands-on|gig|scam|uncertain)\b/i)
  const file = join(root, 'labels.json')
  writeFileSync(file, JSON.stringify({ labels: [
    { duty: 1, type: 'operate' },
    { duty: 2, type: 'support' },
    { duty: 3, type: 'analyse' },
  ] }))
  const out = execFileSync('node', [HJ, 'assess', 'second', APP, '--file', file, '--reader', 'deepseek-flash, fresh context', '--model', 'deepseek-flash'], { env, encoding: 'utf8' })
  assert.match(out, /wrote/)
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'assess', 'second.json'), 'utf8'), /fresh context/)
})
