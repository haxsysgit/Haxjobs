// Plan 007 slice 5: state between sessions. `hj brief` gives one short call's worth of what a
// session needs first; `hj handoff` writes state/handoff.json at the end and the next brief
// shows it. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { nextSteps } from '../lib/next.mjs'
import { brief, asBriefText, handoff, readHandoff, handoffPath } from '../lib/state.mjs'
import { writePerson } from './helpers.mjs'

const NOW = new Date('2026-11-04T12:00:00Z')
const APP_A = '2026-11-01-acme-ai-engineer'
const APP_B = '2026-11-03-beta-python-developer'
const APP_C = '2026-10-28-gamma-data-engineer'
const APP_D = '2026-11-02-delta-ml-engineer'
const APP_E = '2026-11-02-epsilon-support-engineer'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-brief-'))
  writePerson(root, { revision: 7 })
  mkdirSync(join(root, 'state'), { recursive: true })
  return root
}

const line = (e) => JSON.stringify(e) + '\n'
const scored = (app, seen, verdict, score, company = 'Acme', role = 'AI Engineer') => ({
  ts: '2026-11-04T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 7,
  by: 'agent', model: 'deepseek-flash', company, role, url: `https://jobs.example.com/${app}`,
  first_seen_at: seen, verdict, score,
})

test('brief: an empty campaign still says who, which model, and that nothing is waiting', () => {
  const root = campaign()
  try {
    const r = brief(root, { now: NOW })
    assert.equal(r.person.full_name, 'Test Person')
    assert.equal(r.campaign.id, 'c1')
    assert.equal(r.model_revision, 7)
    assert.equal(r.usable_values, 0)
    assert.equal(r.roles.total, 0)
    assert.deepEqual(r.urgent, [])
    assert.equal(r.inbox.exists, false)
    assert.equal(r.handoff, null)
    const text = asBriefText(r)
    assert.match(text, /Test Person/)
    assert.match(text, /Model revision 7/)
    assert.match(text, /none yet/)
    assert.ok(text.length < 4000, `brief is ${text.length} characters`)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('brief: roles in flight, deadlines, today\'s inbox, unanswered questions and recent outcomes', () => {
  const root = campaign()
  try {
    const timeline = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(timeline, line(scored(APP_A, '2026-11-01', 'APPLY', 80, 'Acme')) +
      line(scored(APP_B, '2026-11-03', 'MAYBE', 60, 'Beta', 'Python Developer')) +
      line({ ts: '2026-11-02T10:00:00Z', event: 'response/received', app_id: APP_C, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash', kind: 'rejection', received_at: '2026-11-02' }) +
      line({ ts: '2026-11-03T09:00:00Z', event: 'outcome/recorded', app_id: APP_C, campaign_id: 'c1', model_revision: 7, by: 'owner', model: 'owner', outcome: 'rejection', reason: 'closed' }) +
      line({ ts: '2026-11-03T10:00:00Z', event: 'outcome/recorded', app_id: APP_D, campaign_id: 'c1', model_revision: 7, by: 'owner', model: 'owner', outcome: 'offer', reason: 'verbal offer' }) +
      line({ ts: '2026-11-03T11:00:00Z', event: 'strategy/observed', app_id: APP_E, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash', observation: 'waiting for a reply' }))
    // A submitted role with an open question must not appear: it is no longer in flight.
    appendFileSync(timeline, line(scored('2026-11-02-submitted-role', '2026-11-02', 'APPLY', 90)) +
      line({ ts: '2026-11-04T09:30:00Z', event: 'application/submitted', app_id: '2026-11-02-submitted-role', campaign_id: 'c1', model_revision: 7, by: 'owner', model: 'owner', submitted_at: '2026-11-04', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-02' }))

    const inbox = join(root, 'campaign', 'watch', 'inbox')
    mkdirSync(inbox, { recursive: true })
    writeFileSync(join(inbox, '2026-11-04.md'), [
      '## 2026-11-04T08:00:00Z (65 boards, 2 new)',
      '- [ ] acme: AI Engineer | London | 2.0h old | https://jobs.example.com/a',
      '- [ ] beta: Python Developer | Remote UK | 5.0h old | https://jobs.example.com/b',
      '',
    ].join('\n'))

    const answers = join(root, 'campaign', 'applications', APP_A)
    mkdirSync(answers, { recursive: true })
    writeFileSync(join(answers, 'answers.md'), '# Answers\n\n## Questions for owner\n- Confirm the start date.\n- Is the salary band acceptable?\n\n## Other\n- not a question\n')
    const submitted = join(root, 'campaign', 'applications', '2026-11-02-submitted-role')
    mkdirSync(submitted, { recursive: true })
    writeFileSync(join(submitted, 'answers.md'), '## Questions for owner\n- This must not appear.\n')

    writeFileSync(join(root, 'campaign', 'owner-actions.md'), [
      '# Owner actions with deadlines',
      '',
      '- [ ] 2026-11-08 23:11 | 2026-10-21-civil-service-fast-stream-2027 | Fast Stream online tests | https://example.com/tests | source: email 2026-11-01',
      '- [x] 2026-11-05 09:00 | 2026-11-01-acme-ai-engineer | Old task already done | https://example.com/done | source: email',
      '',
    ].join('\n'))

    handoff(root, { doing: 'Drafting Acme answers', next: 'Pack Acme tomorrow', questions: ['Ask about the start date'], files: ['answers.md'], now: NOW })
    const r = brief(root, { now: NOW })
    // Tidy (2026-12-01): brief counts the roles and the waiting steps; the steps themselves are hj next's.
    assert.equal(r.roles.to_send, 2)
    assert.equal(r.roles.overdue, 1)
    assert.ok(r.steps_waiting >= 2)
    assert.equal(r.overdue, undefined)
    assert.equal(r.inbox.exists, true)
    assert.equal(r.inbox.count, 2)
    assert.equal(r.inbox.roles, undefined)
    assert.ok(r.questions.some((q) => q.text === 'Confirm the start date.' && q.app_id === APP_A))
    assert.ok(r.questions.some((q) => q.text === 'Ask about the start date' && q.app_id === 'handoff'))
    assert.equal(r.questions.some((q) => /must not appear/.test(q.text)), false)
    assert.deepEqual(r.outcomes.map((o) => o.app_id), [APP_D, APP_C])
    // One line per role: the later outcome replaces the earlier response for the same role.
    assert.equal(r.outcomes.filter((o) => o.app_id === APP_C).length, 1)
    assert.equal(r.outcomes.find((o) => o.app_id === APP_C).event, 'outcome/recorded')
    assert.equal(r.owner_actions.total, 1)
    assert.equal(r.owner_actions.items[0].app_id, '2026-10-21-civil-service-fast-stream-2027')
    assert.equal(r.owner_actions.items[0].deadline, '2026-11-08 23:11')
    assert.equal(r.handoff.doing, 'Drafting Acme answers')

    const text = asBriefText(r)
    assert.match(text, /1 past the 72-hour deadline/)
    assert.match(text, /Steps waiting: \d+ \(hj next lists them/)
    assert.doesNotMatch(text, /Past the deadline:/)
    assert.match(text, /Inbox today: .*2 new roles/)
    assert.match(text, /Confirm the start date/)
    assert.match(text, /Owner actions open: 1/)
    assert.match(text, /Fast Stream online tests/)
    assert.match(text, /Drafting Acme answers/)
    assert.ok(text.length < 4000, `brief is ${text.length} characters`)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('handoff: requires doing and next, writes the record, reads it back, and a dry run writes nothing', () => {
  const root = campaign()
  try {
    assert.throws(() => handoff(root, { next: 'x' }), /doing is required/)
    assert.throws(() => handoff(root, { doing: 'x' }), /next is required/)
    assert.equal(existsSync(handoffPath(root)), false)

    const r = handoff(root, { doing: '  Slice 5  ', next: 'Pack the role', questions: ['Which CV?', '  '], files: ['hj/lib/state.mjs'], now: NOW })
    assert.equal(r.record.doing, 'Slice 5')
    assert.deepEqual(r.record.open_questions, ['Which CV?'])
    assert.equal(r.record.schema, 'hax.handoff/1')
    assert.equal(r.record.person, 'test')
    assert.equal(r.record.campaign, 'c1')
    assert.equal(r.record.model_revision, 7)
    assert.equal(r.record.by, 'agent')
    assert.equal(r.record.ts, '2026-11-04T12:00:00Z')
    assert.equal(r.file, 'state/handoff.json')
    const raw = JSON.parse(readFileSync(handoffPath(root), 'utf8'))
    assert.equal(raw.next, 'Pack the role')
    assert.equal(readHandoff(root).doing, 'Slice 5')

    const before = readFileSync(handoffPath(root), 'utf8')
    handoff(root, { doing: 'dry', next: 'dry', dryRun: true, now: NOW })
    assert.equal(readFileSync(handoffPath(root), 'utf8'), before)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('brief: a large campaign still gives a short briefing', () => {
  const root = campaign()
  try {
    const timeline = join(root, 'campaign', 'timeline.jsonl')
    let text = ''
    for (let i = 0; i < 40; i += 1) {
      const app = `2026-11-${String((i % 5) + 1).padStart(2, '0')}-company-${i}-engineer`
      text += line(scored(app, '2026-11-01', i % 2 ? 'MAYBE' : 'APPLY', 60 + (i % 30), `Company ${i}`))
    }
    appendFileSync(timeline, text)
    const inbox = join(root, 'campaign', 'watch', 'inbox')
    mkdirSync(inbox, { recursive: true })
    writeFileSync(join(inbox, '2026-11-04.md'), Array.from({ length: 40 }, (_, i) => `- [ ] company-${i}: Role ${i} | London | 1h old | https://jobs.example.com/${i}`).join('\n'))
    const r = brief(root, { now: NOW })
    const out = asBriefText(r)
    assert.ok(out.length < 4000, `brief is ${out.length} characters`)
    assert.match(out, /Steps waiting: 40 \(hj next/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('cli: hj brief and hj handoff work from a campaign folder', () => {
  const root = campaign()
  const hj = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
  const run = (args) => execFileSync(process.execPath, [hj, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' })
  try {
    const r = JSON.parse(run(['brief', '--json']))
    assert.equal(r.person.full_name, 'Test Person')
    execFileSync(process.execPath, [hj, 'handoff', '--doing', 'CLI working', '--next', 'CLI next', '--question', 'CLI question', '--file', 'a.md'], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' })
    const text = run(['brief'])
    assert.match(text, /CLI working/)
    assert.match(text, /CLI next/)
    assert.match(text, /CLI question/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
test('brief: a form recorded after its role\'s last timeline event shows as left mid-fill', () => {
  const root = campaign()
  try {
    const timeline = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(timeline, line(scored(APP_A, '2026-11-01', 'APPLY', 80, 'Acme')) +
      line(scored(APP_B, '2026-11-03', 'MAYBE', 60, 'Beta', 'Python Developer')))
    const apps = join(root, 'campaign', 'applications')
    const fill = (app, filledAt) => {
      mkdirSync(join(apps, app), { recursive: true })
      writeFileSync(join(apps, app, 'fill.json'), JSON.stringify({
        schema: 'hax.fill/1', app_id: app, url: 'https://jobs.example.com/apply', page_title: 'Apply',
        site: 'ashby', skill: 'site-ashby-apply', skill_version: '2', filled_at: filledAt,
        timeline_event: { event: 'role/scored', ts: '2026-11-04T09:00:00Z' }, fields: [{ label: 'Full name', value: 'A' }],
      }))
    }
    fill(APP_A, '2026-11-04T09:30:00Z') // newer than the role's last event: left mid-fill
    fill(APP_B, '2026-11-01T09:00:00Z') // older: nothing is waiting
    // A sent role with a record is finished, not half-filled.
    appendFileSync(timeline, line({ ts: '2026-11-04T10:00:00Z', event: 'application/submitted', app_id: APP_C, campaign_id: 'c1', model_revision: 7, by: 'owner', model: 'owner', submitted_at: '2026-11-04', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-01' }))
    fill(APP_C, '2026-11-04T11:00:00Z')

    // Tidy (2026-12-01): a half-filled form is a step, so hj next names it; the brief no longer lists it a second time.
    const steps = nextSteps(root, { now: NOW }).steps
    assert.match(steps.find((s) => s.app_id === APP_A).step, /form filled 2026-11-04T09:30/)
    const r = brief(root, { now: NOW })
    assert.equal(r.mid_fill, undefined)
    assert.ok(asBriefText(r).length < 4000)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('brief: an unreadable fill record is reported, not fatal', () => {
  const root = campaign()
  try {
    appendFileSync(join(root, 'campaign', 'timeline.jsonl'), line(scored(APP_A, '2026-11-01', 'APPLY', 80, 'Acme')))
    const dir = join(root, 'campaign', 'applications', APP_A)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'fill.json'), '{broken')
    const r = brief(root, { now: NOW })
    assert.equal(r.fill_errors.length, 1)
    assert.match(r.fill_errors[0], /fill\.json/)
    assert.match(asBriefText(r), /unreadable/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
