// Plan 059 slice 3B: the clean plan card in the turn, the real review and decisions, Open plan and the quiet legacy
// plan line. Source guards and a pure app-control check; no model run and no browser here.
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { addStrategy } from '../../../../hj/lib/strategy.mjs'
import { openPage } from '../../../../hj/lib/app-control.mjs'

const HERE = import.meta.dirname
const APP = join(HERE, '..', 'hj-shell', 'app')
const REPO = join(HERE, '..', '..', '..', '..')
const src = (p) => readFileSync(join(APP, p), 'utf8')
const NO_DASH = /\u2014/
const NOW = new Date('2027-01-02T12:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const plan = (id) => ({
  id, title: 'Try local agencies', goal: 'Find a local warehouse role.', tracks: ['Test work'],
  why: { kind: 'trial', says: 'Try local agencies first.', confidence: 'medium', sources: [], seen: [] },
  fit: { relies_on: ['preference/location: London'], missing: [], not_when: [] },
  parts: [{ name: 'Work', steps: [{ id: 'choose', label: 'Say which agencies to try', actor: 'person', starts: { on: 'agreed' }, sends: false, depends_on: [], done: { says: 'Chosen', proof: { by: 'person' } } }] }],
  signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
  review: { on: '2027-01-20', change_if: [], stop_if: [] },
})

test('app_open: Hax can open the real plan page by plan id and only while that plan exists', () => {
  const r = mkdtempSync(join(tmpdir(), 'hj-plan-open-'))
  made.push(r)
  writePerson(r)
  addStrategy(r, plan('test-plan'), { now: NOW, by: 'hax', model: 'test' })
  const out = openPage(r, { page: 'plan', id: 'test-plan' })
  assert.match(out.said, /opens the plan over this chat/)
  assert.throws(() => openPage(r, { page: 'plan' }), /give the plan's id/)
  assert.throws(() => openPage(r, { page: 'plan', id: 'no-such-plan' }), /is not one/)
  assert.match(readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app', 'screen.js'), 'utf8'), /plan: \[null, \(\{ about \}\) => \{ goPlace\('hj-hax'\); openPlan\(about \|\| ''\) \}\]/)
})

test('3B window: one clean plan turn card with the real overview, review, decisions and Open plan', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /plan: \{ TurnCard: PlanTurnCard \}/)
  const planJsx = src('plan.jsx')
  for (const needed of ['export function PlanTurnCard', 'export function LegacyPlanLine', 'Open plan', 'LookBack', 'ChangeDecide', 'DraftDecide', 'Did']) {
    assert.ok(planJsx.includes(needed), `plan.jsx carries ${needed}`)
  }
  assert.ok(!planJsx.includes('export function PlanShelfCard'), 'no shelf card export')
  assert.ok(!planJsx.includes('export function PlanArtifactSheet'), 'no sheet export')
  assert.ok(!planJsx.includes('function PlanHistory'), 'the in-card History is gone; history lives on the plan page')
  assert.ok(!planJsx.includes('hja-history') && !planJsx.includes('hja-versions') && !planJsx.includes('hja-diff'), 'no in-card history diff markup')
  assert.ok(!planJsx.includes('export function StrategyCard'), 'the old in-thread plan card is gone')
  assert.ok(!planJsx.includes('export function StrategiesCard'), 'the old all-plans card is gone')
  assert.ok(!planJsx.includes('function DidCard'), 'the old did card is gone')
  assert.ok(!planJsx.includes('useNewest'), 'the old duplicate-card tracking is gone')
  assert.match(planJsx, /<article className="hja-plan-card" data-hj-artifact=\{artifact\.id\}>/)
  assert.ok(!planJsx.includes('data-hj-artifact-sheet') && !planJsx.includes('hja-plan-sheet') && !planJsx.includes('hja-plan-card-body'), 'no old shelf or sheet classes')
  assert.match(planJsx, /<button type="button" className="hjf-btn ghost" onClick=\{\(\) => openPlan\(s\.id\)\}>Open plan/)
  assert.ok(!NO_DASH.test(planJsx), 'no em dash in plan.jsx')
})

test('3B thread: legacy plan fences draw one quiet line with a real Open plan link, never the old card or review', () => {
  const fences = src('fences.jsx')
  assert.match(fences, /import \{ LegacyPlanLine, QuestionsCard \} from '\.\/plan\.jsx'/)
  assert.match(fences, /if \(kind === 'strategy'\) return <LegacyPlanLine id=\{parsed\.id\} \/>/)
  assert.match(fences, /if \(kind === 'strategies'\) return <LegacyPlanLine \/>/)
  assert.ok(!/StrategyCard|StrategiesCard|PlanCard/.test(fences), 'the thread no longer draws the old plan card path')
  const legacy = src('plan.jsx')
  assert.match(legacy, /A plan from earlier in our talk/)
  assert.match(legacy, /<Fold action=\{<Link onClick=\{\(\) => openPlan\(s\.id\)\}>Open plan<\/Link>\}>Plan: <b>\{s\.title\}<\/b><\/Fold>/)
})

test('3B plan history: history stays on the plan page, not in the turn card', () => {
  const planJsx = src('plan.jsx')
  assert.match(planJsx, /<details className="hjp-history">\s*<summary>What has changed<\/summary>/)
  assert.ok(!planJsx.includes('versionsOf(artifact)'), 'the turn card does not render artifact versions')
  assert.ok(!planJsx.includes('versionDiff(') && !planJsx.includes('snapshotOfPlan('), 'the turn card does not shape version history')
  const planCss = src('plan.css')
  assert.match(planCss, /\.hja-plan-card \{ display: grid; gap: 14px; padding: 16px 18px; border: 1px solid var\(--rule\); border-radius: 16px;/)
  assert.ok(!planCss.includes('.hja-history') && !planCss.includes('.hja-versions') && !planCss.includes('.hja-diff'), 'no retired in-card history styles')
  assert.ok(!planCss.includes('.hja-plan-sheet') && !planCss.includes('.hja-plan-card-body') && !planCss.includes('.hja-plan-missing'), 'no retired shelf or sheet plan styles')
  assert.ok(!NO_DASH.test(planCss), 'no em dash in plan.css')
})
