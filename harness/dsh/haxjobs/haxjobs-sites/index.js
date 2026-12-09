// haxjobs-sites: the site adapters as one HaxJobs tool (Plan 024). site_fill reads the open page through the browser's
// MCP tools, answers the form from the bank and Hax's answers, fills, uploads, reads every field back and stops at the
// review page. With submit, and a reason in the person's words, it clicks Submit once and records the application.
//
// The tool is a plain structural ToolDefinition: DSH's dsh-tools package is inside the app archive, out of reach of a
// file-URL plugin's bare imports, and defineTool only normalises a schema into the same JSON Schema this declares.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, existsSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { answer, loadBank } from '../../../../hj/lib/answer.mjs'
import { loadModel } from '../../../../hj/lib/model.mjs'
import { recordFill } from '../../../../hj/lib/fill.mjs'
import { findRoot, paths } from '../../../../hj/lib/root.mjs'
import { loadRegistry, matchUrl } from '../../../../hj/lib/sites.mjs'
import { boxes, isSubmitLike, labelOf, parseSnapshot, planFill, readBack, readForm } from '../../../../hj/sites/adapter.mjs'
import * as ashby from '../../../../hj/sites/ashby.mjs'
import * as eploy from '../../../../hj/sites/eploy.mjs'
import * as mitie from '../../../../hj/sites/mitie.mjs'
import * as greenhouse from '../../../../hj/sites/greenhouse.mjs'
import * as workable from '../../../../hj/sites/workable.mjs'
import * as workday from '../../../../hj/sites/workday.mjs'
import * as lever from '../../../../hj/sites/lever.mjs'
import * as smartrecruiters from '../../../../hj/sites/smartrecruiters.mjs'
import * as indeed from '../../../../hj/sites/indeed.mjs'
import * as linkedin from '../../../../hj/sites/linkedin.mjs'

export const name = 'haxjobs-sites'
export const inject = ['tools']

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const ADAPTERS = { ashby, eploy, mitie_careers: mitie, greenhouse, workable, workday, lever, smartrecruiters, indeed, linkedin }
const textOf = (result) => (result?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')

/** One browser MCP call through DSH's registry, as if Hax had called it. */
async function callTool(ctx, exec, tool, args) {
  const controller = new AbortController()
  const batch = await ctx.tools.execute({
    calls: [{ type: 'tool-call', id: randomUUID(), name: tool, arguments: JSON.stringify(args) }],
    signal: exec?.signal ?? controller.signal,
    ...(exec?.agent ? { agent: exec.agent } : {}),
  })
  const result = batch?.results?.[0]?.result
  return { text: textOf(result), isError: result?.isError === true, result }
}

/** The selected page in list_pages' text, else the last one; null when none is open. */
export function selectedPageId(text) {
  const rows = [...String(text ?? '').matchAll(/^(\d+):\s+(\S+)(\s+\[selected\])?/gm)]
    .map((m) => ({ pageId: Number(m[1]), url: m[2], selected: !!m[3] }))
  return (rows.find((r) => r.selected) ?? rows.at(-1)) ?? null
}

/** The page title from a snapshot: the RootWebArea line's quoted name. */
export function titleOfSnapshot(text) {
  const line = String(text ?? '').split('\n').find((l) => l.includes('RootWebArea'))
  return line?.match(/RootWebArea\s+"([^"]*)"/)?.[1] ?? null
}

async function ensurePage(ctx, exec, url) {
  let listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {})
  if (listed.isError) return { error: listed.text }
  let page = selectedPageId(listed.text)
  if (!page && url) {
    const made = await callTool(ctx, exec, 'mcp__browser__new_page', { url })
    if (made.isError) return { error: made.text }
    listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {})
    page = selectedPageId(listed.text)
  }
  if (!page) return { error: 'no page is open in the HaxJobs group; open the form first' }
  return { pageId: page.pageId, url: page.url }
}

async function snapshotOf(ctx, exec, pageId) {
  const r = await callTool(ctx, exec, 'mcp__browser__take_snapshot', { pageId })
  if (r.isError) return { error: r.text }
  const parsed = parseSnapshot(r.text)
  return { text: r.text, root: parsed.root, nodes: parsed.nodes, form: readForm(parsed.root), title: parsed.root?.name ?? null }
}

/** The CV the role's pack already has: its send copy first, then the person's base CV. */
function findCv(root, appId) {
  try {
    const p = paths(root)
    const send = join(p.applications, appId, 'send')
    if (existsSync(send)) {
      const files = readdirSync(send)
      const pick = files.find((f) => /\.pdf$/i.test(f)) ?? files.find((f) => /\.docx$/i.test(f))
      if (pick) return join(send, pick)
    }
    if (existsSync(p.cvDir)) {
      const pick = readdirSync(p.cvDir).find((f) => /\.pdf$/i.test(f)) ?? readdirSync(p.cvDir).find((f) => /\.docx$/i.test(f))
      if (pick) return join(p.cvDir, pick)
    }
  } catch { /* no CV is a question, not a crash */ }
  return null
}

function bankValue(bank, model, field) {
  if (!bank || !model) return null
  const a = answer(bank, field.label, (field.options ?? []).map((o) => o.label), model)
  const best = a?.best
  if (!best || best.autonomy === 'owner_only' || /ask the owner/i.test(String(best.todo ?? ''))) return null
  if (best.pick) return best.pick
  const vals = Object.values(best.answer ?? {}).filter((v) => ['string', 'number', 'boolean'].includes(typeof v) && String(v).trim() !== '')
  return vals.length ? vals[0] : null
}

/** Answers by label: Hax's first, the bank next, the role's CV for a file field. */
function answersFor(root, args, fields) {
  const out = {}
  const given = args.answers ?? {}
  const byNorm = new Map(Object.entries(given).map(([k, v]) => [labelOf(k), v]))
  let bank = null
  let model = null
  try { bank = loadBank(root); model = loadModel(root) } catch { /* a folder without a bank answers nothing */ }
  for (const field of fields) {
    const exact = Object.prototype.hasOwnProperty.call(given, field.label) ? given[field.label] : byNorm.get(labelOf(field.label))
    if (exact !== undefined) { out[field.label] = exact; continue }
    // A checkbox is a declaration, not a bank question: Hax's explicit answer or boxes() decides it.
    if (field.kind === 'checkbox') continue
    if (field.kind === 'file') {
      const cv = findCv(root, args.app_id)
      if (cv) out[field.label] = cv
      continue
    }
    const v = bankValue(bank, model, field)
    if (v !== null && v !== undefined && String(v).trim() !== '') out[field.label] = v
  }
  return out
}

function siteOf(root, url) {
  const match = matchUrl(url, { root })
  if (!match) return null
  const site = loadRegistry().sites.find((s) => s.platform === match.platform) ?? null
  return { match, site }
}

function writeSubmitted(root, args, url, platform) {
  const day = new Date().toISOString().slice(0, 10)
  const first = String(args.app_id).slice(0, 10)
  const out = execFileSync(process.execPath, [
    join(REPO, 'hj', 'bin', 'hj.mjs'), 'timeline', 'add', 'application/submitted',
    '--app', args.app_id, '--by', 'agent', '--model', 'deepseek-flash',
    '--field', `submitted_at=${day}`, '--field', 'treatment=T1', '--field', `source=${platform}`, '--field', `first_seen_at=${first}`,
  ], { cwd: root, env: { ...process.env }, encoding: 'utf8' })
  return out.trim()
}

export function apply(ctx, config = {}) {
  const trace = (row) => {
    if (!config?.trace) return
    try { appendFileSync(config.trace, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`) } catch { /* a trace write must not fail the tool */ }
  }

  const siteFill = {
    name: 'site_fill',
    description: 'Fill one job application on a known site (Ashby today) from the person\'s answer bank, then read every field back and stop at the review page (Plan 024). It reads the page through the browser itself. Hax gives the role\'s app_id, may pass answers for questions the bank does not hold, and with submit: true and the person\'s reason presses Submit once.',
    parameters: {
      type: 'object',
      properties: {
        app_id: { type: 'string', description: 'The role in the timeline, YYYY-MM-DD-company-role' },
        url: { type: 'string', description: 'The form URL, when no page is open' },
        submit: { type: 'boolean', description: 'Press Submit once, only for a role the person named for sending' },
        reason: { type: 'string', description: 'The person\'s words naming the role for sending' },
        answers: { type: 'object', description: 'Answers Hax decided for questions the bank did not hold' },
      },
      required: ['app_id'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      if (!args?.app_id) throw new Error('site_fill needs the role\'s app_id')
      const root = process.env.HAXJOBS_WORKSPACE || findRoot()
      if (!root) return { ok: false, stopped: 'no_person', error: 'no person folder is open' }
      trace({ phase: 'enter', app_id: args.app_id, url: args.url ?? null })
      const ensured = await ensurePage(ctx, exec, args.url)
      if (ensured.error) { trace({ phase: 'no_page', error: ensured.error }); return { ok: false, stopped: 'no_page', error: ensured.error, questions: [] } }
      const pageId = ensured.pageId
      let url = ensured.url
      let filled = 0
      let mismatches = []
      let submitRefused = false
      const run = async (tool, toolArgs, what) => {
        const r = await callTool(ctx, exec, tool, toolArgs)
        if (r.isError) { trace({ phase: 'stop', what, error: r.text.slice(0, 300) }); return { error: r.text, what } }
        return null
      }
      const pages = async () => {
        const listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {})
        const page = selectedPageId(listed.text)
        if (page) url = page.url
        return page
      }

      for (let hop = 0; hop < 6; hop++) {
        const snap = await snapshotOf(ctx, exec, pageId)
        if (snap.error) { trace({ phase: 'snapshot_failed', error: snap.error }); return { ok: false, stopped: 'browser', error: snap.error, filled, mismatches } }
        const site = siteOf(root, url)
        const adapter = site ? ADAPTERS[site.match.platform] : null
        if (!adapter) return { ok: false, stopped: 'unknown_page', page: 'unknown', filled, mismatches, error: `no adapter for ${site?.match.platform ?? 'this site'}`, step: 'read' }
        // On a site where Submit is the person's press, a submit request fills to review and is then refused.
        if (args.submit && site.site?.owner_presses?.some((p) => /submit/i.test(String(p)))) submitRefused = true
        const form = adapter.readForm(snap.root)
        if (form.page === 'unknown') { trace({ phase: 'unknown_page', url }); return { ok: false, stopped: 'unknown_page', page: 'unknown', filled, mismatches, step: 'read' } }
        if (form.page === 'success') {
          if (submitRefused) {
            trace({ phase: 'owner_presses', page: 'success' })
            return { ok: false, page: 'success', stopped: 'owner_presses', filled, mismatches, error: 'Submit is the person\'s press on this site' }
          }
          return { ok: true, page: 'success', filled, mismatches }
        }
        if (form.page === 'review') {
          if (submitRefused) {
            trace({ phase: 'owner_presses', page: 'review' })
            return { ok: false, page: 'review', stopped: 'owner_presses', filled, mismatches, error: 'Submit is the person\'s press on this site; the form is at review' }
          }
          return { ok: true, page: 'review', filled, mismatches }
        }
        if (form.page === 'register') {
          if (!form.google) { trace({ phase: 'sign_in', url }); return { ok: false, stopped: 'sign_in', error: 'a password-only sign-in is the person\'s; sign in, then call site_fill again', filled, mismatches } }
          const clicked = await run('mcp__browser__click', { pageId, uid: form.google }, 'google')
          if (clicked) return { ok: false, stopped: 'google', error: clicked.error, filled, mismatches }
          trace({ phase: 'google', url })
          await pages()
          continue
        }

        const declaration = boxes(form.fields)
        if (declaration.person.length) { trace({ phase: 'declaration', person: declaration.person }); return { ok: false, stopped: 'declaration', page: 'form', declarations: declaration.person, filled, mismatches, questions: [] } }
        const answers = answersFor(root, args, form.fields)
        const plan = adapter.planFill(form.fields, answers)
        const byRef = new Map(form.fields.map((f) => [f.ref, f.label]))
        const steps = [...plan.steps, ...declaration.tick.map((ref) => ({ ref, label: byRef.get(ref) ?? 'terms', action: 'click', value: true }))]
        trace({ phase: 'plan', hop, fields: form.fields.length, steps: steps.length, questions: plan.questions.length, tick: declaration.tick.length })

        const fills = steps.filter((s) => s.action === 'fill')
        if (fills.length) {
          const bad = await run('mcp__browser__fill_form', { pageId, elements: fills.map((s) => ({ uid: s.ref, value: String(s.value) })) }, 'fill')
          if (bad) return { ok: false, stopped: 'fill', error: bad.error, filled, mismatches, questions: plan.questions }
        }
        for (const step of steps.filter((s) => s.action === 'select')) {
          const bad = await run('mcp__browser__fill', { pageId, uid: step.ref, value: String(step.value) }, 'select')
          if (bad) return { ok: false, stopped: 'select', error: bad.error, filled, mismatches, questions: plan.questions }
        }
        for (const step of steps.filter((s) => s.action === 'click')) {
          const bad = await run('mcp__browser__click', { pageId, uid: step.ref }, 'click')
          trace({ phase: 'click', label: step.label, ref: step.ref, ok: !bad })
          if (bad) return { ok: false, stopped: 'click', error: bad.error, filled, mismatches, questions: plan.questions }
        }
        for (const step of steps.filter((s) => s.action === 'upload')) {
          const bad = await run('mcp__browser__upload_file', { pageId, uid: step.ref, filePaths: [step.value] }, 'upload')
          if (bad) return { ok: false, stopped: 'upload', error: bad.error, filled, mismatches, questions: plan.questions }
        }

        const after = await snapshotOf(ctx, exec, pageId)
        if (after.error) return { ok: false, stopped: 'browser', error: after.error, filled, mismatches, questions: plan.questions }
        const back = readBack(after.root, steps)
        mismatches = back.filter((r) => !r.ok)
        filled += steps.length
        trace({ phase: 'readback', hop, filled: steps.length, mismatches: mismatches.map((m) => ({ label: m.label, typed: m.typed, shown: m.shown })) })
        if (mismatches.length) return { ok: false, page: 'form', filled, mismatches, questions: plan.questions }
        if (plan.questions.length) { trace({ phase: 'question', questions: plan.questions }); return { ok: true, page: 'form', filled, mismatches, stopped: 'question', questions: plan.questions } }
        // The read-back took a new snapshot, so the Next control must come from that one. Every snapshot renumbers uids.
        const afterForm = adapter.readForm(after.root)
        const nextRef = afterForm?.next ?? form.next
        if (nextRef) {
          const bad = await run('mcp__browser__click', { pageId, uid: nextRef }, 'next')
          if (bad) return { ok: false, stopped: 'next', error: bad.error, filled, mismatches }
          trace({ phase: 'next', ref: nextRef })
          await pages()
          continue
        }

        let record
        try {
          record = recordFill(root, {
            appId: args.app_id, url, pageTitle: after.title, site: site.match.platform, skill: `site-${site.match.platform}-apply`,
            fields: steps.map((s) => ({ label: s.label, value: String(s.value) })),
          })
        } catch (err) {
          return { ok: false, stopped: 'record', error: err.message, filled, mismatches }
        }
        if (!args.submit) {
          trace({ phase: 'filled', filled, record: record.file })
          return { ok: true, page: 'form', filled, mismatches, submitted: false, record: record.file }
        }
        if (!args.reason || !String(args.reason).trim()) return { ok: false, stopped: 'reason', filled, mismatches, error: 'submit needs the person\'s words naming the role for sending' }
        if (site.site?.owner_presses?.some((p) => /submit/i.test(String(p)))) {
          return { ok: false, stopped: 'owner_presses', filled, mismatches, error: `Submit is the person's press on ${site.match.platform}` }
        }
        const submitNode = after.nodes.find((node) => isSubmitLike(node))
        if (!submitNode) return { ok: false, stopped: 'no_submit', filled, mismatches, error: 'no Submit control on the page' }
        const click = await callTool(ctx, exec, 'mcp__browser__click', { pageId, uid: submitNode.ref })
        if (click.isError) return { ok: false, stopped: 'submit_click', error: click.text, filled, mismatches }
        trace({ phase: 'submit', ref: submitNode.ref, app_id: args.app_id })
        try {
          writeSubmitted(root, args, url, site.match.platform)
        } catch (err) {
          return { ok: false, stopped: 'timeline', error: err.message, filled, mismatches, submitted: false }
        }
        const afterSubmit = await snapshotOf(ctx, exec, pageId)
        const confirmed = afterSubmit.form?.page === 'success'
        return { ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, confirmed, record: record.file }
      }
      return { ok: false, stopped: 'too_many_pages', filled, mismatches, error: 'the form did not reach its review page in six steps' }
    },
  }

  ctx.effect(() => ctx.tools.register(siteFill))
}
