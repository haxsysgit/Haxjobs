// Plan 048 slice 7 (owner, 23 December): strategies happen in the Hax chat. Hax puts one in the conversation as a card,
// with a question about the person's record or how things are going beside it; the whole plan opens as a page next to the
// chat. Every word of a strategy comes from the read, and every press goes through the person's own route.
import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useV3, reloadV3, getV3 } from './v3/store.js'
import { showUndo } from './v3/undo.js'
import { homeSession } from './store.js'
import { CardHead, useFold } from './v3/Fold.jsx'
import { Icon } from './v3/icons.jsx'
import { planOwner, sendReply } from './live.js'
import { DAYS, LIVE, REQUIREMENT_WORD, asChanged, changeList, changeMarks, changeMessage, changeStage, changedLines, closePlan, dayWords, expectWords, judgeWords, openPlan, listWords, markList, planOpen, planShown, seenNext, splitCardId, standing, stepGroups, subscribePlanOpen, versionWords, yoursNow, endedWord } from './plan.js'
import { refreshArtifacts } from './artifact-store.js'
import { snapshotOfPlan, versionDiff, versionsOf } from './artifact-format.js'

const plainError = (error) => { const t = String(error?.message ?? error).replace(/^(strategy|improve): /, ''); return t ? `${t[0].toUpperCase()}${t.slice(1)}${/[.!?]$/.test(t) ? '' : '.'}` : 'That did not go through.' }
const endDot = (text) => (/[.!?]$/.test(text) ? text : `${text}.`)

/** One press at a time, with its own error beside it. */
function usePress() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const press = async (body) => {
    if (busy) return false
    setBusy(true); setError(null)
    try {
      const out = await planOwner(body)
      // Needs you asks the same question, so it is read again too.
      await reloadV3(['plan', 'foryou'])
      if (out?.unkept) showUndo({ text: 'Your choice is saved. It could not be added to your record.' })
      else if (out?.told === false) showUndo({ text: 'Saved. Hax could not be reached just now, so send a message when you are ready.' })
      else if (out?.also?.length) showUndo({ text: `Also paused, because it builds on this: ${out.also.join(', ')}` })
      return out ?? true
    } catch (e) {
      setError(plainError(e))
      reloadV3(['plan']).catch(() => {})
      return false
    } finally { setBusy(false) }
  }
  return { busy, error, press }
}

const seenKey = (id) => `haxjobs.plan-seen.${getV3().person.id}.${id}`
/** What changed since the person last saw this strategy, kept across a reload. */
function useChanged(strategy) {
  let seen = null
  try { seen = JSON.parse(globalThis.localStorage?.getItem(seenKey(strategy.id)) ?? 'null') } catch { seen = null }
  const next = seenNext(seen, strategy)
  useEffect(() => { try { globalThis.localStorage?.setItem(seenKey(strategy.id), JSON.stringify(next)) } catch { /* storage may be off */ } }, [strategy.id, next.base, next.latest])
  return changedLines(strategy, next)
}

function ConnectionCheck() {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const check = async () => {
    if (busy) return
    setBusy(true); setNote(null)
    try {
      await reloadV3(['plan', 'connections'])
      const browser = getV3().data.connections?.browser
      setNote(browser?.connected ? 'Chrome is connected.' : browser?.profile === 'HaxjobsDev' ? 'Checked just now. The development app uses its temporary browser.' : 'Checked just now. Chrome is still not connected. Install the HaxJobs extension in Chrome, keep it open, then try again.')
    } catch {
      setNote('Could not check Chrome just now. Try again.')
    } finally { setBusy(false) }
  }
  return (
    <div className="hjp-connect-acts">
      <button type="button" className="btn small primary" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check again'}</button>
      {note ? <span className="hjp-connect-note" role="status">{note}</span> : null}
    </div>
  )
}

/** What a plan needs, before the steps it needs it for. Every plan reads the same list in the talk and on its page. */
function Requirements({ s }) {
  if (!s.requirements?.length) return null
  return (
    <section className="hjp-connect hjp-reqs" aria-label="What this plan needs">
      <h2>What this plan needs</h2>
      <ul className="hjp-req-list">
        {s.requirements.map((x) => (
          <li key={x.key} className={`hjp-req is-${x.state}`}>
            <div className="hjp-req-head"><b>{x.label}</b><span>{REQUIREMENT_WORD[x.state] ?? x.state}</span></div>
            {x.detail ? <p>{x.detail}</p> : null}
            {x.action && x.action !== x.detail ? <p className="hjp-req-action">{x.action}</p> : null}
          </li>
        ))}
      </ul>
      {s.requirements.some((x) => x.kind === 'connection' && x.state === 'missing') ? <ConnectionCheck /> : null}
    </section>
  )
}

function Words({ k, changed, children }) {
  if (!(k in changed)) return children
  return <>{changed[k] ? <><s>{changed[k]}</s> </> : null}<ins>{children}</ins></>
}

function Fold({ tone = '', children, action = null }) {
  return <div className={`hjp-fold ${tone}`} data-hj-live=""><span className="hjp-said">{children}</span>{action}</div>
}
const Link = ({ children, ...props }) => <button type="button" className="hjp-link" {...props}>{children}</button>
const Problem = ({ text }) => (text ? <p className="hjf-alert" role="alert">{text}</p> : null)

/** Shown while the read is on its way, or when it failed. */
function Waiting() {
  const { errors } = useV3()
  return errors.plan
    ? <div className="hjf hjf-card"><p className="hjf-note">This could not be opened just now.</p><div className="hjf-acts"><button type="button" className="hjf-btn ghost" onClick={() => reloadV3(['plan']).catch(() => {})}>Try again</button></div></div>
    : <div className="hjf hjf-card hjf-pending" role="status"><span className="hjf-pending-dot" aria-hidden="true" /><span>Opening…</span></div>
}

/** Agree, or why not yet and whose turn it is. */
function Decide({ s, press, busy, children = null }) {
  return (
    <>
      {s.waits ? <p className={`hjp-waits is-${s.waits.for}`}>{s.waits.says}</p> : null}
      <div className="hjf-acts">
        {s.ready ? <button type="button" className="hjf-btn primary" disabled={busy} onClick={() => press({ action: 'agree', id: s.id, version: s.version })}>{busy ? 'Saving…' : 'Agree'}</button> : null}
        {s.waits?.for === 'hax' ? <AskHax words={`Please finish "${s.title}" and have it checked, so I can agree to it.`}>Ask Hax to finish it</AskHax> : null}
        {children}
        <button type="button" className="hjf-btn quiet" disabled={busy} onClick={() => press({ action: 'refuse', id: s.id, version: s.version })}>Not for me</button>
      </div>
    </>
  )
}

function AskHax({ words, children }) {
  const [state, setState] = useState('')
  const send = async () => {
    setState('sending')
    try { await sendReply(words, homeSession.chosen()); setState('sent') } catch { setState('failed') }
  }
  return <button type="button" className="hjf-btn primary" disabled={state === 'sending' || state === 'sent'} onClick={send}>{state === 'sent' ? 'Asked' : state === 'failed' ? 'That did not send. Try again' : children}</button>
}

/** One thing only the person knows. Their press counts it once, or says which answer they pick; Undo takes it back. */
function Did({ s, mark, about = null, children }) {
  const { busy, error, press } = usePress()
  const [proof, setProof] = useState(null)
  const did = async (choice = null) => { const out = await press({ action: 'did', id: s.id, name: mark.name, about, ...(choice ? { choice } : {}) }); if (out?.proof) setProof({ id: out.proof, choice }) }
  const undo = async () => { if (await press({ action: 'undid', id: s.id, proof: proof.id })) setProof(null) }
  return (
    <span className="hjp-did">
      {proof
        ? <><span role="status">{proof.choice ? <>You chose: <b>{proof.choice}</b></> : 'Counted'}</span><Link disabled={busy} onClick={undo}>Undo</Link></>
        : mark.choices ? <span className="hjf-acts">{mark.choices.map((c) => <button key={c} type="button" className="hjf-btn ghost" disabled={busy} onClick={() => did(c)}>{c}</button>)}</span>
        : <button type="button" className="hjf-btn ghost" disabled={busy} aria-label={`Count one: ${mark.label}`} onClick={() => did()}>{children ?? 'Count one'}</button>}
      <Problem text={error} />
    </span>
  )
}

/** Agree to a waiting change, or keep the plan as it is. The same two answers on the card and at the foot of the page. */
function ChangeDecide({ s, children = null }) {
  const { busy, error, press } = usePress()
  const p = s.proposed
  return (
    <>
      {p.waits ? <p className={`hjp-waits is-${p.waits.for}`}>{p.waits.for === 'hax' ? 'Hax is still working on this change.' : p.waits.says}</p> : null}
      <div className="hjf-acts">
        {p.ready ? <button type="button" className="hjf-btn primary" disabled={busy} onClick={() => press({ action: 'agree', id: s.id, version: p.version })}>{busy ? 'Saving…' : 'Agree'}</button> : null}
        {p.waits?.for === 'hax' ? <AskHax words={`Please finish the waiting change to "${s.title}" and have it checked, so I can agree to it.`}>Ask Hax to finish it</AskHax> : null}
        <button type="button" className="hjf-btn ghost" disabled={busy} onClick={() => press({ action: 'drop_change', id: s.id, version: p.version })}>Keep my plan</button>
        {children}
      </div>
      <Problem text={error} />
    </>
  )
}

/** While a change waits, the card is only the change: one plan, one list, one answer. The plan as agreed carries on. */
function ChangeCard({ s }) {
  const [open, fold] = useFold(`plan:${s.id}:change:${s.proposed.version}`)
  const read = () => openPlan(s.id)
  return (
    <article className="hjf hjf-card hjj hjp hjp-change" data-hj-live="" aria-label={`Hax wants to change this plan: ${s.title}`}>
      <CardHead over={<><span>Plan</span><i aria-hidden="true">·</i><span>Hax</span></>} status={{ label: standing(s).words, tone: standing(s).tone, state: standing(s).tone === 'yours' ? 'pending' : undefined }} title={s.title} name={s.title} onTitle={read} titleHint="Read the whole plan" open={open} onFold={fold}>
        <p className="hjj-facts">Your plan carries on as it is until you agree.</p>
      </CardHead>
      {open ? (
        <div className="hjp-body">
          <ul className="hjp-list">{changeList(s, s.proposed).map((x) => <li key={x.says} className={x.warns ? 'is-warning' : ''}>{x.says}{x.small ? <small>{x.small}</small> : null}</li>)}</ul>
          <ChangeDecide s={s}><button type="button" className="hjf-btn quiet" onClick={read}>See the full plan</button></ChangeDecide>
        </div>
      ) : null}
    </article>
  )
}

/** What it has brought so far, what it cost, and what else shares its jobs. */
function Counts({ look }) {
  return (
    <>
      <dl className="hjp-counts">{look.signs.map((x) => <div key={x.id}><dt>{x.label}{x.expected ? <span className="hjp-expect">, we hoped for {x.expected}</span> : null}</dt><dd>{x.count}</dd></div>)}</dl>
      <p className="hjf-note">{look.cost.join('. ')}.</p>
      {look.shared.map((x) => <p className="hjf-note" key={x}>{x}</p>)}
      {look.owner_runs?.total ? <p className="hjf-note">Your own requests: {look.owner_runs.total} {look.owner_runs.total === 1 ? 'run' : 'runs'}, {look.owner_runs.actions} recorded {look.owner_runs.actions === 1 ? 'action' : 'actions'}. They are kept separate from this plan.</p> : null}
    </>
  )
}

/** Keep, change, pause or stop: the person's press decides, and they see what goes into their record first. */
function LookDecide({ s }) {
  const { busy, error, press } = usePress()
  const [record, setRecord] = useState(true)
  const [hours, setHours] = useState('')
  const { look } = s
  const decide = (choice) => press({ action: 'decide', id: s.id, version: s.version, choice, hours, record })
  return (
    <>
      <p className="hjp-suggests">Hax suggests: <b>{look.proposal_words.toLowerCase()}</b>.</p>
      <details className="hjp-more">
        <summary>Record this look back</summary>
        <label className="hjp-tick"><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /><span>Add this to my record, for me only: {look.learnt}</span></label>
        <small>The plan keeps its own note of this look back either way, and Hax can read it.</small>
        <label className="hjp-field is-row">Hours you put in, if you know<input type="number" min="0" max="1000" step="0.5" inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
      </details>
      <div className="hjf-acts">{look.choices.map(([choice, words], i) => <button type="button" key={choice} className={`hjf-btn ${i === 0 ? 'primary' : i === 1 ? 'ghost' : 'quiet'}`} disabled={busy} onClick={() => decide(choice)}>{words}</button>)}</div>
      <Problem text={error} />
    </>
  )
}

/** The look back, in the plan's own card: asked when the day comes or its own rule is met. */
function LookBack({ s }) {
  const marks = markList(s)
  return (
    <div className="hjp-body">
      <p><b>{s.look.title}.</b> {s.look.because}</p>
      <Counts look={s.look} />
      {marks.length ? (
        <details className="hjp-marks">
          <summary>Something not counted yet?</summary>
          {marks.map((mark) => <div key={mark.name}><span>{mark.label}</span><Did s={s} mark={mark} /></div>)}
        </details>
      ) : null}
      <LookDecide s={s} />
    </div>
  )
}

/**
 * An earlier plan block in the transcript. Plans now live on the artifact shelf and in the detail sheet; old messages
 * keep one quiet line with the real plan page link and never draw the old card or its review in the thread.
 */
export function LegacyPlanLine({ id: asked = '' }) {
  const { data } = useV3()
  const { id } = splitCardId(asked)
  if (!data.plan) return <Fold>Opening the plan…</Fold>
  const s = data.plan.strategies.find((x) => x.id === id) ?? null
  if (!s) return <Fold action={<Link onClick={() => openPlan()}>Open plans</Link>}>A plan from earlier in our talk</Fold>
  return <Fold action={<Link onClick={() => openPlan(s.id)}>Open plan</Link>}>Plan: <b>{s.title}</b></Fold>
}

function Steps({ icon, title, steps, tone = '', more = 0 }) {
  if (!steps.length) return null
  return (
    <div className={`jd-why ${tone}`}>
      <h4><Icon name={icon} size={13} /> {title}</h4>
      <ul>{steps.map((x) => <li key={x.id}>{x.label}{x.when ? <small>{x.when}</small> : null}</li>)}{more ? <li className="is-more">and {more} more {more === 1 ? 'step' : 'steps'}</li> : null}</ul>
    </div>
  )
}

/** A plan, the same wherever it shows: in the talk, in the list of plans and when they ask how it is going. */
export function PlanCard({ s }) {
  return changeStage(s) === 'ready' ? <ChangeCard s={s} /> : <RunningCard s={s} />
}

/** The Kimi plan shape: the real goal, the next real step, three real steps and the real plan link. */
function PlanAnatomy({ s, mine, read, readLabel = 'Open the plan' }) {
  const groups = stepGroups(s)
  const all = [...groups.you, ...groups.hax, ...groups.yes]
  const steps = all.filter((x, i) => all.findIndex((y) => y.id === x.id) === i).slice(0, 3)
  const next = mine || steps.find((x) => !x.done?.count) || null
  if (!s.goal && !steps.length) return null
  return (
    <div className="hjk-plan">
      {s.goal ? <p className="hjk-plan-sum">{endDot(s.goal)}</p> : null}
      {next ? <div className="hjk-next"><span>Next</span><strong>{next.label}</strong></div> : null}
      {steps.length > 1 ? (
        <ol className="hjk-steps">
          {steps.map((x) => {
            const done = Boolean(x.done?.count)
            const now = x === mine
            return (
              <li key={x.id} className={done ? 'is-done' : now ? 'is-current' : 'is-waiting'}>
                <span className="hjk-step-mark" aria-hidden="true">{done ? <Icon name="check" size={12} /> : now ? <span className="hjk-step-dot" /> : <Icon name="clock" size={12} />}</span>
                <span><strong>{x.label}</strong><small>{x.who === 'you' ? 'You' : 'Hax'}</small></span>
              </li>
            )
          })}
        </ol>
      ) : null}
      {typeof read === 'function' ? <button type="button" className="hjk-open" onClick={read}>{readLabel}<Icon name="arrow" size={14} /></button> : null}
    </div>
  )
}

function RunningCard({ s }) {
  const { busy, error, press } = usePress()
  const changed = Object.keys(useChanged(s)).length
  const stands = standing(s)
  // Hax sends a paused plan because only they can start it again, so its button is never folded away.
  const [open, fold] = useFold(`plan:${s.id}:${s.status}`, stands.tone === 'yours' || s.status === 'paused')
  const read = () => openPlan(s.id)
  const canUndo = s.undo && (s.undo.action === 'agree' || s.undo.action === 'end' || (s.undo.action === 'update' && s.status === 'draft'))
  const undo = canUndo ? <Link disabled={busy} onClick={() => press({ action: 'undo', id: s.id, version: s.version, change_id: s.undo.id })}>Undo</Link> : null
  const looking = s.status === 'agreed' && Boolean(s.look?.open)
  const g = stepGroups(s)
  const mine = yoursNow(s)
  // Once it runs, "when you agree" is behind them.
  const once = (x) => (x.once && s.status !== 'draft' ? { ...x, when: x.chose ? `You chose: ${x.chose}` : x.done?.count ? 'Done' : 'Once' } : x)
  const readAll = <button type="button" className="hjf-btn ghost" onClick={read}>Read it all</button>
  return (
    <article className="hjf hjf-card hjj hjp" data-hj-live="" aria-label={s.title}>
      <CardHead over={<><span>Plan</span><i aria-hidden="true">·</i><span>Hax</span></>} status={{ label: stands.words, tone: stands.tone, state: stands.tone === 'yours' ? 'pending' : undefined }} title={s.title} name={s.title} onTitle={read} titleHint="Read the whole plan" open={open} onFold={fold}>
        <PlanAnatomy s={s} mine={mine} read={read} />
      </CardHead>
      {!open ? null : looking ? <LookBack s={s} /> : (
        <>
          {changed ? <p className="hjp-changed">Hax changed {changed} {changed === 1 ? 'line' : 'lines'} since you last read this. They are marked in the whole plan. {undo}</p> : null}
          <Requirements s={s} />
          <div className="jd-whys">
            <Steps icon="you" title="You do" steps={g.you.filter((x) => x !== mine).map(once)} />
            <Steps icon="play" title="Hax does" steps={g.hax.map(once)} more={g.more} tone="is-good" />
            <Steps icon="lock" title="Only with your yes" steps={g.yes.map(({ id, label }) => ({ id, label }))} tone="is-worry" />
            <Steps icon="guide" title="Could hold it back" steps={s.status === 'ended' ? [] : s.unsure.slice(0, 1).map((label) => ({ id: label, label }))} tone="is-unknown" />
          </div>
          {s.status === 'agreed' ? <dl className="hjp-counts">{s.signs.map((x) => <div key={x.id}><dt>{x.label}</dt><dd>{x.count ?? 0}</dd></div>)}</dl> : null}
          {mine ? <div className="hjp-mine"><span><b>Yours to do now</b>{mine.label}</span><Did s={s} mark={{ name: mine.mark, label: mine.label, choices: mine.choices }}>I did this</Did></div> : null}
          <footer className="hjj-foot">
            <p>{s.status === 'draft' ? s.waits?.says ?? 'Nothing starts until you agree.' : s.status === 'agreed' ? judgeWords(s) : s.status === 'paused' ? s.waits?.says ?? 'Nothing in it runs until you start it again.' : 'Nothing in it runs.'}</p>
            <span className="hjj-acts">
              {s.status === 'draft' ? <button type="button" className="hjf-btn quiet" disabled={busy} onClick={() => press({ action: 'refuse', id: s.id, version: s.version })}>Not for me</button> : null}
              {s.status === 'agreed' ? <button type="button" className="hjf-btn quiet" disabled={busy} onClick={() => press({ action: 'pause', id: s.id, version: s.version })}>Pause</button> : null}
              {readAll}
              {s.status === 'paused' ? <button type="button" className="hjf-btn primary" disabled={busy} onClick={() => press({ action: 'resume', id: s.id, version: s.version })}>Start again</button> : null}
              {s.status === 'draft' && s.waits?.for === 'hax' ? <AskHax words={`Please finish "${s.title}" and have it checked, so I can agree to it.`}>Ask Hax to finish it</AskHax> : null}
              {s.ready ? <button type="button" className="hjf-btn primary" disabled={busy} onClick={() => press({ action: 'agree', id: s.id, version: s.version })}>{busy ? 'Saving…' : 'Agree'}</button> : null}
            </span>
          </footer>
        </>
      )}
      {open && s.proposed ? <p className="hjp-undo">Hax is still working on a change to this plan.</p> : null}
      {open && undo && !changed ? <p className="hjp-undo">{undo} {s.undo.action === 'agree' ? 'your yes' : 'the last change'}</p> : null}
      <Problem text={error} />
    </article>
  )
}

function DraftDecide({ s }) {
  const { busy, error, press } = usePress()
  return <><Decide s={s} press={press} busy={busy} /><Problem text={error} /></>
}

/** The quiet History control in the detail sheet: versions and a short diff to the plan now. Older versions are read only. */
function PlanHistory({ artifact, current }) {
  const versions = versionsOf(artifact)
  return (
    <details className="hjp-history hja-history">
      <summary>History</summary>
      {versions.length ? (
        <ol className="hja-versions">
          {versions.map((v) => {
            const diff = versionDiff(v.snapshot, current ?? v.snapshot)
            return (
              <li key={`${v.version}-${v.at}`}>
                <p className="hja-version-head"><b>Version {v.version}</b><span>{versionWords(v.at)}</span></p>
                <p className="hja-version-say">{v.summary || 'Plan shown'}</p>
                {diff.length ? (
                  <ul className="hja-diff">
                    {diff.map((row) => <li key={row.label}><b>{row.label}</b> {row.from ? <s>{row.from}</s> : <span className="hja-none">Not set</span>} <ins>{row.to ?? 'Removed'}</ins></li>)}
                  </ul>
                ) : <p className="hja-same">Same as the plan now.</p>}
              </li>
            )
          })}
        </ol>
      ) : <p className="hja-same">No earlier versions yet.</p>}
    </details>
  )
}

/** The plan artifact on the shelf: the compact Kimi overview with its fold chevron. Opening it shows the detail sheet. */
export function PlanShelfCard({ artifact, onOpen }) {
  const { data, errors } = useV3()
  const id = splitCardId(artifact?.ref?.id ?? '').id
  const [open, fold] = useFold(`artifact:${artifact?.id ?? id}`, true)
  useEffect(() => { if (!data.plan) reloadV3(['plan']).catch(() => {}) }, [id, Boolean(data.plan)])
  if (!artifact) return null
  if (!data.plan) return errors.plan ? <div className="hjf hjf-card hja-plan-missing"><p className="hjf-note">This plan could not be read just now.</p></div> : null
  const s = data.plan.strategies.find((x) => x.id === id) ?? null
  if (!s || !LIVE.includes(s.status)) return null
  const stands = standing(s)
  return (
    <article className="hjf hjf-card hjj hjp hja-plan-card" data-hj-artifact-card={artifact.id} aria-label={s.title}>
      <CardHead over={<><span>Plan</span><i aria-hidden="true">·</i><span>Hax</span></>} status={{ label: stands.words, tone: stands.tone, state: stands.tone === 'yours' ? 'pending' : undefined }} title={s.title} name={s.title} onTitle={onOpen} titleHint="Open the plan" open={open} onFold={fold} />
      {open ? (
        <div className="hja-plan-card-body" onClick={(e) => { if (!e.target.closest('button, a')) onOpen?.() }}>
          <PlanAnatomy s={s} mine={yoursNow(s)} read={onOpen} readLabel="Open details" />
        </div>
      ) : null}
    </article>
  )
}

/** The plan in the artifact detail sheet: the real overview, review and decisions, Open plan and History. */
export function PlanArtifactSheet({ artifact, onClose = null }) {
  const { data, errors } = useV3()
  const id = artifact?.ref?.id ?? ''
  const s = data.plan?.strategies?.find((x) => x.id === id) ?? null
  useEffect(() => { if (!data.plan) reloadV3(['plan']).catch(() => {}) }, [id, Boolean(data.plan)])
  useEffect(() => { if (data.plan && (!s || !LIVE.includes(s.status))) onClose?.() }, [Boolean(data.plan), id, s?.status])
  useEffect(() => { if (s) refreshArtifacts().catch(() => {}) }, [s?.version, s?.status, Boolean(s?.look?.open), s?.proposed?.version])
  if (!data.plan && !errors.plan) return <p className="hja-plan-wait" role="status">Opening the plan…</p>
  if (!data.plan && errors.plan) return <div className="hja-plan-wait"><p>This plan could not be read just now.</p><button type="button" className="hjf-btn ghost" onClick={() => reloadV3(['plan']).catch(() => {})}>Try again</button></div>
  if (!s || !LIVE.includes(s.status)) return null
  const snap = snapshotOfPlan(s)
  const mine = yoursNow(s)
  const line = s.status === 'paused' ? s.waits?.says ?? 'Nothing in it runs until you start it again.' : judgeWords(s)
  const openFull = () => { onClose?.(); openPlan(s.id) }
  return (
    <article className="hja-plan-sheet" data-hj-artifact-sheet={artifact.id}>
      <PlanAnatomy s={s} mine={mine} read={null} />
      {s.look?.open ? <section className="hja-plan-section" aria-label="Looking back"><LookBack s={s} /></section> : null}
      {s.proposed ? (
        <section className="hja-plan-section" aria-label="A change to this plan">
          <h3 className="hja-plan-h">{changeStage(s) === 'ready' ? 'Hax wants to change this plan' : 'Hax is still working on a change'}</h3>
          {changeStage(s) === 'ready' ? (
            <>
              <ul className="hjp-list">{changeList(s, s.proposed).map((x) => <li key={x.says} className={x.warns ? 'is-warning' : ''}>{x.says}{x.small ? <small>{x.small}</small> : null}</li>)}</ul>
              <ChangeDecide s={s} />
            </>
          ) : <p className="hja-plan-note">Your plan carries on as it is until you agree.</p>}
        </section>
      ) : null}
      {s.status === 'draft' ? (
        <section className="hja-plan-section" aria-label="Your decision on this plan">
          {!s.waits ? <p className="hja-plan-note">Nothing starts until you agree.</p> : null}
          <DraftDecide s={s} />
        </section>
      ) : null}
      {mine ? <div className="hjp-mine"><span><b>Yours to do now</b>{mine.label}</span><Did s={s} mark={{ name: mine.mark, label: mine.label, choices: mine.choices }}>I did this</Did></div> : null}
      {!s.look?.open && !s.proposed && s.status !== 'draft' && line ? <p className="hja-plan-note">{line}</p> : null}
      <PlanHistory artifact={artifact} current={snap} />
      <footer className="hja-plan-foot">
        <button type="button" className="hjf-btn ghost" onClick={openFull}>Open plan<Icon name="arrow" size={14} /></button>
      </footer>
    </article>
  )
}

function Question({ q }) {
  const { busy, error, press } = usePress()
  const [typing, setTyping] = useState(false)
  const [words, setWords] = useState(q.better ?? '')
  const say = (decision, more = {}) => press({ action: 'answer', id: q.id, decision, ...more })
  if (q.answered) {
    const undo = q.answered.can_undo ? <Link disabled={busy} onClick={() => press({ action: 'unanswer', id: q.id })}>Undo</Link> : null
    return <><Fold tone={q.answered.now ? 'is-on' : ''} action={undo}>{q.answered.now ? <>Your record now says: <b>{q.answered.now}</b></> : q.now ? 'Your record stays as it was' : 'Left out of your record'}</Fold><Problem text={error} /></>
  }
  return (
    <section className="hjf hjf-card hjp-card" data-hj-live="" aria-label={q.question}>
      <h3>{q.question}</h3>
      {q.better || q.now ? (
        <div className="hjp-two">
          <div><small>{q.guess ? 'Hax worked this out, you never said it' : 'Your record says'}</small><p>{q.now ?? 'Nothing yet'}</p></div>
          {q.better ? <div><small>Hax would write</small><p>{q.better}</p></div> : null}
        </div>
      ) : null}
      <p className="hjf-note">{q.matters}</p>
      {typing ? (
        <form onSubmit={(e) => { e.preventDefault(); if (words.trim()) say('changed', { words }) }}>
          <label className="hjp-field">How should it read?<textarea rows={3} value={words} autoFocus onChange={(e) => setWords(e.target.value)} /></label>
          <div className="hjf-acts"><button type="submit" className="hjf-btn primary" disabled={busy || !words.trim()}>Save my words</button><button type="button" className="hjf-btn quiet" onClick={() => setTyping(false)}>Cancel</button></div>
        </form>
      ) : (
        <div className="hjf-acts">
          {q.better ? <button type="button" className="hjf-btn primary" disabled={busy} onClick={() => say('yes')}>Yes, that is right</button> : null}
          {q.can_say ? <button type="button" className="hjf-btn ghost" disabled={busy} onClick={() => setTyping(true)}>Not quite</button> : null}
          <button type="button" className="hjf-btn quiet" disabled={busy} onClick={() => say('no')}>{q.now ? 'Leave it as it is' : 'Leave it out'}</button>
        </div>
      )}
      {!q.better ? <p className="hjp-hint">Tell Hax in your own words, in the message box.</p> : null}
      <Problem text={error} />
    </section>
  )
}

export function QuestionsCard({ ids = [] }) {
  const { data } = useV3()
  if (!data.plan) return <Waiting />
  // Named ones stay where they were asked, answered or not. With none named, the ones waiting now are kept on screen.
  const list = data.plan.questions.filter((q) => (ids.length ? ids.includes(q.id) : !q.answered))
  return <div className="hjp-stack" data-hj-fence="improve">{list.length ? list.map((q) => <Question key={q.id} q={q} />) : <Fold tone="is-on">No questions about your record are waiting</Fold>}</div>
}

/* ---------- the page beside the chat ---------- */
export const usePlanOpen = () => useSyncExternalStore(subscribePlanOpen, planOpen, planOpen)

/** In the chat's own bar, so the plan is one press away however far its card has scrolled. */
export function PlanButton() {
  const { data } = useV3()
  // While the plans are open the list has its own Close, and the bar has less room.
  if (usePlanOpen() !== null || !(data.plan?.strategies ?? []).some((s) => LIVE.includes(s.status))) return null
  return <button type="button" className="foryou" onClick={() => openPlan()}><Icon name="plan" size={14} /><span className="hax-header-label">Plans</span></button>
}

/** One line of the page. Pressing Change writes to Hax about that line, because its wording has to be checked again. */
function Row({ s, line, note = null, tone = '', edit = null, children }) {
  const [asking, setAsking] = useState(false)
  const [words, setWords] = useState('')
  const [error, setError] = useState(null)
  const send = async (e) => {
    e.preventDefault()
    if (!words.trim()) return
    try { await sendReply(changeMessage(s.title, line, words), homeSession.chosen()); setAsking(false); setWords(''); setError(null); showUndo({ text: 'Sent to Hax. The page changes when Hax has rewritten it.' }) } catch { setError('That did not send. Try again.') }
  }
  return (
    <div className="hjp-row">
      <div>
        <div className="hjp-text">{children}</div>
        {edit}
        {asking ? (
          <form className="hjp-edit" onSubmit={send}>
            <label className="hjp-field">What should be different here?<textarea rows={2} autoFocus value={words} onChange={(e) => setWords(e.target.value)} /></label>
            <div className="hjf-acts"><button type="submit" className="hjf-btn primary" disabled={!words.trim()}>Send to Hax</button><button type="button" className="hjf-btn quiet" onClick={() => setAsking(false)}>Cancel</button></div>
            <Problem text={error} />
          </form>
        ) : null}
      </div>
      <aside className={`${note ? 'has-note' : ''} ${tone}`}>{note ? <div>{note}</div> : null}{line && s.status !== 'ended' && !asking ? <Link aria-label={`Change: ${line}`} onClick={() => setAsking(true)}>Change</Link> : null}</aside>
    </div>
  )
}

/** Underlined words the person can change on the spot. */
function When({ s, step, changed }) {
  const { busy, error, press } = usePress()
  const [open, setOpen] = useState(false)
  const [days, setDays] = useState(step.time?.days ?? [])
  const [at, setAt] = useState(step.time?.at ?? '08:00')
  const words = <Words k={`when:${step.id}`} changed={changed}>{step.when}</Words>
  if (!step.time || s.status === 'ended') return <span className="hjp-when">{step.who === 'you' ? 'You. ' : ''}{words}</span>
  const start = () => { setDays(step.time.days); setAt(step.time.at); setOpen(!open) }
  const save = async (e) => { e.preventDefault(); if (await press({ action: 'when', id: s.id, version: s.version, step: step.id, days, at })) setOpen(false) }
  return (
    <span className="hjp-when">
      <button type="button" className="hjp-press" aria-expanded={open} onClick={start}>{words}</button>
      {open ? (
        <form className="hjp-edit" onSubmit={save}>
          <span className="hjp-days" role="group" aria-label="Days">{DAYS.map(([d, name]) => <button type="button" key={d} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{name}</button>)}</span>
          <label className="hjp-field is-row">At<input type="time" required value={at} onChange={(e) => setAt(e.target.value)} /></label>
          <span className="hjf-acts"><button type="submit" className="hjf-btn primary" disabled={busy || !days.length || !at}>Save</button><button type="button" className="hjf-btn quiet" onClick={() => setOpen(false)}>Cancel</button></span>
          <Problem text={error} />
        </form>
      ) : null}
    </span>
  )
}

function ReviewDay({ s, changed }) {
  const { busy, error, press } = usePress()
  const [open, setOpen] = useState(false)
  const [on, setOn] = useState(s.review.on ?? '')
  const save = async (e) => { e.preventDefault(); if (await press({ action: 'review_on', id: s.id, version: s.version, on })) setOpen(false) }
  return (
    <>
      <p>We read this again on {s.status === 'ended' || s.status === 'change' ? <Words k="review" changed={changed}>{dayWords(s.review.on)}</Words> : <button type="button" className="hjp-press" aria-expanded={open} onClick={() => { setOn(s.review.on ?? ''); setOpen(!open) }}><Words k="review" changed={'review' in changed ? { review: dayWords(changed.review) || null } : {}}>{dayWords(s.review.on) || 'a day we have not picked'}</Words></button>}.</p>
      {open ? (
        <form className="hjp-edit" onSubmit={save}>
          <label className="hjp-field is-row">Look again on<input type="date" required value={on} onChange={(e) => setOn(e.target.value)} /></label>
          <span className="hjf-acts"><button type="submit" className="hjf-btn primary" disabled={busy || !on}>Save</button><button type="button" className="hjf-btn quiet" onClick={() => setOpen(false)}>Cancel</button></span>
          <Problem text={error} />
        </form>
      ) : null}
    </>
  )
}

const SURE = { high: 'Hax is confident in this', medium: 'Hax is fairly sure of this', low: 'Hax is not sure of this yet' }

/** A plan's page. With a change waiting it shows one version at a time, never one on top of the other. */
function Pages({ s, questions, person }) {
  const stage = changeStage(s)
  const [asked, setAsked] = useState(null)
  if (!stage) return <Sheet s={s} questions={questions} person={person} />
  const show = asked ?? (stage === 'ready' ? 'change' : 'now')
  return (
    <>
      <div className="hjp-versions" role="group" aria-label="Which version to read">
        {[['change', 'With the change'], ['now', 'As it runs now']].map(([id, words]) => <button type="button" key={id} aria-pressed={show === id} onClick={() => setAsked(id)}>{words}</button>)}
      </div>
      {show === 'change' ? <Sheet key="change" s={asChanged(s)} questions={questions} person={person} change={s} /> : <Sheet key="now" s={s} questions={questions} person={person} />}
    </>
  )
}

function Sheet({ s, questions, person, change = null }) {
  const { busy, error, press } = usePress()
  const seen = useChanged(s)
  const changed = change ? changeMarks(change) : seen
  const go = (action, more = {}) => press({ action, id: s.id, version: s.version, ...more })
  const running = s.status === 'agreed' || s.status === 'paused'
  return (
    <article className="hjp-sheet">
      <h1 tabIndex={-1}><Words k="title" changed={changed}>{s.title}</Words></h1>
      {change ? <p className="hjp-hint">This is how the plan would read. What is new is marked, and nothing changes until you agree.</p> : null}
      {questions.length ? <div className="hjp-stack">{questions.map((q) => <Question key={q.id} q={q} />)}</div> : null}
      {s.look?.open ? (
        <section className="hjp-look" aria-label="Looking back">
          <h2>{s.look.title}</h2>
          <p>{s.look.because}</p>
          <Counts look={s.look} />
          <LookDecide s={s} />
        </section>
      ) : null}
      <Row s={s} line={s.goal} note={s.status === 'paused' ? 'Paused. Nothing in it runs until you start it again.' : running && !s.look?.open ? judgeWords(s) : null}><p>We are going for this: <b><Words k="goal" changed={changed}>{endDot(s.goal)}</Words></b></p></Row>
      <Row s={s} line={s.why.says} note={s.why.trial ? 'A trial, to find out' : SURE[s.why.sure]}>
        <p><Words k="why" changed={changed}>{s.why.says}</Words></p>
        {s.why.sources.length ? <ul className="hjp-sources">{s.why.sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer noopener">{x.title}</a>, {dayWords(x.date)}</li>)}</ul> : null}
      {s.why.seen.map((x) => <p key={x}>{endDot(x)}</p>)}
      </Row>
      {s.relies.length ? <Row s={s} line="What it rests on"><h2>Why it suits you</h2><ul>{s.relies.map((x) => <li key={x}>{x}</li>)}</ul></Row> : null}
      <Requirements s={s} />
      {s.parts.map((p) => (
        <section key={p.name}>
          <h2>{p.name}</h2>
          {p.steps.map((x) => (
            <Row key={x.id} s={s} line={x.label} tone={x.yes ? 'is-ask' : ''}
              note={x.yes ? <>Nothing goes out without your yes, every time.{x.done?.count ? <b>{x.done.count} so far</b> : null}</> : x.done?.count ? <><b>{x.done.count} so far</b>{x.done.says}</> : null}>
              <p className={x.yes ? 'is-yes' : ''}><Words k={`step:${x.id}`} changed={changed}>{x.label}</Words></p>
              <When s={s} step={x} changed={changed} />
              {x.blocked_run ? <p className="hjp-hint">{x.blocked_run.says}</p> : x.blocked ? <p className="hjp-hint">This step waits until the needed requirements above are ready.</p> : null}
              {x.run && x.run.status !== 'blocked' && x.run.outcome ? <p className="hjp-hint">Last attempt: {x.run.outcome}</p> : null}
              {!running && x.choices ? <p className="hjp-hint">You choose: {x.choices.join(' or ')}</p> : null}
              {running && x.who === 'you' && x.mark && !s.signs.some((sign) => sign.mark === x.mark) ? <Did s={s} mark={{ name: x.mark, label: x.label, choices: x.choices }}>I did this</Did> : null}
            </Row>
          ))}
        </section>
      ))}
      {s.unsure.length || s.cannot_yet.length ? <Row s={s} line="What could hold it back"><h2>What could hold it back</h2><ul>{[...s.unsure, ...s.cannot_yet].map((x) => <li key={x}>{x}</li>)}</ul></Row> : null}
      {s.not_when.length ? <Row s={s} line="What we leave out"><h2>What we leave out</h2><ul>{s.not_when.map((x) => <li key={x}>{x}</li>)}</ul></Row> : null}
      <section>
        <h2>How we will both know it is working</h2>
        {s.signs.map((x) => <Row key={x.id} s={s} note={running ? <b>{x.count ?? 0} so far</b> : null}><p>{x.label}{x.expect ? <span className="hjp-expect">, about {expectWords(x.expect)}</span> : null}</p>{x.mark ? <Did s={s} mark={{ name: x.mark, label: x.label }} /> : null}</Row>)}
      </section>
      <Row s={s} note={null}>
        <ReviewDay s={s} changed={changed} />
        {s.review.change_if.length ? <p>We change it if: {listWords(s.review.change_if)}</p> : null}
        {s.review.stop_if.length ? <p>We stop if: {listWords(s.review.stop_if)}</p> : null}
      </Row>
      {s.builds_on.length ? <p className="hjp-hint">This builds on {s.builds_on.join(' and ')}.</p> : null}
      <footer className="hjp-sign">
        <div><b>Hax</b>{change ? 'Suggested this change' : <>Suggested {dayWords(s.suggested_at)}</>}</div>
        <div>
          {s.status === 'draft' ? <Decide s={s} press={press} busy={busy} /> : null}
          {change ? <ChangeDecide s={change} /> : null}
          {running ? <><b>{person}</b>Agreed {dayWords(s.agreed_at)}{s.status === 'paused' ? ', paused now' : ''}<div className="hjf-acts"><button type="button" className="hjf-btn ghost" disabled={busy} onClick={() => go(s.status === 'paused' ? 'resume' : 'pause')}>{s.status === 'paused' ? 'Start again' : 'Pause this'}</button>{s.status === 'paused' ? <button type="button" className="hjf-btn quiet" disabled={busy} onClick={() => go('refuse')}>Put it aside</button> : null}</div></> : null}
          {s.status === 'ended' ? <><b>{person}</b>{endedWord(s)}</> : null}
          {s.status === 'paused' && s.waits ? <p className="hjp-waits">{s.waits.says}</p> : null}
        </div>
      </footer>
      <Problem text={error} />
      {change ? null : <details className="hjp-history">
        <summary>What has changed</summary>
        <ul>{s.changes.map((c) => <li key={c.id}>{c.says} <span>{dayWords(c.at)}</span>{s.undo?.id === c.id ? <Link disabled={busy} onClick={() => go('undo', { change_id: c.id })}>Undo</Link> : null}</li>)}</ul>
      </details>}
    </article>
  )
}

/** Every plan as its card. Ones that are over are kept out of the way below. */
const ACTION_WORDS = { job_get_ready: 'get it ready', job_apply: 'apply for me', prepare_role: 'prepare this role', check_role: 'check this role', onboard_pack: 'get it ready', walk_application: 'walk me through it', prepare_interview: 'prepare me', lead_ready: 'get the lead ready', way_start: 'start the way in', way_change: 'change the way in', way_ask: 'ask about it', person_ask: 'ask about them' }
const STATUS_WORDS = { blocked: 'blocked', open: 'in progress', done: 'done', acted: 'did some work', incomplete: 'stopped early' }

/** Plan 058: the person's own requests for one role or contact, kept apart from the plans. */
function OwnRequests({ list }) {
  if (!list?.length) return null
  return (
    <section className="hjp-own" aria-label="Your own requests">
      <h2>Your own requests</h2>
      <ul>
        {list.map((r) => (
          <li key={r.id}>
            <b>{ACTION_WORDS[r.action] ?? String(r.action ?? 'work').replace(/_/g, ' ')}</b>{r.role ? <> for <span>{r.name || r.role}</span></> : null}
            <small>{STATUS_WORDS[r.status] ?? r.status}{r.outcome ? `: ${r.outcome}` : ''} {r.actions ? `(${r.actions} recorded ${r.actions === 1 ? 'action' : 'actions'})` : ''}</small>
          </li>
        ))}
      </ul>
    </section>
  )
}

function AllPlans({ list, own = [] }) {
  const live = list.filter((s) => LIVE.includes(s.status))
  const over = list.filter((s) => !LIVE.includes(s.status))
  return (
    <div className="hjp-all">
      <h1 tabIndex={-1}>Your plans</h1>
      {live.length ? <div className="hjp-stack">{live.map((s) => <PlanCard key={s.id} s={s} />)}</div> : <p className="hjp-hint">There is no plan yet. Ask Hax how to get the job you want, and one starts here.</p>}
      {over.length ? <details className="hjp-history"><summary>Stopped or put aside ({over.length})</summary><div className="hjp-stack">{over.map((s) => <PlanCard key={s.id} s={s} />)}</div></details> : null}
      <OwnRequests list={own} />
    </div>
  )
}

export function PlanPage() {
  const { data, person } = useV3()
  const asked = usePlanOpen()
  const ref = useRef(null)
  const strategies = data.plan?.strategies ?? []
  const s = planShown(strategies, asked)
  useEffect(() => {
    const before = document.activeElement
    return () => { if (before?.isConnected) before.focus?.({ preventScroll: true }) }
  }, [])
  useEffect(() => { if (!ref.current) return; ref.current.scrollTop = 0; ref.current.querySelector('h1')?.focus({ preventScroll: true }) }, [s?.id])
  return (
    <aside className="hjp-page" aria-label={s ? s.title : 'Your plans'} ref={ref} onKeyDown={(e) => { if (e.key === 'Escape' && !e.target.closest('form')) { if (s) openPlan(); else closePlan() } }}>
      <div className="hjp-bar">
        {s ? <Link onClick={() => openPlan()}><Icon name="back" size={13} /> All plans</Link> : <span />}
        <Link onClick={closePlan}>Close</Link>
      </div>
      {!data.plan ? <Waiting /> : s ? <Pages key={s.id} s={s} questions={data.plan.questions.filter((q) => !q.answered)} person={person.first} /> : <AllPlans list={strategies} own={data.plan.own_requests ?? []} />}
    </aside>
  )
}
