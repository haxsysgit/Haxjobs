// Plan 059 slice 3C: the HaxJobs question card in the turn. The card shows Hax's real question with numbered options
// and short descriptions, the person's own words, paging across open questions, Skip and Cancel, and Send answer. No
// page link, no eyebrow, no status pill, no earlier-questions list and no invented answer anywhere.
import React, { useEffect, useState } from 'react'
import { useArtifacts, artifactAction } from '../artifact-store.js'
import { sendReply } from '../live.js'
import {
  answerQuestionAction, cancelQuestionAction, skipQuestionAction,
  openQuestionPages, MAX_WORDS,
} from './question-card.js'
import { Icon } from './icons.jsx'
import CSS from './hax-question.css'

const clean = (value) => (typeof value === 'string' ? value.trim() : '')

const titleIdOf = (page) => `hjq-title-${String(page?.key ?? '').replace(/[^A-Za-z0-9_-]/g, '-')}`
const say = (error) => clean(String(error?.message ?? error)) || 'That did not go through. Try again.'
const emptyDraft = () => ({ selected: null, words: '' })

/** The answers of a whole ask, in the person's words, once every question is settled. */
function settledAnswerText(record, fallback = 'Answered.') {
  const questions = Array.isArray(record?.questions) ? record.questions : []
  if (questions.length <= 1) return fallback
  const parts = questions.map((question) => {
    const answer = record?.answers?.[question?.id]
    if (!answer) return ''
    const text = typeof question?.question === 'string' ? question.question.trim() : ''
    if (answer.state === 'skipped') return `${text}: skipped`
    if (answer.state === 'cancelled') return `${text}: cancelled`
    const picked = Array.isArray(answer.selected) && answer.selected.length ? answer.selected.join(', ') : ''
    const words = typeof answer.words === 'string' ? answer.words.trim() : ''
    return `${text}: ${[picked, words].filter(Boolean).join(', ') || 'answered'}`
  }).filter(Boolean)
  return parts.length ? `My answers: ${parts.join('; ')}` : fallback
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

function OptionList({ options, selected = null, disabled = false, onPick = null }) {
  return (
    <ol className="hjq-options" aria-label="Answers">
      {options.map((option, index) => (
        <li key={`${index}-${option.label}`}>
          <button type="button" className={`hjq-option${selected === option.label ? ' is-on' : ''}`} aria-pressed={selected === option.label}
            disabled={disabled} onClick={() => onPick(selected === option.label ? null : option.label)}>
            <span className="hjq-num" aria-hidden="true">{index + 1}</span>
            <span className="hjq-opt-main">
              <span className="hjq-opt-label">{option.label}</span>
              {option.description ? <span className="hjq-opt-desc">{option.description}</span> : null}
            </span>
            <span className="hjq-tick" aria-hidden="true">{selected === option.label ? <Icon name="check" size={14} /> : null}</span>
          </button>
        </li>
      ))}
    </ol>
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

/** The open question card in the turn: one question at a time, own words, Skip, Cancel and Send answer. */
export function HaxQuestionComposer({ matched = null, sessionId: seat = null } = {}) {
  const state = useArtifacts()
  const sessionId = matched?.sessionId ?? seat ?? null
  const pages = openQuestionPages(state.artifacts, sessionId)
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
      const out = await artifactAction(body)
      const record = (out?.artifacts ?? []).find((artifact) => artifact?.id === page.recordId) ?? null
      const settled = record ? record.state !== 'open' : out?.result?.resolved !== false
      // A multi-question ask is one reply to Hax: wait until every question in the record is answered, skipped or
      // cancelled, then send the whole answer once. A single question stays the short answer the person picked.
      if (settled) {
        const said = kind === 'answer' ? settledAnswerText(record, tell ?? 'Answered.') : (tell ?? 'Answered.')
        await sendReply(said, sessionId).catch(() => {})
      }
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
            <button type="button" className="hjq-quiet hjq-cancel" disabled={busy !== null} title="Cancel this ask. No answer is sent and Hax carries on." onClick={cancel}>
              {busy === 'cancel' ? 'Cancelling…' : 'Cancel'}
            </button>
            <button type="button" className="hjq-send" disabled={busy !== null || !canSend} onClick={answer}>
              {busy === 'answer' ? 'Sending…' : 'Send answer'}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

export default { HaxQuestionComposer }
