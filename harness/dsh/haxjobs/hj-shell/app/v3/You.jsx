// You: the person's record (AboutYou.jsx), their rules, the answers Hax gives on forms, and their documents. Every value
// comes from the reads: you, rules, bank, documents. Nothing is invented; a failed read says so.
import { plainWords } from './plain.js'
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { SettingsHost } from './Settings.jsx'
import { showUndo } from './undo.js'
import { useV3, loadV3, reloadV3, setYouTab, openSettings } from './store.js'
import { read, op } from '../live.js'
import { tracksFrom } from './tracks.js'
import { iconForTrack } from './team.js'
import { bankRef, cleanLabel, refAttrs, ruleRef, trackRef } from './ask.js'
import { DocumentsTab } from './Documents.jsx'
import { AboutYou } from './AboutYou.jsx'
import { factFor } from './you-page.js'
import CSS_YOU from './you.css'
import { calledName } from '../agent-chats.js'

const BANK_GROUPS = [
  ['about', 'About you', 'Identity, contact, profile and photo'],
  ['eligibility', 'Eligibility and declarations', 'Right to work, declarations, consent'],
  ['diversity', 'Diversity and equality', 'Monitoring questions and how they are answered'],
  ['preferences', 'Availability and preferences', 'Start dates, shifts, pay and contract'],
  ['experience', 'Experience and written answers', 'Work history, education, drafts and long answers'],
  ['other', 'Everything else', 'Employer-specific, documents and source questions'],
]
const BANK_AUTO_SHORT = { agent_fills: 'Agent fills', agent_drafts: 'Agent drafts', owner_confirms: 'You confirm', owner_only: 'Only you' }
const TABS = [
  ['model', 'About you'], ['rules', 'Your rules'], ['bank', 'Form answers'], ['docs', 'Documents'],
]

function shortDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return iso || ''
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function YouPage() {
  const state = useV3()
  const data = state.data
  const tab = state.youTab || 'model'
  const setTab = setYouTab
  const [ruleQ, setRuleQ] = useState('')
  const [bankQ, setBankQ] = useState('')
  const [bankAuto, setBankAuto] = useState('all')
  const [found, setFound] = useState(null)

  // The page is read again each time it is opened: Hax may have changed the record since.
  useEffect(() => { loadV3().catch(() => {}); reloadV3(['you', 'plan']).catch(() => {}) }, [])

  const you = data.you
  const rules = data.rules
  const bank = data.bank
  const jumpToModel = (path) => { setTab('model'); setFound(factFor(you, path)) }

  const name = state.person.fullName
  const initial = String(name).trim()[0]?.toUpperCase() || 'Y'
  const personError = state.errors.rules || state.errors.bank || state.errors.documents

  return (
    <V3Frame title="You" place="you">
      <style>{CSS_YOU}</style>
      <div className="you-page">
        <div className="you-head">
          <span className="you-avatar">{initial}</span>
          <div>
            <h2 className="you-name">{name}</h2>
          </div>
        </div>
        <div className="tabs you-tabs" role="tablist" aria-label="You">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {personError ? <p className="empty-line" role="alert">{personError}</p> : null}
        {tab === 'model' ? (
          !you ? <p className="empty-line" role={state.errors.you ? 'alert' : undefined}>{/is not a read/.test(state.errors.you) ? 'HaxJobs has been updated. Restart it to open this page. Your record is safe.' : state.errors.you ? 'Your record could not be read just now.' : 'Opening your record…'}{state.errors.you ? <> <button type="button" className="link" onClick={() => reloadV3(['you'])}>Try again</button></> : null}</p> : (
            <>
              <AboutYou you={you} found={found} clearFound={() => setFound(null)} />
              <YouTracks />
            </>
          )
        ) : null}
        {tab === 'rules' ? (
          !rules ? <p className="empty-line">{state.loading ? 'Reading the rules…' : state.errors.rules || 'The person rules could not be read.'}</p> : (
            <YouRules rules={rules} q={ruleQ} setQ={setRuleQ} />
          )
        ) : null}
        {tab === 'bank' ? (
          !bank ? <p className="empty-line">{state.loading ? 'Reading the answer bank…' : state.errors.bank || 'The answer bank could not be read.'}</p> : (
            <YouBank bank={bank} q={bankQ} setQ={setBankQ} auto={bankAuto} setAuto={setBankAuto} you={you} onModelPath={jumpToModel} onRules={() => setTab('rules')} />
          )
        ) : null}
        {tab === 'docs' ? <DocumentsTab /> : null}
        <div className="you-links" aria-label="Settings shortcuts">
          <button type="button" className="btn small ghost" onClick={() => openSettings('permissions')}><Icon name="shield" size={13} /> Permissions and approvals</button>
          <button type="button" className="btn small ghost" onClick={() => openSettings('connectors')}><Icon name="plug" size={13} /> Connectors</button>
          <button type="button" className="btn small ghost" onClick={() => openSettings('credentials')}><Icon name="key" size={13} /> Passwords and sign-ins</button>
          <button type="button" className="btn small ghost" onClick={() => openSettings('appearance')}><Icon name="sun" size={13} /> Settings</button>
        </div>
      </div>
      <SettingsHost />
    </V3Frame>
  )
}

/* ---------- Person rules ---------- */

function ruleWords(said) {
  if (!said || !/:/.test(said)) return []
  return String(said).split(/;\s*(?=\d{4}-\d{2}-\d{2})/).map((part) => {
    const m = /^(\d{4}-\d{2}-\d{2})(?:,[^:]*)?:\s*(.*)$/s.exec(part.trim())
    const words = (m ? m[2] : part).trim().replace(/^["'\u201c]|["'\u201d]$/g, '')
    return { when: m ? shortDay(m[1]) : '', words }
  }).filter((q) => q.words)
}

function RuleRow({ it }) {
  const words = ruleWords(it.said)
  return (
    <details className="rule" {...refAttrs(ruleRef(it.n), `You · Person rule ${it.n}: ${cleanLabel(it.title, 90)}`)}>
      <summary><span className="rule-title"><b><span className="rulenum">{it.n}</span>{it.title}</b><span>{it.date ? `You decided, ${it.date}` : 'You decided'}</span></span><Icon name="chev" size={14} /></summary>
      <div className="rule-body">
        <p>{it.text}</p>
        {words.length ? (
          <details className="rule-words"><summary>In your words <span className="n">{words.length}</span><Icon name="chev" size={14} /></summary>
            <ul>{words.map((q, i) => <li key={i}>{q.when ? <time>{q.when}</time> : null}<q>{q.words}</q></li>)}</ul>
          </details>
        ) : null}
      </div>
    </details>
  )
}

function YouRules({ rules: R, q, setQ }) {
  const needle = q.trim().toLowerCase()
  const total = R.sections.reduce((n, s) => n + s.items.length, 0)
  const head = (
    <>
      <p className="model-from">{total} rules in {R.sections.length} sections</p>
    </>
  )
  const search = (
    <div className="rules-bar">
      <div className="rules-search">
        <input className="search" placeholder="Search rules" aria-label="Search person rules" value={q} onChange={(e) => setQ(e.target.value)} />
        {q ? <button className="iconbtn" type="button" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={14} /></button> : null}
      </div>
    </div>
  )
  if (needle) {
    const hits = []
    R.sections.forEach((sec) => sec.items.forEach((it, i) => {
      const title = typeof it === 'object' ? it.title : sec.title
      const text = typeof it === 'object' ? it.text : it
      const hay = `${sec.title} ${title} ${text}`.toLowerCase()
      const rid = typeof it === 'object' && it.n != null ? String(it.n) : `${sec.id}:${i + 1}`
      if (hay.includes(needle) || (it.said || '').toLowerCase().includes(needle)) hits.push({ sec: sec.title, title, text, n: it.n, rid, date: it.date || '' })
    }))
    return (
      <>
        {head}{search}
        {hits.length ? (
          <div className="rule-results">
            {hits.slice(0, 40).map((h, i) => (
              <details className="rule" key={i} {...refAttrs(ruleRef(h.rid), `You · Person rule ${h.n ?? h.sec}: ${cleanLabel(h.title, 90)}`)}>
                <summary><span className="rule-title"><b>{h.n ? <span className="rulenum">{h.n}</span> : null}{h.title}</b><span>{h.sec}{h.date ? ` · ${h.date}` : ''}</span></span><Icon name="chev" size={14} /></summary>
                <div className="rule-body">{h.text}</div>
              </details>
            ))}
          </div>
        ) : <p className="empty-line">No rule says that.</p>}
        {hits.length > 40 ? <p className="model-note">Showing 40 of {hits.length}. Narrow the search.</p> : null}
      </>
    )
  }
  return (
    <>
      {head}{search}
      {R.sections.map((sec) => (
        <details className="acc rule-group" key={sec.id}>
          <summary><span className="acc-main"><b>{sec.title}</b><span>{sec.summary}</span></span><span className="acc-side">{sec.count}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
          <div className="acc-body">
            {sec.id === 'standing' ? sec.items.map((it) => <RuleRow key={it.n} it={it} />) : sec.items.map((it, i) => <div className="rule-plain" key={i} {...refAttrs(ruleRef(`${sec.id}:${i + 1}`), `You · Person rule: ${cleanLabel(sec.title, 90)}`)}>{it}</div>)}
          </div>
        </details>
      ))}
    </>
  )
}

/* ---------- Answer bank ---------- */

function BankEntry({ e, you, onModelPath, onRules }) {
  const w = e.wordings?.[0] || e.question || String(e.id).replace('question/', '').replace(/-/g, ' ')
  return (
    <details className="bank-entry" {...refAttrs(bankRef(e.id), `You · Answer bank: ${cleanLabel(w, 90)}`)}>
      <summary>
        <span className="bank-q"><b>{w}</b><span>{String(e.category).replace(/_/g, ' ')} · {String(e.type || '').replace(/_/g, ' ')}</span></span>
        <span className={`aut aut-${e.autonomy}`}>{BANK_AUTO_SHORT[e.autonomy] || e.autonomy}</span>
        <Icon name="chev" size={14} />
      </summary>
      <div className="bank-more">
        {e.wordings.length > 1 ? <div className="bank-wordings"><b>Asked as</b>{e.wordings.map((x, i) => <span key={i}>“{x}”</span>)}</div> : null}
        <dl>
          <div>
            <dt>Answer from</dt>
            <dd>
              {e.answer_from.map((p) => { const f = factFor(you, p); return <button key={p} className="pathlink" type="button" onClick={() => onModelPath(p)} title="Show this in your record">{f ? `${f.label}: ${f.value.length > 90 ? `${f.value.slice(0, 88)}...` : f.value}` : 'Your record'}</button> })}
              {e.fromRule ? <>{e.answer_from.length ? ' and ' : ''}a standing rule, not a fact about you (<button className="link" type="button" onClick={onRules}>Your rules</button>)</> : null}
              {!e.answer_from.length && !e.fromRule ? 'Not mapped yet' : null}
            </dd>
          </div>
          {e.render ? <div><dt>How</dt><dd>{e.render}</dd></div> : null}
          {e.rule ? <div><dt>Rule</dt><dd>{e.rule}</dd></div> : null}
          {e.notes ? <div><dt>Note</dt><dd>{e.notes}</dd></div> : null}
          <div><dt>Seen</dt><dd>{e.seen ? `On ${e.seen} application${e.seen === 1 ? '' : 's'}` : 'Not seen on an application yet'}</dd></div>
        </dl>
      </div>
    </details>
  )
}

function YouBank({ bank: B, you, q, setQ, auto, setAuto, onModelPath, onRules }) {
  const needle = q.trim().toLowerCase()
  const filtered = B.entries.filter((e) => (auto === 'all' || e.autonomy === auto) && (!needle || [e.id, e.category, ...(e.wordings ?? []), e.render, e.notes, ...(e.answer_from ?? [])].join(' ').toLowerCase().includes(needle)))
  const counts = { all: B.entries.length }
  Object.keys(BANK_AUTO_SHORT).forEach((k) => { counts[k] = B.entries.filter((e) => e.autonomy === k).length })
  const filters = [['all', 'All'], ['agent_fills', 'Agent fills'], ['agent_drafts', 'Agent drafts'], ['owner_confirms', 'You confirm'], ['owner_only', 'Only you']]
  const active = Boolean(needle || auto !== 'all')
  const groups = BANK_GROUPS.map(([id, title, sub]) => {
    const list = filtered.filter((e) => e.group === id)
    if (!list.length) return null
    return (
      <details className="acc bank-group" key={id} open={active ? true : undefined}>
        <summary><span className="acc-main"><b>{title}</b><span>{sub}</span></span><span className="acc-side">{list.length}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
        <div className="acc-body">{list.map((e) => <BankEntry key={e.id} e={e} you={you} onModelPath={onModelPath} onRules={onRules} />)}</div>
      </details>
    )
  })
  const asOf = String(B.asOf || '').split(' ').slice(0, 2).join(' ')
  return (
    <>
      <p className="model-from" title={`Revision ${B.revision}, as of ${asOf}`}>{B.total} questions · {new Set(B.entries.map((e) => e.category)).size} categories</p>
      <div className="bank-controls">
        <div className="bank-filters" role="group" aria-label="Filter by who answers">
          {filters.map(([k, l]) => <button key={k} className={`fpill${auto === k ? ' on' : ''}`} type="button" onClick={() => setAuto(k)} aria-pressed={auto === k}>{l} <b>{counts[k] || 0}</b></button>)}
        </div>
        <div className="rules-search">
          <input className="search" placeholder="Search questions" aria-label="Search answer bank" value={q} onChange={(e) => setQ(e.target.value)} />
          {q ? <button className="iconbtn" type="button" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={14} /></button> : null}
        </div>
      </div>
      <details className="legend"><summary>What the four levels mean <Icon name="chev" size={14} /></summary><div className="legend-body">{Object.entries(B.autonomy).map(([k, v]) => <div key={k}><b>{BANK_AUTO_SHORT[k] || k} <span>{counts[k] || 0}</span></b><span>{v}</span></div>)}</div></details>
      {active ? <p className="bank-count">Showing {filtered.length} of {B.total} questions.</p> : null}
      {groups.some(Boolean) ? groups : <p className="empty-line">No question matches that.</p>}
      <details className="acc">
        <summary><span className="acc-main"><b>How sites behave</b><span>What Hax has learnt while filling forms</span></span><span className="acc-side">{B.platformNotes.length}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
        <div className="acc-body">{B.platformNotes.map((p) => <div className="plat" key={p.platform}><b>{String(p.platform).replace(/_/g, ' ')}</b>{p.notes.map((n, i) => <p key={i}>{n}</p>)}</div>)}</div>
      </details>
    </>
  )
}

/* ---------- Documents, permissions, settings ---------- */

function YouTracks() {
  const state = useV3()
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(null)
  const tr = useMemo(() => tracksFrom(state.data.tracks), [state.data.tracks])
  // Plan 042 S2: once saved agents exist they replace the old track list here; old tracks stay only until the owner
  // migrates the live four tracks (an owner gate).
  const savedAgents = useMemo(() => (Array.isArray(state.data.team?.agents) ? state.data.team.agents : [])
    .filter((agent) => agent && agent.state === 'active')
    .map((agent) => ({ id: agent.id, name: cleanLabel(calledName(agent), 90), area: cleanLabel(agent.name || '', 60), purpose: cleanLabel(agent.purpose || '', 160), jobs: Array.isArray(agent.owned_jobs) ? agent.owned_jobs.length : 0 })), [state.data.team])
  const run = async (key, body, undoBody, text) => {
    if (busy) return
    setBusy(key); setNote(null)
    try {
      await op(body)
      await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin'])
      if (undoBody) showUndo({ text, undo: async () => { await op(undoBody); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin']) } })
    } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: track action failed', e) } finally { setBusy(null) }
  }
  // 16 Dec: a track's aim showed bare ("Next · ..."). Say what it means for the person.
  const AIM_WORDS = { Goal: 'Your goal', Next: 'Your next step towards it', 'Paying the way': 'Pays the way meanwhile', Alongside: 'Alongside your goal' }
  const row = (t0, kind) => {
    const t = { ...t0, aim: AIM_WORDS[t0.aim] ?? t0.aim }
    const status = plainWords(kind === 'active' ? `${t.aim}${t.why ? `. ${t.why}` : ''}` : kind === 'removed' ? `Removed${t.removed_on ? ` ${t.removed_on}` : ''}` : kind === 'proposed' ? `Proposed${t.proposed_on ? ` ${t.proposed_on}` : ''}. ${t.aim}` : `Declined${t.declined_on ? ` ${t.declined_on}` : ''}. ${t.aim}`)
    const names = Array.isArray(t.branches) ? t.branches.filter(Boolean) : []
    const branch = names.length ? ` Covers ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]}.` : ''
    return (
      <div key={`${kind}-${t.id}`} className={`track-row is-${kind}`} {...refAttrs(trackRef(t.id), `You · Track: ${cleanLabel(t.name || t.id, 90)}`)}>
        <span className="track-ic" aria-hidden="true"><Icon name={iconForTrack(t.id, t.name)} size={16} /></span>
        <span className="track-main"><b>{t.name}</b><span className="track-why">{status}{branch}</span></span>
        <span className="track-acts">
          {kind === 'proposed' ? (
            <>
              <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => run(`agree:${t.id}`, { op: 'track_agree', id: t.id }, { op: 'track_remove', id: t.id }, 'Track added.')}>{busy === `agree:${t.id}` ? 'Adding…' : 'Agree'}</button>
              <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`decline:${t.id}`, { op: 'track_decline', id: t.id }, { op: 'track_reopen', id: t.id }, 'Not now.')}>Not now</button>
            </>
          ) : null}
          {kind === 'active' ? <button type="button" className="link quiet track-remove" disabled={Boolean(busy)} onClick={() => run(`remove:${t.id}`, { op: 'track_remove', id: t.id }, { op: 'track_reopen', id: t.id }, 'Track removed.')}>{busy === `remove:${t.id}` ? 'Removing…' : 'Remove'}</button> : null}
          {kind === 'removed' ? <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`reopen:${t.id}`, { op: 'track_reopen', id: t.id }, { op: 'track_remove', id: t.id }, 'Track brought back.')}>Bring it back</button> : null}
          {kind === 'declined' ? <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`reopen:${t.id}`, { op: 'track_reopen', id: t.id }, { op: 'track_decline', id: t.id }, 'Reopened.')}>Reopen</button> : null}
        </span>
      </div>
    )
  }
  // A person with a team sees it on its own page; this list is for the kinds of work agreed before there was one.
  if (savedAgents.length > 0) return null
  const all = tr.active.map((t) => [t, 'active']).concat(tr.proposed.map((t) => [t, 'proposed']), tr.removed.map((t) => [t, 'removed']), tr.declined.map((t) => [t, 'declined']))
  return (
    <section className="plan-sec" aria-label="Tracks">
      <div className="sec-head"><h2 className="h2">Tracks</h2><span className="sec-note">{tr.active.length} active{tr.proposed.length ? ` · ${tr.proposed.length} proposed` : ''}{tr.removed.length ? ` · ${tr.removed.length} removed` : ''}</span></div>
      {note ? <p className="fy-note" role="alert">{note}</p> : null}
      {state.errors.tracks ? <p className="empty-line" role="alert">{state.errors.tracks}</p> : null}
      {all.length ? <div className="track-list">{all.map(([t, kind]) => row(t, kind))}</div> : (
        <p className="empty-line">{state.data.tracks ? 'No tracks yet. When Hax proposes one from what it knows about you, it waits here for your yes.' : 'Reading your tracks…'}</p>
      )}
    </section>
  )
}

export default YouPage
