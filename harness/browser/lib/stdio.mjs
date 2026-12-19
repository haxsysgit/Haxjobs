// Plan 022 slice 3: the JSON-RPC over stdio both browser bins speak, so the real and recorded servers cannot drift.
import { createInterface } from 'node:readline'
import { fenceResult } from './fence.mjs'

export const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']

/** Serves one browser bin's server over stdio: initialize, tools/list, tools/call, one message per line. */
export function serveStdio({ server, backend, instructions, name = 'haxjobs-browser', version = '0.1.0', call = null }) {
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
          serverInfo: { name, version },
          instructions,
        })
      }
      case 'ping': return isRequest && reply(m.id, {})
      case 'tools/list': return reply(m.id, { tools: server.tools })
      case 'tools/call': {
        const tool = m.params?.name
        if (!server.tools.some((t) => t.name === tool)) return error(m.id, -32602, `unknown tool: ${tool}`)
        return reply(m.id, fenceResult(await (call ? call(tool, m.params?.arguments ?? {}) : server.call(tool, m.params?.arguments ?? {}))))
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
  }).on('close', () => { backend.close?.(); process.exit(0) })
}
