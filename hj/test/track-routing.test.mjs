// Plan 037 Block 1: tracks are career directions (profiles + keywords + sector words), not single profiles.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readTracks, proposeTrack, agreeTrack } from '../lib/tracks.mjs'
import { trackForRole } from '../lib/wayin.mjs'

const NOW = new Date('2026-12-17T18:30:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
function rootWithModel() {
  const root = mkdtempSync(join(tmpdir(), 'hj-track-route-')); made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'model'), { recursive: true })
  writeFileSync(join(root, 'model', 'model.json'), JSON.stringify({ model_id: 'test-applicant-model', person: 'Test Person', revision: 18, as_of: '2026-12-15', schema: 'hax.model.sources/3' }, null, 2))
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), '')
  return root
}
const proposals = [
  { id: 'ai-software', name: 'AI and software engineering', aim: 'Goal', profiles: ['llm-applications', 'software'], branches: ['AI and agent engineering', 'Software engineering'], keywords: ['ai engineer', 'agent engineer', 'llm', 'software engineer', 'backend', 'full stack', 'platform', 'frontend', 'python developer', 'forward deployed', 'solutions engineer'], how: 'Goal track; direct apps plus referrals and portfolio.', sources: ['LinkedIn Jobs', 'Otta', 'company careers pages'], rules: ['owner names the role before submit', 'no auto-submit'], priority: 1, why: 'Dream track' },
  { id: 'office-it-bridge', name: 'Office and IT bridge', aim: 'Next', profiles: ['support', 'analysis'], branches: ['Technical support', 'Analysis and data'], keywords: ['service desk', 'helpdesk', 'application support', 'technical support', 'support analyst', 'implementation', 'project support', 'business analyst', 'data analyst', 'operations analyst', 'reporting analyst', 'pmo', 'qa analyst', 'test analyst', 'technical account', 'customer success'], how: 'Bridge into UK office work; fast targeted applications.', sources: ['Indeed', 'LinkedIn', 'CV-Library', 'company careers pages'], rules: ['owner names the role before submit'], priority: 2, why: 'Build UK experience' },
  { id: 'public-sector-graduate', name: 'Public sector and graduate schemes', aim: 'Alongside', profiles: ['llm-applications', 'software', 'analysis', 'support'], branches: ['Public sector and graduate schemes'], sector_keywords: ['civil service', 'government', 'council', 'local authority', 'nhs', 'hospital', 'university', 'college', 'housing association', 'police', 'public sector', 'jobcentre', 'dwp', 'hmrc', 'home office', 'ministry of defence'], keywords: [], how: 'Eligibility first; official portals; long timelines.', sources: ['Civil Service Jobs', 'NHS Jobs', 'jobs.service.gov.uk'], rules: ['eligibility screen before applying', 'owner verifies clearance/nationality/visa'], priority: 3, why: 'Structured alternative path' },
  { id: 'income-hands-on', name: 'Hands-on and soft FM income', aim: 'Paying the way', profiles: ['example-front', 'cleaning', 'kitchen', 'warehouse', 'events', 'operator'], branches: ['Front of house and workplace hosting', 'Cleaning', 'Kitchen and catering', 'Warehouse and removals', 'Events', 'AI and robot operations'], keywords: ['cleaner', 'cleaning', 'facilities', 'reception', 'front of house', 'concierge', 'events', 'warehouse', 'kitchen', 'catering', 'porter', 'housekeep'], how: 'Income while Goal/Bridge run; agencies and portals, no hiring-manager hunt.', sources: ['agencies', 'Eploy portals', 'Indeed', 'Reed'], rules: ['no hiring-manager search by default', 'owner names role before submit'], priority: 4, why: 'Income and activity' },
]
test('four-track proposal keeps fields, agrees into the model and routes jobs', () => {
  const r = rootWithModel()
  for (const p of proposals) proposeTrack(r, p, { now: NOW })
  const proposed = readTracks(r, { now: NOW }).proposals
  assert.equal(proposed.length, 4)
  assert.deepEqual(proposed.find((p) => p.id === 'ai-software').profiles, ['llm-applications', 'software'])
  assert.equal(proposed.find((p) => p.id === 'ai-software').how, 'Goal track; direct apps plus referrals and portfolio.')
  assert.equal(proposed.find((p) => p.id === 'income-hands-on').priority, 4)
  for (const p of proposals) agreeTrack(r, p.id, { now: NOW })
  const tracks = readTracks(r, { now: NOW }).tracks
  assert.equal(tracks.length, 4)
  const t = tracks.find((x) => x.id === 'income-hands-on')
  assert.equal(t.how, 'Income while Goal/Bridge run; agencies and portals, no hiring-manager hunt.')
  assert.deepEqual(t.rules, ['no hiring-manager search by default', 'owner names role before submit'])

  // Routing by profile + title/sector.
  assert.equal(trackForRole(tracks, { profile: 'cleaning', role: 'Cleaning Operative VA136', company: 'Exampleco16' })?.id, 'income-hands-on')
  assert.equal(trackForRole(tracks, { profile: 'software', role: 'AI Engineer', company: 'Acme' })?.id, 'ai-software')
  assert.equal(trackForRole(tracks, { profile: 'support', role: 'IT Support Analyst', company: 'Acme' })?.id, 'office-it-bridge')
  assert.equal(trackForRole(tracks, { profile: 'analysis', role: 'Data Analyst', company: 'Acme' })?.id, 'office-it-bridge')
  // A public-sector employer wins for office profiles, even where a profile could belong to another track.
  assert.equal(trackForRole(tracks, { profile: 'software', role: 'Software Engineer', company: 'Leeds City Council', url: 'https://jobs.leeds.gov.uk/1' })?.id, 'public-sector-graduate')
  assert.equal(trackForRole(tracks, { profile: 'support', role: 'IT Support Officer', company: 'NHS Trust' })?.id, 'public-sector-graduate')
  // Hands-on roles at a public employer still route to income (public track covers office profiles only).
  assert.equal(trackForRole(tracks, { profile: 'cleaning', role: 'Cleaner', company: 'Leeds City Council' })?.id, 'income-hands-on')
  // No keyword/profile match: no track; Hax fallback.
  assert.equal(trackForRole(tracks, { profile: 'unknown', role: 'Astronaut', company: 'Space Co' }), null)
  // Explicit track id wins.
  assert.equal(trackForRole(tracks, { track: 'track/ai-software', profile: 'cleaning', role: 'Cleaner' })?.id, 'ai-software')
})
