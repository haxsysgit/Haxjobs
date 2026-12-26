// Plan 056: two synthetic people keep different places, currencies, wait days and check caps without code changes.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { readUserSettings, setUserSettings } from '../lib/user-settings.mjs'
import { readPlace, dayIn, moneyIn } from '../lib/place.mjs'
import { checksPerLook } from '../lib/checks.mjs'
import { nextSteps } from '../lib/next.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function person(settings) {
  const root = mkdtempSync(join(tmpdir(), 'hj-place-'))
  made.push(root)
  writePerson(root)
  setUserSettings(root, settings)
  return root
}

test('056: two synthetic people keep their own zone, country, currency, wait days and check cap', () => {
  const nz = person({ place: { time_zone: 'Pacific/Auckland', country: 'New Zealand', currency: 'NZD' }, waiting: { reply_days: 3 }, watch: { checks_per_look: 7 } })
  const us = person({ place: { time_zone: 'America/New_York', country: 'United States', currency: 'USD' }, waiting: { reply_days: 30 }, watch: { checks_per_look: 1 } })
  assert.deepEqual(readPlace(nz), { timeZone: 'Pacific/Auckland', country: 'New Zealand', currency: 'NZD' })
  assert.deepEqual(readPlace(us), { timeZone: 'America/New_York', country: 'United States', currency: 'USD' })
  assert.equal(dayIn(readPlace(nz).timeZone, '2026-01-01T23:30:00Z'), '2026-01-02')
  assert.equal(dayIn(readPlace(us).timeZone, '2026-01-01T23:30:00Z'), '2026-01-01')
  assert.notEqual(moneyIn(20, readPlace(nz).currency), moneyIn(20, readPlace(us).currency))
  assert.equal(checksPerLook(nz), 7)
  assert.equal(checksPerLook(us), 1)
  assert.equal(readUserSettings(nz).waiting.reply_days, 3)
  assert.equal(readUserSettings(us).waiting.reply_days, 30)
})

test('056: the person\'s follow-up day decides when a waiting role is one', () => {
  const root = person({ waiting: { reply_days: 30 } })
  mkdirSync(join(root, 'campaign'), { recursive: true })
  const lines = [
    { ts: '2026-12-10T09:00:00Z', event: 'role/scored', app_id: '2026-12-10-example-analyst', campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Example Co', role: 'Analyst', url: 'https://example.test/1', first_seen_at: '2026-12-10', verdict: 'APPLY', score: 70, profile: 'analysis', track: 't1' },
    { ts: '2026-12-10T10:00:00Z', event: 'application/submitted', app_id: '2026-12-10-example-analyst', campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', submitted_at: '2026-12-10', treatment: 'T1', source: 'ashby' },
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  const now = new Date('2026-12-15T12:00:00Z')
  const later = nextSteps(root, { now }).steps.find((s) => s.app_id === '2026-12-10-example-analyst')
  assert.match(later.step, /sent 5 days ago, waiting for a reply/)
  setUserSettings(root, { waiting: { reply_days: 3 } })
  const due = nextSteps(root, { now }).steps.find((s) => s.app_id === '2026-12-10-example-analyst')
  assert.match(due.step, /no reply in 5 days: a follow-up/)
})
