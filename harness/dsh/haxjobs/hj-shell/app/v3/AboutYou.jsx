// Plan 047 S4, from the drawing the owner approved (deliverables/047-redesign-the-places/s4-you.html): what Hax understands
// about the person, their record with what is wrong with each fact, and changing or putting back a fact where it stands.
import React, { useEffect, useRef, useState } from 'react'
import { useV3, getV3, reloadV3 } from './store.js'
import { Icon } from './icons.jsx'
import { showUndo } from './undo.js'
import { planOwner, youOwner } from '../live.js'
import { askBeside } from './side.js'
import { cleanLabel, modelRef, refAttrs } from './ask.js'
import { changeTitle, dayOf, groupsOf, undone, unsureOf, usesOf, workOf } from './you-page.js'

const sentence = (error) => { const t = String(error?.message ?? error).replace(/^(improve|answer): /, ''); return t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}` : 'That did not go through.' }
const Link = ({ children, ...p }) => <button type="button" className="hjy-link" {...p}>{children}</button>

/** One press at a time, with its error beside it. `press(what)` runs it and says whether it went through. */
function usePress() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const press = async (what) => {
    if (busy) return false
    setBusy(true); setError(null)
    try { return (await what()) ?? true } catch (e) { setError(sentence(e)); if (e?.changed || /changed since/.test(e?.message)) reloadV3(['you']).catch(() => {}); return false } finally { setBusy(false) }
  }
  return { busy, error, press, clear: () => setError(null) }
}
/** A press on a fact: the answer is the whole page as it now stands, so every part of it agrees. */
async function save(body) {
  const out = await youOwner(body)
  getV3().data.you = out.you
  await reloadV3(['plan', 'foryou']).catch(() => {})
  return out
}
const undoChange = async (path) => { const c = undone(getV3().data.you, path); if (c) await save({ action: 'undo', path, revision: c.revision }) }
const tellHax = (text) => askBeside({ key: 'record', label: 'Your record' }, text)

export function AboutYou({ you, found, clearFound }) {
  const state = useV3()
  const [open, setOpen] = useState(() => new Set())
  const [fact, setFact] = useState(null)
  const [filter, setFilter] = useState('all')
  const [find, setFind] = useState('')
  const ask = useRef(null), record = useRef(null)
  const show = (f) => { setFilter('all'); setFind(''); setOpen((s) => new Set(s).add(f.group).add(`${f.group}:more`)); setFact(f.id) }
  useEffect(() => {
    if (!found) return undefined
    show(found)
    const t = setTimeout(() => { record.current?.querySelector(`[data-fact="${CSS.escape(found.id)}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }); clearFound?.() }, 80)
    return () => clearTimeout(t)
  }, [found])
  const flip = (id) => setOpen((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const groups = groupsOf(you, { filter, find })
  const shownGroups = groups.filter((g) => g.main.length || g.more.length)
  const waiting = (state.data.plan?.questions ?? []).filter((q) => !q.answered)
  const checks = you.facts.filter((f) => f.check).length
  return (
    <>
      <Glance you={you} onAsk={() => { ask.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); ask.current?.querySelector('button, textarea')?.focus({ preventScroll: true }) }}
        onCheck={() => { setFind(''); setFilter('check'); record.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }} />
      {waiting.length ? <div ref={ask}><Ask questions={waiting} /></div> : null}
      {you.old.length ? <OldCopies old={you.old} /> : null}
      <section ref={record} className="hjy-record" aria-label="Your record">
        <div className="hjy-bar">
          <h2>Your record</h2>
          <span className="hjy-small">{checks ? `${checks} to check` : 'Nothing to check'}</span>
          <span className="spacer" />
          {[['all', 'All'], ['check', 'To check'], ['new', 'Changed lately']].map(([k, l]) => <button key={k} type="button" className={`hjy-pill${filter === k ? ' on' : ''}`} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>)}
          <input className="hjy-find" type="search" placeholder="Search" aria-label="Search your record" value={find} onChange={(e) => setFind(e.target.value)} />
        </div>
        {shownGroups.length ? shownGroups.map((g) => {
          const shown = g.narrowed || open.has(g.id)
          return (
            <div className={`hjy-group${shown ? ' is-open' : ''}`} key={g.id}>
              <button type="button" className="hjy-head" aria-expanded={shown} disabled={g.narrowed} onClick={() => flip(g.id)}>
                <span className="hjy-main"><b>{g.title}</b><span>{g.brief}</span></span>
                {g.check ? <span className="hjy-chip warn">{g.check} to check</span> : null}
                {g.narrowed ? null : <Icon name="chev" size={14} />}
              </button>
              {shown ? <>
                {g.main.map((f) => <Fact key={f.id} f={f} open={fact === f.id} onOpen={() => setFact(fact === f.id ? null : f.id)} />)}
                {!g.main.length && !g.more.length ? <p className="hjy-none">Nothing here yet. Tell Hax, or add a document.</p> : null}
                {g.more.length ? open.has(`${g.id}:more`)
                  ? g.more.map((f) => <Fact key={f.id} f={f} open={fact === f.id} onOpen={() => setFact(fact === f.id ? null : f.id)} />)
                  : <p className="hjy-more"><Link onClick={() => flip(`${g.id}:more`)}>Show {g.more.length} more</Link> <span className="hjy-small">Mostly used on forms</span></p> : null}
              </> : null}
            </div>
          )
        }) : <p className="hjy-none">{find.trim() ? 'Nothing in your record says that.' : filter === 'check' ? 'Nothing needs checking.' : 'Nothing in your record yet. Tell Hax, or add a document.'}</p>}
      </section>
      <Work you={you} />
      <Changes you={you} />
    </>
  )
}

function Glance({ you, onAsk, onCheck }) {
  const { who, want, proof } = you.glance
  const unsure = unsureOf(you)
  return (
    <section className="hjy-glance" aria-label="What Hax understands about you">
      <h2>What Hax understands about you</h2>
      <dl>
        {who ? <div><dt>Who you are</dt><dd>{who}</dd></div> : null}
        {want ? <div><dt>What you want</dt><dd>{want}</dd></div> : null}
        {proof ? <div><dt>Your strongest proof</dt><dd>{proof.text}{proof.from ? <small>{proof.from}</small> : null}</dd></div> : null}
        {!unsure.none ? <div className="is-unsure"><dt>What Hax is not sure of</dt><dd>
          {unsure.lines.map((l) => <p key={l}>{/[.?!]$/.test(l) ? l : `${l}.`}</p>)}
          {unsure.ask ? <Link onClick={onAsk}>{unsure.ask === 1 ? 'Answer it' : `Answer ${unsure.ask} questions`}</Link> : null}
          {unsure.stale ? <Link onClick={onCheck}>See what to check</Link> : null}
        </dd></div> : null}
        {!who && !want && !proof && unsure.none ? <p className="hjy-glance-empty">Nothing yet. Start with Hax, or add a document, and this will show what Hax understands.</p> : null}
      </dl>
    </section>
  )
}

/** One question at a time. The same questions show in the chat; answering in either place closes both. */
function Ask({ questions }) {
  const [skip, setSkip] = useState(0)
  const [typing, setTyping] = useState(false)
  const [words, setWords] = useState('')
  const [sent, setSent] = useState(null)
  const { busy, error, press, clear } = usePress()
  const q = questions[skip % questions.length]
  useEffect(() => { setTyping(false); setWords(''); clear() }, [q.id])
  const say = (decision, more = {}) => press(async () => { await planOwner({ action: 'answer', id: q.id, decision, ...more }); await reloadV3(['plan', 'you', 'foryou']) })
  const send = (e) => {
    e.preventDefault()
    const text = words.trim()
    if (!text) return
    if (q.can_say) say('changed', { words: text })
    else press(async () => { await tellHax(`You asked: "${q.question}"\n\n${text}`); setSent(q.id) })
  }
  const open = typing || (!q.better && sent !== q.id)
  return (
    <section className="hjy-ask" aria-label="Hax needs to know">
      <span className="hjy-small">Hax needs to know{questions.length > 1 ? `. ${questions.length - 1} more after this` : ''}</span>
      <h3>{q.question}</h3>
      <p>{q.matters}</p>
      {q.better ? <div className="hjy-two"><div><small>{q.guess ? 'Hax worked this out, you never said it' : 'Your record says'}</small><p>{q.now ?? 'Nothing yet'}</p></div><div><small>Hax would write</small><p>{q.better}</p></div></div> : null}
      {sent === q.id ? <p className="hjy-small" role="status">Hax has your answer and is saving it. This closes when it is saved.</p> : null}
      {open ? (
        <form onSubmit={send}>
          <textarea rows={2} aria-label="Your answer" autoFocus={typing} placeholder={typing ? '' : 'Say it in your own words'} value={words} onChange={(e) => setWords(e.target.value)} />
          <div className="hjy-acts"><button type="submit" className="btn primary" disabled={busy || !words.trim()}>{q.can_say ? 'Save my words' : 'Answer'}</button>
            {typing ? <button type="button" className="btn quiet" onClick={() => setTyping(false)}>Cancel</button> : null}
            {!typing && questions.length > 1 ? <button type="button" className="btn quiet" onClick={() => setSkip(skip + 1)}>Not now</button> : null}
            {!typing ? <button type="button" className="btn quiet" disabled={busy} onClick={() => say('no')}>Do not ask again</button> : null}</div>
        </form>
      ) : (
        <div className="hjy-acts">
          {q.better ? <button type="button" className="btn primary" disabled={busy} onClick={() => say('yes')}>Yes, that is right</button> : null}
          {q.better && q.can_say ? <button type="button" className="btn ghost" disabled={busy} onClick={() => { setWords(q.better); setTyping(true) }}>Not quite</button> : null}
          {q.better ? <button type="button" className="btn quiet" disabled={busy} onClick={() => say('no')}>{q.now ? 'Leave it as it is' : 'Leave it out'}</button> : null}
          {questions.length > 1 ? <button type="button" className="btn quiet" onClick={() => setSkip(skip + 1)}>Not now</button> : null}
        </div>
      )}
      {error ? <p className="hjy-error" role="alert">{error}</p> : null}
    </section>
  )
}

/** Papers not sent yet that still say something the record no longer does. Hax puts them right; none is used until then. */
function OldCopies({ old }) {
  const [all, setAll] = useState(false)
  const [asked, setAsked] = useState(false)
  const { busy, error, press } = usePress()
  const shown = all ? old : old.slice(0, 3)
  return (
    <section className="hjy-old" aria-label="Old copies">
      <h3>{old.length === 1 ? 'One saved line still says' : `${old.length} saved lines still say`} something old</h3>
      <ul>{shown.map((c) => <li key={c.id}><b>{c.name}</b><span>"{c.says}"</span></li>)}</ul>
      {old.length > shown.length ? <Link onClick={() => setAll(true)}>Show {old.length - shown.length} more</Link> : null}
      <div className="hjy-acts">
        <button type="button" className="btn primary" disabled={busy || asked} onClick={() => press(async () => { await tellHax(`${old.length === 1 ? 'One saved line still says' : `${old.length} saved lines still say`} something my record no longer does. Put ${old.length === 1 ? 'it' : 'them'} right. Change nothing else, and don't send anything.`); setAsked(true) })}>{asked ? 'Hax is on it' : 'Ask Hax to put this right'}</button>
        <span className="hjy-small">Hax will not use {old.length === 1 ? 'it' : 'them'} until then. Nothing here has been sent.</span>
      </div>
      {error ? <p className="hjy-error" role="alert">{error}</p> : null}
    </section>
  )
}

function Fact({ f, open, onOpen }) {
  const { busy, error, press } = usePress()
  const id = `hjy-${f.id.replace(/[^a-z0-9]+/gi, '-')}`
  const single = f.parts.length === 1
  return (
    <div className={`hjy-fact${open ? ' is-open' : ''}${f.ended ? ' is-ended' : ''}`} data-fact={f.id} {...refAttrs(modelRef(f.id), `You: ${cleanLabel(f.label, 90)}`)}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen}>
        <span className="k">{f.label}</span><span className="v">{f.value}</span>
        <span className={`d${f.check ? ' warn' : ''}`}>{f.check ?? (f.updated ? `Updated ${dayOf(f.updated)}` : f.confirmed ? `Confirmed ${dayOf(f.confirmed)}` : '')}</span><Icon name="chev" size={13} />
      </button>
      {open ? (
        <div className="hjy-in" id={id}>
          {single ? <Part part={f.parts[0]} bare /> : f.parts.length ? <div className="hjy-parts">{f.parts.map((p) => <Part key={p.path} part={p} />)}</div> : null}
          <dl>
            <dt>Came from</dt><dd>{f.source}</dd>
            {f.confirmed ? <><dt>Confirmed</dt><dd>{dayOf(f.confirmed)}</dd></> : null}
            {f.later ? <><dt>Next</dt><dd>{f.later}</dd></> : null}
            <dt>Would change if</dt><dd>{f.changes}</dd>
            {f.limit ? <><dt>Hax uses it</dt><dd>{f.limit}</dd></> : null}
            <dt>Used in</dt><dd>{usesOf(f).length ? usesOf(f).map((u) => <span key={u}>{u}</span>) : 'Nothing yet'}</dd>
            {f.old.length ? <><dt>Still old in</dt><dd className="warn">{f.old.slice(0, 4).map((c) => <span key={c.id}>{c.name}</span>)}{f.old.length > 4 ? <span>and {f.old.length - 4} more</span> : null}</dd></> : null}
          </dl>
          <div className="hjy-acts">
            {f.confirm ? <button type="button" className="btn ghost" disabled={busy} onClick={() => press(() => save({ action: 'confirm', path: f.confirm }))}>Still true</button> : null}
            <button type="button" className="btn ghost" onClick={() => globalThis.dispatchEvent(new CustomEvent('haxjobs:ask-hax', { detail: { quote: `${f.label}: ${f.value}`, label: 'Your record', refs: [{ ref: modelRef(f.id), label: f.label }] } }))}>Ask Hax about it</button>
          </div>
          {error ? <p className="hjy-error" role="alert">{error}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

const HINT = { day: 'A month and a year, or "now"', lines: 'One on each line' }
/** One value and its own way of changing it. A value with several parts goes through Hax, who keeps its shape. */
function Part({ part: p, bare = false }) {
  const [text, setText] = useState(null)
  const { busy, error, press, clear } = usePress()
  const long = p.edit && (p.edit.how === 'lines' || p.edit.text.length > 60)
  const Box = long ? 'textarea' : 'input'
  const done = async (e) => {
    e.preventDefault()
    if (await press(() => save({ action: 'change', path: p.path, text, was: p.edit.text }))) {
      setText(null)
      showUndo({ text: 'Saved to your record.', undo: () => undoChange(p.path) })
    }
  }
  const change = p.edit ? <Link onClick={() => { clear(); setText(p.edit.text) }}>Change</Link> : null
  if (text === null) return bare ? (change ? <p className="hjy-change"><button type="button" className="btn ghost" onClick={() => setText(p.edit.text)}>Change it</button></p> : null) : <div className="hjy-part"><span className="k">{p.label}</span><span className="v">{p.value}</span>{change}</div>
  return (
    <form className="hjy-edit" onSubmit={done}>
      <label><span>{p.label}</span><Box {...(long ? { rows: Math.min(8, Math.max(2, Math.ceil(text.length / 80), text.split('\n').length)) } : {})} value={text} autoFocus onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setText(null) }} /></label>
      {HINT[p.edit.how] ? <p className="hjy-small">{HINT[p.edit.how]}</p> : null}
      <div className="hjy-acts"><button type="submit" className="btn primary" disabled={busy || !text.trim() || text.trim() === p.edit.text.trim()}>Save</button><button type="button" className="btn quiet" onClick={() => setText(null)}>Cancel</button></div>
      {error ? <p className="hjy-error" role="alert">{error}</p> : null}
    </form>
  )
}

function Work({ you }) {
  const { ready, waiting } = workOf(you)
  return (
    <section className="hjy-work" aria-label="What Hax can do with this">
      <h2>What Hax can do with this</h2>
      {ready.length ? <div className="hjy-ready"><p>Find jobs and write applications for you in: {ready.join(', ')}.</p><span className="ok">Ready</span></div> : null}
      {waiting.map((w) => <div className="hjy-ready" key={w.id}><p><b>{w.name}</b>{w.needs}.</p><span className="warn">Needs you</span></div>)}
      {!you.work.length ? <p className="hjy-none">Tell Hax what work you want, and it can start looking.</p> : null}
    </section>
  )
}

function Changes({ you }) {
  const [more, setMore] = useState(false)
  const { busy, error, press } = usePress()
  const list = more ? you.changes : you.changes.slice(0, 5)
  return (
    <details className="hjy-changes" aria-label="What changed">
      <summary><h2>What changed</h2><span className="hjy-small">{you.changes.length} entr{you.changes.length === 1 ? 'y' : 'ies'}</span></summary>
      {list.map((c) => (
        <div className="hjy-chg" key={c.id}>
          <div><b>{changeTitle(c)}</b><time>{dayOf(c.on)}</time>{c.can_undo ? <Link disabled={busy} onClick={() => press(() => save({ action: 'undo', path: c.path, revision: c.revision }))}>Undo</Link> : null}</div>
          {c.was ? <p className="was">{c.was}</p> : null}
          {c.now && c.now !== c.about ? <p>{c.now}</p> : null}
          {c.why ? <p className="why">{/[.!?]$/.test(c.why) ? c.why : `${c.why}.`}</p> : null}
        </div>
      ))}
      {!you.changes.length ? <p className="hjy-none">Nothing yet. Every change is kept here, whoever made it.</p> : null}
      {error ? <p className="hjy-error" role="alert">{error}</p> : null}
      {you.changes.length > list.length ? <Link onClick={() => setMore(true)}>Show {you.changes.length - list.length} more</Link> : null}
    </details>
  )
}
