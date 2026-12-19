// hj-sites: the site adapters as one HaxJobs tool (Plan 024). site_fill reads the open page through the browser's
// MCP tools, answers the form from the bank and Hax's answers, fills, uploads, reads every field back and stops at the
// review page. With submit, and a reason in the person's words, it clicks Submit once and records the application.
//
// The tool is a plain structural ToolDefinition: DSH's dsh-tools package is inside the app archive, out of reach of a
// file-URL plugin's bare imports, and defineTool only normalises a schema into the same JSON Schema this declares.
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { answer, loadBank } from '../../../../hj/lib/answer.mjs'
import { loadModel } from '../../../../hj/lib/model.mjs'
import { resolve as resolvePath } from '../../../../hj/model/lib/objects.mjs'
import { recordFill } from '../../../../hj/lib/fill.mjs'
import { findRoot, paths } from '../../../../hj/lib/root.mjs'
import { loadRegistry, matchUrl, modeFor, signInOf } from '../../../../hj/lib/sites.mjs'
import { boxes, entryOf, isSubmitLike, labelOf, parseSnapshot, pickOption, planFill, readBack, readForm } from '../../../../hj/sites/adapter.mjs'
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
import { callBrowserTool, ControlUnavailableError } from '../../../../harness/browser/lib/control.mjs'

export const name = 'hj-sites'
export const inject = ['tools']

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const ADAPTERS = { ashby, eploy, mitie_careers: mitie, greenhouse, workable, workday, lever, smartrecruiters, indeed, linkedin }
const textOf = (result) => (result?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')

/** One browser call. Under PTC (tool-registry-ptc) the browser tools are program bindings, not root tools, so
 * ctx.tools.execute cannot reach them (Plan 038 S1). The browser MCP process publishes the same server over a local
 * control bridge; use that when it is running and fall back to the DSH registry in native mode. */
function bridgeArgs(tool, args = {}) {
  const out = {}
  if (typeof args?.url === 'string') out.url = args.url
  if (args?.pageId !== undefined) out.pageId = args.pageId
  if (typeof args?.type === 'string') out.type = args.type
  return out
}

async function noteBrowserAction(exec, tool, args, isError) {
  try {
    const session = exec?.agent?.session
    if (!session || typeof session.append !== 'function') return
    await session.append('haxjobs/browser-action', {
      id: randomUUID(), name: String(tool), arguments: bridgeArgs(tool, args), isError: isError === true,
    })
  } catch { /* an Under desk trail must not fail the fill */ }
}

function sessionIdOf(exec) {
  try { return exec?.agent?.session?.id ?? exec?.session?.id ?? null } catch { return null }
}

async function callTool(ctx, exec, tool, args, workspace = null) {
  if (String(tool).startsWith('mcp__browser__')) {
    try {
      const r = await callBrowserTool({
        tool: String(tool).replace(/^mcp__browser__/, ''),
        args,
        workspace,
        session: sessionIdOf(exec),
        signal: exec?.signal ?? null,
      })
      await noteBrowserAction(exec, tool, args, r.isError)
      return { text: r.text, isError: r.isError, result: r.result }
    } catch (err) {
      // Fall back to DSH's native root only when the bridge was not running before dispatch; after a dispatch a
      // retry through another path could click or fill twice.
      if (err instanceof ControlUnavailableError && err.dispatched !== true) { /* native mode */ } else {
        await noteBrowserAction(exec, tool, args, true)
        return { text: String(err?.message ?? err), isError: true }
      }
    }
  }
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

async function ensurePage(ctx, exec, url, workspace = null) {
  let listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {}, workspace)
  if (listed.isError) return { error: listed.text }
  let page = selectedPageId(listed.text)
  if (!page && url) {
    const made = await callTool(ctx, exec, 'mcp__browser__new_page', { url }, workspace)
    if (made.isError) return { error: made.text }
    listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {}, workspace)
    page = selectedPageId(listed.text)
  }
  if (!page) return { error: 'no page is open in the HaxJobs group; open the form first' }
  return { pageId: page.pageId, url: page.url }
}

async function snapshotOf(ctx, exec, pageId, workspace = null) {
  const r = await callTool(ctx, exec, 'mcp__browser__take_snapshot', { pageId }, workspace)
  if (r.isError) return { error: r.text }
  const parsed = parseSnapshot(r.text)
  return { text: r.text, root: parsed.root, nodes: parsed.nodes, form: readForm(parsed.root), title: parsed.root?.name ?? null }
}

/** The role's employment profile, from its role/scored line in the timeline. */
function profileOf(root, appId) {
  try {
    const lines = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8').split('\n').filter((l) => l.includes(`"${appId}"`))
    for (const line of lines.reverse()) { const e = JSON.parse(line); if (e.app_id === appId && e.profile) return e.profile }
  } catch { /* no timeline answers nothing */ }
  return null
}

/**
 * The CV for this role, inside the role's own folder, where the browser may upload from: the role's send copy first;
 * else the base CV built for the role's profile (campaign/cv/send/<profile>/), copied into the role's send folder. Never
 * whichever PDF comes first (that was the cleaning CV for an engineering role, 9 December).
 */
export function findCv(root, appId) {
  try {
    const p = paths(root)
    const send = join(p.applications, appId, 'send')
    const pdfIn = (dir) => (existsSync(dir) ? readdirSync(dir).find((f) => /\.pdf$/i.test(f)) ?? readdirSync(dir).find((f) => /\.docx$/i.test(f)) : null)
    const own = pdfIn(send)
    if (own) return join(send, own)
    const profile = profileOf(root, appId)
    const base = profile ? join(p.cvDir, 'send', profile) : null
    const pick = base ? pdfIn(base) : null
    if (!pick) return null
    mkdirSync(send, { recursive: true })
    copyFileSync(join(base, pick), join(send, pick))
    return join(send, pick)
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
  if (vals.length) return vals[0]
  return orderedAnswer(best, model)
}

/**
 * An answer kept as an order of preference, as the equality answers are: the first choices ("Prefer not to say"), then
 * the fact the model holds. The set may cover several questions; the one whose key the bank question's id names is
 * used (question/ethnic-origin takes ethnic_origin).
 */
export function orderedAnswer(best, model) {
  for (const v of Object.values(best?.answer ?? {})) {
    if (!v || typeof v !== 'object') continue
    const entries = Object.entries(v).filter(([, x]) => x && typeof x === 'object' && (x.first_choice || x.then))
    const id = String(best.id ?? '')
    const mine = entries.find(([k]) => id.includes(k.replace(/_/g, '-'))) ?? (entries.length === 1 ? entries[0] : null)
    if (!mine) continue
    const [, rule] = mine
    const out = [...(Array.isArray(rule.first_choice) ? rule.first_choice : [])]
    if (rule.then && model) { try { const r = resolvePath(model, rule.then); if (r.ok && r.value !== undefined && r.value !== null && String(r.value).trim()) out.push(String(r.value)) } catch { /* an unknown path adds nothing */ } }
    if (out.length) return out
  }
  return null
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
  // Plan 038: application/submitted after the pack cutover must carry the staged pack_sha (hj pack commit).
  let staged = null
  try {
    staged = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
      .filter((e) => e.app_id === args.app_id && e.event === 'application/staged').at(-1) ?? null
  } catch { /* no timeline means no staged pack */ }
  if (!staged?.pack_sha) throw new Error('site_fill submit needs a staged pack for ' + args.app_id + ': run hj pack commit first')
  const out = execFileSync(process.execPath, [
    join(REPO, 'hj', 'bin', 'hj.mjs'), 'timeline', 'add', 'application/submitted',
    '--app', args.app_id, '--by', 'agent', '--model', 'deepseek-flash',
    '--field', `submitted_at=${day}`, '--field', 'treatment=T1', '--field', `source=${platform}`, '--field', `first_seen_at=${first}`,
    '--field', `pack_sha=${staged.pack_sha}`,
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
    description: 'Fill one job application on a known site from the person\'s answer bank, then read every field back and stop at the review page (Plan 024). The shared site registry selects the site skill and its mode (low=faster scripts/batch, medium=paced, high=human) and sign-in metadata (none, google, account). It reads the page through the browser itself. Hax gives the role\'s app_id, may pass answers for questions the bank does not hold, and with submit: true and the person\'s reason presses Submit once. When it stops, tell the person what it returned (the questions, mismatches, sign-in need or the stop) and carry on from there; never debug the tool or its code in the middle of an application.',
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
      const ws = root
      const call = (tool, toolArgs) => callTool(ctx, exec, tool, toolArgs, ws)
      const ensured = await ensurePage(ctx, exec, args.url, ws)
      if (ensured.error) { trace({ phase: 'no_page', error: ensured.error }); return { ok: false, stopped: 'no_page', error: ensured.error, questions: [] } }
      const pageId = ensured.pageId
      let url = ensured.url
      let filled = 0
      let mismatches = []
      let submitRefused = false
      let unverified = []
      const run = async (tool, toolArgs, what) => {
        const r = await call(tool, toolArgs)
        if (r.isError) { trace({ phase: 'stop', what, error: r.text.slice(0, 300) }); return { error: r.text, what } }
        return null
      }
      const pages = async () => {
        const listed = await call('mcp__browser__list_pages', {})
        const page = selectedPageId(listed.text)
        if (page) url = page.url
        return page
      }

      for (let hop = 0; hop < 6; hop++) {
        const snap = await snapshotOf(ctx, exec, pageId, ws)
        if (snap.error) { trace({ phase: 'snapshot_failed', error: snap.error }); return { ok: false, stopped: 'browser', error: snap.error, filled, mismatches } }
        const site = siteOf(root, url)
        const adapter = site ? ADAPTERS[site.match.platform] : null
        if (!adapter) return { ok: false, stopped: 'unknown_page', page: 'unknown', filled, mismatches, error: `no adapter for ${site?.match.platform ?? 'this site'}`, step: 'read' }
        const siteMeta = { platform: site.match.platform, bot_sensitivity: site.match.bot_sensitivity ?? null, mode: site.match.mode ?? modeFor(site.match.bot_sensitivity), sign_in: site.match.sign_in ?? signInOf(site.site) }
        // On a site where Submit is the person's press, a submit request fills to review and is then refused.
        if (args.submit && site.site?.owner_presses?.some((p) => /submit/i.test(String(p)))) submitRefused = true
        const form = adapter.readForm(snap.root)
        trace({ phase: 'site', hop, url, ...siteMeta })
        if (form.page === 'unknown') {
          // A posting page: open its form once (Ashby's Application tab, an Apply link), then read again.
          const entry = hop === 0 ? entryOf(snap.root) : null
          if (entry) {
            const bad = await run('mcp__browser__click', { pageId, uid: entry }, 'entry')
            if (!bad) { trace({ phase: 'entry', ref: entry }); await pages(); continue }
          }
          const title = String(snap.root?.name ?? '')
          if (siteMeta.sign_in !== 'none' && (/sign in|log in|login|register|create (an )?account|forgot password/i.test(title) || /(^|\/)(login|signin|sign-in|register|registration|auth)(\/|\.|\?|$)/i.test(url))) {
            trace({ phase: 'sign_in_page', url, title, ...siteMeta })
            return { ok: false, stopped: 'sign_in', sign_in: siteMeta.sign_in, mode: siteMeta.mode, page: 'sign_in', filled, mismatches, error: `This site needs sign-in (${siteMeta.sign_in}). ${siteMeta.sign_in === 'google' ? 'Use Google sign-in in the owner\'s Chrome; never type a password.' : 'The owner signs in in their Chrome.'} Then call site_fill again.` }
          }
          trace({ phase: 'unknown_page', url }); return { ok: false, stopped: 'unknown_page', page: 'unknown', filled, mismatches, step: 'read', ...siteMeta }
        }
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
          const signIn = siteMeta.sign_in
          if (signIn === 'google' && form.google) {
            const clicked = await run('mcp__browser__click', { pageId, uid: form.google }, 'google')
            if (clicked) return { ok: false, stopped: 'google', error: clicked.error, filled, mismatches, ...siteMeta }
            trace({ phase: 'google', url, ...siteMeta })
            await pages()
            continue
          }
          if (signIn === 'google' || signIn === 'account') {
            trace({ phase: 'sign_in', url, ...siteMeta })
            return { ok: false, stopped: 'sign_in', sign_in: signIn, mode: siteMeta.mode, error: signIn === 'google' ? 'Google sign-in/registration is needed, but no Google control is on this page; the owner signs in, then call site_fill again' : 'This site needs the owner\'s account; the owner signs in in their Chrome, then call site_fill again', filled, mismatches }
          }
          trace({ phase: 'sign_in_unknown', url, ...siteMeta })
          return { ok: false, stopped: 'unknown_page', sign_in: signIn, error: 'this looks like a registration/sign-in page, but the site registry says sign-in is none; read the page and tell the owner', filled, mismatches, step: 'read' }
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
        for (const step of steps.filter((s) => s.action === 'click')) {
          const bad = await run('mcp__browser__click', { pageId, uid: step.ref }, 'click')
          trace({ phase: 'click', label: step.label, ref: step.ref, ok: !bad })
          if (bad) return { ok: false, stopped: 'click', error: bad.error, filled, mismatches, questions: plan.questions }
        }
        for (const step of steps.filter((s) => s.action === 'upload')) {
          const bad = await run('mcp__browser__upload_file', { pageId, uid: step.ref, filePaths: [step.value] }, 'upload')
          if (bad) return { ok: false, stopped: 'upload', error: bad.error, filled, mismatches, questions: plan.questions }
        }

        // Dropdowns last: each is opened and its option picked from the list it shows, never typed (9 December, Ashby
        // "Start typing..."). Opening one takes a new snapshot, so each finds its control again by its question.
        for (const step of steps.filter((s) => s.action === 'select')) {
          const native = form.fields.find((f) => f.ref === step.ref)?.options ?? []
          if (native.length) {
            let pick = null
            for (const want of [].concat(step.value)) { pick = pickOption(native, want); if (pick) break }
            if (!pick) { plan.questions.push(step.label); step.skip = true; continue }
            const bad = await run('mcp__browser__fill', { pageId, uid: step.ref, value: pick.label }, 'select')
            if (bad) return { ok: false, stopped: 'select', error: bad.error, filled, mismatches, questions: plan.questions }
            step.value = pick.label
            continue
          }
          const now = await snapshotOf(ctx, exec, pageId, ws)
          const field = now.form?.fields?.find((f) => labelOf(f.label) === labelOf(step.label))
          if (now.error || !field) { plan.questions.push(step.label); step.skip = true; continue }
          const opened = await run('mcp__browser__click', { pageId, uid: field.ref }, 'open')
          // One dropdown that will not open is a question for the person; the rest of the form still fills.
          if (opened) { plan.questions.push(step.label); step.skip = true; continue }
          const wants = [].concat(step.value).map(String).filter((x) => x.trim())
          let list = await snapshotOf(ctx, exec, pageId, ws)
          let options = (list.nodes ?? []).filter((n) => n.role === 'option').map((n) => ({ ref: n.ref, label: n.name }))
          let listShown = options.length > 0
          let pick = null
          for (const want of wants) { pick = pickOption(options, want); if (pick) break }
          if (!pick && !options.length) {
            // A search box with no list until something is typed (Ashby): type each answer, then its longest words, and
            // read the list each time. Typed text that no list follows is a plain type-in box.
            const tries = []
            // The list searches for the typed text inside each option, so a long word can hide a shorter option
            // ("Christianity" finds nothing, "Chris" finds "Christian"): try each word, then its first five letters.
            for (const want of wants) {
              tries.push(want)
              const words = want.split(/[^A-Za-z0-9]+/).filter((x) => x.length >= 4).sort((a, b) => b.length - a.length)
              for (const w of words) tries.push(w)
              for (const w of words) if (w.length > 5) tries.push(w.slice(0, 5))
            }
            for (const query of [...new Set(tries)].slice(0, 8)) {
              // An open Ashby list shows only the focused box and its list, so the box is the focused or expanded one.
              const box = (list.nodes ?? []).find((n) => n.role === 'combobox' && (n.props?.focused || n.props?.expanded))?.ref ?? list.form?.fields?.find((f) => labelOf(f.label) === labelOf(step.label))?.ref
              const typed = box ? await run('mcp__browser__fill', { pageId, uid: box, value: query }, 'search') : { error: 'the box is not on the page' }
              if (typed) { trace({ phase: 'search_failed', label: step.label, error: String(typed.error).slice(0, 200) }); break }
              list = await snapshotOf(ctx, exec, pageId, ws)
              options = (list.nodes ?? []).filter((n) => n.role === 'option').map((n) => ({ ref: n.ref, label: n.name }))
              listShown = listShown || options.length > 0 || (list.nodes ?? []).some((n) => n.role === 'listbox' || /^no results/i.test(String(n.name ?? '')))
              for (const want of wants) { pick = pickOption(options, want); if (pick) break }
              if (pick) break
              // No list at all after the full answer: a plain type-in box, which keeps the full answer as typed.
              if (!listShown) break
            }
          }
          // A box that shows no list at all, even after typing, is a plain type-in field: what was typed is the answer,
          // and the read-back checks it. A list that shows no matching option (or "No results") is a question.
          if (!pick && !listShown) { step.value = wants[0]; trace({ phase: 'typed', label: step.label, value: step.value }); continue }
          if (!pick) {
            // Leave nothing typed behind: a half-typed box looks answered to the person.
            const open = (list.nodes ?? []).find((n) => n.role === 'combobox' && (n.props?.focused || n.props?.expanded))?.ref
            if (open) await call('mcp__browser__fill', { pageId, uid: open, value: '' })
            await call('mcp__browser__press_key', { pageId, key: 'Escape' })
            trace({ phase: 'no_option', label: step.label, wanted: wants, options: options.map((o) => o.label).slice(0, 12) })
            plan.questions.push(step.label); step.skip = true; continue
          }
          const chose = await run('mcp__browser__click', { pageId, uid: pick.ref }, 'option')
          if (chose) { plan.questions.push(step.label); step.skip = true; continue }
          trace({ phase: 'option', label: step.label, picked: pick.label })
          step.value = pick.label
        }

        const after = await snapshotOf(ctx, exec, pageId, ws)
        if (after.error) return { ok: false, stopped: 'browser', error: after.error, filled, mismatches, questions: plan.questions }
        const done = steps.filter((s) => !s.skip)
        const back = readBack(after.root, done)
        mismatches = back.filter((r) => r.ok === false)
        unverified = back.filter((r) => r.unverified).map((r) => r.label)
        filled += done.length
        trace({ phase: 'readback', hop, filled: steps.length, mismatches: mismatches.map((m) => ({ label: m.label, typed: m.typed, shown: m.shown })) })
        if (mismatches.length) return { ok: false, page: 'form', filled, mismatches, unverified, questions: plan.questions }
        if (plan.questions.length) { trace({ phase: 'question', questions: plan.questions }); return { ok: true, page: 'form', filled, mismatches, unverified, blank: plan.blank ?? [], stopped: 'question', questions: plan.questions } }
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
            fields: done.map((s) => ({ label: s.label, value: String(s.value) })),
          })
        } catch (err) {
          return { ok: false, stopped: 'record', error: err.message, filled, mismatches }
        }
        if (!args.submit) {
          trace({ phase: 'filled', filled, record: record.file })
          return { ok: true, page: 'form', filled, mismatches, unverified, blank: plan.blank ?? [], submitted: false, record: record.file }
        }
        if (!args.reason || !String(args.reason).trim()) return { ok: false, stopped: 'reason', filled, mismatches, error: 'submit needs the person\'s words naming the role for sending' }
        if (site.site?.owner_presses?.some((p) => /submit/i.test(String(p)))) {
          return { ok: false, stopped: 'owner_presses', filled, mismatches, error: `Submit is the person's press on ${site.match.platform}` }
        }
        const submitNode = after.nodes.find((node) => isSubmitLike(node))
        if (!submitNode) return { ok: false, stopped: 'no_submit', filled, mismatches, error: 'no Submit control on the page' }
        const click = await call('mcp__browser__click', { pageId, uid: submitNode.ref })
        if (click.isError) return { ok: false, stopped: 'submit_click', error: click.text, filled, mismatches }
        trace({ phase: 'submit', ref: submitNode.ref, app_id: args.app_id })
        try {
          writeSubmitted(root, args, url, site.match.platform)
        } catch (err) {
          return { ok: false, stopped: 'timeline', error: err.message, filled, mismatches, submitted: false }
        }
        const afterSubmit = await snapshotOf(ctx, exec, pageId, ws)
        const confirmed = afterSubmit.form?.page === 'success'
        return { ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, confirmed, record: record.file }
      }
      return { ok: false, stopped: 'too_many_pages', filled, mismatches, error: 'the form did not reach its review page in six steps' }
    },
  }

  ctx.effect(() => ctx.tools.register(siteFill))
}
