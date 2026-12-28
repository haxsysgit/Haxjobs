// Plan 029/033: Hax's thread from DSH's own session events. The chat surface keeps the event window, the stream and the
// tool results; this module turns the same nodes into the prototype's short items: the person's line, Hax's say, and
// one foldable row for each turn's work. No view keeps what the person did only in component state.
const WORDS = {
  run_code: 'Ran a check', bash: 'Ran a command', read: 'Read a file', edit: 'Changed a file', write: 'Wrote a file',
  web_search: 'Searched the web', web_fetch: 'Read a page', job_output: 'Checked a job', job_list: 'Checked the jobs', job_kill: 'Stopped a job',
  subagent: 'Asked a helper', subagent_fork: 'Asked a helper', workflow: 'Ran a workflow',
  todo_write: 'Listed the steps', update_plan: 'Updated its to-do list', wrap_up: 'Wrapped up',
  team_message: 'Messaged the team', team_handover: 'Handed a job over', team_take: 'Took a job', team_note: 'Left an agent a note',
  mcp__hj__brief: 'Read the brief', mcp__hj__next: 'Checked what is due next',
  mcp__hj__model_get: 'Read your record', mcp__hj__model_find: 'Searched your record', mcp__hj__model_add: 'Added to your record',
  mcp__hj__posting_save: 'Saved the advert', mcp__hj__posting_gates: 'Checked the gates', mcp__hj__profile_route: 'Matched the line',
  mcp__hj__profile_gate: 'Checked the hours and pay', mcp__hj__assess_facts: 'Read the advert', mcp__hj__assess_gates: 'Checked the gates',
  mcp__hj__assess_score: 'Scored it', mcp__hj__assess_commit: 'Recorded the score', mcp__hj__timeline_add: 'Wrote the record',
  mcp__hj__draft_read: 'Read the draft', mcp__hj__draft_write: 'Wrote the draft', mcp__hj__draft_commit: 'Committed the draft',
  mcp__hj__pack: 'Packed the application', mcp__hj__pack_commit: 'Staged the application',
  mcp__hj__log_entry: 'Wrote the log', mcp__hj__profile_list: 'Read your lines',
  mcp__hj__elicitation_view: 'Checked what Hax understands', mcp__hj__elicitation_goal: 'Recorded your goal', mcp__hj__elicitation_question: 'Recorded a question', mcp__hj__elicitation_answer: 'Recorded an answer', mcp__hj__elicitation_strategy: 'Linked the first strategy',
  mcp__hj__document_text: 'Read the document', mcp__hj__foryou_tell: 'Added a note to Needs you', mcp__hj__foryou_headline: 'Wrote the For you headline', mcp__hj__need_frame: 'Worded a Needs you card', mcp__hj__stale_check: 'Checked Needs you for anything out of date', mcp__hj__stale_settle: 'Settled an out-of-date item', mcp__hj__stale_undo: 'Brought an item back to Needs you', mcp__hj__handoff: 'Wrote the handoff',
  mcp__hj__mail_search: 'Searched the mail', mcp__hj__mail_thread: 'Read a mail thread', mcp__hj__mail_message: 'Read a message',
  mcp__hj__mail_attachment: 'Saved an attachment', mcp__hj__mail_labels: 'Read the mail labels', mcp__hj__mail_label_create: 'Created a mail label',
  mcp__hj__mail_file: 'Filed mail', mcp__hj__mail_draft: 'Drafted a reply', mcp__hj__mail_compose: 'Wrote an email for you to send', mcp__hj__mail_notify: 'Sent your notification',
  mcp__hj__mail_live: 'Read new mail', mcp__hj__mail_review: 'Sorted mail', mcp__hj__mail_decide: 'Settled a message',
}

const human = (name) => String(name ?? '').replace(/^mcp__hj__/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const words = (name) => WORDS[name] ?? human(name) ?? 'Worked'

/** Plan tools draw their work in the plan and close under the reply, never as a tool group. */
const HIDDEN_TOOLS = new Set(['todo_write', 'update_plan', 'wrap_up'])
const bareTool = (name) => String(name ?? '').toLowerCase().split(/__|[.:]/).filter(Boolean).at(-1) ?? ''

export const textOf = (content) => (Array.isArray(content) ? content : []).map((b) => {
  if (typeof b === 'string') return b
  if (!b || typeof b !== 'object') return ''
  return b.kind === 'text' || b.type === 'text' ? String(b.text ?? '') : ''
}).filter(Boolean).join('\n').trim()

function argsOf(raw) {
  if (!raw) return {}
  if (typeof raw === 'object') return raw
  try { return JSON.parse(String(raw)) } catch { return {} }
}

function descriptionOf(args) {
  if (!args || typeof args !== 'object') return ''
  const d = args.description ?? args.desc ?? args.summary
  if (typeof d === 'string' && d.trim()) return d.trim()
  if (typeof args.command === 'string' && args.command.trim()) return args.command.trim().split('\n')[0].slice(0, 90)
  if (typeof args.path === 'string') return args.path.split('/').pop()
  if (typeof args.file_path === 'string') return args.file_path.split('/').pop()
  if (typeof args.query === 'string') return args.query
  return ''
}

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clipText = (value, max = 140) => {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

const textOfAny = (value) => {
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) return textOf(value)
  if (isPlainObject(value) && (value.kind === 'text' || value.type === 'text')) return String(value.text ?? '').trim()
  return ''
}

function errorMessageOf(value, depth = 0) {
  if (value == null || depth > 3) return ''
  if (typeof value === 'string') return value.trim()
  if (Array.isArray(value)) {
    for (const item of value) { const message = errorMessageOf(item, depth + 1); if (message) return message }
    return ''
  }
  if (!isPlainObject(value)) return ''
  for (const key of ['error', 'errors', 'message', 'detail', 'reason', 'stderr', 'output']) {
    if (value[key] == null || value[key] === '') continue
    const message = errorMessageOf(value[key], depth + 1)
    if (message) return message
  }
  return ''
}

const resultText = (root) => {
  if (!root || typeof root !== 'object') return ''
  for (const value of [root.content, root.result?.content, root.result, root.output?.content, root.output]) {
    const text = textOfAny(value)
    if (text) return text
  }
  return root.error ? (textOfAny(root.error) || errorMessageOf(root.error)) : ''
}

const isErrorOf = (root) => {
  if (!root || typeof root !== 'object') return false
  if (root.isError === true || root.is_error === true || root.ok === false) return true
  if (root.phase === 'error' || root.status === 'error') return true
  return root.error !== undefined && root.error !== null && root.error !== '' && root.error !== false
}

const ERROR_LINE_PREFIX = /^(?:Uncaught\s+)?(?:ToolCallError|ToolError|Error|TypeError|RangeError|SyntaxError|ReferenceError|AggregateError)\s*:\s*/i
const BARE_ERROR = /^(?:Uncaught\s+)?(?:ToolCallError|ToolError|Error|TypeError|RangeError|SyntaxError|ReferenceError|AggregateError)\s*:?\s*$/i
const STACK_FRAME = /^at\s+\S/
const STACK_PATH = /(?:file:\/\/)?(?:[A-Za-z]:)?(?:[\w.~@-]+\/)+[\w.@-]+\.(?:m?js|cjs|ts|tsx|jsx|json|py)(?::\d+(?::\d+)?)?/g
const STACK_PAREN = /\s+\((?:\/?[\w.@-]+\/)*[\w.@-]+\.(?:m?js|cjs|ts|tsx|jsx|json|py)(?::\d+(?::\d+)?)?\)/g

const looksLikeError = (text) => {
  const raw = String(text ?? '').trim()
  if (!raw) return false
  if (ERROR_LINE_PREFIX.test(raw) || /\bToolCallError\b/.test(raw)) return true
  if (/^(?:Traceback \(most recent call last\)|Caused by:)/m.test(raw)) return true
  return /(?:^|\n)\s*at\s+\S/.test(raw)
}

const looksLikeErrorValue = (value) => {
  if (value == null || typeof value !== 'object') return false
  if (Array.isArray(value)) return value.some(looksLikeErrorValue)
  if (value.isError === true || value.ok === false) return true
  if (value.error !== undefined && value.error !== null && value.error !== '' && value.error !== false) return true
  return Array.isArray(value.errors) && value.errors.length > 0
}

const parseJsonText = (text) => {
  const raw = String(text ?? '').trim()
  if (!raw || (raw[0] !== '{' && raw[0] !== '[')) return null
  try { return { value: JSON.parse(raw) } } catch { return null }
}

/** A broken or cut-off JSON blob is never shown raw; a plain line that merely starts with [ stays as text. */
const looksLikeJsonText = (text) => {
  const raw = String(text ?? '').trim()
  if (!raw) return false
  if (raw[0] === '{') return true
  if (raw[0] === '[') return raw.startsWith('[{') || raw.startsWith('["') || /^\[\s*\{/.test(raw)
  return false
}

/** One short human line for an error or stack trace: no stack paths, no ToolCallError:, no code fences, no JSON. */
function errorLine(raw, depth = 0) {
  let text = String(raw ?? '').replace(/\r\n?/g, '\n')
  text = text.replace(/```[^\n]*/g, '\n').replace(/```/g, '')
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)
  let line = ''
  for (const candidate of lines) {
    if (STACK_FRAME.test(candidate)) continue
    if (/^(?:Caused by|Traceback)\b/i.test(candidate)) continue
    if (/^File "/.test(candidate)) continue
    if (BARE_ERROR.test(candidate)) continue
    if (/^(?:file:\/\/|\/|[A-Za-z]:\\)/.test(candidate) && /\.(?:m?js|cjs|ts|tsx|jsx|json|py)(?::\d+){1,2}\)?$/.test(candidate)) continue
    line = candidate
    break
  }
  line = line.replace(ERROR_LINE_PREFIX, '').replace(/\bToolCallError\b\s*:?\s*/g, '')
    .replace(STACK_PATH, '').replace(STACK_PAREN, '').replace(/\s+/g, ' ').trim()
  if (depth < 2 && (line.startsWith('{') || line.startsWith('['))) {
    const parsed = parseJsonText(line)
    if (parsed) {
      const message = errorMessageOf(parsed.value)
      if (message) return errorLine(message, depth + 1)
      return 'Failed'
    }
  }
  if (!line || /^[{[]/.test(line)) return 'Failed'
  if (!/\bfailed\b/i.test(line) && !/^(?:error|could not|cannot|can't|unable)\b/i.test(line)) line = `Failed: ${line}`
  return clipText(line, 140)
}

const COUNT_WORDS = {
  items: 'item', item: 'item', data: 'item', results: 'result', result: 'result', rows: 'row', row: 'row',
  entries: 'entry', entry: 'entry', changes: 'change', change: 'change', writes: 'change', write: 'change',
  files: 'file', file: 'file', steps: 'step', step: 'step', tasks: 'task', task: 'task', todos: 'todo', todo: 'todo',
  matches: 'match', match: 'match',
}
const countWord = (key) => {
  const raw = String(key ?? '').toLowerCase()
  if (COUNT_WORDS[raw]) return COUNT_WORDS[raw]
  const text = raw.replace(/[_-]+/g, ' ').trim()
  if (!text) return 'item'
  if (text.endsWith('ies')) return `${text.slice(0, -3)}y`
  if (text.endsWith('s') && !text.endsWith('ss')) return text.slice(0, -1)
  return text
}

/** A JSON result becomes a short human line (a given summary or meaningful counts) or nothing at all. */
function jsonSummary(value) {
  if (value == null) return ''
  if (typeof value === 'string') return clipText(value, 160)
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'boolean') return value ? '' : 'Failed'
  if (Array.isArray(value)) return value.length ? `${value.length} ${countWord('items')}${value.length === 1 ? '' : 's'}` : ''
  if (!isPlainObject(value)) return ''
  for (const key of ['summary', 'message', 'text', 'say', 'note']) {
    const said = value[key]
    if (typeof said === 'string' && said.trim()) return clipText(said, 160)
  }
  const counts = new Map()
  for (const [key, item] of Object.entries(value)) {
    if (Array.isArray(item) && item.length) {
      const word = countWord(key)
      if (!counts.has(word)) counts.set(word, item.length)
    }
  }
  if (!counts.size) {
    for (const key of ['count', 'total', 'found', 'matches']) {
      const n = value[key]
      if (typeof n === 'number' && Number.isFinite(n) && n > 0) {
        const word = key === 'found' || key === 'matches' ? 'match' : 'item'
        if (!counts.has(word)) counts.set(word, n)
      }
    }
  }
  if (!counts.size) return ''
  const parts = [...counts.entries()].slice(0, 3).map(([word, n]) => `${n} ${word}${n === 1 ? '' : 's'}`)
  return clipText(parts.join(', '), 140)
}

/** The one readable line a folded tool group shows for a result; never raw JSON or a stack trace. */
export function cleanDetail(raw, { isError = false } = {}) {
  const text = String(raw ?? '').trim()
  if (!text) return ''
  const parsed = parseJsonText(text)
  if (parsed) {
    if (isError || looksLikeErrorValue(parsed.value)) {
      const message = errorMessageOf(parsed.value)
      return message ? errorLine(message) : 'Failed'
    }
    return jsonSummary(parsed.value)
  }
  if (isError || looksLikeError(text)) return errorLine(text)
  if (looksLikeJsonText(text)) return ''
  return text
}

/** The line above a run of tool calls: one title, or a short summary with repeats and the rest counted. */
export function groupTitle(tools) {
  const titles = (Array.isArray(tools) ? tools : [])
    .map((tool) => (typeof tool === 'string' ? tool : String(tool?.title ?? '')))
    .filter(Boolean)
  if (!titles.length) return ''
  if (titles.length === 1) return titles[0]
  const groups = new Map()
  for (const title of titles) {
    const seen = groups.get(title)
    if (seen) seen.count += 1
    else groups.set(title, { title, count: 1 })
  }
  const unique = [...groups.values()]
  const shown = unique.slice(0, 2).map((entry, i) => {
    const text = i === 0 ? entry.title : entry.title.charAt(0).toLowerCase() + entry.title.slice(1)
    return entry.count > 1 ? `${text} ×${entry.count}` : text
  })
  const shownCount = unique.slice(0, 2).reduce((sum, entry) => sum + entry.count, 0)
  const rest = titles.length - shownCount
  return `${shown.join(', ')}${rest > 0 ? ` +${rest}` : ''}`
}

/** Just enough of a long reply to stay a thread, not a wall; the full text is in the session. */
const shortSay = (text) => String(text ?? '').replace(/\n{3,}/g, '\n\n').trim()

const VIEWS = new Set(['deck', 'role', 'roles', 'choice', 'schedule'])
function deckParts(text) {
  const src = String(text ?? '')
  const re = /```([a-z][a-z-]*)[ \t]*([^\n]*)\n([\s\S]*?)```/g
  const out = []
  let at = 0
  let m
  while ((m = re.exec(src))) {
    if (!VIEWS.has(m[1].toLowerCase())) continue
    const before = src.slice(at, m.index).trim()
    if (before) out.push({ kind: 'say', text: shortSay(before) })
    out.push({ kind: 'view', lang: m[1].toLowerCase(), meta: String(m[2] ?? '').trim(), code: String(m[3] ?? '').trim() })
    at = m.index + m[0].length
  }
  const rest = src.slice(at).trim()
  if (rest) out.push({ kind: 'say', text: shortSay(rest) })
  return out.length ? out : (src.trim() ? [{ kind: 'say', text: src.trim() }] : [])
}

/** The prototype's thread items for one Session snapshot. */
export function threadItems({ order = [], node = () => undefined, running = false, staticThread = null, deck = false, browser = null } = {}) {
  const items = []
  let turn = null
  let tools = []
  let work = []
  let toolTurn = null
  const flush = () => {
    if (!tools.length) return
    items.push({
      kind: 'action', icon: 'check', text: groupTitle(tools),
      body: { kind: 'list', rows: tools.map((t, i) => ({ id: `${toolTurn}-${i}`, title: t.title, sub: t.sub, detail: t.detail })) },
    })
    tools = []
  }
  for (const key of order) {
    const n = node(key)
    if (!n) continue
    const t = n.location?.turn?.turn ?? n.data?.turn ?? null
    if (t !== null && t !== turn) { flush(); if (turn !== null) items.push({ kind: 'time', text: timeOf(n) }); turn = t }
    if (n.kind === 'user' || n.kind === 'steering') {
      const text = textOf(n.data?.content ?? n.data?.message?.content)
      // The app starts Hax's task chats with its own brief; that is Hax's instruction, not something the person said.
      if (text && !/\b(todo_write|update_plan|wrap_up)\b/.test(text) && !/^(Pack|Find and check|Prepare|Read the material)\b/.test(text)) items.push({ kind: 'you', text, copyText: text })
      continue
    }
    const data = n.data ?? n
    const isAssistant = n.kind === 'assistant' || n.kind === 'assistant-step' || (n.kind === 'message' && data.role === 'assistant')
    if (isAssistant) {
      const lists = [data.blocks, data.message?.blocks, data.message?.content, data.content]
      const blocks = lists.find((x) => Array.isArray(x) && x.length) ?? []
      const text = textOf(blocks)
      if (text) items.push(...deckParts(text).map((part) => ({ ...part, copyText: text })))
      continue
    }
    if (n.kind === 'turn-error' || data.kind === 'turn-error') {
      items.push({ kind: 'error', text: String(data.message ?? data.code ?? 'Hax stopped before it could finish.') })
      continue
    }
    if (n.kind === 'tool-call' || n.kind === 'tool' || n.kind === 'tool-result') {
      const root = data.root ?? data
      if (root) {
        const name = root.name ?? root.call?.name ?? root.toolName ?? root.tool ?? ''
        if (HIDDEN_TOOLS.has(bareTool(name))) continue
        toolTurn = t
        const title = words(name)
        const isError = isErrorOf(root)
        work.push(title)
        tools.push({
          title,
          sub: descriptionOf(argsOf(root.argsRaw ?? root.args)) || (root.phase === 'preparing' ? 'Getting ready' : isError ? 'Failed' : 'Done'),
          detail: cleanDetail(resultText(root), { isError }),
        })
      }
    }
  }
  flush()
  if (browser?.active && browser.actions?.length) items.push({ kind: 'browser', browser })
  if (running) {
    const steps = work.length ? [work[work.length - 1]] : ['Reading your message']
    items.push({ kind: 'live', title: 'Hax is working', steps })
  }
  if (!order.length && !running && staticThread?.items?.length) return staticThread.items
  return items
}

function timeOf(n) {
  const ms = n.data?.time ?? n.time
  if (!ms) return 'Earlier'
  const d = new Date(ms)
  const today = new Date()
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

/** The composer's line: one short, plain instruction to Hax. */
export const sendWords = (text) => String(text ?? '').trim()
