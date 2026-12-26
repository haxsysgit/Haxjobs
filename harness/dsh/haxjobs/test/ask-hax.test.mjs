// Plan 033: selectable references and Ask Hax. Pure helpers (ref parsing, labels, selection resolution and the
// envelope), the v3 source floor, and the Hax persona sync. jsdom is not installed, so the DOM-facing capture is
// checked through its pure helpers and the source patterns it must keep.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  ANSWER_MAX, ASK_IGNORE_ATTR, MAX_QUESTION, MAX_QUOTE, REF_ATTR, REF_LABEL_ATTR, bankRef, buildRef, cleanLabel, contextLabel,
  describeRef, formatAskEnvelope, formatRef, jobRef, modelRef, nearestRefs, needRef, parseRef, permissionRef,
  refAttrs, refOfElement, ruleRef, runRef, selectionSnapshot, sendAskMessage, slugKey, trackRef, trimQuestion,
  trimQuote, updateRef,
} from '../hj-shell/app/v3/ask.js'

const HERE = import.meta.dirname
const SHELL = join(HERE, '..', 'hj-shell')
const APP = join(SHELL, 'app')
const SRC = (p) => readFileSync(join(APP, p), 'utf8')

test('refs: stable builders, round-trip parsing and human fallback labels', () => {
  const cases = [
    [jobRef('2026-12-15-acme-data-analyst', 'check', 'gates'), 'job:2026-12-15-acme-data-analyst#check:gates', 'job', '2026-12-15-acme-data-analyst', 'check', 'gates'],
    [jobRef('2026-12-15-acme-data-analyst', 'paper', 'fit.md'), 'job:2026-12-15-acme-data-analyst#paper:fit.md', 'job', '2026-12-15-acme-data-analyst', 'paper', 'fit.md'],
    [jobRef('2026-12-15-acme-data-analyst', 'fact', 'salary'), 'job:2026-12-15-acme-data-analyst#fact:salary', 'job', '2026-12-15-acme-data-analyst', 'fact', 'salary'],
    [jobRef('2026-12-15-acme-data-analyst', 'gate', 'place'), 'job:2026-12-15-acme-data-analyst#gate:place', 'job', '2026-12-15-acme-data-analyst', 'gate', 'place'],
    [jobRef('2026-12-15-acme-data-analyst', 'verdict'), 'job:2026-12-15-acme-data-analyst#verdict', 'job', '2026-12-15-acme-data-analyst', 'verdict', null],
    [jobRef('2026-12-15-acme-data-analyst', 'reason'), 'job:2026-12-15-acme-data-analyst#reason', 'job', '2026-12-15-acme-data-analyst', 'reason', null],
    [needRef('question:abc-1'), 'need:question:abc-1', 'need', 'question:abc-1', null, null],
    [updateRef('update-7'), 'update:update-7', 'update', 'update-7', null, null],
    [modelRef('person/identity.full_name'), 'model:person/identity.full_name', 'model', 'person/identity.full_name', null, null],
    [ruleRef('12'), 'rule:12', 'rule', '12', null, null],
    [bankRef('question/right-to-work'), 'bank:question/right-to-work', 'bank', 'question/right-to-work', null, null],
    [trackRef('example-analysis'), 'track:example-analysis', 'track', 'example-analysis', null, null],
    [runRef('session-abc', 2), 'run:session-abc#step:2', 'run', 'session-abc', 'step', '2'],
    [permissionRef('email'), 'permission:email', 'permission', 'email', null, null],
  ]
  for (const [raw, expected, kind, id, facet, part] of cases) {
    assert.equal(raw, expected)
    assert.equal(formatRef(raw), expected)
    const parsed = parseRef(raw)
    assert.ok(parsed, raw)
    assert.equal(parsed.kind, kind)
    assert.equal(parsed.id, id)
    assert.equal(parsed.facet, facet)
    assert.equal(parsed.part, part)
  }
  // buildRef encodes whitespace and delimiters; parseRef restores them.
  const spaced = buildRef('model', 'person/identity.full name')
  assert.equal(spaced, 'model:person/identity.full%20name')
  assert.equal(parseRef(spaced).id, 'person/identity.full name')
  assert.equal(parseRef('job:2026-12-15-acme#fact:a%23b').part, 'a#b')
})

test('refs: malformed refs are ignored, and attrs carry the ref and label', () => {
  for (const bad of ['', 'job', 'job:', 'wat:x', 'job:x#', 'job:x#:part', 'job:x\ny', 'job:<x>', 'model:person/a b', 'run:']) {
    assert.equal(parseRef(bad), null, bad)
  }
  assert.equal(buildRef('job', ''), '')
  assert.equal(buildRef('nope', 'x'), '')
  assert.deepEqual(refAttrs(jobRef('2026-12-15-acme-analyst'), 'A job · Acme, Analyst'), {
    [REF_ATTR]: 'job:2026-12-15-acme-analyst',
    [REF_LABEL_ATTR]: 'A job · Acme, Analyst',
  })
  assert.deepEqual(refAttrs('bad:x', 'x'), {})
  assert.deepEqual(refAttrs(jobRef('2026-12-15-acme-analyst'), ''), {
    [REF_ATTR]: 'job:2026-12-15-acme-analyst',
    [REF_LABEL_ATTR]: 'A job · 2026-12-15-acme-analyst',
  })
  assert.equal(slugKey('Place of work', 'fact'), 'place-of-work')
  assert.equal(slugKey('...', 'fact'), 'fact')
  assert.equal(cleanLabel('  a   long   label here  ', 12), 'a long labe…')
  assert.equal(trimQuote('  one \n\n\n two  '), 'one\n\n two')
  assert.equal(trimQuestion('  ask\n\n\n me  '), 'ask\n\n me')
  assert.equal(trimQuote('x'.repeat(MAX_QUOTE + 50)).length, MAX_QUOTE)
  assert.equal(trimQuote('x'.repeat(MAX_QUOTE + 50)).endsWith('…'), true)
})

test('refs: fallback descriptions read as records a person can recognise', () => {
  assert.match(describeRef('job:2026-12-15-acme-analyst'), /^A job · 2026-12-15-acme-analyst$/)
  assert.match(describeRef('job:2026-12-15-acme-analyst#check:gates'), /Check gates/)
  assert.match(describeRef('job:2026-12-15-acme-analyst#reason'), /Why it fits/)
  assert.match(describeRef('need:question:abc'), /For you · Need question:abc/)
  assert.match(describeRef('update:u1'), /For you · Update u1/)
  assert.match(describeRef('model:person/identity.full_name'), /You · Model person\/identity.full_name/)
  assert.match(describeRef('rule:12'), /You · Person rule 12/)
  assert.match(describeRef('bank:question/rtw'), /You · Answer bank question\/rtw/)
  assert.match(describeRef('track:example-analysis'), /Team · Track example-analysis/)
  assert.match(describeRef('run:session-1#step:2'), /Under the desk · Run session-1 · Step 2/)
  assert.match(describeRef('permission:email'), /You · Permission email/)
  assert.equal(describeRef('bad:x'), '')
})

test('selection: nearest refs keep document order, dedupe, and use the nearest ancestor label', () => {
  const node = (name) => ({ name })
  const refsFor = (n) => ({
    a: { ref: jobRef('2026-12-15-acme-analyst', 'fact', 'pay'), label: 'A job · Acme, Analyst · Fact: Pay' },
    b: { ref: jobRef('2026-12-15-acme-analyst', 'check', 'gates'), label: '' },
    c: { ref: jobRef('2026-12-15-acme-analyst', 'fact', 'pay'), label: 'A different label is ignored' },
    d: { ref: 'bad:x', label: 'ignored' },
    e: needRef('question:q1'),
  }[n.name] ?? null)
  const out = nearestRefs([node('a'), node('b'), node('c'), node('d'), node('e')], refsFor)
  assert.deepEqual(out, [
    { ref: 'job:2026-12-15-acme-analyst#fact:pay', label: 'A job · Acme, Analyst · Fact: Pay' },
    { ref: 'job:2026-12-15-acme-analyst#check:gates', label: 'A job · 2026-12-15-acme-analyst · Check gates' },
    { ref: 'need:question:q1', label: 'For you · Need question:q1' },
  ])
  // An element's attributes resolve to a ref and label; malformed refs return null.
  const fakeEl = (attrs) => ({ getAttribute: (name) => attrs[name] ?? null })
  assert.deepEqual(refOfElement(fakeEl({ [REF_ATTR]: 'model:person/identity.full_name', [REF_LABEL_ATTR]: 'You · Model: Full name' })), {
    ref: 'model:person/identity.full_name', label: 'You · Model: Full name',
  })
  assert.equal(refOfElement(fakeEl({ [REF_ATTR]: 'bad:x' })), null)
  assert.equal(refOfElement(null), null)
})

test('selection: only a real, non-editable selection inside a ref becomes an ask', () => {
  const ref = { ref: jobRef('2026-12-15-acme-analyst', 'check', 'gates'), label: 'A job · Acme, Analyst · Check: Gates' }
  assert.deepEqual(selectionSnapshot({ text: '  placed in London  ', refs: [ref] }), {
    quote: 'placed in London',
    refs: [ref],
  })
  assert.equal(selectionSnapshot({ text: 'placed in London', refs: [ref], editable: true }), null)
  assert.equal(selectionSnapshot({ text: 'placed in London', refs: [ref], inRoot: false }), null)
  assert.equal(selectionSnapshot({ text: '   ', refs: [ref] }), null)
  assert.equal(selectionSnapshot({ text: 'placed in London', refs: [] }), null)
  assert.equal(selectionSnapshot({ text: 'placed in London', refs: [{ ref: 'bad:x', label: 'x' }] }), null)
  // Dedupe while keeping the first label.
  assert.deepEqual(selectionSnapshot({ text: 'x', refs: [ref, { ref: ref.ref, label: 'other' }] }).refs, [ref])
})

test('envelope: quote, context, ref lines and question stay readable and within the answer route limit', () => {
  const ref1 = { ref: jobRef('2026-12-15-acme-analyst', 'check', 'gates'), label: 'A job · Acme, Analyst · Check: Gates' }
  const ref2 = { ref: jobRef('2026-12-15-acme-analyst', 'fact', 'pay'), label: 'A job · Acme, Analyst · Fact: Pay' }
  const text = formatAskEnvelope({
    quote: 'Place check failed:\ncompany is in Leeds.',
    refs: [ref1, ref2],
    question: 'Is this right?',
  })
  assert.equal(text, [
    '[Quoted from A job · Acme, Analyst · Check: Gates (+1 more)]',
    '> Place check failed:',
    '> company is in Leeds.',
    '[ref: job:2026-12-15-acme-analyst#check:gates]',
    '[ref: job:2026-12-15-acme-analyst#fact:pay]',
    '',
    'Is this right?',
  ].join('\n'))
  // A quote that itself looks like a ref line stays quoted, so it is not read as a reference.
  const quoted = formatAskEnvelope({ quote: '[ref: model:person/identity.full_name]', refs: [ref1], question: 'Why?' })
  assert.match(quoted, /^> \[ref: model:person\/identity\.full_name\]$/m)
  assert.equal((quoted.match(/^\[ref: /gm) ?? []).length, 1)
  // Missing quote, refs or question produces nothing to send.
  assert.equal(formatAskEnvelope({ quote: '', refs: [ref1], question: 'Why?' }), '')
  assert.equal(formatAskEnvelope({ quote: 'why', refs: [], question: 'Why?' }), '')
  assert.equal(formatAskEnvelope({ quote: 'why', refs: [ref1], question: '   ' }), '')
  assert.equal(formatAskEnvelope({ quote: 'why', refs: [ref1], question: 'Why?', context: 'A job · Acme, Analyst · Check: Gates' }).split('\n')[0], '[Quoted from A job · Acme, Analyst · Check: Gates]')
  // Context label helper.
  assert.equal(contextLabel([ref1]), ref1.label)
  assert.equal(contextLabel([ref1, ref2]), `${ref1.label} (+1 more)`)
  // Long selections and many refs are bounded to the route's 4000 characters.
  const many = Array.from({ length: 40 }, (_, i) => ({ ref: modelRef(`experience/role-${i}`), label: `You · Model: Role ${i}` }))
  const long = formatAskEnvelope({ quote: 'word '.repeat(3000), refs: many, question: 'question '.repeat(1000) })
  assert.ok(long.length <= ANSWER_MAX, `envelope is ${long.length} characters`)
  assert.ok(long.length > 1500, 'the question is kept')
  assert.match(long, /^\[refs omitted: 20 more\]$/m)
  assert.match(long, /…/m)
  assert.ok(long.length <= ANSWER_MAX && long.endsWith('…'))
})

test('sending: the home session is used when known, else loadHome, else the answer route creates the lead talk', async () => {
  const ref = { ref: needRef('question:q1'), label: 'For you · Need question:q1' }
  const base = { quote: 'Please answer', refs: [ref], question: 'What does this mean?' }
  const calls = []
  const send = async (envelope, sessionId) => { calls.push({ envelope, sessionId }); return { ok: true, sessionId: sessionId ?? 'new-session' } }
  const chosen = await sendAskMessage({ ...base, chosenSession: 'home-1', send })
  assert.equal(chosen.ok, true)
  assert.equal(chosen.sessionId, 'home-1')
  assert.equal(calls[0].sessionId, 'home-1')
  assert.match(calls[0].envelope, /^\[Quoted from For you · Need question:q1\]/)

  const loaded = await sendAskMessage({ ...base, chosenSession: null, loadHome: async () => 'home-2', send })
  assert.equal(loaded.sessionId, 'home-2')
  assert.equal(calls[1].sessionId, 'home-2')

  const made = await sendAskMessage({ ...base, chosenSession: '', loadHome: async () => null, send })
  assert.equal(made.ok, true)
  assert.equal(calls[2].sessionId, undefined)
  assert.equal(made.sessionId, 'new-session')

  const failed = await sendAskMessage({ ...base, send: async () => { throw new Error('route down') } })
  assert.equal(failed.ok, false)
  assert.match(failed.error, /route down/)
  const empty = await sendAskMessage({ quote: '', refs: [ref], question: 'x', send })
  assert.equal(empty.ok, false)
})

test('source: AskHax captures selections inside [data-hj-ref] only, ignores chat and editables, and asks beside the page', () => {
  const ask = SRC('v3/AskHax.jsx')
  const css = SRC('v3/ask.css')
  // Selection capture: root-scoped, non-empty, nearest refs, ignores inputs and DSH's own chat surface.
  assert.match(ask, /document\.getSelection\(\)/)
  assert.match(ask, /selectionchange/)
  assert.match(ask, /pointerup/)
  assert.match(ask, /keydown/)
  assert.match(ask, /event\.key === 'Escape'/)
  assert.match(ask, /event\.key !== 'Enter'/)
  assert.match(ask, /!root\.contains\(startEl\) \|\| !root\.contains\(endEl\)/)
  assert.match(ask, /input, textarea, select, \[contenteditable="true"\]/)
  assert.match(ask, /data-text-interaction-surface/)
  assert.equal(ASK_IGNORE_ATTR, 'data-hj-ask-ignore')
  assert.match(ask, /ASK_IGNORE_ATTR/)
  assert.match(ask, /range\.intersectsNode/)
  assert.match(ask, /nearestRefs\(/)
  assert.match(ask, /data-hj-ref|REF_ATTR/)
  assert.match(ask, /createPortal\(/)
  // Compact bar and sheet: accessible dialog, quote, context label, question, Send and Cancel, error.
  assert.match(ask, /className="hj3-ask-bar"/)
  assert.match(ask, /Ask Hax about the selected text/)
  assert.match(ask, /role="dialog" aria-modal="true" aria-labelledby="hj3-ask-title"/)
  assert.match(ask, /hj3-ask-context/)
  assert.match(ask, /hj3-ask-quote/)
  assert.match(ask, /Your question for Hax/)
  assert.match(ask, /role="alert"/)
  assert.match(ask, />Cancel<\/button>/)
  assert.match(ask, /sending \? 'Sending…' : 'Send'/)
  assert.match(ask, /onPointerDown=\{\(event\) => \{ if \(event\.pointerType !== 'touch'\) event\.preventDefault\(\) \}\}/)
  // Send path: Plan 047 S4, a side chat beside the page; asking never leaves the page.
  assert.match(ask, /askAbout\(/)
  assert.doesNotMatch(ask, /goPlace|homeSession/)
  assert.match(ask, /That did not send\. Try again\./)
  assert.ok(!ask.includes('\u2014'), 'no em dashes in the AskHax copy')
  // Styles stay scoped under .hj3 and make button/summary content selectable without changing layout.
  assert.match(css, /\.hj3\.hj3-ask-layer/)
  assert.match(css, /\.hj3 \.hj3-ask-bar|\.hj3\.hj3-ask-layer \.hj3-ask-bar/)
  assert.match(css, /user-select: text/)
  assert.ok(!/^\s*(body|:root)\s*\{/m.test(css), 'no unscoped global rules')
  assert.ok(!css.includes('\u2014'), 'no em dashes in ask.css')
})

test('source: Frame mounts AskHax on every v3 page and gives it the page root', () => {
  const frame = SRC('v3/Frame.jsx')
  assert.match(frame, /import \{ AskHax \} from '\.\/AskHax\.jsx'/)
  assert.match(frame, /const rootRef = useRef\(null\)/)
  assert.match(frame, /ref=\{rootRef\}/)
  assert.match(frame, /<AskHax rootRef=\{rootRef\} \/>/)
  assert.ok(!frame.includes('\u2014'), 'no em dashes in the frame')
})

test('source: every search surface carries refs for the records a person can select', () => {
  const job = SRC('v3/Job.jsx')
  assert.match(job, /import \{ jobRef, refAttrs, slugKey \} from '\.\/ask\.js'/)
  assert.match(job, /askJob\('check'/)
  assert.match(job, /askJob\('gate'/)
  assert.match(job, /askJob\('paper'/)
  assert.match(job, /askJob\('fact'/)
  assert.match(job, /askJob\('verdict'/)
  assert.match(job, /askJob\('reason'/)
  assert.match(job, /askJob\('apply'\)/)
  assert.match(job, /askJob\('story'\)/)
  assert.match(job, /data-hj-ref|refAttrs/)
  const foryou = SRC('v3/NeedsYou.jsx')
  const notif = SRC('v3/Notifications.jsx')
  assert.match(foryou, /needRef\(/)
  assert.match(foryou, /refAttrs\(needRef/)
  assert.match(notif, /updateRef\(/)
  assert.match(notif, /refAttrs\(updateRef/)
  const you = SRC('v3/You.jsx')
  const settings = SRC('v3/Settings.jsx')
  assert.match(SRC('v3/AboutYou.jsx'), /refAttrs\(modelRef/)
  for (const kind of ['ruleRef', 'bankRef', 'trackRef']) assert.match(you, new RegExp(`${kind}\\(`), kind)
  assert.match(you, /refAttrs\(ruleRef/)
  assert.match(you, /refAttrs\(bankRef/)
  assert.match(you, /refAttrs\(trackRef/)
  assert.match(settings, /permissionRef\(row\.id\)/)
  assert.match(settings, /refAttrs\(permissionRef/)
  assert.match(settings, /cleanLabel\(row\.label/)
  const team = SRC('v3/Team.jsx')
  assert.match(team, /refAttrs\(trackRef/)
  assert.match(team, /refAttrs\(runRef/)
  const desk = SRC('v3/Desk.jsx')
  assert.match(desk, /refAttrs\(runRef\(selected\.id, i \+ 1\)/)
  assert.match(desk, /refAttrs\(runRef\(r\.id\)/)
  const jobs = SRC('v3/Jobs.jsx')
  assert.match(jobs, /refAttrs\(jobRef\(appId\)/)
  for (const [name, text] of [['Job', job], ['ForYou', foryou], ['Notifications', notif], ['You', you], ['Team', team], ['Desk', desk], ['Jobs', jobs]]) {
    assert.ok(!text.includes('\u2014'), `no em dashes in ${name}`)
  }
})

test('source: the rebuilt client carries Ask Hax and the ref attribute', () => {
  const client = readFileSync(join(SHELL, 'client.js'), 'utf8')
  assert.match(client, /hj3-ask-bar/)
  assert.match(client, /hj3-ask-trigger/)
  assert.match(client, /Ask Hax/)
  assert.match(client, /\[ref: /)
})

test('persona: Hax is taught to read the referenced record before answering or acting, and checks real records', () => {
  const hax = join(HERE, '..', '..', 'hax')
  const persona = readFileSync(join(hax, 'persona.md'), 'utf8')
  const patch = readFileSync(join(hax, 'cordis.patch.yml'), 'utf8')
  const flat = persona.replace(/\s+/g, ' ')
  for (const needed of ['[ref: ...]', 'quoted block', 'read the record', 'never the truth', 'model_get', 'job:<app_id>', 'need:<id>', 'update:<id>', 'rule:<id>', 'permission:<id>', 'bank:<id>', 'track:<id>', 'run:<sessionId>', 'not a real record', 'checked tools', "person's permissions", 'never bypasses them']) {
    assert.ok(persona.includes(needed) || flat.includes(needed), `persona mentions ${needed}`)
  }
  assert.match(persona, /#check:<id>.*#gate:<id>.*#paper:<name>.*#fact:<key>.*#verdict.*#reason/)
  assert.equal(persona.includes('\u2014'), false, 'no em dashes in the persona')
  // The patch's prefix is exactly the persona file (the same assertion as the Hax bundle test).
  const marker = '              prefix: |\n'
  const start = patch.indexOf(marker)
  assert.ok(start > 0, 'the preset has a persona prefix')
  const end = patch.indexOf('          - id: agent-instructions', start)
  assert.ok(end > start, 'the persona block ends at the agent-instructions row')
  const body = patch.slice(start + marker.length, end)
  const text = body.split('\n').map((line) => (line.startsWith('                ') ? line.slice(16) : line)).join('\n').trim()
  const prose = (s) => s.replace(/^# Hax\s*/, '').replace(/\s+/g, ' ').trim()
  assert.equal(prose(text), prose(persona))
  assert.match(patch, /When the person selects text in the app and asks you about it/)
})
