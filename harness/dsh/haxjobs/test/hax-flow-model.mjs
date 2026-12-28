// A local Messages-protocol model for the real Hax -> Creator Hax browser flow. It is not a route stub: DSH calls
// Hax's real tools, Hax routes a rule job, Creator Hax builds and tests it, Hax presents the card, and the host
// approval route activates the rule. No real model, network or paid call; every step stays on this computer.
import { createServer } from 'node:http'

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((c) => (typeof c === 'string' ? c : c?.text ?? '')).join('\n'))
const blocks = (messages = []) => messages.flatMap((m) => (Array.isArray(m?.content) ? m.content : []))
const namedTools = (messages) => blocks(messages).filter((b) => b?.type === 'tool_use').map((b) => b.name)
const latestUser = (messages) => {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i]?.role === 'user') return textOf(messages[i].content)
  return ''
}
const jobId = (messages) => {
  const all = messages.map((m) => textOf(m?.content)).join('\n')
  return [...all.matchAll(/\bjob-\d{8}-\d+-[a-z0-9]+\b/g)].map((m) => m[0]).at(-1) ?? null
}
const ruleJob = {
  need: 'Ask me before contacting a recruiter.', why: 'I keep messaging recruiters without stopping to check.',
  shape: 'rule', evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
  acceptance: ['A message waits for my yes before it goes out.'],
}
const ruleResult = {
  card: { noticed: 'You want to be asked before contacting recruiters.', change: 'Ask before contacting a recruiter.', reads: ['Your rules'], contacts: 'Nobody', checked: 'Checked on a made-up message.' },
  tests: [{ name: 'A message waits for your yes', ok: true, says: 'Nothing is sent until you say yes.' }],
  revision: 'r1', rule: { says: 'Ask before contacting a recruiter.', words: 'Ask me before contacting a recruiter.', strength: 'must', applies: ['message'] },
}

function moveFor(body) {
  const offered = new Set((body.tools ?? []).map((t) => t.name))
  if (!offered.size) return { say: 'Workshop trial' }
  const system = textOf(body.system)
  const user = latestUser(body.messages ?? [])
  const all = body.messages ?? []
  const codeCalls = blocks(all).filter((b) => b?.type === 'tool_use' && b.name === 'run_code').map((b) => String(b.input?.code ?? ''))
  const allText = all.map((m) => textOf(m?.content)).join('\n')
  const creator = /A job is waiting for you in Creator Hax/.test(allText) || /^You are Creator Hax/.test(system)
  const id = jobId(all) ?? 'job-unknown'
  if (creator) {
    if (!codeCalls.some((c) => /creator_work/.test(c) && /action:\s*['"]accept['"]/.test(c))) return runCode(`console.log(JSON.stringify(await tools.mcp__hj__creator_work({ action: 'accept', id: '${id}' })))`)
    if (!codeCalls.some((c) => /creator_work/.test(c) && /action:\s*['"]start['"]/.test(c))) return runCode(`console.log(JSON.stringify(await tools.mcp__hj__creator_work({ action: 'start', id: '${id}' })))`)
    if (!codeCalls.some((c) => /creator_work/.test(c) && /action:\s*['"]finish['"]/.test(c))) return runCode(`console.log(JSON.stringify(await tools.mcp__hj__creator_work({ action: 'finish', id: '${id}', result: ${JSON.stringify(ruleResult)} })))`)
    return { say: 'The rule is built and tested.' }
  }
  if (/Creator Hax has tested extension job/.test(user) && !codeCalls.some((c) => /creator_present/.test(c))) {
    return runCode(`console.log(JSON.stringify(await tools.mcp__hj__creator_present({ id: '${id}' })))`)
  }
  if (!codeCalls.some((c) => /creator_route/.test(c))) return runCode(`console.log(JSON.stringify(await tools.mcp__hj__creator_route(${JSON.stringify(ruleJob)})))`)
  return { say: 'I have asked the workshop and will show the card on Needs you.' }
}
const runCode = (code) => ({ tool: 'run_code', input: { description: 'A step of the Workshop flow', code } })

function* events(move, turn) {
  yield { type: 'message_start', message: { id: `msg_${turn}`, type: 'message', role: 'assistant', model: 'deepseek-flash', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }
  if (move.tool) {
    yield { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `step_${turn}__${move.tool}`, name: move.tool, input: {} } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(move.input ?? {}) } }
  } else {
    yield { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: move.say } }
  }
  yield { type: 'content_block_stop', index: 0 }
  yield { type: 'message_delta', delta: { stop_reason: move.tool ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }
  yield { type: 'message_stop' }
}

export async function startHaxFlowModel() {
  const seen = { calls: 0, tools: [], agents: [], finished: false }
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      if (req.method !== 'POST' || !/\/messages$/.test(req.url.split('?')[0])) {
        res.writeHead(404, { 'content-type': 'application/json' })
        return res.end('{"type":"error","error":{"type":"not_found_error","message":"the flow model only answers messages"}}')
      }
      let body
      try { body = JSON.parse(raw) } catch { res.writeHead(400); return res.end() }
      const move = moveFor(body)
      seen.calls += 1
      if (body.tools?.length) {
        seen.tools = body.tools.map((t) => t.name).sort()
        seen.agents.push({ creator: /A job is waiting for you in Creator Hax/.test((body.messages ?? []).map((m) => textOf(m?.content)).join('\n')) || /^You are Creator Hax/.test(textOf(body.system)), tool: move.tool ?? null, code: move.input?.code ?? null })
      }
      if (!move.tool) seen.finished = true
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      for (const e of events(move, seen.calls)) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      res.end()
    })
  })
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done) })
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done) }) }
}
