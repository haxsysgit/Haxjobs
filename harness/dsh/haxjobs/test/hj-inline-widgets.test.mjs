// Plan 059 owner revision (2 January 2027): turn-based inline widgets. Artifacts sit in the turn where Hax presents
// them, clean like the Claude draft widget; no shelf, no side sheet and no widget fixed to the composer. A live
// question is a turn-based persisted card and the composer stays free.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (name) => readFileSync(join(APP, name), 'utf8')
const emDash = /\u2014/

test('turn artifacts: widgets render in the turn, not on the composer and not in a side sheet', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ TurnArtifacts \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes('ArtifactShelf'), 'no shelf is mounted')
  assert.ok(!entry.includes('ArtifactSheet'), 'no side sheet is mounted')
  assert.ok(!entry.includes('ArtifactInline'), 'no artifact widget is fixed to the composer')
  assert.ok(!entry.includes("id: 'hj-artifact-sheet'"), 'no overlay artifact seat')
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-artifacts', order: 45, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, TurnArtifacts\)/)
  assert.ok(!entry.includes('hj-question-live'), 'no question card is mounted above the composer')

  const host = src('artifact-host.jsx')
  assert.match(host, /export function TurnArtifacts/)
  assert.match(host, /hja-turn-answered/)
  assert.match(host, /shelfArtifacts\(state\.artifacts, ARTIFACT_RENDERERS\)\.filter\(\(artifact\) => inTurn\(artifact\.updated_at \?\? artifact\.created_at\)\)/)
  assert.match(host, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variants\} \/>/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.ok(!host.includes('iframe'))
  assert.ok(!emDash.test(host), 'no em dash')
})

test('the draft card is clean: A/B tabs, fields and words, Copy and Send, no mechanism text', () => {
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
  assert.match(compose, /\{clean \? \(\s*<footer className="cmp-foot cmp-foot-clean">/)
  assert.match(host, /payload\?\.variants/)
  assert.ok(!src('entry.jsx').includes('hja-inline-tabs'), 'no composer-fixed tab row')
})

test('the question is a turn-based persisted card and never takes over the composer', () => {
  const entry = src('entry.jsx')
  const host = src('artifact-host.jsx')
  assert.ok(!entry.includes('HaxQuestionComposer'), 'the question is not elected into the composer')
  assert.ok(!entry.includes('registerPendingInteraction'), 'no pending-interaction carrier is registered')
  assert.ok(!entry.includes('question-carriers'), 'the carrier module is not imported')
  assert.equal(existsSync(join(APP, 'question-carriers.js')), false, 'the carrier module is deleted')
  assert.match(host, /artifact\?\.kind === 'question' && inTurn\(artifact\.created_at \?\? artifact\.updated_at\)/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.match(host, /hja-turn-answered/)
})

test('turn artifact CSS: clean Claude card and tokens only', () => {
  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-tab\.is-active/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-foot-clean/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-copy/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-send \{[^}]*background: var\(--paper-2\)/)
  assert.match(css, /\.hja-turn \.cmp\.clean \.cmp-send:hover:not\(:disabled\) \{ background: var\(--blue-wash\); border-color: var\(--action\); color: var\(--blue-ink\); \}/)
  assert.match(css, /\.hja-turn \.hjq-head \{ display: none; \}/)
  assert.match(css, /\.hja-turn-answered/)
  assert.ok(!css.includes('.hja-sheet'), 'no side sheet styles')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour')
  assert.ok(!emDash.test(css), 'no em dash')
})

test('instructions and guide: turn-based clean cards, A/B variants, composer-free questions', () => {
  const host = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-artifacts', 'index.js'), 'utf8')
  const persona = readFileSync(join(REPO, 'harness', 'dsh', 'hax', 'persona.md'), 'utf8')
  const readme = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'README.md'), 'utf8')
  assert.match(host, /clean card in the turn where you present it/)
  assert.match(host, /Ask the person a real question in a HaxJobs question card in this turn/)
  assert.match(host, /The question stays in the turn as a persisted card/)
  assert.match(persona, /clean card in the turn where you show it/)
  assert.match(persona, /card appears in the turn where you asked/)
  assert.match(persona, /pass `variants`/)
  assert.match(readme, /renders the widgets a turn\s+produced in that turn/)
  assert.match(readme, /clean Claude-style card/)
  assert.ok(!emDash.test(persona), 'no em dash in the persona')
})
