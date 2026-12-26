// Plan 053b slice 3: what each tool takes must reach Hax. DSH shows a tool as `unknown` when its shape holds one check DSH cannot read.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

import { misfits, plainShape, unreadable } from '../lib/tool-shapes.mjs'
import { DUTY_TYPE_GUIDE } from '../lib/assess/facts.mjs'
import * as browser from '../../harness/browser/lib/tools.mjs'
import { writePerson } from './helpers.mjs'

const SERVER = fileURLToPath(new URL('../bin/hj-mcp.mjs', import.meta.url))
const listed = () => {
  const input = [{ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { id: 2, method: 'tools/list' }].map((m) => JSON.stringify({ jsonrpc: '2.0', ...m })).join('\n') + '\n'
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', maxBuffer: 1e8 })
  return r.stdout.trim().split('\n').map((l) => JSON.parse(l)).find((m) => m.id === 2).result.tools
}
const TOOLS = listed()
const shape = (name) => TOOLS.find((t) => t.name === name).inputSchema

test('every hj tool, and every tool of the HaxJobs browser, has a shape DSH can show', () => {
  assert.deepEqual(TOOLS.flatMap((t) => unreadable(t.inputSchema, t.name)), [])
  const lists = Object.values(browser).filter((v) => Array.isArray(v) && v[0]?.inputSchema)
  assert.ok(lists.length)
  assert.deepEqual(lists.flat().flatMap((t) => unreadable(t.inputSchema, t.name)), [])
})

test('a check DSH cannot read is said in words, and one of several kinds becomes a choice', () => {
  const was = { type: 'object', required: ['n'], properties: {
    n: { type: 'number', minimum: 0, maximum: 1, description: 'How likely' },
    two: { type: 'array', minItems: 1, maxItems: 2, items: { type: 'string', pattern: '^a' } },
    note: { type: ['string', 'null'], description: 'A note' },
    pay: { type: ['object', 'null'], properties: { min: { type: 'number' } } } } }
  const kept = structuredClone(was)
  assert.deepEqual(plainShape(was), { type: 'object', required: ['n'], properties: {
    n: { type: 'number', description: 'How likely (0 or more, 1 or less)' },
    two: { type: 'array', items: { type: 'string', description: '(matching ^a)' }, description: '(at least 1, at most 2)' },
    note: { description: 'A note', oneOf: [{ type: 'string' }, { type: 'null' }] },
    pay: { oneOf: [{ type: 'object', properties: { min: { type: 'number' } } }, { type: 'null' }] } } })
  assert.deepEqual(was, kept, 'the shape it was given is not changed')
  assert.deepEqual(unreadable(was, 't').length, 7)
})

test('an unknown check is reported, not dropped in silence', () => {
  assert.throws(() => plainShape({ type: 'string', format: 'date' }), /format/)
})

test('a type list with an allowed word becomes a choice, and DSH reads every branch', () => {
  const was = { type: ['string', 'null'], enum: ['linkedin_request', 'email', null] }
  const kept = plainShape(was)
  assert.deepEqual(kept, { oneOf: [{ type: 'string', enum: ['linkedin_request', 'email'] }, { type: 'null', enum: [null] }] })
  assert.deepEqual(unreadable(kept), [])
  assert.deepEqual(unreadable({ oneOf: [{ type: 'string' }, { type: 'null' }], enum: ['a', null] }, 'x'), ['x: enum beside oneOf'])
  assert.deepEqual(unreadable({ oneOf: [{ type: 'string' }] }, 'x'), ['x: oneOf needs two or more branches'])
  assert.deepEqual(plainShape({ type: ['string'], enum: ['a'] }), { type: 'string', enum: ['a'] })
  assert.throws(() => plainShape({ type: ['string', 'null'], oneOf: [{ type: 'string' }, { type: 'null' }] }), /oneOf/)
})

test('misfits says what a call has wrong, and lets extra fields through as DSH does', () => {
  const s = { type: 'object', required: ['a'], properties: { a: { type: 'string', enum: ['x', 'y'] }, l: { type: 'array', items: { type: 'integer' } }, p: { oneOf: [{ type: 'object', properties: {} }, { type: 'null' }] } } }
  assert.deepEqual(misfits(s, { a: 'x', l: [1], p: null, extra: true }), [])
  assert.deepEqual(misfits(s, { a: 'z', l: [1.5], p: 3 }), ['a', 'l[0]', 'p'])
  assert.deepEqual(misfits(s, {}), ['a'])
  assert.deepEqual(misfits(s, []), ['input'])
})

test('the three tools Hax got wrong say what goes inside', () => {
  const app_id = '2026-12-11-company-role', model = 'deepseek-flash'
  const fact = { id: 'c1', kind: 'product', text: 'They make kettles.', quote: 'We make kettles', source: '1-about.md' }
  assert.deepEqual(misfits(shape('draft_company'), { app_id, model, facts: { facts: [fact] } }), [])
  // The four ways it was really sent.
  assert.deepEqual(misfits(shape('draft_company'), { app_id, model, facts: [fact] }), ['facts'])
  assert.deepEqual(misfits(shape('draft_company'), { app_id, model, input: { facts: [fact] } }), ['facts'])
  assert.deepEqual(misfits(shape('draft_company'), { app_id, model, facts: JSON.stringify([fact]) }), ['facts'])
  assert.deepEqual(misfits(shape('draft_company'), { app_id, model, facts: { facts: [{ ...fact, kind: 'other' }] } }), ['facts.facts[0].kind'])

  const line = { text: 'Experience with SQL', state: 'met', cites: ['skill/sql'], missing: null }
  assert.deepEqual(misfits(shape('assess_evidence'), { app_id, model, evidence: { requirements: [line, { text: 'Build reports' }] } }), [])
  assert.deepEqual(misfits(shape('assess_evidence'), { app_id, model, evidence: [line] }), ['evidence'])
  assert.deepEqual(misfits(shape('assess_evidence'), { app_id, model, requirements: [line], duties: [] }), ['evidence'])
  assert.match(shape('assess_evidence').properties.evidence.properties.requirements.description, /dut/i)

  const facts = { employer: { name: 'Acme' }, title: 'Engineer', duties: [{ text: 'Build', type: 'build' }], requirements: [], entry_bar: { value: null, quote: null }, pay: null, hours: null, schedule: { shifts: [['09:00', '17:00']] }, contract: { value: 'permanent', quote: null } }
  assert.deepEqual(misfits(shape('assess_facts'), { app_id, model, facts }), [])
  assert.deepEqual(misfits(shape('assess_facts'), { app_id, model }), ['facts'])
  assert.deepEqual(misfits(shape('assess_facts'), { app_id, facts }), ['model'])
  assert.deepEqual(misfits(shape('assess_facts'), { app_id, model, facts: { ...facts, duties: [{ text: 'x', type: 'physical work' }] } }), ['facts.duties[0].type'])

  // contact_reach had a type list with an enum, which DSH refuses beside oneOf.
  assert.deepEqual(misfits(shape('contact_reach'), { id: 'c1', by: 'agent', model, best: 'email' }), [])
  assert.deepEqual(misfits(shape('contact_reach'), { id: 'c1', by: 'agent', model, best: 'post' }), ['best'])
})

test('the duty types say what each word means, and keep operate for remote or machine work', () => {
  const facts = TOOLS.find((t) => t.name === 'assess_facts')
  assert.match(facts.description, /operate \(teleoperate, CCTV, radio, console or machine operation only\)/)
  assert.match(facts.description, /physical \(clean, cook, move or do hands-on work\)/)
  const type = shape('assess_facts').properties.facts.properties.duties.items.properties.type
  assert.equal(type.description, DUTY_TYPE_GUIDE)
  assert.ok(type.enum.includes('operate'))
})

test('the company tool asks for the main facts a letter uses and their key numbers', () => {
  const company = TOOLS.find((t) => t.name === 'draft_company')
  assert.match(company.description, /scale or results/)
  assert.match(company.description, /key numbers from the page/)
})

test('a mail search under the wrong name is refused, not run as a search for nothing', () => {
  const box = mkdtempSync(join(tmpdir(), 'hax-mail-shape-'))
  const folder = join(box, 'person')
  writePerson(folder)
  const ask = (args) => {
    const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'mail_search', arguments: args } }) + '\n'
    return JSON.parse(spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', cwd: folder, env: { ...process.env, HAXJOBS_WORKSPACE: folder, HJ_WORKSPACE: folder } }).stdout.trim()).result
  }
  try {
    for (const args of [{ query: 'from:acme.example' }, {}, { q: '' }, { q: '   ' }]) {
      const r = ask(args)
      assert.equal(r.isError, true)
      assert.match(r.content[0].text, /mail_search refused: q is required/)
    }
  } finally { rmSync(box, { recursive: true, force: true }) }
})

test('the three fixed tools refuse an app_id that does not look like one, before paths are read', async () => {
  const box = mkdtempSync(join(tmpdir(), 'hax-appid-'))
  try {
    const folder = join(box, 'person')
    writePerson(folder)
    for (const name of ['assess_facts', 'assess_evidence', 'draft_company']) {
      const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: { app_id: 'not-an-id', model: 'deepseek-flash' } } }) + '\n'
      const r = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', cwd: folder, env: { ...process.env, HAXJOBS_WORKSPACE: folder, HJ_WORKSPACE: folder } })
      const result = JSON.parse(r.stdout.trim()).result
      assert.equal(result.isError, true, name)
      assert.match(result.content[0].text, /app_id must look like/, name)
    }
  } finally { rmSync(box, { recursive: true, force: true }) }
})
