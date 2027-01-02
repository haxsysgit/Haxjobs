// Plan 059 slice 3C: the HaxJobs question card, its composer takeover seam, the waiting header and the approval
// artifact renderer. Pure shaping is exercised directly; source guards keep the old AskBox and approval dock out.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  QUESTION_KIND, answerQuestionAction, answerWords, cancelQuestionAction, liveQuestionPages, questionHistory,
  questionOptions, questionStateLabel, skipQuestionAction, staleQuestionPages,
} from '../hj-shell/app/v3/question-card.js'
import {
  QUESTION_INTERACTION_KIND, QUESTION_PRECEDENCE, clearQuestionCarriers, liveQuestionSessions, questionCarrier,
  questionCarrierKey, selectQuestionInteraction, syncQuestionCarriers,
} from '../hj-shell/app/question-carriers.js'
import { headerWorkState } from '../hj-shell/app/hax-header.js'
import { artifactKindLabel, artifactLabelOf, approvalExpiryWords } from '../hj-shell/app/artifact-format.js'
import { toolSay, toolTools } from '../hj-shell/app/run.js'

const APP = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(APP, name), 'utf8')
const emDash = /\u2014/
const SESSION = 'session-a'
const OTHER = 'session-b'
const T0 = '2027-01-02T10:00:00.000Z'
const T1 = '2027-01-02T10:00:01.000Z'
const T2 = '2027-01-02T10:00:02.000Z'

function walk(dir, base = '') {
  const out = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${entry.name}` : entry.name
    if (entry.isDirectory()) { if (entry.name !== 'fonts') out.push(...walk(join(dir, entry.name), rel)); continue }
    if (/\.(?:js|jsx|css)$/.test(entry.name)) out.push(rel)
  }
  return out
}

function ask(over = {}) {
  return {
    schema: 'haxjobs.artifact/1', id: 'question:q_one', kind: 'question', mode: 'turn', owner: 'app',
    ref: { type: 'question', id: 'q_one' }, state: 'open', version: 1, active: true, blocking: 'turn',
    cancellable: true, restorable: false, trigger: 'asked', title: 'Which role do you want first?', links: [],
    fingerprint: null, session_id: SESSION, waiting: true,
    questions: [{ id: 'q1', question: 'Which role do you want first?', options: [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }] }],
    answers: {}, history: [], audit: [], created_at: T0, updated_at: T0,
    ...over,
  }
}

test('3C questions: live, stale and resolved asks shape into real pages, history and no invented answers', () => {
  assert.equal(QUESTION_KIND, 'question')
  const first = ask({ id: 'question:q_first', ref: { type: 'question', id: 'q_first' }, created_at: '2027-01-02T09:30:00.000Z', questions: [{ id: 'qf', question: 'First asked?', options: [{ label: 'Yes' }, { label: 'No' }] }] })
  const multi = ask({
    id: 'question:q_multi', ref: { type: 'question', id: 'q_multi' }, created_at: T1,
    questions: [
      { id: 'qa', question: 'Where would you work?', options: [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }] },
      { id: 'qb', question: 'Which shift?', options: [{ label: 'Day' }, { label: 'Night' }] },
    ],
  })
  const next = ask({ id: 'question:q_next', ref: { type: 'question', id: 'q_next' }, created_at: T2, questions: [{ id: 'qc', question: 'Any questions?', options: [{ label: 'No' }, { label: 'Yes' }] }] })
  const stale = ask({ id: 'question:q_stale', ref: { type: 'question', id: 'q_stale' }, waiting: false, questions: [{ id: 'qs', question: 'Old ask?', options: [{ label: 'One' }, { label: 'Two' }] }] })
  const other = ask({ id: 'question:q_other', ref: { type: 'question', id: 'q_other' }, session_id: OTHER, created_at: T1, questions: [{ id: 'qo', question: 'Other session?', options: [{ label: 'One' }, { label: 'Two' }] }] })
  const closed = ask({ id: 'question:q_closed', ref: { type: 'question', id: 'q_closed' }, state: 'answered', active: false, waiting: false, answers: { q1: { state: 'answered', selected: ['Warehouse'], words: '', at: '2027-01-02T09:05:00.000Z' } } })
  const inactive = ask({ id: 'question:q_inactive', ref: { type: 'question', id: 'q_inactive' }, active: false })
  const approval = { id: 'approval:apr-1', kind: 'approval', active: true, owner: 'host', approval: { id: 'apr-1', type: 'submit' } }
  const all = [next, multi, stale, first, other, closed, inactive, approval, null]

  const pages = liveQuestionPages(all, SESSION)
  assert.deepEqual(pages.map((p) => p.key), ['question:q_first:qf', 'question:q_multi:qa', 'question:q_multi:qb', 'question:q_next:qc'])
  assert.equal(pages[1].recordId, 'question:q_multi')
  assert.equal(pages[1].questionId, 'qa')
  assert.deepEqual(pages[1].options, [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }])
  assert.equal(pages[1].index, 1)
  assert.equal(pages[1].waiting, true)

  const stalePages = staleQuestionPages(all, SESSION)
  assert.deepEqual(stalePages.map((p) => p.key), ['question:q_stale:qs'])
  assert.equal(stalePages[0].waiting, false)
  assert.deepEqual(liveQuestionPages(all, OTHER).map((p) => p.key), ['question:q_other:qo'])

  // An open record whose first question is already answered only pages the remaining question.
  const partial = ask({ id: 'question:q_part', answers: { qa: { state: 'answered', selected: ['Warehouse'], words: '', at: T1 } }, questions: [{ id: 'qa', question: 'One?', options: [{ label: 'Warehouse' }] }, { id: 'qb', question: 'Two?', options: [{ label: 'Office' }] }] })
  assert.deepEqual(liveQuestionPages([partial], SESSION).map((p) => p.questionId), ['qb'])
  // A record without a confirmed waiting flag never pretends Hax is blocked.
  const unknownWait = ask({ id: 'question:q_unknown', waiting: undefined })
  assert.deepEqual(liveQuestionPages([unknownWait], SESSION), [])
  assert.deepEqual(staleQuestionPages([unknownWait], SESSION).map((p) => p.questionId), ['q1'])
  assert.deepEqual(questionOptions({ options: [{ label: '  ' }, { label: 'Keep me', description: '  short  ' }, null] }), [{ label: 'Keep me', description: 'short' }])

  const history = questionHistory([
    ask({ id: 'question:h1', state: 'answered', active: false, waiting: false, answers: { q1: { state: 'answered', selected: ['Warehouse'], words: '', at: '2027-01-02T09:10:00.000Z' } } }),
    ask({ id: 'question:h2', state: 'skipped', active: false, waiting: false, answers: { qs: { state: 'skipped', selected: [], words: '', at: '2027-01-02T09:20:00.000Z' } }, questions: [{ id: 'qs', question: 'Skipped ask?', options: [{ label: 'A' }] }] }),
    ask({ id: 'question:h3', state: 'cancelled', active: false, waiting: false, answers: { qc: { state: 'cancelled', selected: [], words: '', at: '2027-01-02T09:30:00.000Z' } }, questions: [{ id: 'qc', question: 'Cancelled ask?', options: [{ label: 'A' }] }] }),
    ask({ id: 'question:h4', state: 'answered', active: false, waiting: false, answers: { qw: { state: 'answered', selected: [], words: 'Tomorrow morning', at: '2027-01-02T09:40:00.000Z' } }, questions: [{ id: 'qw', question: 'Own words?', options: [{ label: 'A' }] }] }),
    ask({ id: 'question:h_live', waiting: true }),
  ], SESSION)
  assert.deepEqual(history.map((row) => row.state), ['answered', 'cancelled', 'skipped', 'answered'])
  assert.equal(history[0].stateLabel, 'Answered')
  assert.equal(answerWords(history[0]), 'Tomorrow morning')
  assert.equal(answerWords(history[1]), 'Cancelled, no answer.')
  assert.equal(answerWords(history[2]), 'Skipped, no answer.')
  assert.equal(answerWords(history[3]), 'Warehouse')
  assert.equal(answerWords({ state: 'answered', selected: ['Warehouse'], words: 'Near the station' }), 'Warehouse. In their own words: Near the station')
  assert.equal(answerWords({ state: 'answered', selected: [], words: '' }), 'No answer recorded.')
  assert.equal(questionStateLabel('open'), 'Waiting for you')
  assert.equal(questionStateLabel('skipped'), 'Skipped')
})

test('3C questions: answer, skip and cancel payloads are the host route bodies and never an empty answer', () => {
  assert.deepEqual(
    answerQuestionAction({ recordId: 'question:q_one', questionId: 'q1', selected: ['Warehouse'], words: '' }),
    { action: 'answer_question', id: 'question:q_one', question_id: 'q1', selected: ['Warehouse'], words: '' },
  )
  assert.deepEqual(
    answerQuestionAction({ recordId: 'question:q_one', questionId: 'q1', selected: [], words: '  Tomorrow morning  ' }),
    { action: 'answer_question', id: 'question:q_one', question_id: 'q1', selected: [], words: 'Tomorrow morning' },
  )
  assert.deepEqual(
    answerQuestionAction({ recordId: 'question:q_one', selected: ['Warehouse', 'Warehouse', '  '], words: 'Near the station' }),
    { action: 'answer_question', id: 'question:q_one', selected: ['Warehouse'], words: 'Near the station' },
  )
  assert.equal(answerQuestionAction({ recordId: 'question:q_one', questionId: 'q1', selected: [], words: '   ' }), null)
  assert.equal(answerQuestionAction({ recordId: 'question:q_one', questionId: 'q1', selected: [], words: '' }), null)
  assert.equal(answerQuestionAction({ recordId: '', selected: ['Warehouse'] }), null)
  assert.equal(answerQuestionAction({ recordId: 'question:q_one', selected: [], words: 'x'.repeat(2500) }).words.length, 2000)
  assert.deepEqual(skipQuestionAction('question:q_one', 'q1'), { action: 'skip_question', id: 'question:q_one', question_id: 'q1' })
  assert.deepEqual(skipQuestionAction('question:q_one'), { action: 'skip_question', id: 'question:q_one' })
  assert.equal(skipQuestionAction(''), null)
  assert.deepEqual(cancelQuestionAction('question:q_one'), { action: 'cancel_question', id: 'question:q_one' })
  assert.equal(cancelQuestionAction('  '), null)
})

test('3C composer blocking: carriers publish only for a live wait, stay stable and leave on resolve or stop', () => {
  assert.equal(QUESTION_INTERACTION_KIND, 'haxjobs-question')
  assert.equal(QUESTION_PRECEDENCE, 3)
  assert.deepEqual(questionCarrier('session-a'), { key: 'haxjobs-question:session-a', kind: 'haxjobs-question', sessionId: 'session-a' })
  assert.equal(questionCarrierKey('session-a'), 'haxjobs-question:session-a')
  const carrier = questionCarrier('session-a')
  assert.equal(selectQuestionInteraction(carrier), carrier, 'the composer chain elects the question carrier')
  assert.equal(selectQuestionInteraction({ kind: 'approval', key: 'a' }), null, 'the chain declines other pending interactions')
  assert.equal(selectQuestionInteraction(undefined), null)

  const live = (id, session, over = {}) => ({ id, kind: 'question', state: 'open', active: true, waiting: true, session_id: session, ...over })
  assert.deepEqual([...liveQuestionSessions([live('q1', 's1'), live('q2', 's1'), live('q3', 's2'), live('q4', 's1', { waiting: false }), live('q5', 's1', { state: 'answered', active: false }), { id: 'approval:1', kind: 'approval', active: true }])].sort(), ['s1', 's2'])

  const published = new Map()
  const registered = []
  const withdrawn = []
  const register = (carrier, delegate) => {
    const entry = { carrier, delegate }
    registered.push(carrier)
    return () => { withdrawn.push(carrier.key); void entry }
  }
  const withdraw = (entry) => entry.dispose()
  const artifacts = [live('q1', 's1'), live('q2', 's1'), live('q3', 's2'), live('q4', 's1', { waiting: true }), live('q5', 's1', { waiting: false })]

  assert.deepEqual(syncQuestionCarriers({ artifacts, published, register, withdraw }), { added: 2, removed: 0 })
  assert.deepEqual([...published.keys()].sort(), ['s1', 's2'])
  assert.deepEqual(registered.map((c) => c.key).sort(), ['haxjobs-question:s1', 'haxjobs-question:s2'])
  assert.equal(registered[0].kind, 'haxjobs-question')
  assert.equal(typeof registered[0].sessionId, 'string')

  // Refreshing while both sessions still wait keeps the same carriers and does not republish.
  assert.deepEqual(syncQuestionCarriers({ artifacts: [...artifacts], published, register, withdraw }), { added: 0, removed: 0 })
  assert.equal(registered.length, 2)
  assert.equal(withdrawn.length, 0)

  // Answering the last live question in s1 withdraws its carrier; s2 stays.
  assert.deepEqual(syncQuestionCarriers({ artifacts: [live('q3', 's2')], published, register, withdraw }), { added: 0, removed: 1 })
  assert.deepEqual(withdrawn, ['haxjobs-question:s1'])
  assert.deepEqual([...published.keys()], ['s2'])

  // A stopped turn or a restarted app (waiting false) leaves the normal composer free.
  assert.deepEqual(syncQuestionCarriers({ artifacts: [live('q6', 's1', { waiting: false })], published, register, withdraw }), { added: 0, removed: 1 })
  assert.equal(published.size, 0)
  assert.deepEqual(withdrawn, ['haxjobs-question:s1', 'haxjobs-question:s2'])

  syncQuestionCarriers({ artifacts: [live('q7', 's1')], published, register, withdraw })
  assert.equal(published.size, 1)
  assert.equal(clearQuestionCarriers(published, withdraw), 1)
  assert.equal(published.size, 0)
})

test('3C header: a live question shows Waiting for you instead of the working state', () => {
  assert.equal(headerWorkState({ running: true, liveQuestions: 1 }), 'waiting')
  assert.equal(headerWorkState({ running: false, liveQuestions: 2 }), 'waiting')
  assert.equal(headerWorkState({ running: true, liveQuestions: 0 }), 'working')
  assert.equal(headerWorkState({ running: false, liveQuestions: 0 }), 'idle')
  assert.equal(headerWorkState(), 'idle')
  assert.equal(liveQuestionPages([ask({ waiting: false })], SESSION).length, 0, 'a stale ask does not claim the waiting state')

  const header = src('HaxHeader.jsx')
  assert.match(header, /import \{ isHaxConversation, heroFirstName, heroGreeting, headerWorkState \} from '\.\/hax-header\.js'/)
  assert.match(header, /import \{ useArtifacts \} from '\.\/artifact-store\.js'/)
  assert.match(header, /import \{ liveQuestionPages \} from '\.\/v3\/question-card\.js'/)
  assert.match(header, /const liveQuestions = sessionId \? liveQuestionPages\(artifacts\.artifacts, sessionId\)\.length : 0/)
  assert.match(header, /const headWork = headerWorkState\(\{ running: working, liveQuestions \}\)/)
  assert.ok(header.includes('hax-head-waiting'))
  assert.ok(header.includes('Waiting for you'))
  assert.match(header, /headWork === 'waiting'/)
  assert.match(header, /hax-head-working[\s\S]*?openDeskRun\(sessionId \|\| null\)/)
  const css = src('hax-header.css')
  assert.match(css, /\.hax-head-waiting \{/)
  assert.match(css, /\.hax-head-waiting \.hax-head-dot \{[^}]*--amber/)
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.hax-head-waiting \{ display: none; \}/)
})

test('3C question card: real question, numbered options, own words, paging, Skip/Cancel and earlier history, no link', () => {
  const card = src('v3/HaxQuestion.jsx')
  for (const needed of [
    "Hax's question", 'Waiting for you', 'Hax stopped waiting', 'Hax is no longer waiting for this answer',
    'Or answer in my own words', 'Send answer', 'Skip', 'Cancel', 'Put it aside', 'Earlier questions',
    'Previous', 'Next', '{index + 1} / {count}', '<textarea', 'aria-pressed', 'hjq-num', 'hjq-opt-desc',
    'liveQuestionPages', 'staleQuestionPages', 'questionHistory', 'answerQuestionAction', 'skipQuestionAction',
    'cancelQuestionAction', 'artifactAction', 'useArtifacts',
  ]) assert.ok(card.includes(needed), `HaxQuestion.jsx carries ${needed}`)
  assert.match(card, /<ol className="hjq-options" aria-label=\{readOnly \? 'Options Hax offered' : 'Answers'\}>/)
  assert.match(card, /<Pager index=\{index\} count=\{pages\.length\} onIndex=\{goTo\} \/>/)
  assert.match(card, /<EarlierQuestions rows=\{history\} \/>/)
  assert.ok(!/<a\b/.test(card), 'a question has no page link')
  assert.ok(!card.includes('href='), 'a question has no href')
  assert.ok(!card.includes('openArtifact') && !card.includes('openPlan'), 'a question opens no page or artifact')
  assert.ok(!card.includes('inputActions') && !card.includes('.setDraft('), 'the card does not type an answer into the message box')
  assert.ok(!emDash.test(card), 'no em dash in the question card')

  const staleAt = card.indexOf('export function HaxQuestionStale')
  assert.ok(staleAt > 0, 'the stale notice is part of the same question card')
  const stale = card.slice(staleAt)
  assert.ok(stale.includes('staleQuestionPages'))
  assert.ok(stale.includes('cancelQuestionAction'))
  assert.ok(stale.includes('Put it aside'))
  assert.ok(!stale.includes('answerQuestionAction') && !stale.includes('skipQuestionAction'), 'a stale ask has no fake answer or skip control')
  assert.ok(!stale.includes('Send answer'), 'a stale ask never pretends to answer Hax')
  assert.ok(card.indexOf('liveQuestionPages') < staleAt, 'the live card pages only live asks')

  const css = src('v3/hax-question.css')
  assert.match(css, /\.hjq-card \{/)
  assert.match(css, /\.hjq-option\.is-on/)
  assert.match(css, /\.hjq-earlier/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /@media \(max-width: 600px\)/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hax-question.css uses tokens, not literal colours')
  assert.ok(!css.includes('!important'), 'no !important in the question card')
  assert.ok(!/InputBar|data-composer-seat|data-conversation-composer/.test(css) && !/InputBar|data-composer-seat|data-conversation-composer/.test(card), 'no DSH composer control is hidden with CSS')
  assert.ok(!emDash.test(css), 'no em dash in the question card CSS')
})

test('3C composer seam: one composer chain entry for the carrier and one stale dock notice; no old question dock', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ HaxQuestionComposer, HaxQuestionStale \} from '\.\/v3\/HaxQuestion\.jsx'/)
  assert.match(entry, /import \{ QUESTION_PRECEDENCE, clearQuestionCarriers, selectQuestionInteraction, syncQuestionCarriers \} from '\.\/question-carriers\.js'/)
  assert.match(entry, /import \{ subscribeArtifacts, artifactSnapshot, loadArtifacts, refreshArtifacts \} from '\.\/artifact-store\.js'/)
  assert.match(entry, /ctx\.inject\(\['uiSession'\], \(c\) => \{/)
  assert.match(entry, /registerPendingInteraction\(\(\) => QUESTION_PRECEDENCE\)/)
  assert.match(entry, /syncQuestionCarriers\(\{/)
  assert.match(entry, /clearQuestionCarriers\(published, \(entry\) => entry\.dispose\(\)\)/)
  assert.match(entry, /const stopStore = subscribeArtifacts\(\(\) => sync\(artifactSnapshot\(\)\.artifacts\)\)/)
  assert.match(entry, /name: 'conversation\.composer', priority: OURS,\s*select: \(\{ pendingInteraction \}\) => selectQuestionInteraction\(pendingInteraction\),\s*\}, HaxQuestionComposer\)/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-question-stale', order: 26, locale: NS,\s*\}, HaxQuestionStale\)/)
  assert.ok(entry.includes('conversationActive'), 'artifact polling runs while a conversation is open')
  assert.ok(!entry.includes('AskBox'), 'AskBox is no longer imported or registered')
  assert.ok(!entry.includes('ApprovalDock'), 'the approval dock is no longer imported or registered')
  assert.ok(!entry.includes("id: 'hj-ask'"), 'the old question dock entry is gone')
  assert.ok(!entry.includes("id: 'hj-approvals'"), 'the old approval dock entry is gone')
  assert.deepEqual(toolSay('ask', { questions: [] }), { say: 'Asked you a question', write: false, kind: null }, 'the ask tool row speaks plainly')
  assert.ok(toolTools().includes('ask'), 'the HaxJobs ask tool has a tool row')
  assert.ok(!toolTools().includes('ask_user_question'), 'DSH ask_user_question still has no HaxJobs row')

  for (const gone of ['AskBox.jsx', 'ask-store.js', 'ask-box.css', 'v3/ApprovalDock.jsx']) {
    assert.equal(existsSync(join(APP, gone)), false, `${gone} is deleted`)
  }
  const chat = src('v3/chat.css')
  assert.ok(!chat.includes('.hj-approval-dock'), 'the old approval dock styles are gone')
  assert.ok(!chat.includes('.hj-ask'), 'the old ask card styles are gone')

  const sources = walk(APP).map((file) => ({ file, text: readFileSync(join(APP, file), 'utf8') }))
  for (const needle of ['AskBox', 'ask-store', 'ask-box', 'ApprovalDock', 'hj-approvals', 'hj-ask-shell', 'hj-ask-choice', 'hj-ask-css', 'haxjobs:open-approval']) {
    const hit = sources.find(({ text }) => text.includes(needle))
    assert.equal(hit, undefined, `${needle} is gone from the window sources${hit ? ` (found in ${hit.file})` : ''}`)
  }
})

test('3C approvals: shelf card and sheet reuse ApprovalCard and ComposeCard with host-only decisions', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /approval: \{ Card: ApprovalShelfCard, Sheet: ApprovalArtifactSheet \}/)
  assert.match(host, /artifactLabelOf\(record\)/)

  const approval = src('v3/ApprovalArtifact.jsx')
  for (const needed of [
    'export function ApprovalShelfCard', 'export function ApprovalArtifactSheet', 'ApprovalCard', 'ComposeCard',
    'approvalOwner', "action: 'decide'", "action: 'ask_again'", 'refreshArtifacts', 'decidedWords', 'inline',
    'CardHead', 'useFold', 'data-hj-artifact-card={artifact.id}', 'data-hj-artifact-sheet={artifact.id}',
    'approvalExpiryWords', 'approvalArtifactTitle', 'Cannot be cancelled', 'Hax cannot approve, decline or cancel it.', 'Waiting for you',
  ]) assert.ok(approval.includes(needed), `ApprovalArtifact.jsx carries ${needed}`)
  assert.match(approval, /<ApprovalCard key=\{request\.id\} request=\{request\} inline/)
  assert.match(approval, /<ComposeCard key=\{request\.id\} request=\{request\} inline \/>/)
  assert.ok(!approval.includes("action: 'cancel'") && !approval.includes('cancelArtifact'), 'an approval is never cancelled from the window')
  assert.ok(!approval.includes('restoreArtifact'), 'an approval is never restored')
  assert.ok(!approval.includes('owner_approved') && !approval.includes('approval_token') && !approval.includes('approved: true'), 'no approval flag is forged in the window')
  assert.ok(!emDash.test(approval), 'no em dash in the approval renderer')

  assert.equal(artifactLabelOf({ kind: 'approval', compose: true, approval: { payload: { channel: 'email' } } }), 'Draft email')
  assert.equal(artifactLabelOf({ kind: 'approval', compose: true, approval: { payload: { channel: 'linkedin' } } }), 'Draft message')
  assert.equal(artifactLabelOf({ kind: 'approval', approval: { payload: {} } }), 'Approval')
  assert.equal(artifactLabelOf({ kind: 'plan' }), 'Plan')
  assert.equal(artifactKindLabel('approval'), 'Approval')

  const now = new Date(2027, 0, 2, 11, 50, 0).getTime()
  assert.equal(approvalExpiryWords(new Date(2027, 0, 2, 12, 0, 0).toISOString(), { now }), 'Expires at 12:00')
  assert.equal(approvalExpiryWords(new Date(2027, 0, 2, 14, 50, 0).toISOString(), { now }), 'Expires at 14:50')
  assert.equal(approvalExpiryWords(new Date(2027, 0, 3, 0, 50, 0).toISOString(), { now }), 'Expires in 13 hours')
  assert.equal(approvalExpiryWords(new Date(2027, 0, 2, 11, 10, 0).toISOString(), { now }), 'Expires now')
  assert.equal(approvalExpiryWords('', { now }), '')

  const css = src('artifact-host.css')
  assert.match(css, /\.hja-approval-card-body/)
  assert.match(css, /\.hja-approval-sheet/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'artifact-host.css uses tokens, not literal colours')
})

test('3C approval links: Needs you Review in Hax opens the approval artifact sheet, and compose replacement follows', () => {
  const focus = src('v3/approval-focus.js')
  assert.ok(focus.includes("import { openArtifact, refreshArtifacts } from '../artifact-store.js'"))
  assert.ok(focus.includes("export const approvalArtifactId = (id) => (id ? `approval:${String(id)}` : null)"))
  assert.ok(focus.includes('openArtifact(value)'))
  assert.ok(focus.includes('refreshArtifacts()'))
  assert.ok(focus.includes("goPlace('hj-hax')"))
  assert.ok(!focus.includes('takeApprovalFocus') && !focus.includes('haxjobs:open-approval'), 'the old dock focus event is gone')

  const needs = src('v3/NeedsYou.jsx')
  assert.ok(needs.includes('Review in Hax'))
  assert.ok(needs.includes('focusApproval(req.id)'))
  assert.ok(!needs.includes('<ApprovalCard'))

  const compose = src('v3/ComposeCard.jsx')
  assert.ok(compose.includes('openArtifact(`approval:${String(id)}`)'))
  assert.ok(compose.includes('refreshArtifacts()'))
  assert.ok(!compose.includes('haxjobs:open-card'), 'the old open-card event is gone')

  const sends = src('v3/SendCards.jsx')
  assert.ok(sends.includes('openArtifact(`approval:${String(id)}`)'))
  assert.ok(!sends.includes('haxjobs:open-card'))
})
