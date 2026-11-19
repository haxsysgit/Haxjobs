// 2026-11-19, after the hang: every command the extension runs has a time limit, sized to the waits the command
// is asked for, so a stuck command answers with the reason instead of holding the browser and every later call.
// A fake browser whose chosen CDP method never answers; no Chrome needed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCore, commandLimit, dayTitle, HUMAN_INPUT } from '../extension/core.js'

function stuckBrowser(stuckMethod) {
  const title = dayTitle(new Date())
  return {
    listGroups: async () => [{ groupId: 1, title }],
    listTabs: async () => [{ tabId: 5, groupId: 1, url: 'https://example.com/', title: 'Example', active: true }],
    attach: async () => {},
    detach: async () => {},
    send: (tabId, method, params) => (method === stuckMethod || `${method} ${params?.type}` === stuckMethod ? new Promise(() => {}) : Promise.resolve({ result: { value: 'visible' } })),
  }
}

test('a stuck command answers at its limit with the reason, and the next command runs', async () => {
  const core = createCore({ browser: stuckBrowser('Input.dispatchKeyEvent'), commandLimitMs: 300 })
  const t0 = Date.now()
  await assert.rejects(core.pressKey(5, 'Tab'), /pressKey did not finish within 1 second.*take a new snapshot/s)
  assert.ok(Date.now() - t0 < 3000, 'answered at the limit, not when the page got round to it')
  assert.deepEqual(await core.pages(), [{ pageId: 5, url: 'https://example.com/', title: 'Example', selected: true }])
})

test('the limit grows with the waits a command is asked for', () => {
  const base = 60000
  assert.equal(commandLimit('click', [5, 'ref'], { baseMs: base }), base)
  assert.equal(commandLimit('waitFor', [5, ['Thanks'], { timeout: 20000 }], { baseMs: base }), base + 20000)
  assert.equal(commandLimit('waitFor', [5, ['Thanks']], { baseMs: base }), base + 10000, 'waitFor\'s own default')
  assert.equal(commandLimit('newPage', [{ url: 'https://x', timeout: 40000 }], { baseMs: base }), base + 40000)
  assert.equal(commandLimit('newPage', [{ url: 'https://x' }], { baseMs: base }), base + 15000, 'the load wait\'s own default')
  assert.equal(commandLimit('navigate', [5, { url: 'https://x', timeout: 30000 }], { baseMs: base }), base + 30000)
  // Human mode waits for the window to be seen, and types at a person's pace, so a long answer gets its time.
  const t = HUMAN_INPUT.typing
  const perChar = t.gap_ms[1] + t.hold_ms[1] + t.pause_ms[1] + 100
  assert.equal(commandLimit('typeText', [5, 'x'.repeat(500), undefined, { human: true }], { baseMs: base }), base + HUMAN_INPUT.visible_wait_ms + 500 * perChar)
  assert.equal(commandLimit('typeText', [5, 'x'.repeat(500)], { baseMs: base }), base + 500 * 20, 'plain typing: key by key, no pauses')
  assert.equal(commandLimit('click', [5, 'ref', { human: true }], { baseMs: base }), base + HUMAN_INPUT.visible_wait_ms)
})
