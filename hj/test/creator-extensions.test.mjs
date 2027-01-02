// Plan 053b slice 7: one extension record, and the safe turn-off path through each shape's existing store.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { paths } from '../lib/root.mjs'
import { applyExtension, turnOffExtension } from '../lib/creator-extension.mjs'
import { draftRule, agreeRule, rulesList } from '../lib/person-rules.mjs'
import { addRecipe, readRecipe } from '../lib/watchrecipes.mjs'
import { siteSet } from '../lib/write.mjs'
import { addAgent, readRoster } from '../lib/agents.mjs'
import { recordExtensionActivated, recordExtensionAction, readExtensionRecords, extensionRecordForJob } from '../lib/creator-extensions.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
function fixture(prefix) {
  const root = mkdtempSync(join(tmpdir(), prefix))
  made.push(root)
  writePerson(root)
  return root
}
const recipe = { id: 'example-board', title: 'Example board', purpose: 'Reads a made-up board.', sources: [{ type: 'page', id: 'example', location: 'https://example.com/jobs' }], searches: [], filters: {}, limits: { max_results: 5, search_budget: 2 }, stop_rules: {}, evidence: [{ why: 'Made-up example.', url: 'https://example.com/jobs', date: '2026-12-28' }] }
const rule = { says: 'Ask before contacting a recruiter.', words: 'Ask me first.', strength: 'must', applies: ['message'] }

test('the extension record keeps the current state and every action for one person only', () => {
  const home = mkdtempSync(join(tmpdir(), 'hax-extension-record-'))
  made.push(home)
  const first = recordExtensionActivated(home, { person: 'ada', extension: 'ext-1', job: 'job-1', shape: 'rule', title: 'Ask first', target: { id: 'ask-first' }, reads: ['Your rules'], contacts: 'Nobody' })
  recordExtensionAction(home, { person: 'ada', extension: 'ext-1', job: 'job-1', shape: 'rule', title: 'Ask first', target: { id: 'ask-first' }, action: 'change_asked' })
  const other = recordExtensionActivated(home, { person: 'ben', extension: 'ext-1', job: 'job-2', shape: 'source', title: 'Other person', target: { id: 'other' } })
  assert.equal(first.action, 'activated')
  assert.equal(other.person, 'ben')
  const rec = readExtensionRecords(home, { person: 'ada' }).find((r) => r.id === 'ext-1')
  assert.equal(rec.state, 'in_use')
  assert.equal(rec.job, 'job-1')
  assert.equal(rec.last_action, 'change_asked')
  assert.deepEqual(rec.history.map((h) => h.action), ['activated', 'change_asked'])
  assert.equal(extensionRecordForJob(home, 'ada', 'job-1').id, 'ext-1')
  recordExtensionAction(home, { person: 'ada', extension: 'ext-1', job: 'job-1', shape: 'rule', title: 'Ask first', target: { id: 'ask-first' }, action: 'off' })
  const off = readExtensionRecords(home, { person: 'ada' }).find((r) => r.id === 'ext-1')
  assert.equal(off.state, 'off')
  assert.deepEqual(off.history.map((h) => h.action), ['activated', 'change_asked', 'off'])
  assert.equal(readExtensionRecords(home, { person: 'ben' }).length, 1)
})

test('turn off uses the existing rule, source, site, role and guide stores and keeps the old state', () => {
  const root = fixture('hax-extension-off-')
  const person = paths(root).person.id
  const retired = draftRule(root, rule, { by: 'hax' })
  agreeRule(root, retired.rule.id, { words: 'Yes', by: 'hax' })
  assert.equal(rulesList(root).rules.find((r) => r.id === retired.rule.id).state, 'active')
  const ruleOut = turnOffExtension(root, 'rule', { rule })
  assert.equal(rulesList(root).rules.find((r) => r.id === retired.rule.id).state, 'retired')
  assert.equal(ruleOut.target.id, retired.rule.id)

  addRecipe(root, recipe, { by: 'hax', model: 'haxjobs-creator', summary: 'Added for the test.' })
  assert.ok(readRecipe(root, recipe.id))
  const sourceOut = turnOffExtension(root, 'source', { recipe })
  assert.equal(readRecipe(root, recipe.id), null)
  assert.equal(sourceOut.target.id, recipe.id)

  mkdirSync(paths(root).sites, { recursive: true })
  siteSet(root, { name: 'Exampleco', add: 'employer', sets: ['platform=eploy', 'website=https://example.co.test'] })
  turnOffExtension(root, 'site', { site: { name: 'Exampleco' } })
  const employers = JSON.parse(readFileSync(join(paths(root).sites, 'employers.json'), 'utf8')).employers
  assert.equal(employers.some((e) => e.name === 'Exampleco'), false)

  addAgent(root, { id: 'example-helper', name: 'Example helper', purpose: 'A made-up helper.', instructions: 'Help with the test.', area: 'Tests', why: 'For the test.' })
  turnOffExtension(root, 'role', { role: { id: 'example-helper', name: 'Example helper' } })
  assert.equal(readRoster(root).agents.find((a) => a.id === 'example-helper').state, 'paused')

  const home = mkdtempSync(join(tmpdir(), 'hax-extension-guides-'))
  made.push(home)
  const file = join(home, '.agents', 'skills', 'example-guide', 'SKILL.md')
  mkdirSync(join(home, '.agents', 'skills', 'example-guide'), { recursive: true })
  writeFileSync(file, '---\nname: Example guide\ndescription: A made-up guide.\n---\n\nUse it.\n')
  turnOffExtension(root, 'skill', { skill: { id: 'example-guide', name: 'Example guide', description: 'A made-up guide.', guide: 'Use it.' } }, { home })
  assert.equal(existsSync(file), false)
  assert.equal(existsSync(join(home, '.agents', 'creator-off', 'skills', 'example-guide', 'SKILL.md')), true)
  assert.equal(person, 'test')
})

test('a guide made for a person is saved in the app home and a shipped skill cannot be replaced', () => {
  const root = fixture('hax-extension-apply-')
  const home = mkdtempSync(join(tmpdir(), 'hax-extension-apply-home-'))
  made.push(home)
  const guide = { id: 'example-guide', name: 'Example guide', description: 'A made-up guide.', guide: 'Use it.' }
  const out = applyExtension(root, 'skill', { skill: guide }, { home })
  const file = join(home, '.agents', 'skills', 'example-guide', 'SKILL.md')
  assert.equal(out.skill.id, 'example-guide')
  assert.equal(existsSync(file), true)
  assert.match(readFileSync(file, 'utf8'), /name: Example guide/)
  assert.equal(existsSync(join(root, '.agents', 'skills', 'example-guide', 'SKILL.md')), false, 'no guide is written into the person folder')
  assert.throws(() => applyExtension(root, 'skill', { skill: { ...guide, id: 'assess', name: 'Assess' } }, { home }), /shipped skill name/)
  assert.throws(() => turnOffExtension(root, 'skill', { skill: { ...guide, id: 'assess', name: 'Assess' } }, { home }), /shipped skill cannot be turned off/)
})
