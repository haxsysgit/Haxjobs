// 9 December: site_fill uploaded from outside the browser's upload folder, and with no CV of the role's own it took the
// first PDF in campaign/cv, the cleaning CV, for an engineering role. findCv now uses the role's profile and puts the
// file in the role's own folder, where uploads may come from.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { initPerson } from '../../../../hj/lib/init.mjs'
import { paths } from '../../../../hj/lib/root.mjs'
import { findCv } from '../haxjobs-sites/index.js'

test('the CV for a role is its profile\'s, copied into the role\'s folder, never the first PDF found', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-site-cv-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const { dir } = initPerson('Ada Example', { home })
    const p = paths(dir)
    mkdirSync(join(p.cvDir, 'send', 'software'), { recursive: true })
    writeFileSync(join(p.cvDir, 'send', 'Ada_Cleaning_CV.pdf'), 'cleaning')
    writeFileSync(join(p.cvDir, 'send', 'software', 'Ada_Software_CV.pdf'), 'software')
    const app = '2026-12-08-acme-backend-engineer'
    writeFileSync(join(dir, 'campaign', 'timeline.jsonl'), JSON.stringify({ ts: '2026-12-08T10:00:00Z', event: 'role/scored', app_id: app, profile: 'software', verdict: 'SKIP' }) + '\n')
    const cv = findCv(dir, app)
    assert.equal(cv, join(p.applications, app, 'send', 'Ada_Software_CV.pdf'))
    assert.ok(existsSync(cv))
    assert.ok(cv.startsWith(p.applications), 'inside the folder the browser uploads from')
    assert.equal(findCv(dir, '2026-12-08-acme-unscored-role'), null, 'no profile, no guess')
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})

test('an answer kept as an order of preference becomes its choices in order, for the question the bank matched', async () => {
  const { orderedAnswer } = await import('../haxjobs-sites/index.js')
  const model = { objects: { 'person/equality': { id: 'person/equality', values: { ethnic_origin: 'Black / African', gender: 'Male' }, meta: { default: { usage: 'form_only' } } } } }
  const set = { 'preference/equality-answers.set': { ethnic_origin: { first_choice: ['Prefer not to say', 'Prefer not to share'], then: 'person/equality.ethnic_origin' }, gender: { then: 'person/equality.gender' } } }
  assert.deepEqual(orderedAnswer({ id: 'question/ethnic-origin', answer: set }, model), ['Prefer not to say', 'Prefer not to share', 'Black / African'])
  assert.deepEqual(orderedAnswer({ id: 'question/gender-identity', answer: set }, model), ['Male'])
  assert.equal(orderedAnswer({ id: 'question/other', answer: { x: 'plain' } }, model), null)
})
