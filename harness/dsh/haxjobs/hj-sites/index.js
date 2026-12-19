// hj-sites: the site adapters as one HaxJobs tool (Plan 024). site_fill reads the open page through the browser's
// MCP tools, answers the form from the bank and Hax's answers, fills, uploads, reads every field back and stops at the
// review page. With submit, and a reason in the person's words, it clicks Submit once and records the application.
//
// The tool is a plain structural ToolDefinition: DSH's dsh-tools package is inside the app archive, out of reach of a
// file-URL plugin's bare imports, and defineTool only normalises a schema into the same JSON Schema this declares.
import { createHash } from 'node:crypto'
import { randomUUID } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answer, loadBank } from '../../../../hj/lib/answer.mjs'
import { loadModel } from '../../../../hj/lib/model.mjs'
import { resolve as resolvePath } from '../../../../hj/model/lib/objects.mjs'
import { recordFill } from '../../../../hj/lib/fill.mjs'
import { submitFrozen } from '../../../../hj/lib/freeze.mjs'
import { verifyPack, sendSha } from '../../../../hj/lib/pack/commit.mjs'
import { findRoot, modelRevision, paths } from '../../../../hj/lib/root.mjs'
import { loadRegistry, matchUrl, modeFor, signInOf } from '../../../../hj/lib/sites.mjs'
import { append, effective, readTimeline } from '../../../../hj/lib/timeline.mjs'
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

const ADAPTERS = { ashby, eploy, mitie_careers: mitie, greenhouse, workable, workday, lever, smartrecruiters, indeed, linkedin }
const textOf = (result) => (result?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')

function sessionIdOf(exec) {
  try { return exec?.agent?.session?.id ?? exec?.session?.id ?? null } catch { return null }
}

/** One browser call. Under PTC (tool-registry-ptc) the browser tools are program bindings, not root tools, so
 * ctx.tools.execute cannot reach them (Plan 038 S1). The browser MCP process publishes the same server over a local
 * control bridge; use that when it is running and fall back to the DSH registry in native mode.
 *
 * Plan 041 S0 (P0-7): site_fill never appends a custom `haxjobs/browser-action` session event. DSH 0.3 refuses to
 * reopen a session with an unknown event; the browser server already writes each bridge call to the workspace action
 * log (`logs/browser/tool-actions.jsonl`), which `/haxjobs/browser` reads for the browser view and Under the desk. */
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
      return { text: r.text, isError: r.isError, result: r.result }
    } catch (err) {
      // Fall back to DSH's native root only when the bridge was not running before dispatch; after a dispatch a
      // retry through another path could click or fill twice.
      if (err instanceof ControlUnavailableError && err.dispatched !== true) { /* native mode */ } else {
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

/** Whether Submit on this site is the person's own press (Plan 038; registry owner_presses, top-level or under pace). */
function ownerPressSubmit(site) {
  const patterns = [...(site?.owner_presses ?? []), ...(site?.pace?.owner_presses ?? [])]
  return patterns.some((p) => /submit/i.test(String(p)))
}

/** A stable approval token for staged declarations: bound to this role, site and exact declaration labels. */
export function declarationToken({ appId, platform, labels }) {
  return createHash('sha256').update(JSON.stringify({ app_id: String(appId ?? ''), platform: String(platform ?? ''), labels: [...(labels ?? [])].map(String).sort() })).digest('hex')
}

/** The timeline events as stored, without throwing on a missing or unreadable file. */
function timelineEvents(root) {
  try { return readTimeline(paths(root).timeline).events } catch { return [] }
}

/** The latest staged pack line for a role, or null. */
function stagedPackOf(root, appId) {
  return timelineEvents(root).filter((e) => e.app_id === appId && e.event === 'application/staged').at(-1) ?? null
}

/** The marker written just before a Submit click and cleared once the submission is recorded (P0-6, no second click). */
export const SUBMIT_PENDING = 'submit-pending.json'
const pendingFileOf = (root, appId) => join(paths(root).applications, appId, SUBMIT_PENDING)

function pendingSubmitOf(root, appId) {
  const file = pendingFileOf(root, appId)
  if (!existsSync(file)) return null
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    return doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : { malformed: true }
  } catch { return { malformed: true } }
}

function clearPendingSubmit(root, appId) {
  try { unlinkSync(pendingFileOf(root, appId)) } catch { /* already gone */ }
}

/**
 * Plan 041 S0 (P0-6): everything a submit needs besides the fill record, checked before any click. It refuses a
 * missing or stale staged pack, a missing role/scored line or pack evidence, and a second Submit on a role already
 * marked submitted or still pending recording. Returns the staged pack it verified.
 */
export function preflightSubmitPack(root, appId) {
  const p = paths(root)
  const staged = stagedPackOf(root, appId)
  if (!staged?.pack_sha) {
    throw new Error(`site_fill submit refused before clicking Submit: no staged pack for ${appId}; run hj pack commit first`)
  }
  const current = sendSha(root, appId)
  if (!current) {
    throw new Error(`site_fill submit refused before clicking Submit: the send folder for ${appId} is empty; pack and stage the role first`)
  }
  if (current !== staged.pack_sha) {
    throw new Error(`site_fill submit refused before clicking Submit: the staged pack for ${appId} is stale (the send files changed after hj pack commit); run hj pack commit again first`)
  }
  const events = effective(timelineEvents(root))
  if (!events.some((e) => e.app_id === appId && e.event === 'role/scored')) {
    throw new Error(`site_fill submit refused before clicking Submit: no role/scored line exists for ${appId}; score the role first`)
  }
  if (events.some((e) => e.app_id === appId && e.event === 'application/submitted')) {
    throw new Error(`site_fill submit refused before clicking Submit: ${appId} is already marked submitted; a second Submit click is refused`)
  }
  const pending = pendingSubmitOf(root, appId)
  if (pending) {
    throw new Error(`site_fill submit refused before clicking Submit: a Submit click for ${appId} is already pending recording (pack_sha ${pending.pack_sha ?? 'unknown'}); do not press Submit again; record the submission instead`)
  }
  const dir = join(p.applications, appId)
  const hasPosting = existsSync(join(dir, 'posting.md'))
  const sendDir = join(dir, 'send')
  let hasSend = existsSync(join(dir, 'SEND.md'))
  if (!hasSend) {
    try { hasSend = existsSync(sendDir) && readdirSync(sendDir).length > 0 } catch { hasSend = false }
  }
  if (!hasPosting || !hasSend) {
    throw new Error(`site_fill submit refused before clicking Submit: the application folder lacks pack evidence for ${appId} (posting.md and send/ or SEND.md); pack the role first`)
  }
  return { pack_sha: staged.pack_sha, staged }
}

/**
 * Records `application/submitted` after a Submit click. Plan 041 S0 (P0-6): it is idempotent for the same app and
 * pack, so a repeat call returns the existing line instead of adding a duplicate.
 */
export function writeSubmitted(root, args, url, platform, packSha = null) {
  const appId = String(args?.app_id ?? '')
  const p = paths(root)
  const staged = stagedPackOf(root, appId)
  if (!staged?.pack_sha) throw new Error('site_fill submit needs a staged pack for ' + appId + ': run hj pack commit first')
  if (packSha && staged.pack_sha !== packSha) {
    throw new Error(`site_fill submit: the staged pack for ${appId} changed after preflight; record against the staged pack before retrying`)
  }
  const pending = pendingSubmitOf(root, appId)
  if (pending?.pack_sha && pending.pack_sha !== staged.pack_sha) {
    throw new Error(`site_fill submit: ${appId} has a pending submit for pack_sha ${pending.pack_sha}, not the staged pack_sha ${staged.pack_sha}; refusing to record a different submission`)
  }
  const events = effective(timelineEvents(root))
  const existing = events.filter((e) => e.app_id === appId && e.event === 'application/submitted').at(-1)
  if (existing) {
    if (existing.pack_sha === staged.pack_sha) {
      clearPendingSubmit(root, appId)
      return JSON.stringify(existing)
    }
    throw new Error(`site_fill submit: ${appId} is already recorded as submitted with pack_sha ${existing.pack_sha ?? 'none'}; refusing a duplicate against pack_sha ${staged.pack_sha}`)
  }
  const day = new Date().toISOString().slice(0, 10)
  const first = appId.slice(0, 10)
  // Plan 038: application/submitted after the pack cutover must carry the staged pack_sha (hj pack commit).
  const line = {
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    event: 'application/submitted', app_id: appId,
    campaign_id: p.campaign?.id ?? null, model_revision: modelRevision(root),
    by: 'agent', model: 'deepseek-flash',
    submitted_at: day, treatment: 'T1', source: platform, first_seen_at: first,
    pack_sha: staged.pack_sha,
  }
  const written = append(p.timeline, line, { campaignId: p.campaign?.id ?? undefined, verifyPack: (x) => verifyPack(root, x) })
  clearPendingSubmit(root, appId)
  return written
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
        review_declarations: { type: 'boolean', description: 'Stage terms/privacy/consent/truth declaration boxes for the owner instead of ticking them automatically; call again with owner_approved set to the returned approval_token only after the owner says yes' },
        owner_approved: { type: 'string', description: 'The approval_token returned by a previous review_declarations stop, after the owner approved those exact declarations' },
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
      if (args.submit) {
        const frozen = submitFrozen(root)
        if (frozen) {
          trace({ phase: 'frozen', app_id: args.app_id })
          return { ok: false, ...frozen, app_id: args.app_id, questions: [] }
        }
      }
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
      // Plan 041 S0 (P0-6): when Submit is not the person's own press, check the staged pack and the recording basis
      // before any click. Owner-press sites keep the Plan 038 fill-to-review path and refuse Submit later.
      let pack = null
      if (args.submit && !ownerPressSubmit(siteOf(root, url)?.site)) {
        try {
          pack = preflightSubmitPack(root, args.app_id)
        } catch (err) {
          const error = String(err.message ?? err)
          trace({ phase: 'preflight', app_id: args.app_id, error: error.slice(0, 300) })
          return { ok: false, stopped: 'preflight', error, app_id: args.app_id, filled: 0, mismatches: [], questions: [] }
        }
      }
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
        if (args.submit && ownerPressSubmit(site.site)) submitRefused = true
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
        const declOf = (ref) => byRef.get(ref) ?? 'terms'
        const autoLabels = declaration.auto.map(declOf)
        const reviewLabels = declaration.review.map(declOf)
        const wantsReview = args.review_declarations === true || !!args.owner_approved
        const token = reviewLabels.length ? declarationToken({ appId: args.app_id, platform: site.match.platform, labels: reviewLabels }) : null
        let reviewStop = false
        if (wantsReview && reviewLabels.length) {
          const given = String(args.owner_approved ?? '').trim()
          if (!given || given !== token) reviewStop = true
          else trace({ phase: 'declaration_approved', labels: reviewLabels, token })
        }
        // Tick only boxes not already ticked: a staged first call fills the form and auto boxes, then stops at review;
        // the second call with the owner's approval skips the already-ticked auto boxes and ticks only the review ones.
        const unchecked = (refs) => refs.filter((ref) => form.fields.find((f) => f.ref === ref)?.checked !== true)
        const tickRefs = wantsReview
          ? [...unchecked(declaration.auto), ...(reviewStop ? [] : unchecked(declaration.review))]
          : unchecked(declaration.tick)
        const declarationProvenance = {
          staged: wantsReview && reviewLabels.length > 0,
          auto: autoLabels,
          review: reviewLabels,
          approved: wantsReview && reviewLabels.length > 0 && !reviewStop,
          approval_token: token,
          approved_at: wantsReview && reviewLabels.length > 0 && !reviewStop ? new Date().toISOString() : null,
        }
        const steps = [...plan.steps, ...tickRefs.map((ref) => ({ ref, label: declOf(ref), action: 'click', value: true }))]
        trace({ phase: 'plan', hop, fields: form.fields.length, steps: steps.length, questions: plan.questions.length, tick: tickRefs.length, review: reviewLabels.length, staged: declarationProvenance.staged })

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

        // Dropdowns last (Plan 038 S4): select_option handles native selects, lazy/portaled ARIA comboboxes, searchable
        // boxes and plain type-in fields, and verifies the chosen label. A fresh snapshot before each select keeps refs
        // valid after a previous choice re-rendered the page.
        for (const step of steps.filter((s) => s.action === 'select')) {
          const now = await snapshotOf(ctx, exec, pageId, ws)
          const field = now.form?.fields?.find((f) => labelOf(f.label) === labelOf(step.label))
          const ref = field?.ref ?? step.ref
          const wants = [].concat(step.value).map(String).filter((x) => x.trim())
          let result = null
          for (const want of wants.slice(0, 4)) {
            const r = await call('mcp__browser__select_option', { pageId, uid: ref, value: want, timeout: 5000 })
            if (r.isError) {
              trace({ phase: 'select_try', label: step.label, wanted: want, error: r.text.slice(0, 180) })
              // Recording/older extension fallback: no select_option backend, fill the control (a native select or a
              // plain type-in). The read-back still checks the field.
              if (/not available in this browser backend|unknown tool/i.test(r.text)) {
                const filled = await run('mcp__browser__fill', { pageId, uid: ref, value: want }, 'select-fallback')
                if (!filled) { result = { selected: want, label: want, plain: true }; break }
              }
              continue
            }
            try { result = JSON.parse(r.text) } catch { result = null }
            if (result?.selected || result?.plain) break
          }
          if (!result?.selected && !result?.plain) { trace({ phase: 'no_option', label: step.label, wanted: wants }); plan.questions.push(step.label); step.skip = true; continue }
          if (result.plain) { step.value = result.label ?? wants[0]; trace({ phase: 'typed', label: step.label, value: step.value }); continue }
          step.value = result.label ?? result.selected
          trace({ phase: 'option', label: step.label, picked: step.value, verified: result.verified === true })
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
        if (reviewStop) {
          trace({ phase: 'declaration_review', labels: reviewLabels, token, auto: autoLabels, questions: plan.questions })
          return { ok: false, stopped: 'declaration_review', page: 'form', declarations: reviewLabels, auto_declarations: autoLabels, approval_token: token, filled, mismatches, unverified, questions: plan.questions, message: 'Show the owner these declarations word for word. Only if the owner says yes, call site_fill again with review_declarations: true and owner_approved set to approval_token; do not tick them yourself.' }
        }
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
            declarations: declarationProvenance,
          })
        } catch (err) {
          return { ok: false, stopped: 'record', error: err.message, filled, mismatches }
        }
        if (!args.submit) {
          trace({ phase: 'filled', filled, record: record.file })
          return { ok: true, page: 'form', filled, mismatches, unverified, blank: plan.blank ?? [], submitted: false, record: record.file }
        }
        if (!args.reason || !String(args.reason).trim()) return { ok: false, stopped: 'reason', filled, mismatches, error: 'submit needs the person\'s words naming the role for sending' }
        if (ownerPressSubmit(site.site)) {
          return { ok: false, stopped: 'owner_presses', filled, mismatches, error: `Submit is the person's press on ${site.match.platform}` }
        }
        const submitNode = after.nodes.find((node) => isSubmitLike(node))
        if (!submitNode) return { ok: false, stopped: 'no_submit', filled, mismatches, error: 'no Submit control on the page' }
        // Plan 041 S0 (P0-6): re-check the staged pack just before the click and verify the fill record against what
        // was packed (verifyPack), so a missing, stale or mismatched recording basis refuses before any click.
        try {
          pack = preflightSubmitPack(root, args.app_id)
          verifyPack(root, { event: 'application/submitted', app_id: args.app_id, by: 'agent', model: 'deepseek-flash', pack_sha: pack.pack_sha })
        } catch (err) {
          const error = String(err.message ?? err)
          trace({ phase: 'preflight', app_id: args.app_id, error: error.slice(0, 300) })
          return { ok: false, stopped: 'preflight', error, filled, mismatches, questions: plan.questions }
        }
        // Mark the click pending recording first; if the click goes ahead and recording then fails, a retry refuses
        // before clicking Submit again, while writeSubmitted can still record this pack.
        const pendingFile = join(paths(root).applications, args.app_id, SUBMIT_PENDING)
        try {
          const temp = `${pendingFile}.${process.pid}.tmp`
          writeFileSync(temp, JSON.stringify({ schema: 'hax.submit-pending/1', app_id: args.app_id, pack_sha: pack.pack_sha, at: new Date().toISOString() }, null, 2) + '\n')
          renameSync(temp, pendingFile)
        } catch (err) {
          const error = `site_fill submit refused before clicking Submit: could not write ${SUBMIT_PENDING} (${err.message})`
          trace({ phase: 'preflight', app_id: args.app_id, error: error.slice(0, 300) })
          return { ok: false, stopped: 'preflight', error, filled, mismatches, questions: plan.questions }
        }
        const click = await call('mcp__browser__click', { pageId, uid: submitNode.ref })
        if (click.isError) {
          clearPendingSubmit(root, args.app_id)
          return { ok: false, stopped: 'submit_click', error: click.text, filled, mismatches }
        }
        trace({ phase: 'submit', ref: submitNode.ref, app_id: args.app_id })
        let recordError = null
        try {
          writeSubmitted(root, args, url, site.match.platform, pack.pack_sha)
        } catch (err) {
          recordError = err
          trace({ phase: 'record_pending', app_id: args.app_id, error: String(err.message ?? err).slice(0, 300) })
        }
        const afterSubmit = await snapshotOf(ctx, exec, pageId, ws)
        const confirmed = afterSubmit.form?.page === 'success'
        if (recordError) {
          // The click already happened, so never report submitted:false; never ask for another click. Report the
          // recording gap so the submit can be recorded once (writeSubmitted is idempotent for the same app/pack).
          return {
            ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, record_pending: true,
            confirmed, record: record.file,
            error: `The application was submitted, but recording application/submitted failed: ${recordError.message}. Do not press Submit again; record the submission for ${args.app_id} with pack_sha ${pack.pack_sha} before treating the record as complete.`,
          }
        }
        return { ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, confirmed, record: record.file }
      }
      return { ok: false, stopped: 'too_many_pages', filled, mismatches, error: 'the form did not reach its review page in six steps' }
    },
  }

  ctx.effect(() => ctx.tools.register(siteFill))
}
