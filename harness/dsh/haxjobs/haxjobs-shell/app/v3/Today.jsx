// Plan 033 S2: Today, the conversation with Hax. The morning, the one ask that needs the person, the opportunity cards
// and Hax's live messages; the composer sends through DSH's own session input actions. For you is the sheet over it.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob, openWatch } from './store.js'
import { shapeForyou, parseQuestionId, isPrefixReply } from '../foryou.js'
import { answerQuestion, op } from '../live.js'
import { threadItems } from '../thread.js'
import { answerForYouNeed } from './ForYou.jsx'

const KINDS = ['today', 'hax', 'you', 'time', 'action', 'live', 'view', 'deck', 'card', 'browser', 'error']
const longDay = () => {
  try { return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) } catch { return '' }
}
const openForYou = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-foryou')) } catch { /* ignore */ } }
const OPEN_PLACE = (place) => { const key = { search: 'haxjobs-search', jobs: 'haxjobs-jobs', job: 'haxjobs-jobs', people: 'haxjobs-people', you: 'haxjobs-you', work: 'haxjobs-desk', team: 'haxjobs-team' }[place] || 'haxjobs-jobs'; goPlace(key) }

function Paragraphs({ text }) {
  const parts = String(text ?? '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  return parts.map((p, i) => <p key={i}>{p.split('\n').map((line, j) => <React.Fragment key={j}>{j ? <br /> : null}{line}</React.Fragment>)}</p>)
}

function HaxMessage({ text, time, children }) {
  return (
    <div className="msg hax">
      <span className="msg-avatar" aria-hidden="true"><Mark size={26} /></span>
      <div className="msg-body">
        <div className="msg-name">Hax{time ? <time>{time}</time> : null}</div>
        {text ? <Paragraphs text={text} /> : null}
        {children}
      </div>
    </div>
  )
}

function ChoiceFence({ code, onSend }) {
  const options = String(code ?? '').split('\n').map((l) => l.replace(/^\s*-\s*/, '').trim()).filter(Boolean)
  if (!options.length) return null
  return (
    <div className="ask-acts">
      {options.map((o) => <button key={o} type="button" className="btn small ghost" onClick={() => onSend(o)}>{o}</button>)}
    </div>
  )
}

function Fence({ it, onSend }) {
  const lang = String(it.lang ?? '').toLowerCase()
  if (lang === 'choice') return <ChoiceFence code={it.code} onSend={onSend} />
  if (lang === 'schedule') {
    const n = Number(String(it.code ?? '').trim())
    return <div className="ask-card"><div className="ask-q">The next {Number.isFinite(n) && n > 0 ? n : 2} days</div><p className="need-say">Hax will look again at the next watch, in the morning and the evening.</p></div>
  }
  if (lang === 'roles') {
    const ids = String(it.code ?? '').split('\n').map((l) => l.trim()).filter(Boolean).slice(1)
    return (
      <div className="ask-card">
        <div className="ask-q">{it.meta || 'Roles worth a look'}</div>
        <div className="need-acts">{ids.slice(0, 8).map((id) => <button key={id} type="button" className="btn small ghost" onClick={() => OPEN_PLACE('jobs')}>{id}</button>)}</div>
      </div>
    )
  }
  if (lang === 'role') {
    return <div className="ask-card"><div className="ask-q">{it.meta || String(it.code ?? '').trim()}</div><div className="need-acts"><button type="button" className="btn small ghost" onClick={() => OPEN_PLACE('job')}>Open the job</button></div></div>
  }
  if (lang === 'deck') return <div className="ask-card"><div className="ask-q">What needs you</div><p className="need-say">See For you for the list; Hax keeps it in one place.</p><div className="need-acts"><button type="button" className="btn small primary" onClick={openForYou}>Open For you</button></div></div>
  if (lang === 'preview') return <pre className="v3-fence">What would go out is in A job, with each line traced.</pre>
  if (lang === 'pack') return <div className="ask-card"><div className="ask-q">Checked and packed</div><div className="need-acts"><button type="button" className="btn small ghost" onClick={() => OPEN_PLACE('jobs')}>Open Jobs</button></div></div>
  return <pre className="v3-fence">{it.code}</pre>
}

function ActionRow({ it }) {
  const body = it.body ?? {}
  return (
    <details className="v3-act">
      <summary><Icon name="work" size={13} /><span>{it.text}</span><Icon name="chev" size={14} /></summary>
      <div className="v3-act-body">
        {body.kind === 'list' ? (body.rows ?? []).map((r, i) => (
          <div className="v3-act-line" key={r.id ?? i}><b>{r.title}</b>{r.sub ? <span>{r.sub}</span> : null}{r.detail ? <p>{r.detail}</p> : null}</div>
        )) : null}
        {body.kind === 'note' ? <p>{body.text}</p> : null}
        {body.kind === 'fields' ? (body.rows ?? []).map(([k, v], i) => <div className="v3-act-line" key={i}><b>{k}</b><span>{v}</span></div>) : null}
      </div>
    </details>
  )
}

function ThreadItem({ it, onSend }) {
  if (it.kind === 'say') return <HaxMessage text={it.text} />
  if (it.kind === 'you') return <div className="msg you"><div className="bubble">{it.text}</div></div>
  if (it.kind === 'time') return <div className="v3-time"><span>{it.text}</span></div>
  if (it.kind === 'action') return <ActionRow it={it} />
  if (it.kind === 'live') return <HaxMessage text={`Hax is working…${it.steps?.length ? ` (${it.steps[it.steps.length - 1]})` : ''}`} />
  if (it.kind === 'error') return <HaxMessage><p className="urgent-text">{it.text}</p></HaxMessage>
  if (it.kind === 'view') return <div className="v3-view"><Fence it={it} onSend={onSend} /></div>
  return null
}

/** The one ask in Today: the most urgent need, answerable here; the rest live in For you. */
function AskCard({ need, onChanged }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)
  if (!need) return <div className="calm-line"><Icon name="check" size={14} /> <span>Nothing urgent right now</span></div>
  const isQuestion = String(need.id).startsWith('question:')
  const primary = (need.answers ?? []).find((a) => a?.primary) ?? (need.answers ?? [])[0]
  const more = (need.answers ?? []).length - (primary ? 1 : 0)
  const submit = async (answer) => {
    setNote(null); setBusy(true)
    try {
      const out = await answerForYouNeed(need, answer, { setReply: (id, v) => setText(v) })
      if (!out.ok) setNote('That did not finish. Try again when you can.')
      else onChanged?.()
    } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: could not answer', e) } finally { setBusy(false) }
  }
  const send = async (event) => {
    event?.preventDefault()
    const clean = text.trim()
    if (!clean) return
    setNote(null); setBusy(true)
    try {
      const q = parseQuestionId(need.id)
      if (q) await answerQuestion({ ...q, text: clean })
      else await submit({ reply: clean })
      setText('')
    } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: could not send the answer', e) } finally { setBusy(false) }
  }
  return (
    <div className="ask-card">
      <div className="ask-meta">
        <Icon name="team" size={13} />
        <span>{[need.kind_label || 'Waiting', need.work && need.work !== need.title ? need.work : null].filter(Boolean).join(' · ')}</span>
        {need.when ? <span className={`due${need.urgent ? '' : ' quiet'}`}>{need.when}</span> : null}
      </div>
      <div className="ask-q">{need.title || need.say || need.work}</div>
      {need.say && need.say !== (need.title || need.work) ? <p className="need-say" style={{ marginTop: 8 }}>{need.say}</p> : null}
      {isQuestion && open ? (
        <form className="ask-form" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={need.reply_hint || 'Type your answer'} aria-label={need.reply_hint || 'Your answer'} />
          <button className="btn primary small" type="submit" disabled={!text.trim() || busy}>Send</button>
        </form>
      ) : (
        <div className="ask-acts">
          {isQuestion
            ? <button className="btn primary" type="button" onClick={() => setOpen(true)}>Answer</button>
            : <button className="btn primary" type="button" disabled={busy || !primary} onClick={() => primary && submit(primary)}>{primary?.label || 'Open it'}</button>}
          <button className="link" type="button" onClick={openForYou}>{(more > 0 ? `+${more} more · ` : '')}in For you</button>
        </div>
      )}
      {note ? <p className="need-say urgent-text" role="alert">{note}</p> : null}
    </div>
  )
}

function JobCard({ row }) {
  const [why, setWhy] = useState(false)
  const chips = []
  if (row.verdict) chips.push(row.verdict === 'APPLY' ? 'Fits' : row.verdict === 'MAYBE' ? 'Worth a look' : row.verdict)
  if (typeof row.score === 'number') chips.push(`Score ${row.score}`)
  if (row.place) chips.push(row.place)
  if (row.pay) chips.push(row.pay)
  const whyText = [row.answer, ...(row.flags ?? []).map((f) => typeof f === 'string' ? f : (f?.text || f?.label || f?.note || f?.kind || ''))].filter(Boolean).join(' · ')
  return (
    <div className="job-card">
      <h2>{row.company || 'A role'}{row.role ? `, ${row.role}` : ''}</h2>
      {row.found ? <div className="job-card-sub">Found {row.found.when || row.found.on}{row.found.via_label ? ` · ${row.found.via_label}` : ''}</div> : null}
      {chips.length ? <div className="chips">{chips.map((c, i) => <span className="chip" key={i}>{c}</span>)}</div> : null}
      <div className="job-card-acts">
        <button className="btn primary" type="button" onClick={() => (row.app_id ? openJob(row.app_id) : OPEN_PLACE('jobs'))}>Open the job</button>
        <button className="btn quiet" type="button" aria-expanded={why} onClick={() => setWhy((v) => !v)}>{why ? 'Less' : 'Why'}</button>
      </div>
      {why ? <p className="job-card-why">{whyText || 'The check and the facts are on the job.'}</p> : null}
    </div>
  )
}

export function V3Today({ useChat, useSession, inputActions, currentId, onSelect, onNew }) {
  const state = useV3()
  const data = state.data
  const [draft, setDraft] = useState('')
  const [note, setNote] = useState(null)
  const [building, setBuilding] = useState(false)
  const [morningError, setMorningError] = useState(null)
  const endRef = useRef(null)
  const shape = useMemo(() => shapeForyou(data.foryou), [data.foryou])
  const useChatSafe = typeof useChat === 'function' ? useChat : () => null
  const useSessionSafe = typeof useSession === 'function' ? useSession : () => null
  const order = useChatSafe((s) => s?.order) ?? []
  const nodes = useChatSafe((s) => s?.nodes) ?? null
  const running = useSessionSafe((s) => s?.running) ?? false

  useEffect(() => { loadV3().catch(() => {}) }, [])

  const liveItems = useMemo(() => {
    try { return threadItems({ order, node: (key) => nodes?.get?.(key), running, staticThread: null }) } catch { return [] }
  }, [order, nodes, running])

  const morning = data.morning
  const morningReady = state.loaded || morning != null
  const ask = shape.needsActive[0] ?? null
  const newJobs = Array.isArray(data.jobsNew?.rows) ? data.jobsNew.rows : []
  const opportunity = newJobs.find((r) => r.verdict !== 'SKIP') ?? newJobs[0] ?? null

  const send = (text) => {
    const clean = String(text ?? '').trim()
    if (!clean) return
    if (!inputActions) { setNote('The chat is not ready yet.'); return }
    try {
      inputActions.setDraft(clean)
      inputActions.submit()
      setNote(null)
    } catch (e) { setNote('The message could not be sent.'); console.warn('haxjobs: could not send', e) }
  }
  const submit = (event) => {
    event?.preventDefault()
    const clean = draft.trim()
    if (!clean) return
    send(clean)
    setDraft('')
  }
  const onKey = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit(event) }
  }

  const buildMorning = async () => {
    if (building) return
    setBuilding(true); setMorningError(null)
    try {
      await op({ op: 'morning_build' })
      await reloadV3(['morning', 'today', 'foryou', 'jobsNew', 'watch'])
    } catch (e) { setMorningError('The morning could not be built. Try again when you can.'); console.warn('haxjobs: morning build failed', e) } finally { setBuilding(false) }
  }

  const first = state.person.first || 'You'
  let morningText = morning?.text
  if (!morningText) {
    // The watch's own inbox for today is the count of roles that came in (the fallback says nothing when no watch has
    // looked); report.roles.found counts roles scored in the last day, a different thing.
    const watchToday = Number(data.watch?.today?.record?.found ?? 0) || 0
    const scored = Number(data.today?.report?.roles?.found ?? 0) || 0
    const found = watchToday || scored
    const bits = []
    if (found) bits.push(`${found} new role${found === 1 ? '' : 's'} came in`)
    if (shape.counts.needs) bits.push(`${shape.counts.needs} ${shape.counts.needs === 1 ? 'thing needs' : 'things need'} you`)
    morningText = `Morning, ${first}.${bits.length ? ` ${bits.join('; ')}.` : ''}`
  }

  const statusText = shape.counts.needs
    ? `${shape.counts.needs} waiting on you${shape.urgent ? ` · ${shape.urgent} urgent` : ''}`
    : 'The track agents are quiet'

  const composer = (
    <footer className="dock">
      <div className="dock-inner">
        {note ? <p className="need-say urgent-text" role="alert">{note}</p> : null}
        <form className="composer" autoComplete="off" onSubmit={submit}>
          <span className="composer-mark" aria-hidden="true"><Mark size={24} /></span>
          <textarea rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onKey} placeholder="Message Hax" aria-label="Message Hax" />
          <button className="sendbtn" type="submit" aria-label="Send" disabled={!draft.trim()}><Icon name="enter" size={16} /></button>
        </form>
      </div>
    </footer>
  )

  return (
    <V3Frame title="Today" sub={longDay()} place="search" pageClass="chat-page" dock={composer}>
      <div className="chat">
        <button className="live-chip" type="button" onClick={() => goPlace('haxjobs-desk')}>
          <span className={`sdot ${shape.urgent ? 'is-urgent' : shape.counts.needs ? 'is-wait' : 'is-quiet'}`} aria-hidden="true" />
          <span>{statusText}</span>
          <Icon name="chevR" size={13} />
        </button>
        <div className="thread">
          <HaxMessage text={morningText} time={morning?.when || null} />
          {morning ? (
            <>
              <div className="morning-tools">
                <span>Watch tower checks your boards at 08:00 and 20:00</span>
                <button className="link" type="button" onClick={openWatch}>Watch tower</button>
                <button className="link" type="button" onClick={buildMorning} disabled={building}>{building ? 'Rebuilding…' : 'Rebuild morning'}</button>
              </div>
              {morningError ? <p className="need-say urgent-text" role="alert">{morningError}</p> : null}
            </>
          ) : !morningReady ? (
            <p className="calm-line">Opening your morning…</p>
          ) : (
            <section className="morning-start" aria-label="Your morning">
              <div className="morning-start-head">
                <span className="morning-start-ic" aria-hidden="true"><Icon name="today" size={16} /></span>
                <div>
                  <h2>Your morning is not built yet</h2>
                  <p>Hax builds it from your rules, what needs you and the watch inbox. Build it now to see what needs you and which jobs are worth a look.</p>
                </div>
              </div>
              <div className="morning-start-acts">
                <button className="btn primary" type="button" onClick={buildMorning} disabled={building}>{building ? 'Building your morning…' : "Build today's morning"}</button>
                <button className="btn ghost" type="button" onClick={openWatch}>Watch tower</button>
                <button className="btn quiet" type="button" onClick={openForYou}>For you</button>
              </div>
              <p className="morning-start-note"><b>How your morning works:</b> the watch checks your boards at 08:00 and 20:00 and new roles land in Jobs; the morning gathers what needs you; then ask Hax anything in the box below.</p>
              {morningError || state.errors.morning ? <p className="need-say urgent-text" role="alert">{morningError || 'Your morning could not be read. Build it again to refresh it.'}</p> : null}
            </section>
          )}
          <AskCard need={ask} onChanged={() => reloadV3(['foryou', 'today', 'jobsNew'])} />
          {opportunity ? (
            <HaxMessage text="One worth your time:">
              <JobCard row={opportunity} />
            </HaxMessage>
          ) : null}
          {liveItems.map((it, i) => <ThreadItem key={i} it={it} onSend={send} />)}
          <div ref={endRef} />
        </div>
      </div>
    </V3Frame>
  )
}

export default V3Today
