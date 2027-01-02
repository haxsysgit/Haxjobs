// Plan 059 slice 3C: the HaxJobs question card in the turn, the waiting header and the clean approval card. Pure
// shaping is exercised directly; source guards keep the old AskBox, question carrier and approval dock out.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  MAX_WORDS, QUESTION_KIND, answerQuestionAction, cancelQuestionAction, openQuestionPages, questionOptions,
  questionReceipt, questionRecords, skipQuestionAction,
} from '../hj-shell/app/v3/question-card.js'
import { headerWorkState } from '../hj-shell/app/hax-header.js'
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
    fingerprint: null, session_id: SESSION,
    questions: [{ id: 'q1', question: 'Which role do you want first?', options: [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }] }],
    answers: {}, history: [], audit: [], created_at: T0, updated_at: T0,
    ...over,
  }
}

test('3C questions: open asks shape into real pages in ask order, with no invented answer', () => {
  assert.equal(QUESTION_KIND, 'question')
  assert.equal(MAX_WORDS, 2000)
  const first = ask({ id: 'question:q_first', ref: { type: 'question', id: 'q_first' }, created_at: '2027-01-02T09:30:00.000Z', questions: [{ id: 'qf', question: 'First asked?', options: [{ label: 'Yes' }, { label: 'No' }] }] })
  const multi = ask({
    id: 'question:q_multi', ref: { type: 'question', id: 'q_multi' }, created_at: T1,
    questions: [
      { id: 'qa', question: 'Where would you work?', options: [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }] },
      { id: 'qb', question: 'Which shift?', options: [{ label: 'Day' }, { label: 'Night' }] },
    ],
  })
  const next = ask({ id: 'question:q_next', ref: { type: 'question', id: 'q_next' }, created_at: T2, questions: [{ id: 'qc', question: 'Any questions?', options: [{ label: 'No' }, { label: 'Yes' }] }] })
  const other = ask({ id: 'question:q_other', ref: { type: 'question', id: 'q_other' }, session_id: OTHER, created_at: T1, questions: [{ id: 'qo', question: 'Other session?', options: [{ label: 'One' }, { label: 'Two' }] }] })
  const closed = ask({ id: 'question:q_closed', ref: { type: 'question', id: 'q_closed' }, state: 'answered', active: false, answers: { q1: { state: 'answered', selected: ['Warehouse'], words: '', at: '2027-01-02T09:05:00.000Z' } } })
  const inactive = ask({ id: 'question:q_inactive', ref: { type: 'question', id: 'q_inactive' }, active: false })
  const approval = { id: 'approval:apr-1', kind: 'approval', active: true, owner: 'host', approval: { id: 'apr-1', type: 'submit' } }
  const all = [next, multi, first, other, closed, inactive, approval, null]

  const pages = openQuestionPages(all, SESSION)
  assert.deepEqual(pages.map((p) => p.key), ['question:q_first:qf', 'question:q_multi:qa', 'question:q_multi:qb', 'question:q_next:qc'])
  assert.equal(pages[1].recordId, 'question:q_multi')
  assert.equal(pages[1].questionId, 'qa')
  assert.deepEqual(pages[1].options, [{ label: 'Warehouse', description: 'Local shifts' }, { label: 'Office', description: 'Weekday hours' }])
  assert.equal(pages[1].index, 1)
  assert.deepEqual(openQuestionPages(all, OTHER).map((p) => p.key), ['question:q_other:qo'])
  assert.deepEqual(questionRecords(all, SESSION).map((r) => r.id), ['question:q_first', 'question:q_closed', 'question:q_inactive', 'question:q_multi', 'question:q_next'])

  // An open record whose first question is already answered only pages the remaining question.
  const partial = ask({ id: 'question:q_part', answers: { qa: { state: 'answered', selected: ['Warehouse'], words: '', at: T1 } }, questions: [{ id: 'qa', question: 'One?', options: [{ label: 'Warehouse' }] }, { id: 'qb', question: 'Two?', options: [{ label: 'Office' }] }] })
  assert.deepEqual(openQuestionPages([partial], SESSION).map((p) => p.questionId), ['qb'])
  assert.deepEqual(questionOptions({ options: [{ label: '  ' }, { label: 'Keep me', description: '  short  ' }, null] }), [{ label: 'Keep me', description: 'short' }])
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

test('3C question receipt: every question in one ask is shown with its answer, skip or cancel', () => {
  const rows = questionReceipt(ask({
    id: 'question:q_multi', state: 'answered', active: false,
    questions: [
      { id: 'q1', question: 'Which role do you want first?', options: [{ label: 'Warehouse' }, { label: 'Office' }] },
      { id: 'q2', question: 'Which shift?', options: [{ label: 'Day' }, { label: 'Night' }] },
      { id: 'q3', question: 'When can you start?', options: [{ label: 'Now' }, { label: 'Later' }] },
      { id: 'q4', question: 'Any questions?', options: [{ label: 'No' }, { label: 'Yes' }] },
    ],
    answers: {
      q1: { state: 'answered', selected: ['Warehouse'], words: '' },
      q2: { state: 'skipped', selected: [], words: '' },
      q3: { state: 'answered', selected: [], words: 'Next Monday' },
      q4: { state: 'cancelled', selected: [], words: '' },
    },
  }))
  assert.deepEqual(rows.map((row) => [row.question, row.said, row.state]), [
    ['Which role do you want first?', 'Warehouse', 'answered'],
    ['Which shift?', 'Skipped', 'skipped'],
    ['When can you start?', 'Next Monday', 'answered'],
    ['Any questions?', 'Cancelled', 'cancelled'],
  ])
  // A record cancelled as a whole with no per-question answer says Cancelled, never an invented answer.
  const cancelled = questionReceipt(ask({ id: 'question:q_cancel', state: 'cancelled', active: false, questions: [{ id: 'q1', question: 'Still there?' }], answers: {} }))
  assert.deepEqual(cancelled.map((row) => row.said), ['Cancelled'])
  const noAnswer = questionReceipt(ask({ id: 'question:q_none', state: 'answered', active: false, questions: [{ id: 'q1', question: 'Anything?' }], answers: {} }))
  assert.deepEqual(noAnswer.map((row) => row.said), ['No answer recorded.'])
})

test('3C header: an open question shows Waiting for you instead of the working state', () => {
  assert.equal(headerWorkState({ running: true, openQuestions: 1 }), 'waiting')
  assert.equal(headerWorkState({ running: false, openQuestions: 2 }), 'waiting')
  assert.equal(headerWorkState({ running: true, openQuestions: 0 }), 'working')
  assert.equal(headerWorkState({ running: false, openQuestions: 0 }), 'idle')
  assert.equal(headerWorkState(), 'idle')
  assert.equal(openQuestionPages([ask({ state: 'answered', active: false })], SESSION).length, 0, 'a resolved ask does not claim the waiting state')
  assert.equal(openQuestionPages([ask()], SESSION).length, 1, 'an open ask with any waiting flag claims the waiting state')

  const header = src('HaxHeader.jsx')
  assert.match(header, /import \{ isHaxConversation, heroFirstName, heroGreeting, headerWorkState \} from '\.\/hax-header\.js'/)
  assert.match(header, /import \{ useArtifacts \} from '\.\/artifact-store\.js'/)
  assert.match(header, /import \{ openQuestionPages \} from '\.\/v3\/question-card\.js'/)
  assert.match(header, /const openQuestions = sessionId \? openQuestionPages\(artifacts\.artifacts, sessionId\)\.length : 0/)
  assert.match(header, /const headWork = headerWorkState\(\{ running: working, openQuestions \}\)/)
  assert.ok(header.includes('hax-head-waiting'))
  assert.ok(header.includes('Waiting for you'))
  assert.match(header, /headWork === 'waiting'/)
  assert.match(header, /hax-head-working[\s\S]*?openDeskRun\(sessionId \|\| null\)/)
  assert.ok(!header.includes('liveQuestionPages'), 'the header reads open questions, not the old waiting flag')
  const css = src('hax-header.css')
  assert.match(css, /\.hax-head-waiting \{/)
  assert.match(css, /\.hax-head-waiting \.hax-head-dot \{[^}]*--amber/)
  assert.match(css, /@media \(max-width: 900px\)[\s\S]*?\.hax-head-waiting \{ display: none; \}/)
})

test('3C question card: real question, numbered options, own words, paging, Skip/Cancel and Send answer, no chrome', () => {
  const card = src('v3/HaxQuestion.jsx')
  for (const needed of [
    'Or answer in my own words', 'Send answer', 'Skip', 'Cancel', 'Previous', 'Next',
    '{index + 1} / {count}', '<textarea', 'aria-pressed', 'hjq-num', 'hjq-opt-desc',
    'openQuestionPages', 'answerQuestionAction', 'skipQuestionAction', 'cancelQuestionAction', 'artifactAction', 'useArtifacts',
  ]) assert.ok(card.includes(needed), `HaxQuestion.jsx carries ${needed}`)
  assert.match(card, /<ol className="hjq-options" aria-label="Answers">/)
  assert.match(card, /<Pager index=\{index\} count=\{pages\.length\} onIndex=\{goTo\} \/>/)
  assert.ok(!card.includes('Earlier questions'), 'no earlier-questions list in the turn')
  assert.ok(!card.includes('HaxQuestionStale'), 'the stale notice is gone')
  assert.ok(!card.includes('Hax is no longer waiting'), 'no stale mechanism notice')
  assert.ok(!card.includes("Hax's question"), 'no top line chrome in the card')
  assert.ok(!card.includes('Waiting for you'), 'no status pill in the card')
  assert.ok(!card.includes('Hax stopped waiting'), 'no stale status chrome')
  assert.ok(!card.includes('Put it aside'), 'no put-aside control on a question')
  assert.ok(!/<a\b/.test(card), 'a question has no page link')
  assert.ok(!card.includes('href='), 'a question has no href')
  assert.ok(!card.includes('openArtifact') && !card.includes('openPlan'), 'a question opens no page or artifact')
  assert.ok(!card.includes('inputActions') && !card.includes('.setDraft('), 'the card does not type an answer into the message box')
  assert.ok(!emDash.test(card), 'no em dash in the question card')

  const css = src('v3/hax-question.css')
  assert.match(css, /\.hjq-card \{/)
  assert.match(css, /\.hjq-option\.is-on/)
  assert.match(css, /@media \(pointer: coarse\)/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /@media \(max-width: 600px\)/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hax-question.css uses tokens, not literal colours')
  assert.ok(!css.includes('!important'), 'no !important in the question card')
  assert.ok(!css.includes('.hjq-earlier') && !css.includes('.hjq-head') && !css.includes('.hjq-stale'), 'no retired question chrome styles')
  assert.ok(!/InputBar|data-composer-seat|data-conversation-composer/.test(css) && !/InputBar|data-composer-seat|data-conversation-composer/.test(card), 'no DSH composer control is hidden with CSS')
  assert.ok(!emDash.test(css), 'no em dash in the question card CSS')
})

test('3C question seam: the question is a persisted turn card and the composer stays free', () => {
  const entry = src('entry.jsx')
  assert.ok(!entry.includes('HaxQuestionComposer'), 'the question is no longer elected into the composer')
  assert.ok(!entry.includes('question-carriers'), 'the pending-interaction carrier is retired')
  assert.ok(!entry.includes('registerPendingInteraction'), 'the composer is never taken for a question')
  assert.match(entry, /import \{ TurnArtifacts \} from '\.\/artifact-host\.jsx'/)
  assert.ok(!entry.includes('hj-question-live'), 'no question card is mounted above the composer')
  assert.ok(!entry.includes('AskBox'), 'AskBox is no longer imported or registered')
  assert.ok(!entry.includes('ApprovalDock'), 'the approval dock is no longer imported or registered')
  assert.ok(!entry.includes("id: 'hj-ask'"), 'the old question dock entry is gone')
  assert.ok(!entry.includes("id: 'hj-approvals'"), 'the old approval dock entry is gone')
  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ HaxQuestionComposer \} from '\.\/v3\/HaxQuestion\.jsx'/)
  assert.match(host, /<HaxQuestionComposer sessionId=\{artifact\.session_id \?\? seat \?\? homeSession\.chosen\(\)\} \/>/)
  assert.match(host, /hja-turn-answered/)
  assert.match(host, /questionReceipt\(artifact\)/)
  assert.ok(!host.includes('Earlier questions'), 'no earlier-questions list in the turn')
  assert.deepEqual(toolSay('ask', { questions: [] }), { say: 'Asked you a question', write: false, kind: null }, 'the ask tool row speaks plainly')
  assert.ok(toolTools().includes('ask'), 'the HaxJobs ask tool has a tool row')
  assert.ok(!toolTools().includes('ask_user_question'), 'DSH ask_user_question still has no HaxJobs row')

  for (const gone of ['AskBox.jsx', 'ask-store.js', 'ask-box.css', 'v3/ApprovalDock.jsx', 'v3/question-carriers.js']) {
    assert.equal(existsSync(join(APP, gone)), false, `${gone} is deleted`)
  }
  const chat = src('v3/chat.css')
  assert.ok(!chat.includes('.hj-approval-dock'), 'the old approval dock styles are gone')
  assert.ok(!chat.includes('.hj-ask'), 'the old ask card styles are gone')

  const sources = walk(APP).map((file) => ({ file, text: readFileSync(join(APP, file), 'utf8') }))
  for (const needle of ['AskBox', 'ask-store', 'ask-box', 'ApprovalDock', 'hj-approvals', 'hj-ask-shell', 'hj-ask-choice', 'hj-ask-css', 'haxjobs:open-approval', 'question-carriers', 'registerPendingInteraction', 'HaxQuestionStale', 'staleQuestionPages', 'liveQuestionPages']) {
    const hit = sources.find(({ text }) => text.includes(needle))
    assert.equal(hit, undefined, `${needle} is gone from the window sources${hit ? ` (found in ${hit.file})` : ''}`)
  }
})

test('3C approvals: clean turn card reuses ApprovalCard and ComposeCard with host-only decisions and no chrome', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /approval: \{ TurnCard: ApprovalTurnCard \}/)

  const artifact = src('v3/ApprovalArtifact.jsx')
  for (const needed of [
    'export function ApprovalTurnCard', 'ApprovalCard', 'ComposeCard', 'approvalOwner', "action: 'decide'",
    "action: 'ask_again'", 'refreshArtifacts', 'decidedWords', 'showUndo', 'clean', 'data-hj-artifact={artifact.id}',
    'hja-approval-card', 'lapsedApprovalLine', 'Ask Hax again',
  ]) assert.ok(artifact.includes(needed), `ApprovalArtifact.jsx carries ${needed}`)
  assert.match(artifact, /<ApprovalCard key=\{request\.id\} request=\{request\} inline/)
  assert.match(artifact, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variantsOf\(request, artifact\)\} \/>/)
  assert.ok(!artifact.includes('This came from the host'), 'the mechanism note is gone')
  assert.ok(!artifact.includes('Hax cannot approve, decline or cancel it.'), 'the mechanism note is gone')
  assert.ok(!artifact.includes('ApprovalShelfCard') && !artifact.includes('ApprovalArtifactSheet'), 'no shelf card or sheet export')
  assert.ok(!artifact.includes('artifactLabelOf') && !artifact.includes('approvalExpiryWords'), 'no shelf-card meta is drawn')
  assert.ok(!artifact.includes("action: 'cancel'") && !artifact.includes('cancelArtifact'), 'an approval is never cancelled from the window')
  assert.ok(!artifact.includes('restoreArtifact'), 'an approval is never restored')
  assert.ok(!artifact.includes('owner_approved') && !artifact.includes('approval_token') && !artifact.includes('approved: true'), 'no approval flag is forged in the window')
  assert.ok(!emDash.test(artifact), 'no em dash in the approval renderer')

  // The shared approval and submission cards carry the real object, consequence and actions, with no eyebrow or status pill.
  const card = src('v3/ApprovalCard.jsx')
  assert.ok(!card.includes('Your approval'), 'no approval eyebrow chrome')
  assert.ok(!card.includes('Waiting for you'), 'no approval status pill')
  assert.match(card, /role=\{inline \? 'region' : 'alertdialog'\}/, 'the same card can sit inline with a region role')
  assert.match(card, /export function approvalKind/)
  assert.match(card, /hjs-approval-consequences/)
  const send = src('v3/SendSheet.jsx')
  assert.ok(!send.includes('Hax needs your yes'), 'no submission eyebrow chrome')
  assert.ok(!send.includes('ny-sheet-kind'), 'no wait-time chrome row')
  assert.match(send, /Send application/)
  assert.match(send, /Your yes sends these answers and files, once\./)
  assert.match(send, /className=\{`ny-sheet\$\{inline \? ' is-inline' : ''\}`\}/)

  const css = src('turn-artifacts.css')
  assert.match(css, /\.hja-turn \.hja-approval-card \.hjs-approval \{ border-color: var\(--rule\); border-radius: 16px; box-shadow: 0 1px 2px var\(--shadow\); \}/)
  assert.match(css, /\.hja-turn \.hja-approval-card \.hja-approval-lapsed/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'turn-artifacts.css uses tokens, not literal colours')
})

test('3C approval links: Needs you Review in Hax focuses the approval turn card, and a draft owns its send request', () => {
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

  const host = src('artifact-host.jsx')
  assert.match(host, /artifactFocusId\(state\.openId, state\.artifacts\)/)
})
