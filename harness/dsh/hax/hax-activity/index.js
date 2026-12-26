// hax-activity: one masked JSON line per tool call (HaxJobs Plan 007, slice 2; more detail 2026-11-14).
//
// The owner and Claude read `logs/hax/YYYY-MM-DD.jsonl` to see every tool call Hax makes.
// One line per call, append only:
//
//   {"ts":"2026-11-14T21:23:04.924Z","session":"session-10f7...","call":"call_00_...",
//    "tool":"mcp__browser__list_pages","input":"{}","decision":"allow","ok":true,
//    "result":"1: https://job-boards.eu.greenhouse.io/example-company/jobs/1234567890 [selected]",
//    "ms":41,"gap_ms":2310}
//
// What each field is for (owner, 2026-11-14: "add better descriptive and traceable logs"):
//   session, call  where the full record is. DSH keeps every session whole in
//                  ~/.dsh/sessions/<workspace>/<session>/session.v4.jsonl.zstd and shows it in the
//                  app's Trajectory tab; the call id finds this exact call there.
//   input, result  what was asked and the first words of what came back (error, if it failed).
//   ms             how long the tool took.
//   gap_ms         how long since the same session's previous call ended: the model deciding
//                  what to do next. A session's first call has none.
//   decision       allow or deny. hj-policy was taken out of the bundle on 2026-11-14 (owner: "for
//                  now it's in development, sandbox and policy is a blocker"), so a deny now comes
//                  only from DSH itself or a plugin added later. The waterfall wrapping below still
//                  records one if it happens.
//
// How it sees a denial: `tools/pre-execute` is a waterfall. This plugin's listener wraps the ones
// registered after it, so `await next()` returns what they decided, and the line is written from
// `tools/result`, which the runtime emits for denied calls too. If an earlier listener denies
// before this one runs, the decision is read from the refusal text.
//
// Masking: email addresses, phone-like numbers, and anything that looks like a key or token
// (sk-..., ghp_..., xox..., AKIA..., a JWT, a labelled secret, or 32 or more letters and
// digits in a row), in the input, the result and the error alike.
//
// Logging never blocks or breaks a call: every write is inside try/catch, and the plugin
// never returns a decision of its own.
import { appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const name = 'hax-activity'
export const MAX_INPUT = 240
export const MAX_ERROR = 300
export const MAX_RESULT = 200
const MAX_PENDING = 500
const MAX_SESSIONS = 200

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/g
const SK_KEY = /\bsk-[A-Za-z0-9_-]{8,}/g
const GITHUB_KEY = /\b(?:gh[pousr]_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,})/g
const SLACK_KEY = /\bxox[baprs]-[A-Za-z0-9-]{8,}/g
const AWS_KEY = /\bAKIA[0-9A-Z]{12,}\b/g
const JWT = /\beyJ[\w-]{6,}\.[\w-]{6,}\.[\w-]{6,}/g
const LABELLED_SECRET = /\b(?:bearer|token|api[_-]?key|apikey|secret|password|passwd|pwd)\b\s*[:=]?\s*["']?[^\s"',;)]+/gi
const LONG_RUN = /\b[A-Za-z0-9_+=]{32,}\b/g
// A phone-like number needs at least nine digits, so dates such as 2026-11-04 stay readable.
const PHONE_LIKE = /\+?\d[\d ()-]{8,}\d/g
const DENIED = /^\s*(?:Error:\s*)?(?:(?:denied|blocked)\b|refused \()/i

// Fields a person reads first, in the order they are most informative.
const FIELDS = ['command', 'url', 'file_path', 'path', 'pattern', 'query', 'description', 'prompt', 'plan', 'task', 'name']

const digits = (text) => (text.match(/\d/g) || []).length

export function mask(text) {
  return String(text ?? '')
    .replace(EMAIL, '<email>')
    .replace(SK_KEY, '<key>')
    .replace(GITHUB_KEY, '<key>')
    .replace(SLACK_KEY, '<key>')
    .replace(AWS_KEY, '<key>')
    .replace(JWT, '<key>')
    .replace(LABELLED_SECRET, '<secret>')
    .replace(LONG_RUN, '<key>')
    .replace(PHONE_LIKE, (match) => (digits(match) >= 9 ? '<number>' : match))
}

const cut = (text, limit) => (text.length > limit ? `${text.slice(0, Math.max(0, limit - 3))}...` : text)

export function shortInput(args, limit = MAX_INPUT) {
  let raw = ''
  try {
    if (typeof args === 'string') raw = args
    else if (args && typeof args === 'object') {
      for (const field of FIELDS) {
        const value = args[field]
        if (typeof value === 'string' && value.trim()) { raw = value; break }
      }
      if (!raw) {
        const compact = JSON.stringify(args)
        raw = compact && compact !== '{}' ? compact : ''
      }
    }
  } catch { raw = '' }
  try {
    return cut(mask(raw).replace(/\s+/g, ' ').trim(), limit)
  } catch { return '' }
}

// The log file for one line: HAX_ACTIVITY_LOG, then config.log, then config.logDir, then
// logs/hax/YYYY-MM-DD.jsonl under the working folder.
export function createRecorder(config = {}, { env = process.env, now = () => new Date() } = {}) {
  const file = (at = now()) => {
    const direct = (env && env.HAX_ACTIVITY_LOG) || config.log
    if (direct) return String(direct)
    const dir = config.logDir ? String(config.logDir) : join(process.cwd(), 'logs', 'hax')
    return join(dir, `${at.toISOString().slice(0, 10)}.jsonl`)
  }
  const append = (entry) => {
    try {
      const target = file()
      mkdirSync(dirname(target), { recursive: true })
      appendFileSync(target, `${JSON.stringify(entry)}\n`)
      return true
    } catch { return false }
  }
  return { file, append }
}

function resultText(result) {
  try {
    if (result && result.error && result.error.message) return String(result.error.message)
    if (result && result.error && result.error.info && result.error.info.reason) return String(result.error.info.reason)
    if (Array.isArray(result && result.content)) {
      return result.content
        .map((block) => (typeof block === 'string' ? block : block && block.type === 'text' ? block.text : ''))
        .join(' ')
        .trim()
    }
  } catch { /* a result we cannot read is only worth an empty text */ }
  return ''
}

const callKey = (exec) => String((exec && exec.callId) ?? '')

export function apply(ctx, config = {}) {
  const recorder = createRecorder(config)
  const pending = new Map()
  // When each session's last call ended, for gap_ms.
  const lastEnd = new Map()
  // A rehearsal's child run is given HJ_TRY_ID, so every line it writes says which try it
  // belongs to (review R30; AGENTS.md, Rehearsals). An ordinary session has no tag.
  const tryId = String(process.env.HJ_TRY_ID ?? '').trim()

  ctx.on('tools/pre-execute', async (exec, next) => {
    const started = Date.now()
    const base = {}
    try {
      base.tool = String((exec && exec.name) ?? 'unknown')
      const session = exec && exec.agent && exec.agent.id
      if (session) base.session = String(session)
      base.input = shortInput(exec && exec.arguments)
    } catch { /* an input we cannot read costs only the input field */ }

    let decision = { kind: 'deny', reason: 'the pre-execute chain threw before it decided' }
    try {
      decision = await next()
      return decision
    } finally {
      try {
        if (pending.size >= MAX_PENDING) pending.delete(pending.keys().next().value)
        pending.set(callKey(exec), {
          ...base,
          started,
          denied: !decision || decision.kind !== 'allow',
          reason: decision && decision.kind === 'deny' ? decision.reason : undefined,
        })
      } catch { /* never break a call */ }
    }
  })

  ctx.on('tools/result', (exec, result) => {
    try {
      const key = callKey(exec)
      const seen = pending.get(key)
      if (seen !== undefined) pending.delete(key)
      const text = resultText(result)
      const denied = seen ? seen.denied : DENIED.test(text)
      const okay = !(result && result.isError === true)

      const ended = Date.now()
      const line = { ts: new Date(ended).toISOString() }
      const session = (seen && seen.session) || (exec && exec.agent && exec.agent.id && String(exec.agent.id)) || ''
      if (session) line.session = session
      if (tryId) line.try = tryId
      if (key) line.call = key
      line.tool = (seen && seen.tool) || String((exec && exec.name) ?? 'unknown')
      line.input = seen ? seen.input : shortInput(exec && exec.arguments)
      line.decision = denied ? 'deny' : 'allow'
      const clean = (raw, limit) => cut(mask(raw).replace(/\s+/g, ' ').trim(), limit)
      if (okay) {
        line.ok = true
        const said = clean(text, MAX_RESULT)
        if (said) line.result = said
      } else {
        line.ok = false
        line.error = clean(text || (seen && seen.reason) || 'the call failed', MAX_ERROR)
      }
      line.ms = seen ? Math.max(0, ended - seen.started) : 0
      if (session) {
        const before = lastEnd.get(session)
        if (before !== undefined && seen) line.gap_ms = Math.max(0, seen.started - before)
        lastEnd.delete(session)
        if (lastEnd.size >= MAX_SESSIONS) lastEnd.delete(lastEnd.keys().next().value)
        lastEnd.set(session, ended)
      }
      recorder.append(line)
    } catch { /* never break a call */ }
  })
}
