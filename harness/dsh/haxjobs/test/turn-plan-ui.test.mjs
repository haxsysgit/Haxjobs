// Plan 033: the turn-plan UI in HaxJobs v3. The plan is a dropdown folded by default under Hax's reply, the close
// is a box when a question waits or a quiet recap line when nothing does, and the live row names the current step.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

test('033 turn plan: Today reads haxjobs.plan through the session-scoped useProjection prop', () => {
  const today = src('v3/Hax.jsx')
  const app = src('HaxApp.jsx')
  assert.match(app, /export function HaxApp\(\{[^}]*useProjection[^}]*\}\)/)
  assert.match(app, /<HjHax useChat=\{useChat\} useSession=\{useSession\} useProjection=\{useProjection\}/)
  assert.match(today, /export function HjHax\(\{[^}]*useProjection[^}]*\}\)/)
  assert.match(today, /const useProjectionSafe = typeof useProjection === 'function' \? useProjection : \(\) => undefined/)
  assert.match(today, /const plan = useProjectionSafe\('haxjobs\.plan'\)/)
  assert.match(today, /<WorkingRow plan=\{plan\} \/>/)
  assert.ok(!today.includes('\u2014'), 'no em dashes in the Today copy')
})

test('033 turn plan: the plan is a details dropdown folded by default, with a count, current step and status marks', () => {
  const today = src('v3/Hax.jsx')
  const css = src('v3/v3.css')
  assert.match(today, /<details className="v3-plan">/)
  assert.ok(!/<details className="v3-plan"[^>]*\bopen\b/.test(today), 'the plan starts folded')
  assert.match(today, /<span className="v3-plan-title">Plan<\/span>/)
  assert.match(today, /\{done\} of \{steps\.length\} done/)
  assert.match(today, /All steps done/)
  assert.match(today, /<Icon name="check" size=\{13\} \/>/)
  assert.match(today, /<span className="v3-spin" \/>/)
  assert.match(today, /<span className="v3-plan-dot" \/>/)
  assert.match(today, /<Icon name="chev" size=\{14\} className="v3-plan-chev" \/>/)
  assert.match(today, /aria-current=\{step\.status === 'in_progress' \? 'step' : undefined\}/)
  assert.match(today, /if \(!steps\.length\) return null/)
  assert.match(css, /\.hj3 \.v3-plan\b/)
  assert.match(css, /\.hj3 \.v3-plan > summary/)
  assert.match(css, /\.hj3 \.v3-plan-list/)
  assert.match(css, /\.hj3 \.v3-plan-item\.is-in_progress/)
  assert.match(css, /prefers-reduced-motion: reduce/)
})

test('033 turn plan: the close box sends a reply or shows a quiet recap line, and the working row names the step', () => {
  const today = src('v3/Hax.jsx')
  const css = src('v3/v3.css')
  assert.match(today, /className="v3-close"/)
  assert.match(today, /i === 0 \? 'primary' : 'ghost'/)
  assert.match(today, /String\(option\.reply \?\? option\.label \?\? ''\)\.trim\(\)/)
  assert.match(today, /if \(send\(reply\)\) setSent\(/)
  assert.match(today, /disabled=\{isSent\}/)
  assert.match(today, /className="v3-close-sent"/)
  assert.match(today, /className="v3-status-line"/)
  assert.match(today, /`Hax is working on \$\{current\.content\}`/)
  assert.match(today, /'Hax is working…'/)
  assert.ok(!today.includes('(Ran a check)'), 'the old static working suffix is gone')
  for (const rule of ['v3-close', 'v3-status-line', 'v3-working', 'v3-turn-tail']) assert.ok(css.includes(`.hj3 .${rule}`), rule)
})

test('033 turn plan: the built bundle carries the plan, close and working UI', () => {
  const bundle = readFileSync(new URL('../hj-shell/client.js', import.meta.url), 'utf8')
  for (const needle of ['v3-plan', 'v3-close', 'v3-status-line', 'v3-working', 'haxjobs.plan']) {
    assert.ok(bundle.includes(needle), needle)
  }
  assert.ok(!bundle.includes('Did ${tools.length} things') && !bundle.includes('Hax is working…${it.steps'), 'the old tool-group and live-row copy is gone')
})
