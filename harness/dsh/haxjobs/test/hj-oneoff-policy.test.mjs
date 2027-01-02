// Plan 059 slice 3E: the one-off policy around the conversation artifacts. Team handover, run receipts and message
// quotes stay the existing turn-bound cards and never reach the shelf; live work comes only from the host's real live
// records, never as an ambient card for every running agent; StartCard stays the one start surface. No browser.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { shelfArtifacts } from '../hj-shell/app/artifact-format.js'
import { oneOffArtifactCard, toolSay } from '../hj-shell/app/run.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/
const PERSISTENT = ['plan', 'approval', 'draft', 'live', 'watch']
const ONE_OFF = ['job', 'pack', 'team', 'receipt', 'reference', 'start', 'question']

function walk(dir, base = '') {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) { if (entry.name !== 'fonts') out.push(...walk(join(dir, entry.name), rel)); continue }
    if (/\.(?:js|jsx|css)$/.test(entry.name)) out.push(rel)
  }
  return out
}

/** The snapshot kinds in the artifact renderer map, in source order. */
function rendererKeys(host) {
  const start = host.indexOf('export const ARTIFACT_RENDERERS = Object.freeze({')
  if (start < 0) return []
  const block = host.slice(start, host.indexOf('\n})', start))
  return [...block.matchAll(/^\s{2}([a-z]+): \{ Card:/gm)].map((match) => match[1])
}

test('3E one-off policy: only persistent kinds have shelf renderers; one-off records never reach the shelf', () => {
  const host = src('artifact-host.jsx')
  assert.deepEqual(rendererKeys(host), PERSISTENT, 'the shelf renderer map holds the persistent kinds only')
  for (const kind of ONE_OFF) {
    assert.ok(!new RegExp(`\\b${kind}: \\{ Card:`).test(host), `${kind} has no shelf renderer`)
  }
  assert.match(host, /One-off job and pack records are turn-bound tool cards and are\s+\*\s+deliberately not here either, so they never reach the shelf/)

  // Even when a one-off record is active, the shelf only takes persistent kinds with a real renderer.
  const renderers = {
    plan: { Card: () => null }, approval: { Card: () => null }, draft: { Card: () => null },
    live: { Card: () => null }, watch: { Card: () => null },
  }
  const records = [
    { id: 'plan:a', kind: 'plan', active: true },
    { id: 'job:role-a', kind: 'job', mode: 'turn', active: true, links: [{ kind: 'job', id: 'role-a' }] },
    { id: 'pack:role-b', kind: 'pack', mode: 'turn', active: true, links: [{ kind: 'job', id: 'role-b' }] },
    { id: 'team:handover-1', kind: 'team', mode: 'turn', active: true },
    { id: 'receipt:turn-3', kind: 'receipt', mode: 'turn', active: true },
    { id: 'reference:ref-1', kind: 'reference', mode: 'turn', active: true },
    { id: 'start:empty', kind: 'start', mode: 'turn', active: true },
    { id: 'question:q-1', kind: 'question', mode: 'turn', active: true },
  ]
  assert.deepEqual(shelfArtifacts(records, renderers).map((a) => a.id), ['plan:a'])
  assert.equal(shelfArtifacts(records, renderers).some((a) => ONE_OFF.includes(a.kind)), false)
})

test('3E one-off cards: TeamMail handover, Run receipt and message quotes stay the existing turn-bound cards', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ RunHeader, ToolRowView, Receipt \} from '\.\/Run\.jsx'/)
  assert.match(entry, /import \{ QuoteCardNode, CarryNode \} from '\.\/QuoteCard\.jsx'/)
  assert.match(entry, /import \{ TriggerNode \} from '\.\/TeamMail\.jsx'/)
  assert.match(entry, /import \{ HjQuoteAction, QuoteReplyDock \} from '\.\/QuoteReply\.jsx'/)
  assert.match(entry, /name: 'conversation\.chat\.node', key: 'turn-trigger', priority: OURS,\s*\}, TriggerNode\)\)/)
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-receipt', order: 50, locale: NS,\s*\}, Receipt\)\)/)
  assert.match(entry, /name: 'conversation\.user\.text\.node', key: 'hj-quote', priority: OURS,\s*\}, QuoteCardNode\)\)/)
  assert.match(entry, /name: 'conversation\.user\.text\.node', key: 'hj-carry', priority: OURS,\s*\}, CarryNode\)\)/)
  assert.match(entry, /name: 'conversation\.chat\.text-interaction', key: 'quote', priority: OURS,\s*\}, HjQuoteAction\)\)/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-quote-reply', order: 5, locale: NS,\s*\}, QuoteReplyDock\)\)/)

  const team = src('TeamMail.jsx')
  assert.match(team, /export function TriggerNode\(\{ node \}\)/)
  assert.match(team, /if \(!view\) return null/, 'a team card with no real view draws nothing')
  assert.match(team, /Under the desk/)
  const run = src('Run.jsx')
  assert.match(run, /export function Receipt\(\{ turn, useProjection, useTheme \}\)/)
  assert.match(run, /useProjection\('haxjobs\.receipt'\)/)
  assert.match(run, /if \(rows\.length === 0\) return null/, 'a receipt with no real writes draws nothing')
  const quote = src('QuoteCard.jsx')
  assert.match(quote, /export function QuoteCardNode\(\{ node \}\)/)
  assert.match(quote, /export function CarryNode\(\{ node \}\)/)

  // None of the one-off cards is a shelf artifact or opens the artifact sheet.
  for (const file of ['TeamMail.jsx', 'Run.jsx', 'QuoteCard.jsx', 'QuoteReply.jsx']) {
    const text = src(file)
    assert.ok(!text.includes('openArtifact') && !text.includes('ARTIFACT_RENDERERS'), `${file} never becomes a shelf artifact`)
    assert.ok(!emDash.test(text), `no em dash in ${file}`)
  }

  // The artifact tool draws a one-off card only for a shown job or pack, never for live, watch or the other one-offs.
  const role = { app_id: 'role-a', company: 'Example Co', role: 'Cleaner' }
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'job', id: 'role-a', reason: 'offer' }), { id: 'role-a', kind: 'role' })
  assert.deepEqual(oneOffArtifactCard('artifact', { kind: 'pack', id: 'role-a' }), { id: 'role-a', kind: 'pack' })
  for (const kind of ['live', 'watch', 'team', 'receipt', 'reference', 'start', 'plan', 'draft']) {
    assert.equal(oneOffArtifactCard('artifact', { kind, id: 'x' }), null, `${kind} is not a turn tool card`)
  }
  assert.deepEqual(toolSay('artifact', { kind: 'live', id: 'live:s1', reason: 'asked' }), { say: 'Showed the live work', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'watch', id: 'active', reason: 'decision' }), { say: 'Showed the watch', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'job', id: 'role-a', reason: 'offer' }, { roles: [role] }), { say: 'Showed the job: Example Co, Cleaner', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'pack', id: 'role-a', reason: 'result' }, { roles: [role] }), { say: 'Showed the pack: Example Co, Cleaner', write: false, kind: null })
  assert.deepEqual(toolSay('artifact', { kind: 'team', id: 'handover-1' }), { say: 'Showed an artifact', write: false, kind: null })
})

test('3E no ambient live cards: live and watch records come only from the host artifact read', () => {
  // No client source builds a live or watch record; both arrive only from GET /haxjobs/artifacts.
  for (const file of walk(DIR)) {
    assert.ok(!/kind:\s*['"](?:live|watch)['"]/.test(src(file)), `${file} does not create a live or watch record`)
  }
  const host = src('artifact-host.jsx')
  assert.match(host, /const state = useArtifacts\(\)/)
  assert.match(host, /const visible = shelfArtifacts\(state\.artifacts, ARTIFACT_RENDERERS\)/, 'the shelf is drawn from the host artifact read and the renderer map only')
  assert.match(host, /const list = typeof useSessions === 'function' \? useSessions\(\(s\) => s\) : null/, 'sessions are read only to check the open Hax session')
  assert.match(host, /const running = typeof useSessionStatus === 'function'[\s\S]*?refreshAfterTurn\(\)/, 'session status only refreshes artifacts after a turn')
  assert.ok(!host.includes('startRun') && !host.includes('sessionRows('), 'the shelf never starts a run or builds a live card from the session list')

  const live = src('v3/LiveArtifact.jsx')
  assert.ok(!live.includes('useSessions') && !live.includes('useSessionStatus') && !live.includes('sessionRows') && !live.includes('startRun'), 'the live card has no session-list source of its own')
  assert.match(live, /liveOnShelf\(artifact\)/)
  const watch = src('v3/WatchArtifact.jsx')
  assert.ok(!watch.includes('useSessions') && !watch.includes('sessionRows'), 'the watch card has no session-list source of its own')
  assert.match(watch, /watchOnShelf\(artifact\)/)

  // The store reads artifacts from the host route only; no local artifact list is seeded.
  const store = src('artifact-store.js')
  assert.match(store, /fetch\('\/haxjobs\/artifacts'/)
  assert.ok(!/kind:\s*['"](?:live|watch)['"]/.test(store), 'the store never seeds a live or watch artifact')
  // Track-agent chats are never turned into live records: no live card is drawn from an agent chat id.
  assert.ok(!live.includes('agentOfSession') && !live.includes('agentPlace'), 'an agent chat never draws a live card by itself')
})

test('3E start: StartCard stays the one start surface; there is no start shelf card', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ StartCard \} from '\.\/v3\/StartCard\.jsx'/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-start', order: 1, locale: NS,\s*\}, StartCard\)\)/)
  const start = src('v3/StartCard.jsx')
  for (const needed of [
    'export function StartCard({ useChat, useSession, inputActions })',
    'const hasMessages = (Array.isArray(order) && order.length > 0) || session?.blank === false',
    'const hasElicitation = Boolean(elicitation',
    'const hasWork = Boolean(data.strategies?.strategies?.length)',
    'const hasApproval = Boolean(data.approvals?.pending?.length)',
    'if (hasMessages) setShow(false)',
    'if (!show || hasMessages || hasElicitation || hasWork || hasApproval) return null',
  ]) assert.ok(start.includes(needed), `StartCard carries ${needed}`)
  assert.ok(!emDash.test(start), 'no em dash in StartCard.jsx')

  const host = src('artifact-host.jsx')
  assert.ok(!host.includes('StartCard'), 'StartCard is not an artifact shelf renderer')
  assert.ok(!host.includes('start: { Card'), 'no start shelf card')
  const renderers = { plan: { Card: () => null }, live: { Card: () => null }, watch: { Card: () => null } }
  assert.deepEqual(shelfArtifacts([{ id: 'start:empty', kind: 'start', mode: 'turn', active: true }], renderers), [])
  assert.equal(oneOffArtifactCard('artifact', { kind: 'start' }), null)
  // The old question surfaces stay gone: the HaxJobs question card owns the answer surface, not the start path.
  assert.ok(!entry.includes("id: 'hj-ask'"), 'the old question dock is still gone')
  assert.ok(!entry.includes('AskBox'), 'the old AskBox question path is still gone')
})
