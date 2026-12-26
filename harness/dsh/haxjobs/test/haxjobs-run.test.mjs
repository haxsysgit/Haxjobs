// Plan 032 H2: the pure words and shaping for a Hax run in DSH's conversation. Written before the code, from the
// contract in the H2 brief: tool rows, receipt lines, waiting questions and the run header.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import * as runApi from '../hj-shell/app/run.js'
import {
  HJ_WORDS, hjTools, hjSay, BROWSER_WORDS, browserTools, browserSay, toolSay, toolTools,
  toolArgs, toolArgsRaw, toolResultText, toolState, receiptLines, receiptTurnWrites, waitingQuestions, runHeaderModel, roleTitle,
} from '../hj-shell/app/run.js'

const ROOT = join(import.meta.dirname, '..', '..', '..', '..')
const RUN_PATH = join(import.meta.dirname, '..', 'hj-shell', 'app', 'run.js')
const RUN_SRC = readFileSync(RUN_PATH, 'utf8')
const HJ_MCP_SRC = readFileSync(join(ROOT, 'hj', 'bin', 'hj-mcp.mjs'), 'utf8')
const BROWSER_TOOLS_SRC = readFileSync(join(ROOT, 'harness', 'browser', 'lib', 'tools.mjs'), 'utf8')

const offeredHj = [...new Set([...HJ_MCP_SRC.matchAll(/name: '([a-z_]+)'/g)].map((m) => m[1]))]
const offeredBrowser = [...new Set([...BROWSER_TOOLS_SRC.matchAll(/tool\('([a-z_]+)'/g)].map((m) => m[1]))]

const sampleRole = {
  app_id: '2026-11-20-example-job-13',
  company: 'Example Co',
  role: 'Cleaning Operative',
}
const sampleRoles = [sampleRole]

/** A fake DSH 0.3 PartialArguments: keys(), text(key) for strings and value(key) for everything else. */
function fakeArgs(entries) {
  const strings = new Map()
  const values = new Map()
  for (const [key, value] of Object.entries(entries)) {
    if (typeof value === 'string') strings.set(key, value)
    else values.set(key, value)
  }
  return {
    keys: () => Object.keys(entries),
    has: (key) => Object.hasOwn(entries, key),
    text: (key) => strings.get(key),
    value: (key) => values.get(key),
  }
}

test('H2 words: run.js is pure ESM with the H2 API and no em dashes', () => {
  for (const name of [
    'HJ_WORDS', 'hjTools', 'hjSay', 'BROWSER_WORDS', 'browserTools', 'browserSay', 'toolSay', 'toolTools',
    'toolArgs', 'toolArgsRaw', 'toolResultText', 'toolState', 'receiptLines', 'receiptTurnWrites', 'waitingQuestions', 'runHeaderModel', 'roleTitle',
  ]) {
    assert.ok(name in runApi, `${name} is exported`)
  }
  assert.ok(!RUN_SRC.includes('\u2014'), 'no em dash in run.js')
  assert.ok(!/from ['"]react/.test(RUN_SRC), 'no React import')
  assert.ok(!/\.css['"]/.test(RUN_SRC), 'no CSS import')
})

test('H2 words: every hj tool offered by hj-mcp has words, and old today is gone', () => {
  assert.equal(offeredHj.length, 175, 'the offered hj tool count')
  assert.deepEqual(hjTools().slice().sort(), offeredHj.slice().sort(), 'HJ_WORDS covers exactly the offered tools')
  assert.equal(HJ_WORDS.today, undefined, 'today is no longer offered')
  for (const name of offeredHj) {
    const entry = HJ_WORDS[name]
    assert.ok(entry && typeof entry.say === 'function', `${name} has a say`)
    const out = hjSay(`mcp__hj__${name}`, {}, { roles: sampleRoles })
    assert.equal(typeof out.say, 'string')
    assert.ok(out.say.length > 0, `${name} says something`)
    assert.equal(typeof out.write, 'boolean')
    assert.equal(out.write, entry.read !== true, `${name} write is !read`)
    assert.ok(!out.say.includes('\u2014'), `${name} has no em dash`)
  }
})

test('H2 words: timeline_add, model_get, op_run, foryou_tell, pack_tailor and roles read in words', () => {
  assert.deepEqual(
    hjSay('mcp__hj__timeline_add', { app_id: sampleRole.app_id, event: 'application/submitted' }, { roles: sampleRoles }),
    { say: 'Wrote to your timeline: sent: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(
    hjSay('mcp__hj__timeline_add', { app_id: sampleRole.app_id, event: 'response/received', fields: { kind: 'interview' } }, { roles: sampleRoles }),
    { say: 'Wrote to your timeline: an interview invitation: Example Co, Cleaning Operative', write: true },
  )
  assert.equal(
    hjSay('mcp__hj__timeline_add', { app_id: sampleRole.app_id, event: 'response/received', kind: 'offer' }, { roles: sampleRoles }).say,
    'Wrote to your timeline: an offer: Example Co, Cleaning Operative',
  )
  assert.deepEqual(hjSay('mcp__hj__model_get', { path: 'preference/location' }), { say: 'Read your record: location', write: false })
  assert.deepEqual(hjSay('mcp__hj__model_get', { path: 'experience/example-co.summary' }), { say: 'Read your record: example co', write: false })
  assert.deepEqual(hjSay('mcp__hj__model_set', { path: 'person/contact.email' }), { say: 'Changed your record: contact', write: true })
  assert.deepEqual(
    hjSay('mcp__hj__op_run', { name: 'prepare_interview', app_id: sampleRole.app_id }, { roles: sampleRoles }),
    { say: 'Took up the interview prep: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(
    hjSay('mcp__hj__op_run', { name: 'prepare_role', app_id: sampleRole.app_id }, { roles: sampleRoles }),
    { say: 'Started preparing the role: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(
    hjSay('mcp__hj__op_run', { name: 'walk_application', app_id: sampleRole.app_id }, { roles: sampleRoles }),
    { say: 'Started walking you through the application: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(hjSay('mcp__hj__op_run', { name: 'change_fact' }), { say: 'Started changing a fact', write: true })
  assert.deepEqual(hjSay('mcp__hj__op_run', { name: 'onboard_read' }), { say: 'Started reading your material', write: true })
  assert.deepEqual(
    hjSay('mcp__hj__foryou_tell', { text: '  Referees needed\nby tonight  ', app_id: sampleRole.app_id, place: 'job' }, { roles: sampleRoles }),
    { say: 'Added a note to Needs you: Referees needed by tonight', write: true },
  )
  const longText = 'word '.repeat(60)
  const clipped = hjSay('mcp__hj__foryou_tell', { text: longText })
  assert.ok(clipped.say.startsWith('Added a note to Needs you: '))
  assert.ok(clipped.say.endsWith('…'), 'a long update is clipped')
  assert.ok(clipped.say.length <= 'Added a note to Needs you: '.length + 80)
  assert.ok(!clipped.say.includes('\u2014'))
  assert.deepEqual(
    hjSay('mcp__hj__pack_tailor', { app_id: sampleRole.app_id, text: 'CV' }, { roles: sampleRoles }),
    { say: 'Tailored the CV: Example Co, Cleaning Operative', write: true },
  )
})

test('H2 words: timeline event words cover the current events and response kinds', () => {
  const eventSay = (event, kind) => hjSay('mcp__hj__timeline_add', {
    app_id: sampleRole.app_id,
    event,
    ...(kind ? { fields: { kind } } : {}),
  }, { roles: sampleRoles }).say
  const expected = {
    'role/scored': 'Wrote to your timeline: scored: Example Co, Cleaning Operative',
    'role/traced': "Wrote to your timeline: checked on the employer's site: Example Co, Cleaning Operative",
    'application/staged': 'Wrote to your timeline: packed: Example Co, Cleaning Operative',
    'application/submitted': 'Wrote to your timeline: sent: Example Co, Cleaning Operative',
    'interview/scheduled': 'Wrote to your timeline: interview booked: Example Co, Cleaning Operative',
    'hold/set': 'Wrote to your timeline: put aside: Example Co, Cleaning Operative',
    'hold/lifted': 'Wrote to your timeline: back in play: Example Co, Cleaning Operative',
    'role/saved': 'Wrote to your timeline: kept for later: Example Co, Cleaning Operative',
    'role/unsaved': 'Wrote to your timeline: off the later list: Example Co, Cleaning Operative',
    'strategy/observed': 'Wrote to your timeline: a note: Example Co, Cleaning Operative',
    'outreach/sent': 'Wrote to your timeline: a message sent: Example Co, Cleaning Operative',
    'lead/received': 'Wrote to your timeline: a lead came in: Example Co, Cleaning Operative',
    'contact/found': 'Wrote to your timeline: a person found: Example Co, Cleaning Operative',
    'contact/connected': 'Wrote to your timeline: a person connected: Example Co, Cleaning Operative',
    'referral/received': 'Wrote to your timeline: a referral came in: Example Co, Cleaning Operative',
    'timeline/corrected': 'Wrote to your timeline: a correction: Example Co, Cleaning Operative',
  }
  for (const [event, say] of Object.entries(expected)) assert.equal(eventSay(event), say, event)
  for (const [kind, words] of Object.entries({
    acknowledged: 'they acknowledged it',
    interview: 'an interview invitation',
    intro_call: 'an intro call',
    screen: 'an intro call',
    task: 'a task to do',
    rejection: 'turned down',
    offer: 'an offer',
    no_response: 'no response',
    reply: 'a reply',
  })) {
    assert.equal(eventSay('response/received', kind), `Wrote to your timeline: ${words}: Example Co, Cleaning Operative`, kind)
  }
  assert.equal(eventSay('response/received'), 'Wrote to your timeline: a response: Example Co, Cleaning Operative')
  assert.equal(eventSay('outcome/recorded', 'offer'), 'Wrote to your timeline: closed, offer: Example Co, Cleaning Operative')
  assert.equal(eventSay('outcome/recorded'), 'Wrote to your timeline: closed: Example Co, Cleaning Operative')
  assert.equal(
    hjSay('mcp__hj__timeline_add', { app_id: sampleRole.app_id, event: 'outcome/recorded', fields: { outcome: 'offer' } }, { roles: sampleRoles }).say,
    'Wrote to your timeline: closed, offer: Example Co, Cleaning Operative',
    'the timeline stores an outcome in fields.outcome',
  )
})

test('H2 words: the new mail tools, pack_tailor and other added tools have their own lines', () => {
  assert.deepEqual(hjSay('mcp__hj__mail_search', { q: 'from:acme' }), { say: 'Searched your mail: from:acme', write: false })
  assert.deepEqual(hjSay('mcp__hj__mail_thread', { thread_id: 't1' }), { say: 'Read the mail thread', write: false })
  assert.deepEqual(hjSay('mcp__hj__mail_message', { message_id: 'm1' }), { say: 'Read the mail message', write: false })
  assert.deepEqual(hjSay('mcp__hj__mail_attachment', { message_id: 'm1', filename: 'offer.pdf' }), { say: 'Downloaded the attachment: offer.pdf', write: false })
  assert.deepEqual(hjSay('mcp__hj__mail_labels', {}), { say: 'Listed the mail labels', write: false })
  assert.deepEqual(hjSay('mcp__hj__mail_label_create', { name: 'Applications/Acknowledged' }), { say: 'Created a mail label: Applications/Acknowledged', write: true })
  assert.deepEqual(hjSay('mcp__hj__mail_file', { add_labels: ['Applications/Applied'], archive: true }), { say: 'Archived and labelled the mail: Applications/Applied', write: true })
  assert.deepEqual(hjSay('mcp__hj__mail_file', { archive: true }), { say: 'Archived the mail', write: true })
  assert.deepEqual(hjSay('mcp__hj__mail_draft', { reply_to_message_id: 'm1', subject: 'Re: Interview' }), { say: 'Wrote a mail reply draft: Re: Interview', write: true })
  assert.deepEqual(hjSay('mcp__hj__mail_notify', { kind: 'morning' }), { say: 'Sent a mail notification: morning', write: true })
})

test('H2 words: roles resolve from an array or a map, and roleTitle is the fallback', () => {
  assert.equal(roleTitle(sampleRole.app_id), 'Example job')
  assert.equal(roleTitle('2026-12-01-acme-data-analyst-12345'), 'Acme data analyst')
  assert.equal(roleTitle(''), '')
  assert.equal(roleTitle(null), '')
  assert.deepEqual(
    hjSay('mcp__hj__posting_save', { app_id: sampleRole.app_id }, { roles: sampleRoles }),
    { say: 'Saved the advert: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(
    hjSay('mcp__hj__posting_save', { app_id: sampleRole.app_id }, { roles: { [sampleRole.app_id]: sampleRole } }),
    { say: 'Saved the advert: Example Co, Cleaning Operative', write: true },
  )
  assert.deepEqual(
    hjSay('mcp__hj__posting_save', { app_id: sampleRole.app_id }, { roles: [{ app_id: sampleRole.app_id, company: 'Example Co' }] }),
    { say: 'Saved the advert: Example job', write: true },
  )
  assert.deepEqual(hjSay('mcp__hj__posting_save', { app_id: sampleRole.app_id }), { say: 'Saved the advert: Example job', write: true })
  assert.deepEqual(hjSay('mcp__hj__posting_save', {}), { say: 'Saved the advert', write: true })
  assert.deepEqual(hjSay('mcp__hj__brief', { app_id: sampleRole.app_id }), { say: 'Read the brief', write: false })
  assert.deepEqual(hjSay('mcp__hj__mystery_tool', { anything: true }), { say: 'Mystery tool', write: false })
  assert.deepEqual(hjSay('mcp__other__foo_bar', {}), { say: 'Foo bar', write: false })
})

test('H2 words: every browser tool has words and a toolview key, and toolTools covers every hj tool', () => {
  assert.equal(offeredBrowser.length, 34, 'the HaxJobs browser tool count')
  assert.equal(toolTools().length, new Set(toolTools()).size, 'toolTools is deduped')
  const wires = new Set(toolTools())
  for (const name of offeredHj) assert.ok(wires.has(`mcp__hj__${name}`), `${name} has a toolview wire name`)
  for (const name of offeredBrowser) assert.ok(wires.has(`mcp__browser__${name}`), `${name} has a toolview wire name`)
  assert.ok(!wires.has('ask_user_question'), 'DSH draws its own ask-user row')
  const minimum = [
    'list_pages', 'new_page', 'navigate_page', 'close_page', 'select_page', 'take_snapshot', 'take_screenshot',
    'evaluate_script', 'click', 'click_at', 'fill', 'fill_form', 'type_text', 'press_key', 'hover', 'drag',
    'upload_file', 'wait_for', 'handle_dialog', 'find', 'page_text', 'batch', 'compose', 'screencast_start',
    'screencast_stop', 'get_css_styles', 'list_console_messages', 'get_console_message', 'credential_list', 'credential_request', 'list_network_requests',
    'get_network_request', 'performance_analyze_insight', 'performance_start_trace', 'performance_stop_trace',
    'emulate', 'resize_page', 'lighthouse_audit',
  ]
  for (const name of minimum) {
    assert.ok(Object.hasOwn(BROWSER_WORDS, name), `${name} has browser words`)
    assert.ok(wires.has(`mcp__browser__${name}`), `${name} is in toolTools`)
  }
  for (const name of browserTools()) {
    const out = browserSay(`mcp__browser__${name}`, {})
    assert.ok(out.say.length > 0, `${name} says something`)
    assert.equal(out.write, false, `${name} is not a search write`)
    assert.ok(!out.say.includes('\u2014'), `${name} has no em dash`)
  }
})

test('H2 words: browserSay opens a host, names the page and falls back to a bare name', () => {
  assert.deepEqual(browserSay('mcp__browser__new_page', { url: 'https://www.example-site-5.test/jobs/1' }), { say: 'Opened example-site-5.test', write: false })
  assert.deepEqual(browserSay('mcp__browser__new_page', { url: 'example-site-5.test/jobs/1' }), { say: 'Opened example-site-5.test/jobs/1', write: false })
  assert.deepEqual(browserSay('mcp__browser__new_page', {}), { say: 'Opened a new page', write: false })
  assert.deepEqual(browserSay('mcp__browser__navigate_page', { url: 'https://www.example-site-5.test/apply' }), { say: 'Went to example-site-5.test', write: false })
  assert.equal(browserSay('mcp__browser__navigate_page', { type: 'back' }).say, 'Went back')
  assert.equal(browserSay('mcp__browser__navigate_page', { type: 'forward' }).say, 'Went forward')
  assert.equal(browserSay('mcp__browser__navigate_page', { type: 'reload' }).say, 'Reloaded the page')
  assert.deepEqual(browserSay('mcp__browser__take_snapshot', { pageId: 1 }), { say: 'Read the page', write: false })
  assert.deepEqual(browserSay('mcp__browser__take_screenshot', {}), { say: 'Took a screenshot', write: false })
  assert.deepEqual(browserSay('mcp__browser__evaluate_script', {}), { say: 'Checked the page', write: false })
  assert.deepEqual(browserSay('mcp__browser__click', {}), { say: 'Clicked on the page', write: false })
  assert.deepEqual(browserSay('mcp__browser__fill', {}), { say: 'Typed into a field', write: false })
  assert.deepEqual(browserSay('mcp__browser__fill_form', { elements: [] }), { say: 'Filled the form', write: false })
  assert.deepEqual(browserSay('mcp__browser__find', { query: 'upload cv' }), { say: 'Found on the page: upload cv', write: false })
  assert.deepEqual(browserSay('mcp__browser__page_text', {}), { say: 'Read the page text', write: false })
  assert.deepEqual(browserSay('mcp__browser__compose', {}), { say: 'Typed a message', write: false })
  assert.deepEqual(browserSay('mcp__browser__batch', {}), { say: 'Did several things on the page', write: false })
  assert.deepEqual(browserSay('mcp__browser__list_pages', {}), { say: 'Listed the open pages', write: false })
  assert.deepEqual(browserSay('mcp__browser__press_key', { key: 'Enter' }), { say: 'Pressed Enter', write: false })
  assert.deepEqual(browserSay('mcp__browser__wait_for', { text: ['Ready', 'Done'] }), { say: 'Waited for text on the page: Ready', write: false })
  assert.deepEqual(browserSay('mcp__browser__handle_dialog', { action: 'dismiss' }), { say: 'Dismissed a dialog', write: false })
  assert.deepEqual(browserSay('mcp__browser__mystery_tool', {}), { say: 'Mystery tool', write: false })
})

test('H2 words: toolSay routes hj and browser names and keeps unknown tools honest', () => {
  assert.deepEqual(toolSay('mcp__hj__posting_save', { app_id: sampleRole.app_id }, { roles: sampleRoles }), {
    say: 'Saved the advert: Example Co, Cleaning Operative', write: true, kind: 'hj',
  })
  assert.deepEqual(toolSay('mcp__hj__brief', {}), { say: 'Read the brief', write: false, kind: 'hj' })
  assert.deepEqual(toolSay('mcp__browser__take_snapshot', {}), { say: 'Read the page', write: false, kind: 'browser' })
  assert.deepEqual(toolSay('ask_user_question', { questions: [] }), { say: 'Ask user question', write: false, kind: null })
  assert.deepEqual(toolSay('mcp__other__some_tool', {}), { say: 'Some tool', write: false, kind: null })
  assert.deepEqual(toolSay('mcp__hj__unknown_tool', {}), { say: 'Unknown tool', write: false, kind: 'hj' })
})

test('H2 run: toolArgs reads lazy DSH args, plain objects and legacy raw JSON without throwing', () => {
  const lazy = fakeArgs({ app_id: sampleRole.app_id, event: 'application/submitted', dry_run: false, count: 3, nested: { a: 1 }, empty: '' })
  assert.deepEqual(toolArgs({ phase: 'start', name: 'mcp__hj__timeline_add', args: lazy, argsRaw: '{"ignored":true}' }), {
    app_id: sampleRole.app_id, event: 'application/submitted', dry_run: false, count: 3, nested: { a: 1 }, empty: '',
  })
  const partial = {
    keys: () => ['path', 'value'],
    text: (key) => (key === 'path' ? 'person/contact.email' : undefined),
    value: (key) => (key === 'value' ? { x: 1 } : undefined),
  }
  assert.deepEqual(toolArgs({ phase: 'preparing', args: partial, name: 'mcp__hj__model_set' }), { path: 'person/contact.email', value: { x: 1 } })
  assert.deepEqual(toolArgs({ args: { pageId: 2, url: 'https://example.test' } }), { pageId: 2, url: 'https://example.test' })
  assert.deepEqual(
    toolArgs({ app_id: sampleRole.app_id, kind: 'interview', event: 'response/received' }),
    { app_id: sampleRole.app_id, kind: 'interview', event: 'response/received' },
    'a plain argument object with a kind is not mistaken for a settled block',
  )
  assert.deepEqual(toolArgs({ argsRaw: '{"app_id":"x","dry_run":true}' }), { app_id: 'x', dry_run: true })
  assert.deepEqual(toolArgs({ call: { name: 'mcp__hj__model_get', argsRaw: '{"path":"preference/location"}' }, content: [] }), { path: 'preference/location' })
  const resultBlock = {
    kind: 'tool-result', callId: 'c1', name: 'mcp__hj__model_get',
    call: { name: 'mcp__hj__model_get', argsRaw: '{"path":"preference/location"}' },
    args: fakeArgs({ path: 'preference/location' }), content: [], isError: false, subCalls: [],
  }
  assert.deepEqual(toolArgs(resultBlock), { path: 'preference/location' })
  assert.deepEqual(toolArgs(null), {})
  assert.deepEqual(toolArgs(undefined), {})
  assert.deepEqual(toolArgs(42), {})
  assert.deepEqual(toolArgs({ argsRaw: '{not json' }), {})
  assert.deepEqual(toolArgs({ args: { keys: () => { throw new Error('broken') } } }), {})
  const throwing = {
    keys: () => ['good', 'bad'],
    text: (key) => { if (key === 'bad') throw new Error('no'); return key === 'good' ? 'yes' : undefined },
    value: () => undefined,
  }
  assert.deepEqual(toolArgs({ args: throwing }), { good: 'yes' })
})

test('H2 run: toolArgsRaw prefers raw call text and falls back to formatted args or nothing', () => {
  const lazy = fakeArgs({ app_id: sampleRole.app_id, dry_run: true })
  assert.equal(toolArgsRaw({ kind: 'tool-result', args: lazy, call: { name: 'x', argsRaw: '{"from":"call"}' }, argsRaw: '{"from":"block"}' }), '{"from":"call"}')
  assert.equal(toolArgsRaw({ argsRaw: '{"from":"block"}', args: fakeArgs({ a: 'b' }) }), '{"from":"block"}')
  assert.equal(toolArgsRaw({ args: lazy }), JSON.stringify({ app_id: sampleRole.app_id, dry_run: true }, null, 2))
  assert.equal(toolArgsRaw({ app_id: 'x', count: 2 }), JSON.stringify({ app_id: 'x', count: 2 }, null, 2))
  assert.equal(toolArgsRaw(null), '')
  assert.equal(toolArgsRaw(undefined), '')
  assert.equal(toolArgsRaw({ args: fakeArgs({}) }), '')
  assert.equal(toolArgsRaw({ kind: 'tool-result', call: null, args: fakeArgs({}), content: [] }), '')
  assert.equal(toolArgsRaw({ argsRaw: '{bad' }), '{bad', 'raw call text is kept for the fold even while it is partial')
})

test('H2 run: toolResultText joins text blocks and toolState names all five states', () => {
  const settled = {
    kind: 'tool-result',
    content: [{ type: 'text', text: 'first line' }, { type: 'image', data: 'x' }, { kind: 'text', text: 'second line' }],
    isError: false,
  }
  assert.equal(toolResultText(settled), 'first line\nsecond line')
  assert.equal(toolResultText({ content: 'plain string' }), 'plain string')
  assert.equal(toolResultText({ content: { type: 'text', text: 'one block' } }), 'one block')
  assert.equal(toolResultText('bare string'), 'bare string')
  assert.equal(toolResultText({ result: { content: [{ type: 'text', text: 'legacy' }] } }), 'legacy')
  assert.equal(toolResultText(null), '')
  assert.equal(toolResultText({}), '')
  assert.equal(toolResultText({ content: [] }), '')
  assert.ok(!toolResultText(settled).includes('\u2014'))

  assert.equal(toolState('preparing', { phase: 'preparing', args: fakeArgs({}) }), 'preparing')
  assert.equal(toolState('preparing', null), 'preparing')
  assert.equal(toolState('start', { phase: 'start', argsRaw: '{}' }), 'running')
  assert.equal(toolState('result', settled), 'ok')
  assert.equal(toolState('result', { kind: 'tool-result', isError: true, error: { name: 'Error', code: 'E_FAIL' }, content: [] }), 'error')
  assert.equal(toolState('result', { kind: 'tool-result', isError: true, error: { name: 'Interrupted', code: 'interrupted' }, content: [] }), 'stopped')
  assert.equal(toolState(undefined, { phase: 'preparing' }), 'preparing')
  assert.equal(toolState(undefined, { phase: 'start', argsRaw: '{}' }), 'running')
  assert.equal(toolState(undefined, { kind: 'tool-result', isError: false, content: [] }), 'ok')
  assert.equal(toolState(undefined, { kind: 'tool-result', isError: true, error: { name: 'Error', code: 'E_FAIL' }, content: [] }), 'error')
  assert.equal(toolState(undefined, { kind: 'tool-result', isError: true, error: { name: 'Interrupted', code: 'interrupted' }, content: [] }), 'stopped')
  assert.equal(toolState('result', { isError: true, error: { code: 'INTERRUPTED' } }), 'stopped', 'the code check tolerates case')
})

test('H2 run: receiptLines folds repeated lines, resolves roles and keeps app_id only when it is a string', () => {
  const writes = [
    { tool: 'timeline_add', args: { app_id: sampleRole.app_id, event: 'application/submitted' } },
    { tool: 'timeline_add', args: { app_id: sampleRole.app_id, event: 'application/submitted' } },
    { tool: 'model_set', args: { path: 'preference/location' } },
    { tool: 'posting_save', args: { app_id: sampleRole.app_id } },
    { tool: 'posting_save', args: { app_id: sampleRole.app_id } },
    { tool: 'posting_save', args: { app_id: 17 } },
    { tool: 'posting_save', args: {} },
    { tool: 'foryou_tell', args: { text: 'Referees needed', app_id: sampleRole.app_id } },
  ]
  assert.deepEqual(receiptLines(writes, { roles: sampleRoles }), [
    { say: 'Wrote to your timeline: sent: Example Co, Cleaning Operative', app_id: sampleRole.app_id },
    { say: 'Changed your record: location', app_id: null },
    { say: 'Saved the advert: Example Co, Cleaning Operative', app_id: sampleRole.app_id },
    { say: 'Saved the advert', app_id: null },
    { say: 'Added a note to Needs you: Referees needed', app_id: sampleRole.app_id },
  ])
  assert.deepEqual(receiptLines([{ tool: 'brief', args: {} }, { tool: 'brief', args: {} }]), [{ say: 'Read the brief', app_id: null }])
  assert.deepEqual(receiptLines(null), [])
  assert.deepEqual(receiptLines([null, { args: {} }, { tool: 7 }]), [])
  assert.deepEqual(
    receiptLines([{ tool: 'posting_save', args: { app_id: sampleRole.app_id } }], { roles: { [sampleRole.app_id]: sampleRole } }),
    [{ say: 'Saved the advert: Example Co, Cleaning Operative', app_id: sampleRole.app_id }],
  )
})

test('H2 run: waitingQuestions keeps open and continued calls, marks one-question continued calls for For you, and skips settled or malformed', () => {
  const view = {
    active: [
      { callId: 'open-1', state: 'open', questions: [{ id: 'q', question: 'Is this right?' }] },
      { callId: 'cont-1', state: 'continued', questions: [{ id: 'q', question: '  Who are your\nreferees?  ' }] },
      { callId: 'multi-1', state: 'continued', questions: [{ id: 'a', question: 'First' }, { id: 'b', question: 'Second' }] },
      { callId: 'mixed-1', state: 'continued', questions: [null, { id: 'bad', question: '   ' }, { id: 'ok', question: 'One valid question' }] },
      { callId: 'settled-state', state: 'settled', questions: [{ id: 'q', question: 'Already done' }] },
      { callId: 'settled-list', state: 'open', questions: [{ id: 'q', question: 'Answered elsewhere' }] },
      { callId: '', state: 'open', questions: [{ id: 'q', question: 'No call id' }] },
      { callId: 'no-questions', state: 'open', questions: [] },
      { callId: 'not-questions', state: 'open', questions: 'no' },
      null,
      'string',
      { callId: 'text-field', state: 'open', questions: [{ text: 'Question from text' }] },
    ],
    settled: [{ callId: 'settled-list', answers: [] }, null],
  }
  assert.deepEqual(waitingQuestions(view), [
    { callId: 'open-1', state: 'open', text: 'Is this right?', count: 1, forYou: false },
    { callId: 'cont-1', state: 'continued', text: 'Who are your referees?', count: 1, forYou: true },
    { callId: 'multi-1', state: 'continued', text: 'First / Second', count: 2, forYou: false },
    { callId: 'mixed-1', state: 'continued', text: 'One valid question', count: 1, forYou: true },
    { callId: 'text-field', state: 'open', text: 'Question from text', count: 1, forYou: false },
  ])
  assert.deepEqual(waitingQuestions({
    questions: { active: [{ callId: 'c', state: 'continued', questions: [{ id: 'q', question: 'Nested' }] }], settled: [] },
  }), [{ callId: 'c', state: 'continued', text: 'Nested', count: 1, forYou: true }])
  assert.deepEqual(waitingQuestions(null), [])
  assert.deepEqual(waitingQuestions(undefined), [])
  assert.deepEqual(waitingQuestions({}), [])
  assert.deepEqual(waitingQuestions({ active: 'nope' }), [])
  assert.deepEqual(waitingQuestions({ questions: { active: null, settled: 'no' } }), [])
  assert.deepEqual(waitingQuestions({ active: [{ callId: 'x', state: 'open', questions: [{ question: 'ok' }] }], settled: 'not-array' }), [
    { callId: 'x', state: 'open', text: 'ok', count: 1, forYou: false },
  ])
})

test('H2 run: runHeaderModel hides the lead talk, shows runs and links a job only for a role item', () => {
  const idle = runHeaderModel({ task: null, summary: { title: 'What should Hax do next?' }, status: {}, role: null })
  assert.deepEqual(idle, {
    show: false, name: 'What should Hax do next?', state: 'done', statusLabel: 'Done', tone: 'done', job: null, canStop: false,
  })
  const emptyTask = runHeaderModel({ task: { item: null, steps: [] }, summary: { title: 'Talk with Hax' }, status: {} })
  assert.equal(emptyTask.show, false)
  assert.equal(emptyTask.name, 'Talk with Hax')

  const doneRun = runHeaderModel({
    task: { label: 'Applying to Example Co', item: sampleRole.app_id, steps: [] },
    summary: { title: 'ignored' },
    status: { running: false },
    role: sampleRole,
  })
  assert.deepEqual(doneRun, {
    show: true, name: 'Applying to Example Co', state: 'done', statusLabel: 'Done', tone: 'done',
    job: { app_id: sampleRole.app_id, label: 'Example Co, Cleaning Operative' }, canStop: false,
  })
  const stepped = runHeaderModel({ task: { title: 'Morning', steps: [{ text: 'Read mail', status: 'completed' }] }, status: {} })
  assert.equal(stepped.show, true)
  assert.equal(stepped.name, 'Morning')
  assert.equal(stepped.job, null)
  assert.equal(stepped.state, 'done')

  const running = runHeaderModel({ task: null, summary: { title: 'Watch run' }, status: { running: true } })
  assert.equal(running.show, true)
  assert.equal(running.state, 'running')
  assert.equal(running.statusLabel, 'Running')
  assert.equal(running.tone, 'running')
  assert.equal(running.canStop, true)

  const waiting = runHeaderModel({ task: { label: 'Waiting run', item: sampleRole.app_id }, status: { pendingInteraction: true }, role: sampleRole })
  assert.equal(waiting.show, true)
  assert.equal(waiting.state, 'waiting')
  assert.equal(waiting.statusLabel, 'Waiting on you')
  assert.equal(waiting.tone, 'waiting')
  assert.equal(waiting.canStop, false)

  const stopped = runHeaderModel({ task: { label: 'Stopped run', ended: { reason: 'error' } }, summary: { title: 'ignored' }, status: {} })
  assert.equal(stopped.show, true)
  assert.equal(stopped.state, 'stopped')
  assert.equal(stopped.statusLabel, 'Stopped')
  assert.equal(stopped.tone, 'stopped')
  assert.equal(stopped.canStop, false)
  const failed = runHeaderModel({ task: { item: sampleRole.app_id }, status: { completionFailed: true } })
  assert.equal(failed.state, 'stopped')
  assert.equal(failed.show, true)
  assert.equal(failed.canStop, false)

  const noRole = runHeaderModel({ task: { item: sampleRole.app_id, label: 'Run' }, status: {} })
  assert.deepEqual(noRole.job, { app_id: sampleRole.app_id, label: 'Example job' })
  const wrongRole = runHeaderModel({
    task: { item: sampleRole.app_id, label: 'Run' },
    status: {},
    role: { app_id: '2026-01-01-other-job', company: 'Other', role: 'Job' },
  })
  assert.deepEqual(wrongRole.job, { app_id: sampleRole.app_id, label: 'Example job' })
  assert.equal(runHeaderModel({ task: { item: sampleRole.app_id }, status: {}, role: { [sampleRole.app_id]: sampleRole } }).job.label, 'Example Co, Cleaning Operative')
  assert.equal(runHeaderModel({ task: { item: sampleRole.app_id }, status: {}, role: [sampleRole] }).job.label, 'Example Co, Cleaning Operative')

  const contact = runHeaderModel({ task: { label: 'Email Jane', item: 'contact:jane-doe', steps: [] }, status: {}, role: sampleRole })
  assert.equal(contact.show, true)
  assert.equal(contact.job, null)
  assert.equal(contact.canStop, false)

  const blank = runHeaderModel()
  assert.deepEqual(blank, {
    show: false, name: 'Untitled', state: 'done', statusLabel: 'Done', tone: 'done', job: null, canStop: false,
  })
})

test('H2 words: no generated say string carries an em dash', () => {
  for (const name of hjTools()) {
    const out = hjSay(`mcp__hj__${name}`, { app_id: sampleRole.app_id, text: 'a plain update', event: 'response/received', kind: 'interview', name: 'prepare_interview', path: 'preference/location' }, { roles: sampleRoles })
    assert.ok(!out.say.includes('\u2014'), `${name} keeps clear of em dashes`)
  }
  for (const name of browserTools()) {
    const out = browserSay(`mcp__browser__${name}`, { url: 'https://www.example-site-5.test/jobs', query: 'apply', key: 'Enter', text: ['Ready'] })
    assert.ok(!out.say.includes('\u2014'), `${name} keeps clear of em dashes`)
  }
})


test('037 receipt: each turn shows only its own writes; an earlier application turn is not replayed under a later chat turn', () => {
  const turns = {
    1: [{ tool: 'fill_record', args: { app_id: '2026-12-18-example-job-31', title: 'Form' } }, { tool: 'timeline_add', args: { app_id: '2026-12-18-example-job-31', event: 'application/submitted' } }],
    2: [],
  }
  assert.deepEqual(receiptTurnWrites(turns, { turn: 2 }), [], 'a new chat turn with no writes shows no earlier changes')
  assert.deepEqual(receiptTurnWrites(turns, { turn: 1 }).map((w) => w.tool), ['fill_record', 'timeline_add'], 'the earlier turn keeps its own writes')
  assert.deepEqual(receiptTurnWrites(turns, 2), [], 'a bare turn number works too')
  assert.deepEqual(receiptTurnWrites(null, { turn: 1 }), [])
  assert.deepEqual(receiptTurnWrites({ 1: 'not-a-list' }, { turn: 1 }), [])
})
