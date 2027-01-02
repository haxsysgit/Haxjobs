// Plan 033: Hax's turn plan and close in DSH's own conversation seats. The plan is a dropdown folded by default under
// Hax's latest reply, the close is a box when a question waits or a quiet recap line when nothing does, and the live
// working row names the current plan step above the composer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { planSteps, currentPlanStep, planDone, planTurnOf, planForTurn, closeKeyOf } from '../hj-shell/app/turn-plan.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

test('033 turn plan: the plan is a DSH conversation seat, and the question now owns the composer through the artifact question card', () => {
  const entry = src('entry.jsx')
  const plan = src('TurnPlan.jsx')
  assert.match(entry, /import \{ WorkingStep \} from '\.\/TurnPlan\.jsx'/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-working', order: 20, locale: NS,\s*\}, WorkingStep\)/)
  assert.ok(!entry.includes("id: 'hj-ask'"), 'the old message-box question dock is gone')
  assert.match(entry, /import \{ HaxQuestionComposer, HaxQuestionStale \} from '\.\/v3\/HaxQuestion\.jsx'/)
  assert.match(entry, /select: \(\{ pendingInteraction \}\) => selectQuestionInteraction\(pendingInteraction\)[\s\S]*\}, HaxQuestionComposer\)/)
  assert.ok(!entry.includes('AskBox'))
  assert.match(plan, /export function WorkingStep\(\{ useProjection \}\)/, 'Plan 047: the dock seat only passes the plan on')
  assert.match(plan, /publishPlan\(plan\)/)
  for (const old of ['function PlanList', 'function CloseBox', 'function WorkingRow', 'v3-plan', 'v3-close', 'v3-turn-tail']) {
    assert.ok(!plan.includes(old), `${old} is gone from the turn plan seat`)
  }
})

test('033 turn plan: the helpers keep only readable steps, match the latest turn and key a close stably', () => {
  const steps = planSteps({
    steps: [
      { content: ' Read the brief ', status: 'completed' },
      { content: 'Check the gates', status: 'in_progress' },
      { content: 'Write the note', status: 'pending' },
      { content: '', status: 'pending' },
      { content: 'Odd state', status: 'something' },
    ],
  })
  assert.deepEqual(steps, [
    { content: 'Read the brief', status: 'completed' },
    { content: 'Check the gates', status: 'in_progress' },
    { content: 'Write the note', status: 'pending' },
    { content: 'Odd state', status: 'pending' },
  ])
  assert.equal(currentPlanStep(steps).content, 'Check the gates')
  assert.equal(planDone(steps), 1)
  assert.equal(planSteps(null).length, 0)
  assert.equal(currentPlanStep(planSteps(null)), null)

  const plan = { turn: 3, steps, close: { recap: 'Done', turn: 3, options: [{ label: 'Yes', reply: 'Yes, go' }] } }
  assert.equal(planTurnOf(plan), 3)
  assert.equal(planTurnOf(null), 0)
  const matched = planForTurn(plan, { turn: 3 })
  assert.equal(matched.steps.length, 4)
  assert.equal(matched.close.recap, 'Done')
  assert.deepEqual(planForTurn(plan, { turn: 2 }), { steps: [], close: null, intro: null }, 'an older turn with no list of its own draws nothing')
  const past = { ...plan, past: [{ turn: 2, intro: 'Reading first.', steps: [{ content: 'Read it', status: 'completed' }, { content: 'Send it', status: 'pending' }] }] }
  assert.deepEqual(planForTurn(past, 2), { steps: past.past[0].steps, close: null, intro: 'Reading first.' }, '047: an older turn opens to its own steps, never the close')
  assert.equal(closeKeyOf(plan.close), closeKeyOf({ ...plan.close }))
  assert.notEqual(closeKeyOf(plan.close), closeKeyOf({ ...plan.close, recap: 'Other' }))
})

test('047 working area: the plan steps show in one area per turn, in order, folding when the turn ends', () => {
  const work = src('WorkArea.jsx')
  const css = src('work-area.css')
  const entry = src('entry.jsx')
  const plan = src('TurnPlan.jsx')
  assert.match(entry, /name: 'conversation\.chat\.node', key: 'turn-process', priority: OURS,\s*\}, WorkAreaNode\)/)
  assert.ok(!plan.includes('function PlanList'), 'the plan dropdown under the reply is gone')
  assert.match(work, /useSyncExternalStore\(subscribePlan, readPlan, readPlan\)/)
  assert.match(work, /turnProcess\.setOpen\(open\)/, 'DSH\'s own rows of steps open and close with ours')
  assert.match(work, /aria-current=\{now \? 'step' : undefined\}/)
  assert.match(work, /planForTurn\(history \? historyPlan : plan, number\)/, 'an earlier session never shows this session\'s steps')
  assert.match(work, /className="hj-spin"/, 'the step in hand is the turning Hax')
  assert.match(work, /Not done/)
  assert.match(work, /aria-expanded=\{open\}/)
  assert.match(src('LiveLine.jsx'), /className="hj-foot">\s*<PlanCard/, 'while Hax works the steps sit at the foot, under what it says')
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /--dsw-alias-/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colours in work-area.css')
})

test('059 3C: the old AskBox question path is gone and the HaxJobs question card owns the answer surface', async () => {
  for (const old of ['AskBox.jsx', 'ask-store.js', 'ask-box.css']) assert.equal(existsSync(join(DIR, old)), false, `${old} is gone`)
  const entry = src('entry.jsx')
  assert.ok(!entry.includes('AskBox') && !entry.includes("id: 'hj-ask'"))
  const run = src('Run.jsx')
  assert.ok(!run.includes("useProjection('userQuestions')"), 'the old DSH waiting-questions receipt is gone')
  assert.ok(!run.includes('hx-receipt-wait') && !run.includes('<section className="hx-receipt"'), 'no second question line is drawn in the thread')
  const { liveQuestionPages, staleQuestionPages, questionHistory, answerQuestionAction, skipQuestionAction, cancelQuestionAction } = await import('../hj-shell/app/v3/question-card.js')
  const artifacts = [
    { id: 'question:q1', kind: 'question', session_id: 's1', state: 'open', active: true, waiting: true, created_at: '2027-01-02T01:00:00.000Z', questions: [
      { id: 'q1', question: 'When can you start?', options: [{ label: 'Next week', description: 'Within seven days' }, { label: 'Next month' }] },
      { id: 'q2', question: 'Which days suit you?', options: [{ label: 'Weekdays' }, { label: 'Evenings' }] },
    ], answers: { q1: { state: 'answered', selected: ['Next week'], words: '', at: '2027-01-02T01:01:00.000Z' } } },
    { id: 'question:q2', kind: 'question', session_id: 's1', state: 'skipped', active: false, waiting: false, created_at: '2027-01-02T00:00:00.000Z', questions: [{ id: 'q1', question: 'Old question?', options: [{ label: 'Yes' }, { label: 'No' }] }], answers: { q1: { state: 'skipped', selected: [], words: '' } } },
    { id: 'question:q3', kind: 'question', session_id: 's1', state: 'open', active: true, waiting: false, created_at: '2027-01-02T01:02:00.000Z', questions: [{ id: 'q1', question: 'Stopped question?', options: [{ label: 'One' }, { label: 'Two' }] }], answers: {} },
  ]
  assert.deepEqual(liveQuestionPages(artifacts, 's1').map((p) => [p.question, p.options.length, p.waiting]), [['Which days suit you?', 2, true]])
  assert.deepEqual(staleQuestionPages(artifacts, 's1').map((p) => p.question), ['Stopped question?'])
  assert.deepEqual(questionHistory(artifacts, 's1').map((r) => [r.question, r.state]), [['Old question?', 'skipped']])
  assert.deepEqual(answerQuestionAction({ recordId: 'question:q1', questionId: 'q2', selected: ['Weekdays'], words: ' and evenings ' }), { action: 'answer_question', id: 'question:q1', question_id: 'q2', selected: ['Weekdays'], words: 'and evenings' })
  assert.equal(answerQuestionAction({ recordId: 'question:q1', selected: [], words: '' }), null, 'an empty answer is never sent')
  assert.deepEqual(skipQuestionAction('question:q1', 'q2'), { action: 'skip_question', id: 'question:q1', question_id: 'q2' })
  assert.deepEqual(cancelQuestionAction('question:q1'), { action: 'cancel_question', id: 'question:q1' })
  assert.match(src('WorkArea.jsx'), /`Hax is working on \$\{current \|\| view\.title\}`/)
})

test('033 turn plan: the built bundle carries the DSH-seat plan and working UI', () => {
  const bundle = readFileSync(new URL('../hj-shell/client.js', import.meta.url), 'utf8')
  for (const needle of ['hjq-q', 'hjq-option', 'hjq-stale-host', 'hj-work-steps', 'hj-changes', 'haxjobs.plan']) {
    assert.ok(bundle.includes(needle), needle)
  }
  assert.ok(!bundle.includes('Did ${tools.length} things') && !bundle.includes('Hax is working…${it.steps'), 'the old tool-group and live-row copy is gone')
})
