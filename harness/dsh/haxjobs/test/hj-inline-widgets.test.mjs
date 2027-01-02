// Plan 059 inline direction (owner, 2 January 2027): artifacts are one compact widget above the composer, one at a
// time, expanded and used in place. No stacked shelf, no side sheet, and the question widget leaves the composer free.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (name) => readFileSync(join(APP, name), 'utf8')
const emDash = /\u2014/

test('inline artifacts: one widget at a time in the conversation, expandable in place, no shelf or side sheet', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ ArtifactInline \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes("import { ArtifactShelf"), 'no shelf import')
  assert.ok(!entry.includes('ArtifactSheet'), 'no side sheet mount')
  assert.ok(!entry.includes("id: 'hj-artifact-sheet'"), 'no artifact overlay seat')
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-artifacts', order: 25, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, ArtifactInline\)/)

  const host = src('artifact-host.jsx')
  assert.match(host, /export function ArtifactInline/)
  assert.match(host, /const \[selectedId, setSelectedId\] = useState\(null\)/)
  assert.match(host, /const \[expandedId, setExpandedId\] = useState\(null\)/)
  assert.match(host, /const selected = items\.find\(\(item\) => item\.id === selectedId\) \?\? items\[0\] \?\? null/)
  assert.match(host, /const expanded = Boolean\(selected\) && expandedId === selected\.id/)
  assert.match(host, /role="tablist" aria-label="Artifacts"/)
  assert.match(host, /aria-expanded=\{expanded\}/)
  assert.match(host, /data-hj-artifact-inline=\{selected\.id\}/)
  assert.match(host, /hja-inline-card\$\{expanded \? ' is-open' : ''\}/)
  assert.match(host, /<Sheet artifact=\{selected\.artifact\} onClose=\{\(\) => setExpandedId\(null\)\} runStop=\{runStop\} runResume=\{runResume\} \/>/)
  assert.ok(!host.includes('iframe'), 'no iframe')
  assert.ok(!emDash.test(host), 'no em dash')
})

test('inline questions: the widget is inline and the composer is never taken over', () => {
  const entry = src('entry.jsx')
  const host = src('artifact-host.jsx')
  const ask = src('v3/HaxQuestion.jsx')
  assert.ok(!entry.includes('HaxQuestionComposer'), 'the question is not elected into the composer')
  assert.ok(!entry.includes('registerPendingInteraction'), 'no pending-interaction carrier is registered')
  assert.ok(!entry.includes('question-carriers'), 'no carrier module is imported')
  assert.equal(existsSync(join(APP, 'question-carriers.js')), false, 'the carrier module is deleted')
  assert.match(host, /import \{ HaxQuestionComposer \} from '\.\/v3\/HaxQuestion\.jsx'/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{sessionId\} \/>/)
  assert.match(host, /data-hj-inline-question=\{selected\.id\}/)
  assert.match(ask, /rendered inline in the artifact widget area; it never takes over the composer/)
})

test('inline CSS: tokens only, one compact card, a bounded expanded body and a phone shape', () => {
  const css = src('artifact-inline.css')
  assert.match(css, /\.hja-inline \{ box-sizing: border-box; width: var\(--dsh-chat-content-width, 742px\)/)
  assert.match(css, /\.hja-inline-head \{[^}]*min-height: 58px/)
  assert.match(css, /\.hja-inline-body \{[^}]*max-height: min\(68vh, 700px\)/)
  assert.match(css, /@media \(max-width: 600px\)/)
  assert.ok(!css.includes('.hja-sheet'), 'no side sheet styles')
  assert.ok(!css.includes('.hja-shelf'), 'no stacked shelf styles')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colour')
  assert.ok(!emDash.test(css), 'no em dash')
})

test('inline instructions: Hax, the tool text and the bundle guide say inline, expandable and composer-free', () => {
  const host = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-artifacts', 'index.js'), 'utf8')
  const persona = readFileSync(join(REPO, 'harness', 'dsh', 'hax', 'persona.md'), 'utf8')
  const readme = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'README.md'), 'utf8')
  assert.match(host, /inline question widget/)
  assert.match(host, /The composer stays free/)
  assert.match(persona, /inline widget above the message box/)
  assert.match(persona, /the\s+composer stays free so they can keep talking/)
  assert.match(persona, /never in the inline\s+widget area/)
  assert.match(readme, /no shelf of stacked cards and no artifact\s+side sheet/)
  assert.ok(!emDash.test(persona), 'no em dash in the persona')
})
