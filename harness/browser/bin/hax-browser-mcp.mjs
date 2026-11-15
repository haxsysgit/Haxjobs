#!/usr/bin/env node
// hax-browser-mcp: the HaxJobs browser tools as an MCP server over stdio (Plan 009 slice 2). It drives
// the owner's own Chrome through the HaxJobs extension's native helper, one session at a time, and
// only in the day's HaxJobs tab group. No dependencies: JSON-RPC 2.0, one message per line; stdout
// carries protocol messages only, diagnostics go to stderr.
//
// Flags: --driver=<id> and --label=<shown on the Stop pill and to a second session>, and
// --filesystemRoot=<folder> (repeatable; the same flag chrome-devtools-mcp takes) for where uploads may
// come from. --browser=chrome|edge|brave (or HJ_BROWSER_APP) picks the browser, Chrome by default.
// HJ_BROWSER_PIPE overrides the helper's pipe.
import { createInterface } from 'node:readline'
import { createBrowserServer } from '../lib/server.mjs'
import { pipeBackend, browserOf, BROWSERS } from '../lib/pipe-backend.mjs'

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']
const flags = process.argv.slice(2)
const flag = (name) => flags.filter((f) => f.startsWith(`--${name}=`)).map((f) => f.slice(name.length + 3))
const driver = flag('driver')[0] ?? process.env.HJ_BROWSER_DRIVER ?? 'agent'
const label = flag('label')[0] ?? process.env.HJ_BROWSER_LABEL ?? driver
const roots = [...flag('filesystemRoot'), ...flag('workspace')]

const browser = browserOf(process.env, flag('browser')[0])
const backend = pipeBackend({ browser, driver, label })
const server = createBrowserServer({ backend, roots })

const out = (m) => process.stdout.write(JSON.stringify(m) + '\n')
const reply = (id, result) => out({ jsonrpc: '2.0', id, result })
const error = (id, code, message) => out({ jsonrpc: '2.0', id, error: { code, message } })

async function handle(m) {
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    if (m && m.id !== undefined) error(m.id, -32600, 'invalid request')
    return
  }
  const isRequest = m.id !== undefined && m.id !== null
  switch (m.method) {
    case 'initialize': {
      const asked = m.params?.protocolVersion
      return reply(m.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'haxjobs-browser', version: '0.1.0' },
        instructions: `Browser tools for the owner's own browser, through the HaxJobs extension in ${BROWSERS[browser].name}. They act only on tabs in the day's HaxJobs tab group, one session at a time; the owner can press Stop at any moment. Read pages with take_snapshot and act on elements by uid.`,
      })
    }
    case 'ping': return isRequest && reply(m.id, {})
    case 'tools/list': return reply(m.id, { tools: server.tools })
    case 'tools/call': {
      const name = m.params?.name
      if (!server.tools.some((t) => t.name === name)) return error(m.id, -32602, `unknown tool: ${name}`)
      return reply(m.id, await server.call(name, m.params?.arguments ?? {}))
    }
    default:
      if (m.method.startsWith('notifications/')) return
      if (isRequest) error(m.id, -32601, `method not found: ${m.method}`)
  }
}

// Calls run in the order they arrive: a click must not overtake the fill before it.
let queue = Promise.resolve()
createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  let msg
  try { msg = JSON.parse(line) } catch { error(null, -32700, 'parse error'); return }
  queue = queue.then(() => Promise.all((Array.isArray(msg) ? msg : [msg]).map(handle))).catch((err) => process.stderr.write(`haxjobs-browser: ${err.stack ?? err}\n`))
}).on('close', () => { backend.close(); process.exit(0) })
