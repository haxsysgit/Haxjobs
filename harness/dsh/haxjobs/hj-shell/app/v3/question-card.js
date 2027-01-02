// Plan 059 slice 3C: pure shaping for the HaxJobs question card. No React, no fetch and no colours. An open question
// is a card in the turn where Hax asked it, with numbered options, own words, paging, Skip, Cancel and Send answer. A
// question that was answered, skipped or cancelled stays in that turn as a read-only receipt built from its answers.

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

/** Every open question for the turn card, one page each in ask order. */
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

const stateWord = (state) => (state === 'skipped' ? 'Skipped' : state === 'cancelled' ? 'Cancelled' : '')

/** Every question in a resolved ask with its answer, skip or cancel, read-only for the receipt in that turn. */
export function questionReceipt(artifact) {
  const questions = Array.isArray(artifact?.questions) ? artifact.questions : []
  const answers = isObject(artifact?.answers) ? artifact.answers : {}
  return questions.map((question, index) => {
    const id = clean(question?.id)
    const answer = (id && Object.hasOwn(answers, id) ? answers[id] : null) ?? Object.values(answers)[index] ?? null
    const picked = list(answer?.selected).filter((label) => typeof label === 'string' && label.trim() !== '').join(', ')
    const words = clean(answer?.words)
    const said = [picked, words].filter(Boolean).join(' · ') || stateWord(answer?.state) || stateWord(artifact?.state) || 'No answer recorded.'
    return {
      key: `${artifact?.id ?? 'question'}:${id || index}`,
      question: typeof question?.question === 'string' ? question.question.trim() || 'Question' : 'Question',
      said,
      state: answer?.state ?? artifact?.state ?? '',
    }
  })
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
