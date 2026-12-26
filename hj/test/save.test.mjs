// Plan 013.5 G: saved roles (owner, 2026-11-27: "saving roles is like a book mark for apply later but dont want to
// discard, also it could act as saving applications we filled halfway and mark it to continue later, yes saved roles
// will be visible and clear, it's like indeed save"). A save keeps a role in view as something to come back to; a hold
// takes it out of view. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { validate, status, roleStates, readTimeline } from '../lib/timeline.mjs'
import { saveRoles, unsaveRoles, listSaved } from '../lib/save.mjs'
import { setHold, liftHold } from '../lib/hold.mjs'
import { nextSteps, asNextText } from '../lib/next.mjs'
import { brief, asBriefText } from '../lib/state.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const base = (event, app_id, ts, extra) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'claude-opus-5-5', ...extra })
const scored = (app, ts, company, extra = {}) => base('role/scored', app, ts, { company, role: 'Cleaner', url: `https://x.test/${app}`, first_seen_at: ts.slice(0, 10), verdict: 'APPLY', score: 70, track: 't_example', ...extra })
const T = '2026-11-23T10:00:00Z'
const NOW = new Date('2026-11-27T10:00:00Z')
const WHO = { by: 'owner', model: 'owner' }

const A = '2026-11-23-exampleco8-cleaner-1' // scored APPLY, past its 72 hours
const B = '2026-11-23-example-co-host-2'      // scored APPLY, a form half filled
const S = '2026-11-23-exampleco8-host-3'    // sent
const H = '2026-11-23-exampleco16-porter-4' // on hold

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-save-'))
  made.push(root)
  writePerson(root)
  const lines = [
    scored(A, T, 'Exampleco8'), scored(B, T, 'Example Co'), scored(S, T, 'Exampleco8'), scored(H, T, 'Exampleco16'),
    base('application/submitted', S, T, { submitted_at: '2026-11-23', treatment: 'T1', source: 'exampleco8', first_seen_at: '2026-11-23' }),
    base('hold/set', H, T, { reason: 'held by the owner' }),
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  const dir = join(root, 'campaign', 'applications', B)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'fill.json'), JSON.stringify({ schema: 'hax.fill/1', app_id: B, url: 'https://jobs.example-co.test/apply/2', page_title: 'Apply', site: 'eploy', filled_at: '2026-11-24T09:00:00Z', fields: [{ label: 'Name', value: 'Test Person' }], timeline_event: 'role/scored' }))
  return root
}
const events = (root) => readTimeline(join(root, 'campaign', 'timeline.jsonl')).events

test('the timeline knows role/saved and role/unsaved, with a reason and a kind', () => {
  const ok = base('role/saved', A, '2026-11-27T09:00:00Z', { reason: 'apply after the weekend', kind: 'apply_later' })
  assert.deepEqual(validate(ok, 'c1'), [])
  assert.ok(validate({ ...ok, kind: 'someday' }, 'c1').some((e) => /kind/.test(e)))
  assert.ok(validate({ ...ok, reason: '' }, 'c1').some((e) => /reason/.test(e)))
  assert.deepEqual(validate(base('role/unsaved', A, '2026-11-27T09:00:00Z', { reason: 'applied' }), 'c1'), [])
})

test('a saved role stays in view as saved: not to send, not overdue, not hidden', () => {
  const root = campaign()
  const r = saveRoles(root, { ids: [A], reason: 'apply after the weekend', by_date: '2026-11-30', ...WHO, now: NOW })
  assert.deepEqual(r.saved, [A])
  const row = roleStates(events(root), NOW).find((x) => x.app_id === A)
  assert.equal(row.state, 'saved')
  assert.equal(row.overdue, false)
  assert.equal(row.saved.kind, 'apply_later')
  assert.equal(row.saved.by_date, '2026-11-30')
  const st = status(events(root), NOW)
  assert.ok(!st.overdue.some((x) => x.app_id === A) && !st.open.some((x) => x.app_id === A))
  assert.ok(st.saved.some((x) => x.app_id === A))
})

test('a role with a fill record is saved as mid_fill, and its step is the refill', () => {
  const root = campaign()
  saveRoles(root, { ids: [B], reason: 'the owner had to stop', ...WHO, now: NOW })
  const [s] = listSaved(root, { now: NOW })
  assert.equal(s.id, B)
  assert.equal(s.kind, 'mid_fill')
  assert.equal(s.filled_at, '2026-11-24T09:00:00Z')
  const step = nextSteps(root, { now: NOW }).steps.find((x) => x.app_id === B)
  assert.equal(step.state, 'saved')
  assert.match(step.step, /hj refill 2026-11-23-example-co-host-2/)
})

test('mid_fill without a fill record is refused', () => {
  const root = campaign()
  assert.throws(() => saveRoles(root, { ids: [A], reason: 'x', kind: 'mid_fill', ...WHO, now: NOW }), /no fill record/)
})

test('a sent role, a held role and a role already saved are refused, and nothing is written', () => {
  const root = campaign()
  const before = events(root).length
  assert.throws(() => saveRoles(root, { ids: [S], reason: 'x', ...WHO, now: NOW }), /already sent/)
  assert.throws(() => saveRoles(root, { ids: [H], reason: 'x', ...WHO, now: NOW }), /in the bin.*hj bin lift/)
  assert.equal(events(root).length, before)
  saveRoles(root, { ids: [A], reason: 'x', ...WHO, now: NOW })
  assert.throws(() => saveRoles(root, { ids: [A], reason: 'again', ...WHO, now: NOW }), /already saved/)
})

// 24 December 2026, found by using the app: Hax asked to save a job it had just found, gave the link, employer and
// title, and was told to "name the roles to save". A new job has no ID yet, so the save makes one.
test('a new job is saved from its link, employer and title, with no ID made up first', () => {
  const root = campaign()
  const job = { reason: 'found today', company: 'Exampleco24', role: 'Forward Deployed Engineer', ...WHO, now: NOW }
  const london = saveRoles(root, { ...job, url: 'https://jobs.test/london' })
  assert.deepEqual(london.saved, ['2026-11-27-exampleco24-forward-deployed-engineer'])
  assert.equal(roleStates(events(root), NOW).find((x) => x.app_id === london.saved[0]).url, 'https://jobs.test/london')
  // The same title in another city is another job, not the one already saved.
  const dallas = saveRoles(root, { ...job, url: 'https://jobs.test/dallas' })
  assert.deepEqual(dallas.saved, ['2026-11-27-exampleco24-forward-deployed-engineer-2'])
  assert.throws(() => saveRoles(root, { ...job, url: 'https://jobs.test/london' }), /already saved/)
  assert.throws(() => saveRoles(root, { reason: 'x', ...WHO, now: NOW }), /name the roles.*url, company and role/)
})

test('a role not in the timeline can be saved like an Indeed save, with its url, company and title', () => {
  const root = campaign()
  const id = '2026-11-27-hmrc-office-cleaner'
  assert.throws(() => saveRoles(root, { ids: [id], reason: 'x', ...WHO, now: NOW }), /not in the timeline.*--url/)
  saveRoles(root, { ids: [id], reason: 'Aunty Chi sent it', url: 'https://jobs.test/9', company: 'HMRC', role: 'Office Cleaner', ...WHO, now: NOW })
  const row = roleStates(events(root), NOW).find((x) => x.app_id === id)
  assert.equal(row.state, 'saved')
  assert.equal(row.company, 'HMRC')
  assert.equal(row.role, 'Office Cleaner')
  assert.match(nextSteps(root, { now: NOW }).steps.find((x) => x.app_id === id).step, /assess it first/)
})

test('a save ends with unsave, or by itself when the role is sent', () => {
  const root = campaign()
  saveRoles(root, { ids: [A, B], reason: 'later', ...WHO, now: NOW })
  unsaveRoles(root, { ids: [A], reason: 'not wanted after all', ...WHO, now: NOW })
  assert.equal(roleStates(events(root), NOW).find((x) => x.app_id === A).state, 'to_send')
  assert.throws(() => unsaveRoles(root, { ids: [A], reason: 'x', ...WHO, now: NOW }), /not saved/)
  const file = join(root, 'campaign', 'timeline.jsonl')
  writeFileSync(file, readTimeline(file).events.concat([base('application/submitted', B, '2026-11-27T11:00:00Z', { submitted_at: '2026-11-27', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-23' })]).map((l) => JSON.stringify(l)).join('\n') + '\n')
  assert.equal(roleStates(events(root), NOW).find((x) => x.app_id === B).state, 'waiting')
  assert.equal(listSaved(root, { now: NOW }).length, 0)
})

test('a hold over a saved role hides it; lifting the hold shows it as saved again', () => {
  const root = campaign()
  saveRoles(root, { ids: [A], reason: 'later', ...WHO, now: NOW })
  setHold(root, { ids: [A], reason: 'account suspended', ...WHO, now: NOW })
  assert.equal(roleStates(events(root), NOW).find((x) => x.app_id === A).state, 'held')
  assert.equal(listSaved(root, { now: NOW }).length, 0)
  liftHold(root, { ids: [A], reason: 'account back', ...WHO, now: NOW })
  assert.equal(roleStates(events(root), NOW).find((x) => x.app_id === A).state, 'saved')
})

test('the brief and hj next show saved roles in their own section, and a saved mid-fill is not listed twice', () => {
  const root = campaign()
  saveRoles(root, { ids: [A], reason: 'apply after the weekend', by_date: '2026-11-30', ...WHO, now: NOW })
  saveRoles(root, { ids: [B], reason: 'the owner had to stop', ...WHO, now: NOW })
  const b = brief(root, { now: NOW })
  assert.equal(b.roles.saved, 2)
  const text = asBriefText(b)
  assert.match(text, /2 saved/)
  assert.doesNotMatch(text, /apply after the weekend/)
  const next = asNextText(nextSteps(root, { now: NOW }))
  assert.match(next, /Saved \(2\)/)
  // Tidy (2026-12-01): the reasons are hj save list's; next names the one with a date and points to the list.
  assert.doesNotMatch(next, /apply after the weekend|the owner had to stop/)
  assert.match(next, /2026-11-23-[a-z-]+.*come back by 2026-11-30/)
  assert.match(next, /hj save list/)
  assert.ok(!/sent and waiting/.test(next.split('Saved')[1] ?? ''))
})

test('hj save, hj save list and hj unsave on the command line', () => {
  const root = campaign()
  const run = (...a) => execFileSync('node', [HJ, ...a], { cwd: root, encoding: 'utf8' })
  assert.match(run('save', A, '--reason', 'apply after the weekend', '--by', 'owner', '--model', 'owner'), /saved 1: 2026-11-23-exampleco8-cleaner-1/)
  assert.match(run('save', 'list'), /1 saved:[\s\S]*apply after the weekend/)
  assert.match(run('timeline', 'status'), /1 saved/)
  assert.match(run('timeline', 'status', '--state', 'saved'), /saved/)
  assert.match(run('unsave', A, '--reason', 'done', '--by', 'owner', '--model', 'owner'), /unsaved 1/)
  assert.match(run('save', 'list'), /nothing saved/)
})
