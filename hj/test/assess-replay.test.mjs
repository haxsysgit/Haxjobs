// Plan 015 slice 10: the replay is read-only. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { append } from '../lib/timeline.mjs'
import { replay } from '../lib/assess/replay.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const FIX = join(HERE, 'fixtures', 'assess')
const APP = '2026-12-09-humanoid-ai-data-collector'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-replay-'))
  made.push(root)
  writePerson(root)
  const obj = (id, values) => ({ id, values, meta: { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }, history: [] })
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/acme': obj('experience/acme', { title: 'Engineer' }), 'preference/shifts': obj('preference/shifts', { preferred: [['22:00', '05:00'], ['06:00', '15:00']], late: [], held: [] }) }, changes: [] }))
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# CV\n')
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1', gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 13.5, zero_hour_contract: 'refuse', licence: 'skip', why: 'test' } }, out_of_scope: [],
    profiles: [
      { id: 'ai-agents', name: 'AI', kind: 'office', covers: ['AI Engineer'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
      { id: 'operator', name: 'Operator', kind: 'hands_on', covers: ['AI Data Collector'], themes: [], lead_with: ['experience/acme'], cv: ['office.md'] },
    ],
    assess: { version: 1, thresholds: { apply: 60, maybe: 45 }, pay: { target_min: 50000, acceptable_min: 45000, target_max: 60000, too_good_hourly: 40 }, target_titles: ['AI Engineer'], title_words_ignored: ['ai'], review_from: 70, why: 'test' },
  }, null, 1))
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(join(dir, 'assess', 'sources'), { recursive: true })
  copyFileSync(join(FIX, APP, 'posting.md'), join(dir, 'posting.md'))
  copyFileSync(join(FIX, APP, 'assess', 'form.md'), join(dir, 'assess', 'form.md'))
  copyFileSync(join(FIX, APP, 'assess', 'sources', '1-glassdoor-pay.md'), join(dir, 'assess', 'sources', '1-glassdoor-pay.md'))
  append(join(root, 'campaign', 'timeline.jsonl'), { ts: '2026-12-09T12:00:00Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', company: 'Humanoid', role: 'AI Data Collector', url: 'https://jobs.ashbyhq.com/humanoid/1', first_seen_at: '2026-12-09', verdict: 'APPLY', score: 72, profile: 'operator', found_via: 'feed:ashby' }, { campaignId: 'c1' })
  return { root, dir }
}

test('slice 10: the replay reads the role, works the fixture through and writes nothing', async () => {
  const { root, dir } = campaign()
  const before = readdirSync(dir, { recursive: true }).sort()
  const r = await replay(root)
  assert.match(r.text, /Plan 015 replay/)
  assert.match(r.text, /2026-12-09-humanoid-ai-data-collector/)
  assert.match(r.text, /old APPLY 72/)
  assert.match(r.text, /operator/)
  assert.ok(r.disagreements.some((d) => d.app_id === APP && d.new === 'SKIP'))
  assert.deepEqual(readdirSync(dir, { recursive: true }).sort(), before)
  assert.equal(existsSync(join(dir, 'assess', 'facts.json')), false)
  assert.equal(readFileSync(join(dir, 'posting.md'), 'utf8'), readFileSync(join(FIX, APP, 'posting.md'), 'utf8'))
})

test('slice 10 review: a verdict the missing parts could still change is open, not a disagreement', async () => {
  const { root } = campaign()
  const LAW = '2026-11-18-lawhive-data-analyst'
  const KROO = '2026-11-30-kroo-junior-data-protection-analyst-london'
  const line = (app, company, role, verdict, score) => append(join(root, 'campaign', 'timeline.jsonl'), { ts: '2026-11-30T12:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', company, role, url: 'https://example.com/' + app, first_seen_at: '2026-11-30', verdict, score, profile: 'ai-agents', found_via: 'feed:ashby' }, { campaignId: 'c1' })
  line(LAW, 'Lawhive', 'Data Analyst', 'APPLY', 62)
  line(KROO, 'Kroo', 'Junior Data Protection Analyst', 'APPLY', 50)
  const r = await replay(root)
  const law = r.fixtures.find((f) => f.app_id === LAW)
  // A career role's partial score has no E (up to 35) and no Q (up to 10): from its partial it can still reach APPLY.
  assert.equal(law.partial.open, true)
  assert.ok(law.partial.possible.includes('APPLY'))
  assert.ok(!r.disagreements.some((d) => d.app_id === LAW))
  // Kroo has no title or pay points: with E and Q at their most it reaches MAYBE, never APPLY, so it still disagrees.
  assert.ok(r.disagreements.some((d) => d.app_id === KROO))
  // Humanoid can gain only Q (10) and stays a SKIP whatever the employer check says: still a disagreement.
  assert.ok(r.disagreements.some((d) => d.app_id === APP && d.new === 'SKIP'))
})
