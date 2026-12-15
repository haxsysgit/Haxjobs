// Plan 029: Hax's thread from DSH's own session events. The chat surface keeps the event window, the stream and the
// tool results; this module turns the same nodes into the prototype's short items: the person's line, Hax's say, and
// one foldable row for each turn's work. No view keeps what the person did only in component state.
const WORDS = {
  run_code: 'Ran a check', bash: 'Ran a command', read: 'Read a file', edit: 'Changed a file', write: 'Wrote a file',
  web_search: 'Searched the web', web_fetch: 'Read a page', job_output: 'Checked a job', todo_write: 'Listed the steps',
  mcp__hj__model_get: 'Read your record', mcp__hj__model_find: 'Searched your record', mcp__hj__model_add: 'Added to your record',
  mcp__hj__posting_save: 'Saved the advert', mcp__hj__posting_gates: 'Checked the gates', mcp__hj__profile_route: 'Matched the line',
  mcp__hj__profile_gate: 'Checked the hours and pay', mcp__hj__assess_facts: 'Read the advert', mcp__hj__assess_gates: 'Checked the gates',
  mcp__hj__assess_score: 'Scored it', mcp__hj__assess_commit: 'Recorded the score', mcp__hj__timeline_add: 'Wrote the record',
  mcp__hj__log_entry: 'Wrote the log', mcp__hj__profile_list: 'Read your lines', mcp__hj__onboard_first: 'Found the first three',
  mcp__hj__mail_search: 'Searched the mail', mcp__hj__mail_thread: 'Read a mail thread', mcp__hj__mail_message: 'Read a message',
  mcp__hj__mail_attachment: 'Saved an attachment', mcp__hj__mail_labels: 'Read the mail labels', mcp__hj__mail_label_create: 'Created a mail label',
  mcp__hj__mail_file: 'Filed mail', mcp__hj__mail_draft: 'Drafted a reply', mcp__hj__mail_notify: 'Sent your notification',
  mcp__hj__mail_live: 'Read new mail', mcp__hj__mail_review: 'Sorted mail', mcp__hj__mail_decide: 'Settled a message',
}

const human = (name) => String(name ?? '').replace(/^mcp__hj__/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const words = (name) => WORDS[name] ?? human(name) ?? 'Worked'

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

const resultText = (root) => {
  if (!root || typeof root !== 'object') return ''
  return textOf(root.content ?? root.result?.content ?? root.result)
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
      kind: 'action', icon: 'check', text: tools.length === 1 ? tools[0].title : `Did ${tools.length} things`,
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
      if (text && !/\btodo_write\b/.test(text) && !/^(Pack|Find and check|Prepare|Read the material)\b/.test(text)) items.push({ kind: 'you', text, copyText: text })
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
        toolTurn = t
        work.push(words(root.name))
        tools.push({
          title: words(root.name),
          sub: descriptionOf(argsOf(root.argsRaw ?? root.args)) || (root.phase === 'preparing' ? 'Getting ready' : 'Done'),
          detail: resultText(root),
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
