// haxjobs.tool/1 runner. It runs inside the tool's box and speaks MCP JSON lines over stdio. It imports only the
// tool's own module and Node built-ins. The app's bridge starts it; it never loads into DSH or the app.
import { createInterface } from 'node:readline'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const entry = process.argv[2]
const mode = process.argv[3] ?? 'mcp'
const reads = JSON.parse(process.env.HAXTOOL_READS ?? '{}')
const context = {
  read(name) {
    const path = reads[name]
    if (!filePath(path)) throw new Error(`this tool did not declare the read "${name}"`)
    return readFileSync(path, 'utf8')
  },
  workdir: '/work',
  contacts: [],
  async request() { throw new Error('this tool has no network in the box') },
}
function filePath(value) { return typeof value === 'string' && value.startsWith('/tmp/haxbox/data/') ? value : null }
const mod = await import(pathToFileURL(entry).href)
const tools = mod.tools ?? {}

if (mode === 'test') {
  const testMod = await import(pathToFileURL(`${entry.slice(0, -'tool.mjs'.length)}test.mjs`).href)
  try {
    if (typeof testMod.run !== 'function') throw new Error('the tool test has no run function')
    await testMod.run({ tools, context })
    process.stdout.write(JSON.stringify({ ok: true }) + '\n')
  } catch (error) {
    process.stdout.write(JSON.stringify({ ok: false, error: String(error?.message ?? error) }) + '\n')
    process.exitCode = 1
  }
} else {
  const meta = JSON.parse(process.env.HAXTOOL_TOOLS ?? '{}')
  const reply = (id, result) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n')
  const fail = (id, code, message) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n')
  const rl = createInterface({ input: process.stdin })
  rl.on('line', async (line) => {
    if (!line.trim()) return
    let m
    try { m = JSON.parse(line) } catch { return }
    if (m.method === 'initialize') { reply(m.id, { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'haxjobs-made-tool', version: '1' } }); return }
    if (m.method === 'tools/list') { reply(m.id, { tools: (meta.tools ?? []).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) }); return }
    if (m.method === 'tools/call') {
      const name = m.params?.name
      const fn = tools[name]
      if (typeof fn !== 'function') { fail(m.id, -32602, `the tool "${name}" is not offered by this made tool`); return }
      try { const result = await fn(m.params?.arguments ?? {}, context); reply(m.id, { content: [{ type: 'text', text: JSON.stringify(result ?? null) }], isError: false }) } catch (error) { fail(m.id, -32000, String(error?.message ?? error)) }
      return
    }
    if (m.id !== undefined) fail(m.id, -32601, 'method not found')
  })
}
