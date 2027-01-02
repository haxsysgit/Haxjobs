// Plan 059 slice 3E: live work and the active watch on the artifact shelf and in the detail sheet. Pure shaping of the
// host's real live and watch records, plus source guards that keep Stop, Retry, Open in Under the desk, Pause or
// Resume schedule and Open watch wired to the existing real functions. No browser, no model and no fake state.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { liveNeedsShelf, shelfArtifacts, watchNeedsShelf } from '../hj-shell/app/artifact-format.js'
import {
  liveAttention, liveControls, liveCurrent, liveOnShelf, liveRawState, liveRunId, liveRunning, liveStateKey, liveSteps,
  liveTrigger, liveView,
} from '../hj-shell/app/v3/live-artifact.js'
import {
  watchControl, watchHours, watchOn, watchOnShelf, watchSnapshot, watchToggle, watchView, watchWhenWords,
} from '../hj-shell/app/v3/watch-artifact.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/
const SESSION = 'sess-0001'
const LIVE_RENDERERS = { live: { Card: () => null, Sheet: () => null } }
const WATCH_RENDERERS = { watch: { Card: () => null, Sheet: () => null } }
const ALL_RENDERERS = {
  plan: { Card: () => null, Sheet: () => null }, approval: { Card: () => null, Sheet: () => null },
  draft: { Card: () => null, Sheet: () => null }, live: { Card: () => null, Sheet: () => null },
  watch: { Card: () => null, Sheet: () => null },
}

/** A live record as the host returns it: one real run, with its live block attached on read. */
const live = (over = {}) => {
  const base = {
    schema: 'haxjobs.artifact/1', id: `live:${SESSION}`, kind: 'live', mode: 'persistent', owner: 'app',
    ref: { type: 'run', id: SESSION }, state: 'open', active: true, blocking: 'none', cancellable: false, restorable: false,
    trigger: 'asked', title: 'Check the CV', links: [{ kind: 'run', id: SESSION }], run_id: SESSION, session_id: 'caller-1',
    live: {
      sessionId: SESSION, title: 'Check the CV', running: true, state: 'running', status: 'running', exists: true,
      attention: false, waiting: false, current: 'Reading the CV', steps: [], ended: null, available: true,
    },
    snapshot: { session_id: SESSION, title: 'Check the CV', running: true, state: 'running', steps: [] },
    versions: [], audit: [], created_at: '2027-01-02T10:00:00.000Z', updated_at: '2027-01-02T10:00:00.000Z',
  }
  return { ...base, ...over, live: { ...base.live, ...(over.live ?? {}) } }
}

/** A stopped run the host marked for attention: trigger decision, running false, attention true. */
const stopped = (over = {}) => {
  const { live: liveOver, ...rest } = over
  const baseLive = { running: false, state: 'stopped', status: 'stopped', attention: true, ended: { reason: 'aborted' }, current: 'Stopped on a step' }
  return live({ trigger: 'decision', title: 'Fix the finished run', ...rest, live: { ...baseLive, ...(liveOver ?? {}) } })
}

/** An ended asked run: hidden from the shelf, so it leaves no ghost card. */
const ended = (over = {}) => {
  const { live: liveOver, ...rest } = over
  const baseLive = { sessionId: 'ended', title: 'Finished run', running: false, state: 'done', status: 'done', attention: false, ended: { reason: 'completed' }, current: null }
  return live({ id: 'live:ended', run_id: 'ended', state: 'ended', active: false, trigger: 'asked', ...rest, live: { ...baseLive, ...(liveOver ?? {}) } })
}

/** An active watch record as the host synthesises it: only while paused or the last look failed. */
const watch = (over = {}) => ({
  schema: 'haxjobs.artifact/1', id: 'watch:active', kind: 'watch', mode: 'persistent', owner: 'app',
  ref: { type: 'watch', id: 'active' }, state: 'open', version: 1, active: true, blocking: 'none', cancellable: false,
  restorable: false, trigger: 'decision', title: 'Watch needs a look', control: 'retry',
  links: [{ kind: 'watch', id: 'active' }],
  snapshot: {
    schedule: true, paused: false, hours: [8, 20], times: ['08:00', '20:00'], zone: 'Europe/London',
    next_run: '2027-01-02T20:00:00.000Z', next_run_when: '20:00', last_run: '2027-01-02T08:00:00.000Z',
    last_run_when: '08:00', last_day: '2027-01-02', last_ok: false, last_found: 3,
    schedule_state: { last_slot: '2027-01-02T08:00:00.000Z', last_at: '2027-01-02T08:00:00.000Z', last_ok: false, found: 3, morning_id: null },
  },
  fingerprint: 'watch:retry', versions: [], audit: [],
  created_at: '2027-01-02T10:00:00.000Z', updated_at: '2027-01-02T10:00:00.000Z', ...over,
})

test('3E live view: real run state, title and words come from the host live block', () => {
  const run = liveView(live())
  assert.equal(run.title, 'Check the CV')
  assert.equal(run.runId, SESSION)
  assert.equal(run.running, true)
  assert.equal(run.trigger, 'asked')
  assert.equal(run.attention, false)
  assert.equal(run.stateKey, 'running')
  assert.equal(run.rawState, 'running')
  assert.equal(run.statusLabel, 'Running')
  assert.equal(run.tone, 'on')
  assert.equal(run.statusState, 'running')
  assert.equal(run.line, 'This run is still going.')
  assert.equal(run.canStop, true)
  assert.equal(run.canRetry, false)
  assert.equal(run.canOpen, true)
  assert.equal(run.current, 'Reading the CV')

  // A run waiting on the person keeps its real waiting word and is still stoppable because it is running.
  const waiting = liveView(live({ live: { running: true, state: 'waiting', status: 'waiting', waiting: true } }))
  assert.equal(waiting.stateKey, 'waiting')
  assert.equal(waiting.statusLabel, 'Waiting for you')
  assert.equal(waiting.line, 'This run is waiting for you.')
  assert.equal(waiting.running, true)
  assert.equal(waiting.canStop, true, 'a running run can still be stopped')
  assert.equal(waiting.canRetry, false)

  // A stopped run marked for attention: the only retry case.
  const needing = liveView(stopped())
  assert.equal(needing.trigger, 'decision')
  assert.equal(needing.attention, true)
  assert.equal(needing.stateKey, 'stopped')
  assert.equal(needing.statusLabel, 'Stopped needing a look')
  assert.equal(needing.tone, 'yours')
  assert.equal(needing.line, 'This run stopped before it finished.')
  assert.equal(needing.meta, 'Open to see what happened, or retry it.')
  assert.equal(needing.canStop, false)
  assert.equal(needing.canRetry, true)
  assert.equal(needing.current, 'Stopped on a step')

  // A blocked run with a failed end reason is still the stopped attention state, never a done run.
  const blocked = liveView(stopped({ live: { ended: { reason: 'blocked' } } }))
  assert.equal(blocked.statusLabel, 'Stopped needing a look')
  assert.equal(blocked.canRetry, true)

  // A done or unknown run with no attention is ended: never a ghost or a fake control.
  const done = liveView(ended())
  assert.equal(done.stateKey, 'ended')
  assert.equal(done.statusLabel, 'Ended')
  assert.equal(done.tone, 'off')
  assert.equal(done.line, 'This run has ended.')
  assert.equal(done.canStop, false)
  assert.equal(done.canRetry, false)
  assert.equal(liveOnShelf(ended()), false)

  // The real boolean wins over a stale state word, and a missing boolean falls back to the word.
  assert.equal(liveRunning(live({ live: { running: false, state: 'running' } })), false)
  assert.equal(liveRunning(live({ live: { running: undefined, state: 'running' } })), true)
  assert.equal(liveAttention(live({ live: { attention: true } })), true)
  assert.equal(liveTrigger(stopped()), 'decision')
  assert.equal(liveTrigger(live()), 'asked')
  assert.equal(liveRawState(live()), 'running')
  assert.equal(liveStateKey(live({ live: { running: false, state: 'unknown', attention: true }, trigger: 'decision' })), 'stopped')

  // The run id comes from the record's own fields, never from an invented value.
  assert.equal(liveRunId(live()), SESSION)
  assert.equal(liveRunId({ id: 'live:own-id', run_id: '', links: [], live: {} }), 'own-id')
  assert.equal(liveRunId({ links: [{ kind: 'run', id: 'linked-run' }] }), 'linked-run')
  assert.equal(liveRunId({ id: 'live:from-live', links: [], live: { sessionId: 'from-live' } }), 'from-live')
  assert.equal(liveRunId({}), '')

  // The title falls back to the artifact title, then to the kind word, never to a made-up session name.
  assert.equal(liveView(live({ title: 'Artifact title', live: { title: '' } })).title, 'Artifact title')
  assert.equal(liveView(live({ title: '', live: { title: '' } })).title, 'Live work')

  // Steps keep the host's real status words: completed, in progress, failed and the rest.
  const steps = liveSteps(live({
    live: {
      steps: [
        { text: 'Read the CV', status: 'completed' },
        { text: 'Fix the summary', status: 'in_progress' },
        { text: 'Ask about gaps', status: 'failed' },
        { text: 'Check the dates', status: 'pending' },
        { text: '   ' },
        'A plain step',
      ],
    },
  }))
  assert.deepEqual(steps.map((step) => [step.label, step.state]), [
    ['Read the CV', 'done'], ['Fix the summary', 'running'], ['Ask about gaps', 'failed'], ['Check the dates', 'todo'], ['A plain step', 'todo'],
  ])
  const many = liveSteps(live({ live: { steps: Array.from({ length: 15 }, (_, i) => ({ text: `Step ${i + 1}`, status: 'pending' })) } }))
  assert.equal(many.length, 12, 'the sheet shows at most twelve real steps')
  assert.equal(liveCurrent(live()), 'Reading the CV')
  assert.equal(liveCurrent(ended()), '')
})

test('3E live shelf: only running or decision-attention records render; an ended asked run leaves no ghost', () => {
  assert.equal(liveNeedsShelf(live()), true)
  assert.equal(liveNeedsShelf(stopped()), true)
  assert.equal(liveNeedsShelf(ended()), false)
  assert.equal(liveNeedsShelf(ended({ active: true })), false, 'an ended asked run with a stale active flag still draws no card')
  assert.equal(liveNeedsShelf(live({ trigger: 'decision', live: { running: false, state: 'stopped', attention: false } })), false, 'a decision record needs attention to render')
  assert.equal(liveNeedsShelf(live({ active: false })), false, 'an inactive running record is not drawn')

  const records = [
    live(),
    stopped({ id: 'live:dep', run_id: 'dep', live: { sessionId: 'dep', title: 'Run that stopped' } }),
    ended(),
    live({ id: 'stale-asked', active: true, live: { running: false, state: 'done', attention: false } }),
    live({ id: 'decision-not-due', trigger: 'decision', live: { running: false, state: 'stopped', attention: false } }),
    live({ id: 'ambient-track', trigger: 'asked', live: { running: false, state: 'done', attention: false } }),
  ]
  assert.deepEqual(shelfArtifacts(records, LIVE_RENDERERS).map((a) => a.id), [`live:${SESSION}`, 'live:dep'])
  assert.deepEqual(shelfArtifacts([ended()], LIVE_RENDERERS), [], 'a finished asked run leaves the shelf with no ghost')

  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ LiveShelfCard, LiveArtifactSheet, liveArtifactTitle \} from '\.\/v3\/LiveArtifact\.jsx'/)
  assert.match(host, /live: \{ Card: LiveShelfCard, Sheet: LiveArtifactSheet \}/)
  assert.match(host, /record\.kind === 'live' \? liveArtifactTitle\(record\) \|\| baseTitle/)
  assert.match(host, /const visible = shelfArtifacts\(state\.artifacts, ARTIFACT_RENDERERS\)/)
  assert.match(host, /import \{ artifactLabelOf, liveNeedsShelf, recentTrace, shelfArtifacts, watchNeedsShelf \} from '\.\/artifact-format\.js'/)
  assert.match(host, /const ghost = Boolean\(record\) && \(\(record\.kind === 'live' && !liveNeedsShelf\(record\)\) \|\| \(record\.kind === 'watch' && !watchNeedsShelf\(record\)\)\)/, 'an inactive live or watch record never draws a ghost sheet')
  assert.match(host, /if \(ghost && state\.openId\) closeArtifact\(\)/)
  assert.match(host, /if \(ghost\) return null/)
  assert.ok(!host.includes('start: {'), 'Start stays the empty-conversation card, not a shelf card')
  assert.ok(!host.includes('question: {'), 'questions own the composer, not the shelf')
  assert.ok(!host.includes("job: { Card") && !host.includes("pack: { Card"), 'one-off job and pack cards never reach the shelf')

  const card = src('v3/LiveArtifact.jsx')
  assert.match(card, /if \(!artifact\?\.id \|\| !liveOnShelf\(artifact\)\) return null/, 'an ended asked run draws no ghost shelf card')
  assert.match(card, /export function LiveShelfCard/)
  assert.match(card, /export function LiveArtifactSheet/)
  assert.match(card, /export function liveArtifactTitle/)
  for (const needed of [
    'data-hj-artifact-card={artifact.id}', 'aria-label={view.title}', 'CardHead', 'useFold',
    '<span>Live work</span>', 'view.statusLabel', 'view.line', 'view.meta', 'titleHint="Open the live work"',
  ]) assert.ok(card.includes(needed), `LiveShelfCard carries ${needed}`)
  assert.ok(!card.includes('useSessions') && !card.includes('sessionRows'), 'the window does not invent a live card from the session list')
  assert.ok(!card.includes('kind: \'live\''), 'the live component never creates a live record')
  assert.ok(!emDash.test(card), 'no em dash in LiveArtifact.jsx')
})

test('3E live controls: Stop and Retry are drawn only when the injected run functions can be called', () => {
  const stop = () => Promise.resolve()
  const resume = () => Promise.resolve()
  assert.deepEqual(liveControls(live(), { runStop: stop }), { canStop: true, canRetry: false, canOpen: true })
  assert.deepEqual(liveControls(live(), { runResume: resume }), { canStop: false, canRetry: false, canOpen: true })
  assert.deepEqual(liveControls(live(), {}), { canStop: false, canRetry: false, canOpen: true }, 'no injected function means no Stop or Retry button')
  assert.deepEqual(liveControls(live(), { runStop: 'nope', runResume: 7 }), { canStop: false, canRetry: false, canOpen: true })

  assert.deepEqual(liveControls(stopped(), { runResume: resume }), { canStop: false, canRetry: true, canOpen: true })
  assert.deepEqual(liveControls(stopped(), { runStop: stop }), { canStop: false, canRetry: false, canOpen: true })
  assert.deepEqual(liveControls(stopped(), {}), { canStop: false, canRetry: false, canOpen: true })
  assert.deepEqual(liveControls(stopped(), { runResume: 'nope' }), { canStop: false, canRetry: false, canOpen: true })

  const noRun = live({ id: 'live:', run_id: '', links: [], live: { sessionId: '' } })
  assert.deepEqual(liveControls(noRun, { runStop: stop, runResume: resume }), { canStop: false, canRetry: false, canOpen: false }, 'no real run id means no control and no Open')

  const sheet = src('v3/LiveArtifact.jsx')
  for (const needed of [
    "import { liveControls, liveOnShelf, liveView } from './live-artifact.js'",
    "import { markRunStopped, openDeskRun } from './store.js'",
    'const controls = liveControls(artifact, { runStop, runResume })',
    'await runStop(view.runId)', 'await runResume(view.runId)', 'openDeskRun(view.runId)',
    'controls.canStop', 'controls.canRetry', 'controls.canOpen',
    'markRunStopped(view.runId, true)', 'markRunStopped(view.runId, false)',
    'Stopping…', 'Retrying…', 'Open in Under the desk', 'role="alert"', 'refreshArtifacts()',
    "if (!artifact?.id || artifact.kind !== 'live' || !liveOnShelf(artifact)) return null",
    'data-hj-artifact-sheet={artifact.id}', 'data-hj-live-state={view.stateKey}',
    'These controls act on the real run. Retry starts it again from where it stopped.',
  ]) assert.ok(sheet.includes(needed), `LiveArtifact.jsx carries ${needed}`)
  assert.match(sheet, /if \(busy \|\| !controls\.canStop\) return/)
  assert.match(sheet, /if \(busy \|\| !controls\.canRetry\) return/)
  assert.match(sheet, /undo: typeof runResume === 'function'[\s\S]*?await runResume\(view\.runId\)/, 'Undo resumes the real run')
  assert.match(sheet, /await refreshArtifacts\(\)/, 'Stop and Retry refresh the artifact read')
  assert.ok(!sheet.includes('setInterval'), 'no polling timer in the live sheet')
  assert.ok(!sheet.includes('owner_approved') && !sheet.includes('approval_token'), 'no approval flag is forged')
  assert.ok(!/running:\s*true/.test(sheet), 'no running state is invented in the window')
  assert.ok(!sheet.includes('kind: \'live\''), 'the live sheet never creates a live record')
  assert.ok(!emDash.test(sheet), 'no em dash in LiveArtifact.jsx')

  const entry = src('entry.jsx')
  assert.match(entry, /name: 'shell\.overlay', id: 'hj-artifact-sheet', order: 20, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, ArtifactSheet\)/, 'the sheet receives the real run controls')
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-artifacts', order: 25, locale: NS,\s*inject: \(\) => \(\{ runStop, runResume \}\),\s*\}, ArtifactShelf\)/, 'the shelf receives the real run controls')
  assert.match(entry, /const runStop = async \(sessionId\)/)
  assert.match(entry, /const runResume = async \(sessionId\)/)

  const host = src('artifact-host.jsx')
  assert.match(host, /runStop = null, runResume = null/)
  assert.match(host, /<Card key=\{artifact\.id\} artifact=\{artifact\} onOpen=\{\(\) => openArtifact\(artifact\.id\)\} runStop=\{runStop\} runResume=\{runResume\} \/>/)
  assert.match(host, /<Sheet artifact=\{record\} onClose=\{closeArtifact\} runStop=\{runStop\} runResume=\{runResume\} \/>/)
  assert.match(host, /export function ArtifactShelf\(\{ useSession, useSessions, useWorkspaces, useSessionStatus, sessionId: seat = null, runStop = null, runResume = null \} = \{\}\)/)
  assert.match(host, /export function ArtifactSheet\(\{ usePanelInfo, runStop = null, runResume = null \} = \{\}\)/)

  const css = src('v3/live-artifact.css')
  for (const needed of [
    '.hja-live-card-body', '.hja-live-sheet', '.hja-live-state', '.hja-live-steps', '.hja-live-current', '.hja-live-acts',
    '.hja-live-stop', '.hja-live-retry', '.hja-live-open', '.hja-live-error', '.hja-live-note',
    'prefers-reduced-motion: reduce', 'var(--card)', 'var(--ink)', 'var(--action)',
  ]) assert.ok(css.includes(needed), `live-artifact.css carries ${needed}`)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'live-artifact.css uses tokens, not literal colours')
  assert.ok(!css.includes('!important'), 'no !important in live-artifact.css')
  assert.ok(!emDash.test(css), 'no em dash in live-artifact.css')

  const pure = src('v3/live-artifact.js')
  assert.ok(!/\bfetch\s*\(|localStorage|setInterval|from ['"]react|jsx-runtime|#[0-9a-fA-F]{3,8}/.test(pure), 'live-artifact.js is pure shaping with no fetch, timer or colour')
  assert.ok(!emDash.test(pure), 'no em dash in live-artifact.js')
})

test('3E watch: the real schedule, next look, last look and failure state shape the card and the sheet', () => {
  const retry = watchView(watch())
  assert.equal(retry.title, 'Watch needs a look')
  assert.equal(retry.control, 'retry')
  assert.equal(retry.paused, false)
  assert.equal(retry.statusLabel, 'Needs a look')
  assert.equal(retry.scheduleOn, true)
  assert.deepEqual(retry.times, ['08:00', '20:00'])
  assert.equal(retry.zone, 'Europe/London')
  assert.equal(retry.timesLine, 'Looks at 08:00 and 20:00 (Europe/London)')
  assert.equal(retry.next, '20:00')
  assert.equal(retry.last, '08:00')
  assert.equal(retry.lastOk, false)
  assert.equal(retry.found, 3)
  assert.equal(retry.line, 'The last look did not finish.')
  assert.equal(retry.say, 'The last look did not finish, so the watch needs a look. Open it to see what happened or run it again.')
  assert.equal(retry.meta, 'Last look 08:00 · Next look 20:00 · Looks at 08:00 and 20:00 (Europe/London)')
  assert.deepEqual(retry.facts, [
    { key: 'schedule', label: 'Schedule', value: 'On. Looks at 08:00 and 20:00 (Europe/London).' },
    { key: 'next', label: 'Next look', value: '20:00' },
    { key: 'last', label: 'Last look', value: '08:00, did not finish.' },
    { key: 'found', label: 'Found last look', value: '3 new roles.' },
  ])
  assert.deepEqual(retry.toggle, { action: 'pause', on: true, next: false, label: 'Pause schedule', busyLabel: 'Pausing…' })

  // A paused schedule wins over a failed look: Resume schedule is the real control, and a next look waits for it.
  const pausedView = watchView(watch({
    title: 'Watch paused', control: 'resume',
    snapshot: {
      schedule: false, paused: true, hours: [8, 20], times: ['08:00', '20:00'], zone: 'Europe/London',
      next_run: '2027-01-02T20:00:00.000Z', next_run_when: '20:00', last_run: '2027-01-02T08:00:00.000Z',
      last_run_when: '08:00', last_day: '2027-01-02', last_ok: false, last_found: 0,
      schedule_state: { last_ok: false },
    },
  }))
  assert.equal(pausedView.paused, true)
  assert.equal(pausedView.control, 'resume')
  assert.equal(pausedView.statusLabel, 'Paused')
  assert.equal(pausedView.scheduleOn, false)
  assert.equal(pausedView.line, 'Scheduled looks are off.')
  assert.equal(pausedView.say, 'Scheduled looks are off. Resume the schedule when you want them to run again.')
  assert.equal(pausedView.meta, 'Looks at 08:00 and 20:00 (Europe/London) · Last look 08:00 · Next 20:00 when on')
  assert.equal(pausedView.facts.find((row) => row.key === 'schedule').value, 'Off. Looks at 08:00 and 20:00 (Europe/London).')
  assert.equal(pausedView.facts.find((row) => row.key === 'next').value, '20:00, once the schedule is back on')
  assert.equal(pausedView.facts.find((row) => row.key === 'last').value, '08:00, did not finish.')
  assert.equal(pausedView.facts.find((row) => row.key === 'found').value, '0 new roles.')
  assert.deepEqual(pausedView.toggle, { action: 'resume', on: false, next: true, label: 'Resume schedule', busyLabel: 'Resuming…' })

  // With no failure, a paused watch says only what the host holds: no failure word is added.
  const calm = watchView(watch({
    title: 'Watch paused', control: 'resume',
    snapshot: { schedule: false, paused: true, times: ['08:00', '20:00'], zone: 'Europe/London', last_run_when: '08:00', last_ok: true, last_found: 0 },
  }))
  assert.equal(calm.facts.find((row) => row.key === 'last').value, '08:00')
  assert.equal(calm.facts.find((row) => row.key === 'found').value, '0 new roles.')
  assert.equal(calm.facts.some((row) => /did not finish/.test(row.value)), false)

  // A watch with no look, no times and no zone is honest about what is missing.
  const bare = watchView(watch({ title: 'Watch paused', control: 'resume', snapshot: { schedule: false, paused: true, last_ok: null } }))
  assert.equal(bare.timesLine, '')
  assert.equal(bare.next, '')
  assert.equal(bare.last, '')
  assert.equal(bare.facts.find((row) => row.key === 'next').value, 'No next look while the schedule is off.')
  assert.equal(bare.facts.find((row) => row.key === 'last').value, 'Not looked yet.')
  assert.equal(bare.facts.some((row) => row.key === 'found'), false)

  // Fallbacks when the control is absent: the real schedule setting and last_ok decide, and neither wins an unknown.
  assert.equal(watchControl({ title: 'Watch paused', snapshot: { schedule: false } }), 'resume')
  assert.equal(watchControl({ title: 'Watch needs a look', snapshot: { schedule: true, last_ok: false } }), 'retry')
  assert.equal(watchControl({ title: 'Watch', snapshot: { schedule: true, last_ok: true } }), '')
  assert.equal(watchControl({ title: 'Watch', snapshot: {} }), '')
  assert.equal(watchOn({ control: 'resume', snapshot: { schedule: false, paused: true } }), false)
  assert.equal(watchOn({ control: 'retry', snapshot: { schedule: true, paused: false } }), true)
  assert.equal(watchToggle({ title: 'Watch', snapshot: { schedule: true, last_ok: true } }), null, 'no control when the host asks for none')
  assert.equal(watchSnapshot(null).schedule, undefined)

  // The host sends both real look times and ISO stamps; the friendly time wins, and an ISO stamp reads as a short date.
  assert.deepEqual(watchHours(watch()), ['08:00', '20:00'])
  assert.deepEqual(watchHours({ snapshot: { hours: [8, 20] } }), ['08:00', '20:00'])
  assert.deepEqual(watchHours({ snapshot: {} }), [])
  assert.equal(watchWhenWords('08:00'), '08:00')
  assert.match(watchWhenWords('2027-01-02T12:00:00.000Z'), /^\d{1,2} [A-Z][a-z]{2} \d{2}:\d{2}$/)
  assert.equal(watchWhenWords(null), '')
  assert.equal(watchWhenWords(''), '')

  // The host sends no error field, so the window never invents an error string for the watch.
  for (const file of ['v3/watch-artifact.js', 'v3/WatchArtifact.jsx']) {
    const text = src(file)
    for (const forbidden of ['last_error', 'last_failure', 'What went wrong', 'could not read any job board']) {
      assert.ok(!text.includes(forbidden), `${file} does not invent ${forbidden}`)
    }
    assert.ok(!emDash.test(text), `no em dash in ${file}`)
  }
  assert.ok(!/\bfetch\s*\(|localStorage|setInterval|from ['"]react|jsx-runtime|#[0-9a-fA-F]{3,8}/.test(src('v3/watch-artifact.js')), 'watch-artifact.js is pure shaping with no fetch, timer or colour')
})

test('3E watch shelf: only an active watch with a real control renders; a fine watch leaves no ghost', () => {
  assert.equal(watchNeedsShelf(watch()), true)
  assert.equal(watchNeedsShelf(watch({ control: 'resume', title: 'Watch paused' })), true)
  assert.equal(watchNeedsShelf(watch({ active: false })), false)
  assert.equal(watchNeedsShelf(watch({ control: '' })), false, 'no real control means no shelf card')
  assert.equal(watchNeedsShelf(watch({ control: 'pause' })), false)
  assert.equal(watchOnShelf(watch()), true)
  assert.equal(watchOnShelf(watch({ active: false })), false)

  assert.deepEqual(shelfArtifacts([watch()], WATCH_RENDERERS).map((a) => a.id), ['watch:active'])
  assert.deepEqual(shelfArtifacts([watch({ active: false })], WATCH_RENDERERS), [], 'an inactive watch is never a shelf ghost')
  assert.deepEqual(shelfArtifacts([], WATCH_RENDERERS), [], 'when the host stops returning the watch the shelf is empty')
  assert.deepEqual(shelfArtifacts([watch({ control: '' })], WATCH_RENDERERS), [])

  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ WatchShelfCard, WatchArtifactSheet, watchArtifactTitle \} from '\.\/v3\/WatchArtifact\.jsx'/)
  assert.match(host, /watch: \{ Card: WatchShelfCard, Sheet: WatchArtifactSheet \}/)
  assert.match(host, /record\.kind === 'watch' \? watchArtifactTitle\(record\) \|\| baseTitle/)
  assert.match(host, /const shown = Boolean\(record\) && \(record\.active === true \|\| record\.kind === 'draft'\)/, 'a gone or inactive watch closes its sheet')
  assert.match(host, /if \(record && record\.active !== true\) \{ closeArtifact\(\); return \}/, 'an inactive record closes the sheet')

  const card = src('v3/WatchArtifact.jsx')
  assert.match(card, /if \(!artifact\?\.id \|\| !watchOnShelf\(artifact\)\) return null/, 'a watch that is no longer active draws no ghost shelf card')
  assert.match(card, /export function WatchShelfCard/)
  assert.match(card, /export function WatchArtifactSheet/)
  assert.match(card, /export function watchArtifactTitle/)
  for (const needed of [
    'data-hj-artifact-card={artifact.id}', 'aria-label={view.title}', 'CardHead', 'useFold',
    '<span>Watch</span>', 'view.statusLabel', 'view.line', 'view.meta', 'titleHint="Open the watch"',
  ]) assert.ok(card.includes(needed), `WatchShelfCard carries ${needed}`)
  assert.ok(!card.includes("kind: 'watch'"), 'the watch component never creates a watch record')
  assert.ok(!emDash.test(card), 'no em dash in WatchArtifact.jsx')
})

test('3E watch controls: Pause or Resume schedule uses the real Settings route; Open watch opens the real tower', () => {
  const sheet = src('v3/WatchArtifact.jsx')
  for (const needed of [
    "import { settingsOwner } from '../live.js'",
    "import { openWatch, reloadV3 } from './store.js'",
    "import { refreshArtifacts } from '../artifact-store.js'",
    "import { watchOnShelf, watchView } from './watch-artifact.js'",
    'const toggle = view.toggle',
    'await settingsOwner({ watch: { schedule: next } })',
    "reloadV3(['settings', 'watch'])",
    'refreshArtifacts()',
    'const openTheWatch = () => {',
    'openWatch()',
    'showUndo({',
    'await settingsOwner({ watch: { schedule: !next } })',
    'disabled={busy !== null}',
    'busy === toggle.action ? toggle.busyLabel : toggle.label',
    'Open watch', 'role="alert"',
    "if (!artifact?.id || artifact.kind !== 'watch' || !watchOnShelf(artifact)) return null",
    'data-hj-artifact-sheet={artifact.id}', 'data-hj-watch-control={view.control}',
    'The schedule is the real watch setting. Open watch opens the watch tower and its last look.',
  ]) assert.ok(sheet.includes(needed), `WatchArtifact.jsx carries ${needed}`)
  assert.match(sheet, /if \(busy \|\| !toggle \|\| typeof next !== 'boolean'\) return/)
  assert.match(sheet, /onClose\?\.\(\)[\s\S]*?reloadV3\(\['watch'\]\)\.catch\(\(\) => \{\}\)[\s\S]*?openWatch\(\)/, 'Open watch refreshes the real watch read and opens the tower')
  assert.match(sheet, /className=\{`hja-watch-schedule\$\{view\.control === 'resume' \? ' is-primary' : ''\}`\}/)
  assert.match(sheet, /className=\{`hja-watch-open\$\{view\.control === 'retry' \? ' is-primary' : ''\}`\}/)
  assert.ok(!sheet.includes('type="checkbox"') && !sheet.includes('role="switch"'), 'no fake switch: the schedule control is the real Settings action')
  assert.ok(!sheet.includes('setInterval'), 'no polling timer in the watch sheet')
  assert.ok(!sheet.includes('iframe'), 'no iframe')
  assert.ok(!/schedule:\s*(?:true|false)/.test(sheet), 'the sheet never invents the saved schedule value')
  assert.ok(!sheet.includes("kind: 'watch'"), 'the watch sheet never creates a watch record')
  assert.ok(!emDash.test(sheet), 'no em dash in WatchArtifact.jsx')

  // The store's real openWatch action needs a listener on the conversation as well as in a page frame.
  const header = src('HaxHeader.jsx')
  assert.match(header, /import \{ WatchSheet \} from '\.\/v3\/WatchSheet\.jsx'/)
  assert.match(header, /const openWatchSheet = \(\) => \{ setWatchOpen\(true\); reloadV3\(\['watch'\]\)\.catch\(\(\) => \{\}\) \}/)
  assert.match(header, /globalThis\.addEventListener\?\.\('haxjobs:open-watch', openWatchSheet\)/)
  assert.match(header, /globalThis\.removeEventListener\?\.\('haxjobs:open-watch', openWatchSheet\)/)
  assert.match(header, /\{watchOpen \? <WatchSheet onClose=\{\(\) => setWatchOpen\(false\)\} \/> : null\}/)
  assert.match(src('v3/store.js'), /globalThis\.dispatchEvent\?\.\(new CustomEvent\('haxjobs:open-watch'\)\)/)
  assert.match(src('v3/WatchSheet.jsx'), /const w = state\.data\.watch/, 'Open watch opens the real watch tower sheet')

  const css = src('v3/watch-artifact.css')
  for (const needed of [
    '.hja-watch-card-body', '.hja-watch-sheet', '.hja-watch-state', '.hja-watch-facts', '.hja-watch-acts',
    '.hja-watch-schedule', '.hja-watch-open', '.is-primary', '.hja-watch-error', '.hja-watch-note',
    'prefers-reduced-motion: reduce', 'var(--card)', 'var(--ink)', 'var(--action)', 'var(--amber)',
  ]) assert.ok(css.includes(needed), `watch-artifact.css carries ${needed}`)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'watch-artifact.css uses tokens, not literal colours')
  assert.ok(!css.includes('!important'), 'no !important in watch-artifact.css')
  assert.ok(!emDash.test(css), 'no em dash in watch-artifact.css')
})

test('3E files stay plain: no em dashes and tokens only in the new card styles', () => {
  for (const file of [
    'artifact-host.jsx', 'artifact-format.js', 'entry.jsx', 'HaxHeader.jsx', 'run.js',
    'v3/live-artifact.js', 'v3/LiveArtifact.jsx', 'v3/live-artifact.css',
    'v3/watch-artifact.js', 'v3/WatchArtifact.jsx', 'v3/watch-artifact.css',
  ]) assert.ok(!emDash.test(src(file)), `${file} has no em dash`)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src('v3/live-artifact.css')), 'live card styles use tokens')
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(src('v3/watch-artifact.css')), 'watch card styles use tokens')
})
