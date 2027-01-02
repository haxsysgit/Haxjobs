// Plan 033: Hax's fence views in DSH's chat and the v3 transcript beautification. The parsers and shapers are pure;
// the registration and the scoped CSS are checked as source, and the Hax mark avatar and message card selectors prove
// the DSH look is replaced, not merely patched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  FENCE_REGISTER_KEYS, FENCE_ALIASES, canonicalFence, parseFence, parseDeck, parseSchedule, parseRoles,
  parseRole, parseChoice, parsePreview, parsePack, roleTitleFrom, roleChipsFrom, scheduleItems,
  isPlainCodeLabel, fallbackExcerpt, isFenceId,
} from '../hj-shell/app/fences.js'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (p) => readFileSync(join(APP, p), 'utf8')
const emDash = /\u2014/

test('033 fences: the eight Hax languages and their clear variants are the registered keys', () => {
  for (const key of ['today', 'deck', 'schedule', 'roles', 'role', 'choice', 'preview', 'pack']) {
    assert.ok(FENCE_REGISTER_KEYS.includes(key), `${key} is registered`)
  }
  assert.deepEqual([...FENCE_REGISTER_KEYS].sort(), Object.keys(FENCE_ALIASES).sort())
  assert.equal(canonicalFence('deck'), 'deck')
  assert.equal(canonicalFence('today'), 'today')
  assert.equal(canonicalFence('foryou'), 'deck')
  assert.equal(canonicalFence('for-you'), 'deck')
  assert.equal(canonicalFence('role'), 'role')
  assert.equal(canonicalFence('roles'), 'roles')
  assert.equal(canonicalFence('js'), null)
  assert.equal(canonicalFence(null), null)
  assert.equal(parseFence('js', 'x', ''), null)
})

test('033 fences: parsers keep ids, days, titles and choices and turn empty or junk into safe shapes', () => {
  assert.equal(isFenceId('2026-12-14-gitlab-associate-backend-engineer'), true)
  assert.equal(isFenceId('question:session-1:call_2'), true)
  assert.equal(isFenceId('two words'), false)
  assert.equal(isFenceId(''), false)

  assert.deepEqual(parseDeck('today'), { today: true, ids: [], ok: true })
  assert.deepEqual(parseDeck(''), { today: true, ids: [], ok: true })
  assert.deepEqual(parseDeck('role-one\nrole-two'), { today: false, ids: ['role-one', 'role-two'], ok: true })
  assert.equal(parseDeck('not an id at all').ok, false)

  assert.equal(parseSchedule('2').days, 2)
  assert.equal(parseSchedule('7').days, 7)
  assert.equal(parseSchedule('').days, 2)
  assert.equal(parseSchedule('soon').days, 2)
  assert.equal(parseSchedule('0').days, 2)
  assert.equal(parseSchedule('99').days, 14)

  const roles = parseRoles('# Worth a look\nrole-a\nrole-b\nnot an id\nrole-c', '')
  assert.equal(roles.title, 'Worth a look')
  assert.deepEqual(roles.ids, ['role-a', 'role-b', 'role-c'])
  assert.equal(roles.ok, true)
  const many = parseRoles(Array.from({ length: 12 }, (_, i) => `role-${i}`).join('\n'), 'Picked for you')
  assert.equal(many.title, 'Picked for you')
  assert.equal(many.ids.length, 8)
  assert.equal(parseRoles('', '').ok, false)
  assert.equal(parseRoles('just words', '').ok, false)

  const role = parseRole('role-a\nrole-b', '')
  assert.deepEqual(role.ids, ['role-a', 'role-b'])
  assert.equal(parseRole('', 'GitLab').ok, false)

  assert.deepEqual(parseChoice('- Send it\n- Later'), { question: '', options: ['Send it', 'Later'], ok: true })
  assert.deepEqual(parseChoice('Which one?\n- Send it\n- Later', ''), { question: 'Which one?', options: ['Send it', 'Later'], ok: true })
  assert.deepEqual(parseChoice('- A\n- B\n- C', 'Pick one'), { question: 'Pick one', options: ['A', 'B', 'C'], ok: true })
  assert.deepEqual(parseChoice('Send it\nLater', ''), { question: '', options: ['Send it', 'Later'], ok: true })
  assert.equal(parseChoice('', '').ok, false)
  assert.equal(parseChoice('- one\n- two\n- three\n- four\n- five\n- six', '').options.length, 5)

  assert.deepEqual(parsePreview('role-a', 'cv'), { id: 'role-a', group: 'cv', ok: true })
  assert.deepEqual(parsePreview('role-a', 'other'), { id: 'role-a', group: '', ok: true })
  assert.equal(parsePreview('', '').ok, false)
  assert.deepEqual(parsePack('role-a', 'GitLab'), { id: 'role-a', title: 'GitLab', ok: true })
  assert.equal(parsePack('bad id', '').ok, false)

  assert.equal(parseFence('schedule', 'junk', '').ok, true, 'schedule always has a safe two-day default')
  assert.equal(parseFence('foryou', 'today', '').kind, 'deck')
  assert.equal(parseFence('pack', 'role-a', 'GitLab').kind, 'pack')
})

test('033 fences: the reads give role titles, chips and the next days without inventing values', () => {
  const data = {
    today: { consultations: [{ app_id: 'role-a', title: 'GitLab, Associate Backend Engineer', due: '2026-12-17T00:00:00Z', when: 'Thursday' }] },
    roles: { roles: { 'role-a': { company: 'GitLab', role: 'Associate Backend Engineer', verdict: 'APPLY', score: 74 }, 'role-b': { company: 'Exampleco8', role: 'Cleaner', verdict: 'MAYBE', score: 61 } } },
    next: { steps: [{ app_id: 'role-c', due: '2026-12-16T00:00:00Z' }, { app_id: 'role-a', due: '2026-12-17T00:00:00Z' }, { app_id: 'role-old', due: '2026-12-01T00:00:00Z' }] },
  }
  assert.equal(roleTitleFrom(data, 'role-a'), 'GitLab, Associate Backend Engineer')
  assert.equal(roleTitleFrom(data, 'role-b'), 'Exampleco8, Cleaner')
  assert.equal(roleTitleFrom(data, 'unknown'), 'unknown')
  assert.equal(roleTitleFrom(null, 'unknown'), 'unknown')
  assert.deepEqual(roleChipsFrom(data, 'role-a'), ['Fits', 'Score 74'])
  assert.deepEqual(roleChipsFrom(data, 'role-b'), ['Worth a look', 'Score 61'])
  assert.deepEqual(roleChipsFrom(data, 'unknown'), [])

  const now = Date.parse('2026-12-15T12:00:00Z')
  const rows = scheduleItems(data, 2, now)
  assert.deepEqual(rows.map((r) => r.app_id), ['role-c', 'role-a'])
  assert.equal(rows.length, 2, 'role-a appears once; old and far items stay out')
  assert.ok(rows.some((r) => r.title === 'GitLab, Associate Backend Engineer'))
  assert.ok(rows.some((r) => r.when === 'Thursday'))
  assert.deepEqual(scheduleItems(null, 2, now), [])
})

test('033 fences: the schedule card shows a For you need due in the window, so it never says nothing is due', () => {
  const now = Date.parse('2026-12-16T13:30:00Z')
  const data = { foryou: { needs: [
    { id: 'n1', title: 'Answer Maya Chen', app_id: 'exampleco20', due: '2026-12-16T23:59:00Z', when: 'Today 23:59' },
    { id: 'n2', title: 'Exampleco16 said she would get back', app_id: 'exampleco16', due: '2026-12-11T17:00:00Z', when: 'Overdue 5 days' },
    { id: 'n3', title: 'Exampleco8 check', app_id: 'exampleco8', due: '2026-12-29T18:00:00Z', when: '29 Dec' },
  ] }, next: { steps: [{ app_id: 'exampleco20', due: '2026-12-17T09:00:00Z' }] } }
  const rows = scheduleItems(data, 2, now)
  assert.deepEqual(rows.map((r) => r.app_id), ['exampleco20'])
  assert.equal(rows[0].title, 'Answer Maya Chen')
})

test('033 fences: transcript helpers read the clock, mark plain code and fall back to a plain excerpt', () => {
  assert.equal(isPlainCodeLabel('Code block'), true)
  assert.equal(isPlainCodeLabel(''), true)
  assert.equal(isPlainCodeLabel('js'), false)
  assert.equal(isPlainCodeLabel('Python'), false)
  assert.equal(fallbackExcerpt(' today \n 2 '), 'today 2')
  assert.ok(fallbackExcerpt('x'.repeat(200)).length <= 140)
})

test('033 fences: registerFences registers every language as a replacing layer and one style host in the dock', () => {
  const fences = src('fences.jsx')
  const entry = src('entry.jsx')
  assert.match(fences, /export function registerFences\(ctx\)/)
  assert.match(fences, /for \(const lang of FENCE_REGISTER_KEYS\)/)
  assert.match(fences, /ctx\.slots\.inject\('conversation\.chat\.markdown\.fence'/)
  assert.match(fences, /name: 'conversation\.chat\.markdown\.fence', key: lang, id: `haxjobs-fence-\$\{lang\}`/)
  assert.match(fences, /ctx\.slots\.inject\('conversation\.input\.dock'/)
  assert.match(fences, /name: 'conversation\.input\.dock', id: 'hj-chat-style', order: 5/)
  assert.match(fences, /import CSS_CHAT from '\.\/v3\/chat\.css'/)
  assert.match(fences, /import CSS_FENCES from '\.\/v3\/fences\.css'/)
  assert.match(fences, /import CSS_RUN from '\.\/run\.css'/)
  assert.match(fences, /<style data-hj-chat-style>\{CSS_CHAT \+ CSS_FENCES \+ CSS_RUN \+ CSS_PLAN\}<\/style>/)
  // Views open places from the v3 store, send choices through the app answer route, and never draw a raw code block.
  assert.match(fences, /import \{ useV3, loadV3, reloadV3, openJob \} from '\.\/v3\/store\.js'/)
  assert.match(fences, /import \{ sendReply \} from '\.\/live\.js'/)
  assert.match(fences, /haxjobs:open-foryou/)
  assert.match(fences, /sendReply\(option, target\)/)
  assert.match(fences, /const target = typeof sessionId === 'string' && sessionId\.trim\(\) \? sessionId\.trim\(\) : homeSession\.chosen\(\)/)
  assert.match(fences, /export function LegacyJobLine/)
  assert.match(fences, /if \(kind === 'roles' \|\| kind === 'role'\) return <LegacyJobLine ids=\{parsed\.ids \?\? \[\]\} \/>/)
  assert.ok(!fences.includes('<ChatJob'), 'old job card fences are retired; one-off job cards render from the artifact tool call')
  assert.match(fences, /<FenceBoundary lang=\{lang\} code=\{code\}>/)
  assert.match(fences, /static getDerivedStateFromError\(\)/)
  assert.match(fences, /streaming \? <PendingCard label=\{label\} \/>/)
  assert.ok(!/<pre\b|<code\b/.test(fences), 'Hax fences never render a raw code block')
  // The root adds one import and one call; this test reminds the exact lines until entry.jsx carries them.
  assert.match(fences, /import \{ registerFences \} from '\.\/fences\.jsx'/)
  if (entry.includes('registerFences')) {
    assert.match(entry, /import \{ registerFences \} from '\.\/fences\.jsx'/)
    assert.match(entry, /registerFences\(ctx\)/)
  }
})

test('033 fences: the v3 chat CSS replaces DSH chrome and covers user bubble, Hax mark, folds, code and turn tail', () => {
  const chat = src('v3/chat.css')
  const fences = src('v3/fences.css')
  assert.ok(chat.includes('html.hax-conversation'))
  assert.ok(chat.includes('[data-message-bubble]'))
  assert.match(chat, /\[data-chat-flow-kind="user"\], \[data-chat-flow-kind="steering"\]\) \[data-message-bubble\][\s\S]*?background: var\(--said\) !important;/)
  assert.match(chat, /--said: var\(--card\)/, '047: the person\'s message is the theme\'s own paper, never the action colour')
  // Plan 033, 16 December: the copy button sits before the time in the row; no absolute overlap.
  assert.match(chat, /\[data-chat-flow-kind="user"\], \[data-chat-flow-kind="steering"\]\) \[data-clock="start"\] button \{ order: -1; position: static;/)
  assert.doesNotMatch(chat, /\[data-chat-flow-kind="user"\], \[data-chat-flow-kind="steering"\]\) \[data-clock="start"\] button \{ position: absolute; right: 30px/)
  assert.match(chat, /--on-action: #0C1A21/)
  assert.match(chat, /--action: #2AA5E6/)
  assert.doesNotMatch(chat, /content: "Hax"/, '047: Hax is named once per turn (WorkArea), never on every update')
  assert.match(chat, /\[data-chat-running\]:not\(:has\(\.hj-foot\)\) \{ display: none !important; \}/)
  assert.match(chat, /\[data-chat-flow-kind="turn-process"\] button\[data-turn-process\]/)
  assert.match(chat, /\[data-chat-flow-kind="turn-tail"\] \[data-clock="end"\] > span \{ display: none !important; \}/)
  assert.match(chat, /\[data-code-block-banner\]/)
  assert.match(chat, /\[data-code-wrap\]\[data-hj-plain\] \[data-code-block-banner\]/)
  assert.match(chat, /\[data-step-process\]/)
  assert.match(chat, /\[data-variant="think"\]/)
  assert.match(chat, /@media \(max-width: 600px\)/)
  assert.match(chat, /prefers-reduced-motion: reduce/)
  assert.match(chat, /\[data-ds-theme-source='dark'\]/)
  assert.match(fences, /html\.hax-conversation \.hjf \{/)
  assert.match(fences, /\.hjf-btn\.primary/)
  assert.match(fences, /\.hjf-btn\.ghost/)
  assert.match(fences, /\.hjf-row/)
  assert.match(fences, /\.hjf-fallback/)
  assert.match(fences, /@media \(max-width: 600px\)/)
  assert.match(fences, /prefers-reduced-motion: reduce/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(fences), 'fences.css reads its tokens, no literal colours')
  for (const file of ['fences.js', 'fences.jsx', 'v3/chat.css', 'v3/fences.css']) {
    assert.ok(!emDash.test(src(file)), `${file} has no em dash`)
  }
})
