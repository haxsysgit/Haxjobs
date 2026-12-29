// Your team (Plan 042, redrawn in Plan 047). The page answers three things in order: does anything need me, who is working
// on what, and what got done. The team and its story are in TeamLanes.jsx, the jobs in TeamBoard.jsx, the right-hand
// column in TeamDetails.jsx and the words in team-page.js; this file holds the page, the add and edit sheet and the actions.
// Every value comes from a read and every change goes through the owner's team route.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, getV3, loadV3, reloadV3, goPlace } from './store.js'
import { teamOwner } from '../live.js'
import { needsWaitingCount } from '../places.js'
import { showUndo } from './undo.js'
import { TeamLanes } from './TeamLanes.jsx'
import { TeamJobs, TeamOffers } from './TeamBoard.jsx'
import { TeamDetails } from './TeamDetails.jsx'
import { teamLine, teamRows } from './team-page.js'
import { calledName, sameWords } from '../agent-chats.js'
import { Bot } from '../Bot.jsx'
import { COLOUR_NAMES, TONES, agentLooks } from '../../../../../../hj/lib/agent-looks.mjs'
import { TONE_COLOURS } from '../bots.js'
import CSS_TEAM from './team.css'
import { dateFormat } from '../when.js'

const FIELD_LABELS = [['team_name', 'Short name'], ['tone', 'Colour'], ['name', 'What it looks after'], ['kinds', 'Jobs it gets'], ['words', 'Only jobs that mention'], ['area', 'Its work in a few words'], ['purpose', 'Purpose'], ['instructions', 'Instructions']]

const cleanText = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const cleanBlock = (value) => (typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : '')

function formatWhen(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  try { return dateFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(date) } catch { return '' }
}

// Plain words for a failed action. Route messages are stripped of their internal prefix and read like a sentence.
function plainReason(error, fallback = 'Try again when you can.') {
  const raw = String(error?.message ?? error ?? '').trim()
  if (!raw) return fallback
  let text = raw.replace(/^(?:agents|team record|team|settings)\s*:\s*/i, '').replace(/\s+/g, ' ')
  if (/failed to fetch|networkerror|load failed|network request/i.test(text)) return 'The app could not reach its data. Check the connection and try again.'
  if (/not valid json|cannot read|unexpected end|schema|enoent/i.test(text)) return 'The team files could not be read. Nothing has changed.'
  text = text.replace(/agents\.token_budget/g, 'Tokens per run').replace(/agents\.time_budget_min/g, 'Minutes per run').replace(/agents\.helpers/g, 'Helpers')
  text = text.replace(/\s+\(at most ([^)]+)\)$/i, ', up to $1').replace(/\s+\(at most\b.*$/i, '')
  if (!text) return fallback
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function actionError(error) {
  return `That did not finish. ${plainReason(error)}`
}


function listNames(values) {
  const list = values.map((value) => cleanText(value)).filter(Boolean)
  if (!list.length) return ''
  if (list.length === 1) return list[0]
  if (list.length === 2) return `${list[0]} and ${list[1]}`
  return `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
}

function actorWords(actor, agents) {
  const raw = String(actor ?? '')
  if (raw === 'person') return 'you'
  if (raw === 'hax') return 'Hax'
  if (raw.startsWith('agent:')) {
    const id = raw.slice(6)
    const found = (Array.isArray(agents) ? agents : []).find((agent) => agent.id === id)
    return found ? calledName(found) || 'an agent' : 'an agent'
  }
  return 'someone'
}

/** Where the jobs went when the team changed, as the app reported it. */
function jobsMoved(out, agents) {
  const jobs = Array.isArray(out?.jobs) ? out.jobs : []
  if (!jobs.length) return ''
  const to = [...new Set(jobs.map((j) => j.to))].map((id) => (id === 'hax' ? 'Hax' : calledName((out.team?.agents ?? agents).find((a) => a.id === id)) || 'another agent'))
  return ` ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} went to ${listNames(to)}.`
}

function acceptedNotice(kind) {
  if (kind === 'pause') return 'Agent paused. They stop taking work until you start them again.'
  if (kind === 'resume') return 'Agent started again.'
  if (kind === 'remove') return 'Agent removed.'
  if (kind === 'merge') return 'Agents merged. Notes and jobs moved.'
  if (kind === 'replace') return 'Agent replaced. Notes and jobs moved.'
  if (kind === 'edit') return 'Change accepted.'
  if (kind === 'add') return 'Agent added to your team.'
  if (kind === 'team') return 'Team accepted. The new agents are active.'
  return 'Change accepted.'
}

const BASIS = { person: 'You said', model: 'Your record', strategy: 'Your plan', job: 'A job found' }
/** What Hax looked at, in the person's words. */
const basisOf = (entry) => (Array.isArray(entry?.based_on) ? entry.based_on : []).map((b) => ({ from: BASIS[String(b.ref).split(':')[0]] ?? 'Hax saw', says: cleanText(b.says) }))

// One pure view for every proposal kind. Missing roster entries become plain words, never raw ids or blank names.
function proposalView(proposal, agents, kindName = (id) => id) {
  const roster = Array.isArray(agents) ? agents : []
  const byId = new Map(roster.map((agent) => [agent.id, agent]))
  const kind = cleanText(proposal?.kind)
  const entries = Array.isArray(proposal?.agents) ? proposal.agents.filter((entry) => entry && typeof entry === 'object') : []
  const nameFor = (id) => calledName(byId.get(id)) || 'an agent no longer on your team'
  const usable = (id) => Boolean(byId.get(id)) && byId.get(id).state !== 'removed'
  const newNameFor = (entry) => calledName(entry) || 'a new agent'
  const summary = cleanText(proposal?.summary)
  const when = formatWhen(proposal?.proposed_at)
  let title = 'Hax suggests a change'
  let acceptLabel = 'Accept change'
  let missingRoster = false
  const effects = []
  const cards = []
  const editRows = []
  const targets = []
  const merges = []
  const replaces = []

  if (kind === 'team') {
    title = 'Hax suggests a team'
    acceptLabel = 'Accept team'
    for (const entry of entries) {
      cards.push({ id: cleanText(entry.id), name: newNameFor(entry), role: cleanText(entry.name), area: cleanText(entry.area), purpose: cleanText(entry.purpose), instructions: cleanBlock(entry.instructions), reason: cleanText(entry.reason), changed: cleanText(entry.changed), kinds: (entry.kinds ?? []).map(kindName), words: entry.words ?? [], basis: basisOf(entry) })
    }
    if (cards.length) effects.push(cards.length > 1 ? 'They join your team as active agents.' : 'They join your team as an active agent.')
  } else if (kind === 'add') {
    for (const entry of entries) {
      cards.push({ id: cleanText(entry.id), name: newNameFor(entry), role: cleanText(entry.name), area: cleanText(entry.area), purpose: cleanText(entry.purpose), instructions: cleanBlock(entry.instructions), reason: cleanText(entry.reason), changed: cleanText(entry.changed), kinds: (entry.kinds ?? []).map(kindName), words: entry.words ?? [], basis: basisOf(entry) })
    }
    title = cards.length ? `Hax suggests adding ${listNames(cards.map((card) => card.name))}` : 'Hax suggests adding an agent'
    acceptLabel = 'Add to team'
    if (cards.length) effects.push(cards.length > 1 ? 'They join your team as active agents.' : 'They join your team as an active agent.')
  } else if (kind === 'edit') {
    missingRoster = entries.some((entry) => !usable(entry.id))
    for (const entry of entries) {
      const current = byId.get(entry.id) || null
      const changes = []
      for (const [field, label] of FIELD_LABELS) {
        if (Array.isArray(entry[field])) {
          const show = (list) => (field === 'kinds' ? (list ?? []).map(kindName) : list ?? []).join(', '), to = show(entry[field]), from = show(current?.[field])
          if (to !== from) changes.push({ label, from, to: to || 'any' })
        } else if (entry[field] !== undefined && typeof entry[field] === 'string') {
          const read = (v) => (field === 'instructions' ? cleanBlock(v) : field === 'tone' ? COLOUR_NAMES[v] ?? '' : cleanText(v))
          const to = read(entry[field]), from = current ? read(current[field]) : ''
          if (to && to !== from) changes.push({ label, from, to })
        }
      }
      editRows.push({ id: cleanText(entry.id), name: nameFor(entry.id), reason: cleanText(entry.reason), changes })
    }
    title = entries.length ? `Hax suggests a change to ${listNames(entries.map((entry) => nameFor(entry.id)))}` : 'Hax suggests a change to an agent'
    acceptLabel = 'Accept change'
  } else if (kind === 'pause' || kind === 'resume' || kind === 'remove') {
    missingRoster = entries.some((entry) => (kind === 'resume' ? !byId.get(entry.id) : !usable(entry.id)))
    for (const entry of entries) targets.push({ id: cleanText(entry.id), name: nameFor(entry.id), reason: cleanText(entry.reason) })
    const names = listNames(entries.map((entry) => nameFor(entry.id)))
    title = kind === 'resume' ? `Hax suggests starting ${names || 'an agent'} again` : kind === 'pause' ? `Hax suggests pausing ${names || 'an agent'}` : `Hax suggests removing ${names || 'an agent'}`
    acceptLabel = kind === 'resume' ? 'Start again' : kind === 'pause' ? 'Pause agent' : 'Remove agent'
    effects.push(kind === 'resume' ? 'They take new jobs again.' : kind === 'pause' ? 'They stay on your team and keep their jobs, but get no new ones until you start them again.' : 'They leave the team. Their open jobs go to an agent that takes that kind, or to Hax.')
  } else if (kind === 'merge') {
    missingRoster = entries.some((entry) => !usable(entry.id) || !usable(entry.into))
    for (const entry of entries) {
      const fromName = nameFor(entry.id)
      const intoName = nameFor(entry.into)
      merges.push({ id: cleanText(entry.id), into: cleanText(entry.into), fromName, intoName, reason: cleanText(entry.reason) })
      effects.push(entries.length > 1 ? `The notes and jobs of ${fromName} move to ${intoName}.` : `Their notes and jobs move to ${intoName}.`)
    }
    title = entries.length ? `Hax suggests merging ${listNames(merges.map((merge) => `${merge.fromName} into ${merge.intoName}`))}` : 'Hax suggests merging agents'
    acceptLabel = 'Merge agents'
  } else if (kind === 'replace') {
    missingRoster = entries.some((entry) => !usable(entry.id))
    for (const entry of entries) {
      const oldName = nameFor(entry.id)
      const next = {
        id: cleanText(entry.with?.id), team_name: cleanText(entry.with?.team_name), name: cleanText(entry.with?.name), area: cleanText(entry.with?.area),
        purpose: cleanText(entry.with?.purpose), instructions: cleanBlock(entry.with?.instructions), kinds: (entry.with?.kinds ?? []).map(kindName), words: entry.with?.words ?? [], basis: basisOf(entry.with),
      }
      replaces.push({ id: cleanText(entry.id), oldName, reason: cleanText(entry.reason), next })
      effects.push(entries.length > 1 ? `The notes and jobs of ${oldName} move to ${next.name || 'the new agent'}.` : `Their notes and jobs move to ${next.name || 'the new agent'}.`)
    }
    title = entries.length
      ? `Hax suggests replacing ${listNames(replaces.map((item) => `${item.oldName} with ${item.next.name || 'a new agent'}`))}`
      : 'Hax suggests replacing an agent'
    acceptLabel = 'Replace agent'
  }

  return { kind, title, summary, when, acceptLabel, missingRoster, effects, cards, editRows, targets, merges, replaces, entries }
}

function changeView(entry, agents) {
  const byId = new Map((Array.isArray(agents) ? agents : []).map((agent) => [agent.id, agent]))
  const nameOf = (id) => calledName(byId.get(id)) || 'an agent'
  const who = actorWords(entry?.who, agents)
  const when = formatWhen(entry?.at)
  const summary = cleanText(entry?.summary)
  const meta = [who ? `by ${who}` : '', when].filter(Boolean).join(' · ')
  let title = 'Updated the team'
  const action = entry?.action
  if (action === 'proposal_made') {
    const labels = { team: 'Proposed a team', add: 'Proposed adding an agent', edit: 'Proposed a change to an agent', pause: 'Proposed pausing an agent', resume: 'Proposed starting an agent again', remove: 'Proposed removing an agent', merge: 'Proposed merging agents', replace: 'Proposed replacing an agent' }
    title = labels[entry.kind] || 'Proposed a team change'
  } else if (action === 'proposal_accepted') title = summary ? `Accepted: ${summary}` : 'Accepted a proposal'
  else if (action === 'proposal_rejected') title = summary ? `Said not now: ${summary}` : 'Said not now to a proposal'
  else if (action === 'proposal_edited') title = summary ? `Edited a proposal: ${summary}` : 'Edited a proposal'
  else if (action === 'agent_added') title = `Added ${cleanText(entry.name) || nameOf(entry.agent_id)}`
  else if (action === 'agent_edited') title = `Edited ${nameOf(entry.agent_id)}`
  else if (action === 'agent_state') {
    const name = nameOf(entry.agent_id)
    if (entry.to === 'paused') title = `Paused ${name}`
    else if (entry.to === 'removed') title = `Removed ${name}`
    else if (entry.from === 'removed') title = `Brought back ${name}`
    else title = `Resumed ${name}`
  } else if (action === 'note_added') title = `Added a note for ${nameOf(entry.agent_id)}`
  else if (action === 'job_assigned') title = `Gave a job to ${nameOf(entry.agent_id)}`
  else if (action === 'job_released') title = `Released a job from ${nameOf(entry.agent_id)}`
  else if (action === 'agent_merged') title = `Merged ${nameOf(entry.agent_id)} into ${nameOf(entry.into)}`
  else if (action === 'agent_replaced') title = `Replaced ${nameOf(entry.agent_id)}`
  const why = cleanText(entry?.why)
  return { title, meta, why: why && why !== title ? why : '' }
}

/* ---------- Shared pieces ---------- */

function Disclosure({ id, label, summary = null, defaultOpen = false, forceOpen = false, className = '', children }) {
  const [open, setOpen] = useState(defaultOpen)
  useEffect(() => { if (forceOpen) setOpen(true) }, [forceOpen])
  const shown = open || forceOpen
  return (
    <div className={`team-disclosure${className ? ` ${className}` : ''}`}>
      <button type="button" className="team-disclosure-btn" aria-expanded={shown} aria-controls={id} onClick={() => { if (!forceOpen) setOpen((value) => !value) }}>
        <span>{label}</span>
        {summary ? <span className="team-disclosure-sum">{summary}</span> : null}
        <Icon name="chev" size={14} className={shown ? 'is-open' : ''} />
      </button>
      <div id={id} className="team-disclosure-body" hidden={!shown}>{children}</div>
    </div>
  )
}

function Reason({ text }) {
  if (!text) return null
  return (
    <p className="team-reason">
      <span className="team-reason-label">Why Hax suggests this</span>
      <span>{text}</span>
    </p>
  )
}

export function SheetPortal({ theme, themeId, over = false, children }) {
  if (typeof document === 'undefined') return null
  return createPortal(
    <div className={`hj3 team-portal${over ? ' is-over' : ''}`} data-theme={theme} data-hj-theme={themeId}>{children}</div>,
    document.body,
  )
}

// Keeps focus inside a dialog, closes on Escape, and returns focus to the trigger when the dialog unmounts.
function useModalFocus(dialogRef, getInitialFocus, onEscape, isBlocked) {
  const escapeRef = useRef(onEscape)
  escapeRef.current = onEscape
  const blockedRef = useRef(isBlocked)
  blockedRef.current = isBlocked
  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const previousFocus = document.activeElement
    let previousOverflow = ''
    try { previousOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden' } catch { /* no body */ }
    const focusTimer = setTimeout(() => {
      try {
        const target = (typeof getInitialFocus === 'function' ? getInitialFocus() : getInitialFocus?.current) || dialogRef.current
        target?.focus?.({ preventScroll: true })
      } catch { /* focus is optional */ }
    }, 30)
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        if (!blockedRef.current) escapeRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const root = dialogRef.current
      if (!root) return
      const items = [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((el) => !el.disabled && el.offsetParent !== null && el.getAttribute('aria-hidden') !== 'true')
      if (!items.length) { event.preventDefault(); root.focus?.(); return }
      const firstItem = items[0]
      const lastItem = items[items.length - 1]
      const active = document.activeElement
      if (!root.contains(active)) { event.preventDefault(); (event.shiftKey ? lastItem : firstItem).focus(); return }
      if (event.shiftKey) {
        if (active === firstItem || !items.includes(active)) { event.preventDefault(); lastItem.focus() }
      } else if (active === lastItem) {
        event.preventDefault(); firstItem.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      clearTimeout(focusTimer)
      document.removeEventListener('keydown', onKeyDown, true)
      try { document.body.style.overflow = previousOverflow } catch { /* ignore */ }
      if (previousFocus && typeof previousFocus.focus === 'function') {
        setTimeout(() => { try { previousFocus.focus({ preventScroll: true }) } catch { /* the trigger may be gone */ } }, 20)
      }
    }
  }, [])
}

/* ---------- Loading and read error ---------- */

function LoadingDesk() {
  return (
    <div className="team-skeleton" role="status" aria-live="polite" aria-busy="true">
      <p className="team-loading-note"><span className="team-loading-dot" aria-hidden="true" />Reading your team…</p>
      <div className="team-skel team-skel-lead" aria-hidden="true">
        <div className="team-skel-bar is-title" />
        <div className="team-skel-bar is-short" />
        <div className="team-skel-bar is-tiny" />
      </div>
      <div className="team-skel" aria-hidden="true">
        <div className="team-skel-bar is-title" />
        <div className="team-skel-bar is-short" />
        <div className="team-skel-bar is-tiny" />
      </div>
      <div className="team-skel" aria-hidden="true">
        <div className="team-skel-bar is-title" />
        <div className="team-skel-bar is-short" />
        <div className="team-skel-bar is-tiny" />
      </div>
    </div>
  )
}

function ReadErrorDesk({ onRetry, retrying }) {
  return (
    <div className="team-error-card" role="alert">
      <span className="team-error-mark" aria-hidden="true"><Icon name="guide" size={22} /></span>
      <h2>Your team could not be read.</h2>
      <p>Nothing has changed. Check the connection, then try again.</p>
      <div className="team-error-acts">
        <button type="button" className="btn primary" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>{retrying ? 'Reading your team…' : 'Try again'}</button>
      </div>
    </div>
  )
}

/* ---------- Proposals ---------- */

function Basis({ item }) {
  return (
    <>
      {item.kinds?.length ? <p className="team-gets"><b>Jobs it gets</b> {item.kinds.join(', ')}{item.words.length ? `, when they mention ${item.words.join(', ')}` : ''}</p> : null}
      {item.basis?.length ? <div className="team-basis"><b>What Hax looked at</b><ul>{item.basis.map((b, i) => <li key={i}><span>{b.from}</span> {b.says}</li>)}</ul></div> : null}
      {item.changed ? <p className="team-gets"><b>What has changed since you said no</b> {item.changed}</p> : null}
    </>
  )
}

function ProposalCard({ proposal, view, busy, error, onAccept, onReject, onAskHax, onDismissError }) {
  const acceptKey = `accept:${proposal.id}`
  const rejectKey = `reject:${proposal.id}`
  const accepting = busy === acceptKey
  const rejecting = busy === rejectKey
  const anyBusy = Boolean(busy)
  const titleId = `team-proposal-title-${proposal.id}`
  return (
    <article className="team-proposal" aria-labelledby={titleId}>
      <header className="team-proposal-head">
        <span className="team-proposal-mark" aria-hidden="true"><Mark size={18} /></span>
        <div className="team-proposal-headtext">
          <p className="team-proposal-kicker">From Hax{view.when ? ` · ${view.when}` : ''}</p>
          <h3 id={titleId}>{view.title}</h3>
        </div>
      </header>
      {view.summary && view.summary.toLowerCase() !== view.title.toLowerCase() ? <p className="team-proposal-summary">{view.summary}</p> : null}
      {view.cards.length || view.editRows.length || view.targets.length || view.merges.length || view.replaces.length || view.effects.length ? (
        <div className="team-proposal-body">
          {view.kind === 'team' || view.kind === 'add' ? view.cards.map((card, index) => (
            <div className="team-proposal-agent" key={`${card.id || 'agent'}-${index}`}>
              <div className="team-proposal-agent-head">
                <h4>{card.name}</h4>
                {card.role && !sameWords(card.role, card.name) ? <span className="team-meta-chip">{card.role}</span> : null}
                {card.area && card.area !== card.role ? <span className="team-meta-chip">{card.area}</span> : null}
              </div>
              {card.purpose ? <p className="team-proposal-agent-purpose">{card.purpose}</p> : null}
              <Basis item={card} />
              {card.instructions ? (
                <Disclosure id={`team-prop-work-${proposal.id}-${index}`} label="How this agent would work">
                  <p className="team-detail-text">{card.instructions}</p>
                </Disclosure>
              ) : null}
              {card.reason ? <Reason text={card.reason} /> : null}
            </div>
          )) : null}
          {view.kind === 'edit' ? view.editRows.map((row, index) => (
            <div className="team-proposal-change" key={`${row.id || 'change'}-${index}`}>
              <h4 className="team-proposal-change-head">Changes to {row.name}</h4>
              {row.changes.length ? row.changes.map((change, i) => (
                <div className="team-change" key={`${change.label}-${i}`}>
                  <span className="team-change-label">{change.label}</span>
                  <span className="team-change-values">
                    {change.from ? (<><span className="team-change-from">{change.from}</span><span className="team-change-word">to</span></>) : <span className="team-sr">New value: </span>}
                    <span className="team-change-to">{change.to}</span>
                  </span>
                </div>
              )) : <p className="team-detail-empty">This suggestion has no readable field changes. Ask Hax to rewrite it, or say Not now.</p>}
              {row.reason ? <Reason text={row.reason} /> : null}
            </div>
          )) : null}
          {['pause', 'resume', 'remove'].includes(view.kind) ? view.targets.map((target, index) => (
            <div className="team-proposal-target" key={`${target.id || 'target'}-${index}`}>
              <b>{target.name}</b>
              {target.reason ? <Reason text={target.reason} /> : null}
            </div>
          )) : null}
          {view.kind === 'merge' ? view.merges.map((merge, index) => (
            <div className="team-proposal-merge" key={`${merge.id || 'merge'}-${index}`}>
              <div className="team-proposal-merge-head"><b>{merge.fromName}</b><span>into</span><b>{merge.intoName}</b></div>
              {merge.reason ? <Reason text={merge.reason} /> : null}
            </div>
          )) : null}
          {view.kind === 'replace' ? view.replaces.map((item, index) => (
            <div className="team-proposal-replace" key={`${item.id || 'replace'}-${index}`}>
              <div className="team-proposal-replace-head"><span>Replace</span><b>{item.oldName}</b><span>with</span><b>{item.next.name || 'a new agent'}</b></div>
              {item.next.area ? <p className="team-proposal-replace-more">{item.next.area}</p> : null}
              {item.next.purpose ? <p>{item.next.purpose}</p> : null}
              <Basis item={item.next} />
              {item.next.instructions ? (
                <Disclosure id={`team-prop-rep-work-${proposal.id}-${index}`} label="How the new agent would work">
                  <p className="team-detail-text">{item.next.instructions}</p>
                </Disclosure>
              ) : null}
              {item.reason ? <Reason text={item.reason} /> : null}
            </div>
          )) : null}
          {view.effects.length ? (
            <ul className="team-proposal-effects">
              {view.effects.map((effect, index) => <li key={index} className="team-proposal-effect">{effect}</li>)}
            </ul>
          ) : null}
        </div>
      ) : null}
      {view.missingRoster ? <p className="team-proposal-stale">This proposal mentions an agent who is no longer on your team. Ask Hax to rewrite it, or choose Not now.</p> : null}
      {error ? (
        <div className="team-inline-error" role="alert">
          <span className="team-inline-error-msg">{error}</span>
          <button type="button" className="link" onClick={() => onDismissError(proposal.id)}>Dismiss</button>
        </div>
      ) : null}
      <div className="team-proposal-acts">
        <button type="button" className="btn primary" disabled={anyBusy} onClick={() => onAccept(proposal)} aria-busy={accepting || undefined}>{accepting ? 'Accepting…' : view.acceptLabel}</button>
        {view.missingRoster ? <button type="button" className="btn ghost" disabled={anyBusy} onClick={onAskHax}>Ask Hax to rewrite this</button> : null}
        <button type="button" className="btn quiet team-notnow" disabled={anyBusy} onClick={() => onReject(proposal)} aria-busy={rejecting || undefined}>{rejecting ? 'Saying not now…' : 'Not now'}</button>
      </div>
    </article>
  )
}

/* ---------- The edit sheet ---------- */

function initialDraft(agent) {
  const current = agent || {}
  return { id: cleanText(current.id), tone: cleanText(current.tone), team_name: cleanText(current.alias ?? current.team_name), name: cleanText(current.name), area: cleanText(current.area), purpose: cleanText(current.purpose), instructions: cleanBlock(current.instructions), kinds: [...(current.kinds ?? [])] }
}

function validateAgentValues(values, { agents = [], exceptIds = [] } = {}) {
  const errors = {}
  const called = cleanText(values?.team_name)
  if (called.length > 24) errors.team_name = 'Keep the short name to 24 characters or fewer.'
  else if (called.toLowerCase() === 'hax') errors.team_name = 'Hax is already called Hax. Choose another name.'
  else if (called && agents.some((agent) => agent.state !== 'removed' && !exceptIds.includes(agent.id) && calledName(agent).toLowerCase() === called.toLowerCase())) errors.team_name = `${called} is already on your team. Choose another name.`
  const name = cleanText(values?.name)
  if (!name) errors.name = 'Say what this agent looks after.'
  else if (name.length > 80) errors.name = 'Keep this to 80 characters or fewer.'
  else if (agents.some((agent) => !exceptIds.includes(agent.id) && cleanText(agent.name).toLowerCase() === name.toLowerCase())) errors.name = 'Another agent already looks after this. Say how this one is different.'

  if (Array.isArray(values?.kinds) && !values.kinds.length) errors.kinds = 'Choose at least one, or no job will reach this agent.'

  const area = cleanText(values?.area)
  if (!area) errors.area = 'Say which jobs belong to this agent.'
  else if (/[\r\n]/.test(String(values?.area ?? '').trim())) errors.area = 'Keep this on one line.'
  else if (area.length > 240) errors.area = 'Keep this to 240 characters or fewer.'

  const purpose = cleanText(values?.purpose)
  if (!purpose) errors.purpose = 'Say what this agent is for in one sentence.'
  else if (/[\r\n]/.test(String(values?.purpose ?? '').trim())) errors.purpose = 'Keep the purpose to one sentence with no line breaks.'
  else if (purpose.length > 240) errors.purpose = 'Keep the purpose to 240 characters or fewer.'

  const instructions = cleanBlock(values?.instructions)
  if (!instructions) errors.instructions = 'Write a few instructions so Hax knows how this agent should work.'
  else if (instructions.length > 12000) errors.instructions = 'Keep the instructions under 12,000 characters.'

  return errors
}

const EDIT_FIELDS = ['team_name', 'tone', 'kinds', 'name', 'area', 'purpose', 'instructions']

/** The face for an agent with these details. */
function lookOf(values, agents = []) {
  const id = values.id || 'new', all = Array.isArray(agents) ? agents : []
  // An agent already on the team keeps its place in the list, or the preview would show another agent's colour.
  const list = all.some((a) => a.id === id) ? all.map((a) => (a.id === id ? { ...a, ...values, id } : a)) : [...all, { ...values, id, created_at: '9999' }]
  return agentLooks(list).get(id)
}

function AgentFieldSet({ prefix, values, errors, onChange, refs, agents = [], kinds = [] }) {
  const err = (name) => (errors && errors[name]) || ''
  const errorId = (name) => `${prefix}-${name}-err`
  const describedBy = (name, hintId) => [hintId, err(name) ? errorId(name) : ''].filter(Boolean).join(' ') || undefined
  const refFor = (name) => (el) => { if (refs) refs.current[name] = el }
  const idValue = cleanText(values?.id)
  return (
    <>
      <div className="team-field">
        <label className="team-label" htmlFor={`${prefix}-name`}>What it looks after</label>
        <span id={`${prefix}-name-hint`} className="team-hint">The kind of work, such as Office jobs or Care work. It shows under the team name.</span>
        <input id={`${prefix}-name`} ref={refFor('name')} className={`team-input${err('name') ? ' is-invalid' : ''}`} type="text" value={values?.name ?? ''} maxLength={80} autoComplete="off" spellCheck="false" aria-invalid={err('name') ? 'true' : undefined} aria-describedby={describedBy('name', `${prefix}-name-hint`)} onChange={(e) => onChange('name', e.target.value)} />
        {err('name') ? <p id={errorId('name')} className="team-field-error" role="alert">{err('name')}</p> : null}
      </div>
      <div className="team-field team-called">
        <Bot agent={{ id: 'x', ...lookOf(values ?? {}, agents) }} size={28} />
        <div>
        <label className="team-label" htmlFor={`${prefix}-team_name`}>Short name</label>
        <span id={`${prefix}-team_name-hint`} className="team-hint">What you see it called. Hax picks it from the role; change it if another reads better.</span>
        <input id={`${prefix}-team_name`} ref={refFor('team_name')} className={`team-input${err('team_name') ? ' is-invalid' : ''}`} type="text" value={values?.team_name ?? ''} maxLength={24} autoComplete="off" spellCheck="false" aria-invalid={err('team_name') ? 'true' : undefined} aria-describedby={describedBy('team_name', `${prefix}-team_name-hint`)} onChange={(e) => onChange('team_name', e.target.value)} />
        {err('team_name') ? <p id={errorId('team_name')} className="team-field-error" role="alert">{err('team_name')}</p> : null}
        </div>
      </div>
      <div className="team-field">
        <span className="team-label" id={`${prefix}-tone-label`}>Colour</span>
        <span className="team-hint">How you pick it out wherever it appears. No two agents share one; blue is Hax&apos;s.</span>
        <div className="team-colours" role="group" aria-labelledby={`${prefix}-tone-label`}>
          {TONES.map((tone) => {
            const holder = agents.find((a) => a.id !== idValue && a.state !== 'removed' && a.tone === tone)
            const label = holder ? `${COLOUR_NAMES[tone]}, ${calledName(holder)}'s colour` : COLOUR_NAMES[tone]
            return <button key={tone} type="button" className="team-colour" style={{ background: TONE_COLOURS[tone][0] }} disabled={Boolean(holder)} aria-pressed={values?.tone === tone} aria-label={label} title={label} onClick={() => onChange('tone', tone)} />
          })}
        </div>
      </div>
      {kinds.length ? (
        <div className="team-field">
          <span className="team-label" id={`${prefix}-kinds-label`}>Jobs it gets</span>
          <span className="team-hint">New jobs of these kinds go to this agent.</span>
          <div className="team-kinds" role="group" aria-labelledby={`${prefix}-kinds-label`}>
            {kinds.map((k) => { const on = (values?.kinds ?? []).includes(k.id); return <button key={k.id} type="button" className="ny-chip" aria-pressed={on} onClick={() => onChange('kinds', on ? values.kinds.filter((x) => x !== k.id) : [...(values?.kinds ?? []), k.id])}>{k.name}</button> })}
          </div>
          {err('kinds') ? <p id={errorId('kinds')} className="team-field-error" role="alert">{err('kinds')}</p> : null}
        </div>
      ) : null}
      <div className="team-field">
        <label className="team-label" htmlFor={`${prefix}-area`}>Its work in a few words</label>
        <span id={`${prefix}-area-hint`} className="team-hint">Hax and the other agents read this to know who does what.</span>
        <input id={`${prefix}-area`} ref={refFor('area')} className={`team-input${err('area') ? ' is-invalid' : ''}`} type="text" value={values?.area ?? ''} maxLength={240} autoComplete="off" spellCheck="false" aria-invalid={err('area') ? 'true' : undefined} aria-describedby={describedBy('area', `${prefix}-area-hint`)} onChange={(e) => onChange('area', e.target.value)} />
        {err('area') ? <p id={errorId('area')} className="team-field-error" role="alert">{err('area')}</p> : null}
      </div>
      <div className="team-field">
        <label className="team-label" htmlFor={`${prefix}-purpose`}>Purpose</label>
        <span id={`${prefix}-purpose-hint`} className="team-hint">One sentence. This is how you and Hax will remember what the agent is for.</span>
        <input id={`${prefix}-purpose`} ref={refFor('purpose')} className={`team-input${err('purpose') ? ' is-invalid' : ''}`} type="text" value={values?.purpose ?? ''} maxLength={240} autoComplete="off" spellCheck="false" aria-invalid={err('purpose') ? 'true' : undefined} aria-describedby={describedBy('purpose', `${prefix}-purpose-hint`)} onChange={(e) => onChange('purpose', e.target.value)} />
        {err('purpose') ? <p id={errorId('purpose')} className="team-field-error" role="alert">{err('purpose')}</p> : null}
      </div>
      <div className="team-field">
        <label className="team-label" htmlFor={`${prefix}-instructions`}>Instructions</label>
        <span id={`${prefix}-instructions-hint`} className="team-hint">How this agent should work: what to look for, what to avoid and when to check with you.</span>
        <textarea id={`${prefix}-instructions`} ref={refFor('instructions')} className={`team-textarea${err('instructions') ? ' is-invalid' : ''}`} rows={6} value={values?.instructions ?? ''} maxLength={12000} aria-invalid={err('instructions') ? 'true' : undefined} aria-describedby={describedBy('instructions', `${prefix}-instructions-hint`)} onChange={(e) => onChange('instructions', e.target.value)} />
        {err('instructions') ? <p id={errorId('instructions')} className="team-field-error" role="alert">{err('instructions')}</p> : null}
      </div>
    </>
  )
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const changedOnly = (from, to) => Object.fromEntries(EDIT_FIELDS.filter((key) => !same(from[key], to[key])).map((key) => [key, to[key]]))

export function EditorSheet({ agent, agents, kinds, onClose, onDone }) {
  const [form, setForm] = useState(() => initialDraft(agent))
  const snapshotRef = useRef(null)
  if (snapshotRef.current === null) snapshotRef.current = JSON.stringify(form)
  const [errors, setErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const sheetRef = useRef(null)
  const headingRef = useRef(null)
  const fieldRefs = useRef({})
  const dirty = JSON.stringify(form) !== snapshotRef.current

  const requestClose = () => {
    if (busy) return
    if (!dirty) { onClose(); return }
    setConfirmDiscard(!confirmDiscard)
  }

  useModalFocus(sheetRef, () => headingRef.current, requestClose, busy)

  const update = (field, value) => {
    setServerError(''); setConfirmDiscard(false)
    setErrors((prev) => { if (!prev[field]) return prev; const next = { ...prev }; delete next[field]; return next })
    setForm((current) => ({ ...current, [field]: value }))
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (busy) return
    const before = initialDraft(agent)
    const next = { ...form, team_name: cleanText(form.team_name), name: cleanText(form.name), area: cleanText(form.area), purpose: cleanText(form.purpose), instructions: cleanBlock(form.instructions) }
    const found = validateAgentValues(next, { agents, exceptIds: [agent.id] })
    // A short name can be changed, not taken away: with none there is nothing new to save.
    if (!next.team_name && before.team_name) found.team_name = 'Give a short name, or cancel to keep the old one.'
    const first = EDIT_FIELDS.find((field) => found[field])
    if (first) {
      setErrors(found); setServerError('')
      setTimeout(() => { (fieldRefs.current[first] || headingRef.current)?.focus?.({ preventScroll: true }) }, 30)
      return
    }
    const changes = changedOnly(before, next)
    if (!Object.keys(changes).length) { setServerError('Nothing has changed yet. Change a field, or cancel.'); return }
    setErrors({}); setServerError(''); setBusy(true)
    try {
      await teamOwner({ action: 'edit', id: cleanText(agent.id), agent: changes, why: 'Edited by you from Your team.' })
      await reloadV3(['team', 'jobteam', 'settings'])
      setBusy(false)
      onDone({ agent, before: changedOnly(next, before) })
    } catch (e) {
      setServerError(actionError(e))
      setBusy(false)
    }
  }

  return (
    <div className="scrim scrim-doc anim team-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <aside className="doc-sheet team-sheet anim" ref={sheetRef} role="dialog" aria-modal="true" aria-labelledby="team-sheet-title" aria-describedby="team-sheet-sub" tabIndex={-1}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic" aria-hidden="true"><Icon name="team" size={14} /></span>
            <div><h2 id="team-sheet-title" ref={headingRef} tabIndex={-1}>Edit {calledName(agent) || 'agent'}</h2><p id="team-sheet-sub">Hax reads this record when it gives the agent work.</p></div>
          </div>
          <div className="doc-actions"><button type="button" className="iconbtn team-sheet-close" onClick={requestClose} disabled={busy} aria-label="Close form"><Icon name="close" size={14} /></button></div>
        </div>
        <form className="team-sheet-form" onSubmit={handleSubmit} noValidate>
          <div className="doc-body">
            <AgentFieldSet agents={agents} kinds={kinds} prefix="agent" values={form} errors={errors} onChange={update} refs={fieldRefs} />
            {serverError ? <p className="team-form-error" role="alert">{serverError}</p> : null}
            {confirmDiscard ? (
              <div className="team-discard" role="group" aria-labelledby="team-discard-title">
                <div><p id="team-discard-title" className="team-discard-title">Discard changes?</p><p className="team-hint">Your edits will not be saved.</p></div>
                <div className="team-discard-acts">
                  <button type="button" className="btn small ghost" disabled={busy} onClick={() => { setConfirmDiscard(false); fieldRefs.current.name?.focus?.() }}>Keep editing</button>
                  <button type="button" className="btn small primary" disabled={busy} onClick={() => { if (!busy) onClose() }}>Discard changes</button>
                </div>
              </div>
            ) : null}
          </div>
          <div className="doc-foot team-sheet-foot">
            <button type="button" className="btn small ghost" onClick={requestClose} disabled={busy}>Cancel</button>
            <button type="submit" className="btn small primary" disabled={busy} aria-busy={busy || undefined}>{busy ? 'Saving…' : 'Save changes'}</button>
          </div>
        </form>
      </aside>
    </div>
  )
}

/* ---------- Remove confirmation ---------- */

function RemoveDialog({ agent, onClose, onConfirm }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const dialogRef = useRef(null)
  const keepRef = useRef(null)
  const displayName = calledName(agent) || 'Unnamed agent'
  const requestClose = () => { if (!busy) onClose() }
  useModalFocus(dialogRef, () => keepRef.current, requestClose, busy)
  const confirm = async () => {
    if (busy) return
    setBusy(true); setError('')
    try {
      await onConfirm()
    } catch (e) {
      setError(actionError(e))
      setBusy(false)
    }
  }
  return (
    <div className="scrim scrim-doc anim team-scrim" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <div className="team-modal" ref={dialogRef} role="alertdialog" aria-modal="true" aria-labelledby="team-remove-title" aria-describedby="team-remove-desc" tabIndex={-1}>
        <div className="team-modal-head">
          <h2 id="team-remove-title">Remove {displayName}?</h2>
          <button type="button" className="iconbtn team-modal-close" onClick={requestClose} disabled={busy} aria-label="Close remove confirmation"><Icon name="close" size={14} /></button>
        </div>
        <p id="team-remove-desc">They leave the team and their open jobs go to an agent that takes that kind, or to Hax. You can bring them back later with Bring back.</p>
        {error ? <p className="team-form-error" role="alert">{error}</p> : null}
        <div className="team-modal-acts">
          <button type="button" className="btn ghost" ref={keepRef} onClick={requestClose} disabled={busy}>Keep agent</button>
          <button type="button" className="btn primary team-danger-btn" onClick={confirm} disabled={busy} aria-busy={busy || undefined}>{busy ? 'Removing…' : 'Remove agent'}</button>
        </div>
      </div>
    </div>
  )
}

/* ---------- The quiet end of the right-hand column ---------- */

function DeskExtras({ removed, changes, reports, agents, busy, onBringBack }) {
  const recent = [...changes].reverse().slice(0, 8)
  if (!removed.length && !recent.length && !reports.length) return null
  return (
    <div className="tm-extras">
      {removed.length ? (
        <Disclosure id="team-removed" label="Removed agents" summary={String(removed.length)}>
          <p className="tm-hint">They can come back at any time.</p>
          {removed.map((agent) => (
            <div key={agent.id} className="tm-row"><b>{calledName(agent) || 'Unnamed agent'}</b><button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => onBringBack(agent)}>{busy === `state:${agent.id}` ? 'Bringing back…' : 'Bring back'}</button></div>
          ))}
        </Disclosure>
      ) : null}
      {recent.length ? (
        <Disclosure id="team-changes" label="Team changes" summary={String(changes.length)}>
          {recent.map((entry, index) => { const view = changeView(entry, agents); return <p className="tm-note" key={`${entry.at || 'change'}-${index}`}>{view.title}<small>{view.meta}</small></p> })}
        </Disclosure>
      ) : null}
      {reports.length ? (
        <Disclosure id="team-runs" label="Recent runs" summary={String(reports.length)}>
          {reports.slice(0, 4).map((run) => <Disclosure key={run.id} id={`team-run-${run.id}`} label={run.title} summary={run.result || ''}><pre className="team-report-text">{run.text}</pre></Disclosure>)}
        </Disclosure>
      ) : null}
    </div>
  )
}

/* ---------- The page ---------- */

const READS = ['team', 'teamDay', 'jobteam', 'settings']
/** How often the page looks again while it is open: the day moves on by itself. */
const LOOK_AGAIN = 10000

export function TeamDeskPage({ useSessions, useSessionStatus }) {
  const state = useV3()
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const team = state.data.team
  const agents = useMemo(() => (Array.isArray(team?.agents) ? team.agents.filter((agent) => agent && typeof agent === 'object') : []), [team])
  const removedAgents = useMemo(() => agents.filter((agent) => agent.state === 'removed'), [agents])
  const proposals = useMemo(() => {
    const list = team?.proposals?.proposals
    if (Array.isArray(list)) return list.filter((proposal) => proposal && typeof proposal === 'object')
    return Array.isArray(team?.proposals) ? team.proposals.filter((proposal) => proposal && typeof proposal === 'object') : []
  }, [team])
  const changes = useMemo(() => (Array.isArray(team?.changes) ? team.changes.filter((entry) => entry && typeof entry === 'object') : []), [team])
  const reports = Array.isArray(state.data.reports?.reports) ? state.data.reports.reports : []
  const read = state.data.teamDay ?? null
  const rows = useMemo(() => teamRows({
    team, list, statuses, read, needs: state.data.foryou?.truth?.needs ?? [], approvals: state.data.approvals?.pending ?? [], next: String(state.data.watch?.next_run_when ?? ''),
  }), [team, list, statuses, read, state.data.foryou, state.data.approvals, state.data.watch])
  const names = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r.name])), [rows.map((r) => `${r.id}:${r.name}`).join()])
  const needsCount = needsWaitingCount(state.data).count

  const [chosen, setPicked] = useState(null)
  // An agent that has just left the team is no longer chosen, or the page would go on showing only its jobs.
  const picked = chosen?.kind === 'agent' && !rows.some((r) => r.id === chosen.id) ? null : chosen
  const pageRef = useRef(null)
  // The job under the pointer, lit wherever else it shows, and the job being dragged.
  const [lit, setLit] = useState(null), [giving, setGiving] = useState(null)
  // Choosing the same thing twice puts the page back as it was.
  const pick = useCallback((kind, id = null) => { setShowNeeds(false); setPicked((was) => (!kind || (was?.kind === kind && was.id === id) ? null : { kind, id })) }, [])
  const lookAgain = async () => { await reloadV3(state.teamTech ? [...READS, 'teamUsage'] : READS) }
  const [busy, setBusy] = useState('')
  const [pageError, setPageError] = useState('')
  const [notice, setNotice] = useState('')
  const [proposalErrors, setProposalErrors] = useState({})
  const [sheet, setSheet] = useState(null)
  const [removeTarget, setRemoveTarget] = useState(null)
  const [retrying, setRetrying] = useState(false)
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  const pageErrorRef = useRef(null)

  const readError = state.errors?.team || ''
  const loading = !team && !readError && !state.loaded
  const showReadError = !team && (Boolean(readError) || state.loaded)
  const stale = Boolean(team) && Boolean(readError)
  const staleText = stale ? 'Showing the last read. Could not refresh your team.' : (offline && team ? 'You are offline. Showing the last read.' : '')
  const sub = loading || showReadError || !team ? undefined : teamLine(rows, needsCount)

  const announce = (text) => { setPageError(''); setNotice(text) }
  // After a change the thing it was about may be gone, so the page itself takes the focus.
  const focusPage = () => { setTimeout(() => { try { pageRef.current?.focus?.({ preventScroll: true }) } catch { /* focus is optional */ } }, 80) }

  useEffect(() => {
    loadV3().catch(() => {})
    lookAgain().catch(() => {})
    const timer = setInterval(() => { if (document.visibilityState !== 'hidden') reloadV3(['team', 'teamDay']).catch(() => {}) }, LOOK_AGAIN)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => { if (state.teamTech) reloadV3(['teamUsage']).catch(() => {}) }, [state.teamTech])

  useEffect(() => {
    const sync = () => setOffline(typeof navigator !== 'undefined' && navigator.onLine === false)
    globalThis.addEventListener?.('online', sync)
    globalThis.addEventListener?.('offline', sync)
    sync()
    return () => {
      globalThis.removeEventListener?.('online', sync)
      globalThis.removeEventListener?.('offline', sync)
    }
  }, [])

  useEffect(() => {
    if (!notice) return undefined
    const timer = setTimeout(() => setNotice(''), 6500)
    return () => clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    if (!pageError) return undefined
    const timer = setTimeout(() => { try { pageErrorRef.current?.focus?.() } catch { /* focus is optional */ } }, 40)
    return () => clearTimeout(timer)
  }, [pageError])

  const retryReads = async () => {
    if (retrying) return
    setRetrying(true)
    try { await lookAgain() } catch { /* errors stay in the store */ }
    finally { setRetrying(false) }
  }

  const dismissProposalError = (id) => {
    setProposalErrors((prev) => { const next = { ...prev }; delete next[id]; return next })
  }

  const acceptProposal = async (proposal) => {
    if (busy) return
    const key = `accept:${proposal.id}`
    setBusy(key); setPageError(''); setNotice(''); dismissProposalError(proposal.id)
    try {
      const out = await teamOwner({ action: 'accept', id: proposal.id, why: 'Accepted from Your team.' })
      await lookAgain()
      if (proposal.kind === 'team' || proposal.kind === 'add') {
        const ids = (Array.isArray(proposal.agents) ? proposal.agents : []).map((entry) => entry?.id).filter((id) => typeof id === 'string' && id)
        if (ids.length) {
          showUndo({
            text: proposal.kind === 'team' ? `Team accepted.${jobsMoved(out, agents)} Undo pauses the new agents.` : `Agent added.${jobsMoved(out, agents)} Undo pauses them.`,
            undoLabel: 'Undo',
            undo: async () => {
              let failed = 0
              for (const id of ids) {
                try { await teamOwner({ action: 'set_state', id, state: 'paused', why: 'Undo accepting the proposal.' }) } catch { failed += 1 }
              }
              await lookAgain()
              if (failed) setPageError('The new agents were added, but some could not be paused. Pause them by hand.')
            },
          })
        } else {
          announce(acceptedNotice(proposal.kind) + jobsMoved(out, agents))
        }
      } else {
        announce(acceptedNotice(proposal.kind) + jobsMoved(out, agents))
      }
      focusPage()
    } catch (e) {
      const message = actionError(e)
      setProposalErrors((prev) => ({ ...prev, [proposal.id]: message }))
      await lookAgain()
      const latest = getV3().data.team?.proposals?.proposals ?? []
      const stillWaiting = Array.isArray(latest) && latest.some((item) => item && item.id === proposal.id)
      if (!stillWaiting) {
        dismissProposalError(proposal.id)
        setPageError(message)
      }
    } finally { setBusy('') }
  }

  const rejectProposal = async (proposal) => {
    if (busy) return
    const key = `reject:${proposal.id}`
    setBusy(key); setPageError(''); setNotice(''); dismissProposalError(proposal.id)
    try {
      await teamOwner({ action: 'reject', id: proposal.id, why: 'Not now.' })
      await lookAgain()
      announce('Hax will not suggest that again unless something changes.')
      focusPage()
    } catch (e) {
      const message = actionError(e)
      setProposalErrors((prev) => ({ ...prev, [proposal.id]: message }))
      await lookAgain()
      const latest = getV3().data.team?.proposals?.proposals ?? []
      const stillWaiting = Array.isArray(latest) && latest.some((item) => item && item.id === proposal.id)
      if (!stillWaiting) {
        dismissProposalError(proposal.id)
        setPageError(message)
      }
    } finally { setBusy('') }
  }

  const toggleAgentState = async (agent) => {
    if (busy) return
    const key = `state:${agent.id}`
    const fromRemoved = agent.state === 'removed'
    const next = agent.state === 'paused' || fromRemoved ? 'active' : 'paused'
    setBusy(key); setPageError(''); setNotice('')
    try {
      const out = await teamOwner({ action: 'set_state', id: agent.id, state: next, why: next === 'paused' ? 'Paused by you from Your team.' : fromRemoved ? 'Brought back by you from Your team.' : 'Resumed by you from Your team.' })
      await lookAgain()
      if (fromRemoved) {
        announce(`Agent brought back.${jobsMoved(out, agents)}`)
      } else {
        showUndo({
          text: next === 'paused' ? 'Agent paused. It keeps its jobs and gets no new ones.' : `Agent started again.${jobsMoved(out, agents)}`,
          undoLabel: 'Undo',
          undo: async () => {
            try {
              await teamOwner({ action: 'set_state', id: agent.id, state: next === 'paused' ? 'active' : 'paused', why: 'Undid a state change from Your team.' })
              await lookAgain()
            } catch (e) { setPageError(actionError(e)) }
          },
        })
      }
    } catch (e) {
      setPageError(actionError(e))
    } finally { setBusy('') }
  }

  const saveNote = async (agent, text) => {
    if (busy) return { ok: false, message: 'Another change is still saving. Try again in a moment.' }
    setBusy(`note:${agent.id}`); setPageError('')
    try {
      await teamOwner({ action: 'note', id: agent.id, text, why: 'Note added by you from Your team.' })
      await lookAgain()
      announce('Note saved for this agent.')
      return { ok: true }
    } catch (e) {
      return { ok: false, message: actionError(e) }
    } finally { setBusy('') }
  }

  const removeAgent = async (agent) => {
    const out = await teamOwner({ action: 'set_state', id: agent.id, state: 'removed', why: 'Removed by you from Your team.' })
    await lookAgain()
    announce(`Agent removed.${jobsMoved(out, agents)} You can bring them back from Removed agents, under Hax.`)
    setRemoveTarget(null)
    focusPage()
  }

  const onSheetDone = (result) => {
    setSheet(null)
    showUndo({
      text: 'Agent updated. Undo puts the old details back.',
      undoLabel: 'Undo',
      undo: async () => {
        try {
          await teamOwner({ action: 'edit', id: result.agent?.id, agent: result.before, why: 'Undo editing from Your team.' })
          await lookAgain()
        } catch (e) { setPageError(actionError(e)) }
      },
    })
    focusPage()
  }

  // Gives a job to an agent, or back to Hax. A job has one owner, so the one who has it lets go first.
  const giveJob = async (jobId, to) => {
    if (busy) return { ok: false, message: 'Another change is still saving. Try again in a moment.' }
    if (read?.jobs?.find((j) => j.app_id === jobId)?.agent === to) return { ok: true }
    setBusy(`give:${jobId}`); setPageError('')
    const has = agents.find((a) => (a.owned_jobs ?? []).includes(jobId)), name = rows.find((r) => r.id === to)?.name ?? 'Hax'
    try {
      if (has) await teamOwner({ action: 'release', id: has.id, job: jobId, why: `Given to ${name} by you from Your team.` })
      if (to !== 'hax') await teamOwner({ action: 'assign', id: to, job: jobId, why: 'Given by you from Your team.' })
      announce(`${name} has that job now.`)
      return { ok: true }
    } catch (e) { return { ok: false, message: actionError(e) } } finally { await lookAgain(); setBusy('') }
  }

  // Hax may suggest several agents at once. Each can be taken or left by itself; the others keep waiting.
  const settleSuggestion = async ({ proposal, agent }, add) => {
    if (busy) return
    setBusy(`suggest:${agent.id}`); setPageError(''); setNotice('')
    try {
      const out = await teamOwner({ action: add ? 'accept' : 'reject', id: proposal.id, only: [agent.id], why: add ? 'Accepted from Your team.' : 'Not now.' })
      if (add) {
        showUndo({ text: `${calledName(agent)} is on your team.${jobsMoved(out, agents)} Undo pauses it.`, undoLabel: 'Undo', undo: async () => { try { await teamOwner({ action: 'set_state', id: agent.id, state: 'paused', why: 'Undo adding the agent.' }) } catch (e) { setPageError(actionError(e)) } await lookAgain() } })
      } else announce('Hax will not suggest that again unless something changes.')
      focusPage()
    } catch (e) { setPageError(actionError(e)) } finally { await lookAgain(); setBusy('') }
  }

  const agentById = (id) => agents.find((a) => a.id === id)
  const kinds = team?.kinds ?? [], kindName = (id) => kinds.find((k) => k.id === id)?.name ?? id
  const proposalCard = (proposal) => (
    <ProposalCard proposal={proposal} view={proposalView(proposal, agents, kindName)} busy={busy} error={proposalErrors[proposal.id] || ''} onAccept={acceptProposal} onReject={rejectProposal} onAskHax={() => goPlace('hj-hax')} onDismissError={dismissProposalError} />
  )
  const [showNeeds, setShowNeeds] = useState(false)
  const suggested = proposals.filter((p) => p.kind !== 'team' && p.kind !== 'add').length
  const waiting = needsCount + suggested
  const extras = <DeskExtras removed={removedAgents} changes={changes} reports={reports} agents={agents} busy={busy} onBringBack={toggleAgentState} />
  // The page has the whole window to itself until the person chooses something. What needs them waits at the edge, as on
  // every page, and opens over this one with the changes Hax suggests, which only this column shows.
  const side = team && !loading && (picked || waiting) ? (focus) => (!picked && !showNeeds ? null : (
    <TeamDetails key={focus?.nonce ?? 'details'} focus={focus} picked={picked} pick={pick} rows={rows} names={names} read={read} agents={agents} proposals={proposals} proposalCard={proposalCard} proposalTitle={(p) => proposalView(p, agents).title}
      needsCount={needsCount} onClose={() => setShowNeeds(false)} usage={state.data.teamUsage} tech={state.teamTech === true} busy={busy} when={formatWhen} writer={(who) => actorWords(who, agents).replace(/^./, (c) => c.toUpperCase())} extras={extras}
      actions={{ toggle: toggleAgentState, edit: (agent) => { setPageError(''); setSheet({ agent }) }, remove: (agent) => { setPageError(''); setRemoveTarget(agent) }, note: saveNote, give: giveJob }} />
  )) : null
  useEffect(() => {
    // A need opened from elsewhere is shown in this page's own column, so whatever was chosen steps aside.
    const show = (event) => { setPicked(null); setShowNeeds((was) => (event?.detail?.toggle ? !was : true)) }
    globalThis.addEventListener?.('haxjobs:open-needs', show)
    return () => globalThis.removeEventListener?.('haxjobs:open-needs', show)
  }, [])

  return (
    <V3Frame title="Your team" sub={sub} place="team" pageClass="team-page" side={side} sideHolds={Boolean(side && picked)}>
      <style>{CSS_TEAM}</style>
      {loading ? <LoadingDesk /> : null}
      {showReadError ? <ReadErrorDesk onRetry={retryReads} retrying={retrying} /> : null}
      {!loading && !showReadError ? (
        <div className="team-desk" ref={pageRef} tabIndex={-1}>
          {staleText ? (
            <div className="team-banner is-warn" role="status">
              <span className="team-banner-main">{staleText}</span>
              <span className="team-banner-acts"><button type="button" className="btn small ghost" onClick={retryReads} disabled={retrying} aria-busy={retrying || undefined}>{retrying ? 'Reading…' : 'Try again'}</button></span>
            </div>
          ) : null}
          {suggested && !picked && !showNeeds ? (
            <div className="team-banner" role="status">
              <span className="team-banner-main">Hax suggests {suggested === 1 ? 'a change' : `${suggested} changes`} to your team.</span>
              <span className="team-banner-acts"><button type="button" className="btn small ghost" onClick={() => setShowNeeds(true)}>See {suggested === 1 ? 'it' : 'them'}</button></span>
            </div>
          ) : null}
          {pageError ? (
            <div className="team-banner is-error" role="alert" ref={pageErrorRef} tabIndex={-1}>
              <span className="team-banner-main">{pageError}</span>
              <span className="team-banner-acts"><button type="button" className="btn small ghost" onClick={() => setPageError('')}>Dismiss</button></span>
            </div>
          ) : null}
          {notice ? (
            <div className="team-banner is-ok" role="status" aria-live="polite">
              <span className="team-banner-main">{notice}</span>
              <span className="team-banner-acts"><button type="button" className="btn small ghost" onClick={() => setNotice('')}>Dismiss</button></span>
            </div>
          ) : null}
          {!read && state.errors?.teamDay ? <p className="team-banner is-warn" role="status">What your team did and the jobs could not be read just now. The team is right.</p> : null}
          {rows.length > 1 || (read?.jobs?.length ?? 0) > 0 ? <TeamLanes rows={rows} read={read} names={names} picked={picked} pick={pick} lit={lit} setLit={setLit} giving={giving} drop={(to) => { const job = giving; setGiving(null); if (job) giveJob(job, to).then((out) => { if (!out.ok) setPageError(out.message) }) }} /> : null}
          <TeamOffers alone={rows.length === 1} proposals={proposals} picked={picked} pick={pick} busy={busy} onAdd={(item) => settleSuggestion(item, true)} onLater={(item) => settleSuggestion(item, false)} onAskHax={() => goPlace('hj-hax')} />
          {read ? <TeamJobs read={read} rows={rows} picked={picked} pick={pick} lit={lit} setLit={setLit} setGiving={setGiving} /> : null}
        </div>
      ) : null}
      {sheet ? (
        <SheetPortal theme={state.theme} themeId={state.themeId}>
          <EditorSheet kinds={kinds} key={sheet.agent.id} agent={sheet.agent} agents={agents} onClose={() => setSheet(null)} onDone={onSheetDone} />
        </SheetPortal>
      ) : null}
      {removeTarget ? (
        <SheetPortal theme={state.theme} themeId={state.themeId}>
          <RemoveDialog key={removeTarget.id} agent={removeTarget} onClose={() => setRemoveTarget(null)} onConfirm={() => removeAgent(removeTarget)} />
        </SheetPortal>
      ) : null}
    </V3Frame>
  )
}

export default TeamDeskPage
