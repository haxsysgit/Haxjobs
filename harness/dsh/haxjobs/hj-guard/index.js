// hj-guard: the smallest safety part (Plan 054, "the core"). It does two things.
//
// 1. While a safety part (`kind: safety` in harness/dsh/surfaces.json) is not working, Hax is limited: it can read the record and
//    the code, look at its own parts, try one again and talk. Everything else is refused, whatever mode the chat is in, and
//    nothing Hax runs can write a file. Hax is told to say so in every reply.
// 2. It says how every part of HaxJobs is doing: to Hax (haxjobs_parts), to the window (/haxjobs/parts) and to serve.mjs.
//
// It looks at Cordis' own state of each part on every call, so a part that breaks later counts at once, and so does one that is
// mended. It uses nothing of ours, on purpose: a fault in the engine that takes the safety rules down must not take this down too.
// serve.mjs opens HaxJobs only when this has said it is ready. Hax never changes this file.
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { selfParts } from './self.mjs'

export const name = 'hj-guard'
export const inject = ['loader']
export const ROUTE = '/haxjobs/parts'
/** The calls let through while Hax is limited, for hj-policy, which would otherwise refuse everything when it cannot read its rules. */
export const PASSED = Symbol.for('haxjobs.guard.passed')

const require = createRequire(import.meta.url)
const SOURCE_ROOT = resolve(import.meta.dirname, '..', '..', '..', '..')
const CODE = existsSync(join(SOURCE_ROOT, 'harness', 'dsh', 'surfaces.json')) ? realpathSync(SOURCE_ROOT) : realpathSync(resolve(import.meta.dirname, '..'))
const runtimeFile = (name) => { try { return require.resolve(`@haxjobs/dsh-runtime/${name}`) } catch { return join(SOURCE_ROOT, 'harness', 'dsh', name) } }
const STATES = ['waiting', 'starting', 'working', 'failed', 'stopped', 'stopping']

/** What Hax may still use. The hj tools here read the person's own record, and none of them brings in words from outside, such as mail or a web page. */
export const STILL_ALLOWED = new Set([
  // Every tool Hax calls is called from a program in run_code; each call inside it is judged here on its own.
  'run_code', 'update_plan', 'wrap_up', 'todo_write', 'ask_user_question', 'skill', 'haxjobs_parts', 'haxjobs_part_restart', 'haxjobs_self',
  ...['brief', 'next', 'timeline_status', 'model_get', 'model_find', 'model_status', 'document_list', 'document_text', 'contact_show', 'contact_due',
    'rules_list', 'saved_list', 'hold_list', 'strategy_list', 'strategy_show', 'case_show', 'profile_list', 'site_find', 'app_settings', 'team_review',
    // The one write: a line in the work log, so what Hax finds out about the fault is kept.
    'log_entry'].map((t) => `mcp__hj__${t}`),
])
const OFF_LIMITS = /(^|\/)(\.git|\.ssh|\.env[^/]*|\.?secrets(\.env)?|authority|backups|\.?credentials\.(json|yaml)|gmail-[^/]*|redact\.local\.txt)(\/|$)/i

/** Whether a file may be read while Hax is limited: inside the person's folder or the code, by its real place, and never a secret. */
export function mayRead(path, { cwd, roots }) {
  if (typeof path !== 'string' || !path) return false
  let real
  try { real = realpathSync(isAbsolute(path) ? path : resolve(cwd, path)) } catch { return false }
  return roots.some((root) => {
    const rel = relative(root, real)
    return !rel.startsWith('..') && !isAbsolute(rel) && !OFF_LIMITS.test(rel)
  })
}

/** Why a call is refused while Hax is limited, or null. */
export function limitedRefusal({ tool, args = {}, cwd, roots }) {
  if (args.sandbox_permissions) return 'nothing may run with wider access'
  if (STILL_ALLOWED.has(tool)) return null
  if (tool === 'read' && mayRead(args.file_path ?? args.path, { cwd, roots })) return null
  if (tool === 'glob' && mayRead(args.path ?? cwd, { cwd, roots }) && !/^[/~]|\.\./.test(String(args.pattern ?? ''))) return null
  // DSH's search looks in hidden and ignored files too, so a whole folder could bring up a secret: one named file only.
  if (tool === 'grep' && args.path && mayRead(args.path, { cwd, roots }) && isFile(resolve(cwd, args.path))) return null
  return 'it is not one of the few things that are safe without those rules'
}

const isFile = (path) => { try { return statSync(path).isFile() } catch { return false } }

const oneLine = (error) => String(error?.message ?? error ?? '').split('\n')[0].slice(0, 300)

/** One part as it is now. `entry` is the Loader's own record of it. */
function look(entry) {
  if (!entry) return { state: 'missing' }
  try { if (entry.disabled) return { state: 'off' } } catch (error) { return { state: 'failed', error: oneLine(error) } }
  const fiber = entry.fiber
  if (!fiber) return entry._initTask ? { state: 'starting' } : { state: 'failed' }
  const state = STATES[fiber.state] ?? 'failed'
  if (state === 'working') {
    // A part can run and still not do its work. One that can tell exports `health(config)`: why it is not well, or null.
    let why = null
    try { why = entry.moduleNamespace?.health?.(fiber.effectiveConfig ?? {}) ?? null } catch (error) { why = error }
    return why ? { state: 'failed', error: oneLine(why) } : { state }
  }
  if (state !== 'waiting') return { state }
  return { state, waits_for: Object.keys(fiber.inject ?? {}).filter((s) => fiber.ctx.get(s) === undefined) }
}

/** The reason a part failed, in its own words. Node keeps the error of a file that did not load and gives it again. */
async function reasonOf(entry) {
  try {
    if (entry?.fiber) await entry.fiber.await()
    else await entry?.parent.tree.import(entry.options.name)
  } catch (error) { return oneLine(error) }
  return null
}

/** The words Hax is given while it is limited. */
export const limitedWords = (down) => (down.length ? `HaxJobs is limited right now. ${down.map((p) => `"${p.label}" (${p.id}) is not working`).join(' and ')}, and it holds your safety rules.

- Begin every reply by telling the person, in one plain sentence, that you are limited and what that stops. Do this each time, until this message is gone.
- You can still read their record, talk, plan and advise. You cannot change their record, send, apply, open a site or run a command, and nothing you run can change a file. The work log (log_entry) is the one thing you can still write. A refusal here is not a fault to work round.
- haxjobs_parts says which part is down and why. haxjobs_part_restart tries it again. If that does not mend it, say what you found, in words they can use, and that Settings, Parts of HaxJobs, can try again or go back to the version before.` : '')

export function apply(ctx, config = {}) {
  const register = JSON.parse(readFileSync(config.register ?? runtimeFile('surfaces.json'), 'utf8'))
  const authority = JSON.parse(readFileSync(config.authority ?? runtimeFile('creator-authority.json'), 'utf8'))
  const safety = register.rows.filter((r) => r.kind === 'safety' && r.id !== name)
  if (!safety.length) throw new Error('the list of parts names no safety part')
  const entries = () => new Map([...ctx.loader.entries()].map((e) => [e.options.id, e]))
  const down = () => { const all = entries(); return safety.filter((r) => look(all.get(r.id)).state !== 'working') }
  const roots = () => { try { return [CODE, realpathSync(config.workspace)] } catch { return [CODE] } }

  const parts = async () => {
    const all = entries()
    return Promise.all(register.rows.filter((r) => all.has(r.id) || r.kind === 'safety').map(async (r) => {
      const now = look(all.get(r.id))
      const error = now.error ?? (now.state === 'failed' ? await reasonOf(all.get(r.id)) : null)
      return { id: r.id, kind: r.kind, label: r.label, without: r.without, ...now, ...(error ? { error } : {}) }
    }))
  }
  const restart = async (id) => {
    const row = register.rows.find((r) => r.id === id)
    const entry = row && entries().get(id)
    if (!entry) throw new Error(`there is no part called ${id}`)
    const before = look(entry).state
    if (before === 'working' || before === 'off') return { id, label: row.label, state: before }
    try { await (entry.fiber ? entry.fiber.restart() : entry.refresh()) } catch { /* its state says it below */ }
    return (await parts()).find((p) => p.id === id)
  }

  const passed = globalThis[PASSED] = new WeakSet()
  // First in line, so a refusal here is the one Hax reads.
  ctx.on('tools/pre-execute', async (exec, next) => {
    const off = down()
    if (!off.length) return next()
    const cwd = exec.agent?.session?.header?.cwd ?? config.workspace ?? CODE
    const why = limitedRefusal({ tool: exec.name, args: exec.arguments ?? {}, cwd, roots: roots() })
    if (!why) { passed.add(exec); return next() }
    return { kind: 'deny', reason: `Refused (limited): ${off.map((p) => p.label).join(' and ')} is not working, and ${why}. Tell the person you are limited, and what you wanted to do. haxjobs_parts says what is wrong.` }
  }, { prepend: true })

  // DSH asks this one place how far a run may write, for every tool. While Hax is limited the answer is: nowhere.
  ctx.inject(['sandboxPolicy'], (inner) => {
    const service = inner.sandboxPolicy
    const usual = service.resolve
    inner.effect(() => {
      service.resolve = function resolvePolicy(request) {
        const policy = usual.call(this, request)
        return down().length ? { ...policy, mode: 'read-only', additionalWritableRoots: undefined } : policy
      }
      return () => { service.resolve = usual }
    })
  })

  ctx.inject(['systemPrompt'], (inner) => {
    inner.systemPrompt.section({ name: 'haxjobs:limited', order: 1, interpolate: false, text: () => limitedWords(down()), replacement: 'Which parts of HaxJobs work has changed. This replaces the earlier message about being limited; when it is empty, you are not limited any more.' })
  })

  const said = { schema: { type: 'object', additionalProperties: true }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 1) }] }
  const card = (title) => (args) => ({ card: 'generic', title, kind: 'other', rawInput: args })
  ctx.inject(['tools'], (inner) => {
    inner.effect(() => inner.tools.register({
      name: 'haxjobs_parts', output: said, presentCall: card('Look at the parts of HaxJobs'),
      description: 'What HaxJobs is made of and how each part is doing: its kind (core, safety, machinery, window, background), its state, why it failed, and what is lost without it. Use it when something of yours does not work, or when the person asks what is wrong with the app. Reads only.',
      parameters: { type: 'object', properties: { all: { type: 'boolean', description: 'Every part. Without it, only the ones that are not working.' } }, additionalProperties: false },
      async execute(args) {
        const list = await parts()
        const wrong = list.filter((p) => !['working', 'off'].includes(p.state))
        return { limited: down().length > 0, working: list.length - wrong.length, not_working: wrong, ...(args?.all ? { parts: list, kinds: register.kinds } : {}) }
      },
    }))
    inner.effect(() => inner.tools.register({
      name: 'haxjobs_part_restart', output: said, presentCall: card('Try a part of HaxJobs again'),
      description: 'Try one part of HaxJobs that is not working again, by its id from haxjobs_parts. A part that works is left alone. Says how the part is afterwards.',
      parameters: { type: 'object', properties: { id: { type: 'string', description: 'The part\'s id, such as hj-policy.' } }, required: ['id'], additionalProperties: false },
      execute: (args) => restart(args.id),
    }))
    inner.effect(() => inner.tools.register({
      name: 'haxjobs_self', output: said, presentCall: card('See what HaxJobs is made of'),
      description: 'What HaxJobs is made of: each part, the file or package that holds it, its kind, and which row of the what-Hax-may-change table it falls under. Use cordis_inspect to see what DSH loaded for a part. Reads only. A part with no row in the table is an error.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
      async execute() {
        const live = await parts()
        const states = Object.fromEntries(live.map((part) => [part.id, part.state]))
        return selfParts({ surfaces: register, authority, states })
      },
    }))
  })

  ctx.inject(['webServer'], (inner) => {
    inner.effect(() => inner.webServer.register({ kind: 'exact', path: ROUTE, handler: async (req, res) => {
      const send = (status, body) => { res.statusCode = status; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)) }
      const host = String(req.headers.host ?? '').toLowerCase()
      const site = req.headers['sec-fetch-site']
      const ours = new RegExp(`^(127\\.0\\.0\\.1|localhost|\\[::1\\]):${inner.webServer.port}$`).test(host)
      if (!ours || (req.headers.origin && req.headers.origin.toLowerCase() !== `http://${host}`) || (site && site !== 'same-origin' && site !== 'none')) return send(403, { ok: false, error: 'only the HaxJobs window may ask' })
      try {
        if (req.method === 'GET') return send(200, { ok: true, data: { limited: down().map((p) => ({ id: p.id, label: p.label })), kinds: register.kinds, parts: await parts() } })
        if (req.method !== 'POST') return send(405, { ok: false, error: 'GET or POST only' })
        let text = ''
        for await (const chunk of req) { text += chunk; if (text.length > 1000) return send(413, { ok: false, error: 'too long' }) }
        return send(200, { ok: true, data: await restart(JSON.parse(text).restart) })
      } catch (error) { return send(400, { ok: false, error: oneLine(error) }) }
    } }))
  })

  // For serve.mjs, which reads what the app prints: that this is in place, and then how the parts came up.
  console.log('hj-guard: ready')
  const began = Date.now()
  let looking = false
  const timer = setInterval(async () => {
    if (looking) return
    looking = true
    const list = await parts().catch(() => null)
    looking = false
    // Parts wait for each other while HaxJobs starts, so one that waits is only wrong when it still waits at the end.
    if (!list || (list.some((p) => p.state === 'starting' || p.state === 'waiting') && Date.now() - began < 20_000)) return
    clearInterval(timer)
    const wrong = list.filter((p) => !['working', 'off'].includes(p.state))
    for (const p of wrong) console.log(`hj-guard: ${p.kind} part ${p.id} is ${p.state}: ${p.error ?? (p.waits_for?.length ? `waits for ${p.waits_for.join(', ')}` : 'no reason given')}`)
    console.log(`hj-guard: ${wrong.length ? `${wrong.length} parts are not working` : 'every part is working'}`)
  }, 500)
  ctx.effect(() => () => clearInterval(timer))
}
