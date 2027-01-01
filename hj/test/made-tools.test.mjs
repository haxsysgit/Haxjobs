// Plan 053b A3 and Plan 055 slice 6: the made-tool frame, box and bridge, plus Creator Hax's tool shape.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { paths } from '../lib/root.mjs'
import { checkExtension, applyExtension, turnOffExtension } from '../lib/creator-extension.mjs'
import { checkTool, applyTool, listMadeTools, callMadeTool, turnOffTool, toolDir } from '../lib/made-tools.mjs'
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

test('a made tool survives an app update, switches off when it fails its check, and can be repaired without moving it', async () => {
  const root = fixture()
  const previous = process.env.HAXJOBS_VERSION
  try {
    process.env.HAXJOBS_VERSION = '16'
    applyTool(root, { tool: draft })
    const dir = toolDir(root, 'word-count')
    const source = readFileSync(join(dir, 'tool.mjs'), 'utf8')
    const manifest = readFileSync(join(dir, 'manifest.json'), 'utf8')
    const first = await callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'one two' } })
    assert.equal(first.ok, true)
    assert.deepEqual(first.value, { count: 2, notes: 'one two three' })
    assert.equal(listMadeTools(root)[0].activation.app, '16')

    // A new app version rechecks the tool in place and keeps its files.
    process.env.HAXJOBS_VERSION = '17'
    const second = await callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'one two' } })
    assert.equal(second.ok, true)
    assert.equal(listMadeTools(root)[0].activation.app, '17')
    assert.equal(listMadeTools(root)[0].state, 'in_use')
    assert.equal(readFileSync(join(dir, 'tool.mjs'), 'utf8'), source, 'the tool source is not moved or overwritten')
    assert.equal(readFileSync(join(dir, 'manifest.json'), 'utf8'), manifest, 'the manifest is not changed')

    // A failed recheck after an update switches the tool off, keeps its files, and refuses calls.
    writeFileSync(join(dir, 'tool.mjs'), "export const tools = {\n  count: async () => { throw new Error('broken after update') }\n}\n")
    process.env.HAXJOBS_VERSION = '18'
    await assert.rejects(() => callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'one two' } }), /failed its check under this app version and was switched off/)
    const off = listMadeTools(root)[0]
    assert.equal(off.state, 'off')
    assert.equal(off.activation.state, 'off')
    assert.match(off.activation.reason, /failed its check|broken after update|tool/i)
    assert.equal(existsSync(join(dir, 'tool.mjs')), true, 'the tool stays in its own folder while switched off')
    await assert.rejects(() => callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'one two' } }), /switched off/)

    // Creator Hax repairs it with a fresh tested revision; the old one stays aside and the tool works again.
    process.env.HAXJOBS_VERSION = '19'
    const repaired = applyTool(root, { tool: draft })
    assert.equal(repaired.tool.id, 'word-count')
    const repairedAgain = await callMadeTool(root, { id: 'word-count', tool: 'count', input: { value: 'one two' } })
    assert.equal(repairedAgain.ok, true)
    const on = listMadeTools(root)[0]
    assert.equal(on.state, 'in_use')
    assert.equal(on.activation.app, '19')
    assert.equal(readdirSync(join(root, 'tools-off')).length, 1, 'the failed revision is kept aside')
    assert.equal(existsSync(join(root, 'tools-off', readdirSync(join(root, 'tools-off'))[0], 'word-count', 'tool.mjs')), true)
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_VERSION
    else process.env.HAXJOBS_VERSION = previous
  }
})
