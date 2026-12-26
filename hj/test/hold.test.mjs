// Plan 013.5 E: putting things aside (owner, 2026-11-23: "we need to make a term or mechanism for things that we can
// put aside to not pollute our timelines and briefs"). hold/set and hold/lifted are timeline events; a held role or
// contact leaves the brief, hj next, timeline status and the follow-ups, and is counted once. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson, writeAutomation } from './helpers.mjs'
import { validate, heldIds, status, readTimeline } from '../lib/timeline.mjs'
import { setHold, liftHold, listHolds, overdueRoles, binOverdue } from '../lib/hold.mjs'
import { nextSteps } from '../lib/next.mjs'
import { brief, asBriefText } from '../lib/state.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const base = (event, app_id, ts, extra) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', ...extra })
const scored = (app, ts, company, extra = {}) => base('role/scored', app, ts, { company, role: 'Cleaner', url: `https://x.test/${app}`, first_seen_at: ts.slice(0, 10), verdict: 'APPLY', score: 70, track: 't_example', ...extra })
const T = '2026-11-23T10:00:00Z'
const NOW = new Date('2026-11-24T10:00:00Z')

function campaign(lines) {
  const root = mkdtempSync(join(tmpdir(), 'hj-hold-'))
  made.push(root)
  writePerson(root)
  writeAutomation(root)
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  return root
}

const LINES = [
  scored('2026-11-23-exampleco8-cleaner-1', T, 'Exampleco8'),
  scored('2026-11-23-exampleco8-cleaner-2', T, 'Exampleco8'),
  scored('2026-11-23-exampleco8-host-3', T, 'Exampleco8'),
  base('application/submitted', '2026-11-23-exampleco8-host-3', T, { submitted_at: '2026-11-23', treatment: 'T1', source: 'exampleco8', first_seen_at: '2026-11-23' }),
  scored('2026-11-23-example-co-cleaner-4', T, 'Example Co'),
]

test('E: hold/set and hold/lifted are timeline events that need a reason', () => {
  assert.deepEqual(validate(base('hold/set', '2026-11-23-exampleco8-cleaner-1', T, { reason: 'owner: keep these on hold' }), 'c1'), [])
  assert.match(validate(base('hold/set', '2026-11-23-exampleco8-cleaner-1', T, {}), 'c1').join('; '), /reason is required/)
  assert.deepEqual(validate(base('hold/lifted', '2026-11-23-exampleco8-cleaner-1', T, { reason: 'owner: go ahead' }), 'c1'), [])
  assert.match(validate(base('hold/set', '2026-11-23-exampleco8-cleaner-1', T, { reason: 'x', until: 'soon' }), 'c1').join('; '), /until must be a date/)
})

test('E: what is held: the latest hold not lifted, not past its date, and not answered since', () => {
  const ev = [
    ...LINES,
    base('hold/set', '2026-11-23-exampleco8-cleaner-1', '2026-11-23T11:00:00Z', { reason: 'r' }),
    base('hold/set', '2026-11-23-exampleco8-cleaner-2', '2026-11-23T11:00:00Z', { reason: 'r' }),
    base('hold/lifted', '2026-11-23-exampleco8-cleaner-2', '2026-11-23T12:00:00Z', { reason: 'go' }),
    base('hold/set', '2026-11-23-example-co-cleaner-4', '2026-11-23T11:00:00Z', { reason: 'r', until: '2026-11-24' }),
  ]
  assert.deepEqual([...heldIds(ev, NOW)].sort(), ['2026-11-23-exampleco8-cleaner-1'], 'lifted, and past its date, are not held')
  const replied = [...ev, base('response/received', '2026-11-23-exampleco8-cleaner-1', '2026-11-23T15:00:00Z', { kind: 'interview', received_at: '2026-11-23' })]
  assert.deepEqual([...heldIds(replied, NOW)], [], 'a reply after the hold puts the role back in view')
})

test('E: setHold by company holds only the roles still to send, one line each, and says why', () => {
  const root = campaign(LINES)
  const r = setHold(root, { company: 'Exampleco8', reason: 'owner, 2026-11-23: "i already told you to keep these on hold"', by: 'agent', model: 'claude-opus-5-5' })
  assert.deepEqual(r.held.sort(), ['2026-11-23-exampleco8-cleaner-1', '2026-11-23-exampleco8-cleaner-2'])
  assert.deepEqual(r.skipped, [{ id: '2026-11-23-exampleco8-host-3', why: 'already sent' }])
  const again = setHold(root, { company: 'Exampleco8', reason: 'same', by: 'agent', model: 'claude-opus-5-5' })
  assert.deepEqual(again.held, [], 'nothing held twice')
  const list = listHolds(root, { now: NOW })
  assert.equal(list.length, 2)
  assert.match(list[0].reason, /keep these on hold/)
  assert.throws(() => setHold(root, { ids: ['2026-11-23-nobody-1'], reason: 'r', by: 'agent', model: 'm' }), /not in the timeline/)
  assert.throws(() => setHold(root, { ids: ['2026-11-23-example-co-cleaner-4'], by: 'agent', model: 'm' }), /reason/)
})

test('E: a dry run writes nothing, and a lift brings the role back', () => {
  const root = campaign(LINES)
  const dry = setHold(root, { ids: ['2026-11-23-example-co-cleaner-4'], reason: 'r', by: 'agent', model: 'm', dryRun: true })
  assert.deepEqual(dry.held, ['2026-11-23-example-co-cleaner-4'])
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, LINES.length)
  setHold(root, { ids: ['2026-11-23-example-co-cleaner-4'], reason: 'r', by: 'agent', model: 'm' })
  assert.equal(listHolds(root).length, 1)
  const l = liftHold(root, { ids: ['2026-11-23-example-co-cleaner-4'], reason: 'owner: go ahead', by: 'owner', model: 'owner' })
  assert.deepEqual(l.lifted, ['2026-11-23-example-co-cleaner-4'])
  assert.equal(listHolds(root).length, 0)
  assert.throws(() => liftHold(root, { ids: ['2026-11-23-example-co-cleaner-4'], reason: 'r', by: 'agent', model: 'm' }), /not in the bin/)
})

test('E: held roles leave hj next, status and the brief, and are counted once', () => {
  const root = campaign([...LINES,
    base('hold/set', '2026-11-23-exampleco8-cleaner-1', '2026-11-23T11:00:00Z', { reason: 'r' }),
    base('hold/set', '2026-11-23-exampleco8-cleaner-2', '2026-11-23T11:00:00Z', { reason: 'r' })])
  const n = nextSteps(root, { now: NOW })
  assert.ok(!n.steps.some((s) => s.app_id.startsWith('2026-11-23-exampleco8-cleaner')))
  assert.ok(n.steps.some((s) => s.app_id === '2026-11-23-example-co-cleaner-4'))
  assert.equal(n.counts.held, 2)
  const { events } = readTimeline(join(root, 'campaign', 'timeline.jsonl'))
  const s = status(events, NOW)
  assert.ok(![...s.overdue, ...s.open].some((r) => r.app_id.startsWith('2026-11-23-exampleco8-cleaner')))
  assert.equal(s.held.length, 2)
  assert.equal(brief(root, { now: NOW }).roles.held, 2)
  assert.match(asBriefText(brief(root, { now: NOW })), /2 in the bin/)
})

test('E: hj hold set, list and lift on the command line', () => {
  const root = campaign(LINES)
  const env = { ...process.env, HJ_ROOT: root }
  const run = (...a) => execFileSync('node', [HJ, 'hold', ...a], { env, encoding: 'utf8' })
  assert.match(run('set', '--company', 'Exampleco8', '--reason', 'owner: keep these on hold', '--by', 'agent', '--model', 'claude-opus-5-5', '--owner-directed'), /binned 2/)
  assert.match(run('list'), /2026-11-23-exampleco8-cleaner-1 .*keep these on hold/)
  assert.match(run('lift', '2026-11-23-exampleco8-cleaner-1', '--reason', 'owner: go', '--by', 'owner', '--model', 'owner'), /lifted 1/)
  assert.equal(JSON.parse(run('list', '--json')).length, 1)
  assert.match(run('list'), /^1 in the bin:/)
})

test('hj bin is the same command as hj hold, in the owner\'s word (person rules 27)', () => {
  const root = campaign(LINES)
  const env = { ...process.env, HJ_ROOT: root }
  const bin = (...a) => execFileSync('node', [HJ, 'bin', ...a], { env, encoding: 'utf8' })
  assert.match(bin('list'), /the bin is empty/)
  assert.match(bin('set', '--company', 'Exampleco8', '--reason', 'owner: bin these', '--by', 'owner', '--model', 'owner'), /binned 2/)
  const status = (...a) => execFileSync('node', [HJ, 'timeline', 'status', ...a], { env, encoding: 'utf8' })
  assert.match(status(), /2 in the bin/)
  assert.match(status('--state', 'bin'), /2026-11-23-exampleco8-cleaner-1  in the bin/)
  assert.match(bin('lift', '2026-11-23-exampleco8-cleaner-1', '--reason', 'owner: back', '--by', 'owner', '--model', 'owner'), /lifted 1/)
})

test('033 owner day, rule 27: roles past their 72 hours go in the bin; sent, saved and fresh roles stay', () => {
  const root = campaign([
    ...LINES,
    base('role/saved', '2026-11-23-example-co-cleaner-4', T, { reason: 'owner: later', kind: 'apply_later' }),
    scored('2026-11-27-exampleco16-fresh-5', '2026-11-27T09:00:00Z', 'Exampleco16'),
  ])
  const later = new Date('2026-11-28T10:00:00Z')
  assert.deepEqual(overdueRoles(root, { now: later }).sort(), ['2026-11-23-exampleco8-cleaner-1', '2026-11-23-exampleco8-cleaner-2'])
  const out = binOverdue(root, { now: later })
  assert.deepEqual(out.held.sort(), ['2026-11-23-exampleco8-cleaner-1', '2026-11-23-exampleco8-cleaner-2'])
  assert.deepEqual(overdueRoles(root, { now: later }), [], 'binned once, never twice')
  const line = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.filter((e) => e.event === 'hold/set').at(-1)
  assert.equal(line.by, 'agent')
  assert.match(line.reason, /72 hours/)
})
