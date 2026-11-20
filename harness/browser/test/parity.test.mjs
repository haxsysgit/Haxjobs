// Plan 009 slice 2, proof 1: the new server's tools match chrome-devtools-mcp's, so no skill and no
// hj-policy rule changes. Written before the code. The saved table is the bundle's tool list on
// 2026-11-12; the second test checks it against the installed tool, so an upgrade that renames a tool
// or adds a required argument fails here first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { join, dirname } from 'node:path'
import { homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { TOOLS, HAXJOBS_TOOLS } from '../lib/tools.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const REF = JSON.parse(readFileSync(join(HERE, 'reference-tools.json'), 'utf8')).tools
// The lasting tools folder in the home folder, on any OS (2026-11-18).
const INSTALLED = join(homedir(), 'hax-tools', 'node_modules', 'chrome-devtools-mcp', 'build', 'src', 'bin', 'chrome-devtools-mcp.js')
// The flags the Hax bundle mounts it with (harness/dsh/hax/cordis.patch.yml), which decide the list.
const FLAGS = ['--headless=false', '--isolated', '--usageStatistics=false', '--performanceCrux=false', '--categoryPerformance=false', '--categoryNetwork=false', '--categoryEmulation=false', '--categoryMemory=false']

const shape = (tools) => Object.fromEntries(tools.map((t) => [t.name, {
  required: [...(t.inputSchema?.required ?? t.required ?? [])].sort(),
  properties: Object.fromEntries(Object.entries(t.inputSchema?.properties ?? t.properties ?? {}).map(([k, v]) => [k, v.type])),
}]))

function compare(ours, theirs, label) {
  // Plan 012.6: HaxJobs adds exactly the tools in HAXJOBS_TOOLS; every other name matches chrome-devtools-mcp.
  assert.deepEqual(Object.keys(ours).filter((n) => !HAXJOBS_TOOLS.includes(n)).sort(), Object.keys(theirs).sort(), `tool names drifted from ${label}`)
  for (const [name, t] of Object.entries(theirs)) {
    assert.deepEqual(ours[name].required, t.required, `${name}: required arguments drifted from ${label}`)
    for (const [arg, type] of Object.entries(t.properties)) {
      assert.ok(arg in ours[name].properties, `${name}: argument ${arg} from ${label} is not accepted`)
      assert.equal(ours[name].properties[arg], type, `${name}.${arg}: type drifted from ${label}`)
    }
  }
}

test('the tools match the saved chrome-devtools-mcp table: names, required arguments, argument types', () => {
  assert.equal(REF.length, 24)
  compare(shape(TOOLS), shape(REF), 'the saved table')
})

test('every tool has a plain description and an object schema', () => {
  for (const t of TOOLS) {
    assert.equal(t.inputSchema.type, 'object', t.name)
    assert.ok(t.description && t.description.length > 20, t.name)
  }
})

test('the saved table still matches the installed chrome-devtools-mcp', async (t) => {
  if (!existsSync(INSTALLED)) return t.skip(`chrome-devtools-mcp is not installed at ${INSTALLED}`)
  // tools/list does not start Chrome; the tool launches it on the first page call only.
  const p = spawn(process.execPath, [INSTALLED, ...FLAGS], { stdio: ['pipe', 'pipe', 'ignore'] })
  const waiting = new Map()
  createInterface({ input: p.stdout }).on('line', (l) => { try { const m = JSON.parse(l); waiting.get(m.id)?.(m) } catch { /* banner */ } })
  let id = 0
  const send = (method, params) => new Promise((res) => { const n = ++id; waiting.set(n, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: n, method, params }) + '\n') })
  try {
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'parity', version: '0' } })
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n')
    const r = await send('tools/list', {})
    compare(shape(REF), shape(r.result.tools), 'the installed chrome-devtools-mcp')
    compare(shape(TOOLS), shape(r.result.tools), 'the installed chrome-devtools-mcp')
  } finally { p.kill() }
})
