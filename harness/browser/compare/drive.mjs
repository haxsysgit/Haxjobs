#!/usr/bin/env node
// A long-lived browser session for drills (Plan 009 slice 8, 2026-11-14). It runs the same server code as
// Claude Code's `hax-browser` MCP server (createBrowserServer over pipeBackend), so a drill can drive the
// extension as "Claude Code" from a fresh process when the session's own server is still marked stopped
// (a Stop is final for the session that received it) or runs older code.
//
//   node harness/browser/compare/drive.mjs serve [--label="Claude Code"]     # holds one session open
//   node harness/browser/compare/drive.mjs call <tool> '<json args>'         # one tool call, prints the text
//   node harness/browser/compare/drive.mjs quit                              # ends the session
//
// The session listens on its own named pipe (never a port) and serves calls one at a time, like an agent.
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeBackend } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'

const PIPE = process.platform === 'win32' ? '\\\\.\\pipe\\haxjobs-drill' : join(tmpdir(), 'haxjobs-drill.sock')
const ROOT = new URL('../../../', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const [cmd, ...rest] = process.argv.slice(2)
const flag = (k, d) => rest.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d

if (cmd === 'serve') {
  const label = flag('label', 'Claude Code')
  const backend = pipeBackend({ driver: 'claude-code', label })
  const server = createBrowserServer({ backend, roots: [join(ROOT, 'campaign', 'applications')] })
  let queue = Promise.resolve()
  const srv = net.createServer((s) => {
    let buf = ''
    s.on('error', () => {})
    s.on('data', (d) => {
      buf += d
      const i = buf.indexOf('\n'); if (i < 0) return
      const m = JSON.parse(buf.slice(0, i))
      if (m.quit) { s.end('{"ok":true}\n'); backend.close(); srv.close(); return }
      queue = queue.then(async () => {
        const t0 = Date.now()
        const r = await server.call(m.name, m.args ?? {})
        s.end(JSON.stringify({ ms: Date.now() - t0, isError: r.isError, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }) + '\n')
      })
    })
  })
  srv.listen(PIPE, () => console.log(`drill session "${label}" ready on ${PIPE}`))
} else if (cmd === 'call' || cmd === 'quit') {
  const s = net.connect(PIPE)
  let out = ''
  s.on('error', (e) => { console.error(`no drill session: ${e.code}`); process.exit(2) })
  s.on('connect', () => s.write(JSON.stringify(cmd === 'quit' ? { quit: true } : { name: rest[0], args: JSON.parse(rest[1] ?? '{}') }) + '\n'))
  s.on('data', (d) => { out += d })
  s.on('end', () => {
    const r = JSON.parse(out)
    if (r.text !== undefined) { console.log(`[${r.ms} ms${r.isError ? ', error' : ''}]`); console.log(r.text) }
    process.exit(r.isError ? 1 : 0)
  })
} else {
  console.error('usage: drive.mjs serve [--label=...] | call <tool> <json> | quit')
  process.exit(2)
}
