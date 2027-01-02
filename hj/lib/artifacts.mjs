// Plan 059 slice 3: HaxJobs' own artifact records, versions and trigger gate. A persistent artifact is one real
// HaxJobs object shown on the conversation shelf; its domain store stays the truth for actions and data. This module
// keeps the record, the append-only versions, the gate rules, the question records and the per-person store. The
// route and Hax's tools live in haxjobs/hj-artifacts. Pending host approvals are merged in on read from the approvals
// ledger; they are never written to the artifact store.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { readApprovals } from './approvals.mjs'
import { withLock } from './lock.mjs'
import { planView } from './planview.mjs'

export const SCHEMA = 'haxjobs.artifact/1'
export const STORE_SCHEMA = 'haxjobs.artifacts/1'
export const STORE_DIR = 'artifacts'
export const STORE_FILE = 'artifacts.json'
export const TRIGGERS = Object.freeze(['asked', 'decision', 'result', 'offer'])
export const ACTIONS = Object.freeze(['present', 'withdraw'])
export const RECORD_STATES = Object.freeze(['active', 'cancelled', 'withdrawn', 'resolved'])
export const QUESTION_STATES = Object.freeze(['open', 'answered', 'skipped', 'cancelled'])
export const ASK_LIMITS = Object.freeze({ questions: 3, minOptions: 2, maxOptions: 8, question: 500, label: 120, description: 300, words: 2000 })

// The plain type labels HaxJobs uses for a host approval, mirroring the window's approval words. Payload.title wins
// when the real request carries one.
export const APPROVAL_TYPE_LABELS = Object.freeze({
  submit: 'Application',
  declaration: 'Declaration',
  sign_in: 'Sign in',
  signup: 'Create account',
  code_share: 'One-time code',
  reset: 'Password reset',
  mail_action: 'Mail action',
  standing_rule: 'Standing rule',
  send: 'Send',
})

// The kinds and their contract. A kind without a resolver in this build is refused by the gate and never rendered:
// no fake card, no placeholder. Plan is the first vertical; later slices add their resolver and renderer.
export const KINDS = Object.freeze({
  plan: { mode: 'persistent', owner: 'app', blocking: 'plan', cancellable: false, restorable: false, triggers: ['asked', 'decision', 'result', 'offer'], refType: 'plan', needsId: true, label: 'Plan' },
  question: { mode: 'turn', owner: 'app', blocking: 'turn', cancellable: true, restorable: false, triggers: ['asked', 'decision'], refType: 'question', needsId: false, label: 'Question' },
  approval: { mode: 'persistent', owner: 'host', blocking: 'action', cancellable: false, restorable: false, triggers: ['decision'], refType: 'approval', needsId: true, label: 'Approval' },
  draft: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: true, restorable: true, triggers: ['asked', 'result', 'offer'], refType: 'draft', needsId: true, label: 'Draft email' },
  job: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result', 'offer'], refType: 'job', needsId: true, label: 'Job' },
  live: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'run', needsId: true, label: 'Live work' },
  watch: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'watch', needsId: true, label: 'Watch' },
  team: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'team', needsId: true, label: 'Team' },
  receipt: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'receipt', needsId: true, label: 'Receipt' },
  reference: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result'], refType: 'reference', needsId: true, label: 'Reference' },
  start: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked'], refType: 'app', needsId: false, label: 'Start' },
})

const has = (value, key) => Object.hasOwn(value, key)
const clone = (value) => JSON.parse(JSON.stringify(value ?? null))
const plain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const atIso = (value) => (value instanceof Date ? value : new Date(value)).toISOString()
const cleanId = (value) => {
  if (typeof value !== 'string') return ''
  const id = value.trim()
  if (!id || id.length > 200 || /[\u0000-\u001f\u007f]/.test(id)) return ''
  return id
}
const cleanText = (value, max = 240) => {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, max)
}
const cleanWords = (value, max = ASK_LIMITS.words) => {
  if (value === undefined || value === null) return { ok: true, value: '' }
  if (typeof value !== 'string') return { ok: false, reason: 'Your own words must be text.' }
  const text = value.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()
  if (text.length > max) return { ok: false, reason: `Your own words are too long; keep them under ${max} characters.` }
  return { ok: true, value: text }
}
const askRefusal = (code, reason) => ({ ok: false, refused: true, code, reason, message: `No question was shown: ${reason}` })
const newQuestionRef = () => `q_${randomBytes(6).toString('hex')}`
const QUESTION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,39}$/

/** The stable id of one real object's artifact. The same kind and real id always give the same artifact id. */
export function artifactId(kind, ref) {
  const type = plain(ref) ? cleanId(ref.type ?? kind) : kind
  const id = plain(ref) ? cleanId(ref.id) : cleanId(ref)
  if (!kind || !id) throw new Error('an artifact needs a kind and a real id')
  return `${kind}:${type && type !== kind ? `${type}:` : ''}${id}`
}

/** The canonical reference stored on a record. */
export function artifactRef(kind, id) {
  const meta = KINDS[kind]
  if (!meta) throw new Error(`there is no artifact kind "${kind}"`)
  return { type: meta.refType ?? kind, id: cleanId(id) }
}

/** Where this person's artifact store lives. Always inside their own folder. */
export function artifactDir(root) {
  const folder = typeof root === 'string' ? root.trim() : ''
  if (!folder || folder.length > 4096 || /[\u0000-\u001f\u007f]/.test(folder)) throw new Error('hj-artifacts: the person folder is not set')
  return join(folder, STORE_DIR)
}
export function artifactStorePath(root) { return join(artifactDir(root), STORE_FILE) }
export function emptyArtifactStore() { return { schema: STORE_SCHEMA, records: [], traces: [] } }

/** Read one person's store. A missing store is empty; a corrupt one is refused rather than reset. */
export function readArtifactStore(root) {
  const file = artifactStorePath(root)
  if (!existsSync(file)) return emptyArtifactStore()
  let data
  try { data = JSON.parse(readFileSync(file, 'utf8')) } catch { throw new Error('the artifact store is not valid JSON') }
  if (!plain(data) || data.schema !== STORE_SCHEMA || !Array.isArray(data.records)) throw new Error('the artifact store is not valid')
  return {
    schema: STORE_SCHEMA,
    records: data.records.filter(plain),
    traces: Array.isArray(data.traces) ? data.traces.filter(plain) : [],
  }
}

function writeStoreFile(file, store) {
  const temp = `${file}.${process.pid}.tmp`
  try {
    writeFileSync(temp, JSON.stringify({ schema: STORE_SCHEMA, records: store.records ?? [], traces: store.traces ?? [] }, null, 2) + '\n')
    renameSync(temp, file)
  } catch (error) {
    try { rmSync(temp, { force: true }) } catch { /* already gone */ }
    throw error
  }
}

/** One read-modify-write of the person's store under its lock. */
function updateStore(root, change) {
  const file = artifactStorePath(root)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const store = readArtifactStore(root)
    const out = change(store)
    if (out?.changed !== false) writeStoreFile(file, store)
    return out
  })
}

const refusal = (code, reason) => ({ ok: false, refused: true, code, reason, message: `No card was shown: ${reason}` })
const labelOf = (kind) => KINDS[kind]?.label ?? kind

/** Clean and check the shape of Hax's artifact request. Intent is Hax's; the gate checks what it can. */
export function parseArtifactRequest(input = {}) {
  if (!plain(input)) return refusal('shape', 'Give the artifact request as an object with a kind and a real id.')
  const action = input.action === undefined || input.action === null || input.action === '' ? 'present' : String(input.action).trim()
  if (!ACTIONS.includes(action)) return refusal('shape', 'The action must be present or withdraw.')
  if (input.send === true || input.approve === true || input.grant === true || input.approved === true || input.author === true) {
    return refusal('host-only', 'Approvals, sends and permissions are host-owned. Hax never authors, approves or sends one with an artifact.')
  }
  const kind = cleanText(input.kind, 40).toLowerCase()
  if (!kind) return refusal('shape', 'Say what kind of artifact this is.')
  if (!has(KINDS, kind)) {
    if (['send', 'message', 'email', 'application', 'grant'].includes(kind)) return refusal('host-only', 'Hax never sends or approves with an artifact. Sending and approvals stay host-owned.')
    return refusal('kind', `There is no artifact kind "${kind}".`)
  }
  const meta = KINDS[kind]
  const id = cleanId(input.id ?? input.artifact_id ?? input.ref)
  if (meta.needsId && !id) return refusal('shape', `Give the real ${labelOf(kind).toLowerCase()} id.`)
  if (action === 'withdraw') return { ok: true, action, kind, id, reason: null, title: '' }
  const reason = cleanText(input.reason ?? input.trigger, 20).toLowerCase()
  if (!reason) return refusal('reason', 'Say why it should be shown: asked, decision, result or offer.')
  if (!TRIGGERS.includes(reason)) return refusal('reason', 'The reason must be asked, decision, result or offer.')
  if (!meta.triggers.includes(reason)) return refusal('reason', `A ${labelOf(kind).toLowerCase()} is not shown for "${reason}".`)
  return { ok: true, action, kind, id, reason, title: cleanText(input.title, 200) }
}

function parseSelected(value) {
  if (value === undefined || value === null) return { ok: true, value: [] }
  if (!Array.isArray(value)) return { ok: false, reason: 'selected must be a list of option labels.' }
  const out = []
  for (const item of value) {
    if (typeof item !== 'string') return { ok: false, reason: 'Each selected option must be text.' }
    const label = cleanText(item, ASK_LIMITS.label + 1)
    if (!label) return { ok: false, reason: 'Each selected option needs a label.' }
    if (label.length > ASK_LIMITS.label) return { ok: false, reason: `Option labels are at most ${ASK_LIMITS.label} characters.` }
    if (out.includes(label)) return { ok: false, reason: `"${label}" was picked twice.` }
    out.push(label)
  }
  return { ok: true, value: out }
}

/**
 * Clean and check one ask request from Hax. It accepts `questions` (one to three, each with two to eight options) or
 * a single `question` with `options`. Question ids are optional, short and unique; missing ones get q1, q2 and q3.
 */
export function parseAskRequest(input = {}) {
  const allowed = ['questions', 'question', 'options', 'id']
  if (!plain(input)) return askRefusal('shape', 'Give the question as an object with questions, or a question and options.')
  const unknown = Object.keys(input).filter((key) => !allowed.includes(key))
  if (unknown.length) return askRefusal('shape', `Unknown field "${unknown[0]}". Use questions, or question and options.`)
  const many = has(input, 'questions') && input.questions !== undefined && input.questions !== null
  const one = has(input, 'question') || has(input, 'options')
  if (many && one) return askRefusal('shape', 'Pass either questions or a single question with options, not both.')
  if (!many && !one) return askRefusal('shape', 'Ask at least one question with two to eight options.')
  let raw
  if (many) {
    if (!Array.isArray(input.questions)) return askRefusal('shape', 'questions must be a list of one to three questions.')
    if (input.questions.length < 1) return askRefusal('shape', 'Ask at least one question.')
    if (input.questions.length > ASK_LIMITS.questions) return askRefusal('shape', `Ask at most ${ASK_LIMITS.questions} questions at once.`)
    if (input.id !== undefined && input.id !== null && input.id !== '') return askRefusal('shape', 'With questions, put each id inside its own question.')
    raw = input.questions
  } else {
    if (input.question === undefined || input.question === null) return askRefusal('shape', 'Give the question text and two to eight options.')
    raw = [{ ...(input.id === undefined || input.id === null || input.id === '' ? {} : { id: input.id }), question: input.question, options: input.options }]
  }
  const clean = []
  const used = new Set()
  for (let index = 0; index < raw.length; index += 1) {
    const item = raw[index]
    const where = raw.length > 1 ? `Question ${index + 1}` : 'The question'
    if (!plain(item)) return askRefusal('shape', `${where} must be an object with question and options.`)
    const extra = Object.keys(item).filter((key) => !['id', 'question', 'options'].includes(key))
    if (extra.length) return askRefusal('shape', `${where} has an unknown field "${extra[0]}".`)
    if (typeof item.question !== 'string' || !cleanText(item.question)) return askRefusal('shape', `${where} needs real question text.`)
    const question = cleanText(item.question, ASK_LIMITS.question + 1)
    if (question.length > ASK_LIMITS.question) return askRefusal('shape', `${where} is too long; keep it under ${ASK_LIMITS.question} characters.`)
    if (!Array.isArray(item.options)) return askRefusal('shape', `${where} needs a list of two to eight options.`)
    if (item.options.length < ASK_LIMITS.minOptions) return askRefusal('shape', `${where} needs at least ${ASK_LIMITS.minOptions} options.`)
    if (item.options.length > ASK_LIMITS.maxOptions) return askRefusal('shape', `${where} can have at most ${ASK_LIMITS.maxOptions} options.`)
    const seen = new Set()
    const options = []
    for (let at = 0; at < item.options.length; at += 1) {
      const option = item.options[at]
      const labelAt = `${where}, option ${at + 1}`
      if (!plain(option)) return askRefusal('shape', `${labelAt} must be an object with a label.`)
      const extraOption = Object.keys(option).filter((key) => !['label', 'description'].includes(key))
      if (extraOption.length) return askRefusal('shape', `${labelAt} has an unknown field "${extraOption[0]}".`)
      if (typeof option.label !== 'string' || !cleanText(option.label)) return askRefusal('shape', `${labelAt} needs a label.`)
      const label = cleanText(option.label, ASK_LIMITS.label + 1)
      if (label.length > ASK_LIMITS.label) return askRefusal('shape', `${labelAt} has a label longer than ${ASK_LIMITS.label} characters.`)
      const key = label.toLowerCase()
      if (seen.has(key)) return askRefusal('shape', `${labelAt} repeats the label "${label}".`)
      seen.add(key)
      let description = ''
      if (option.description !== undefined && option.description !== null) {
        if (typeof option.description !== 'string') return askRefusal('shape', `${labelAt}'s description must be text.`)
        description = cleanText(option.description, ASK_LIMITS.description + 1)
        if (description.length > ASK_LIMITS.description) return askRefusal('shape', `${labelAt} has a description longer than ${ASK_LIMITS.description} characters.`)
      }
      options.push(description ? { label, description } : { label })
    }
    let id = ''
    if (item.id !== undefined && item.id !== null && item.id !== '') {
      if (typeof item.id !== 'string') return askRefusal('shape', `${where}'s id must be text.`)
      id = item.id.trim()
      if (!QUESTION_ID.test(id)) return askRefusal('shape', 'A question id can use letters, digits, dots, dashes and underscores, up to 40 characters, and must start with a letter or digit.')
      if (used.has(id)) return askRefusal('shape', `Each question needs its own id; "${id}" is repeated.`)
      used.add(id)
    }
    clean.push({ id, question, options })
  }
  const questions = clean.map((item, index) => {
    if (item.id) return { id: item.id, question: item.question, options: item.options }
    let n = index + 1
    let id = `q${n}`
    while (used.has(id)) { n += 1; id = `q${n}` }
    used.add(id)
    return { id, question: item.question, options: item.options }
  })
  return { ok: true, questions }
}

/** The record state of a question ask: open while any question is unanswered, then answered, cancelled or skipped. */
export function questionRecordState(record) {
  const questions = Array.isArray(record?.questions) ? record.questions : []
  const answers = plain(record?.answers) ? record.answers : {}
  if (questions.some((q) => !has(answers, q.id))) return 'open'
  const states = questions.map((q) => answers[q.id]?.state)
  if (states.includes('answered')) return 'answered'
  if (states.includes('cancelled')) return 'cancelled'
  return questions.length ? 'skipped' : 'cancelled'
}

function answersListOf(record, { resolvedOnly = false } = {}) {
  const answers = plain(record?.answers) ? record.answers : {}
  const out = []
  for (const q of Array.isArray(record?.questions) ? record.questions : []) {
    const answer = answers[q.id]
    if (!answer) {
      if (!resolvedOnly) out.push({ id: q.id, state: 'open', selected: [], words: '' })
      continue
    }
    out.push({ id: q.id, state: answer.state, selected: Array.isArray(answer.selected) ? [...answer.selected] : [], words: typeof answer.words === 'string' ? answer.words : '' })
  }
  return out
}

/** What Hax's ask tool returns for a fully resolved question record. A skip or cancel invents no answer. */
export function questionResult(record) {
  return {
    ok: true,
    answers: answersListOf(record, { resolvedOnly: true }),
    resolved: questionRecordState(record) !== 'open',
  }
}

function findQuestionRecord(store, rawId) {
  const id = cleanId(rawId)
  if (!id) return null
  const bare = resolveRealId('question', id)
  return store.records.find((r) => r.id === id)
    ?? store.records.find((r) => r.kind === 'question' && (r.ref?.id === bare || r.id === `question:${bare}`))
    ?? null
}

function locateOpenQuestion(store, rawId, questionId) {
  const record = findQuestionRecord(store, rawId)
  if (!record) return { ...refusal('missing', 'There is no question with that id.'), changed: false }
  if (record.kind !== 'question') return { ...askRefusal('not-question', 'That artifact is not a question.'), changed: false }
  if (record.state !== 'open' || record.active !== true) return { ...askRefusal('resolved', 'That question is already closed.'), changed: false }
  const questions = Array.isArray(record.questions) ? record.questions : []
  let question = null
  if (questionId) {
    question = questions.find((q) => q.id === questionId) ?? null
    if (!question) return { ...askRefusal('missing-question', 'That question is not part of this ask.'), changed: false }
  } else {
    question = questions.find((q) => !has(record.answers ?? {}, q.id)) ?? null
    if (!question) return { ...askRefusal('resolved', 'That question is already closed.'), changed: false }
  }
  if (has(record.answers ?? {}, question.id)) {
    const state = record.answers[question.id]?.state ?? 'resolved'
    return { ...askRefusal('resolved', `That question is already ${state}.`), changed: false }
  }
  return { ok: true, record, question }
}

function applyQuestionResolution(record, question, answer, { at, by, action, summary }) {
  record.answers = { ...(plain(record.answers) ? record.answers : {}), [question.id]: answer }
  record.history = [...(Array.isArray(record.history) ? record.history : []), { at, question_id: question.id, state: answer.state, selected: [...answer.selected], words: answer.words, by }]
  record.audit = [...(Array.isArray(record.audit) ? record.audit : []), auditEntry(action, by, at, summary, record.version ?? 1, { question_id: question.id })]
  record.updated_at = at
  record.state = questionRecordState(record)
  record.active = record.state === 'open'
}

function cancelOpenQuestions(record, { at, by }) {
  const open = (Array.isArray(record.questions) ? record.questions : []).filter((q) => !has(record.answers ?? {}, q.id))
  for (const question of open) {
    applyQuestionResolution(record, question, { state: 'cancelled', selected: [], words: '', at }, { at, by, action: 'cancelled', summary: 'Question cancelled' })
  }
  record.state = questionRecordState(record)
  record.active = record.state === 'open'
  return open.map((q) => q.id)
}

function questionOutcome(record, extra = {}) {
  return {
    ok: true,
    id: record.id,
    kind: 'question',
    state: record.state,
    active: record.active === true,
    resolved: record.state !== 'open',
    answers: answersListOf(record),
    ...extra,
  }
}

/** Create one open question record for a call. It stays open and active until every question in it is resolved. */
export function createQuestionRecord(root, input, { now = new Date(), sessionId = null } = {}) {
  const parsed = parseAskRequest(Array.isArray(input) ? { questions: input } : input)
  if (!parsed.ok) return parsed
  const at = atIso(now)
  const session = cleanId(sessionId)
  return updateStore(root, (store) => {
    let docRef = newQuestionRef()
    while (store.records.some((r) => r.id === `question:${docRef}` || (r.kind === 'question' && r.ref?.id === docRef))) docRef = newQuestionRef()
    const ref = { type: 'question', id: docRef }
    const record = {
      schema: SCHEMA,
      id: artifactId('question', ref),
      kind: 'question',
      mode: KINDS.question.mode,
      owner: KINDS.question.owner,
      ref,
      state: 'open',
      version: 1,
      active: true,
      blocking: KINDS.question.blocking,
      cancellable: KINDS.question.cancellable,
      restorable: KINDS.question.restorable,
      trigger: 'asked',
      title: parsed.questions[0].question.slice(0, 200),
      links: [],
      fingerprint: null,
      session_id: session || null,
      questions: clone(parsed.questions),
      answers: {},
      history: [],
      created_at: at,
      updated_at: at,
      audit: [auditEntry('created', 'hax', at, 'Question asked', 1)],
    }
    store.records = [...store.records, record]
    return { ok: true, id: record.id, kind: 'question', session_id: record.session_id, questions: clone(record.questions), record: clone(record) }
  })
}

/** Record the person's answer to one open question. Labels are checked against that question's real options. */
export function answerQuestion(root, id, input = {}, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return askRefusal('shape', 'Say which question to answer.')
  const body = plain(input) ? input : {}
  const selected = parseSelected(body.selected)
  if (!selected.ok) return askRefusal('shape', selected.reason)
  const words = cleanWords(body.words)
  if (!words.ok) return askRefusal('shape', words.reason)
  if (!selected.value.length && !words.value) return askRefusal('empty', 'Pick an option or write some words before answering.')
  let questionId = ''
  if (body.question_id !== undefined && body.question_id !== null && body.question_id !== '') {
    questionId = cleanId(body.question_id)
    if (!questionId) return askRefusal('shape', 'question_id must be a short question id.')
  }
  const at = atIso(now)
  return updateStore(root, (store) => {
    const found = locateOpenQuestion(store, rawId, questionId)
    if (!found.ok) return found
    const { record, question } = found
    const known = new Set((Array.isArray(question.options) ? question.options : []).map((option) => option.label))
    const bad = selected.value.find((label) => !known.has(label))
    if (bad) return { ...askRefusal('unknown-option', `"${bad}" is not one of the options for that question.`), changed: false }
    const answer = { state: 'answered', selected: [...selected.value], words: words.value, at }
    applyQuestionResolution(record, question, answer, { at, by, action: 'answered', summary: 'Question answered' })
    return { ...questionOutcome(record, { question_id: question.id, question: clone(answer), record: clone(record) }), changed: true }
  })
}

/** Resolve one open question as skipped: no answer is invented. */
export function skipQuestion(root, id, input = {}, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return askRefusal('shape', 'Say which question to skip.')
  const body = plain(input) ? input : {}
  let questionId = ''
  if (body.question_id !== undefined && body.question_id !== null && body.question_id !== '') {
    questionId = cleanId(body.question_id)
    if (!questionId) return askRefusal('shape', 'question_id must be a short question id.')
  }
  const at = atIso(now)
  return updateStore(root, (store) => {
    const found = locateOpenQuestion(store, rawId, questionId)
    if (!found.ok) return found
    const { record, question } = found
    const answer = { state: 'skipped', selected: [], words: '', at }
    applyQuestionResolution(record, question, answer, { at, by, action: 'skipped', summary: 'Question skipped' })
    return { ...questionOutcome(record, { question_id: question.id, question: clone(answer), record: clone(record) }), changed: true }
  })
}

/** Cancel every question still open in one ask. Answers already given stay as they were. */
export function cancelQuestion(root, id, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return askRefusal('shape', 'Say which question to cancel.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = findQuestionRecord(store, rawId)
    if (!record) return { ...refusal('missing', 'There is no question with that id.'), changed: false }
    if (record.kind !== 'question') return { ...askRefusal('not-question', 'That artifact is not a question.'), changed: false }
    if (record.state !== 'open' || record.active !== true) return { ...askRefusal('resolved', 'That question is already closed.'), changed: false }
    const cancelled = cancelOpenQuestions(record, { at, by })
    if (!cancelled.length) return { ...askRefusal('resolved', 'That question is already closed.'), changed: false }
    record.updated_at = at
    const trace = addTrace(store, record, 'cancelled', by, at)
    return { ...questionOutcome(record, { cancelled, trace, record: clone(record) }), changed: true }
  })
}

const uniqueSteps = (steps) => [...new Map(steps.map((x) => [x.id, x])).values()]
const stepGroupsOf = (s) => {
  const steps = s.parts.flatMap((p) => p.steps)
  const you = steps.filter((x) => x.who === 'you')
  const hax = steps.filter((x) => x.who !== 'you' && !x.yes)
  const yes = steps.filter((x) => x.yes)
  return { you, hax, yes, all: uniqueSteps([...you, ...hax, ...yes]) }
}
const nextStepOf = (s) => {
  const groups = stepGroupsOf(s)
  const mine = s.status === 'agreed' ? groups.you.find((x) => x.once && x.mark && !x.done?.count) ?? null : null
  return mine ?? groups.all.find((x) => !x.done?.count) ?? null
}

/** The plan's compact snapshot, for History and for noticing a real change. It never carries credentials or mail. */
export function planSnapshot(s) {
  const groups = stepGroupsOf(s)
  return {
    title: s.title,
    goal: s.goal,
    status: s.status,
    version: s.version,
    next: nextStepOf(s)?.label ?? null,
    steps: groups.all.slice(0, 20).map((x) => ({ id: x.id, label: x.label, who: x.who, yes: Boolean(x.yes), done: Boolean(x.done?.count) })),
    review: { on: s.review?.on ?? null, due: Boolean(s.review?.due) },
    look: { open: Boolean(s.look?.open), verdict: s.look?.verdict ?? null },
    proposed: s.proposed ? { version: s.proposed.version, title: s.proposed.title, ready: Boolean(s.proposed.ready) } : null,
    lines: s.lines ?? null,
  }
}

const planFingerprint = (s) => createHash('sha1').update(JSON.stringify({
  title: s.title, goal: s.goal, status: s.status, version: s.version, lines: s.lines ?? null,
  look: Boolean(s.look?.open), review: Boolean(s.review?.due),
  proposed: s.proposed ? { version: s.proposed.version, ready: Boolean(s.proposed.ready) } : null,
})).digest('hex')

/** Resolve a real HaxJobs object for one artifact kind. Only built kinds resolve; the rest refuse with a short reason. */
export function resolveArtifact(root, kind, id, { now = new Date() } = {}) {
  if (!has(KINDS, kind)) return { ok: false, code: 'kind', reason: `There is no artifact kind "${kind}".` }
  if (kind === 'approval') return { ok: false, code: 'host-only', reason: 'Approvals are host-owned and appear only from a real pending host approval. Hax never authors, approves or fakes one.' }
  if (kind === 'send') return { ok: false, code: 'host-only', reason: 'Hax never sends with an artifact.' }
  if (kind === 'question') return { ok: false, code: 'use-ask', reason: 'Questions are asked with the ask tool and shown above the composer, not on the artifact shelf.' }
  if (kind !== 'plan') return { ok: false, code: 'not-ready', reason: `The ${labelOf(kind).toLowerCase()} artifact is not ready in this app yet.` }
  return resolvePlan(root, id, { now })
}

function resolvePlan(root, id, { now = new Date() } = {}) {
  if (!cleanId(id)) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  let view
  try { view = planView(root, { now }) } catch { return { ok: false, code: 'unreadable', reason: 'The plan could not be read just now.' } }
  const s = (view.strategies ?? []).find((x) => x.id === id)
  if (!s) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  if (!['agreed', 'draft', 'paused'].includes(s.status)) return { ok: false, code: 'ended', reason: 'That plan has ended, so it is not shown on the shelf. The plan page still has it.' }
  const decisionDue = Boolean(s.look?.open || s.proposed?.ready)
  return {
    ok: true,
    kind: 'plan',
    ref: artifactRef('plan', s.id),
    id: s.id,
    title: s.title,
    state: s.status,
    live: true,
    offer: s.status === 'draft',
    decisionDue,
    hasOutcome: true,
    links: [{ label: 'Open plan', kind: 'plan', id: s.id }],
    snapshot: planSnapshot(s),
    fingerprint: planFingerprint(s),
    version: s.version,
  }
}

/** The objective checks HaxJobs can make. Returns the outcome or a short refusal. No card is rendered on a refusal. */
export function gateArtifact({ request, existing = null, domain = null, now = new Date() } = {}) {
  if (!domain || domain.ok !== true) return refusal(domain?.code ?? 'missing', domain?.reason ?? 'There is no real object to show.')
  if (domain.live === false) return refusal('ended', domain.reason ?? 'That object is no longer live, so it cannot be shown on the shelf.')
  if (domain.hasOutcome === false) return refusal('no-outcome', 'That artifact would give the person nothing to act on, answer or open.')
  if (request.kind === 'approval') {
    if (domain.hostApproval !== true || domain.state !== 'pending') return refusal('host-only', 'Approvals are host-owned and appear only from a real pending host approval. Hax never authors, approves or fakes one.')
  }
  if (request.reason === 'decision') {
    if (request.kind === 'plan' && !domain.decisionDue) return refusal('not-due', 'No plan review or change is waiting for a decision.')
    if (request.kind === 'live' && domain.attention !== true) return refusal('not-due', 'No live work needs attention, so there is nothing to show on demand.')
  }
  if (request.reason === 'offer' && request.kind === 'plan' && !domain.offer) {
    return refusal('not-offer', 'Only a draft plan waiting for the person\'s yes is shown as an offer.')
  }
  if (request.kind === 'start' && domain.empty !== true) return refusal('not-empty', 'A start card appears only while the conversation is empty.')
  if (existing) {
    if (existing.active) {
      if (existing.fingerprint && domain.fingerprint && existing.fingerprint === domain.fingerprint) {
        return refusal('duplicate', 'It is already on the shelf and has not changed. Point to it or open its page instead.')
      }
      return { ok: true, outcome: 'update' }
    }
    if (existing.state === 'cancelled' || existing.state === 'withdrawn') {
      const last = [...(existing.audit ?? [])].reverse().find((a) => a.action === 'cancelled' || a.action === 'withdrawn')
      if (last?.by === 'person') return refusal('cancelled', 'The person dismissed it. Show it again only if they ask for it.')
      if (!existing.restorable && existing.kind !== 'plan') return refusal('inactive', 'That artifact was withdrawn and cannot be restored.')
      return { ok: true, outcome: 'update' }
    }
    return { ok: true, outcome: 'update' }
  }
  return { ok: true, outcome: 'create' }
}

const traceLine = (record, action, by) => {
  const label = labelOf(record.kind).toLowerCase()
  if (action === 'cancelled') return by === 'person' ? `You put aside the ${label}.` : `The ${label} was put aside.`
  if (action === 'withdrawn') return by === 'hax' ? `Hax withdrew the ${label}.` : `The ${label} was withdrawn.`
  if (action === 'restored') return `The ${label} is back on the shelf.`
  return `${label[0].toUpperCase()}${label.slice(1)} changed.`
}
const addTrace = (store, record, action, by, at) => {
  const trace = { id: `trace-${store.traces.length + 1}`, at, artifact_id: record.id, kind: record.kind, action, by, text: traceLine(record, action, by) }
  store.traces = [...(store.traces ?? []), trace].slice(-50)
  return trace
}
const auditEntry = (action, by, at, summary, version, extra = {}) => ({ at, by, action, summary, version, ...extra })

function resolveRealId(kind, id) {
  const meta = KINDS[kind]
  let value = cleanId(id)
  if (!value) return ''
  if (value.startsWith(`${kind}:`)) value = value.slice(kind.length + 1)
  if (meta?.refType && meta.refType !== kind && value.startsWith(`${meta.refType}:`)) value = value.slice(meta.refType.length + 1)
  return value
}

function findExisting(store, kind, ref) {
  return store.records.find((r) => r.kind === kind && r.ref?.type === ref.type && r.ref?.id === ref.id)
    ?? store.records.find((r) => r.id === `${kind}:${ref.id}` || r.id === artifactId(kind, ref))
    ?? null
}

/** Present one real object on the shelf, or update the same artifact by id. */
export function presentArtifact(root, input, { now = new Date(), by = 'hax', domain: givenDomain = null } = {}) {
  const parsed = parseArtifactRequest(input)
  if (!parsed.ok) return parsed
  if (parsed.action === 'withdraw') return withdrawArtifact(root, parsed, { now, by })
  const meta = KINDS[parsed.kind]
  const realId = resolveRealId(parsed.kind, parsed.id)
  const at = atIso(now)
  return updateStore(root, (store) => {
    const domain = givenDomain ?? resolveArtifact(root, parsed.kind, realId, { now })
    const ref = domain?.ok && domain.ref ? domain.ref : artifactRef(parsed.kind, realId)
    const existing = findExisting(store, parsed.kind, ref)
    const gate = gateArtifact({ request: { ...parsed, id: realId }, existing, domain, now })
    if (!gate.ok) return { ...gate, changed: false }
    const id = existing?.id ?? artifactId(parsed.kind, ref)
    const version = (existing?.version ?? 0) + 1
    const createdAt = existing?.created_at ?? at
    const title = cleanText(domain.title ?? existing?.title ?? parsed.title ?? meta.label, 200) || meta.label
    const summary = existing ? `${labelOf(parsed.kind)} updated` : `${labelOf(parsed.kind)} shown`
    const snapshot = clone(domain.snapshot ?? {})
    const versionEntry = {
      version, at, by, trigger: parsed.reason, summary, snapshot,
      fingerprint: domain.fingerprint ?? null,
    }
    const record = {
      schema: SCHEMA,
      id,
      kind: parsed.kind,
      mode: domain.mode ?? meta.mode,
      owner: domain.owner ?? meta.owner,
      ref,
      state: 'active',
      version,
      active: true,
      blocking: domain.blocking ?? meta.blocking,
      cancellable: domain.cancellable ?? meta.cancellable,
      restorable: domain.restorable ?? meta.restorable,
      trigger: parsed.reason,
      title,
      links: clone(domain.links ?? []),
      fingerprint: domain.fingerprint ?? null,
      snapshot,
      created_at: createdAt,
      updated_at: at,
      versions: existing ? [...existing.versions, versionEntry] : [versionEntry],
      audit: existing
        ? [...(existing.audit ?? []), auditEntry('updated', by, at, summary, version, { trigger: parsed.reason })]
        : [auditEntry('created', by, at, summary, version, { trigger: parsed.reason })],
    }
    const atIndex = store.records.findIndex((r) => r.id === id)
    if (atIndex >= 0) store.records[atIndex] = record
    else store.records = [...store.records, record]
    return {
      ok: true,
      outcome: gate.outcome,
      updated: gate.outcome === 'update',
      id,
      kind: parsed.kind,
      version,
      active: true,
      title,
      links: record.links,
      summary,
      message: gate.outcome === 'update'
        ? `Updated the ${labelOf(parsed.kind).toLowerCase()} on the shelf (version ${version}).`
        : `The ${labelOf(parsed.kind).toLowerCase()} is now on the shelf (version ${version}).`,
    }
  })
}

/** Hax may withdraw its own non-binding artifact. A plan, approval or host decision is not Hax's to withdraw. */
export function withdrawArtifact(root, input, { now = new Date(), by = 'hax' } = {}) {
  const req = typeof input === 'string' ? { action: 'withdraw', kind: '', id: input } : (input ?? {})
  const kind = cleanText(req.kind, 40).toLowerCase()
  const rawId = cleanId(req.id ?? req.artifact_id ?? req.ref)
  if (!rawId) return refusal('shape', 'Say which artifact to withdraw.')
  if (kind && !has(KINDS, kind)) return refusal('kind', `There is no artifact kind "${kind}".`)
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
      ?? (kind ? store.records.find((r) => r.kind === kind && (r.ref?.id === resolveRealId(kind, rawId) || r.id === `${kind}:${resolveRealId(kind, rawId)}`)) : null)
      ?? null
    if (!record) {
      if (kind === 'approval') return { ...refusal('not-cancellable', 'Approvals are host-owned and cannot be withdrawn by Hax. Only the person\'s real decision or expiry resolves one.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (kind && record.kind !== kind) return { ...refusal('shape', 'That id belongs to another kind of artifact.'), changed: false }
    if (record.kind === 'question') return { ...refusal('not-cancellable', 'A question is the person\'s to answer, skip or cancel; Hax cannot withdraw it.'), changed: false }
    if (!record.active) return { ...refusal('inactive', 'That artifact is not on the shelf.'), changed: false }
    if (record.owner !== 'app' || !record.cancellable) {
      const why = record.kind === 'approval'
        ? 'Approvals are host-owned and cannot be withdrawn. Only the person\'s real decision or expiry resolves one.'
        : record.kind === 'plan'
          ? 'The plan is not Hax\'s to withdraw. It stays until the person decides or changes it.'
          : `The ${labelOf(record.kind).toLowerCase()} cannot be withdrawn. Use its own controls.`
      return { ...refusal('not-cancellable', why), changed: false }
    }
    record.state = 'withdrawn'
    record.active = false
    record.updated_at = at
    record.audit = [...(record.audit ?? []), auditEntry('withdrawn', by, at, `${labelOf(record.kind)} withdrawn`, record.version)]
    const trace = addTrace(store, record, 'withdrawn', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'withdrawn', active: false, trace, title: record.title }
  })
}

/** The person puts aside a non-binding artifact. Approvals, plans and host decisions are refused. */
export function cancelArtifact(root, id, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return refusal('shape', 'Say which artifact to cancel.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
    if (!record) {
      if (rawId.startsWith('approval:')) return { ...refusal('not-cancellable', 'Approvals are host-owned and cannot be cancelled. Only a real approval, decline or expiry resolves one.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (!record.active) return { ...refusal('inactive', 'That artifact is not on the shelf.'), changed: false }
    if (!record.cancellable || record.owner !== 'app') {
      const why = record.kind === 'approval'
        ? 'Approvals are host-owned and cannot be cancelled. Only a real approval, decline or expiry resolves one.'
        : record.kind === 'plan'
          ? 'The plan cannot be cancelled. Use its own decisions: agree, pause or stop it, or keep it.'
          : `The ${labelOf(record.kind).toLowerCase()} is not yours to cancel.`
      return { ...refusal('not-cancellable', why), changed: false }
    }
    if (record.kind === 'question') {
      const cancelled = cancelOpenQuestions(record, { at, by })
      if (!cancelled.length) return { ...refusal('inactive', 'That question is already closed.'), changed: false }
      record.updated_at = at
      const trace = addTrace(store, record, 'cancelled', by, at)
      return { ...questionOutcome(record, { cancelled, trace, title: record.title, record: clone(record) }), changed: true }
    }
    record.state = 'cancelled'
    record.active = false
    record.updated_at = at
    record.audit = [...(record.audit ?? []), auditEntry('cancelled', by, at, `${labelOf(record.kind)} put aside`, record.version)]
    const trace = addTrace(store, record, 'cancelled', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'cancelled', active: false, trace, title: record.title }
  })
}

/** Restore a cancelled or withdrawn non-binding artifact. Restoring appends a new version; nothing is rewritten. */
export function restoreArtifact(root, id, { now = new Date(), by = 'person', domain: fresh = null } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return refusal('shape', 'Say which artifact to restore.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
    if (!record) {
      if (rawId.startsWith('approval:')) return { ...refusal('not-restorable', 'Approvals are host-owned decisions and cannot be restored from history.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (record.active) return { ...refusal('active', 'That artifact is already on the shelf.'), changed: false }
    if (!record.cancellable || !record.restorable) return { ...refusal('not-restorable', `The ${labelOf(record.kind).toLowerCase()} cannot be restored from history.`), changed: false }
    const version = record.version + 1
    const source = fresh?.ok ? fresh : null
    const snapshot = clone(source?.snapshot ?? record.snapshot ?? {})
    const title = cleanText(source?.title ?? record.title ?? labelOf(record.kind), 200) || labelOf(record.kind)
    const summary = `${labelOf(record.kind)} restored`
    record.state = 'active'
    record.active = true
    record.version = version
    record.updated_at = at
    record.title = title
    if (source?.fingerprint) record.fingerprint = source.fingerprint
    if (source?.links) record.links = clone(source.links)
    record.snapshot = snapshot
    record.versions = [...record.versions, { version, at, by, trigger: record.trigger ?? null, summary, snapshot, fingerprint: record.fingerprint ?? null }]
    record.audit = [...(record.audit ?? []), auditEntry('restored', by, at, summary, version)]
    const trace = addTrace(store, record, 'restored', by, at)
    return { ok: true, id: record.id, kind: record.kind, state: 'active', active: true, version, trace, title }
  })
}

const approvalTitle = (request) => cleanText(request?.payload?.title, 200) || APPROVAL_TYPE_LABELS[request?.type] || 'Action'
const isComposeRequest = (request) => request?.type === 'send' && Boolean(request?.payload?.channel)

/** A real pending host approval as an ephemeral artifact record. The approvals ledger stays the truth; never stored. */
function approvalArtifactOf(request) {
  const requested = typeof request?.requested_at === 'string' ? request.requested_at : null
  return {
    schema: SCHEMA,
    id: `approval:${request.id}`,
    kind: 'approval',
    mode: KINDS.approval.mode,
    owner: KINDS.approval.owner,
    ref: artifactRef('approval', request.id),
    state: 'pending',
    version: 1,
    active: true,
    blocking: KINDS.approval.blocking,
    cancellable: false,
    restorable: false,
    trigger: 'decision',
    title: approvalTitle(request),
    links: [],
    fingerprint: request?.payload_hash ?? null,
    approval: clone(request),
    compose: isComposeRequest(request),
    created_at: requested,
    updated_at: requested,
    expires_at: request?.expires_at ?? null,
    versions: [],
    audit: [],
  }
}

/**
 * What the window reads: records with the effective shelf state, the recent cancellation traces, and the real
 * pending host approvals merged in as ephemeral host-owned records. Never writes. A decided or expired approval
 * leaves on the next read, and a stored approval record is ignored because the approvals ledger is authoritative.
 */
export function artifactState(root, { now = new Date() } = {}) {
  let store
  try { store = readArtifactStore(root) } catch (error) { return { ok: false, error: String(error?.message ?? error) } }
  let pending = []
  try { pending = readApprovals(root, { now })?.pending ?? [] } catch { pending = [] }
  const stored = store.records
    .filter((record) => record.kind !== 'approval')
    .map((record) => {
      let active = record.active === true
      if (record.kind === 'plan') {
        const state = resolvePlan(root, record.ref?.id, { now })
        if (!state.ok || state.live === false) active = false
      } else if (record.kind === 'question') {
        const state = questionRecordState(record)
        return {
          ...record,
          state,
          active: state === 'open',
          questions: Array.isArray(record.questions) ? record.questions : [],
          answers: plain(record.answers) ? record.answers : {},
          history: Array.isArray(record.history) ? record.history : [],
          versions: [],
          audit: Array.isArray(record.audit) ? record.audit : [],
        }
      }
      return { ...record, active, versions: Array.isArray(record.versions) ? record.versions : [], audit: Array.isArray(record.audit) ? record.audit : [] }
    })
  const approvals = pending.filter(plain).map(approvalArtifactOf)
  const artifacts = [...stored, ...approvals].sort((a, b) => Number(b.active) - Number(a.active) || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
  return { ok: true, artifacts, traces: store.traces }
}

export default {
  SCHEMA, STORE_SCHEMA, TRIGGERS, ACTIONS, KINDS, QUESTION_STATES, ASK_LIMITS, APPROVAL_TYPE_LABELS,
  artifactId, artifactRef, artifactDir, artifactStorePath, emptyArtifactStore, readArtifactStore,
  parseArtifactRequest, parseAskRequest, resolveArtifact, gateArtifact, presentArtifact, withdrawArtifact,
  cancelArtifact, restoreArtifact, artifactState, planSnapshot,
  createQuestionRecord, answerQuestion, skipQuestion, cancelQuestion, questionRecordState, questionResult,
}
