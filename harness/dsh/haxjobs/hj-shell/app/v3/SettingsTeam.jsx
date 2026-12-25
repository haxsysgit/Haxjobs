// Plan 047: the team in Settings. Hax and its agents, each with a way to edit or pause it, and what one background run may
// use. Hax alone makes agents, so there is no add button here; the page for the day's work is Team.
import React, { useEffect, useState } from 'react'
import { Bot } from '../Bot.jsx'
import { calledName, sameWords } from '../agent-chats.js'
import { settingsOwner, teamOwner } from '../live.js'
import { closeSettings, goPlace, reloadV3, setTeamTech } from './store.js'
import { Row, Switch } from './Settings.jsx'
import { EditorSheet, SheetPortal, actionError } from './TeamDesk.jsx'
import { showUndo } from './undo.js'
import CSS_TEAM from './team.css'

export function TeamSection({ state }) {
  const team = state.data.team
  const everyone = Array.isArray(team?.agents) ? team.agents : []
  const agents = everyone.filter((a) => a && a.id !== 'hax' && a.state !== 'removed')
  const waiting = (Array.isArray(team?.proposals?.proposals) ? team.proposals.proposals : []).length
  const limits = state.data.settings?.settings?.agents ?? {}
  const helpersOn = limits.helpers === true
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [editing, setEditing] = useState(null)
  const [tokens, setTokens] = useState(''), [minutes, setMinutes] = useState('')
  useEffect(() => { reloadV3(['team', 'settings']).catch(() => {}) }, [])
  useEffect(() => { setTokens(String(limits.token_budget ?? '')); setMinutes(String(limits.time_budget_min ?? '')) }, [limits.token_budget, limits.time_budget_min])
  const doing = async (run) => {
    if (busy) return
    setBusy(true); setErr(null)
    try { await run() } catch (e) { setErr(actionError(e)) } finally { setBusy(false) }
  }
  const save = (patch, note) => doing(async () => { await settingsOwner(patch); await reloadV3(['settings']); showUndo({ text: note }) })
  const saveLimits = () => {
    const t = Number(tokens), m = Number(minutes)
    if (!Number.isInteger(t) || !Number.isInteger(m)) { setErr('Use whole numbers for tokens and minutes.'); return }
    save({ agents: { token_budget: t, time_budget_min: m } }, `One background run may use ${t.toLocaleString('en-GB')} tokens and ${m} minutes.`)
  }
  const setState = (agent, to) => doing(async () => {
    const put = async (value, why) => { await teamOwner({ action: 'set_state', id: agent.id, state: value, why }); await reloadV3(['team']) }
    const was = agent.state === 'paused' ? 'paused' : 'active'
    await put(to, `${to === 'paused' ? 'Paused' : 'Started again'} by you from Settings.`)
    showUndo({ text: to === 'paused' ? `${calledName(agent)} is paused. It keeps its jobs and gets no new ones.` : `${calledName(agent)} started again.`, undo: () => put(was, 'Undid a change from Settings.') })
  })
  const openTeam = () => { closeSettings(); goPlace('hj-team') }
  return (
    <>
      <style>{CSS_TEAM}</style>
      <Row id="team-agents" title={<span className="hjs-named"><Bot size={16} /> Hax</span>} desc="Leads your search and your team. When your search needs another agent, Hax suggests one and you say yes or no.">
        <button type="button" className="hjs-btn" onClick={openTeam}>{waiting ? `Open Team, ${waiting} to answer` : 'Open Team'}</button>
      </Row>
      {agents.map((agent) => {
        const paused = agent.state === 'paused'
        return (
          <Row key={agent.id} id={`agent-${agent.id}`} title={<span className="hjs-named"><Bot agent={agent} size={16} mood={paused ? 'rest' : 'open'} /> {calledName(agent)}</span>} desc={sameWords(agent.name, calledName(agent)) ? agent.purpose || agent.area : agent.name} badge={paused ? 'Paused' : null}>
            <button type="button" className="hjs-btn" disabled={busy} onClick={() => setEditing(agent)}>Edit</button>
            <button type="button" className="hjs-btn" disabled={busy} onClick={() => setState(agent, paused ? 'active' : 'paused')}>{paused ? 'Start again' : 'Pause'}</button>
          </Row>
        )
      })}
      {team && !agents.length ? <p className="hjs-empty">Hax works alone for now.</p> : null}
      <Row id="search-helpers" title="Helpers in a run" desc="When Hax or an agent runs, it can bring in helpers for research, a second read or a check. Helpers use more tokens, so they are off by default." badge={helpersOn ? 'On' : 'Off'}>
        <Switch on={helpersOn} label="Helpers in a run" disabled={busy} onChange={(on) => save({ agents: { helpers: on } }, on ? 'Helpers are on for runs.' : 'Helpers are off for runs.')} />
      </Row>
      <Row id="team-limits" title="What one background run may use" desc="A run stops when it reaches either. Tokens are how much the model reads and writes. Your chats have no limit.">
        <div className="hjs-ctlrow">
          <label className="hjs-check"><span>Tokens</span><input className="hjs-num hjs-wide" type="number" min="1000" step="1000" aria-label="Most tokens one run may use" value={tokens} disabled={busy} onChange={(e) => setTokens(e.target.value)} /></label>
          <label className="hjs-check"><span>Minutes</span><input className="hjs-num" type="number" min="1" aria-label="Most minutes one run may take" value={minutes} disabled={busy} onChange={(e) => setMinutes(e.target.value)} /></label>
          <button type="button" className="hjs-btn" disabled={busy} onClick={saveLimits}>Save</button>
        </div>
      </Row>
      <Row id="team-tech" title="Technical details on the Team page" desc="The model each agent uses, how much it read and wrote today, and how full its chat is.">
        <Switch on={state.teamTech === true} onChange={(on) => setTeamTech(on)} label="Technical details on the Team page" />
      </Row>
      {err ? <p className="hjs-error" role="alert">{err}</p> : null}
      {editing ? (
        <SheetPortal theme={state.theme} themeId={state.themeId} over>
          <EditorSheet kinds={team?.kinds ?? []} key={editing.id} agent={editing} agents={everyone} onClose={() => setEditing(null)} onDone={(out) => {
            setEditing(null)
            showUndo({ text: 'Agent updated.', undo: async () => { await teamOwner({ action: 'edit', id: out.agent.id, agent: out.before, why: 'Undid an edit from Settings.' }); await reloadV3(['team']) } })
          }} />
        </SheetPortal>
      ) : null}
    </>
  )
}
