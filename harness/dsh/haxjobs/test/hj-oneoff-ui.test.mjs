// Plan 059 slice 3D: one-off job and pack cards live at Hax's `artifact` tool call in the turn, never on the shelf, and
// the old job/pack fences keep only a quiet line. Pure words and shaping plus source guards; no browser and no model.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { shelfArtifacts } from '../hj-shell/app/artifact-format.js'
import { knownRoleTitleFrom, parseFence, parsePack, parsePreview, parseRole, parseRoles } from '../hj-shell/app/fences.js'
import { artifactRefused, oneOffArtifactCard, toolSay, toolTools } from '../hj-shell/app/run.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/
const JOB_ID = '2026-11-20-example-job-13'
const ROLE = { app_id: JOB_ID, company: 'Example Co', role: 'Cleaning Operative' }
const ROLES = [ROLE]

/** A fake DSH 0.3 PartialArguments, as the tool row can receive while the call is still preparing. */
const lazy = (entries) => ({
  keys: () => Object.keys(entries),
  has: (key) => Object.hasOwn(entries, key),
  text: (key) => (typeof entries[key] === 'string' ? entries[key] : undefined),
  value: (key) => (typeof entries[key] === 'string' ? undefined : entries[key]),
})

function walk(dir, base = '') {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) { if (entry.name !== 'fonts') out.push(...walk(join(dir, entry.name), rel)); continue }
    if (/\.(?:js|jsx|css)$/.test(entry.name)) out.push(rel)
  }
  return out
}

test('3D one-off words: the artifact tool says what it did, and its job and pack rows name the real job', () => {
  assert.ok(toolTools().includes('artifact'), 'the artifact tool has a toolview key')
  assert.ok(!toolTools().includes('mcp__hj__artifact'), 'artifact is HaxJobs native, not an hj CLI tool')
  assert.ok(!toolTools().includes('ask_user_question'))
  assert.deepEqual(toolSay('artifact', { kind: 'job', id: JOB_ID, reason: 'offer' }, { roles: ROLES }), {
    say: 'Showed the job: Example Co, Cleaning Operative', write: false, kind: null,
  })
  assert.deepEqual(toolSay('artifact', { kind: 'pack', id: JOB_ID, reason: 'result' }, { roles: ROLES }), {
    say: 'Showed the pack: Example Co, Cleaning Operative', write: false, kind: null,
  })
  assert.deepEqual(toolSay('artifact', { kind: 'job', id: JOB_ID }), { say: 'Showed the job: Example job', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', lazy({ kind: 'job', id: JOB_ID }), { roles: ROLES }), {
    say: 'Showed the job: Example Co, Cleaning Operative', write: false, kind: null,
  })
  assert.deepEqual(toolSay('artifact', { kind: 'draft', id: 'draft:abc123' }), { say: 'Showed the draft', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'plan', id: 'plan-1' }), { say: 'Showed the plan', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'approval', id: 'approval:1' }), { say: 'Showed the approval', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { action: 'withdraw', kind: 'draft', id: 'draft:abc123' }), { say: 'Took the draft back', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'mystery', id: 'x' }), { say: 'Showed an artifact', write: false, kind: null })
})

test('3D one-off card: only a shown job or pack call draws ChatJob; a failed or refused call keeps the ordinary row', () => {
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'job', id: JOB_ID, reason: 'offer' }), { id: JOB_ID, kind: 'role' })
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'pack', id: JOB_ID }), { id: JOB_ID, kind: 'pack' })
  assert.deepEqual(oneOffArtifactCard('artifact', lazy({ kind: 'pack', id: JOB_ID })), { id: JOB_ID, kind: 'pack' })
  assert.equal(oneOffArtifactCard('mcp__hj__pack', { kind: 'job', id: JOB_ID }), null, 'other tools keep their ordinary row')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'plan', id: 'plan-1' }), null, 'a persistent artifact keeps its ordinary row')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'draft', id: 'draft:abc123' }), null)
  assert.equal(oneOffArtifactCard('artifact', { kind: 'job' }), null, 'no card without a real id')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'job', id: '   ' }), null)
  assert.equal(oneOffArtifactCard('artifact', { kind: 'job', id: JOB_ID }, { failed: true }), null, 'a failed call keeps the error row')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'job', id: JOB_ID }, { stopped: true }), null, 'a stopped call keeps the stopped row')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'job', id: JOB_ID }, { out: 'No card was shown: the role is not in your search.' }), null, 'a refused call draws no card')
  assert.equal(oneOffArtifactCard('artifact', { kind: 'pack', id: JOB_ID }, { block: { result: { ok: false, refused: true } } }), null)
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'job', id: JOB_ID }, { out: 'The job is in your turn.' }), { id: JOB_ID, kind: 'role' })
  assert.equal(artifactRefused({ kind: 'tool-result', content: [{ type: 'text', text: 'No card was shown: the pack is not ready.' }] }), true)
  assert.equal(artifactRefused({ kind: 'tool-result', content: [{ type: 'text', text: 'The job is in your turn.' }] }), false)
  assert.equal(artifactRefused(null), false)
})

test('3D one-off ToolRowView: a shown artifact call renders ChatJob where Hax called it, and the ordinary row stays otherwise', () => {
  const run = src('Run.jsx')
  const entry = src('entry.jsx')
  const css = src('run.css')
  assert.match(run, /import \{ ChatJob \} from '\.\/v3\/ChatJob\.jsx'/)
  assert.match(run, /oneOffArtifactCard\(toolName, args, \{ failed, stopped, block, out \}\)/)
  assert.match(run, /<ChatJob id=\{args\.id\} kind=\{args\.kind === 'pack' \? 'pack' : 'role'\} \/>/)
  assert.match(run, /className="hx-tool hx-tool-card"/)
  assert.match(run, /data-hj-oneoff=\{oneOff\.kind\}/)
  assert.ok(run.indexOf('if (oneOff)') < run.indexOf('className="hx-tool-row"'), 'only the selected one-off call replaces the row')
  assert.match(run, /className="hx-tool-row"/, 'the ordinary tool row is unchanged for everything else')
  assert.match(entry, /for \(const tool of toolTools\(\)\) \{\s*ctx\.effect\(\(\) => ctx\.slots\.inject\('tool\.call\.toolview'/)
  assert.match(css, /\.hx-tool\.hx-tool-card \{/)
  assert.match(css, /\.hx-tool\.hx-tool-card > \.hjf \{/)
  assert.ok(!emDash.test(css), 'no em dash in run.css')
  // Only the tool row draws the one-off card; the old fences never render ChatJob.
  const renders = walk(DIR).filter((file) => src(file).includes('<ChatJob'))
  assert.deepEqual(renders, ['Run.jsx'], 'ChatJob is rendered only at the artifact tool call')
})

test('3D one-off shelf: job and pack records are turn-bound and never reach the artifact shelf', () => {
  const renderers = { plan: { Card: () => null }, approval: { Card: () => null }, draft: { Card: () => null } }
  const artifacts = [
    { id: 'job:role-a', kind: 'job', mode: 'turn', active: true, links: [{ kind: 'job', id: 'role-a' }] },
    { id: 'pack:role-b', kind: 'pack', mode: 'turn', active: true, links: [{ kind: 'job', id: 'role-b' }] },
    { id: 'draft:abc', kind: 'draft', active: true },
  ]
  assert.deepEqual(shelfArtifacts(artifacts, renderers).map((a) => a.id), ['draft:abc'])
  const host = src('artifact-host.jsx')
  assert.ok(!host.includes('job: {'), 'the renderer map has no job entry')
  assert.ok(!host.includes('pack: {'), 'the renderer map has no pack entry')
  assert.match(host, /One-off job and pack records are turn-bound tool cards and are\s+\*\s+deliberately not here either, so they never reach the shelf/)
})

test('3D legacy fences: role, roles, preview and pack keep a quiet line with a real Open job link, never the old card', () => {
  const fences = src('fences.jsx')
  const jobs = src('v3/ChatJob.jsx')
  for (const needed of [
    'export function LegacyJobLine', 'knownRoleTitleFrom', 'Open job', 'A job from earlier in our talk',
    'Opening the job…', 'className="hjp-fold"', 'className="hjp-link"', 'openJobId(target)',
  ]) assert.ok(fences.includes(needed), `fences.jsx carries ${needed}`)
  assert.match(fences, /if \(kind === 'roles' \|\| kind === 'role'\) return <LegacyJobLine ids=\{parsed\.ids \?\? \[\]\} \/>/)
  assert.match(fences, /if \(kind === 'preview'\) return <LegacyJobLine ids=\{\[parsed\.id\]\} \/>/)
  assert.match(fences, /if \(kind === 'pack'\) return <LegacyJobLine ids=\{\[parsed\.id\]\} title=\{parsed\.title\} \/>/)
  assert.ok(!fences.includes('<ChatJob') && !fences.includes('<ChatJobs'), 'the old job card is gone from fences')
  assert.ok(!fences.includes('v3/ChatJob'), 'fences no longer import the job card')
  assert.ok(!fences.includes('data-hj-card={`job:'), 'no old job card data marker remains')
  assert.ok(!emDash.test(fences), 'no em dash in fences.jsx')
  // The remaining fences keep working unchanged.
  assert.match(fences, /if \(kind === 'choice'\) return <ChoiceCard/)
  assert.match(fences, /if \(kind === 'strategy'\) return <LegacyPlanLine id=\{parsed\.id\} \/>/)
  assert.match(fences, /if \(kind === 'strategies'\) return <LegacyPlanLine \/>/)
  assert.match(fences, /if \(kind === 'improve'\) return <QuestionsCard ids=\{parsed\.ids\} \/>/)
  assert.match(fences, /if \(kind === 'today' \|\| kind === 'deck'\)/)
  assert.match(fences, /if \(kind === 'schedule'\) \{/)
  // The fence languages stay recognized and their parsers still yield the ids the quiet line names.
  assert.equal(parseFence('role', 'role-a', '').kind, 'role')
  assert.equal(parseFence('roles', 'role-a\nrole-b', '').kind, 'roles')
  assert.equal(parseFence('preview', 'role-a', 'cv').kind, 'preview')
  assert.equal(parseFence('pack', 'role-a', 'GitLab').kind, 'pack')
  assert.deepEqual(parseRole('role-a\nrole-b', ''), { title: '', ids: ['role-a', 'role-b'], ok: true })
  assert.deepEqual(parseRoles('# Worth a look\nrole-a', ''), { title: 'Worth a look', ids: ['role-a'], ok: true })
  assert.deepEqual(parsePreview('role-a', 'cv'), { id: 'role-a', group: 'cv', ok: true })
  assert.deepEqual(parsePack('role-a', 'GitLab'), { id: 'role-a', title: 'GitLab', ok: true })
  // ChatJob stays the one card the turn and the old fence line share: the card itself is unchanged.
  assert.match(jobs, /export function ChatJob\(\{ id, kind = 'role' \}\)/)
  assert.ok(!emDash.test(jobs), 'no em dash in ChatJob.jsx')
})

test('3D quiet job line: the reads name a job only when they really hold it', () => {
  const data = {
    today: { consultations: [{ app_id: 'role-talk', title: 'Talk with Example Co', due: '2026-12-17T00:00:00Z', when: 'Thursday' }] },
    roles: { roles: {
      'role-a': { company: 'GitLab', role: 'Associate Backend Engineer', verdict: 'APPLY', score: 74 },
      'role-b': { company: 'Exampleco8', role: 'Cleaner', verdict: 'MAYBE', score: 61 },
      'role-company': { company: 'Only Company' },
    } },
  }
  assert.equal(knownRoleTitleFrom(data, 'role-talk'), 'Talk with Example Co')
  assert.equal(knownRoleTitleFrom(data, 'role-a'), 'GitLab, Associate Backend Engineer')
  assert.equal(knownRoleTitleFrom(data, 'role-b'), 'Exampleco8, Cleaner')
  assert.equal(knownRoleTitleFrom(data, 'role-company'), 'Only Company')
  assert.equal(knownRoleTitleFrom(data, 'role-missing'), '', 'an unknown job is never given an invented name')
  assert.equal(knownRoleTitleFrom(null, 'role-a'), '')
  assert.equal(knownRoleTitleFrom(data, ''), '')
})
