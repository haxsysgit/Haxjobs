// Plan 059 slice 3: HaxJobs' own artifact records, versions and trigger gate. A persistent artifact is one real
// HaxJobs object shown in the conversation; its domain store stays the truth for actions and data. This module
// keeps the record, the append-only versions, the gate rules, the question records and the per-person store. The
// route and Hax's tools live in haxjobs/hj-artifacts. Pending host approvals are merged in on read from the approvals
// ledger; they are never written to the artifact store.
// Live work records point at one real root Hax run and get their running state from the host resolver on every read;
// the active watch record is synthesised from the real schedule and last look and is never stored either.
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { decideApproval, payloadHash, readApprovals, revokeGrant } from './approvals.mjs'
import { withLock } from './lock.mjs'
import { cardFor, DRAFT_REASONS, twinOf } from './outbox.mjs'
import { planView } from './planview.mjs'
import { paths } from './root.mjs'
import { JOB_EVENTS, readTimeline } from './timeline.mjs'
import { readUserSettings } from './user-settings.mjs'
import { readScheduleState, readWatchState } from './watchstate.mjs'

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
  pack: { mode: 'turn', owner: 'app', blocking: 'none', cancellable: true, restorable: false, triggers: ['asked', 'result', 'offer'], refType: 'pack', needsId: true, label: 'Pack' },
  live: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'run', needsId: false, label: 'Live work' },
  watch: { mode: 'persistent', owner: 'app', blocking: 'none', cancellable: false, restorable: false, triggers: ['asked', 'decision'], refType: 'watch', needsId: false, label: 'Watch' },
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
  const unknown = Object.keys(input).filter((key) => !['action', 'kind', 'id', 'artifact_id', 'ref', 'reason', 'trigger', 'title'].includes(key))
  if (unknown.length) return refusal('shape', `Unknown field "${cleanText(unknown[0], 80)}". Use action, kind, id, reason or title.`)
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
export function resolveArtifact(root, kind, id, { now = new Date(), liveResolver = null } = {}) {
  if (!has(KINDS, kind)) return { ok: false, code: 'kind', reason: `There is no artifact kind "${kind}".` }
  if (kind === 'approval') return { ok: false, code: 'host-only', reason: 'Approvals are host-owned and appear only from a real pending host approval. Hax never authors, approves or fakes one.' }
  if (kind === 'send') return { ok: false, code: 'host-only', reason: 'Hax never sends with an artifact.' }
  if (kind === 'question') return { ok: false, code: 'use-ask', reason: 'Questions are asked with the ask tool and shown as a card in the turn where they are asked, not as an artifact.' }
  if (kind === 'start') return { ok: false, code: 'not-artifact', reason: 'Start is the empty conversation card, not an artifact. The start card shows by itself when the conversation is empty.' }
  if (kind === 'live') return resolveLive(root, id, { now, liveResolver })
  if (kind === 'watch') return resolveWatch(root, id, { now })
  if (kind === 'draft') {
    const draft = readDraft(root, id, { now })
    if (!draft) return { ok: false, code: 'missing', reason: 'There is no draft with that id.' }
    const payload = draft.payload
    return {
      ok: true, kind: 'draft', ref: draft.record.ref, id: draft.record.ref.id,
      title: payload ? draftTitle(payload) : draft.record.title,
      state: draft.state, live: draft.state === 'open', offer: draft.state === 'open', hasOutcome: true,
      links: payload ? draftLinks(payload) : clone(draft.record.links ?? []),
      snapshot: { payload: payload ? clone(payload) : null },
      fingerprint: payload ? draftFingerprint(payload) : draft.record.fingerprint ?? null,
      request_id: draft.record.request_id ?? null,
    }
  }
  if (kind === 'job' || kind === 'pack') return resolveOneOff(root, kind, id)
  if (kind !== 'plan') return { ok: false, code: 'not-ready', reason: `The ${labelOf(kind).toLowerCase()} artifact is not ready in this app yet.` }
  return resolvePlan(root, id, { now })
}

function resolvePlan(root, id, { now = new Date() } = {}) {
  if (!cleanId(id)) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  let view
  try { view = planView(root, { now }) } catch { return { ok: false, code: 'unreadable', reason: 'The plan could not be read just now.' } }
  const s = (view.strategies ?? []).find((x) => x.id === id)
  if (!s) return { ok: false, code: 'missing', reason: 'There is no plan with that id.' }
  if (!['agreed', 'draft', 'paused'].includes(s.status)) return { ok: false, code: 'ended', reason: 'That plan has ended, so it is not shown in the conversation. The plan page still has it.' }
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

// ----- draft email records -----
// A draft is an app-owned persistent artifact whose real send authority stays in the approvals ledger. The record
// keeps a stable id, the append-only versions and the current request id; the visible state and active flag are
// derived on every read from that real request, so a sent, declined or expired card can never leave a ghost in the
// conversation. Approvals and send requests are never written to artifacts.json.

const DRAFT_VERSION_SUMMARY = 'Draft email written'
const cleanPayload = (payload) => {
  if (!plain(payload)) return {}
  const { problem: _problem, ...rest } = payload
  return rest
}
const samePayload = (a, b) => payloadHash(cleanPayload(a)) === payloadHash(cleanPayload(b))
export const sameDraftPayload = (a, b) => samePayload(a, b)

/** The plain title a draft shows: who it is to, then the subject or the site. */
export function draftTitle(payload) {
  if (!plain(payload)) return 'Draft email'
  if (payload.channel === 'message') {
    const to = cleanText(payload.to, 120) || 'someone'
    const site = cleanText(payload.site, 80)
    return cleanText(`Message to ${to}${site ? ` on ${site}` : ''}`, 200) || 'Draft message'
  }
  const list = Array.isArray(payload.to) ? payload.to : [payload.to]
  const to = list.map((a) => cleanText(a, 120)).filter(Boolean).join(', ')
  const subject = cleanText(payload.subject, 120)
  return cleanText(`Email to ${to || 'someone'}${subject ? `: ${subject}` : ''}`, 200) || 'Draft email'
}

/** The one real link a draft carries: the job it is about, when it is about one. */
export function draftLinks(payload) {
  const appId = plain(payload) && typeof payload.app_id === 'string' ? cleanId(payload.app_id) : ''
  return appId ? [{ kind: 'job', id: appId }] : []
}

const draftFingerprint = (payload) => (plain(payload) ? payloadHash(cleanPayload(payload)) : null)
const draftPayloadOf = (record) => {
  const snap = record?.snapshot?.payload
  if (plain(snap)) return snap
  return plain(record?.payload) ? record.payload : null
}

/** What a later version changed, in a few plain words for History. */
export function draftChangeSummary(prev, next) {
  const a = cleanPayload(prev), b = cleanPayload(next)
  const parts = []
  const email = a.channel === 'email' || b.channel === 'email'
  const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null)
  if (email) {
    if (!same(a.to, b.to)) parts.push('recipient')
    if (!same(a.cc, b.cc)) parts.push('CC')
    if (String(a.subject ?? '') !== String(b.subject ?? '')) parts.push('subject')
    if (String(a.body ?? '') !== String(b.body ?? '')) parts.push('wording')
    if (String(a.reply_to_message_id ?? '') !== String(b.reply_to_message_id ?? '')) parts.push('reply')
  } else {
    if (String(a.to ?? '') !== String(b.to ?? '')) parts.push('recipient')
    if (String(a.site ?? '') !== String(b.site ?? '') || String(a.page ?? '') !== String(b.page ?? '')) parts.push('reply')
    if (String(a.text ?? '') !== String(b.text ?? '')) parts.push('wording')
  }
  const files = (p) => JSON.stringify((Array.isArray(p.files) ? p.files : []).map((f) => ({ path: f?.path ?? null, sha256: f?.sha256 ?? null, name: f?.name ?? null })))
  if (files(a) !== files(b)) parts.push('files')
  if (!parts.length) return 'Changed'
  if (parts.length === 1) return `Changed ${parts[0]}`
  if (parts.length === 2) return `Changed ${parts[0]} and ${parts[1]}`
  return `Changed ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`
}

/** The derived state of one draft from its stored record and its current real send request. */
export function draftStateOf(record, request) {
  if (record?.state === 'cancelled' || record?.state === 'withdrawn') return 'cancelled'
  if (request?.state === 'spent') return 'sent'
  // Sending a message channel leaves the request granted until Hax spends it; the draft is already done with.
  if (record?.state === 'open' && record?.active === false) return 'sent'
  if (request && (request.state === 'pending' || request.state === 'active')) return 'open'
  return 'inactive'
}

function findDraftRecord(store, rawId) {
  const id = cleanId(rawId)
  if (!id) return null
  const bare = resolveRealId('draft', id)
  return store.records.find((r) => r.kind === 'draft' && r.id === id)
    ?? store.records.find((r) => r.kind === 'draft' && (r.ref?.id === bare || r.id === `draft:${bare}`))
    ?? null
}

function requestLookup(root, now) {
  let view = null
  try { view = readApprovals(root, { now }) } catch { view = null }
  const valid = view?.valid === true
  const requests = valid ? view.requests ?? [] : []
  return { valid, requests, requestFor: (id) => (typeof id === 'string' && id ? requests.find((r) => r.id === id) ?? null : null) }
}

/** One draft record, its current payload and the real send request behind it. Read-only; null when missing. */
export function readDraft(root, rawId, { now = new Date() } = {}) {
  const store = readArtifactStore(root)
  const record = findDraftRecord(store, rawId)
  if (!record) return null
  const looked = requestLookup(root, now)
  const request = looked.requestFor(record.request_id)
  return { record, payload: draftPayloadOf(record), request, state: draftStateOf(record, request) }
}

function draftVersionEntry(version, at, by, summary, payload, requestId) {
  return {
    version, at, by, summary,
    snapshot: { payload: clone(payload) },
    ...(requestId ? { request_id: requestId } : {}),
  }
}

function newDraftRecord(id, payload, requestId, at, by) {
  const version = 1
  return {
    schema: SCHEMA,
    id,
    kind: 'draft',
    mode: KINDS.draft.mode,
    owner: KINDS.draft.owner,
    ref: { type: 'draft', id: id.slice('draft:'.length) },
    state: 'open',
    version,
    active: true,
    blocking: KINDS.draft.blocking,
    cancellable: KINDS.draft.cancellable,
    restorable: KINDS.draft.restorable,
    trigger: 'offer',
    title: draftTitle(payload),
    links: draftLinks(payload),
    fingerprint: draftFingerprint(payload),
    request_id: requestId,
    payload: clone(payload),
    snapshot: { payload: clone(payload) },
    versions: [draftVersionEntry(version, at, by, DRAFT_VERSION_SUMMARY, payload, requestId)],
    audit: [auditEntry('created', by, at, DRAFT_VERSION_SUMMARY, version, { trigger: 'offer' })],
    created_at: at,
    updated_at: at,
  }
}

function applyDraftPayload(record, payload, changed, summary, by, at, requestId, trigger) {
  if (changed) {
    record.version = (record.version ?? 0) + 1
    record.versions = [...(record.versions ?? []), draftVersionEntry(record.version, at, by, summary, payload, requestId)]
    record.payload = clone(payload)
    record.snapshot = { payload: clone(payload) }
    record.title = draftTitle(payload)
    record.links = draftLinks(payload)
    record.fingerprint = draftFingerprint(payload)
    if (trigger) record.trigger = trigger
    record.audit = [...(record.audit ?? []), auditEntry('updated', by, at, summary, record.version, trigger ? { trigger } : {})]
  }
  record.request_id = requestId
  record.state = 'open'
  record.active = true
  record.updated_at = at
  return record
}

/**
 * Record a draft composed by mail_compose. A new compose reuses the draft already known for the same request or the
 * same email twin, so a forgetful repeat still lands on one card and a put-aside draft is reopened rather than
 * duplicated; otherwise it creates a new draft. Writes nothing when the payload and request are unchanged.
 */
export function saveNewComposeDraft(root, { requestId, payload, now = new Date(), by = 'hax' } = {}) {
  const at = atIso(now)
  return updateStore(root, (store) => {
    const looked = requestLookup(root, now)
    const reusable = [...store.records].reverse().find((record) => {
      if (record.kind !== 'draft') return false
      const request = looked.requestFor(record.request_id)
      if (draftStateOf(record, request) === 'sent') return false
      if (record.request_id === requestId) return true
      const prev = draftPayloadOf(record)
      return prev ? twinOf(prev, payload) : false
    })
    if (reusable) {
      const prev = draftPayloadOf(reusable)
      const changed = !prev || !samePayload(prev, payload)
      const sameRequest = reusable.request_id === requestId
      const wasPutAside = reusable.state === 'cancelled' || reusable.state === 'withdrawn'
      if (!changed && sameRequest && !wasPutAside) {
        return { ok: true, id: reusable.id, version: reusable.version, changed: false, changedVersion: false, created: false, request_id: reusable.request_id, title: reusable.title, links: clone(reusable.links ?? []), unchanged: true }
      }
      if (!changed) {
        reusable.request_id = requestId
        reusable.state = 'open'
        reusable.active = true
        reusable.updated_at = at
        reusable.audit = [...(reusable.audit ?? []), auditEntry('updated', by, at, wasPutAside ? 'Draft email shown again' : 'Draft email card refreshed', reusable.version)]
        return { ok: true, id: reusable.id, version: reusable.version, changed: true, changedVersion: false, created: false, request_id: reusable.request_id, title: reusable.title, links: clone(reusable.links ?? []) }
      }
      const summary = draftChangeSummary(prev, payload)
      applyDraftPayload(reusable, payload, true, summary, by, at, requestId, 'result')
      return { ok: true, id: reusable.id, version: reusable.version, changed: true, changedVersion: true, created: false, request_id: reusable.request_id, title: reusable.title, links: clone(reusable.links ?? []), summary }
    }
    let hex = randomBytes(6).toString('hex')
    while (store.records.some((r) => r.kind === 'draft' && (r.id === `draft:${hex}` || r.ref?.id === hex))) hex = randomBytes(6).toString('hex')
    const id = `draft:${hex}`
    const record = newDraftRecord(id, payload, requestId, at, by)
    store.records = [...store.records, record]
    return { ok: true, id: record.id, version: record.version, changed: true, changedVersion: true, created: true, request_id: record.request_id, title: record.title, links: clone(record.links), summary: DRAFT_VERSION_SUMMARY }
  })
}

/** Append the next version to one existing draft, or point it at a refreshed request when nothing changed. */
export function updateDraft(root, { id, requestId, payload, now = new Date(), by = 'hax' } = {}) {
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = findDraftRecord(store, id)
    if (!record) return { ...refusal('missing', 'There is no draft with that id.'), changed: false }
    const prev = draftPayloadOf(record)
    const changed = !prev || !samePayload(prev, payload)
    const sameRequest = record.request_id === requestId
    if (!changed && sameRequest) {
      return { ok: true, id: record.id, version: record.version, changed: false, changedVersion: false, request_id: record.request_id, title: record.title, links: clone(record.links ?? []), record: clone(record), unchanged: true }
    }
    if (!changed) {
      record.request_id = requestId
      record.updated_at = at
      record.audit = [...(record.audit ?? []), auditEntry('updated', by, at, 'Draft email card refreshed', record.version)]
      return { ok: true, id: record.id, version: record.version, changed: true, changedVersion: false, request_id: record.request_id, title: record.title, links: clone(record.links ?? []), record: clone(record) }
    }
    const summary = draftChangeSummary(prev, payload)
    applyDraftPayload(record, payload, true, summary, by, at, requestId, 'result')
    return { ok: true, id: record.id, version: record.version, changed: true, changedVersion: true, request_id: record.request_id, title: record.title, links: clone(record.links ?? []), summary, record: clone(record) }
  })
}

function draftForRequest(store, requestId) {
  if (typeof requestId !== 'string' || !requestId) return null
  const drafts = store.records.filter((r) => r.kind === 'draft')
  return drafts.findLast((r) => r.request_id === requestId)
    ?? drafts.findLast((r) => (Array.isArray(r.versions) ? r.versions : []).some((v) => v?.request_id === requestId))
    ?? null
}

/** True only when this person already has a draft record for that send request; a legacy card writes nothing. */
function hasDraftForRequest(root, requestId) {
  if (typeof requestId !== 'string' || !requestId || !existsSync(artifactStorePath(root))) return false
  try { return Boolean(draftForRequest(readArtifactStore(root), requestId)) } catch { return false }
}

function draftPersonEdit(record, payload, { at, by, requestId, keepSent }) {
  const content = cleanPayload(payload)
  const prev = draftPayloadOf(record)
  const changed = !prev || !samePayload(prev, content)
  let summary = ''
  if (changed) {
    summary = draftChangeSummary(prev, content)
    applyDraftPayload(record, content, true, summary, by, at, requestId, null)
  } else {
    record.request_id = requestId
    record.state = 'open'
    record.active = true
    record.updated_at = at
  }
  if (keepSent) record.active = false
  return { changed, summary }
}

/** The person pressed Send and the app sent it: end the draft as sent, pointing at the request actually spent. */
export function markDraftSent(root, { requestId, spentRequestId, payload, now = new Date() } = {}) {
  if (!hasDraftForRequest(root, requestId)) return { ok: true, updated: false, changed: false }
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = draftForRequest(store, requestId)
    if (!record) return { ok: true, updated: false, changed: false }
    const edit = draftPersonEdit(record, payload, { at, by: 'person', requestId: spentRequestId ?? requestId, keepSent: true })
    record.audit = [...(record.audit ?? []), auditEntry('sent', 'person', at, 'Draft email sent', record.version)]
    return { ok: true, updated: true, id: record.id, version: record.version, changed: true, edited: edit.changed, request_id: record.request_id }
  })
}

/** A send that failed left the person's words on a new card: keep those words on the same draft and follow the card. */
export function markDraftSendFailed(root, { requestId, nextRequestId, payload, now = new Date() } = {}) {
  if (!hasDraftForRequest(root, requestId)) return { ok: true, updated: false, changed: false }
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = draftForRequest(store, requestId)
    if (!record) return { ok: true, updated: false, changed: false }
    const edit = draftPersonEdit(record, payload, { at, by: 'person', requestId: nextRequestId, keepSent: false })
    record.audit = [...(record.audit ?? []), auditEntry('updated', 'person', at, 'Send did not go; the card is still here', record.version)]
    return { ok: true, updated: true, id: record.id, version: record.version, changed: true, edited: edit.changed, request_id: record.request_id }
  })
}

/** The person asked Hax to change the draft: keep their own edits and follow the request that holds the question. */
export function markDraftAskedChange(root, { requestId, nextRequestId, payload, now = new Date() } = {}) {
  if (!hasDraftForRequest(root, requestId)) return { ok: true, updated: false, changed: false }
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = draftForRequest(store, requestId)
    if (!record) return { ok: true, updated: false, changed: false }
    draftPersonEdit(record, payload, { at, by: 'person', requestId: nextRequestId ?? requestId, keepSent: false })
    record.audit = [...(record.audit ?? []), auditEntry('updated', 'person', at, 'Asked Hax to change it', record.version)]
    return { ok: true, updated: true, id: record.id, version: record.version, changed: true, request_id: record.request_id }
  })
}

/** Files of a draft put aside that can still be restored: the copies stay for History until it is sent or dropped. */
export function draftKeptFiles(root) {
  const store = readArtifactStore(root)
  const kept = []
  for (const record of store.records) {
    if (record.kind !== 'draft' || !['cancelled', 'withdrawn'].includes(record.state)) continue
    const payload = draftPayloadOf(record)
    for (const file of Array.isArray(payload?.files) ? payload.files : []) if (typeof file?.path === 'string' && file.path) kept.push(file.path)
  }
  return kept
}

function closeDraftRecord(store, root, record, { at, by, action }) {
  const looked = requestLookup(root, at)
  if (!looked.valid) return { ...refusal('ledger', 'The approval record cannot be trusted, so the draft was not put aside.'), changed: false }
  const request = looked.requestFor(record.request_id)
  if (draftStateOf(record, request) === 'sent') return { ...refusal('inactive', 'That draft has already been sent.'), changed: false }
  if (record.state === 'cancelled' || record.state === 'withdrawn') return { ...refusal('inactive', 'That draft is already put aside.'), changed: false }
  const reason = action === 'withdrawn' ? DRAFT_REASONS.withdraw : DRAFT_REASONS.cancel
  if (request?.state === 'pending') {
    const declined = decideApproval(root, { id: request.id, decision: 'decline', by, reason, now: at })
    if (!declined.ok) return { ...refusal('ledger', `The send card could not be closed (${declined.reason}), so the draft was not put aside.`), changed: false }
  } else if (request?.state === 'active' && request.grant_id) {
    const revoked = revokeGrant(root, { grant_id: request.grant_id, by, reason, now: at })
    if (!revoked.ok) return { ...refusal('ledger', `The send grant could not be closed (${revoked.reason}), so the draft was not put aside.`), changed: false }
  }
  record.state = action === 'withdrawn' ? 'withdrawn' : 'cancelled'
  record.active = false
  record.updated_at = at
  const summary = action === 'withdrawn' ? 'Draft email withdrawn' : 'Draft email put aside'
  record.audit = [...(record.audit ?? []), auditEntry(action, by, at, summary, record.version)]
  const trace = addTrace(store, record, action, by, at)
  return { ok: true, id: record.id, kind: 'draft', state: record.state, active: false, version: record.version, trace, title: record.title }
}

/** The objective checks HaxJobs can make. Returns the outcome or a short refusal. No card is rendered on a refusal. */
export function gateArtifact({ request, existing = null, domain = null, now = new Date() } = {}) {
  if (request?.kind === 'start') {
    return refusal('not-artifact', 'Start is the empty conversation card, not an artifact. The start card shows by itself when the conversation is empty.')
  }
  if (!domain || domain.ok !== true) return refusal(domain?.code ?? 'missing', domain?.reason ?? 'There is no real object to show.')
  if (domain.live === false) return refusal('ended', domain.reason ?? 'That object is no longer live, so it cannot be shown.')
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
  if (request.kind === 'live' && request.reason === 'asked' && domain.running !== true) {
    return refusal('ended', 'That run has finished, so it is not shown in the conversation. Open Under the desk to read it.')
  }
  if (existing) {
    if (existing.active) {
      if (existing.fingerprint && domain.fingerprint && existing.fingerprint === domain.fingerprint) {
        return refusal('duplicate', 'It is already shown in the conversation and has not changed. Point to it or open its page instead.')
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
  if (action === 'restored') return `The ${label} is back in the conversation.`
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

// ----- live work records -----
// A live record is an app-owned persistent card for one real root Hax run in this workspace. The record stores when
// and why Hax showed it; the running state is always read fresh from the live resolver on every read, so a finished
// asked run leaves the conversation without a ghost. One run has one record. A live run is never ambient: only an explicit
// artifact call for a real run creates one, and Stop, Retry and Open stay the existing client run controls.

export const LIVE_STATES = Object.freeze(['running', 'waiting', 'stopped', 'done', 'unknown'])
const LIVE_SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const liveUnavailable = (reason = 'The run list is not available right now.') => ({ ok: false, code: 'unavailable', reason })

function cleanLiveSteps(steps) {
  if (!Array.isArray(steps)) return []
  return steps.slice(0, 12).map((step) => {
    const text = cleanText(step?.text ?? step?.label ?? step?.content ?? '', 200)
    const status = cleanText(step?.status ?? '', 40)
    return text ? { text, status } : null
  }).filter(Boolean)
}

/** Clean and check one live resolution. A missing or malformed resolution is refused rather than guessed. */
function normalizeLiveState(runId, raw) {
  if (!plain(raw)) return { ok: false, code: 'missing', reason: 'There is no live Hax run with that id in this workspace.' }
  const plainState = raw.ok === undefined && (typeof raw.running === 'boolean' || typeof raw.exists === 'boolean' || typeof raw.state === 'string' || typeof raw.sessionId === 'string')
  if (raw.ok !== true && !plainState) {
    return {
      ok: false,
      code: cleanText(raw.code, 40) || 'missing',
      reason: cleanText(raw.reason, 240) || 'That run cannot be shown.',
    }
  }
  const running = raw.running === true
  const endedReason = typeof raw.ended === 'string' ? raw.ended : typeof raw.ended?.reason === 'string' ? raw.ended.reason : null
  const ended = endedReason ? { reason: cleanText(endedReason, 40) || 'unknown' } : null
  const attention = raw.attention === true || (raw.attention === undefined && !running && Boolean(ended && ended.reason !== 'completed'))
  const steps = cleanLiveSteps(raw.steps)
  const waiting = raw.waiting === true
  const fallbackState = running ? (waiting ? 'waiting' : 'running') : attention ? 'stopped' : 'done'
  const state = LIVE_STATES.includes(raw.state) ? raw.state : fallbackState
  return {
    ok: true,
    sessionId: cleanId(raw.sessionId) || runId,
    title: cleanText(raw.title, 200) || cleanText(raw.prompt, 120) || KINDS.live.label,
    running,
    state,
    status: state,
    exists: raw.exists !== false,
    attention,
    waiting,
    current: cleanText(raw.current, 200) || steps.find((step) => step.status === 'in_progress')?.text || steps.at(-1)?.text || null,
    steps,
    ended,
    available: raw.available !== false,
  }
}

function openQuestionSessionsOf(store) {
  const open = new Set()
  for (const record of store?.records ?? []) {
    if (record?.kind !== 'question') continue
    if (questionRecordState(record) !== 'open' || record.active === false) continue
    const sessionId = cleanId(record.session_id)
    if (sessionId) open.add(sessionId)
  }
  return open
}

/** An open HaxJobs question for the running conversation makes the run read as waiting for the person. */
function withLiveWaiting(root, live, openSessions = null) {
  if (!live?.ok || !live.running || live.waiting) return live
  const open = openSessions ?? (() => { try { return openQuestionSessionsOf(readArtifactStore(root)) } catch { return new Set() } })()
  if (!open.has(live.sessionId)) return live
  return { ...live, waiting: true, state: 'waiting', status: 'waiting' }
}

const liveFingerprint = (live) => createHash('sha1').update(JSON.stringify({
  id: live.sessionId, title: live.title, running: live.running, state: live.state,
  attention: live.attention, waiting: live.waiting, current: live.current, steps: live.steps, ended: live.ended,
})).digest('hex')

/** The real-object domain for one live run. `live` is false when the run has finished and is not waiting for a look. */
function liveDomain(live) {
  const running = live.running === true
  const attention = live.attention === true && live.exists !== false
  const showable = running || attention
  return {
    ok: true,
    kind: 'live',
    ref: artifactRef('live', live.sessionId),
    id: live.sessionId,
    title: live.title,
    live: showable,
    running,
    attention,
    hasOutcome: true,
    links: [{ kind: 'run', id: live.sessionId }],
    snapshot: {
      session_id: live.sessionId,
      title: live.title,
      running: live.running,
      state: live.state,
      attention: live.attention,
      waiting: live.waiting,
      current: live.current,
      steps: clone(live.steps),
      ended: clone(live.ended),
    },
    fingerprint: liveFingerprint(live),
    ...(showable ? {} : { reason: 'That run has finished, so it is not shown in the conversation. Open Under the desk to read it.' }),
  }
}

function findLiveRecord(store, runId) {
  return store.records.find((r) => r.kind === 'live' && r.id === `live:${runId}`)
    ?? store.records.find((r) => r.kind === 'live' && (r.run_id === runId || r.ref?.id === runId))
    ?? null
}

function resolveLive(root, rawId, { now = new Date(), liveResolver = null } = {}) {
  const runId = resolveRealId('live', rawId)
  if (!runId || !LIVE_SESSION_ID.test(runId) || runId.includes('..')) {
    return { ok: false, code: 'invalid', reason: 'That is not a run id.' }
  }
  if (typeof liveResolver !== 'function') return liveUnavailable('The run list is not available right now, so that run cannot be shown.')
  const finish = (value) => {
    const live = normalizeLiveState(runId, value)
    if (!live.ok) return live
    const waited = withLiveWaiting(root, live)
    return liveDomain(waited)
  }
  let raw
  try { raw = liveResolver(runId, { now }) } catch { return liveUnavailable('The run list could not be read just now, so that run cannot be shown.') }
  if (raw && typeof raw.then === 'function') {
    return raw.then(finish, () => liveUnavailable('The run list could not be read just now, so that run cannot be shown.'))
  }
  return finish(raw)
}

function presentLive(root, parsed, { now = new Date(), by = 'hax', sessionId = null, callId = null, liveResolver = null } = {}) {
  const at = atIso(now)
  const rawId = cleanId(parsed.id)
  const caller = cleanId(sessionId) || null
  const wantsCurrent = !rawId || rawId === 'current'
  const runId = wantsCurrent ? caller : resolveRealId('live', rawId)
  if (!runId) {
    return { ...refusal('session', 'A live card needs the run id, or a live Hax conversation session. No card was shown.'), changed: false }
  }
  if (!LIVE_SESSION_ID.test(runId) || runId.includes('..')) return { ...refusal('invalid', 'That is not a run id.'), changed: false }
  // The calling run is running right now, so a current-run card can still be stored when the session list is briefly
  // unavailable. An explicit run id is never guessed: it is refused until the run list can confirm it.
  const currentFallback = () => ({
    ok: true, sessionId: runId, title: cleanText(parsed.title, 200) || KINDS.live.label,
    running: true, state: 'running', status: 'running', exists: true, attention: false, waiting: false,
    current: null, steps: [], ended: null, available: false,
  })
  const resolved = (() => {
    if (typeof liveResolver !== 'function') {
      return wantsCurrent ? currentFallback() : liveUnavailable('The run list is not available right now, so that run cannot be shown.')
    }
    let raw
    try { raw = liveResolver(runId, { now }) } catch { raw = liveUnavailable('The run list could not be read just now, so no card was shown.') }
    const finish = (value) => {
      const live = normalizeLiveState(runId, value)
      if (live.ok) return live
      if (wantsCurrent && live.code === 'unavailable') return currentFallback()
      return live
    }
    if (raw && typeof raw.then === 'function') {
      return raw.then(finish, () => (wantsCurrent ? currentFallback() : liveUnavailable('The run list could not be read just now, so no card was shown.')))
    }
    return finish(raw)
  })()
  const after = (out) => {
    if (!out?.ok) return { ...refusal(out?.code ?? 'missing', out?.reason ?? 'That run cannot be shown.'), changed: false }
    const live = withLiveWaiting(root, out)
    const domain = liveDomain(live)
    return updateStore(root, (store) => {
      const existing = findLiveRecord(store, runId)
      const gate = gateArtifact({ request: { ...parsed, id: runId }, existing, domain, now })
      if (!gate.ok) return { ...gate, changed: false }
      const meta = KINDS.live
      const id = `live:${runId}`
      const version = (existing?.version ?? 0) + 1
      const createdAt = existing?.created_at ?? at
      const title = cleanText(live.title, 200) || cleanText(existing?.title ?? parsed.title ?? meta.label, 200) || meta.label
      const summary = existing ? 'Live work updated' : 'Live work shown'
      const snapshot = clone(domain.snapshot)
      const versionEntry = { version, at, by, trigger: parsed.reason, summary, snapshot, fingerprint: domain.fingerprint }
      const record = {
        schema: SCHEMA,
        id,
        kind: 'live',
        mode: meta.mode,
        owner: meta.owner,
        ref: domain.ref,
        state: 'open',
        version,
        active: true,
        blocking: meta.blocking,
        cancellable: false,
        restorable: false,
        trigger: parsed.reason,
        title,
        links: clone(domain.links),
        fingerprint: domain.fingerprint,
        snapshot,
        run_id: runId,
        session_id: caller ?? runId,
        call_id: cleanId(callId) || null,
        created_at: createdAt,
        updated_at: at,
        versions: existing ? [...(existing.versions ?? []), versionEntry] : [versionEntry],
        audit: existing
          ? [...(existing.audit ?? []), auditEntry('updated', by, at, summary, version, { trigger: parsed.reason })]
          : [auditEntry('created', by, at, summary, version, { trigger: parsed.reason })],
      }
      const atIndex = store.records.findIndex((r) => r.kind === 'live' && (r.id === id || r.run_id === runId))
      if (atIndex >= 0) store.records[atIndex] = record
      else store.records = [...store.records, record]
      const stateWords = { running: 'running', waiting: 'waiting for the person', stopped: 'stopped and needs a look', done: 'finished', unknown: 'not available' }
      const stateWord = stateWords[live.state] ?? cleanText(live.state, 40)
      return {
        ok: true,
        outcome: gate.outcome,
        updated: Boolean(existing),
        id,
        kind: 'live',
        version,
        active: true,
        state: 'open',
        trigger: parsed.reason,
        title,
        links: clone(record.links),
        run_id: runId,
        session_id: record.session_id,
        live: clone(live),
        snapshot: clone(snapshot),
        summary,
        message: existing
          ? `Updated the live work in the conversation (version ${version}); "${title}" is ${stateWord}.`
          : `The live work is now shown in the conversation (version ${version}); "${title}" is ${stateWord}.`,
      }
    })
  }
  if (resolved && typeof resolved.then === 'function') return resolved.then(after)
  return after(resolved)
}

function liveRecordArtifact(root, record, { now, liveResolver, openQuestionSessions }) {
  const runId = cleanId(record.run_id ?? record.ref?.id)
  const base = {
    ...record,
    run_id: runId,
    links: Array.isArray(record.links) && record.links.length ? clone(record.links) : (runId ? [{ kind: 'run', id: runId }] : []),
    versions: Array.isArray(record.versions) ? record.versions : [],
    audit: Array.isArray(record.audit) ? record.audit : [],
  }
  const unavailable = (code) => ({
    sessionId: runId,
    title: cleanText(record.title, 200) || KINDS.live.label,
    running: false,
    state: code === 'unavailable' ? 'unknown' : 'done',
    status: code === 'unavailable' ? 'unknown' : 'done',
    exists: false,
    attention: false,
    waiting: false,
    current: null,
    steps: [],
    ended: null,
    available: false,
  })
  const finish = (out) => {
    if (!runId) return { ...base, state: 'ended', active: false, live: unavailable('invalid') }
    const live = normalizeLiveState(runId, out)
    if (!live.ok) return { ...base, state: 'ended', active: false, live: unavailable(live.code) }
    const waited = withLiveWaiting(root, live, openQuestionSessions)
    const active = waited.running === true || (record.trigger === 'decision' && waited.exists === true && waited.attention === true)
    return {
      ...base,
      state: active ? 'open' : 'ended',
      active,
      title: waited.title || record.title,
      live: waited,
    }
  }
  if (!runId || typeof liveResolver !== 'function') return finish(liveUnavailable())
  let raw
  try { raw = liveResolver(runId, { now }) } catch { return finish(liveUnavailable()) }
  if (raw && typeof raw.then === 'function') return raw.then(finish, () => finish(liveUnavailable()))
  return finish(raw)
}

// ----- active watch control -----
// The watch is real host state, not a stored artifact. An active watch record appears in the conversation only while the
// schedule is off or the last scheduled look failed; when the schedule is on and the last look is fine it is absent,
// never a ghost. Pause and resume go through the real Settings owner route, and the watch page opens the details.

const WATCH_HOUR = (hours) => (Array.isArray(hours) ? hours : []).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23)

/** The active watch artifact for this person, or null when there is no pending watch control. Never writes. */
export function watchArtifactOf(root, { now = new Date() } = {}) {
  const at = atIso(now)
  let user
  try { user = readUserSettings(root) } catch { return null }
  const scheduleOn = user?.watch?.schedule !== false
  const hours = WATCH_HOUR(user?.watch?.hours)
  const slots = hours.length ? [...new Set(hours)].sort((a, b) => a - b) : [8, 20]
  let scheduleState
  try { scheduleState = readScheduleState(root) } catch { scheduleState = { last_slot: null, last_at: null, last_ok: null, found: null, morning_id: null } }
  const paused = !scheduleOn
  const failed = scheduleState?.last_ok === false
  if (!paused && !failed) return null
  let view = null
  try { view = readWatchState(root, { now, hours: slots, auto: false }) } catch { view = null }
  const control = paused ? 'resume' : 'retry'
  const title = paused ? 'Watch paused' : 'Watch needs a look'
  const pad = (n) => String(n).padStart(2, '0')
  const snapshot = {
    schedule: scheduleOn,
    paused,
    control,
    hours: slots,
    times: slots.map((h) => `${pad(h)}:00`),
    zone: view?.schedule?.zone ?? 'UTC',
    next_run: view?.next_run ?? null,
    next_run_when: view?.next_run_when ?? null,
    last_run: view?.last_run ?? scheduleState?.last_at ?? null,
    last_run_when: view?.last_run_when ?? null,
    last_day: view?.last_day ?? null,
    last_ok: scheduleState?.last_ok ?? null,
    last_found: Number.isFinite(view?.last_found) ? view.last_found : (Number.isFinite(scheduleState?.found) ? scheduleState.found : null),
    schedule_state: {
      last_slot: scheduleState?.last_slot ?? null,
      last_at: scheduleState?.last_at ?? null,
      last_ok: scheduleState?.last_ok ?? null,
      found: scheduleState?.found ?? null,
      morning_id: scheduleState?.morning_id ?? null,
    },
  }
  return {
    schema: SCHEMA,
    id: 'watch:active',
    kind: 'watch',
    mode: KINDS.watch.mode,
    owner: KINDS.watch.owner,
    ref: artifactRef('watch', 'active'),
    state: 'open',
    version: 1,
    active: true,
    blocking: KINDS.watch.blocking,
    cancellable: false,
    restorable: false,
    trigger: 'decision',
    title,
    control,
    links: [{ kind: 'watch', id: 'active' }],
    fingerprint: `watch:${control}:${snapshot.last_run ?? ''}:${snapshot.last_ok}:${slots.join(',')}`,
    snapshot,
    created_at: at,
    updated_at: at,
    versions: [],
    audit: [],
  }
}

const WATCH_IDS = new Set(['active', 'current', 'watch', 'watch:active'])

function resolveWatch(root, rawId, { now = new Date() } = {}) {
  const id = cleanId(rawId)
  if (id && !WATCH_IDS.has(id)) {
    return { ok: false, code: 'missing', reason: 'There is only one active watch control, under id "active". Open the watch to see its state.' }
  }
  const watch = watchArtifactOf(root, { now })
  if (!watch) {
    return { ok: false, code: 'no-control', reason: 'The watch is running on its schedule and its last look was fine, so there is nothing to control; open the watch to see its state.' }
  }
  return {
    ok: true,
    kind: 'watch',
    ref: watch.ref,
    id: 'active',
    title: watch.title,
    live: true,
    hasOutcome: true,
    links: clone(watch.links),
    snapshot: clone(watch.snapshot),
    control: watch.control,
    fingerprint: watch.fingerprint,
  }
}

function presentWatch(root, parsed, { now = new Date() } = {}) {
  const id = cleanId(parsed.id)
  if (id && !WATCH_IDS.has(id)) {
    return { ...refusal('missing', 'There is only one active watch control, under id "active". Open the watch to see its state.'), changed: false }
  }
  let watch
  try { watch = watchArtifactOf(root, { now }) } catch { watch = null }
  if (!watch) {
    return { ...refusal('no-control', 'The watch is running on its schedule and its last look was fine, so there is nothing to control; open the watch to see its state.'), changed: false }
  }
  return {
    ok: true,
    outcome: 'show',
    updated: false,
    id: watch.id,
    kind: 'watch',
    version: 1,
    active: true,
    state: 'open',
    trigger: parsed.reason,
    title: watch.title,
    control: watch.control,
    links: clone(watch.links),
    snapshot: clone(watch.snapshot),
    summary: `${watch.title} is shown in the conversation`,
    message: `${watch.title} is shown in the conversation. Use the card to ${watch.control === 'resume' ? 'resume the schedule' : 'open the watch and retry'}.`,
  }
}

// ----- one-off job and pack cards -----
// A job or pack card belongs to the turn that showed it: it is stored with the call and session that asked for it,
// never becomes a card in the conversation, and refuses an unchanged repeat in the same session within two minutes.

const ONE_OFF_DUPLICATE_MS = 2 * 60 * 1000
const ROLE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/

/** Resolve one real role, and for a pack its folder under campaign/applications/<app_id>/. */
function resolveOneOff(root, kind, id) {
  const appId = cleanId(id)
  if (!appId || !ROLE_ID.test(appId) || appId.includes('..')) {
    return { ok: false, code: 'missing', reason: kind === 'pack' ? 'Give the real role id for this pack.' : 'There is no role with that id in the timeline.' }
  }
  let timeline
  try { timeline = readTimeline(paths(root).timeline) } catch { return { ok: false, code: 'unreadable', reason: 'The timeline could not be read just now.' } }
  const mine = (timeline.events ?? []).filter((e) => e?.app_id === appId)
  if (!mine.some((e) => JOB_EVENTS.has(e.event))) {
    return { ok: false, code: 'missing', reason: kind === 'pack' ? 'There is no role with that id in the timeline, so no pack can be shown.' : 'There is no role with that id in the timeline.' }
  }
  const named = [...mine].reverse().find((e) => typeof e.company === 'string' || typeof e.role === 'string') ?? {}
  const company = cleanText(named.company ?? '', 120), role = cleanText(named.role ?? '', 120)
  if (kind === 'pack') {
    const folder = join(paths(root).applications, appId)
    let exists = false
    try { exists = existsSync(folder) && statSync(folder).isDirectory() } catch { exists = false }
    if (!exists) return { ok: false, code: 'missing', reason: 'There is no application pack for that role yet.' }
  }
  const who = role && company ? `${role} at ${company}` : role || company || appId
  const title = cleanText(kind === 'pack' ? `Pack for ${who}` : who, 200) || KINDS[kind].label
  return {
    ok: true, kind, ref: artifactRef(kind, appId), id: appId, title, live: true, hasOutcome: true,
    links: [{ kind: 'job', id: appId }],
    snapshot: { app_id: appId },
    fingerprint: `${kind}:${appId}`,
  }
}

/** Show or update metadata for an existing real draft; mail_compose owns creating and changing its payload. */
function presentDraft(root, parsed, { now, by }) {
  const at = atIso(now)
  const rawId = cleanId(parsed.id)
  return updateStore(root, (store) => {
    const record = findDraftRecord(store, rawId)
    if (!record) return { ...refusal('missing', 'There is no draft with that id.'), changed: false }
    const looked = requestLookup(root, now)
    if (!looked.valid) return { ...refusal('ledger', 'The approval record cannot be trusted, so no card was shown.'), changed: false }
    const request = looked.requestFor(record.request_id)
    const state = draftStateOf(record, request)
    if (state === 'cancelled') return { ...refusal('cancelled', 'That draft was put aside. Restore it from History first.'), changed: false }
    if (state === 'sent') return { ...refusal('ended', 'That draft has already been sent.'), changed: false }
    if (state === 'inactive') return { ...refusal('inactive', 'That draft has no send card waiting. Write it again with mail_compose or restore it from History.'), changed: false }
    const payload = draftPayloadOf(record)
    const title = payload ? draftTitle(payload) : record.title
    const links = payload ? draftLinks(payload) : clone(record.links ?? [])
    const fingerprint = payload ? draftFingerprint(payload) : record.fingerprint ?? null
    if (existingDuplicate(record, parsed.reason, fingerprint)) {
      return { ...refusal('duplicate', 'It is already shown in the conversation and has not changed. Point to it or open its job page instead.'), changed: false }
    }
    record.trigger = parsed.reason
    record.title = title
    record.links = links
    if (fingerprint) record.fingerprint = fingerprint
    record.updated_at = at
    record.audit = [...(record.audit ?? []), auditEntry('updated', by, at, `${labelOf('draft')} updated`, record.version, { trigger: parsed.reason })]
    return {
      ok: true, outcome: 'update', updated: true, id: record.id, kind: 'draft', version: record.version,
      active: true, state: 'open', title, links, request_id: record.request_id,
      summary: `${labelOf('draft')} updated`,
      message: `Updated the draft card in the conversation (version ${record.version}).`,
    }
  })
}

const existingDuplicate = (record, reason, fingerprint) => Boolean(
  record?.active && record.trigger === reason && record.fingerprint && fingerprint && record.fingerprint === fingerprint,
)

function presentOneOff(root, parsed, { now, by, sessionId, callId }) {
  const at = atIso(now)
  const realId = resolveRealId(parsed.kind, parsed.id)
  return updateStore(root, (store) => {
    const domain = resolveOneOff(root, parsed.kind, realId)
    if (!domain.ok) return { ...refusal(domain.code, domain.reason), changed: false }
    const existing = findExisting(store, parsed.kind, domain.ref)
    const session = cleanId(sessionId) || null
    const call = cleanId(callId) || null
    if (existing && existing.active !== false) {
      const sameSession = session && existing.session_id ? session === existing.session_id : true
      const recentAt = Date.parse(existing.updated_at ?? existing.created_at ?? '')
      if (sameSession && Number.isFinite(recentAt) && now.getTime() - recentAt < ONE_OFF_DUPLICATE_MS) {
        return { ...refusal('duplicate', 'That job or pack card was already shown in this turn. Do not show the same one twice.'), changed: false }
      }
    }
    const meta = KINDS[parsed.kind]
    const id = existing?.id ?? artifactId(parsed.kind, domain.ref)
    const version = (existing?.version ?? 0) + 1
    const createdAt = existing?.created_at ?? at
    const title = cleanText(domain.title ?? existing?.title ?? parsed.title ?? meta.label, 200) || meta.label
    const summary = existing ? `${meta.label} card updated` : `${meta.label} card shown`
    const snapshot = clone(domain.snapshot ?? {})
    const versionEntry = { version, at, by, trigger: parsed.reason, summary, snapshot }
    const record = {
      schema: SCHEMA,
      id,
      kind: parsed.kind,
      mode: meta.mode,
      owner: meta.owner,
      ref: domain.ref,
      state: 'open',
      version,
      active: true,
      blocking: meta.blocking,
      cancellable: meta.cancellable,
      restorable: meta.restorable,
      trigger: parsed.reason,
      title,
      links: clone(domain.links ?? []),
      fingerprint: domain.fingerprint ?? null,
      snapshot,
      session_id: session,
      call_id: call,
      created_at: createdAt,
      updated_at: at,
      versions: existing ? [...(existing.versions ?? []), versionEntry] : [versionEntry],
      audit: existing
        ? [...(existing.audit ?? []), auditEntry('updated', by, at, summary, version, { trigger: parsed.reason })]
        : [auditEntry('created', by, at, summary, version, { trigger: parsed.reason })],
    }
    const atIndex = store.records.findIndex((r) => r.id === id)
    if (atIndex >= 0) store.records[atIndex] = record
    else store.records = [...store.records, record]
    const label = meta.label.toLowerCase()
    return {
      ok: true, outcome: existing ? 'update' : 'create', updated: Boolean(existing), id, kind: parsed.kind, version,
      active: true, title, links: record.links, session_id: record.session_id, call_id: record.call_id, summary,
      message: existing
        ? `Updated the ${label} card for this turn (version ${version}).`
        : `The ${label} card is with this turn (version ${version}).`,
    }
  })
}

/** Present one real object in the conversation, or update the same artifact by id. */
export function presentArtifact(root, input, { now = new Date(), by = 'hax', domain: givenDomain = null, sessionId = null, callId = null, liveResolver = null } = {}) {
  const parsed = parseArtifactRequest(input)
  if (!parsed.ok) return parsed
  if (parsed.action === 'withdraw') return withdrawArtifact(root, parsed, { now, by })
  if (parsed.kind === 'start') return { ...gateArtifact({ request: parsed, domain: null, now }), changed: false }
  if (parsed.kind === 'draft' && givenDomain === null) return presentDraft(root, parsed, { now, by })
  if ((parsed.kind === 'job' || parsed.kind === 'pack') && givenDomain === null) return presentOneOff(root, parsed, { now, by, sessionId, callId })
  if (parsed.kind === 'watch') return presentWatch(root, parsed, { now })
  if (parsed.kind === 'live') return presentLive(root, parsed, { now, by, sessionId, callId, liveResolver })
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
        ? `Updated the ${labelOf(parsed.kind).toLowerCase()} in the conversation (version ${version}).`
        : `The ${labelOf(parsed.kind).toLowerCase()} is now shown in the conversation (version ${version}).`,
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
      if (kind === 'watch' || rawId.startsWith('watch:')) return { ...refusal('not-cancellable', 'The watch is not Hax\'s to withdraw. It leaves the conversation when the schedule is on and the last look is fine.'), changed: false }
      if (kind === 'live' || rawId.startsWith('live:')) return { ...refusal('not-cancellable', 'Live work is not Hax\'s to withdraw. The person stops or retries the run with its real controls.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (kind && record.kind !== kind) return { ...refusal('shape', 'That id belongs to another kind of artifact.'), changed: false }
    if (record.kind === 'question') return { ...refusal('not-cancellable', 'A question is the person\'s to answer, skip or cancel; Hax cannot withdraw it.'), changed: false }
    if (record.kind === 'draft') return closeDraftRecord(store, root, record, { at, by, action: 'withdrawn' })
    if (!record.active) return { ...refusal('inactive', 'That artifact is not shown.'), changed: false }
    if (record.owner !== 'app' || !record.cancellable) {
      const why = record.kind === 'approval'
        ? 'Approvals are host-owned and cannot be withdrawn. Only the person\'s real decision or expiry resolves one.'
        : record.kind === 'plan'
          ? 'The plan is not Hax\'s to withdraw. It stays until the person decides or changes it.'
          : record.kind === 'live'
            ? 'Live work is not Hax\'s to withdraw. The person stops or retries the run with its real controls.'
            : record.kind === 'watch'
              ? 'The watch is not Hax\'s to withdraw. It leaves the conversation when the schedule is on and the last look is fine.'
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
      if (rawId.startsWith('watch:')) return { ...refusal('not-cancellable', 'The watch is controlled by its schedule in Settings, not cancelled. Change the schedule or open the watch.'), changed: false }
      if (rawId.startsWith('live:')) return { ...refusal('not-cancellable', 'Live work cannot be cancelled. Use Stop on the run, or retry a stopped run.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (record.kind === 'draft') return closeDraftRecord(store, root, record, { at, by, action: 'cancelled' })
    if (record.kind === 'live' || record.kind === 'watch') {
      const why = record.kind === 'live'
        ? 'Live work cannot be cancelled. Use Stop on the run, or retry a stopped run.'
        : 'The watch is controlled by its schedule in Settings, not cancelled. Change the schedule or open the watch.'
      return { ...refusal('not-cancellable', why), changed: false }
    }
    if (!record.active) return { ...refusal('inactive', 'That artifact is not shown.'), changed: false }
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
      if (rawId.startsWith('watch:')) return { ...refusal('not-restorable', 'A watch control is not restored from history; it appears whenever the watch is paused or a look needs attention.'), changed: false }
      if (rawId.startsWith('live:')) return { ...refusal('not-restorable', 'Live runs cannot be restored from history; retry starts a new run.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (record.kind === 'draft') return restoreDraftRecord(store, root, record, { at, by })
    if (record.kind === 'live' || record.kind === 'watch') {
      const why = record.kind === 'live'
        ? 'Live runs cannot be restored from history; retry starts a new run.'
        : 'A watch control is not restored from history; it appears whenever the watch is paused or a look needs attention.'
      return { ...refusal('not-restorable', why), changed: false }
    }
    if (record.active) return { ...refusal('active', 'That artifact is already shown.'), changed: false }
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

function restoreDraftRecord(store, root, record, { at, by }) {
  const looked = requestLookup(root, at)
  if (!looked.valid) return { ...refusal('ledger', 'The approval record cannot be trusted, so the draft was not restored.'), changed: false }
  const request = looked.requestFor(record.request_id)
  const state = draftStateOf(record, request)
  if (state === 'sent') return { ...refusal('not-restorable', 'That draft has already been sent and cannot be restored.'), changed: false }
  if (state === 'open') return { ...refusal('active', 'That draft is already shown.'), changed: false }
  if (!record.cancellable || !record.restorable) return { ...refusal('not-restorable', `The ${labelOf(record.kind).toLowerCase()} cannot be restored from history.`), changed: false }
  const payload = draftPayloadOf(record)
  if (!payload) return { ...refusal('missing', 'That draft has no email on it to restore.'), changed: false }
  if (request?.state === 'pending') {
    const declined = decideApproval(root, { id: request.id, decision: 'decline', by, reason: DRAFT_REASONS.cancel, now: at })
    if (!declined.ok) return { ...refusal('ledger', `The old send card could not be closed (${declined.reason}), so the draft was not restored.`), changed: false }
  } else if (request?.state === 'active' && request.grant_id) {
    const revoked = revokeGrant(root, { grant_id: request.grant_id, by, reason: DRAFT_REASONS.cancel, now: at })
    if (!revoked.ok) return { ...refusal('ledger', `The old send grant could not be closed (${revoked.reason}), so the draft was not restored.`), changed: false }
  }
  let card
  try { card = cardFor(root, payload, { now: at }) } catch (error) {
    return { ...refusal('ledger', `A new send card could not be made (${String(error?.message ?? error)}), so the draft was not restored.`), changed: false }
  }
  if (card?.state === 'declined') return { ...refusal('declined', 'The person declined this email, so it cannot be restored until they ask for it again.'), changed: false }
  if (!(card?.state === 'pending' && card.request?.id)) {
    return { ...refusal('not-restorable', 'A new send card for that draft could not be made just now.'), changed: false }
  }
  const version = (record.version ?? 0) + 1
  const summary = 'Draft email restored'
  record.state = 'open'
  record.active = true
  record.version = version
  record.request_id = card.request.id
  record.title = draftTitle(payload)
  record.links = draftLinks(payload)
  record.fingerprint = draftFingerprint(payload)
  record.payload = clone(payload)
  record.snapshot = { payload: clone(payload) }
  record.updated_at = at
  record.versions = [...(record.versions ?? []), draftVersionEntry(version, at, by, summary, payload, card.request.id)]
  record.audit = [...(record.audit ?? []), auditEntry('restored', by, at, summary, version)]
  const trace = addTrace(store, record, 'restored', by, at)
  return {
    ok: true, id: record.id, kind: 'draft', state: 'open', active: true, version,
    request_id: card.request.id, card: card.request.id, trace, title: record.title, links: clone(record.links),
  }
}

/**
 * Restore one older version of a draft from its History. It copies that older snapshot into a new version and makes
 * a fresh pending send request; a spent or declined grant is never reused.
 */
export function restoreArtifactVersion(root, id, version, { now = new Date(), by = 'person' } = {}) {
  const rawId = cleanId(id)
  if (!rawId) return refusal('shape', 'Say which artifact to restore.')
  const wanted = typeof version === 'string' && version.trim() ? Number(version) : version
  if (!Number.isInteger(wanted) || wanted < 1) return refusal('shape', 'Give the version number to restore.')
  const at = atIso(now)
  return updateStore(root, (store) => {
    const record = store.records.find((r) => r.id === rawId)
      ?? store.records.find((r) => r.kind === 'draft' && (r.ref?.id === resolveRealId('draft', rawId) || r.id === `draft:${resolveRealId('draft', rawId)}`))
      ?? null
    if (!record) {
      if (rawId.startsWith('watch:')) return { ...refusal('not-restorable', 'A watch control is not restored from history; it appears whenever the watch is paused or a look needs attention.'), changed: false }
      if (rawId.startsWith('live:')) return { ...refusal('not-restorable', 'Live runs cannot be restored from history; retry starts a new run.'), changed: false }
      return { ...refusal('missing', 'There is no artifact with that id.'), changed: false }
    }
    if (record.kind === 'live' || record.kind === 'watch') {
      return { ...refusal('not-restorable', record.kind === 'live' ? 'Live runs cannot be restored from history; retry starts a new run.' : 'A watch control is not restored from history; it appears whenever the watch is paused or a look needs attention.'), changed: false }
    }
    if (record.kind !== 'draft') return { ...refusal('not-draft', 'Only a draft email keeps versions that can be restored.'), changed: false }
    const looked = requestLookup(root, at)
    if (!looked.valid) return { ...refusal('ledger', 'The approval record cannot be trusted, so that version was not restored.'), changed: false }
    const request = looked.requestFor(record.request_id)
    if (draftStateOf(record, request) === 'sent') return { ...refusal('not-restorable', 'That draft has already been sent and cannot be restored.'), changed: false }
    const entry = (Array.isArray(record.versions) ? record.versions : []).find((v) => Number(v?.version) === wanted)
    if (!entry) return { ...refusal('missing-version', `There is no version ${wanted} of that draft.`), changed: false }
    const payload = plain(entry?.snapshot?.payload) ? entry.snapshot.payload : null
    if (!payload) return { ...refusal('missing-version', `Version ${wanted} of that draft has no email on it to restore.`), changed: false }
    if (request?.state === 'pending') {
      const declined = decideApproval(root, { id: request.id, decision: 'decline', by, reason: DRAFT_REASONS.restoreVersion, now: at })
      if (!declined.ok) return { ...refusal('ledger', `The current send card could not be closed (${declined.reason}), so that version was not restored.`), changed: false }
    } else if (request?.state === 'active' && request.grant_id) {
      const revoked = revokeGrant(root, { grant_id: request.grant_id, by, reason: DRAFT_REASONS.restoreVersion, now: at })
      if (!revoked.ok) return { ...refusal('ledger', `The current send grant could not be closed (${revoked.reason}), so that version was not restored.`), changed: false }
    }
    let card
    try { card = cardFor(root, payload, { now: at }) } catch (error) {
      return { ...refusal('ledger', `A new send card could not be made (${String(error?.message ?? error)}), so that version was not restored.`), changed: false }
    }
    if (card?.state === 'declined') return { ...refusal('declined', 'The person declined that email, so that version cannot be restored until they ask for it again.'), changed: false }
    if (!(card?.state === 'pending' && card.request?.id)) {
      return { ...refusal('not-restorable', 'A new send card for that version could not be made just now.'), changed: false }
    }
    const next = (record.version ?? 0) + 1
    const summary = `Draft email restored to version ${wanted}`
    record.state = 'open'
    record.active = true
    record.version = next
    record.request_id = card.request.id
    record.title = draftTitle(payload)
    record.links = draftLinks(payload)
    record.fingerprint = draftFingerprint(payload)
    record.payload = clone(payload)
    record.snapshot = { payload: clone(payload) }
    record.updated_at = at
    record.versions = [...(record.versions ?? []), draftVersionEntry(next, at, by, summary, payload, card.request.id)]
    record.audit = [...(record.audit ?? []), auditEntry('restored', by, at, summary, next, { restored_from: wanted })]
    const trace = addTrace(store, record, 'restored', by, at)
    return {
      ok: true, id: record.id, kind: 'draft', state: 'open', active: true, version: next, restored_from: wanted,
      request_id: card.request.id, card: card.request.id, trace, title: record.title, links: clone(record.links),
    }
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
 * What the window reads: records with their current state, the recent cancellation traces, the live state read
 * fresh for each live record, the active watch control when one exists, and the real pending host approvals merged in
 * as ephemeral host-owned records. Never writes. A decided or expired approval leaves on the next read, a finished
 * asked run leaves the conversation, the watch leaves when it needs no control, and a stored approval or watch record
 * is ignored because the real host state is authoritative. When the live resolver is asynchronous this returns a
 * Promise of the same view; a synchronous or missing resolver keeps it synchronous.
 */
export function artifactState(root, { now = new Date(), liveResolver = null } = {}) {
  let store
  try { store = readArtifactStore(root) } catch (error) { return { ok: false, error: String(error?.message ?? error) } }
  let approvalView = null
  try { approvalView = readApprovals(root, { now }) } catch { approvalView = null }
  const validLedger = approvalView?.valid === true
  const pending = validLedger ? approvalView.pending ?? [] : []
  const requests = validLedger ? approvalView.requests ?? [] : []
  const requestById = new Map(requests.map((r) => [r.id, r]))
  const draftRequestIds = new Set()
  for (const record of store.records) {
    if (record.kind !== 'draft') continue
    if (typeof record.request_id === 'string' && record.request_id) draftRequestIds.add(record.request_id)
    for (const entry of Array.isArray(record.versions) ? record.versions : []) {
      if (typeof entry?.request_id === 'string' && entry.request_id) draftRequestIds.add(entry.request_id)
    }
  }
  const openQuestionSessions = openQuestionSessionsOf(store)
  const liveRecords = []
  const stored = []
  for (const record of store.records) {
    // Approvals come only from the approvals ledger and the watch only from real host state; stored copies are ignored.
    if (record.kind === 'approval' || record.kind === 'watch') continue
    if (record.kind === 'live') { liveRecords.push(record); continue }
    let active = record.active === true
    if (record.kind === 'plan') {
      const state = resolvePlan(root, record.ref?.id, { now })
      if (!state.ok || state.live === false) active = false
    } else if (record.kind === 'draft') {
      const request = typeof record.request_id === 'string' ? requestById.get(record.request_id) ?? null : null
      const state = draftStateOf(record, request)
      const payload = draftPayloadOf(record)
      const title = payload ? draftTitle(payload) : record.title
      const links = payload ? draftLinks(payload) : clone(record.links ?? [])
      stored.push({
        ...record,
        state,
        active: state === 'open',
        title,
        links,
        payload: payload ? clone(payload) : null,
        approval: request ? clone(request) : null,
        compose: true,
        versions: Array.isArray(record.versions) ? record.versions : [],
        audit: Array.isArray(record.audit) ? record.audit : [],
      })
      continue
    } else if (record.kind === 'question') {
      const state = questionRecordState(record)
      stored.push({
        ...record,
        state,
        active: state === 'open',
        questions: Array.isArray(record.questions) ? record.questions : [],
        answers: plain(record.answers) ? record.answers : {},
        history: Array.isArray(record.history) ? record.history : [],
        versions: [],
        audit: Array.isArray(record.audit) ? record.audit : [],
      })
      continue
    }
    stored.push({ ...record, active, versions: Array.isArray(record.versions) ? record.versions : [], audit: Array.isArray(record.audit) ? record.audit : [] })
  }
  const liveParts = liveRecords.map((record) => liveRecordArtifact(root, record, { now, liveResolver, openQuestionSessions }))
  let watch = null
  try { watch = watchArtifactOf(root, { now }) } catch { watch = null }
  // A pending send request a draft already owns stays on that draft; only legacy send requests with no draft record
  // remain as host approval artifacts.
  const approvals = pending.filter(plain).filter((request) => !(request.type === 'send' && draftRequestIds.has(request.id))).map(approvalArtifactOf)
  const finish = (parts) => {
    const artifacts = [...stored, ...parts.filter(Boolean), ...(watch ? [watch] : []), ...approvals]
      .sort((a, b) => Number(b.active) - Number(a.active) || String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? '')))
    return { ok: true, artifacts, traces: store.traces }
  }
  if (liveParts.some((part) => part && typeof part.then === 'function')) return Promise.all(liveParts).then(finish)
  return finish(liveParts)
}
export default {
  SCHEMA, STORE_SCHEMA, TRIGGERS, ACTIONS, KINDS, QUESTION_STATES, ASK_LIMITS, APPROVAL_TYPE_LABELS, LIVE_STATES,
  artifactId, artifactRef, artifactDir, artifactStorePath, emptyArtifactStore, readArtifactStore,
  parseArtifactRequest, parseAskRequest, resolveArtifact, gateArtifact, presentArtifact, withdrawArtifact,
  cancelArtifact, restoreArtifact, restoreArtifactVersion, artifactState, planSnapshot,
  draftTitle, draftLinks, draftChangeSummary, draftStateOf, readDraft, sameDraftPayload,
  saveNewComposeDraft, updateDraft, markDraftSent, markDraftSendFailed, markDraftAskedChange, draftKeptFiles,
  createQuestionRecord, answerQuestion, skipQuestion, cancelQuestion, questionRecordState, questionResult,
  watchArtifactOf,
}
