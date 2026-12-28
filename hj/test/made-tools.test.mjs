// Plan 053b A3 and Plan 055 slice 6: the made-tool frame, box and bridge, plus Creator Hax's tool shape.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { paths } from '../lib/root.mjs'
import { checkExtension, applyExtension, turnOffExtension } from '../lib/creator-extension.mjs'
import { checkTool, applyTool, listMadeTools, callMadeTool, turnOffTool } from '../lib/made-tools.mjs'
import { openRouter } from '../lib/agentjobs.mjs'
import { creatorWork } from '../lib/creator-mode.mjs'
import { toolRefusal, toolKind, CREATOR_PRESET } from '../lib/roles.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hax-made-tool-'))
  made.push(root); writePerson(root)
  mkdirSync(join(root, 'campaign', 'notes'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'notes', 'public.md'), 'one two three\n')
  return root
}
const draft = {
  id: 'word-count', name: 'Word count', purpose: 'Counts words in a note.',
  reads: ['campaign/notes/public.md'], contacts: [],
  tools: [{ name: 'count', description: 'Count words in a value.', inputSchema: { type: 'object', properties: { value: { type: 'string' } }, required: ['value'], additionalProperties: false } }],
  source: [
    "export const tools = {",
    "  count: async (input, context) => ({ count: String(input.value).trim().split(/\\s+/).filter(Boolean).length, notes: context.read('campaign/notes/public.md').trim() })",
    "}",
  ],
  test: [
    "export async function run({ tools, context }) {",
    "  const out = await tools.count({ value: 'one two' }, context)",
    "  if (out.count !== 2) throw new Error('wrong count')",
    "  if (!out.notes.includes('three')) throw new Error('bad read')",
    "}",
  ],
}
const jobInput = (shape, over = {}) => ({
  need: 'Let me count words in a note.', why: 'The person asked for it.', shape,
  evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
  acceptance: ['The offered tool answers with a word count.'], ...over,
})

test('a made tool is checked and run in its own box, sees only its declared read, and turns off safely', async () => {
  const root = fixture()
  const checked = checkTool(root, { tool: draft })
  assert.equal(checked.ok, true)
  assert.equal(checked.tool.id, 'word-count')
  const applied = applyTool(root, { tool: draft })
  assert.equal(applied.tool.id, 'word-count')
  const listed = listMadeTools(root)
  assert.equal(listed.length, 1)
  assert.equal(listed[0].state, 'in_use')
  assert.equal(listed[0].frame, 1)
  const called = await callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'hello there' } })
  assert.equal(called.ok, true)
  assert.deepEqual(called.value, { count: 2, notes: 'one two three' })
  const off = turnOffExtension(root, 'tool', { tool: draft })
  assert.equal(off.target.id, 'word-count')
  assert.equal(listMadeTools(root).length, 0)
  assert.throws(() => turnOffTool(root, 'word-count'), /no made tool/)
})

test('a made tool cannot read a file it did not declare or use the network, and a bad schema is refused', async () => {
  const root = fixture()
  const badRead = { ...draft, id: 'bad-read', source: [
    "import { readFileSync } from 'node:fs'",
    "export const tools = {",
    "  count: async () => ({ value: readFileSync('campaign/notes/private.md', 'utf8') })",
    "}",
  ], test: ["export async function run() {}"] }
  writeFileSync(join(root, 'campaign', 'notes', 'private.md'), 'not declared\n')
  const applied = applyTool(root, { tool: badRead })
  assert.equal(applied.tool.id, 'bad-read')
  await assert.rejects(() => callMadeTool(root, { id: 'bad-read', tool: 'count', input: {} }), /refused the call|no such file|not declared/i)
  const badNetwork = { ...draft, id: 'bad-net', source: [
    "export const tools = {",
    "  count: async () => { const r = await fetch('http://example.test/'); return { value: await r.text() } }",
    "}",
  ], test: ["export async function run() {}"] }
  applyTool(root, { tool: badNetwork })
  await assert.rejects(() => callMadeTool(root, { id: 'bad-net', tool: 'count', input: {} }), /refused the call/i)
  assert.throws(() => checkTool(root, { tool: { ...draft, tools: [{ name: 'count', description: 'Bad schema', inputSchema: { type: 'object', patternProperties: {} } }] } }), /readable subset|plain shape/)
})

test('the bridge is Hax only and an active made tool becomes a tool option only through Creator Hax', async () => {
  const root = fixture()
  assert.equal(toolKind('made_list'), 'read')
  assert.equal(toolKind('made_tool'), 'hax')
  assert.equal(toolRefusal(root, { agent: 'hax', tool: 'made_tool', args: {} }), null)
  assert.equal(toolRefusal(root, { agent: CREATOR_PRESET, tool: 'made_tool', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(root, { agent: 'hax', tool: 'made_list', args: {} }), null)
  const appHome = mkdtempSync(join(tmpdir(), 'hax-made-home-')); made.push(appHome)
  const previousHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = appHome
  try {
  const router = openRouter({ appHome })
  const h = { actor: 'hax', person: 'test' }, c = { actor: 'creator-hax', person: 'test' }
  const job = router.submit(h, jobInput('tool'))
  router.accept(c, job.id); router.startBuilding(c, job.id)
  const worked = creatorWork(root, 'test', { action: 'finish', id: job.id, result: { card: { noticed: 'You count words.', change: 'Count words for this note.', reads: ['your note'], contacts: 'Nobody', checked: 'Checked in a box.' }, tests: [{ name: 'The tool test passes', ok: true }], revision: 'r1', tool: draft } })
  assert.equal(worked.status ?? worked.job?.status ?? router.read(h, job.id).status, 'tested')
  const after = router.read(h, job.id)
  assert.equal(after.result.tool.id, 'word-count')
  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  applyExtension(root, 'tool', { tool: after.result.tool })
  assert.equal(listMadeTools(root)[0].state, 'in_use')
  } finally { if (previousHome === undefined) delete process.env.HAXJOBS_HOME; else process.env.HAXJOBS_HOME = previousHome }
})
