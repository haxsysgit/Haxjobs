// Plan 033 S3: the session state projection, the roster, the runs by day and one session's detail, on hand-made
// sessions in the shape recorded ones have (the event names and shapes match a real DSH session log; the values are
// synthetic, so no real session or personal data is copied into the repo).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  workerOf, iconForTrack, titleCase, detailOf, sessionRow, sessionRows, leadSessionId,
  teamRoster, runsByDay, eventsOf, messagesBetween, helpersOf, filesOf, stepsOf, STATE_WORD,
  waysFrom, wayWorkOf, wayWorkRows,
} from '../hj-shell/app/v3/team.js'

const T0 = new Date(2026, 11, 15, 10, 0, 0).getTime() // local, 15 December 2026 10:00
const HOUR = 60 * 60 * 1000
const ws = { path: '/p', workspaceId: 'w1', sessionIds: ['lead', 'run-today', 'run-yesterday', 'run-earlier', 'track-ai', 'track-soft', 'blank'] }
const now = T0

function task(over = {}) {
  return {
    v: 1, title: 'Checking a role', prompt: 'Check the role against the record.', item: '2026-12-14-acme-data-analyst',
    startedAt: T0 - HOUR, running: false, ended: { reason: 'completed' }, turn: 1,
    steps: [
      { content: 'Read the posting', status: 'completed', actions: [{ id: 'a1', verb: 'read', target: 'posting.md' }, { id: 'a2', verb: 'run', target: 'node hj', failed: true }], more: 0 },
      { content: 'Score it', status: 'in_progress', actions: [{ id: 'a3', verb: 'model', target: 'llm-applications' }], more: 0 },
      { content: 'Write the log', status: 'pending', actions: [], more: 0 },
    ],
    before: { actions: [], more: 0 },
    ...over,
  }
}

function summary(id, over = {}) {
  return { id, title: id, updatedAt: T0 - HOUR, retainedBy: {}, origin: 'main', ...over }
}

function status(over = {}) { return { running: false, pendingInteraction: false, completionFailed: false, ...over } }

function world() {
  const byId = {
    lead: summary('lead', { title: 'Today', updatedAt: T0 - 10 * 60 * 1000, retainedBy: { mainView: 1 } }),
    'run-today': summary('run-today', { title: 'Checking a role', updatedAt: T0 - 20 * 60 * 1000, projectionValues: { 'haxjobs.task': task() } }),
    'run-yesterday': summary('run-yesterday', { title: 'Preparing a role', updatedAt: T0 - 20 * HOUR }),
    'run-earlier': summary('run-earlier', { title: 'Older run', updatedAt: T0 - 50 * HOUR }),
    'track-ai': summary('track-ai', { agentPreset: 'hax-track-ai', title: 'AI track', updatedAt: T0 - 30 * 60 * 1000, projectionValues: { 'haxjobs.task': task({ title: 'Sweep the AI boards', steps: [{ content: 'Check the new AI roles', status: 'in_progress', actions: [], more: 0 }], ended: null, running: true }) } }),
    'track-soft': summary('track-soft', { agentPreset: 'hax-track-software', title: 'Support track', updatedAt: T0 - 2 * HOUR }),
    blank: summary('blank', { blank: true, updatedAt: T0 }),
  }
  const list = { byId, ids: Object.keys(byId), projectionsBySession: {} }
  const workspaces = { items: [ws], archivedSessionIds: [] }
  const statuses = new Map([
    ['run-today', status({ pendingInteraction: false })],
    ['track-ai', status({ running: true })],
    ['track-soft', status({ pendingInteraction: true })],
  ])
  return { list, workspaces, statuses, workspace: '/p' }
}

test('033 S3: workerOf reads the preset, and the state words cover working, waiting, quiet and listening', () => {
  assert.deepEqual(workerOf('hax'), { kind: 'hax', trackId: null, preset: 'hax' })
  assert.deepEqual(workerOf('hax-lead'), { kind: 'hax', trackId: null, preset: 'hax-lead' })
  assert.deepEqual(workerOf('hax-track-ai'), { kind: 'track', trackId: 'ai', preset: 'hax-track-ai' })
  assert.deepEqual(workerOf('hax-run-check'), { kind: 'run', trackId: null, preset: 'hax-run-check' })
  assert.equal(iconForTrack('zebra', 'Example CV label'), iconForTrack('zebra', 'Anything'), 'work words do not choose the icon')
  assert.equal(iconForTrack('zebra', 'Anything', 'trackData'), 'trackData', 'a chosen icon is used')
  assert.equal(iconForTrack('zebra', 'Anything', 'nonsense'), iconForTrack('zebra', 'Anything'), 'an unknown chosen icon falls back to the steady one')
  assert.equal(titleCase('llm-applications'), 'Llm Applications')
  assert.equal(STATE_WORD.working, 'Working')
  assert.equal(STATE_WORD.waiting, 'Waiting on you')
  assert.equal(STATE_WORD.listening, 'Listening')
  assert.equal(STATE_WORD.quiet, 'Quiet')
})

test('033 S3: sessionRows reads DSH statuses and the task projection; a stopped reason or marker reads stopped', () => {
  const w = world()
  const rows = sessionRows({ ...w, stoppedIds: new Set() })
  assert.deepEqual(rows.map((r) => r.id), ['lead', 'run-today', 'track-ai', 'track-soft', 'run-yesterday', 'run-earlier'])
  assert.equal(rows.some((r) => r.id === 'blank'), false, 'a blank session is not a run')
  const today = rows.find((r) => r.id === 'run-today')
  assert.equal(today.state, 'done')
  assert.equal(today.title, 'Checking a role')
  assert.equal(today.doing, 'Score it', 'the step in progress is what it is doing now')
  assert.equal(today.agentName, 'Hax')
  assert.equal(today.item, '2026-12-14-acme-data-analyst')
  assert.equal(today.stepCount, 3)
  assert.equal(today.actionCount, 3)
  const ai = rows.find((r) => r.id === 'track-ai')
  assert.equal(ai.worker.kind, 'track')
  assert.equal(ai.worker.trackId, 'ai')
  assert.equal(ai.state, 'running')
  assert.equal(ai.doing, 'Check the new AI roles')
  const soft = rows.find((r) => r.id === 'track-soft')
  assert.equal(soft.state, 'waiting')
  assert.equal(soft.doing, 'Waiting for you')
  // A cancelled reason or the app's own marker reads stopped; a stopped marker does not rewrite a running row.
  const stopped = sessionRows({ ...w, statuses: new Map([['run-today', status({ running: false })]]) })
  assert.equal(stopped.find((r) => r.id === 'run-today').state, 'done')
  const marked = sessionRows({ ...w, stoppedIds: new Set(['run-today']) })
  assert.equal(marked.find((r) => r.id === 'run-today').state, 'stopped')
  const cancelled = sessionRows({ ...world(), stoppedIds: new Set(), list: { ...w.list, byId: { ...w.list.byId, 'run-today': summary('run-today', { projectionValues: { 'haxjobs.task': task({ running: false, ended: { reason: 'cancelled' } }) } }) } } })
  assert.equal(cancelled.find((r) => r.id === 'run-today').state, 'stopped')
  const running = sessionRows({ ...w, statuses: new Map([['track-ai', status({ running: true })]]) })
  assert.equal(sessionRows({ ...w, stoppedIds: new Set(['track-ai']) }).find((r) => r.id === 'track-ai').state, 'running')
  void running
})

test('033 S3: Track team is Hax first and one row per active track with its live state; proposals start no agent', () => {
  const w = world()
  const rows = sessionRows(w)
  const leadId = leadSessionId(rows, null)
  assert.equal(leadId, 'lead', 'the main view Hax session is the lead when no home id is given')
  assert.equal(leadSessionId(rows, 'run-today'), 'run-today', 'the home session wins when alive')
  assert.equal(leadSessionId(rows, 'gone'), 'lead')
  const tracks = [
    { id: 'ai', name: 'AI engineering' },
    { id: 'software', name: 'Software and support' },
    { id: 'data', name: 'Data and analysis' },
    { id: 'cleaning', name: 'Example CV label', proposed: true },
    { id: 'old', name: 'Old track', removed: true },
  ]
  const roster = teamRoster({ rows, tracks, leadId })
  assert.equal(roster.hax.name, 'Hax')
  assert.equal(roster.hax.state, 'listening')
  assert.equal(roster.hax.stateText, 'Listening')
  assert.equal(roster.hax.sessionId, 'lead')
  assert.equal(roster.hax.doing, 'Your lead')
  assert.deepEqual(roster.tracks.map((t) => [t.id, t.name, t.tag, t.state, t.stateText, t.sessionId]),
    [
      ['ai', 'AI engineering agent', 'AI engineering', 'working', 'Working', 'track-ai'],
      ['software', 'Software and support agent', 'Software and support', 'waiting', 'Waiting on you', 'track-soft'],
      ['data', 'Data and analysis agent', 'Data and analysis', 'quiet', 'Quiet', null],
    ])
  assert.equal(roster.tracks[0].doing, 'Check the new AI roles')
  assert.equal(roster.tracks[1].doing, 'Waiting for you')
  assert.equal(roster.tracks[2].doing, 'No runs yet')
  assert.deepEqual(roster.proposed.map((p) => p.id), ['cleaning'])
  assert.equal(roster.tracks.some((t) => t.id === 'cleaning' || t.id === 'old'), false)
  // Without the tracks read, a track agent session still gets a row so a working agent is never hidden.
  const fromSessions = teamRoster({ rows, tracks: [], leadId })
  assert.deepEqual(fromSessions.tracks.map((t) => [t.id, t.state, t.sessionId]), [['ai', 'working', 'track-ai'], ['software', 'waiting', 'track-soft']])
  // A running or waiting lead reads working or waiting; a missing lead reads listening.
  const running = sessionRows({ ...w, statuses: new Map([['lead', status({ running: true })]]) })
  assert.equal(teamRoster({ rows: running, tracks: [], leadId }).hax.state, 'working')
  const waiting = sessionRows({ ...w, statuses: new Map([['lead', status({ pendingInteraction: true })]]) })
  assert.equal(teamRoster({ rows: waiting, tracks: [], leadId }).hax.state, 'waiting')
  assert.equal(teamRoster({ rows: [], tracks: [], leadId: null }).hax.state, 'listening')
})

test('033 S3: Under the desk groups runs by day, newest first, with the lead kept out of the runs', () => {
  const w = world()
  const rows = sessionRows(w)
  const groups = runsByDay({ rows, leadId: 'lead', now })
  assert.deepEqual(groups.map((g) => [g.key, g.label, g.rows.map((r) => r.id).sort()]), [
    ['today', "Today's work", ['run-today', 'track-ai', 'track-soft'].sort()],
    ['yesterday', 'Yesterday', ['run-yesterday']],
    ['earlier', 'Earlier', ['run-earlier']],
  ])
  const today = groups[0].rows
  assert.equal(today.some((r) => r.id === 'lead'), false)
  assert.ok(today.every((r) => r.state === 'done' || r.state === 'running' || r.state === 'waiting'))
  // A later time comes first within the day.
  assert.equal(today[0].id, 'run-today')
  assert.equal(today[0].time, '09:40')
  assert.equal(today[0].summary, 'Score it')
})

test('034 S1: open way-ins show under their track agent in Track team and as work rows for Under the desk', () => {
  const w = world()
  const rows = sessionRows(w)
  const ways = [
    { app_id: '2026-12-14-acme-data-engineer', company: 'Acme', role: 'Data Engineer', state: 'open', track: { id: 'data', name: 'Data and analysis' }, next: { action: 'Find the people behind the job', due: '2026-12-16' }, overdue: true },
    { app_id: '2026-12-14-beta-analyst', company: 'Beta', role: 'Analyst', state: 'open', track: null, next: { action: 'Find the people behind the job', due: '2026-12-17' } },
    { app_id: '2026-12-14-gamma-bin', company: 'Gamma', role: 'Engineer', state: 'binned', track: { id: 'data', name: 'Data and analysis' }, next: null },
  ]
  const open = waysFrom({ ways })
  assert.deepEqual(open.map((x) => x.app_id), ['2026-12-14-acme-data-engineer', '2026-12-14-beta-analyst'])
  const work = wayWorkRows(open)
  assert.deepEqual(work.map((x) => [x.kind, x.title, x.agentName, x.summary, x.due]), [
    ['wayin', 'People: Acme, Data Engineer', 'Data and analysis agent', 'Find the people behind the job', '2026-12-16'],
    ['wayin', 'People: Beta, Analyst', 'Hax', 'Find the people behind the job', '2026-12-17'],
  ])
  const roster = teamRoster({
    rows, leadId: 'lead',
    tracks: [{ id: 'data', name: 'Data and analysis' }, { id: 'ops', name: 'Operations' }],
    ways: open,
  })
  const data = roster.tracks.find((t) => t.id === 'data')
  assert.equal(data.doing, 'People: Acme, Data Engineer')
  assert.equal(data.work.length, 1)
  assert.equal(roster.tracks.find((t) => t.id === 'ops').doing, 'No runs yet')
  assert.equal(roster.hax.doing, 'People: Beta, Analyst')
  assert.deepEqual(roster.hax.work.map((x) => x.company), ['Beta'])
})

function event(type, data, time = T0 - 20 * 60 * 1000, seq = 1) { return { type, seq, time, data } }

// The shapes here follow a recorded DSH session log (session/title, agent/inbox/spliced, subagent/catalog,
// subagent/descriptor, todo/write, tool/ptc-dispatch, tool/call, assistant/message); the text is synthetic.
const EVENTS = [
  event('session/title', { title: 'Checking a role' }, T0 - 21 * 60 * 1000, 1),
  event('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [{ role: 'user', content: [{ type: 'text', text: 'Check the role against the record. Stop after the check.\n\nFirst list your steps with todo_write.' }] }] }, T0 - 20 * 60 * 1000, 2),
  event('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [{ role: 'user', content: [{ type: 'text', text: '<system-reminder>\nThe following workspace instructions may be relevant to your work.' }] }] }, T0 - 20 * 60 * 1000 + 1, 3),
  event('subagent/catalog', { version: 3, childId: 'child-1', mode: 'continuable', label: 'Blind second read', name: 'second-reader' }, T0 - 18 * 60 * 1000, 4),
  event('subagent/descriptor', { version: 3, mode: 'continuable', provider: 'spawn', label: 'Duty labelling' }, T0 - 18 * 60 * 1000, 5),
  event('agent/inbox/spliced', { target: 'next-step', start: 0, inserted: [{ content: [{ type: 'text', text: 'Background subagent second-reader finished and will do no further work unless you send it more.' }, { type: 'text', text: 'Its closing message:' }] }] }, T0 - 17 * 60 * 1000, 6),
  event('tool/ptc-dispatch', { rootCallId: 'c1', subCallId: 'c1:ptc:1', name: 'edit', arguments: { file_path: 'campaign/applications/x/assess.md' }, isError: false }, T0 - 16 * 60 * 1000, 7),
  event('tool/call', { callId: 'c2', name: 'write', arguments: JSON.stringify({ file_path: 'state/notes.md' }) }, T0 - 15 * 60 * 1000, 8),
  event('agent/inbox/spliced', { target: 'next-step', start: 0, inserted: [{ content: [{ type: 'text', text: 'Continue from where you stopped.' }] }] }, T0 - 14 * 60 * 1000, 9),
  event('assistant/message', { turn: 1, final: true, message: { role: 'assistant', content: [{ type: 'text', text: 'Checked the role; it stands at MAYBE.' }] } }, T0 - 13 * 60 * 1000, 10),
]

test('033 S3: recorded-session shapes: messages, helpers, files, steps and the raw trail come from the log', () => {
  assert.equal(eventsOf({ entries: [{ type: 'event', event: EVENTS[0] }, { type: 'transient', event: { type: 'assistant/live-chunk' } }, { type: 'event', event: EVENTS[1] }] }).length, 2)
  const messages = messagesBetween(EVENTS, { agentName: 'the run' })
  assert.deepEqual(messages.map((m) => [m.from, m.to, m.text.slice(0, 36)]), [
    ['Hax', 'the run', 'Check the role against the record.'],
    ['Helper', 'the run', 'Background subagent second-reader fi'],
    ['Hax', 'the run', 'Continue from where you stopped.'],
    ['the run', 'Hax', 'Checked the role; it stands at MAYBE'],
  ])
  assert.equal(messages.some((m) => /system-reminder/.test(m.text)), false, 'system reminders are not messages between them')
  const team = helpersOf(EVENTS)
  assert.deepEqual(team.map((t) => t.name), ['second-reader', 'Duty labelling'])
  assert.match(team[0].what, /Blind second read/)
  assert.deepEqual(filesOf(EVENTS), ['campaign/applications/x/assess.md', 'state/notes.md'])
  // The task projection's steps win over the tool calls; each action is in the person's words.
  const steps = stepsOf(task(), EVENTS)
  assert.equal(steps.length, 3)
  assert.equal(steps[0].text, 'Read the posting')
  assert.equal(steps[0].status, 'done')
  assert.equal(steps[1].status, 'running')
  assert.deepEqual(steps[0].actions.map((a) => [a.say, a.failed]), [['Read: the saved advert', false], ['Ran a command', true]])
  assert.equal(steps[1].actions[0].say, 'Read your record: llm applications')
  // Without a task projection, the tool calls become one step.
  const fallback = stepsOf(null, EVENTS)
  assert.equal(fallback.length, 1)
  assert.ok(fallback[0].actions.length >= 2)
})

test('033 S3: detailOf gives one session its head, words, steps, routes, helpers, files and Under the hood facts', () => {
  const w = world()
  const rows = sessionRows(w)
  const row = rows.find((r) => r.id === 'run-today')
  const detail = detailOf({ row, events: EVENTS, rawTrail: false })
  assert.equal(detail.kindLine, 'Run under Hax · 2026-12-14-acme-data-analyst')
  assert.equal(detail.state, 'done')
  assert.equal(detail.canStop, false)
  assert.equal(detail.canResume, false)
  assert.equal(detail.whatMay, 'Read your folder and the sites you have allowed; run the checked tools your rules allow; stop and ask when a step needs your yes. Nothing is sent or submitted unless you named it.')
  assert.equal(detail.messages[0].to, 'the run', 'a message route reads Hax to the run, not Hax to Hax')
  assert.equal(detail.steps.length, 3)
  assert.deepEqual(detail.files, ['campaign/applications/x/assess.md', 'state/notes.md'])
  assert.equal(detail.job, '2026-12-14-acme-data-analyst')
  assert.equal(detail.underHood.sessionId, 'run-today')
  assert.equal(detail.underHood.preset, 'hax')
  assert.equal(detail.underHood.steps, 3)
  assert.equal(detail.raw.shown, false)
  assert.equal(detail.raw.lineCount, EVENTS.length)
  assert.match(detail.raw.text, /"type":"agent\/inbox\/spliced"/)
  assert.equal(detailOf({ row, events: EVENTS, rawTrail: true }).raw.shown, true)
  // A running row can stop; a stopped row can resume.
  const running = detailOf({ row: { ...row, state: 'running' }, events: [], rawTrail: false })
  assert.equal(running.canStop, true)
  assert.equal(running.canResume, false)
  const stopped = detailOf({ row: { ...row, state: 'stopped' }, events: [], rawTrail: false })
  assert.equal(stopped.canStop, false)
  assert.equal(stopped.canResume, true)
  // The lead talk is not a run: its head and words say so.
  const lead = rows.find((r) => r.id === 'lead')
  const leadDetail = detailOf({ row: lead, events: EVENTS, rawTrail: false, isLead: true })
  assert.equal(leadDetail.kindLine, 'Your lead and representative')
  assert.equal(leadDetail.whatFor, 'Your conversation with Hax: the morning, the one ask, and whatever you bring.')
  assert.equal(leadDetail.messages[0].to, 'Hax')
  // A track agent run says which track it belongs to.
  const ai = rows.find((r) => r.id === 'track-ai')
  const aiDetail = detailOf({ row: ai, events: EVENTS, rawTrail: false, trackName: 'AI engineering' })
  assert.equal(aiDetail.kindLine, 'Track agent for AI engineering')
  assert.match(aiDetail.whatMay, /sites for this track/)
})

test('033 S3: the raw trail is capped by count and size and says when the log is longer than what is drawn', () => {
  const w = world()
  const rows = sessionRows(w)
  const row = rows.find((r) => r.id === 'run-today')
  const many = []
  for (let i = 0; i < 300; i++) many.push(event('tool/call', { callId: `c${i}`, name: 'read', arguments: { file_path: `f${i}.md` } }, T0 - 1000 * (300 - i), i))
  const detail = detailOf({ row, events: many, rawTrail: true })
  assert.equal(detail.raw.lineCount, 300)
  assert.equal(detail.raw.truncated, true)
  assert.ok(detail.raw.shownCount <= 220)
  assert.ok(detail.raw.text.length <= 121000)
  assert.match(detail.raw.text, /"seq":299/)
  const small = detailOf({ row, events: EVENTS.slice(0, 2), rawTrail: true })
  assert.equal(small.raw.truncated, false)
  assert.equal(small.raw.shownCount, 2)
})

test('033 S5: a track agent session titled "<track> agent" is that track agent, and a proposed track is a roster row', () => {
  // The app starts a track agent on the Hax preset today, titled "<track> agent"; a hax-track-<id> preset matches too.
  const list = { byId: {
    lead: summary('lead', { title: 'Today', updatedAt: T0, retainedBy: { mainView: 1 } }),
    'agent-ai': summary('agent-ai', { title: 'AI engineering agent', agentPreset: 'hax', updatedAt: T0 - 10 * 60 * 1000, projectionValues: { 'haxjobs.task': task({ title: 'AI engineering agent', steps: [{ content: 'Watch the AI boards', status: 'in_progress', actions: [], more: 0 }], ended: null, running: true }) } }),
    'agent-soft': summary('agent-soft', { title: 'Software and support agent', agentPreset: 'hax-track-software', updatedAt: T0 - 20 * 60 * 1000 }),
  }, ids: ['lead', 'agent-ai', 'agent-soft'], projectionsBySession: {} }
  const workspaces = { items: [{ path: '/p', workspaceId: 'w1', sessionIds: ['lead', 'agent-ai', 'agent-soft'] }], archivedSessionIds: [] }
  const statuses = new Map([['agent-ai', status({ running: true })]])
  const tracks = [{ id: 'ai', name: 'AI engineering' }, { id: 'software', name: 'Software and support' }]
  const rows = sessionRows({ list, workspaces, statuses, workspace: '/p', tracks })
  const ai = rows.find((r) => r.id === 'agent-ai')
  assert.equal(ai.worker.kind, 'track')
  assert.equal(ai.worker.trackId, 'ai', 'the title maps the session to its track')
  assert.equal(ai.agentName, 'AI engineering agent')
  assert.equal(ai.state, 'running')
  const soft = rows.find((r) => r.id === 'agent-soft')
  assert.equal(soft.worker.trackId, 'software', 'a hax-track-<id> preset matches by preset as before')
  assert.equal(soft.preset, 'hax-track-software', 'the preset comes from projectionValues.agentPreset on a DSH summary')
  // A DSH 0.3.0-rc.1 summary carries the preset only in projectionValues.agentPreset (no top-level field).
  const realShape = sessionRows({ list: { byId: {
    lead: summary('lead', { title: 'Today', updatedAt: T0, retainedBy: { mainView: 1 } }),
    'agent-proj': summary('agent-proj', { title: 'Software and support agent', updatedAt: T0 - 5 * 60 * 1000, projectionValues: { agentPreset: 'hax-track-software' } }),
  }, ids: ['lead', 'agent-proj'], projectionsBySession: {} }, workspaces: { items: [{ path: '/p', workspaceId: 'w1', sessionIds: ['lead', 'agent-proj'] }], archivedSessionIds: [] }, statuses: new Map(), workspace: '/p', tracks })
  const proj = realShape.find((r) => r.id === 'agent-proj')
  assert.equal(proj.worker.kind, 'track')
  assert.equal(proj.worker.trackId, 'software')
  assert.equal(proj.preset, 'hax-track-software')
  const projDetail = detailOf({ row: proj, events: [] })
  assert.equal(projDetail.underHood.preset, 'hax-track-software')
  const roster = teamRoster({ rows, tracks: [...tracks, { id: 'ops', name: 'AI operations', proposed: true }], leadId: 'lead' })
  assert.deepEqual(roster.tracks.map((t) => [t.id, t.state, t.sessionId, t.doing]), [
    ['ai', 'working', 'agent-ai', 'Watch the AI boards'],
    ['software', 'quiet', 'agent-soft', `Last ran ${rows.find((r) => r.id === 'agent-soft').time}`],
  ])
  assert.deepEqual(roster.proposed.map((p) => p.name), ['AI operations'])
})

test('033 distill: the watch says when it last looked as a time today, else a short date', async () => {
  const { watchClock } = await import('../hj-shell/app/v3/team.js')
  assert.equal(watchClock({ last_run: 'x', last_day: '2026-12-15', last_run_when: '13:17' }, '2026-12-15'), '13:17')
  assert.equal(watchClock({ last_run: 'x', last_day: '2026-12-14', last_run_when: '20:00' }, '2026-12-15'), '14 Dec 20:00')
  assert.equal(watchClock({ last_run: null }, '2026-12-15'), '')
})

test('033 owner day: a removed track is not drawn back from its old session; a live one still shows', () => {
  const done = { id: 'old-run', worker: { kind: 'track', trackId: 'support' }, state: 'done', time: '19:41', doing: '', updatedAt: 1 }
  const tracks = [{ id: 'ai', name: 'AI engineering' }, { id: 'support', name: 'Support', removed: true }]
  assert.deepEqual(teamRoster({ rows: [done], tracks, leadId: null }).tracks.map((t) => t.id), ['ai'])
  const live = { ...done, state: 'running', doing: 'Checking a role' }
  assert.deepEqual(teamRoster({ rows: [live], tracks, leadId: null }).tracks.map((t) => t.id), ['ai', 'support'])
})

test('033 check-new-jobs: a running Hax check shows on Hax in Track team until it ends', () => {
  const w = world()
  const rows = sessionRows(w)
  const runningCheck = { ...rows.find((r) => r.id === 'run-today'), state: 'running', doing: 'Check the advert' }
  const roster = teamRoster({ rows: [rows.find((r) => r.id === 'lead'), runningCheck, rows.find((r) => r.id === 'track-ai')], tracks: [], leadId: 'lead' })
  assert.equal(roster.hax.state, 'working')
  assert.equal(roster.hax.doing, 'Checking a role')
  const two = [{ ...runningCheck, id: 'r1', title: 'Checking Acme, Analyst' }, { ...runningCheck, id: 'r2', title: 'Checking Beta, Analyst' }]
  assert.equal(teamRoster({ rows: [rows.find((r) => r.id === 'lead'), ...two], tracks: [], leadId: 'lead' }).hax.doing, '2 runs working')
  const done = sessionRows(w)
  assert.equal(teamRoster({ rows: [done.find((r) => r.id === 'lead'), done.find((r) => r.id === 'run-today')], tracks: [], leadId: 'lead' }).hax.state, 'listening')
})

test('16 Dec: a run whose turn ended on an error did not finish; only a stop the person made reads as stopped', async () => {
  const { sessionRow } = await import('../hj-shell/app/v3/team.js')
  const failed = sessionRow({ summary: { id: 'haxjobs-a', updatedAt: 1 }, status: { completionFailed: true } })
  assert.equal(failed.state, 'stopped')
  assert.equal(failed.failed, true)
  assert.equal(failed.stateText, 'Did not finish')
  const stopped = sessionRow({ summary: { id: 'haxjobs-b', updatedAt: 1 }, status: { completionFailed: true }, stoppedIds: new Set(['haxjobs-b']) })
  assert.equal(stopped.failed, false)
  assert.equal(stopped.stateText, 'Stopped')
})

test('16 Dec: the trail in words groups repeated reads and says files and the job id plainly', async () => {
  const { stepsOf } = await import('../hj-shell/app/v3/team.js')
  const actions = [
    { verb: 'read', target: 'campaign/applications/2026-12-15-ophelos-platform-engineer/posting.md' },
    { verb: 'assess', target: '2026-12-15-ophelos-platform-engineer' },
    ...['platform-engineering', 'aws', 'kubernetes', 'devops', 'python'].map((target) => ({ verb: 'model', target })),
    { verb: 'model' }, { verb: 'model' },
  ]
  const [step] = stepsOf({ steps: [{ content: 'Read the advert and your record', status: 'completed', actions }] })
  assert.deepEqual(step.actions.map((a) => a.say), [
    'Read: the saved advert',
    'Checked the job',
    'Read your record: platform engineering, aws, kubernetes and 2 more',
  ])
})

test('16 Dec: hj tool verbs read by family, never as code names', async () => {
  const { verbSay } = await import('../hj-shell/app/v3/team.js')
  assert.equal(verbSay('assess_facts'), 'Checked the job')
  assert.equal(verbSay('profile_list'), 'Matched the kind of work')
  assert.equal(verbSay('model'), 'Read your record')
  assert.equal(verbSay('read'), 'Read')
})

test('038 S1: bridge browser actions are visible in Under the desk even without a task projection', () => {
  const events = [
    { type: 'haxjobs/browser-action', data: { id: 'b1', name: 'mcp__browser__take_snapshot', arguments: { pageId: 101 }, isError: false } },
    { type: 'haxjobs/browser-action', data: { id: 'b2', name: 'mcp__browser__fill', arguments: { pageId: 101, uid: '1_2' }, isError: false } },
    { type: 'haxjobs/browser-action', data: { id: 'b3', name: 'mcp__browser__upload_file', arguments: { pageId: 101, uid: '1_5' }, isError: true } },
  ]
  const steps = stepsOf(null, events)
  assert.equal(steps.length, 1)
  assert.deepEqual(steps[0].actions.map((a) => a.say), ['Read the page', 'Typed into a field', 'Uploaded a file'])
  assert.deepEqual(steps[0].actions.map((a) => a.failed === true), [false, false, true])
})
