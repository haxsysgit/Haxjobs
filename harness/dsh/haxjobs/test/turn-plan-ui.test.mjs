// Plan 033: Hax's turn plan and close in DSH's own conversation seats. The plan is a dropdown folded by default under
// Hax's latest reply, the close is a box when a question waits or a quiet recap line when nothing does, and the live
// working row names the current plan step above the composer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { planSteps, currentPlanStep, planDone, planTurnOf, planForTurn, closeKeyOf } from '../hj-shell/app/turn-plan.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

test('033 turn plan: the plan is a DSH conversation seat, and the question sits on the message box', () => {
  const entry = src('entry.jsx')
  const plan = src('TurnPlan.jsx')
  const hax = src('v3/Hax.jsx')
  assert.match(entry, /import \{ WorkingStep \} from '\.\/TurnPlan\.jsx'/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-working', order: 20, locale: NS,\s*\}, WorkingStep\)/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-ask', order: 30, locale: NS,\s*\}, AskBox\)/)
  assert.match(plan, /export function WorkingStep\(\{ useProjection \}\)/, 'Plan 047: the dock seat only passes the plan on')
  assert.match(plan, /publishPlan\(plan\)/)
  for (const old of ['function PlanList', 'function CloseBox', 'function WorkingRow', 'v3-plan', 'v3-close', 'v3-turn-tail']) {
    assert.ok(!hax.includes(old), `${old} moved out of HjHax into the DSH seat`)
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

test('047: a question is asked on the message box, answered by a button, and gone once the person speaks', async () => {
  const { nextAsk, askOf } = await import('../hj-shell/app/ask-store.js')
  const close = { turn: 1, at: 5, recap: 'r', question: ' Send the reply? ', options: [{ label: 'Show me', reply: 'Show me the reply.' }, { label: 'Not this one', reply: 'Not this one.' }, { label: 'third', reply: 'x' }] }
  const ask = askOf(close, 100)
  assert.equal(ask.question, 'Send the reply?')
  assert.deepEqual(ask.options.map((o) => o.label), ['Show me', 'Not this one'])
  assert.equal(askOf({ recap: 'done' }), null)
  const plan = { turn: 1, running: false, close }
  const first = nextAsk(plan, null, 1000)
  assert.equal(first.show.question, 'Send the reply?')
  assert.equal(nextAsk(plan, first.keep, 2000).show.at, 1000, 'the same question keeps its first time')
  assert.deepEqual(nextAsk({ ...plan, running: true }, first.keep, 2000), { show: null, keep: null }, 'gone once a turn starts')
  assert.equal(nextAsk({ turn: 2, running: false, close: null }, first.keep, 2000).show, null, 'and after a turn that asks nothing')
  assert.equal(nextAsk({ turn: 0, running: false, close: null }, first.keep, 2000).show.question, 'Send the reply?', 'a fresh session still shows it')
  assert.equal(nextAsk({ turn: 0 }, first.keep, 1000 + 49 * 3600 * 1000).show, null, 'but not after two days')
  assert.equal(nextAsk(undefined, first.keep, 2000).keep, first.keep, 'a plan still loading changes nothing')
  const box = src('AskBox.jsx')
  assert.match(box, /inputActions\.setDraft\(option\.reply\)/)
  assert.match(box, /inputActions\.submit\(\)/)
  assert.match(box, /hasSessionDraft/, 'a button never throws away what is typed')
  assert.ok(!box.includes('recap'), 'it never repeats what Hax said')
  assert.match(src('WorkArea.jsx'), /`Hax is working on \$\{current \|\| view\.title\}`/)
})

test('033 turn plan: the built bundle carries the DSH-seat plan and working UI', () => {
  const bundle = readFileSync(new URL('../hj-shell/client.js', import.meta.url), 'utf8')
  for (const needle of ['hj-ask-q', 'hj-work-steps', 'hj-changes', 'haxjobs.plan']) {
    assert.ok(bundle.includes(needle), needle)
  }
  assert.ok(!bundle.includes('Did ${tools.length} things') && !bundle.includes('Hax is working…${it.steps'), 'the old tool-group and live-row copy is gone')
})
