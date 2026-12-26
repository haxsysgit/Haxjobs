// node --test harness/dsh/hax/hax-activity/test/
// Masking and input shortening for hax-activity (HaxJobs Plan 007, slice 2).
// These tests are written before the plugin, so they pin the contract the log must keep.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mask, shortInput, MAX_INPUT } from '../index.js'

test('mask: email addresses never reach the log', () => {
  assert.equal(mask('write to writer@example.test today'), 'write to <email> today')
  assert.equal(mask('a@b.io and c.d@e-f.org'), '<email> and <email>')
})

test('mask: phone-like numbers are replaced', () => {
  assert.equal(mask('call 07700 900123 now'), 'call <number> now')
  assert.equal(mask('ring +44 7700 900123'), 'ring <number>')
  assert.equal(mask('ring +447700900123'), 'ring <number>')
})

test('mask: keys and tokens are replaced', () => {
  assert.equal(mask('sk-abc123def456ghi789'), '<key>')
  assert.equal(mask('export GITHUB=ghp_abcdefghijklmnopqrstuvwxyz0123'), 'export GITHUB=<key>')
  assert.equal(mask('token: abcdef'), '<secret>')
  assert.equal(mask('password=hunter2'), '<secret>')
  assert.equal(mask('Authorization: Bearer abcdef123456'), 'Authorization: <secret>')
  // 32 or more letters and digits in a row looks like a key.
  assert.equal(mask('abcdef0123456789abcdef0123456789'), '<key>')
  assert.equal(mask('AKIAIOSFODNN7EXAMPLE'), '<key>')
})

test('mask: ordinary campaign text is left readable', () => {
  for (const text of [
    'node harness/dsh/hax/snapshot.mjs',
    'node campaign/bin/lint.mjs campaign/applications/2026-11-04-ashby-x/answers.md',
    'git diff harness/dsh/hax',
    'node hj/bin/hj.mjs ledger status',
    'Select-String -Path logs/policy/2026-11-04.jsonl -Pattern package-install',
  ]) assert.equal(mask(text), text)
})

test('mask: several secrets in one line are all replaced', () => {
  const out = mask('mail a@b.co, key sk-abcdefgh1234 and 0123456789')
  assert.equal(out, 'mail <email>, key <key> and <number>')
  assert.doesNotMatch(out, /a@b\.co|sk-abcdefgh|0123456789/)
})

test('shortInput: picks the field a person would read first', () => {
  assert.equal(shortInput({ command: 'git status --short' }), 'git status --short')
  assert.equal(shortInput({ url: 'https://jobs.ashbyhq.com/exampleco23/a', other: 'x' }), 'https://jobs.ashbyhq.com/exampleco23/a')
  assert.equal(shortInput({ file_path: 'AGENTS.md', content: 'long body' }), 'AGENTS.md')
})

test('shortInput: falls back to compact JSON and never leaks nothing', () => {
  assert.equal(shortInput({ question: 'Which track?', id: 'q1' }), '{"question":"Which track?","id":"q1"}')
  assert.equal(shortInput({}), '')
  assert.equal(shortInput(undefined), '')
})

test('shortInput: masks before shortening and stays within the limit', () => {
  const many = Array.from({ length: 40 }, () => 'name@example.com').join(' ')
  const out = shortInput({ command: many })
  assert.ok(out.length <= MAX_INPUT, `length ${out.length}`)
  assert.doesNotMatch(out, /@/)
})

test('shortInput: one call is one line of text', () => {
  assert.equal(shortInput({ command: 'line one\nline two\r\n\tline three' }), 'line one line two line three')
})

test('shortInput: a key at the start cannot be split by the cut', () => {
  const out = shortInput({ command: `sk-abcdefghijklmnop ${'x'.repeat(200)}` })
  assert.doesNotMatch(out, /sk-abcdefghijklmnop/)
  assert.ok(out.length <= MAX_INPUT)
})
