// Plan 059 owner revision (2 January 2027): turn-based clean cards. Artifacts sit in the turn where Hax presents them,
// clean like the Claude draft widget; nothing is fixed to the composer. Questions are persisted turn cards, and the
// old tool rows for a shown ask or artifact card stay hidden while the card is the surface.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { artifactRefused, askRefused, hiddenToolRow, oneOffArtifactCard, toolSay, toolTools } from '../hj-shell/app/run.js'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (name) => readFileSync(join(APP, name), 'utf8')
const emDash = /\u2014/

test('turn artifacts: cards render in the turn, not fixed to the composer and never in a retired host', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ TurnArtifacts \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes('ArtifactShelf'), 'no shelf is mounted')
  assert.ok(!entry.includes('ArtifactSheet'), 'no side sheet is mounted')
  assert.ok(!entry.includes('ArtifactInline'), 'no artifact widget is fixed to the composer')
  assert.ok(!entry.includes("id: 'hj-artifact-sheet'"), 'no overlay artifact seat')
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-artifacts', order: 45, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, TurnArtifacts\)/)
  assert.ok(!entry.includes('hj-question-live'), 'no question card is mounted above the composer')
  assert.match(entry, /for \(const tool of toolTools\(\)\) \{\s*ctx\.effect\(\(\) => ctx\.slots\.inject\('tool\.call\.toolview'/)

  const host = src('artifact-host.jsx')
  assert.match(host, /export function TurnArtifacts/)
  assert.match(host, /plan: \{ TurnCard: PlanTurnCard \}/)
  assert.match(host, /approval: \{ TurnCard: ApprovalTurnCard \}/)
  assert.match(host, /draft: \{ TurnCard: DraftTurnCard \}/)
  assert.match(host, /live: \{ TurnCard: LiveTurnCard \}/)
  assert.match(host, /watch: \{ TurnCard: WatchTurnCard \}/)
  assert.match(host, /hja-turn-answered/)
  assert.match(host, /turnArtifacts\(state\.artifacts, ARTIFACT_RENDERERS\)\.filter\(\(artifact\) => inTurn\(artifact\.updated_at \?\? artifact\.created_at\)\)/)
  assert.match(host, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variants\} \/>/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.ok(!host.includes('iframe'))
  assert.ok(!emDash.test(host), 'no em dash')
})

test('the draft card is clean: clean mode, A/B tabs, Copy and Send, with no mechanism text', () => {
  const compose = src('v3/ComposeCard.jsx')
  const host = src('artifact-host.jsx')
  assert.match(compose, /export function ComposeCard\(\{ request, onLeave, inline = false, composeKey = null, showDiscard = true, clean = false, variants = null \}\)/)
  assert.match(compose, /const tabs = clean && Array\.isArray\(variants\) && variants\.length > 1 \? variants : \[\]/)
  assert.match(compose, /className=\{`cmp-tab\$\{index === variantIndex \? ' is-active' : ''\}`\}/)
  assert.match(compose, /<button type="button" className="cmp-copy"/)
  assert.ok(!compose.includes('cmp-clean-space'), 'Copy and Send sit together, with no spacer between them')
  assert.ok(compose.indexOf('className="cmp-copy"') < compose.indexOf('className="cmp-send"'), 'Copy comes before Send')
  assert.match(compose, /className="cmp-foot cmp-foot-clean"/)
  assert.match(compose, /\{clean \? null : \[aside, missing\]/)
  assert.match(compose, /\{clean \? \(askForm \?\? \(/)
  assert.match(host, /payload\?\.variants/)
  assert.ok(!src('entry.jsx').includes('hja-inline-tabs'), 'no composer-fixed tab row')
})

test('the question is a turn-based persisted card, open with its pager and resolved as a full receipt', () => {
  const entry = src('entry.jsx')
  const host = src('artifact-host.jsx')
  assert.ok(!entry.includes('HaxQuestionComposer'), 'the question is not elected into the composer')
  assert.ok(!entry.includes('registerPendingInteraction'), 'no pending-interaction carrier is registered')
  assert.ok(!entry.includes('question-carriers'), 'the carrier module is not imported')
  assert.equal(existsSync(join(APP, 'question-carriers.js')), false, 'the carrier module is deleted')
  assert.match(host, /artifact\?\.kind === 'question' && inTurn\(artifact\.created_at \?\? artifact\.updated_at\)/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.match(host, /hja-turn-answered/)
  // Every question in a resolved ask is shown with its answer, skip or cancel, never only the first one.
  assert.match(host, /import \{ questionReceipt \} from '\.\/v3\/question-card\.js'/)
  assert.match(host, /const rows = questionReceipt\(artifact\)/)
  assert.match(host, /<div key=\{row\.key\} className="hja-qa-row" data-hj-qa-state=\{row\.state \|\| undefined\}>/)
  assert.ok(!host.includes('artifact.questions?.[0]'), 'no first-question-only receipt')
})

test('turn artifact CSS: clean cards and tokens only', () => {
  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-tab\.is-active/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-foot-clean/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-copy/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-send \{[^}]*background: var\(--paper-2\)/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-send:hover:not\(:disabled\) \{ background: var\(--blue-wash\); border-color: var\(--action\); color: var\(--blue-ink\); \}/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-more-btn/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-history/)
  assert.match(css, /\.hja-turn \.hjq-card/)
  assert.match(css, /\.hja-turn-answered/)
  assert.match(css, /@media \(pointer: coarse\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.ok(!css.includes('.hja-sheet'), 'no side sheet styles')
  assert.ok(!css.includes('.hja-shelf'), 'no shelf styles')
  assert.ok(!css.includes('.hja-inline'), 'no composer-fixed widget styles')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour')
  assert.ok(!emDash.test(css), 'no em dash')
})

test('tool rows: a shown ask or artifact card hides its raw row; DSH root tools read in plain words', () => {
  // DSH tools Hax actually calls have a toolview and plain present then past words.
  for (const name of ['run_code', 'update_plan', 'wrap_up', 'todo_write', 'skill', 'haxjobs_parts', 'haxjobs_part_restart', 'haxjobs_self']) {
    assert.ok(toolTools().includes(name), `${name} has a HaxJobs toolview`)
  }
  assert.ok(!toolTools().includes('ask_user_question'), 'DSH ask_user_question stays out')
  assert.deepEqual(toolSay('run_code', {}, { active: true }), { say: 'Working on your search', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('run_code', {}), { say: 'Worked on your search', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('run_code', {}, { failed: true }), { say: "Couldn't finish that step", write: false, kind: null, present: true })
  assert.deepEqual(toolSay('update_plan', {}, { active: true }), { say: 'Updating the plan', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('update_plan', {}), { say: 'Updated the plan', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('update_plan', {}, { failed: true }), { say: "Couldn't update the plan", write: false, kind: null, present: true })
  assert.deepEqual(toolSay('wrap_up', {}), { say: 'Wrote the summary', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('todo_write', {}, { active: true }), { say: 'Updating the steps', write: false, kind: null, present: true })
  assert.deepEqual(toolSay('skill', {}), { say: 'Read a guide', write: false, kind: null, present: true })
  for (const out of [toolSay('run_code', { active: true }), toolSay('update_plan', {}, { active: true })]) {
    assert.ok(!out.say.includes('run_code') && !out.say.includes('tool call') && !/[—]/.test(out.say), 'plain words only')
  }

  // A shown ask or persistent artifact card is the surface; refused, withdraw and one-off job/pack rows stay.
  assert.equal(hiddenToolRow('ask', {}), true)
  assert.equal(hiddenToolRow('ask', { refused: true }), false)
  assert.equal(hiddenToolRow('ask', { failed: true }), false)
  assert.equal(hiddenToolRow('ask', { stopped: true }), false)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'plan', id: 'p1' } }), true)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'draft', id: 'draft:abc' } }), true)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'live', id: 'live:s1' } }), true)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'watch', id: 'active' } }), true)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'job', id: 'role-a' } }), false)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'pack', id: 'role-a' } }), false)
  assert.equal(hiddenToolRow('artifact', { args: { action: 'withdraw', kind: 'draft', id: 'draft:abc' } }), false)
  assert.equal(hiddenToolRow('artifact', { args: { kind: 'plan', id: 'p1' }, refused: true }), false)
  assert.equal(hiddenToolRow('run_code', {}), false)
  assert.equal(hiddenToolRow('mcp__hj__brief', {}), false)
  assert.equal(artifactRefused({ result: { ok: false, refused: true } }), true)
  assert.equal(askRefused({ result: { ok: false, refused: true } }), true)
  assert.equal(askRefused(null, 'No question was shown: the shape is wrong.'), true)
  assert.equal(askRefused(null, 'The question is in this turn.'), false)
  assert.deepEqual(toolSay('ask', {}, { failed: true }), { say: "Couldn't ask the question", write: false, kind: null, present: true })
  assert.deepEqual(toolSay('artifact', { kind: 'plan' }, { failed: true }), { say: "Couldn't show the plan", write: false, kind: null, present: true })
  assert.deepEqual(toolSay('artifact', { kind: 'job', id: 'role-a' }, { failed: true, roles: [{ app_id: 'role-a', company: 'Example Co', role: 'Cleaner' }] }), { say: "Couldn't show the job: Example Co, Cleaner", write: false, kind: null, present: true })
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'job', id: 'role-a' }), { id: 'role-a', kind: 'role' })

  const run = src('Run.jsx')
  assert.match(run, /hiddenToolRow\(toolName, \{ failed, stopped, refused, args, block, out \}\)/)
  assert.match(run, /if \(oneOff\) \{[\s\S]*?\n  \}\n  \/\/ The card in the turn is the surface/)
  assert.ok(run.indexOf('if (oneOff)') < run.indexOf('if (hiddenToolRow') && run.indexOf('if (hiddenToolRow') < run.indexOf('className="hx-tool-row"'), 'only refused or one-off calls keep a row')
  assert.match(run, /const refused = toolName === 'artifact' \? artifactRefused\(block, out\) : toolName === 'ask' \? askRefused\(block, out\) : false/)
  assert.match(run, /const words = toolSay\(toolName, args, \{ roles: appRoles, active: working, failed: bad, stopped \}\)/)
  assert.match(run, /const stateText = working\s*\? \(words\?\.present \? '' : 'Working'\)\s*: bad \? \(words\?\.present \? errorLine : `Couldn't finish: \$\{errorLine\}`\)/)
  assert.match(run, /toolName === 'run_code' && clean\(args\?\.description\)/)
  assert.match(run, /<span className="hx-tool-label">Step<\/span>/)
  assert.match(run, /refreshArtifacts\(\)\.catch\(\(\) => \{\}\)/)
  assert.ok(!run.includes("'Tool call'"), 'no fallback "Tool call" label')
  const css = src('run.css')
  assert.match(css, /\.hx-tool-step \{/)
  assert.ok(!emDash.test(css), 'no em dash in run.css')
})
