// stand-in-model.mjs: a model that follows a script, on this computer (Plan 054 slice 4). A trial of a new DSH has to see Hax do real
// work, and a real model costs money, needs the person's sign-in and answers differently each time. This one speaks the Messages
// protocol DSH speaks to DeepSeek, asks for the tools it was told to ask for, one at a time, and then says it has finished.
//
// DSH is pointed at it with DEEPSEEK_BASE_URL and a made-up DEEPSEEK_API_KEY. It keeps what DSH sent: the tools on offer, the size of
// the instructions, and what each tool answered. Nothing it receives leaves this computer.
import { createServer } from 'node:http'

export const DONE = 'The stand-in model has finished its steps.'

const textOf = (content) => (typeof content === 'string' ? content : (content ?? []).map((c) => (typeof c === 'string' ? c : c?.text ?? '')).join('\n'))

/** The answers to the steps so far, by step name, read from the conversation DSH sends back each time. */
export function answersIn(messages = []) {
  const out = {}
  for (const m of messages) {
    for (const block of Array.isArray(m?.content) ? m.content : []) {
      const step = block?.type === 'tool_result' ? /^step_([\w-]+?)__/.exec(block.tool_use_id ?? '')?.[1] : null
      if (step) out[step] = { failed: block.is_error === true, text: textOf(block.content) }
    }
  }
  return out
}

/** What the model does next: the first step with no answer whose tool is on offer, or the closing words. */
export function nextMove({ steps, messages, tools }) {
  const offered = new Set((tools ?? []).map((t) => t.name))
  // A side job, such as naming the chat, offers no tools and gets words.
  if (!offered.size) return { say: 'Trial' }
  const answered = answersIn(messages)
  const step = steps.find((s) => !answered[s.id] && offered.has(s.tool))
  return step ? { step } : { say: DONE }
}

function* events(move, turn) {
  yield { type: 'message_start', message: { id: `msg_${turn}`, type: 'message', role: 'assistant', model: 'deepseek-flash', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } }
  if (move.step) {
    yield { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `step_${move.step.id}__${turn}`, name: move.step.tool, input: {} } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: JSON.stringify(move.step.input ?? {}) } }
  } else {
    yield { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }
    yield { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: move.say } }
  }
  yield { type: 'content_block_stop', index: 0 }
  yield { type: 'message_delta', delta: { stop_reason: move.step ? 'tool_use' : 'end_turn', stop_sequence: null }, usage: { output_tokens: 1 } }
  yield { type: 'message_stop' }
}

/** Starts the stand-in. `seen` fills as DSH calls it: `tools`, `instructions` (characters), `answers` and `finished`. */
export async function standInModel({ steps }) {
  const seen = { calls: 0, tools: [], instructions: 0, answers: {}, finished: false, other: [] }
  const server = createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      if (req.method !== 'POST' || !/\/messages$/.test(req.url.split('?')[0])) {
        seen.other.push(`${req.method} ${req.url}`)
        res.writeHead(404, { 'content-type': 'application/json' })
        return res.end('{"type":"error","error":{"type":"not_found_error","message":"the stand-in model only answers messages"}}')
      }
      let body
      try { body = JSON.parse(raw) } catch { res.writeHead(400); return res.end() }
      const move = nextMove({ steps, messages: body.messages, tools: body.tools })
      seen.calls += 1
      if (body.tools?.length) {
        seen.tools = body.tools.map((t) => t.name).sort()
        seen.instructions = textOf(body.system).length
        Object.assign(seen.answers, answersIn(body.messages))
        if (!move.step) seen.finished = true
      }
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      for (const e of events(move, seen.calls)) res.write(`event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
      res.end()
    })
  })
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done) })
  return { url: `http://127.0.0.1:${server.address().port}`, seen, close: () => new Promise((done) => { server.closeAllConnections(); server.close(done) }) }
}
