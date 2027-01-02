import React, { useEffect, useState } from 'react'
import { roles } from './data.js'
import { appStore, useApp } from './store.js'
import { schemeOf } from './look.js'
import {
  toolSay,
  toolArgs,
  toolArgsRaw,
  toolResultText,
  toolState,
  receiptTurnWrites,
  runHeaderModel,
  roleTitle,
  oneOffArtifactCard,
  artifactRefused,
  askRefused,
  hiddenToolRow,
} from './run.js'
import { refreshArtifacts } from './artifact-store.js'
import { changeRows } from './changes.js'
import { ChangeList } from './Changes.jsx'
import { ChatJob } from './v3/ChatJob.jsx'

// Plan 032 H2: a run you can read, in three layers over DSH's own conversation view: the run header in the session
// header, tool rows in the person's words with the raw call one fold below, and the run receipt under the run's last
// turn. Styles live in run.css, loaded once by the conversation header (Place.jsx). No DOM is made here and no colour
// is written in JS: the components only mark up data and let DSH's tokens and the one urgent pair do the rest.

const RAW_MAX = 4000
const RESULT_MAX = 4000
const FAIL_MAX = 90

const STATUS_FALLBACK = {
  running: 'Running',
  waiting: 'Waiting on you',
  done: 'Done',
  stopped: 'Stopped',
}

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/** Clip a long block of text with one ellipsis, for the fold and the failure line. */
function clip(text, max = RAW_MAX) {
  const value = typeof text === 'string' ? text : (text == null ? '' : String(text))
  if (value.length <= max) return value
  return `${value.slice(0, Math.max(0, max - 1))}…`
}

/** The first non-empty line of a tool result, clipped, for the collapsed failure state. */
function firstLine(text, max = FAIL_MAX) {
  const value = typeof text === 'string' ? text : (text == null ? '' : String(text))
  const line = value.split('\n').map((part) => part.trim()).find(Boolean) ?? ''
  return clip(line, max)
}

/** The app's roles read, subscribed so job labels fill in when the read arrives. */
function useRoles() {
  useApp()
  useEffect(() => { Promise.resolve(appStore.ensure()).catch(() => {}) }, [])
  return roles
}

/** The role object a task names, matched by the projection's item (an app_id), or null. */
function roleOfTask(task, list) {
  const id = typeof task?.item === 'string' && task.item ? task.item : (typeof task?.app_id === 'string' ? task.app_id : '')
  if (!id || !Array.isArray(list)) return null
  return list.find((role) => role && role.app_id === id) ?? null
}

/** Whether DSH already draws a durable session title beside this header. */
function hasSessionTitle(summary) {
  return clean(summary?.title) !== ''
}

/**
 * The run header (`conversation.session.header.actions`, session scope, id 'hj-run'): status, job link and, while
 * running, Stop. It sits beside DSH's own session title and never repeats it; a session with no title shows the run's
 * plain name instead.
 */
export function RunHeader({ sessionId, useSessions, useSessionStatus, useProjection, useTheme, openJob, stopRun }) {
  const theme = schemeOf(useTheme)
  const summary = typeof useSessions === 'function'
    ? useSessions((s) => (s?.byId ? s.byId[sessionId] : undefined))
    : undefined
  const status = typeof useSessionStatus === 'function'
    ? useSessionStatus((s) => (s?.get ? s.get(sessionId) : s?.[sessionId]))
    : undefined
  const projectedTask = typeof useProjection === 'function' ? useProjection('haxjobs.task') : undefined
  const task = projectedTask ?? summary?.projectionValues?.['haxjobs.task']
  const appRoles = useRoles()
  const role = roleOfTask(task, appRoles)
  const model = runHeaderModel({ task, summary, status, role })
  const [stopping, setStopping] = useState(false)
  const [stopError, setStopError] = useState(null)

  // Reset the request state once the run is no longer running, or the session changes.
  useEffect(() => {
    if (model?.state === 'running' && model?.canStop !== false) return
    setStopping(false)
    setStopError(null)
  }, [sessionId, model?.state, model?.canStop])

  if (!model || model.show !== true) return null

  const statusWord = clean(model.statusLabel) || STATUS_FALLBACK[model.state] || 'Running'
  const showName = !hasSessionTitle(summary) && clean(model.name) !== ''
  const label = `${clean(model.name) || 'Run'}: ${statusWord}`

  const onStop = async () => {
    if (stopping) return
    if (typeof stopRun !== 'function') {
      setStopError('Could not stop this run. Try again.')
      return
    }
    setStopping(true)
    setStopError(null)
    try {
      const result = await stopRun()
      // A remote refusal resolves with { ok: false } rather than throwing; treat it as a failed stop.
      if (result && typeof result === 'object' && result.ok === false) {
        const why = result.error && typeof result.error === 'object' ? result.error.message : ''
        throw new Error(typeof why === 'string' && why ? why : 'the run did not stop')
      }
    } catch (error) {
      console.warn('haxjobs: could not stop this run', error)
      setStopError('Could not stop this run. Try again.')
      setStopping(false)
    }
  }

  return (
    <span className="hx-run-head" data-theme={theme} data-state={model.state} data-tone={model.tone || undefined} aria-label={label}>
      <span className="hx-run-status">
        <span className="hx-run-dot" aria-hidden="true" />
        <span className="hx-run-state">{statusWord}</span>
      </span>
      {showName ? <span className="hx-run-name">{model.name}</span> : null}
      {model.job ? (
        <button
          type="button"
          className="hx-run-job"
          title="Open the job"
          aria-label={`Open the job: ${model.job.label}`}
          onClick={() => { if (typeof openJob === 'function') openJob(model.job.app_id) }}
        >
          {model.job.label}
        </button>
      ) : null}
      {model.canStop ? (
        <button
          type="button"
          className="hx-run-stop"
          disabled={stopping}
          aria-busy={stopping ? 'true' : undefined}
          onClick={onStop}
        >
          {stopping ? 'Stopping…' : 'Stop'}
        </button>
      ) : null}
      {stopError ? <span className="hx-run-error" role="alert">{stopError}</span> : null}
    </span>
  )
}

/**
 * One tool call as a row in the person's words (`tool.call.toolview`, keyed by wire name for every hj and browser
 * tool). The raw call and its result sit one fold below; the row itself carries only the word line, a rehearsal tag,
 * and a useful state word.
 */
export function ToolRowView({ phase, block, toolName, callId, inspect, useDisclosure, useTheme }) {
  const theme = schemeOf(useTheme)
  const appRoles = useRoles()
  const args = toolArgs(block)
  const state = toolState(phase, block)
  const raw = toolArgsRaw(block)
  const out = toolResultText(block)
  const disclosure = typeof useDisclosure === 'function' ? useDisclosure() : { expanded: false, toggle: () => {} }
  const expanded = Boolean(disclosure?.expanded)
  const toggle = typeof disclosure?.toggle === 'function' ? disclosure.toggle : () => {}

  const stateKey = String(state ?? '').toLowerCase()
  const failed = stateKey === 'error' || stateKey === 'failed' || block?.isError === true
  const stopped = !failed && (stateKey === 'stopped' || stateKey === 'interrupted' || block?.error?.code === 'interrupted')
  const working = !failed && !stopped && (phase === 'preparing' || phase === 'start'
    || stateKey === 'running' || stateKey === 'preparing' || stateKey === 'working')
  const refused = toolName === 'artifact' ? artifactRefused(block, out) : toolName === 'ask' ? askRefused(block, out) : false
  const bad = failed || refused
  const words = toolSay(toolName, args, { roles: appRoles, active: working, failed: bad, stopped })
  const rowState = working
    ? ((phase === 'preparing' || stateKey === 'preparing') ? 'preparing' : 'running')
    : bad ? 'error' : stopped ? 'stopped' : 'ok'

  // Plan 059 slice 3D: a shown one-off job or pack sits where Hax's artifact call sits in the turn, stacks and folds
  // there. A failed or refused call keeps the ordinary tool row.
  const oneOff = oneOffArtifactCard(toolName, args, { failed, stopped, block, out })
  // Read the artifacts again as soon as an ask or artifact call settles, so its card in the turn appears at once.
  useEffect(() => {
    if (toolName !== 'ask' && toolName !== 'artifact') return
    if (working) return
    refreshArtifacts().catch(() => {})
  }, [toolName, working, stateKey, out])
  if (oneOff) {
    return (
      <div className="hx-tool hx-tool-card" data-theme={theme} data-state={rowState} data-tool={toolName || undefined} data-hj-oneoff={oneOff.kind}>
        <ChatJob id={args.id} kind={args.kind === 'pack' ? 'pack' : 'role'} />
      </div>
    )
  }
  // The card in the turn is the surface for a shown ask or artifact; only a refused call keeps its row.
  if (hiddenToolRow(toolName, { failed, stopped, refused, args, block, out })) return null

  const say = clean(words?.say)
    || clean(args?.app_id ? roleTitle(args.app_id) : '')
    || clean(String(toolName ?? '').replace(/^mcp__(?:hj|browser)__/, '').replace(/[_-]+/g, ' '))
    || 'Did a step'
  const rehearsal = args?.dry_run === true || args?.dryRun === true
  const errorLine = firstLine(out) || firstLine(block?.error?.message) || clean(block?.error?.code) || 'failed'
  const stateText = working
    ? (words?.present ? '' : 'Working')
    : bad ? (words?.present ? errorLine : `Couldn't finish: ${errorLine}`)
      : stopped ? 'Stopped' : ''

  const rawText = typeof raw === 'string' ? raw : (raw && typeof raw === 'object' ? JSON.stringify(raw, null, 2) : '')
  const outText = typeof out === 'string' ? out : (out && typeof out === 'object' ? JSON.stringify(out, null, 2) : '')

  return (
    <div className="hx-tool" data-theme={theme} data-state={rowState} data-tool={toolName || undefined} data-write={words?.write ? 'true' : undefined}>
      <button type="button" className="hx-tool-row" aria-expanded={expanded} onClick={toggle}>
        <span className="hx-tool-lead" aria-hidden="true"><span className="hx-tool-dot" /></span>
        <span className="hx-tool-say">{say}</span>
        {rehearsal ? <span className="hx-tool-tag" title="A rehearsal: nothing changed">Rehearsal</span> : null}
        {stateText ? <span className="hx-tool-state">{stateText}</span> : null}
        <span className="hx-tool-chev" aria-hidden="true">›</span>
      </button>
      {expanded ? (
        <div className="hx-tool-body">
          {toolName === 'run_code' && clean(args?.description) ? (
            <div className="hx-tool-sec">
              <span className="hx-tool-label">Step</span>
              <p className="hx-tool-step">{clip(clean(args.description), 300)}</p>
            </div>
          ) : null}
          {rawText ? (
            <div className="hx-tool-sec">
              <span className="hx-tool-label">Call</span>
              <pre className="hx-tool-pre">{clip(rawText, RAW_MAX)}</pre>
            </div>
          ) : null}
          {outText ? (
            <div className="hx-tool-sec">
              <span className="hx-tool-label">Result</span>
              <pre className="hx-tool-pre">{clip(outText, RESULT_MAX)}</pre>
            </div>
          ) : null}
          {typeof inspect === 'function' ? (
            <button type="button" className="hx-tool-inspect" onClick={() => inspect()}>Open the full trace</button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

/**
 * The turn receipt (`conversation.chat.turnTail`, list, id 'hj-receipt', order 50): what changed in this turn. Each
 * turn's writes stay under that turn; they are never replayed under a later reply. Questions have one surface now,
 * the HaxJobs question card in the composer and its quiet history; this receipt no longer reads DSH's old
 * `userQuestions` projection or draws a second waiting line in the thread.
 */
export function Receipt({ turn, useProjection, useTheme }) {
  const appRoles = useRoles()
  const receipt = typeof useProjection === 'function' ? useProjection('haxjobs.receipt') : undefined

  const n = Number(turn?.turn ?? turn ?? 0)
  const turns = receipt?.turns && typeof receipt.turns === 'object' && !Array.isArray(receipt.turns) ? receipt.turns : {}
  const writes = receiptTurnWrites(turns, { turn: n })
  const rows = changeRows(writes, { roles: appRoles })
  if (rows.length === 0) return null

  return (
    <ChangeList rows={rows} />
  )
}
