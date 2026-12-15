import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { threadItems } from '../hj-shell/app/thread.js'
import { continueLine, indentAt, outdentAt } from '../hj-shell/app/composer.js'

const itemsOf = (nodes, extra = {}) => threadItems({ order: nodes.map((n, i) => 'n' + i), node: (key) => nodes[Number(key.slice(1))], ...extra })

test('the built app ships the plain composer and the official model seat', () => {
  const bundle = readFileSync(new URL('../hj-shell/client.js', import.meta.url), 'utf8')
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

test('a turn of several tools folds into one meaningful line, with repeats counted and the rest summed', () => {
  const items = itemsOf([
    { kind: 'tool-result', data: { turn: 1, name: 'run_code', content: [{ type: 'text', text: 'ok' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'mcp__hj__model_get', content: [{ type: 'text', text: 'ok' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'mcp__hj__model_find', content: [{ type: 'text', text: 'ok' }] } },
  ])
  assert.equal(items.length, 1)
  assert.equal(items[0].kind, 'action')
  assert.equal(items[0].text, 'Ran a check, read your record +1')
  assert.equal(items[0].body.rows.length, 3)
  assert.equal(items[0].body.rows[0].title, 'Ran a check')
  assert.ok(!/Did \d+ things/.test(items[0].text))

  const repeated = itemsOf([
    { kind: 'tool-result', data: { turn: 1, name: 'bash', content: [{ type: 'text', text: 'ok' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'bash', content: [{ type: 'text', text: 'ok' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'read', content: [{ type: 'text', text: 'ok' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'mcp__hj__model_get', content: [{ type: 'text', text: 'ok' }] } },
  ])
  assert.equal(repeated.length, 1)
  assert.equal(repeated[0].text, 'Ran a command ×2, read a file +1')
})

test('plan tools stay out of the tool groups and never leave an empty one', () => {
  const hiddenOnly = itemsOf([
    { kind: 'tool-call', data: { turn: 1, root: { name: 'update_plan', phase: 'start', argsRaw: '{}' } } },
    { kind: 'tool-result', data: { turn: 1, name: 'todo_write', content: [{ type: 'text', text: '{"ok":true}' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'wrap_up', content: [{ type: 'text', text: 'Turn closed' }] } },
  ])
  assert.deepEqual(hiddenOnly, [])

  const mixed = itemsOf([
    { kind: 'tool-call', data: { turn: 1, root: { name: 'update_plan', phase: 'start', argsRaw: '{}' } } },
    { kind: 'tool-result', data: { turn: 1, name: 'read', content: [{ type: 'text', text: 'the whole result' }] } },
    { kind: 'tool-result', data: { turn: 1, name: 'todo_write', content: [{ type: 'text', text: '[]' }] } },
    { kind: 'tool-call', data: { turn: 1, root: { name: 'wrap_up', phase: 'start', argsRaw: '{}' } } },
  ])
  assert.equal(mixed.length, 1)
  assert.equal(mixed[0].kind, 'action')
  assert.equal(mixed[0].text, 'Read a file')
  assert.equal(mixed[0].body.rows.length, 1)
  assert.equal(mixed[0].body.rows[0].detail, 'the whole result')
})

test('a tool result detail is readable text, never raw JSON or a stack trace', () => {
  const rowFor = (content, extra = {}) => {
    const items = itemsOf([{ kind: 'tool-result', data: { turn: 1, name: 'read', content: [{ type: 'text', text: content }], ...extra } }])
    return items[0].body.rows[0]
  }
  assert.equal(rowFor('the whole result').detail, 'the whole result')
  assert.equal(rowFor('[INFO] the watch ran').detail, '[INFO] the watch ran')
  assert.equal(rowFor('{"ok":true,"error":null,"warnings":[]}').detail, '')
  assert.equal(rowFor('{}').detail, '')
  assert.equal(rowFor('{"ok":true,"items":[1,2').detail, '')

  const counted = rowFor('{"ok":true,"count":3}')
  assert.equal(counted.detail, '3 items')
  assert.ok(!/[{}]/.test(counted.detail))
  assert.equal(rowFor('{"ok":true,"items":["a","b"]}').detail, '2 items')

  assert.equal(rowFor('{"ok":false,"error":"the model could not be read"}').detail, 'Failed: the model could not be read')

  const stack = rowFor("ToolCallError: read failed: ENOENT: no such file\n    at readFile (/home/a/node_modules/x/index.js:12:3)\n    at run (/home/a/app.mjs:4:1)")
  assert.equal(stack.detail, 'read failed: ENOENT: no such file')
  assert.ok(!/\n/.test(stack.detail) && !stack.detail.includes('ToolCallError') && !stack.detail.includes('/home/'))

  const failed = rowFor('permission denied', { isError: true })
  assert.equal(failed.sub, 'Failed')
  assert.equal(failed.detail, 'Failed: permission denied')

  const fenced = rowFor('```\nToolCallError: the gates could not be read\n    at /home/a/x.mjs:1:1\n```')
  assert.equal(fenced.detail, 'Failed: the gates could not be read')
})
