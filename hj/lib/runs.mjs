// How Hax's runs went (Plan 053b slice 2): made by code, each time it is asked for, from the chats DSH saves. Nothing is written, so there
// is no record for Hax to change. It counts, and holds no message, page, command output or name: only a tool of ours says why it refused, with
// everything quoted, every address, number and path taken out.
//
//   runsOf(root, { days })    one line per turn
//   summary(root, { days })   the whole: times, faults that come back, tools that never work, versions of Hax, what the person put right
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { readChats, turnsOf } from './dsh-chats.mjs'

const DAY = 24 * 60 * 60 * 1000
export const DAYS = 30
const day = (ms) => new Date(ms).toISOString().slice(0, 10)
const middle = (a, at = 0.5) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * at))] : null }
const bare = (tool) => tool.replace(/^mcp__hj__/, '')
const PLAIN = new Set(['read', 'write', 'edit', 'apply_patch', 'glob', 'grep', 'update_plan', 'todo_write'])

/** Why a call failed, in words safe to keep. A tool that can repeat a page, a mail or a command's output only gets "failed". */
export function faultWords(tool, said) {
  const text = String(said ?? '').replace(/\s+/g, ' ').replace(/^Error: /, '').trim()
  // The name of a skill is ours, and it is the whole point of this refusal.
  if (tool === 'skill') return /^skill "[\w:-]+" is [a-z ]+/.exec(text)?.[0] ?? 'failed'
  if (tool === 'run_code') return /^code run failed \([a-z -]+\)/.exec(text)?.[0] ?? 'failed'
  const ours = tool.startsWith('mcp__hj__')
  if (!ours && !PLAIN.has(tool)) return 'failed'
  // From the first quote mark to the last, because a quoted advert can hold quotes of its own. An odd one out takes the rest.
  const quoted = text.replace(/[“”`]/g, '"'), marks = quoted.split('"').length - 1
  const clean = quoted.replace(marks % 2 ? /".*$/ : /".*"/, '"…"')
  // What a file tool says after a colon can hold a file's name.
  return (ours ? clean.replace(`${bare(tool)} refused: `, '') : clean.split(':')[0])
    .replace(/\bhttps?:\/\/\S+/g, '<link>').replace(/\S+@\S+/g, '<address>')
    .replace(/\b\d{4}-\d{2}-\d{2}-[a-z0-9-]+/g, '<job>')
    .replace(/\b([a-z_]+)\/[a-z0-9-]+([.#][\w-]+)*/g, '$1/…')
    .replace(/(^|\s)(~|\.{0,2})?\/\S+/g, '$1<path>')
    .replace(/\d+/g, '#').slice(0, 160).trim() || 'failed'
}

function record(chat, t) {
  const seen = new Set()
  let again = 0
  for (const c of t.calls) { const k = `${c.tool} ${c.key}`; if (seen.has(k)) again++; seen.add(k) }
  // A program that stopped because a call inside it was refused, and the calls that stopped with it, are the same fault: counted once.
  const faults = t.calls.filter((c) => c.failed && !c.innerFailed && !c.stopped).map((c) => ({ tool: bare(c.tool), why: faultWords(c.tool, c.said), at: c.at }))
  return {
    chat, at: new Date(t.start).toISOString(), who: t.who, hax: t.hax, minutes: Math.round((t.end - t.start) / 6000) / 10, steps: t.steps,
    calls: t.calls.length, refused: faults.length, same_again: again, retries: t.retries,
    opened_with: t.usage[0]?.in ?? null, tokens_in: t.usage.reduce((a, u) => a + u.in, 0), tokens_out: t.usage.reduce((a, u) => a + u.out, 0),
    ended: t.ended, faults,
  }
}

function gather(root, { days = DAYS, now = new Date() } = {}) {
  if (!Number.isFinite(days) || days <= 0) throw new Error('runs: days must be a number above 0')
  const from = now.getTime() - days * DAY
  const { chats, notRead } = readChats(root, { since: from })
  const runs = [], calls = []
  for (const chat of chats) {
    for (const t of turnsOf(chat)) {
      if (t.start < from) continue
      runs.push(record(chat.id, t))
      for (const c of t.calls) if (c.failed !== null && !c.stopped) calls.push({ tool: bare(c.tool), at: c.at, ok: !c.failed, chat: chat.id })
    }
  }
  runs.sort((a, b) => a.at.localeCompare(b.at) || a.chat.localeCompare(b.chat))
  return { runs, calls, notRead, from }
}

export function runsOf(root, opts = {}) {
  const { runs, notRead } = gather(root, opts)
  return { runs, not_read: notRead }
}

/** The same fault on two days, or three times in one. The ones met on most days come first. */
function comingBack(runs, calls) {
  const seen = new Map()
  for (const r of runs) for (const f of r.faults) {
    const k = `${f.tool} | ${f.why}`, q = seen.get(k) ?? { tool: f.tool, why: f.why, at: [], chats: new Set() }
    q.at.push(f.at); q.chats.add(r.chat); seen.set(k, q)
  }
  return [...seen.values()].map((q) => {
    const last = Math.max(...q.at)
    return { tool: q.tool, why: q.why, times: q.at.length, days: new Set(q.at.map(day)).size, first: day(Math.min(...q.at)), last: day(last),
      worked_since: calls.filter((c) => c.tool === q.tool && c.ok && c.at > last).length, chats: [...q.chats].slice(0, 5) }
  }).filter((q) => q.days >= 2 || q.times >= 3)
    .sort((a, b) => b.days - a.days || b.times - a.times || a.tool.localeCompare(b.tool))
}

const jsonLines = (file) => {
  if (!existsSync(file)) return []
  return readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { const e = JSON.parse(l); return e && typeof e === 'object' ? [e] : [] } catch { return [] } })
}

/** What the person put right, as far as code can see it: which rule, which fact, which approval. Never their words. */
function putRight(root, from) {
  const out = []
  try {
    for (const r of JSON.parse(readFileSync(join(root, 'campaign', 'rules.json'), 'utf8')).rules ?? []) if (r?.agreed?.on) out.push({ on: r.agreed.on, kind: 'rule made', what: r.id })
  } catch { /* no rules yet */ }
  for (const c of jsonLines(join(root, 'model', 'CHANGES.jsonl'))) {
    if (c.action === 'corrected' && String(c.source).startsWith('source/owner-')) out.push({ on: c.date, kind: 'fact corrected', what: (c.paths ?? []).join(', ') })
  }
  for (const a of jsonLines(join(root, 'campaign', 'actions', 'approvals.jsonl'))) if (a.event === 'declined') out.push({ on: String(a.at).slice(0, 10), kind: 'approval refused', what: a.id })
  return out.filter((x) => typeof x.on === 'string' && x.on >= day(from)).sort((a, b) => b.on.localeCompare(a.on))
}

export function summary(root, opts = {}) {
  const { runs, calls, notRead, from } = gather(root, opts)
  const turns = {}
  for (const who of ['hax', 'track agent', 'helper']) {
    const R = runs.filter((r) => r.who === who)
    if (R.length) turns[who] = { count: R.length, minutes_half_under: middle(R.map((r) => r.minutes)), minutes_nine_in_ten_under: middle(R.map((r) => r.minutes), 0.9), steps_half_under: middle(R.map((r) => r.steps)), with_the_same_call_again: R.filter((r) => r.same_again).length }
  }
  const tools = new Map()
  for (const c of calls) { const q = tools.get(c.tool) ?? { calls: 0, ok: 0 }; q.calls++; if (c.ok) q.ok++; tools.set(c.tool, q) }
  const versions = new Map()
  for (const r of runs) if (r.hax) {
    const v = versions.get(r.hax) ?? { hax: r.hax, first: r.at.slice(0, 10), last: '', turns: 0, calls: 0, refused: 0 }
    v.last = r.at.slice(0, 10); v.turns++; v.calls += r.calls; v.refused += r.refused; versions.set(r.hax, v)
  }
  const ended = {}
  for (const r of runs) ended[r.ended] = (ended[r.ended] ?? 0) + 1
  return {
    from: day(from), chats: new Set(runs.map((r) => r.chat)).size, not_read: notRead, turns, ended,
    calls: runs.reduce((a, r) => a + r.calls, 0), refused: runs.reduce((a, r) => a + r.refused, 0), opened_with_half_under: middle(runs.map((r) => r.opened_with).filter((x) => x !== null)),
    faults: comingBack(runs, calls),
    never_worked: [...tools].filter(([, q]) => q.calls >= 3 && !q.ok).map(([tool, q]) => ({ tool, calls: q.calls })).sort((a, b) => b.calls - a.calls),
    versions: [...versions.values()].reverse(), put_right: putRight(root, from),
  }
}
