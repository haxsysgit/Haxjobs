// Plan 059 slice 3A: the artifact host source and its pure shaping. No browser, no client plugin and no fake card.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  artifactKindLabel, artifactLabelOf, recentTrace, shelfArtifacts, snapshotOfPlan, versionDiff, versionsOf,
} from '../hj-shell/app/artifact-format.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/

test('artifact host: turn-based widgets and a live question dock, no shelf and no side sheet', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ LiveQuestionDock, TurnArtifacts \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes('ArtifactShelf'), 'the stacked shelf is no longer mounted')
  assert.ok(!entry.includes('ArtifactSheet'), 'the side sheet is no longer mounted')
  assert.ok(!entry.includes('ArtifactInline'), 'no artifact widget is fixed to the composer')
  assert.ok(!entry.includes("id: 'hj-artifact-sheet'"), 'there is no artifact overlay seat')
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-artifacts', order: 45, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, TurnArtifacts\)/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-question-live', order: 24, locale: NS,\s*\}, LiveQuestionDock\)/)
  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ ApprovalShelfCard, ApprovalArtifactSheet, approvalArtifactTitle \} from '\.\/v3\/ApprovalArtifact\.jsx'/)
  assert.match(host, /import \{ DraftShelfCard, DraftArtifactSheet, draftArtifactTitle \} from '\.\/v3\/DraftArtifact\.jsx'/)
  assert.match(host, /export const ARTIFACT_RENDERERS = Object\.freeze\(\{\s*plan: \{ Card: PlanShelfCard, Sheet: PlanArtifactSheet \},\s*approval: \{ Card: ApprovalShelfCard, Sheet: ApprovalArtifactSheet \},\s*draft: \{ Card: DraftShelfCard, Sheet: DraftArtifactSheet \},\s*live: \{ Card: LiveShelfCard, Sheet: LiveArtifactSheet \},\s*watch: \{ Card: WatchShelfCard, Sheet: WatchArtifactSheet \},\s*\}\)/)
  assert.ok(!host.includes('question: {'), 'questions use the inline widget, not the artifact renderer map')
  assert.match(host, /export function TurnArtifacts/)
  assert.match(host, /export function LiveQuestionDock/)
  assert.match(host, /data-hj-artifacts-turn=\{turn\?\.turn \?\? ''\}/)
  assert.match(host, /HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\}/)
  assert.match(host, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variants\} \/>/)
  assert.ok(!host.includes('iframe'), 'no iframe')
  assert.ok(!host.includes('createPortal'), 'the widget stays in the turn')
  assert.ok(!emDash.test(host), 'no em dash in the artifact host')
})

test('turn artifact CSS: clean card in the turn, no side sheet', () => {
  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-tab\.is-active/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-foot-clean/)
  assert.match(css, /\.hja-question-dock/)
  assert.ok(!css.includes('.hja-sheet'))
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour in turn-artifacts.css')
})

test('artifact store: one read/action route, no local fake artifact, one open artifact at a time', () => {
  const store = src('artifact-store.js')
  assert.match(store, /\/haxjobs\/artifacts/)
  assert.match(store, /export async function loadArtifacts/)
  assert.match(store, /export async function refreshArtifacts/)
  assert.match(store, /export async function artifactAction/)
  assert.match(store, /export function openArtifact/)
  assert.match(store, /export function closeArtifact/)
  assert.match(store, /state = \{ \.\.\.state, openId: value \}/)
  assert.ok(!/setInterval\(/.test(store), 'the component owns refresh timing, not the store')
})

test('artifact host CSS: tokens only, 430px sheet on the right and a bottom sheet on the phone', () => {
  const css = src('artifact-host.css')
  assert.match(css, /\.hja-sheet \{[^}]*width: 430px/)
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.hja-sheet \{ bottom: calc\(58px \+ env\(safe-area-inset-bottom, 0px\)\); \}/)
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*?\.hja-sheet \{[^}]*width: 100%/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour in artifact-host.css')
  assert.match(css, /var\(--scrim\)/)
  assert.match(css, /var\(--paper\)/)
  assert.match(css, /var\(--ink\)/)
})

test('artifact format: only active artifacts with a renderer reach the shelf', () => {
  const renderers = {
    plan: { Card: () => null, Sheet: () => null },
    approval: { Card: () => null, Sheet: () => null },
    draft: { Card: () => null, Sheet: () => null },
  }
  const artifacts = [
    { id: 'plan:a', kind: 'plan', active: true },
    { id: 'plan:b', kind: 'plan', active: false },
    { id: 'draft:c', kind: 'draft', active: true },
    { id: 'draft:old', kind: 'draft', active: false, state: 'sent' },
    { id: 'approval:apr-1', kind: 'approval', active: true },
    // A draft already owns this send request, so its legacy approval card never doubles the draft card.
    { id: 'approval:apr-draft', kind: 'approval', active: true, compose: true, approval: { id: 'apr-draft' } },
    { id: 'draft:owned', kind: 'draft', active: true, request_id: 'apr-draft' },
    // One-off job and pack records are turn-bound and never shelf artifacts.
    { id: 'job:role-a', kind: 'job', active: true, mode: 'turn' },
    { id: 'pack:role-b', kind: 'pack', active: true, mode: 'turn' },
    { id: 'question:q-1', kind: 'question', active: true },
    { id: 'approval:apr-2', kind: 'approval', active: false },
    null,
  ]
  assert.deepEqual(shelfArtifacts(artifacts, renderers).map((a) => a.id), ['plan:a', 'draft:c', 'approval:apr-1', 'draft:owned'])
  assert.equal(artifactKindLabel('plan'), 'Plan')
  assert.equal(artifactKindLabel('draft'), 'Draft email')
  assert.equal(artifactKindLabel('mystery'), 'mystery')
  assert.equal(artifactLabelOf({ kind: 'draft', payload: { channel: 'email' } }), 'Draft email')
  assert.equal(artifactLabelOf({ kind: 'draft', payload: { channel: 'message' } }), 'Draft message')
  assert.equal(artifactLabelOf({ kind: 'draft', approval: { payload: { channel: 'message' } }, payload: { channel: 'email' } }), 'Draft message')
})

test('artifact versions: newest first and a short real diff, never a fake history', () => {
  const record = { versions: [{ version: 1 }, { version: 3 }, { version: 2 }] }
  assert.deepEqual(versionsOf(record).map((v) => v.version), [3, 2, 1])
  const old = { lines: { title: 'Old', goal: 'Find work', 'step:a': 'Find agencies' }, steps: [{ id: 'a', label: 'Find agencies' }] }
  const now = { lines: { title: 'New', goal: 'Find work', 'step:a': 'Find agencies' }, steps: [{ id: 'a', label: 'Find agencies' }] }
  assert.deepEqual(versionDiff(old, now), [{ label: 'Title', from: 'Old', to: 'New' }])
  assert.deepEqual(versionDiff(old, old), [])
  const earlier = { title: 'New', goal: 'Find work', lines: { title: 'New', goal: 'Find work', 'step:a': 'Ask agencies' }, steps: [{ id: 'a', label: 'Find agencies' }] }
  assert.deepEqual(versionDiff(earlier, now), [{ label: 'Step: Find agencies', from: 'Ask agencies', to: 'Find agencies' }])
})

test('artifact trace: one quiet line only while fresh', () => {
  const now = Date.parse('2027-01-02T12:00:00Z')
  assert.equal(recentTrace([], { now }), null)
  assert.equal(recentTrace([{ at: '2027-01-02T11:55:00Z', text: 'You put aside the draft email.' }], { now }).text, 'You put aside the draft email.')
  assert.equal(recentTrace([{ at: '2027-01-02T10:00:00Z', text: 'Old' }], { now }), null)
})

test('plan snapshot shaping keeps the real fields the History view compares', () => {
  const plan = {
    title: 'Try local agencies', goal: 'Find work', status: 'agreed', version: 4,
    parts: [{ name: 'Work', steps: [{ id: 'one', label: 'Ask agencies', who: 'you', starts: { on: 'agreed' }, once: true, mark: 'ask', done: null }] }],
    review: { on: '2027-01-20', due: false }, look: null, proposed: null,
    lines: { title: 'Try local agencies', goal: 'Find work', 'step:one': 'Ask agencies' },
  }
  const snap = snapshotOfPlan(plan)
  assert.equal(snap.title, 'Try local agencies')
  assert.equal(snap.next, 'Ask agencies')
  assert.equal(snap.steps[0].done, false)
  assert.equal(snap.lines['step:one'], 'Ask agencies')
})
