// Plan 033 S1: the v3 window's static floor: scoped design system, dark default, the rail's places, and You on the
// real reads (model, rules, bank, documents) with no invented data and no em dashes.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const DIR = join(import.meta.dirname, '..', 'haxjobs-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

test('033 S1: the v3 design system is scoped under .hj3, dark by default, with no global element rules', () => {
  const css = src('v3/v3.css')
  assert.ok(css.includes(".hj3[data-theme='dark']"), 'the dark tokens are on the .hj3 root')
  assert.ok(css.includes('.hj3 .page'), 'components are scoped under .hj3')
  assert.ok(!/^\s*body\s*\{/m.test(css), 'no unscoped body rule')
  assert.ok(!/^\s*:root\s*\{/m.test(css), 'no unscoped :root rule')
  assert.ok(css.includes("@font-face { font-family: 'Archivo'"), 'Archivo is included')
  const store = src('v3/store.js')
  assert.match(store, /theme: 'dark'/, 'dark is the default theme')
  assert.match(store, /return value === 'light' \|\| value === 'dark' \? value : 'dark'/)
  assert.match(store, /haxjobs\.theme\./, 'the theme choice is stored per person')
})

test('033 S1: the frame carries the top bar, the theme switch and the For you button; the sheet is a sheet', () => {
  const frame = src('v3/Frame.jsx')
  const foryou = src('v3/ForYou.jsx')
  assert.match(frame, /className="top"/)
  assert.match(frame, /className=\{`foryou/)
  assert.match(frame, /For you/)
  assert.match(frame, /ForYouSheet/)
  assert.match(frame, /setV3Theme/)
  assert.match(foryou, /scrim scrim-fy/)
  assert.match(foryou, /fy-sheet/)
  assert.ok(!frame.includes('\u2014'), 'no em dashes in the frame copy')
  assert.ok(!foryou.includes('\u2014'), 'no em dashes in the For you copy')
})

test('033 S1: You reads model, rules, bank and documents from the server; every tab is there', () => {
  const you = src('v3/You.jsx')
  for (const label of ['Applicant model', 'Person rules', 'Answer bank', 'Documents', 'Permissions', 'Settings']) assert.ok(you.includes(`'${label}'`), label)
  assert.match(you, /const model = data\.model/)
  assert.match(you, /const rules = data\.rules/)
  assert.match(you, /const bank = data\.bank/)
  assert.match(you, /const docs = data\.documents/)
  assert.match(you, /In your words/, 'the person\'s words are a fold under each rule')
  assert.match(you, /rule-words/)
  assert.match(you, /answer_from/, 'the bank points at the model paths it reads')
  assert.match(you, /read\('cv'/, 'a document opens its real base CV')
  assert.ok(!you.includes('\u2014'), 'no em dashes in the You copy')
  assert.ok(!/infinity|sandbox|lorem/i.test(you), 'no prototype or invented data in You')
})

test('033 S1: the rail names Today, Track team, Jobs, People and You and opens the app panels', () => {
  const rail = src('v3/Rail.jsx')
  assert.match(rail, /COLUMN\.map/)
  assert.match(rail, /selectPanel\?\.\(place\.key\)/)
  assert.match(rail, /setV3Theme/)
  assert.match(rail, /data-theme=\{state\.theme\}/, 'the rail follows dark and light')
  const places = src('places.js')
  assert.match(places, /\{ id: 'search', label: 'Today'/)
  assert.match(places, /\{ id: 'team', label: 'Track team'/)
  assert.match(places, /\{ id: 'you', label: 'You'/)
  assert.match(places, /\{ id: 'desk', label: 'Under the desk'/)
  assert.ok(!places.includes('Paths') && !places.includes('Your brief'), 'the old places are gone')
})

test('033 S1: You draws the real model counts and never calls any of it sandbox data', () => {
  const you = src('v3/You.jsx')
  assert.match(you, /M\.meta\.objects/)
  assert.match(you, /M\.meta\.facts/)
  assert.match(you, /M\.meta\.sources/)
  assert.match(you, /Revision \{M\.meta\.revision\}/)
  assert.match(you, /BANK_AUTO_SHORT/)
  assert.match(you, /StatusBadge/)
  assert.match(you, /UsageBadge/)
})


test('033 S2: Today is the morning, the one ask, the opportunity cards and Hax\'s own messages, with a composer', () => {
  const today = src('v3/Today.jsx')
  assert.match(today, /data\.morning/)
  assert.match(today, /shapeForyou\(data\.foryou\)/)
  assert.match(today, /data\.jobsNew/)
  assert.match(today, /needsActive\[0\]/)
  assert.match(today, /threadItems\(\{ order, node:/)
  assert.match(today, /inputActions\.setDraft\(clean\)/)
  assert.match(today, /inputActions\.submit\(\)/)
  assert.match(today, /answerForYouNeed/)
  assert.match(today, /parseQuestionId/)
  assert.match(today, /className="ask-card"/)
  assert.match(today, /className="job-card"/)
  assert.match(today, /Message Hax/)
  assert.match(today, /ask-card[\s\S]*primary/)
  assert.ok(!today.includes('\u2014'), 'no em dashes in the Today copy')
  assert.ok(!/lorem|infinity|sandbox/i.test(today), 'no prototype data in Today')
  // The app puts the v3 Today in the session slot and keeps setup on the old first-run screen.
  const app = readFileSync(join(DIR, 'HaxApp.jsx'), 'utf8')
  assert.match(app, /import \{ V3Today \} from '\.\/v3\/Today\.jsx'/)
  assert.match(app, /return <V3Today useChat=\{useChat\}/)
  const store = src('v3/store.js')
  assert.match(store, /jobsNew: \['jobs', '&tab=new'\]/)
  assert.match(store, /morning: \['morning', null\]/)
  assert.match(store, /optional=1/)
})

test('033 S2: For you puts away, brings back, reads, dismisses and clears with the v3 ops and Undo', () => {
  const foryou = src('v3/ForYou.jsx')
  for (const op of ['need_put_away', 'need_bring_back', 'update_read', 'update_unread', 'update_dismiss', 'update_restore', 'updates_clear', 'updates_restore']) {
    assert.ok(foryou.includes(`'${op}'`) || foryou.includes(`op: '${op}'`), op)
  }
  assert.match(foryou, /showUndo\(/)
  assert.match(foryou, /answerForYouNeed/)
  assert.match(foryou, /replyForYouNeed/)
  assert.match(foryou, /answerQuestion\(/)
  assert.match(foryou, /sendReply\(/)
  assert.match(foryou, /parseQuestionId/)
  assert.match(foryou, /isPrefixReply/)
  assert.match(foryou, /role="dialog" aria-modal="true" aria-label="For you"/)
  assert.match(foryou, /className="fy-sheet anim"/)
  assert.match(foryou, /Put away for now/)
  assert.match(foryou, /Bring it back/)
  assert.match(foryou, /Clear all/)
  assert.ok(!foryou.includes('\u2014'), 'no em dashes in the For you copy')
  assert.ok(!/lorem|infinity|sandbox/i.test(foryou), 'no prototype data in For you')
})

test('033 S2: the Undo window runs the reverse op and re-reads For you, Today and the jobs', () => {
  const undo = src('v3/undo.js')
  assert.match(undo, /const WINDOW_MS = 6500/)
  assert.match(undo, /await current\.undo\?\.\(\)/)
  assert.match(undo, /await reloadV3\(\['foryou', 'today', 'jobsNew'\]\)/)
  assert.match(undo, /role="status" aria-live="polite"/)
  assert.match(undo, /Undo/)
})

test('033 S2: the For you answer path covers a question, an operation and a reply, with no age of data invented', () => {
  const foryou = src('v3/ForYou.jsx')
  assert.match(foryou, /answer\.op/)
  assert.match(foryou, /startsWith\('question:'\)/)
  assert.match(foryou, /answerQuestion\(\{ \.\.\.q, selected: \[label\] \}\)/)
  assert.match(foryou, /await sendReply\(text, homeSession\.chosen\(\)\)/)
  assert.ok(!/new Date\(/.test(foryou), 'For you never invents a time; the read gives when')
})
