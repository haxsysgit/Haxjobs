import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { threadItems } from '../haxjobs-shell/app/thread.js'
import { continueLine, indentAt, outdentAt } from '../haxjobs-shell/app/composer.js'

const itemsOf = (nodes, extra = {}) => threadItems({ order: nodes.map((n, i) => 'n' + i), node: (key) => nodes[Number(key.slice(1))], ...extra })

test('the built app ships the plain composer and the official model seat', () => {
  const bundle = readFileSync(new URL('../haxjobs-shell/client.js', import.meta.url), 'utf8')
  assert.match(bundle, /hx-composer-simple/)
  assert.match(bundle, /conversation\.input\.model/)
  assert.match(bundle, /hx-copy/)
})

test('Shift+Enter continues a numbered list and a bullet list', () => {
  assert.deepEqual(continueLine('1. first', 8), { text: '1. first\n2. ', caret: 12, inserted: 'next-number' })
  assert.deepEqual(continueLine('- first', 7), { text: '- first\n- ', caret: 10, inserted: 'next-bullet' })
  assert.equal(continueLine('plain', 5).text, 'plain\n')
})

test('Shift+Enter leaves an empty list item instead of adding another', () => {
  assert.deepEqual(continueLine('1. ', 3), { text: '', caret: 0, inserted: '' })
  assert.deepEqual(continueLine('- ', 2), { text: '', caret: 0, inserted: '' })
})

test('Tab indents and Shift+Tab outdents', () => {
  assert.deepEqual(indentAt('a', 0, 1), { text: '  a', start: 2, end: 3 })
  assert.deepEqual(outdentAt('  a', 3), { text: 'a', caret: 1 })
})

test('assistant text keeps every block and the whole reply', () => {
  const long = 'A complete answer. '.repeat(80).trim()
  const items = itemsOf([{ kind: 'assistant', data: { turn: 1, blocks: [{ kind: 'text', text: long }] } }])
  assert.equal(items[0].kind, 'say')
  assert.equal(items[0].text, long)
  assert.equal(items[0].copyText, long)
})

test('a user message carries its own copy text, however long', () => {
  const long = 'Please apply to this one. '.repeat(30).trim()
  const items = itemsOf([{ kind: 'user', data: { turn: 1, content: [{ type: 'text', text: long }] } }])
  assert.equal(items[0].kind, 'you')
  assert.equal(items[0].text, long)
  assert.equal(items[0].copyText, long)
})

test('assistant blocks may sit on the node itself', () => {
  const items = itemsOf([{ kind: 'assistant', turn: 1, blocks: [{ kind: 'text', text: 'On the node.' }] }])
  assert.equal(items[0].text, 'On the node.')
})

test('ordinary code stays in the Markdown; only an app fence becomes a view', () => {
  const text = 'Before\n\u0060\u0060\u0060js\nconst x = 1\n\u0060\u0060\u0060\nAfter'
  const items = itemsOf([{ kind: 'assistant', data: { turn: 1, blocks: [{ kind: 'text', text }] } }])
  assert.equal(items.length, 1)
  assert.equal(items[0].kind, 'say')
  assert.match(items[0].text, /const x = 1/)
})

test('a choice fence is still a view', () => {
  const text = 'Pick one\n\u0060\u0060\u0060choice\nWhich path?\n- Yes\n- No\n\u0060\u0060\u0060'
  const items = itemsOf([{ kind: 'assistant', data: { turn: 1, blocks: [{ kind: 'text', text }] } }])
  assert.ok(items.some((i) => i.kind === 'view' && i.lang === 'choice'))
})

test('a tool result keeps its full detail and does not hide the row', () => {
  const items = itemsOf([{ kind: 'tool-result', data: { turn: 1, name: 'read', content: [{ type: 'text', text: 'the whole result' }] } }])
  assert.equal(items[0].kind, 'action')
  assert.equal(items[0].body.rows[0].sub, 'Done')
  assert.equal(items[0].body.rows[0].detail, 'the whole result')
})

test('a turn error is a first-class item', () => {
  const items = itemsOf([{ kind: 'turn-error', data: { turn: 1, message: 'The provider stopped.' } }])
  assert.deepEqual(items.map((i) => i.kind), ['error'])
  assert.equal(items[0].text, 'The provider stopped.')
})
