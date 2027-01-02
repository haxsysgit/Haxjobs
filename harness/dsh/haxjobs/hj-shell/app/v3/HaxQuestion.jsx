// Plan 059 slice 3C: the HaxJobs question card. Hax's real question owns the composer while a live ask is blocked:
// numbered options with short descriptions, the person's own words, paging across open questions, Skip and Cancel,
// and earlier resolved questions behind a quiet disclosure. A question whose ask is no longer waiting is a plain
// notice above the normal composer, never a fake blocking card. No page link and no invented answer anywhere.
import React, { useEffect, useState } from 'react'
import { useArtifacts, artifactAction } from '../artifact-store.js'
import { sendReply } from '../live.js'
import {
  answerQuestionAction, cancelQuestionAction, skipQuestionAction,
  liveQuestionPages, openQuestionPages, staleQuestionPages, questionHistory, answerWords, MAX_WORDS,
} from './question-card.js'
import { Icon } from './icons.jsx'
import CSS from './hax-question.css'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

const titleIdOf = (page) => `hjq-title-${String(page?.key ?? '').replace(/[^A-Za-z0-9_-]/g, '-')}`
const say = (error) => clean(String(error?.message ?? error)) || 'That did not go through. Try again.'
const emptyDraft = () => ({ selected: null, words: '' })

function StatusChip({ waiting }) {
  return waiting
    ? <span className="hjq-status"><Icon name="wait" size={12} />Waiting for you</span>
    : <span className="hjq-status is-stale"><Icon name="clock" size={12} />Hax stopped waiting</span>
}

function Topline({ waiting }) {
  return (
    <div className="hjq-top">
      <span className="hjq-topline"><span>Hax's question</span><i aria-hidden="true">·</i><span>Hax</span></span>
      <StatusChip waiting={waiting} />
    </div>
  )
}

function Pager({ index, count, onIndex }) {
  if (count <= 1) return null
  return (
    <div className="hjq-pager" role="group" aria-label="Open questions">
      <button type="button" className="hjq-page" onClick={() => onIndex(index - 1)} disabled={index <= 0} aria-label="Previous question">
        <Icon name="back" size={13} /><span>Previous</span>
      </button>
      <span className="hjq-count" aria-live="polite">{index + 1} / {count}</span>
      <button type="button" className="hjq-page" onClick={() => onIndex(index + 1)} disabled={index >= count - 1} aria-label="Next question">
        <span>Next</span><Icon name="arrow" size={13} />
      </button>
    </div>
  )
}

function OptionList({ options, selected = null, disabled = false, onPick = null, readOnly = false }) {
  return (
    <ol className="hjq-options" aria-label={readOnly ? 'Options Hax offered' : 'Answers'}>
      {options.map((option, index) => (
        <li key={`${index}-${option.label}`}>
          {readOnly ? (
            <div className="hjq-option is-readonly">
              <span className="hjq-num" aria-hidden="true">{index + 1}</span>
              <span className="hjq-opt-main">
                <span className="hjq-opt-label">{option.label}</span>
                {option.description ? <span className="hjq-opt-desc">{option.description}</span> : null}
              </span>
            </div>
          ) : (
            <button type="button" className={`hjq-option${selected === option.label ? ' is-on' : ''}`} aria-pressed={selected === option.label}
              disabled={disabled} onClick={() => onPick(selected === option.label ? null : option.label)}>
              <span className="hjq-num" aria-hidden="true">{index + 1}</span>
              <span className="hjq-opt-main">
                <span className="hjq-opt-label">{option.label}</span>
                {option.description ? <span className="hjq-opt-desc">{option.description}</span> : null}
              </span>
              <span className="hjq-tick" aria-hidden="true">{selected === option.label ? <Icon name="check" size={14} /> : null}</span>
            </button>
          )}
        </li>
      ))}
    </ol>
  )
}

function EarlierQuestions({ rows }) {
  if (!rows.length) return null
  return (
    <details className="hjq-earlier">
      <summary>Earlier questions ({rows.length})</summary>
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            <p className="hjq-earlier-q">{row.question}</p>
            <p className="hjq-earlier-a">
              {row.state === 'answered' ? <><b>{row.stateLabel}</b> <span>{answerWords(row)}</span></> : <span>{answerWords(row)}</span>}
            </p>
          </li>
        ))}
      </ul>
    </details>
  )
}

function usePaging(pages, resetKey = null) {
  const [cursor, setCursor] = useState({ key: null, at: 0 })
  const held = cursor.key ? pages.findIndex((page) => page.key === cursor.key) : -1
  const index = held >= 0 ? held : Math.min(cursor.at, Math.max(0, pages.length - 1))
  const page = pages[index] ?? null
  const goTo = (next) => { if (next >= 0 && next < pages.length) setCursor({ key: pages[next].key, at: next }) }
  useEffect(() => { if (resetKey !== null) setCursor({ key: null, at: 0 }) }, [resetKey])
  return { index, page, goTo }
}

/** The live question card, rendered inline in the artifact widget area; it never takes over the composer. */
export function HaxQuestionComposer({ matched = null, sessionId: seat = null } = {}) {
  const state = useArtifacts()
  const sessionId = matched?.sessionId ?? seat ?? null
  const pages = openQuestionPages(state.artifacts, sessionId)
  const history = questionHistory(state.artifacts, sessionId)
  const { index, page, goTo } = usePaging(pages, sessionId)
  const [drafts, setDrafts] = useState({})
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const pageKey = page?.key ?? null
  useEffect(() => { setError(null) }, [pageKey])
  if (!page) return null
  const draft = drafts[page.key] ?? emptyDraft()
  const change = (patch) => setDrafts((prev) => ({ ...prev, [page.key]: { ...(prev[page.key] ?? emptyDraft()), ...patch } }))
  const canSend = Boolean(draft.selected) || draft.words.trim() !== ''
  const act = async (kind, body, tell = null) => {
    if (busy) return
    if (!body) { setError('Choose an answer or write your own words first.'); return }
    setBusy(kind); setError(null)
    try {
      await artifactAction(body)
      if (tell) await sendReply(tell, sessionId).catch(() => {})
      setDrafts((prev) => {
        if (!(page.key in prev)) return prev
        const next = { ...prev }
        delete next[page.key]
        return next
      })
    } catch (err) {
      setError(say(err))
    } finally {
      setBusy(null)
    }
  }
  const answer = () => act('answer', answerQuestionAction({
    recordId: page.recordId,
    questionId: page.questionId,
    selected: draft.selected ? [draft.selected] : [],
    words: draft.words,
  }), [draft.selected ?? '', draft.words.trim()].filter(Boolean).join(', ') || 'Answered.')
  const skip = () => act('skip', skipQuestionAction(page.recordId, page.questionId), 'Skip this question.')
  const cancel = () => act('cancel', cancelQuestionAction(page.recordId), 'Cancel this question.')
  return (
    <div className="hjq-seat" data-hax-question={page.key}>
      <style>{CSS}</style>
      <section className="hjq-card" role="group" aria-labelledby={titleIdOf(page)} aria-busy={busy !== null}>
        <div className="hjq-head"><Topline waiting /></div>
        <div className="hjq-body">
          <h3 id={titleIdOf(page)} className="hjq-q">{page.question}</h3>
          {page.options.length ? <OptionList options={page.options} selected={draft.selected} disabled={busy !== null} onPick={(label) => change({ selected: label })} /> : null}
          <label className="hjq-own">
            <span className="hjq-own-label">Or answer in my own words</span>
            <textarea className="hjq-own-text" rows={2} maxLength={MAX_WORDS} value={draft.words} disabled={busy !== null}
              placeholder="Type your answer" onChange={(event) => change({ words: event.target.value })} />
          </label>
        </div>
        {error ? <p className="hjq-error" role="alert">{error}</p> : null}
        <div className="hjq-foot">
          <Pager index={index} count={pages.length} onIndex={goTo} />
          <div className="hjq-acts">
            <button type="button" className="hjq-quiet" disabled={busy !== null} title="Skip this question. Hax carries on with what it has." onClick={skip}>
              {busy === 'skip' ? 'Skipping…' : 'Skip'}
            </button>
            <button type="button" className="hjq-quiet" disabled={busy !== null} title="Cancel this ask. Hax carries on with what it has." onClick={cancel}>
              {busy === 'cancel' ? 'Cancelling…' : 'Cancel'}
            </button>
            <button type="button" className="hjq-send" disabled={busy !== null || !canSend} onClick={answer}>
              {busy === 'answer' ? 'Sending…' : 'Send answer'}
            </button>
          </div>
        </div>
      </section>
      <EarlierQuestions rows={history} />
    </div>
  )
}

/** A question whose ask is no longer waiting: honest notice above the normal composer, with no fake answer control. */
export function HaxQuestionStale({ sessionId: seat = null } = {}) {
  const state = useArtifacts()
  const pages = staleQuestionPages(state.artifacts, seat)
  const history = questionHistory(state.artifacts, seat)
  const { index, page, goTo } = usePaging(pages, seat)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const pageKey = page?.key ?? null
  useEffect(() => { setError(null) }, [pageKey])
  if (!page) return null
  const putAside = async () => {
    if (busy) return
    setBusy(true); setError(null)
    try { await artifactAction(cancelQuestionAction(page.recordId)) } catch (err) { setError(say(err)) } finally { setBusy(false) }
  }
  return (
    <div className="hjq-stale-host" data-hax-question-stale={page.key}>
      <style>{CSS}</style>
      <section className="hjq-card hjq-card-stale" role="group" aria-labelledby={titleIdOf(page)}>
        <div className="hjq-head"><Topline waiting={false} /></div>
        <div className="hjq-body">
          <h3 id={titleIdOf(page)} className="hjq-q">{page.question}</h3>
          {page.options.length ? <OptionList options={page.options} readOnly /> : null}
          <p className="hjq-stale-say" role="status">Hax is no longer waiting for this answer. The turn ended or the app restarted, so a reply here cannot reach Hax. Reply in the message box below, or ask Hax to ask again.</p>
        </div>
        {error ? <p className="hjq-error" role="alert">{error}</p> : null}
        <div className="hjq-foot">
          <Pager index={index} count={pages.length} onIndex={goTo} />
          <div className="hjq-acts">
            <button type="button" className="hjq-quiet" disabled={busy} title="Put this old question aside. Nothing is sent and Hax is not waiting." onClick={putAside}>
              {busy ? 'Putting aside…' : 'Put it aside'}
            </button>
          </div>
        </div>
      </section>
      <EarlierQuestions rows={history} />
    </div>
  )
}

export default { HaxQuestionComposer, HaxQuestionStale }
