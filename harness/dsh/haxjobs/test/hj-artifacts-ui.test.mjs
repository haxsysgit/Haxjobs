// Plan 059: the turn-based artifact cards and their pure shaping. No browser, no client plugin and no fake card.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  approvalExpiryWords, artifactFocusId, artifactKindLabel, artifactLabelOf, turnArtifacts,
} from '../hj-shell/app/artifact-format.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/

function walk(dir, base = '') {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) { if (entry.name !== 'fonts') out.push(...walk(join(dir, entry.name), rel)); continue }
    if (/\.(?:js|jsx|css)$/.test(entry.name)) out.push(rel)
  }
  return out
}

test('artifact host: clean turn cards only, with a real renderer map and no retired host code', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ TurnArtifacts \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes('ArtifactShelf'), 'no stacked shelf is mounted')
  assert.ok(!entry.includes('ArtifactSheet'), 'no side sheet is mounted')
  assert.ok(!entry.includes('ArtifactInline'), 'no widget is fixed to the composer')
  assert.ok(!entry.includes("id: 'hj-artifact-sheet'"), 'there is no artifact overlay seat')
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-artifacts', order: 45, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, TurnArtifacts\)/)
  assert.ok(!entry.includes('hj-question-live'), 'no question card is mounted above the composer')

  const host = src('artifact-host.jsx')
  assert.match(host, /export const ARTIFACT_RENDERERS = Object\.freeze\(\{\s*plan: \{ TurnCard: PlanTurnCard \},\s*approval: \{ TurnCard: ApprovalTurnCard \},\s*draft: \{ TurnCard: DraftTurnCard \},\s*live: \{ TurnCard: LiveTurnCard \},\s*watch: \{ TurnCard: WatchTurnCard \},\s*\}\)/)
  for (const kind of ['question', 'job', 'pack', 'team', 'receipt', 'reference', 'start']) {
    assert.ok(!new RegExp(`\\b${kind}: \\{ TurnCard:`).test(host), `${kind} has no turn card renderer`)
  }
  assert.match(host, /export function DraftTurnCard/)
  assert.match(host, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variants\} \/>/)
  assert.match(host, /export function TurnArtifacts/)
  assert.match(host, /data-hj-artifacts-turn=\{turn\?\.turn \?\? ''\}/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.match(host, /turnArtifacts\(state\.artifacts, ARTIFACT_RENDERERS\)\.filter\(\(artifact\) => inTurn\(artifact\.updated_at \?\? artifact\.created_at\)\)/)
  assert.match(host, /hja-turn-answered/)
  assert.match(host, /questionReceipt/)
  assert.ok(!host.includes('iframe'), 'no iframe')
  assert.ok(!host.includes('createPortal'), 'the card stays in the turn')
  assert.ok(!host.includes('ArtifactCallNode') && !host.includes('AskCallNode') && !host.includes('LiveQuestionDock'), 'no retired custom nodes or dock')
  assert.ok(!host.includes('ARTIFACT_CALL_KIND') && !host.includes('artifactCallDefinition') && !host.includes('askCallDefinition'), 'no retired call definitions')
  assert.ok(!host.includes('artifact-host.css') && !host.includes('artifact-inline.css'), 'no retired stylesheets are imported')
  assert.ok(!emDash.test(host), 'no em dash in the artifact host')
})

test('turn artifact CSS: clean cards in the turn, tokens only and no retired classes', () => {
  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-tab\.is-active/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-foot-clean/)
  assert.match(css, /\.hja-turn-card\.is-lit/)
  assert.match(css, /\.hja-turn \.hja-approval-card/)
  assert.match(css, /\.hja-turn \.hjq-card/)
  assert.match(css, /\.hja-turn-answered/)
  assert.match(css, /@media \(pointer: coarse\)/)
  assert.ok(!/hja-(?:shelf|sheet|inline)/.test(css), 'no retired shelf, sheet or inline classes')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour in turn-artifacts.css')
  assert.ok(!emDash.test(css), 'no em dash in turn-artifacts.css')
  for (const file of ['v3/live-artifact.css', 'v3/watch-artifact.css', 'v3/hax-question.css']) {
    const text = src(file)
    assert.ok(!/hja-(?:shelf|sheet|inline)/.test(text), `${file} has no retired class names`)
    assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(text), `${file} uses tokens, not literal colours`)
    assert.ok(!text.includes('!important'), `${file} has no !important`)
    assert.ok(!emDash.test(text), `${file} has no em dash`)
  }
})

test('artifact store: one read/action route, no local fake artifact, one focus request at a time', () => {
  const store = src('artifact-store.js')
  assert.match(store, /\/haxjobs\/artifacts/)
  assert.match(store, /export async function loadArtifacts/)
  assert.match(store, /export async function refreshArtifacts/)
  assert.match(store, /export async function artifactAction/)
  assert.match(store, /export function openArtifact/)
  assert.match(store, /export function closeArtifact/)
  assert.match(store, /state = \{ \.\.\.state, openId: value \}/)
  assert.ok(!/setInterval\(/.test(store), 'the component owns refresh timing, not the store')
  assert.ok(!/shelf|sheet/i.test(store), 'no shelf or sheet wording in the store')
})

test('artifact format: only active artifacts with a real TurnCard reach the turn', () => {
  const renderers = {
    plan: { TurnCard: () => null },
    approval: { TurnCard: () => null },
    draft: { TurnCard: () => null },
    live: { TurnCard: () => null },
    watch: { TurnCard: () => null },
  }
  const live = (over = {}) => ({
    id: 'live:run-1', kind: 'live', active: true, trigger: 'asked',
    live: { running: true, attention: false }, ...over,
  })
  const watch = (over = {}) => ({ id: 'watch:active', kind: 'watch', active: true, control: 'retry', ...over })
  const artifacts = [
    { id: 'plan:a', kind: 'plan', active: true },
    { id: 'plan:b', kind: 'plan', active: false },
    { id: 'draft:c', kind: 'draft', active: true },
    { id: 'draft:old', kind: 'draft', active: false, state: 'sent' },
    { id: 'approval:apr-1', kind: 'approval', active: true },
    // A draft already owns this send request, so its legacy approval card never doubles the draft card.
    { id: 'approval:apr-draft', kind: 'approval', active: true, compose: true, approval: { id: 'apr-draft' } },
    { id: 'draft:owned', kind: 'draft', active: true, request_id: 'apr-draft' },
    // One-off job and pack records are turn-bound tool cards and never turn cards.
    { id: 'job:role-a', kind: 'job', active: true, mode: 'turn' },
    { id: 'pack:role-b', kind: 'pack', active: true, mode: 'turn' },
    { id: 'question:q-1', kind: 'question', active: true },
    { id: 'approval:apr-2', kind: 'approval', active: false },
    live(),
    live({ id: 'live:ended', active: true, live: { running: false, attention: false } }),
    live({ id: 'live:attention', active: true, trigger: 'decision', live: { running: false, attention: true } }),
    watch(),
    watch({ id: 'watch:off', active: true, control: '' }),
    null,
  ]
  assert.deepEqual(
    turnArtifacts(artifacts, renderers).map((a) => a.id),
    ['plan:a', 'draft:c', 'approval:apr-1', 'draft:owned', 'live:run-1', 'live:attention', 'watch:active'],
  )
  assert.equal(artifactKindLabel('plan'), 'Plan')
  assert.equal(artifactKindLabel('draft'), 'Draft email')
  assert.equal(artifactKindLabel('mystery'), 'mystery')
  assert.equal(artifactLabelOf({ kind: 'draft', payload: { channel: 'email' } }), 'Draft email')
  assert.equal(artifactLabelOf({ kind: 'draft', payload: { channel: 'message' } }), 'Draft message')
  assert.equal(artifactLabelOf({ kind: 'draft', approval: { payload: { channel: 'message' } }, payload: { channel: 'email' } }), 'Draft message')
  assert.equal(artifactLabelOf({ kind: 'approval', compose: true, approval: { payload: { channel: 'email' } } }), 'Draft email')
  const now = new Date(2027, 0, 2, 11, 50, 0).getTime()
  assert.equal(approvalExpiryWords(new Date(2027, 0, 2, 12, 0, 0).toISOString(), { now }), 'Expires at 12:00')
  assert.equal(approvalExpiryWords(new Date(2027, 0, 4, 0, 50, 0).toISOString(), { now }), 'Expires in 37 hours')
  assert.equal(approvalExpiryWords('', { now }), '')
})

test('artifact focus: a Needs you link targets the real turn card, or the draft that owns its send request', () => {
  assert.equal(artifactFocusId('', []), '')
  assert.equal(artifactFocusId('approval:apr-1', []), 'approval:apr-1')
  const artifacts = [{ id: 'draft:abc', kind: 'draft', request_id: 'apr-1', approval: { id: 'apr-1' } }]
  assert.equal(artifactFocusId('approval:apr-1', artifacts), 'draft:abc', 'a draft-owned send request focuses the draft card')
  assert.equal(artifactFocusId('plan:p1', artifacts), 'plan:p1')

  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ artifactFocusId, turnArtifacts \} from '\.\/artifact-format\.js'/)
  assert.match(host, /const target = artifactFocusId\(state\.openId, state\.artifacts\)/)
  assert.match(host, /node\.scrollIntoView\?\.\(\{ behavior: reduce \? 'auto' : 'smooth', block: 'center' \}\)/)
  assert.match(host, /setLit\(target\)/)
  assert.match(host, /closeArtifact\(\)/)
  assert.match(host, /if \(state\.loaded && !state\.loading && !globalThis\.document\?\.querySelector/)
  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn-card\.is-lit \{ outline: 2px solid var\(--action\)/)
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/)

  const focus = src('v3/approval-focus.js')
  assert.match(focus, /openArtifact\(value\)/)
  assert.match(focus, /goPlace\('hj-hax'\)/)
  const needs = src('v3/NeedsYou.jsx')
  assert.match(needs, /Review in Hax/)
  assert.match(needs, /focusApproval\(req\.id\)/)
})

test('retired artifact UI files and names stay out of the window and the built bundle', () => {
  const retiredFiles = [
    'artifact-host.css', 'artifact-inline.css', 'v3/DraftArtifact.jsx', 'v3/draft-artifact.css',
    'v3/question-carriers.js', 'v3/AskBox.jsx', 'ask-store.js', 'v3/ask-box.css', 'v3/ApprovalDock.jsx',
  ]
  for (const file of retiredFiles) assert.equal(existsSync(join(DIR, file)), false, `${file} is deleted`)

  const retired = [
    'ArtifactShelf', 'ArtifactSheet', 'ArtifactInline', 'ARTIFACT_CALL_KIND', 'ASK_CALL_KIND', 'callDefinition',
    'ArtifactCallNode', 'AskCallNode', 'artifactCallDefinition', 'askCallDefinition', 'LiveQuestionDock', 'HaxQuestionStale',
    'PlanShelfCard', 'ApprovalShelfCard', 'DraftShelfCard', 'LiveShelfCard', 'WatchShelfCard',
    'shelfArtifacts', 'liveNeedsShelf', 'watchNeedsShelf', 'liveOnShelf', 'watchOnShelf',
    'hja-shelf', 'hja-sheet', 'hja-inline', 'data-hj-artifact-sheet', 'data-hj-artifact-inline',
  ]
  const sources = walk(DIR).map((file) => ({ file, text: readFileSync(join(DIR, file), 'utf8') }))
  for (const needle of retired) {
    const hit = sources.find(({ text }) => text.includes(needle))
    assert.equal(hit, undefined, `${needle} is gone from the window sources${hit ? ` (found in ${hit.file})` : ''}`)
  }

  // The active artifact modules speak of turn cards, not shelf or sheet records or wording.
  for (const file of [
    'artifact-host.jsx', 'artifact-format.js', 'artifact-store.js', 'v3/ApprovalArtifact.jsx', 'v3/LiveArtifact.jsx',
    'v3/live-artifact.js', 'v3/WatchArtifact.jsx', 'v3/watch-artifact.js', 'v3/HaxQuestion.jsx', 'v3/question-card.js',
    'v3/draft-artifact.js',
  ]) {
    assert.ok(!/shelf|sheet/i.test(src(file)), `${file} has no shelf or sheet wording`)
    assert.ok(!emDash.test(src(file)), `${file} has no em dash`)
  }

  const built = readFileSync(join(DIR, '..', 'client.js'), 'utf8')
  for (const needle of ['hja-shelf', 'hja-sheet', 'hja-inline', 'ArtifactShelf', 'ArtifactSheet', 'ArtifactInline', 'LiveQuestionDock', 'HaxQuestionStale', 'PlanShelfCard', 'ApprovalShelfCard', 'DraftShelfCard', 'LiveShelfCard', 'WatchShelfCard', 'artifactCallDefinition', 'artifact-inline.css', 'artifact-host.css']) {
    assert.ok(!built.includes(needle), `the built client has no retired ${needle}`)
  }
})
