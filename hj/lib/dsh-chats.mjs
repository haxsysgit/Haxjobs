// The one place that knows how DSH saves a chat (Plan 053b slice 2). DSH 0.3 keeps each chat in its own file,
// <app home>/sessions/<person>/<working folder>/<chat>/session.v4.jsonl.zstd: one JSON line per event, packed in small pieces
// as the chat goes on. When a new DSH changes that, this file changes and nothing that uses it does.
//
// It only reads. `turnsOf` keeps what a chat said only for a call that failed, in memory, so runs.mjs can take the reason from it.
import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { constants, zstdDecompressSync } from 'node:zlib'

const FILE = /^session\.v\d+\.jsonl\.zstd$/
export const KNOWN_FORMATS = [4]

const real = (p) => { try { return realpathSync(p) } catch { return p } }

/** Where this person's chats are kept. Worked out from their folder, so nobody else's can be asked for. */
export function chatStore(root) {
  const dir = real(root)
  if (basename(dirname(dir)) !== 'people') throw new Error(`${root} is not a person's folder, so it has no chats`)
  return join(dirname(dirname(dir)), 'sessions', basename(dir))
}

/** Every line that can be read. A chat still being written ends in the middle of a piece: what came before it is kept. */
function linesOf(file) {
  const out = []
  let text
  try { text = zstdDecompressSync(readFileSync(file), { finishFlush: constants.ZSTD_e_flush }).toString('utf8') } catch { return out }
  for (const line of text.split('\n')) {
    if (!line) continue
    try { out.push(JSON.parse(line)) } catch { break }
  }
  return out
}

/** This person's chats changed since `since`: { chats: [{ id, header, events }], notRead }. A format not known here is counted and left alone. */
export function readChats(root, { since = 0 } = {}) {
  const store = chatStore(root), mine = real(root), chats = []
  let notRead = 0
  if (!existsSync(store)) return { chats, notRead }
  for (const name of readdirSync(store, { recursive: true }).map(String).filter((f) => FILE.test(basename(f))).sort()) {
    const file = join(store, name)
    if (statSync(file).mtimeMs < since) continue
    const [header, ...events] = linesOf(file)
    if (!header) { notRead++; continue }
    // The store can also hold chats from a trial on a copy of this folder.
    if (typeof header.cwd !== 'string' || real(header.cwd) !== mine) continue
    if (header.type !== 'session' || !KNOWN_FORMATS.includes(header.version)) { notRead++; continue }
    chats.push({ id: header.id, header, events })
  }
  return { chats, notRead }
}

const mark = (s) => createHash('sha256').update(s).digest('hex').slice(0, 6)

/** Which Hax this was: a mark of its instructions and one of its tools. The parts that change by the day are left out. */
function versionOf(events) {
  const m = events.find((e) => e.type === 'system/message')?.data?.message
  const part = (name) => {
    const s = m?.source?.sections?.find((x) => x.name === name)
    return s ? m.content?.[s.contentIndex]?.text ?? null : null
  }
  const persona = part('deployment:persona-prefix'), tools = part('tools:sdk')
  return persona === null && tools === null ? null : `${mark(persona ?? '')}-${mark(tools ?? '')}`
}

const words = (content) => (Array.isArray(content) ? content : []).map((c) => c?.text ?? '').join(' ')

/**
 * The turns that began in this chat, each with its calls. What was handed over from another chat is left out: it ends at the last marker that says
 * `inherited`. The same marker without that word only means the chat was closed and opened again.
 */
export function turnsOf({ header, events }) {
  const handed = events.findLastIndex((e) => e.type === 'session/end-seed' && e.data?.inherited === true)
  const own = handed >= 0 ? events.slice(handed + 1) : events
  const who = header.origin === 'subagent' ? 'helper' : String(header.agentPreset ?? '').startsWith('hax-track-') ? 'track agent' : 'hax'
  const hax = versionOf(events), turns = []
  let t = null, open = new Map()
  const begin = (id, name, args, at, parent = null) => {
    const c = { tool: String(name), key: typeof args === 'string' ? args : JSON.stringify(args ?? null), at, parent, failed: null, innerFailed: false, stopped: false }
    open.set(id, c); t.calls.push(c)
  }
  const finish = (id, isError, content) => {
    const c = open.get(id)
    if (!c) return
    c.failed = isError === true
    if (c.failed) { c.said = words(content); c.stopped = Boolean(c.parent) && /^(Error: )?ToolCallError: /.test(c.said); if (c.parent && open.has(c.parent)) open.get(c.parent).innerFailed = true }
  }
  for (const e of own) {
    const d = e.data ?? {}
    if (e.type === 'turn/start') { t = { who, hax, start: e.time, end: e.time, ended: 'not finished', steps: 0, retries: 0, usage: [], calls: [] }; open = new Map(); turns.push(t); continue }
    if (!t) continue
    if (typeof e.time === 'number') t.end = Math.max(t.end, e.time)
    if (e.type === 'step/start') t.steps++
    else if (e.type === 'llm/retry') t.retries++
    else if (e.type === 'assistant/message') { if (d.usage) t.usage.push({ in: (d.usage.inputTokens ?? 0) + (d.usage.cacheReadTokens ?? 0) + (d.usage.cacheWriteTokens ?? 0), again: d.usage.cacheReadTokens ?? 0, out: d.usage.outputTokens ?? 0 }) }
    else if (e.type === 'tool/call') begin(d.callId, d.name, d.arguments, e.time)
    else if (e.type === 'tool/result') finish(d.message?.toolCallId, d.message?.isError, d.message?.content)
    else if (e.type === 'tool/ptc-dispatch-start') begin(d.subCallId, d.name, d.arguments, e.time, d.rootCallId)
    else if (e.type === 'tool/ptc-dispatch') finish(d.subCallId, d.isError, d.content)
    else if (e.type === 'turn/end') { t.ended = d.reason?.kind ?? 'completed'; t = null }
  }
  return turns
}
