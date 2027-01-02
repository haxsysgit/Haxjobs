// Plan 059 slice 3C: pure shaping for the HaxJobs question card. No React, no fetch and no colours. A live question
// (state open and the host still waiting for the answer) owns the composer; an open question the host is no longer
// waiting for is shown as a plain notice instead. Resolved questions stay in the current session's quiet history.

export const QUESTION_KIND = 'question'
export const MAX_WORDS = 2000

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clean = (value) => (typeof value === 'string' ? value.trim() : '')
const list = (value) => (Array.isArray(value) ? value : [])

/** True when a record is one HaxJobs question ask. */
export function isQuestionRecord(record) {
  return Boolean(record) && record.kind === QUESTION_KIND && typeof record.id === 'string' && record.id !== ''
}

/** One question's real options, labels kept exactly as Hax wrote them. */
export function questionOptions(question) {
  return list(question?.options)
    .filter((option) => option && typeof option.label === 'string' && option.label.trim() !== '')
    .map((option) => ({ label: option.label, description: clean(option.description) }))
}

/** Question records for one session, oldest ask first. */
export function questionRecords(artifacts = [], sessionId = null) {
  return list(artifacts)
    .filter((record) => isQuestionRecord(record) && (sessionId == null || record.session_id === sessionId))
    .map((record, index) => ({ record, index }))
    .sort((a, b) => String(a.record.created_at ?? '').localeCompare(String(b.record.created_at ?? '')) || a.index - b.index)
    .map((entry) => entry.record)
}

function openPages(artifacts, sessionId, wantLive) {
  const pages = []
  for (const record of questionRecords(artifacts, sessionId)) {
    if (record.state !== 'open' || record.active === false) continue
    const live = record.waiting === true
    if (live !== wantLive) continue
    const answers = isObject(record.answers) ? record.answers : {}
    for (const question of list(record.questions)) {
      const id = clean(question?.id)
      if (id && Object.hasOwn(answers, id)) continue
      pages.push({
        key: `${record.id}:${id || String(pages.length)}`,
        recordId: record.id,
        questionId: id,
        question: typeof question?.question === 'string' ? question.question.trim() : '',
        options: questionOptions(question),
        index: pages.length,
        waiting: live,
      })
    }
  }
  return pages
}

/** Open questions whose ask tool call is still blocked, in ask order. The card owns the composer only for these. */
export function liveQuestionPages(artifacts = [], sessionId = null) {
  return openPages(artifacts, sessionId, true)
}

/** Every open question for the turn-based card, whether or not an ask tool is still blocked on it. */
export function openQuestionPages(artifacts = [], sessionId = null) {
  const pages = []
  for (const record of questionRecords(artifacts, sessionId)) {
    if (record.state !== 'open' || record.active === false) continue
    const answers = isObject(record.answers) ? record.answers : {}
    for (const question of list(record.questions)) {
      const id = clean(question?.id)
      if (id && Object.hasOwn(answers, id)) continue
      pages.push({
        key: `${record.id}:${id || String(pages.length)}`,
        recordId: record.id,
        questionId: id,
        question: typeof question?.question === 'string' ? question.question.trim() : '',
        options: questionOptions(question),
        index: pages.length,
        waiting: record.waiting === true,
      })
    }
  }
  return pages
}

/** Open questions whose tool call is no longer waiting (a stopped turn or a restarted app). Never blocks the composer. */
export function staleQuestionPages(artifacts = [], sessionId = null) {
  return openPages(artifacts, sessionId, false)
}

/** The words for a question state. */
export function questionStateLabel(state) {
  if (state === 'open') return 'Waiting for you'
  if (state === 'answered') return 'Answered'
  if (state === 'skipped') return 'Skipped'
  if (state === 'cancelled') return 'Cancelled'
  return 'Question'
}

/** Every resolved question for one session, most recent first, for the quiet Earlier questions disclosure. */
export function questionHistory(artifacts = [], sessionId = null) {
  const rows = []
  for (const record of questionRecords(artifacts, sessionId)) {
    if (record.state === 'open') continue
    const answers = isObject(record.answers) ? record.answers : {}
    const fallback = record.state === 'answered' || record.state === 'skipped' || record.state === 'cancelled' ? record.state : 'cancelled'
    for (const question of list(record.questions)) {
      const id = clean(question?.id)
      const answer = id && isObject(answers[id]) ? answers[id] : null
      const state = answer?.state === 'answered' || answer?.state === 'skipped' || answer?.state === 'cancelled' ? answer.state : fallback
      rows.push({
        key: `${record.id}:${id || String(rows.length)}`,
        recordId: record.id,
        questionId: id,
        question: typeof question?.question === 'string' ? question.question.trim() : '',
        state,
        stateLabel: questionStateLabel(state),
        selected: list(answer?.selected).filter((label) => typeof label === 'string' && label !== ''),
        words: clean(answer?.words),
        at: clean(answer?.at) || clean(record.updated_at) || clean(record.created_at),
      })
    }
  }
  return rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => String(b.row.at ?? '').localeCompare(String(a.row.at ?? '')) || a.index - b.index)
    .map((entry) => entry.row)
}

/** The words a resolved question shows: chosen labels, the person's own words, or that there was no answer. */
export function answerWords(row = {}) {
  const chosen = list(row?.selected).filter((label) => typeof label === 'string' && label !== '').join(', ')
  const words = clean(row?.words)
  if (chosen && words) return `${chosen}. In their own words: ${words}`
  if (chosen) return chosen
  if (words) return words
  if (row?.state === 'skipped') return 'Skipped, no answer.'
  if (row?.state === 'cancelled') return 'Cancelled, no answer.'
  return 'No answer recorded.'
}

/** The POST body for one answer, or null when neither an option nor the person's own words were given. */
export function answerQuestionAction({ recordId, questionId = '', selected = [], words = '' } = {}) {
  const id = clean(recordId)
  if (!id) return null
  const chosen = []
  for (const label of list(selected)) {
    if (typeof label !== 'string' || label.trim() === '') continue
    if (!chosen.includes(label)) chosen.push(label)
  }
  const own = clean(words).slice(0, MAX_WORDS)
  if (!chosen.length && !own) return null
  const action = { action: 'answer_question', id, selected: chosen, words: own }
  const qid = clean(questionId)
  if (qid) action.question_id = qid
  return action
}

/** The POST body for skipping the question on screen. Skip is a resolved ask with no invented answer. */
export function skipQuestionAction(recordId, questionId = '') {
  const id = clean(recordId)
  if (!id) return null
  const action = { action: 'skip_question', id }
  const qid = clean(questionId)
  if (qid) action.question_id = qid
  return action
}

/** The POST body for cancelling the remaining open questions of the ask on screen. */
export function cancelQuestionAction(recordId) {
  const id = clean(recordId)
  return id ? { action: 'cancel_question', id } : null
}
