// Plan 013.5 H: the monthly check of a live profile against its last pack. Written before the CLI, next and brief.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { checkLive, liveChecksDue, expectedLines, lastPack } from '../lib/surface.mjs'
import { nextSteps, asNextText } from '../lib/next.mjs'
import { brief, asBriefText } from '../lib/state.mjs'

const PACK = `# LinkedIn profile v3 (paste copy, no claim tags)

## Headline

Data Engineer | I build reliable data pipelines

## About

I build data pipelines and reporting tools that teams can trust.

What I do:
• I build data pipelines and the tests that keep them honest
• I check reporting against the source

## Post

Withdrawn on the owner's word, 2026-11-23. Redraft by person rules 21.
`
const LIVE = `Alex Morgan
Data Engineer | I build reliable data pipelines
Bristol, England
About
I build data pipelines and reporting tools that teams can trust.
What I do:
• I build data pipelines and the tests that keep them honest
• I check reporting against the source
Activity, Experience, Education, Skills, and a good deal more of the page text so that it reads as a whole profile page.`

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-surface-'))
  const manifest = writePerson(root)
  writeFileSync(join(root, manifest.paths.applicant_model), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'person/right-to-work': { values: { valid_until: '2028-10-16' } } }, changes: [] }))
  const s = join(root, 'campaign', 'surfaces')
  mkdirSync(join(s, 'linkedin', 'packs'), { recursive: true })
  writeFileSync(join(s, 'linkedin', 'packs', 'v3-paste.md'), PACK)
  writeFileSync(join(s, 'linkedin', 'applied.jsonl'), [
    JSON.stringify({ date: '2026-10-26', pack_path: 'campaign/surfaces/linkedin/packs/old.md' }),
    JSON.stringify({ date: '2026-11-23', pack_path: '/home/x/Haxjobs/campaign/surfaces/linkedin/packs/v3-paste.md' }),
    JSON.stringify({ date: '2026-11-23', applied: ['a project deleted'] }),
  ].join('\n') + '\n')
  writeFileSync(join(s, 'policy.json'), JSON.stringify({ retired_emails: ['old@example.com'], never_reintroduce: [{ token: 'oldco', why: 'removed' }] }))
  writeFileSync(join(s, 'live-check.json'), JSON.stringify({ every_days: 30, surfaces: [{ surface: 'linkedin', url: 'https://www.linkedin.com/in/x/', pack: 'applied' }] }))
  return root
}
const T = new Date('2026-11-30T12:00:00Z')

test('the pack is the newest applied line that names one; its lines leave out headings and withdrawn sections', () => {
  const root = campaign()
  assert.equal(lastPack(root, { surface: 'linkedin', pack: 'applied' }), 'campaign/surfaces/linkedin/packs/v3-paste.md')
  const lines = expectedLines(PACK).map((l) => l.line)
  assert.ok(lines.includes('I build data pipelines and the tests that keep them honest'))
  assert.ok(!lines.some((l) => /Withdrawn|paste copy/.test(l)))
  assert.ok(!lines.includes('What I do:'), 'short labels are not checked')
  rmSync(root, { recursive: true, force: true })
})

test('a live profile that matches its pack passes and is recorded', () => {
  const root = campaign()
  const r = checkLive(root, { surface: 'linkedin', liveTexts: [LIVE], model: 'claude-opus-5-5', now: T })
  assert.equal(r.ok, true, JSON.stringify(r.missing))
  assert.equal(r.found, r.expected)
  const rec = readFileSync(join(root, 'campaign/surfaces/checks.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(rec.length, 1)
  assert.ok(!JSON.stringify(rec).includes('Bristol, England'), 'the live text itself is not kept')
  rmSync(root, { recursive: true, force: true })
})

test('a drifted line and a value that must never appear are named', () => {
  const root = campaign()
  const drifted = LIVE.replace('keep them honest', 'are quick').concat('\nPreviously at OldCo. Reach me at old@example.com. On a visa until October 2028.')
  const r = checkLive(root, { surface: 'linkedin', liveTexts: [drifted], model: 'claude-opus-5-5', now: T })
  assert.equal(r.ok, false)
  assert.deepEqual(r.missing.map((m) => m.section), ['About'])
  assert.equal(r.forbidden.length, 4, r.forbidden.join('; '))
  rmSync(root, { recursive: true, force: true })
})

test('a page that is too short, an unknown surface, and a dry run', () => {
  const root = campaign()
  assert.throws(() => checkLive(root, { surface: 'linkedin', liveTexts: ['Sign in'], model: 'm' }), /too short/)
  assert.throws(() => checkLive(root, { surface: 'tiktok', liveTexts: [LIVE], model: 'm' }), /no surface tiktok/)
  checkLive(root, { surface: 'linkedin', liveTexts: [LIVE], model: 'm', dryRun: true })
  assert.ok(!existsSync(join(root, 'campaign/surfaces/checks.jsonl')))
  rmSync(root, { recursive: true, force: true })
})

test('a check is due when never made or 30 days old; next and the brief say so', () => {
  const root = campaign()
  assert.equal(liveChecksDue(root, { now: T })[0].due, true)
  assert.match(asNextText(nextSteps(root, { now: T })), /check the live linkedin profile against its last pack/i)
  assert.doesNotMatch(asBriefText(brief(root, { now: T })), /Live profile checks/i, 'one place for it: hj next')
  checkLive(root, { surface: 'linkedin', liveTexts: [LIVE], model: 'm', now: T })
  const soon = new Date('2026-12-10T12:00:00Z')
  assert.equal(liveChecksDue(root, { now: soon })[0].due, false)
  assert.doesNotMatch(asNextText(nextSteps(root, { now: soon })), /live linkedin profile/i)
  assert.equal(liveChecksDue(root, { now: new Date('2026-12-30T12:00:00Z') })[0].due, true)
  rmSync(root, { recursive: true, force: true })
})
