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

test('033 turn plan: the plan and close are DSH conversation seats, not the retired custom HjHax page', () => {
  const entry = src('entry.jsx')
  const plan = src('TurnPlan.jsx')
  const hax = src('v3/Hax.jsx')
  assert.match(entry, /import \{ PlanTail, WorkingStep \} from '\.\/TurnPlan\.jsx'/)
  assert.match(entry, /name: 'conversation\.chat\.turnTail', id: 'hj-plan', order: 40, locale: NS,\s*\}, PlanTail\)/)
  assert.match(entry, /name: 'conversation\.input\.dock', id: 'hj-working', order: 20, locale: NS,\s*\}, WorkingStep\)/)
  assert.match(entry, /conversation\.chat\.turnTail/)
  assert.match(plan, /export function PlanTail\(\{ turn, useProjection, inputActions, useTheme \}\)/)
  assert.match(plan, /useProjection\('haxjobs\.plan'\)/)
  assert.match(plan, /planForTurn\(plan, turn\)/)
  assert.match(plan, /inputActions\.setDraft\(clean\)/)
  assert.match(plan, /inputActions\.submit\(\)/)
  assert.match(plan, /export function WorkingStep\(\{ useProjection, useSession, useTheme \}\)/)
  // HjHax no longer draws the plan, the close box or the working row; it is only the unused hj-hax fallback.
  for (const old of ['function PlanList', 'function CloseBox', 'function WorkingRow', 'v3-plan', 'v3-close', 'v3-turn-tail']) {
    assert.ok(!hax.includes(old), `${old} moved out of HjHax into the DSH seat`)
  }
  assert.ok(!plan.includes('\u2014'), 'no em dashes in the turn plan seat')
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
  assert.deepEqual(planForTurn(plan, { turn: 2 }), { steps: [], close: null }, 'older turn tails draw nothing')
  assert.equal(closeKeyOf(plan.close), closeKeyOf({ ...plan.close }))
  assert.notEqual(closeKeyOf(plan.close), closeKeyOf({ ...plan.close, recap: 'Other' }))
})

test('033 turn plan: the plan is a details dropdown folded by default, with a count, current step and status marks', () => {
  const plan = src('TurnPlan.jsx')
  const css = src('plan.css')
  assert.match(plan, /<details className="v3-plan">/)
  assert.ok(!/<details className="v3-plan"[^>]*\bopen\b/.test(plan), 'the plan starts folded')
  assert.match(plan, /<span className="v3-plan-title">Plan<\/span>/)
  assert.match(plan, /\{done\} of \{steps\.length\} done/)
  assert.match(plan, /All steps done/)
  assert.match(plan, /<Icon name="check" size=\{13\} \/>/)
  assert.match(plan, /<span className="v3-spin" \/>/)
  assert.match(plan, /<span className="v3-plan-dot" \/>/)
  assert.match(plan, /<Icon name="chev" size=\{14\} className="v3-plan-chev" \/>/)
  assert.match(plan, /aria-current=\{step\.status === 'in_progress' \? 'step' : undefined\}/)
  assert.match(plan, /if \(!steps\.length\) return null/)
  assert.match(css, /\.hj3\.hj-plan-seat \.v3-plan\b/)
  assert.match(css, /\.hj3\.hj-plan-seat \.v3-plan > summary/)
  assert.match(css, /\.hj3\.hj-plan-seat \.v3-plan-list/)
  assert.match(css, /\.hj3\.hj-plan-seat \.v3-plan-item\.is-in_progress/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.match(css, /--dsw-alias-/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colours in plan.css')
})

test('033 turn plan: the close box sends a reply or shows a quiet recap line, and the working row names the step', () => {
  const plan = src('TurnPlan.jsx')
  const css = src('plan.css')
  assert.match(plan, /className="v3-close"/)
  assert.match(plan, /i === 0 \? 'primary' : 'ghost'/)
  assert.match(plan, /String\(option\.reply \?\? option\.label \?\? ''\)\.trim\(\)/)
  assert.match(plan, /if \(send\(reply\)\) setSent\(/)
  assert.match(plan, /disabled=\{isSent \|\| readOnly\}/)
  assert.match(plan, /const readOnly = useHistoryReadOnly\(\)/)
  assert.match(plan, /className="v3-close-sent"/)
  assert.match(plan, /className="v3-close-note"/)
  assert.match(plan, /className="v3-status-line"/)
  assert.match(plan, /`Hax is working on \$\{current\.content\}`/)
  assert.match(plan, /const active = running === true \|\| plan\?\.running === true/)
  for (const rule of ['v3-close', 'v3-status-line', 'v3-working', 'v3-turn-tail']) assert.ok(css.includes(`.${rule}`), rule)
})

test('033 turn plan: the built bundle carries the DSH-seat plan and working UI', () => {
  const bundle = readFileSync(new URL('../hj-shell/client.js', import.meta.url), 'utf8')
  for (const needle of ['hj-plan-seat', 'hj-working-seat', 'v3-plan', 'v3-close', 'v3-status-line', 'v3-working', 'haxjobs.plan']) {
    assert.ok(bundle.includes(needle), needle)
  }
  assert.ok(!bundle.includes('Did ${tools.length} things') && !bundle.includes('Hax is working…${it.steps'), 'the old tool-group and live-row copy is gone')
})
