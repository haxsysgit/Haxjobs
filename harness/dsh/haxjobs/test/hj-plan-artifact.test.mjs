// Plan 059 slice 3B: the plan artifact on the shelf, the review in the detail sheet, Open plan and the updated Hax
// instructions. Source guards and a pure app-control check; no model run and no browser here.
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

test('3B window: one plan renderer over the shelf and the sheet, the fold chevron, History and Open plan', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /plan: \{ Card: PlanShelfCard, Sheet: PlanArtifactSheet \}/)
  const planJsx = src('plan.jsx')
  for (const needed of ['export function PlanShelfCard', 'export function PlanArtifactSheet', 'export function LegacyPlanLine', 'function PlanHistory', 'History', 'Open plan', 'CardHead', 'useFold', 'LookBack', 'ChangeDecide', 'DraftDecide', 'Did']) {
    assert.ok(planJsx.includes(needed), `plan.jsx carries ${needed}`)
  }
  assert.ok(!planJsx.includes('export function StrategyCard'), 'the old in-thread plan card is gone')
  assert.ok(!planJsx.includes('export function StrategiesCard'), 'the old all-plans card is gone')
  assert.ok(!planJsx.includes('function DidCard'), 'the old did card is gone')
  assert.ok(!planJsx.includes('useNewest'), 'the old duplicate-card tracking is gone')
  assert.match(planJsx, /data-hj-artifact-card=\{artifact\.id\}/)
  assert.match(planJsx, /data-hj-artifact-sheet=\{artifact\.id\}/)
  assert.match(planJsx, /readLabel="Open details"/, 'the shelf card opens the detail sheet; Open plan in the sheet opens the page')
  assert.match(planJsx, /<button type="button" className="hjf-btn ghost" onClick=\{openFull\}>Open plan/)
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

test('3B version history: the sheet lists versions, a short diff and no restore for a plan', () => {
  const plan = src('plan.jsx')
  assert.match(plan, /versionsOf\(artifact\)/)
  assert.match(plan, /versionDiff\(v\.snapshot, current \?\? v\.snapshot\)/)
  assert.match(plan, /<summary>History<\/summary>/)
  assert.match(plan, /Same as the plan now\./)
  assert.ok(!/restore/i.test(plan.slice(plan.indexOf('function PlanHistory'), plan.indexOf('export function PlanShelfCard'))), 'plan history is read only, no fake restore')
})

test('3B instructions: Hax persona and the strategy skill teach the plan artifact and no old plan fence; the patch matches', () => {
  const persona = readFileSync(join(REPO, 'harness', 'dsh', 'hax', 'persona.md'), 'utf8')
  const patch = readFileSync(join(REPO, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'utf8')
  const skill = readFileSync(join(REPO, '.agents', 'skills', 'strategy', 'SKILL.md'), 'utf8')
  for (const text of ['`artifact` tool', 'kind `plan`', '`offer` for a draft plan', '`decision` when a look back', '`result` when you saved', '`asked` when they ask', 'app_open', 'History and Open plan']) {
    assert.ok(persona.includes(text), `persona teaches ${text}`)
  }
  assert.ok(!persona.includes('show its card'), 'persona no longer asks for a plan card in the thread')
  assert.ok(skill.includes("kind `plan`") && skill.includes('reason `decision`'), 'the strategy skill teaches the plan artifact')
  assert.ok(!skill.includes('show its card'), 'the strategy skill no longer asks for a plan card in the thread')
  assert.ok(!patch.includes('\u2014'), 'no em dash in the Hax patch')
  const marker = '              prefix: |\n'
  const start = patch.indexOf(marker)
  const end = patch.indexOf('          - id: agent-instructions', start)
  const body = patch.slice(start + marker.length, end).split('\n').map((line) => (line.startsWith('                ') ? line.slice(16) : line)).join('\n').trim()
  const prose = (s) => s.replace(/^# Hax\s*/, '').replace(/\s+/g, ' ').trim()
  assert.equal(prose(body), prose(persona), 'the preset persona is the persona file')
})
