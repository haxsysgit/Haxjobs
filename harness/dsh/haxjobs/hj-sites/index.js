// hj-sites: the site adapters as one HaxJobs tool (Plan 024). site_fill reads the open page through the browser's
// MCP tools, answers the form from the bank and Hax's answers, fills, uploads, reads every field back and stops at the
// review page. With submit, and a reason in the person's words, it clicks Submit once and records the application.
//
// The tool is a plain structural ToolDefinition: DSH's dsh-tools package is inside the app archive, out of reach of a
// file-URL plugin's bare imports, and defineTool only normalises a schema into the same JSON Schema this declares.
import { randomUUID } from 'node:crypto'
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { answer, loadBank } from '@haxsys/hj/lib/answer.mjs'
import { loadModel } from '@haxsys/hj/lib/model.mjs'
import { resolve as resolvePath } from '@haxsys/hj/model/lib/objects.mjs'
import { fillPath, readFill, recordFill } from '@haxsys/hj/lib/fill.mjs'
import { earlierAnswers } from '@haxsys/hj/lib/earlier-answers.mjs'
import { buildSheet, keepSheet } from '@haxsys/hj/lib/send-sheet.mjs'
import { readApprovals, revokeGrant } from '@haxsys/hj/lib/approvals.mjs'
import { noteSend, readSendState } from '@haxsys/hj/lib/send-state.mjs'
import { carriedFrom, commitCarried } from '@haxsys/hj/lib/pack/carry.mjs'
import { appendRecord as appendLearning } from '@haxsys/hj/lib/learning.mjs'
import { submitFrozen } from '@haxsys/hj/lib/freeze.mjs'
import { caseReady } from '@haxsys/hj/lib/case.mjs'
import { ensureActionApproval, consumeActionGrant, findSpentApproval, submitSpec, declarationSpec, googleSignInSpec } from '@haxsys/hj/lib/approval-actions.mjs'
import { automaticSubmitDecision, recordSendingHistory } from '@haxsys/hj/lib/sending-policy.mjs'
import { verifyPack, sendSha } from '@haxsys/hj/lib/pack/commit.mjs'
import { findRoot, modelRevision, paths } from '@haxsys/hj/lib/root.mjs'
import { loadRegistry, matchUrl, modeFor, signInOf } from '@haxsys/hj/lib/sites.mjs'
import { append, effective, readTimeline } from '@haxsys/hj/lib/timeline.mjs'
import { boxes, entryOf, heldValue, labelOf, parseSnapshot, pickOption, planFill, readBack, readForm, submitControl } from '@haxsys/hj/sites/adapter.mjs'
import * as ashby from '@haxsys/hj/sites/ashby.mjs'
import * as eploy from '@haxsys/hj/sites/eploy.mjs'
import * as ownPage from '@haxsys/hj/sites/own-page.mjs'
import * as greenhouse from '@haxsys/hj/sites/greenhouse.mjs'
import * as workable from '@haxsys/hj/sites/workable.mjs'
import * as workday from '@haxsys/hj/sites/workday.mjs'
import * as lever from '@haxsys/hj/sites/lever.mjs'
import * as smartrecruiters from '@haxsys/hj/sites/smartrecruiters.mjs'
import * as indeed from '@haxsys/hj/sites/indeed.mjs'
import * as linkedin from '@haxsys/hj/sites/linkedin.mjs'
import { callBrowserTool, ControlUnavailableError } from '@haxsys/hax-browser/lib/control.mjs'
import { makeIdentityHost } from '@haxsys/hj/lib/identity-host.mjs'
import { makeIdentityBrowser } from '@haxsys/hj/lib/identity-browser.mjs'
import { createCodeVault } from '@haxsys/hj/lib/code-vault.mjs'
import { lookupCodeFromMail, lookupSignInLinkFromMail } from '@haxsys/hj/lib/code-mail.mjs'
import { mailSearch, mailThread } from '@haxsys/hj/lib/mail/tools.mjs'
import { checkJobTool, noteToolAction } from '@haxsys/hj/lib/strategyrun.mjs'
import { defaultBankPath, readBank, normalizeHost } from '@haxsys/hj/lib/cred.mjs'

export const name = 'hj-sites'
export const inject = ['tools']

const ADAPTERS = { ashby, eploy, own_page: ownPage, greenhouse, workable, workday, lever, smartrecruiters, indeed, linkedin }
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
/** Plan 042 S10: record a plain learning event from a real fill or submission. Secrets, values and page text never go in. */
export function recordLearningSafely(root, input, now = new Date()) {
  try {
    return appendLearning(root, { ...input, at: new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z') }, { now: new Date(now) })
  } catch { return null }
}

/** Plan 042 S10: the same fill or send, kept in the owner's register, which automatic sending reads. */
function recordHistorySafely(root, record) {
  try { recordSendingHistory(root, record) } catch { /* no record means automatic sending stays off */ }
}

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

/** The bank's answer for a field, and whether the question's words match one closely enough to be sure of it. */
function bankValue(bank, model, field) {
  if (!bank || !model) return null
  const a = answer(bank, labelOf(field.label), (field.options ?? []).map((o) => o.label), model)
  const best = a?.best
  if (!best || best.autonomy === 'owner_only' || /ask the owner/i.test(String(best.todo ?? ''))) return null
  const sure = best.score >= 0.8
  if (best.pick) return { value: best.pick, sure }
  const vals = Object.values(best.answer ?? {}).filter((v) => ['string', 'number', 'boolean'].includes(typeof v) && String(v).trim() !== '')
  const value = vals.length ? vals[0] : orderedAnswer(best, model)
  return value === null ? null : { value, sure }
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

/**
 * Answers by label. Hax's own come first. What the site already holds is kept, unless the bank is sure of a different
 * fact (an old address). Then the bank when it is sure, an answer this employer was given before, and the bank's best guess.
 * `kept`, `reused` and `changed` say which, so Hax can tell the person without reading the page again.
 */
function answersFor(root, args, fields, earlier = () => null) {
  const out = {}
  const kept = []
  const reused = []
  const changed = []
  const check = []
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
    const found = bankValue(bank, model, field)
    const has = found && String(found.value ?? '').trim() !== ''
    const held = heldValue(field)
    if (held !== null) {
      const differs = has && found.sure && ['text', 'number'].includes(field.kind) && typeof found.value !== 'object' && labelOf(found.value).toLowerCase() !== labelOf(held).toLowerCase()
      if (differs) { out[field.label] = found.value; changed.push({ label: field.label, was: held, now: String(found.value) }) } else {
        kept.push({ label: field.label, value: held })
        // What a site saved is only as fresh as the day it was saved. These are read again before it is sent.
        const ours = has && found.sure && ['choice', 'yes_no'].includes(field.kind) ? [].concat(found.value).map((v) => (typeof v === 'boolean' ? (v ? 'Yes' : 'No') : pickOption(field.options ?? [], v)?.label)).find(Boolean) : null
        if (ours && ours !== held) check.push({ label: field.label, value: held, why: `the person's record now gives "${ours}"` })
        else if (field.kind === 'textarea') check.push({ label: field.label, value: held, why: 'a statement saved earlier; is every line true today?' })
        else if (/\b(currently|notice|available|availability|start date|salary|expected)\b/i.test(field.label)) check.push({ label: field.label, value: held, why: 'this can change; is it true today?' })
      }
      continue
    }
    // The bank's guess is worth nothing when the form offers no such option.
    const fits = has && (field.kind !== 'yes_no' || [].concat(found.value).some((v) => typeof v === 'boolean' || pickOption(field.options ?? [], v)))
    const before = has && found.sure && fits ? null : earlier(field)
    // An answer nobody has vouched for fills only what the form insists on; an optional field stays blank and is listed.
    const must = field.required || /^\s*\*|\*\s*:?$/.test(field.label)
    if (before && (before.vouched || (!fits && must))) { out[field.label] = before.value; reused.push({ label: field.label, value: before.value, from: before.from, on: before.on, vouched: before.vouched && field.kind !== 'yes_no' }) } else if (fits) out[field.label] = found.value
  }
  return { answers: out, kept, reused, changed, check }
}

/** For the Submit card: where each answer on this page came from, and why the person should look at it. */
function noteSources(notes, known, given, fields) {
  const own = new Set(Object.keys(given).map(labelOf))
  for (const field of fields) {
    const label = labelOf(field.label)
    if (own.has(label)) notes.set(label, { from: 'hax', why: 'Hax wrote or chose this' })
    else if (Object.prototype.hasOwnProperty.call(known.answers, field.label)) notes.set(label, { from: 'bank' })
  }
  for (const k of known.kept) notes.set(labelOf(k.label), { from: 'site' })
  for (const r of known.reused) notes.set(labelOf(r.label), { from: 'earlier', ...(r.vouched ? {} : { why: `used before on ${r.from}; not confirmed by you` }) })
  for (const c of known.changed) notes.set(labelOf(c.label), { from: 'bank', why: `the site had "${c.was}"` })
  for (const c of known.check) notes.set(labelOf(c.label), { ...notes.get(labelOf(c.label)), why: c.why })
}

/** For the card after a yes that sent nothing: what stopped it, in the person's words. */
function whyNotSent(result, thrown) {
  if (thrown) return 'the run broke off before Submit'
  const said = String(result?.error ?? '').replace(/^site_fill submit refused before clicking Submit: /, '')
  const words = {
    browser: 'the site could not be read', no_page: 'the site did not load', sign_in: 'the site asked you to sign in',
    unknown_page: 'the page was not the form', declaration: 'the form has a statement only you can make',
    question: `the form asked something new: ${result?.questions?.[0] ?? ''}`.trim(),
    fill: 'the form would not take an answer', click: 'the form would not take an answer', upload: 'the form would not take a file',
    next: 'the form would not move on', page_did_not_move: 'the form would not move on',
  }
  return (words[result?.stopped] ?? (said || 'the run stopped before Submit')).slice(0, 300)
}

function siteOf(root, url) {
  const match = matchUrl(url, { root })
  if (!match) return null
  const site = loadRegistry().sites.find((s) => s.platform === match.platform) ?? null
  return { match, site }
}

/** The role and employer the timeline already holds for this app_id, for an approval card. */
function roleInfoOf(root, appId) {
  const events = effective(timelineEvents(root))
  const scored = events.filter((e) => e.app_id === appId && e.event === 'role/scored').at(-1)
  const staged = events.filter((e) => e.app_id === appId && e.event === 'application/staged').at(-1)
  return { role: staged?.role ?? scored?.role ?? null, employer: staged?.company ?? scored?.company ?? null }
}

function hostOf(url) {
  try { return new URL(String(url)).host.toLowerCase() } catch { return '' }
}

/**
 * Whether Submit on this site is the person's own press (Plan 038; owner_presses from the site or pace, and Plan 045's
 * safe default: every high-sensitivity site is owner-press unless the person's browser policy says otherwise).
 */
function ownerPressSubmit(site) {
  const patterns = [...(site?.owner_presses ?? []), ...(site?.pace?.owner_presses ?? [])]
  if (!patterns.length && site?.bot_sensitivity === 'high') patterns.push('^submit( application)?$')
  return patterns.some((p) => /submit/i.test(String(p)))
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

/** The password-bank entry name for one exact host (and login when two entries share a host); null on ambiguity. */
export function savedLoginNameFor(host, login = null, bankPath = defaultBankPath()) {
  try {
    const want = normalizeHost(host)
    if (!want) return null
    const bank = readBank(bankPath)
    const entries = Object.values(bank?.entries ?? {}).filter((e) => Array.isArray(e?.hosts) && e.hosts.some((h) => normalizeHost(h) === want))
    if (!entries.length) return null
    if (entries.length === 1) return entries[0].name ?? null
    if (login) { const byLogin = entries.filter((e) => e.login === login); if (byLogin.length === 1) return byLogin[0].name ?? null }
    return null
  } catch { return null }
}

export function apply(ctx, config = {}) {
  const sharedVault = createCodeVault({ now: () => new Date() })
  const codeTokens = new Map()
  const trace = (row) => {
    if (!config?.trace) return
    try { appendFileSync(config.trace, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`) } catch { /* a trace write must not fail the tool */ }
  }

  const siteFill = {
    name: 'site_fill',
    description: 'Fill one job application on a known site from the person\'s answer bank, then read every field back and stop at the review page (Plan 024). The shared site registry selects the site skill and its mode (low=faster scripts/batch, medium=paced, high=human) and sign-in metadata (none, google, account). It reads the page through the browser itself. Hax gives the role\'s app_id, may pass answers for questions the bank does not hold, and with submit: true and the person\'s reason fills the form, shows the owner a card listing every answer and file, and after their yes (call it again the same way) presses Submit once. When it stops, tell the person what it returned (the questions, mismatches, sign-in need or the stop) and carry on from there; never debug the tool or its code in the middle of an application.',
    parameters: {
      type: 'object',
      properties: {
        app_id: { type: 'string', description: 'The role in the timeline, YYYY-MM-DD-company-role' },
        url: { type: 'string', description: 'The form URL, when no page is open' },
        submit: { type: 'boolean', description: 'Press Submit once, only for a role the person named for sending' },
        review_declarations: { type: 'boolean', description: 'Kept for compatibility: declarations needing the owner\'s yes always stop for a host approval card and are never ticked by a flag or token.' },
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
      // Plan 042 S5: never fill or submit an application that the event record already shows as sent. A stale Hax note
      // cannot lead to a second submission; the caller is told plainly and nothing is clicked.
      if (args.submit) {
        const prior = timelineEvents(root).find((e) => e && e.app_id === args.app_id && e.event === 'application/submitted')
        if (prior) {
          const when = String(prior.submitted_time ?? prior.submitted_at ?? prior.ts ?? 'earlier')
          const error = `This application was already submitted on ${when}. Do not submit it again; nothing was filled or clicked.`
          trace({ phase: 'already_submitted', app_id: args.app_id, when })
          return { ok: false, stopped: 'already_submitted', app_id: args.app_id, error, filled: 0, mismatches: [], questions: [] }
        }
      }
      // Plan 045: case/browser alignment. A role with a hiring case cannot be filled or submitted through the browser
      // until the same caseReady gate that guards job_get_ready and job_apply is satisfied.
      if (existsSync(join(paths(root).applications, args.app_id, 'hiring-case.json'))) {
        const readiness = caseReady(root, args.app_id)
        if (!readiness.ready) {
          const error = `site_fill: ${args.app_id} has a hiring case that is not ready: ${(readiness.reasons ?? []).slice(0, 3).join('; ') || 'finish the case first'}; nothing was filled or clicked`
          trace({ phase: 'case', app_id: args.app_id, error: error.slice(0, 300) })
          return { ok: false, stopped: 'case', error, app_id: args.app_id, filled: 0, mismatches: [], questions: [] }
        }
      }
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
      // The whole form, page by page: the record holds every page, and the result says where each answer came from.
      const sheet = new Map()
      const kept = [], reused = [], changed = [], check = []
      let lastPage = null
      const now = { bank: null, model: null }
      try { now.bank = loadBank(root); now.model = loadModel(root) } catch { /* no bank: nothing to compare with */ }
      const lookBack = earlierAnswers(root, { appId: args.app_id, url, ...now, profileOf: (id) => profileOf(root, id) })
      const told = () => ({ kept, reused, changed, check })
      // Plan 041 S0 (P0-6): when Submit is not the person's own press, check the staged pack and the recording basis
      // before any click. Owner-press sites keep the Plan 038 fill-to-review path and refuse Submit later.
      let pack = null
      let submitApproval = null
      // The card is bound to the address the call started on, so a repeat call asks for the same card.
      const startUrl = url
      // Where each answer came from, for the card, and the optional boxes left blank. Gathered page by page.
      const notes = new Map()
      const blanks = []
      // A Not yet holds for the job and pack until it lapses, whatever the answers are changed to.
      // Stop after a yes counts the same.
      const declinedSubmit = () => {
        const view = readApprovals(root)
        const mine = (r) => r.type === 'submit' && r.app_id === args.app_id && r.pack_hash === pack.pack_sha && r.host === hostOf(startUrl) && Date.parse(r.expires_at) > Date.now()
        const stopped = view.grants.find((g) => g.state === 'revoked' && g.revoked_by === 'owner' && mine(g))
        if (stopped) return { id: stopped.request_id, stopped: true }
        return view.requests.find((r) => r.state === 'declined' && mine(r))
      }
      const declinedStop = (request) => {
        trace({ phase: 'approval_declined', app_id: args.app_id, request: request?.id ?? null })
        const error = request?.stopped ? 'The owner pressed Stop on this send. Do not retry it. Nothing was sent.' : 'The owner declined this submit request. Do not retry it. Nothing was sent.'
        return { ok: false, stopped: 'approval_declined', app_id: args.app_id, approval_request: request?.id ?? null, filled: 0, mismatches: [], questions: [], error }
      }
      const closedStop = (why) => ({ ok: false, stopped: 'approval', error: `Submit needs the owner's approval, but the approval record cannot be used (${why || 'closed'}). Nothing was sent.`, app_id: args.app_id, filled: 0, mismatches: [], questions: [] })
      // The owner's own card for this exact application and these exact answers: either a reason to stop here, or the
      // grant to spend at the click.
      const ownerCard = (answersHash) => {
        const declined = declinedSubmit()
        if (declined) return { stop: declinedStop(declined) }
        const info = roleInfoOf(root, args.app_id)
        const spec = submitSpec({
          appId: args.app_id, role: info.role || args.app_id, employer: info.employer || '',
          site: siteOf(root, startUrl)?.match?.platform ?? '', host: hostOf(startUrl), packSha: pack.pack_sha, answersHash,
        })
        const approval = ensureActionApproval(root, spec)
        if (!approval.ok) {
          trace({ phase: 'approval', app_id: args.app_id, error: String(approval.error || 'closed').slice(0, 300) })
          return { stop: closedStop(approval.error) }
        }
        if (approval.state === 'declined') return { stop: declinedStop(approval.request) }
        if (approval.state !== 'granted') {
          // A yes already given for this role that no longer fits means the form holds something else now.
          const changed = readApprovals(root).grants.some((g) => g.type === 'submit' && g.state === 'active' && g.app_id === args.app_id)
          trace({ phase: 'approval_required', app_id: args.app_id, request: approval.request?.id ?? null, changed })
          return { stop: { ok: false, stopped: 'approval_required', app_id: args.app_id, approval_request: approval.request?.id ?? null, page: 'approval', filled: 0, mismatches: [], questions: [], message: `${changed ? 'The form no longer holds what the owner said yes to, so nothing was pressed and there is a new card. ' : 'The form is filled and read back. '}The app is showing the owner a card with every answer and file inline in the conversation. Tell them what needs their yes and carry on with other work; do not wait for it. The app will tell you if the owner approves, then call site_fill again with the same app_id, answers and reason. Do not press Submit yourself.` } }
        }
        return { approval: { spec, grant: approval.grant } }
      }
      // Plan 042 S10: whether this fill may go without the card. Every check is repeated at the click.
      const automatic = (uncoveredCount = 0) => {
        const out = automaticSubmitDecision(root, {
          appId: args.app_id, site: siteOf(root, url)?.match?.platform ?? '', host: hostOf(url),
          answeredByHax: Object.keys(args.answers ?? {}).length, uncovered: uncoveredCount,
        })
        // A press nobody could confirm is never followed by one without the person looking.
        if (out.allowed && readSendState(root, args.app_id).outcome?.pressed === 'unknown') return { ...out, allowed: false, reasons: ['an earlier press on Submit was never confirmed'] }
        return out
      }
      // Fields this fill could not vouch for on any page: unread values, and yes or no questions left blank.
      let uncovered = 0
      if (args.submit && !ownerPressSubmit(siteOf(root, url)?.site)) {
        // A hiring carried on from an application already sent takes its pack from there: no new score, no new CV.
        let notCarried = ''
        if (!stagedPackOf(root, args.app_id) && carriedFrom(root, args.app_id)) {
          try { commitCarried(root, args.app_id) } catch (err) { notCarried = ` (${String(err.message ?? err)})` }
        }
        try {
          pack = preflightSubmitPack(root, args.app_id)
        } catch (err) {
          const error = String(err.message ?? err) + notCarried
          trace({ phase: 'preflight', app_id: args.app_id, error: error.slice(0, 300) })
          return { ok: false, stopped: 'preflight', error, app_id: args.app_id, filled: 0, mismatches: [], questions: [] }
        }
        // Plan 041 S4: Submit needs the owner's own yes, bound to this role, site and pack. No flag can stand in.
        // Plan 042 S10: when the owner has switched automatic sending on in Settings, an eligible agency or temporary
        // role with clean recorded history and no freeze may go without the per-action card; otherwise the normal card
        // is used. The owner's switch is the standing permission and host approval path for that automatic submit.
        const auto = automatic()
        if (auto.allowed) {
          submitApproval = { auto: true }
        } else {
          if (auto.enabled) trace({ phase: 'automatic_submit_denied', app_id: args.app_id, reasons: auto.reasons })
          // The card comes at the end, when the form is filled and every answer can be shown. What would stop it
          // there stops it now, before anything is typed.
          const ledger = readApprovals(root)
          if (!ledger.valid || ledger.closed) return closedStop(ledger.error)
          const declined = declinedSubmit()
          if (declined) return declinedStop(declined)
          submitApproval = { card: true }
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

      // The fill record is saved page by page, so a stop halfway keeps what was read, and holds the whole form at the end.
      const saveSheet = (pageTitle, site, declarations = null) => {
        let before = null
        try { before = readFill(root, args.app_id) } catch { /* a broken record is written afresh */ }
        const recent = before && hostOf(before.url) === hostOf(url) && Date.now() - Date.parse(before.filled_at) < 86400e3 ? before : null
        if (!sheet.size) return recent ? { file: fillPath(root, args.app_id) } : null
        const fields = new Map((recent?.fields ?? []).map((f) => [labelOf(f.label), { ...f, label: labelOf(f.label) }]))
        for (const [label, field] of sheet) if (fields.get(label)?.value !== field.value) fields.set(label, field)
        return recordFill(root, { appId: args.app_id, url, pageTitle, site: site.match.platform, skill: `site-${site.match.platform}-apply`, fields: [...fields.values()], declarations: declarations?.staged ? declarations : recent?.declarations ?? declarations })
      }
      // Plan 047 S3: where only the person may press Submit, they are left a card with the same list of answers. It
      // asks for no approval and gives none. A card that cannot be saved never fails the fill.
      const keepPress = (site) => {
        if (!args.app_id || !ownerPressSubmit(site.site)) return false
        try {
          const { hash } = keepSheet(root, args.app_id, buildSheet(root, args.app_id, { recorded: readFill(root, args.app_id)?.fields ?? [], notes, blank: blanks }))
          noteSend(root, args.app_id, { press: { id: `press-${args.app_id}-${hash.slice(0, 16)}`, at: new Date().toISOString(), url, hash, ...roleInfoOf(root, args.app_id) } })
          return true
        } catch (error) {
          trace({ phase: 'press_card_failed', error: String(error?.message ?? error).slice(0, 200) })
          return false
        }
      }
      // The end of the form: say it is ready, or, with the owner's yes, press Submit once and record it.
      const finish = async (after, site, plan, declarationProvenance, shown, adapter) => {
      let record
      try { record = saveSheet(after.title, site, declarationProvenance) } catch (err) {
        return { ok: false, stopped: 'record', error: err.message, filled, mismatches }
      }
      if (args.app_id) noteSend(root, args.app_id, { url })
      if (!args.submit) {
        trace({ phase: 'filled', filled, record: record.file })
        const theirs = (shown === 'review' || submitControl(after.nodes)) && keepPress(site)
        return {
          ok: true, page: shown, filled, mismatches, unverified, blank: plan.blank ?? [], submitted: false, record: record?.file ?? null, ...told(),
          ...(theirs ? { next: 'The form is filled, read back and at its last page. On this site only the person may press Submit: they now have a card on Needs you with the answers. Do not press it.' } : shown === 'review' ? { next: 'The form is filled, read back and at its last page. To send it, call site_fill again with submit: true and the person\'s words: that brings their approval card, and Submit is pressed only after their yes. Nothing else is needed for an application carried on from an earlier one.' } : {}),
        }
      }
      if (!record) return { ok: false, stopped: 'record', filled, mismatches, error: 'this form has no fill record yet; call site_fill without submit from its first page' }
      if (!args.reason || !String(args.reason).trim()) return { ok: false, stopped: 'reason', filled, mismatches, error: 'submit needs the person\'s words naming the role for sending' }
      if (ownerPressSubmit(site.site)) {
        keepPress(site)
        return { ok: false, stopped: 'owner_presses', filled, mismatches, error: `Submit is the person's press on ${site.match.platform}` }
      }
      let submitNode = submitControl(after.nodes)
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
      // Plan 042 S10: a fill the model did not fully cover, or anything that changed since the start, goes back to
      // the owner's card before any click.
      if (submitApproval?.auto) {
        // A page this run did not read, or an answer nobody has vouched for (a yes or no from an
        // earlier form never counts as vouched), is for the owner to see first.
        const auto = automatic(uncovered + reused.filter((r) => !r.vouched).length + (sheet.size ? 0 : 1))
        if (auto.allowed) {
          trace({ phase: 'automatic_submit', app_id: args.app_id, role_kind: auto.role_kind, checks: auto.checks })
        } else {
          trace({ phase: 'automatic_submit_denied', app_id: args.app_id, reasons: auto.reasons })
          submitApproval = { card: true }
        }
      }
      // Plan 047 S3: the card lists what the form holds now, and the yes is for exactly that list. The page is read
      // again after the yes is found, just before the click; anything different presses nothing and asks again.
      if (submitApproval?.card) {
        const listNow = (page) => keepSheet(root, args.app_id, buildSheet(root, args.app_id, {
          recorded: readFill(root, args.app_id)?.fields ?? [], live: adapter.readForm(page.root)?.fields ?? [], notes, blank: blanks,
        }))
        const asked = listNow(after)
        const card = ownerCard(asked.hash)
        if (card.stop) return { ...card.stop, filled, mismatches }
        trace({ phase: 'before_click', app_id: args.app_id })
        const fresh = await snapshotOf(ctx, exec, pageId, ws)
        if (fresh.error) return { ok: false, stopped: 'browser', error: fresh.error, filled, mismatches, questions: plan.questions }
        const now = listNow(fresh)
        if (now.hash !== asked.hash) {
          trace({ phase: 'form_changed', app_id: args.app_id })
          const again = ownerCard(now.hash)
          return { ...(again.stop ?? { ok: false, stopped: 'approval_required', app_id: args.app_id, message: 'The form changed while it was being checked, so nothing was pressed. Call site_fill again with the same app_id, answers and reason.', questions: [] }), filled, mismatches }
        }
        // Every read renumbers the page, so the button to press is the one in this last read.
        submitNode = submitControl(fresh.nodes)
        if (!submitNode) return { ok: false, stopped: 'no_submit', filled, mismatches, error: 'no Submit control on the page' }
        submitApproval = card.approval
      }
      const noteOutcome = (outcome) => { if (submitApproval?.grant) noteSend(root, args.app_id, { outcome: { request: submitApproval.grant.request_id, ...outcome } }) }
      // Plan 041 S4: spend the owner's submit grant immediately before the click. A stale, revoked or expired grant
      // stops here and asks again; no click happens without the grant bound to this role, site and pack.
      if (submitApproval && !submitApproval.auto) {
        let used
        try { used = consumeActionGrant(root, submitApproval.spec, { grant_id: submitApproval.grant.grant_id }) } catch (err) { used = { ok: false, reason: String(err?.message ?? err) } }
        if (!used.ok) {
          const declined = declinedSubmit()
          if (declined) return { ...declinedStop(declined), filled, mismatches }
          const again = ensureActionApproval(root, submitApproval.spec)
          return { ok: false, stopped: 'approval_required', pending_approval: again.request?.id ?? null, app_id: args.app_id, approval_request: again.request?.id ?? null, error: `The submit approval is no longer usable (${used.reason || 'expired'}); ask the owner again. Nothing was clicked.`, filled, mismatches, questions: plan.questions }
        }
        trace({ phase: 'approval_consumed', app_id: args.app_id, grant_id: submitApproval.grant.grant_id })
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
        // The yes is already used, so the card has to be told that nothing was pressed.
        noteOutcome({ state: 'not_sent', why: 'Hax could not save its note that it was about to press Submit' })
        trace({ phase: 'preflight', app_id: args.app_id, error: error.slice(0, 300) })
        return { ok: false, stopped: 'preflight', error, filled, mismatches, questions: plan.questions }
      }
      const click = await call('mcp__browser__click', { pageId, uid: submitNode.ref })
      if (click.isError) {
        noteOutcome({ state: 'unconfirmed', pressed: 'unknown', why: 'the browser reported a problem while pressing Submit' })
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
      noteOutcome(confirmed ? { state: 'sent' } : { state: 'unconfirmed', why: 'the site did not say it arrived' })
      if (recordError) {
        // The click already happened, so never report submitted:false; never ask for another click. Report the
        // recording gap so the submit can be recorded once (writeSubmitted is idempotent for the same app/pack).
        return {
          ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, record_pending: true,
          confirmed, record: record.file,
          error: `The application was submitted, but recording application/submitted failed: ${recordError.message}. Do not press Submit again; record the submission for ${args.app_id} with pack_sha ${pack.pack_sha} before treating the record as complete.`,
        }
      }
      if (!recordError) {
        const learnSite = hostOf(url) || site.match.platform
        if (learnSite) recordHistorySafely(root, { kind: 'submission', site: learnSite })
        if (learnSite) recordLearningSafely(root, { kind: 'submission', site: learnSite, form: 'application', summary: 'Application submitted.', app_id: args.app_id, agent_id: 'hax' }, new Date())
      }
      return { ok: true, page: confirmed ? 'success' : 'form', filled, mismatches, submitted: true, confirmed, record: record.file }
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
            keepPress(site)
            return { ok: false, page: 'review', stopped: 'owner_presses', filled, mismatches, error: 'Submit is the person\'s press on this site; the form is at review' }
          }
          return finish(snap, site, { questions: [], blank: [] }, null, 'review', adapter)
        }
        if (form.page === 'register') {
          const signIn = siteMeta.sign_in
          if (signIn === 'google' && form.google) {
            // Plan 041 audit follow-up: a Continue with Google click is a sign-in action and the Sign in row is locked
            // to Always ask. It needs its own host sign-in grant (bound to this site), never an automatic click.
            const spec = googleSignInSpec({ site: site.match.platform, host: hostOf(url) })
            const approval = ensureActionApproval(root, spec)
            if (!approval.ok) return { ok: false, stopped: 'approval', error: `Google sign-in needs the owner's approval, but the approval record cannot be used (${approval.error || 'closed'}). Nothing was clicked.`, filled, mismatches, ...siteMeta }
            if (approval.state === 'declined') return { ok: false, stopped: 'approval_declined', approval_request: approval.request?.id ?? null, filled, mismatches, error: 'The owner declined the Continue with Google click. Do not retry it; the owner can sign in in their Chrome.', ...siteMeta }
            if (approval.state !== 'granted') return { ok: false, stopped: 'approval_required', pending_approval: approval.request?.id ?? null, page: 'sign_in', filled, mismatches, questions: [], message: 'Continue with Google needs the owner\'s yes. The app shows the approval card inline in the conversation; tell them what needs their yes and carry on with other work. Do not wait for it, and call site_fill again only after the app hosts the grant. Do not click Google yourself.', ...siteMeta }
            let used
            try { used = consumeActionGrant(root, spec, { grant_id: approval.grant.grant_id }) } catch (err) { used = { ok: false, reason: String(err?.message ?? err) } }
            if (!used.ok) {
              const again = ensureActionApproval(root, spec)
              return { ok: false, stopped: 'approval_required', pending_approval: again.request?.id ?? null, filled, mismatches, error: `The Google sign-in approval is no longer usable (${used.reason || 'expired'}); ask the owner again. Nothing was clicked.`, ...siteMeta }
            }
            trace({ phase: 'approval_consumed', app_id: args.app_id, grant_id: approval.grant.grant_id, kind: 'google_sign_in' })
            const clicked = await run('mcp__browser__click', { pageId, uid: form.google }, 'google')
            if (clicked) return { ok: false, stopped: 'google', error: clicked.error, filled, mismatches, ...siteMeta }
            trace({ phase: 'google', url, ...siteMeta })
            // Plan 042 S7: read the page outcome after the Google click. If the registration form is still shown, stop
            // and say so plainly. If the page has moved on (for example to the application form), record that and
            // continue; the owner may still need to finish a Google account step in the browser.
            try {
              const after = await snapshotOf(ctx, exec, pageId, ws)
              if (after && !after.error) {
                const formNow = after.form ?? (() => { try { return readForm(after.root ?? after) } catch { return {} } })()
                const labels = Array.isArray(formNow.fields) ? formNow.fields.map((f) => String(f.label ?? '')) : []
                const stillRegister = Boolean(formNow.google) || labels.some((label) => /password|passcode/i.test(label))
                trace({ phase: 'google_outcome', url, left_registration: !stillRegister, ...siteMeta })
                if (stillRegister) return { ok: false, stopped: 'google', page: 'sign_in', sign_in: 'google', error: 'Continue with Google was clicked, but the page still shows the registration form. The run stopped here; check the browser and call site_fill again when the page has moved on.', filled, mismatches, ...siteMeta }
              }
            } catch { /* outcome check is best effort; the loop still continues */ }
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

        // Next was pressed and the same page is still here: say so at once, with what the page says is missing.
        const pageNow = form.fields.map((f) => labelOf(f.label)).join('|')
        if (pageNow === lastPage) {
          const says = [...new Set(snap.nodes.filter((n) => /^(StaticText|alert|text|paragraph)$/.test(n.role) && /required|please (enter|select|complete|provide|tick)|must |invalid|error/i.test(n.name)).map((n) => n.name))].slice(0, 6)
          trace({ phase: 'page_did_not_move', hop })
          return { ok: false, stopped: 'page_did_not_move', page: 'form', filled, mismatches, page_says: says, questions: form.fields.filter((f) => f.required && f.kind !== 'checkbox' && heldValue(f) === null).map((f) => f.label), ...told(), error: 'Next was pressed once and the page did not move on. Read this page, put right what it asks for, then call site_fill again.' }
        }

        const declaration = boxes(form.fields)
        if (declaration.person.length) { trace({ phase: 'declaration', person: declaration.person }); return { ok: false, stopped: 'declaration', page: 'form', declarations: declaration.person, filled, mismatches, questions: [] } }
        const known = answersFor(root, args, form.fields, lookBack)
        const plan = adapter.planFill(form.fields, known.answers)
        const byRef = new Map(form.fields.map((f) => [f.ref, f.label]))
        const declOf = (ref) => byRef.get(ref) ?? 'terms'
        const autoLabels = declaration.auto.map(declOf)
        const reviewLabels = declaration.review.map(declOf)
        // Plan 041 S4: declarations that are not automatic need the owner's exact yes. No token or owner_approved flag
        // ticks them; a host-issued declaration grant bound to these labels, role and site must be spent before they
        // are ticked. Without one, a pending card is created and the form stops before any declaration is touched.
        let declarationApproval = null
        // A declaration box already ticked, with the person's own yes to these words used on it, is not asked again.
        let agreed = null
        const ticked = (ref) => form.fields.find((f) => f.ref === ref)?.checked === true
        if (reviewLabels.length) {
          const info = roleInfoOf(root, args.app_id)
          const spec = declarationSpec({
            appId: args.app_id, role: info.role || args.app_id, employer: info.employer || '',
            site: site.match.platform, host: hostOf(url), labels: reviewLabels,
            form: String(snap.title || 'Application form').slice(0, 200),
          })
          if (declaration.review.every(ticked)) agreed = findSpentApproval(root, { ...spec, within_ms: 86400e3 })
          const approval = agreed ? { ok: true, state: 'agreed' } : ensureActionApproval(root, spec)
          if (!approval.ok) {
            trace({ phase: 'approval', app_id: args.app_id, error: String(approval.error || 'closed').slice(0, 300) })
            return { ok: false, stopped: 'approval', error: `Declarations need the owner's approval, but the approval record cannot be used (${approval.error || 'closed'}). Nothing was ticked.`, declarations: reviewLabels, auto_declarations: autoLabels, filled, mismatches, questions: plan.questions }
          }
          if (approval.state === 'declined') {
            trace({ phase: 'approval_declined', app_id: args.app_id, request: approval.request?.id ?? null })
            return { ok: false, stopped: 'approval_declined', declarations: reviewLabels, auto_declarations: autoLabels, approval_request: approval.request?.id ?? null, filled, mismatches, questions: plan.questions, error: 'The owner declined these declarations. Do not tick them or retry; nothing was ticked.' }
          }
          if (!agreed && approval.state !== 'granted') {
            trace({ phase: 'declaration_review', labels: reviewLabels, auto: autoLabels, questions: plan.questions, request: approval.request?.id ?? null })
            return { ok: false, stopped: 'approval_required', pending_approval: approval.request?.id ?? null, declarations: reviewLabels, auto_declarations: autoLabels, filled, mismatches, unverified, questions: plan.questions, message: 'These declarations need the owner\'s exact yes. The app shows the approval card inline in the conversation; tell them what needs their yes and carry on with other work. Do not wait for it. The app will tell you if the owner approves, then call site_fill again with the same app_id and answers. Do not tick them yourself.' }
          }
          if (!agreed) declarationApproval = { spec, grant: approval.grant }
        }
        // Only now is the page worked on, so a stop for the owner's card above does not count its answers twice.
        kept.push(...known.kept); reused.push(...known.reused); changed.push(...known.changed); check.push(...known.check)
        for (const k of known.kept) sheet.set(labelOf(k.label), { label: labelOf(k.label), value: k.value })
        noteSources(notes, known, args.answers ?? {}, form.fields)
        blanks.push(...(plan.blank ?? []))
        const unchecked = (refs) => refs.filter((ref) => !ticked(ref))
        const tickRefs = [...unchecked(declaration.auto), ...(declarationApproval ? unchecked(declaration.review) : [])]
        const declarationProvenance = {
          staged: reviewLabels.length > 0,
          auto: autoLabels,
          review: reviewLabels,
          approved: Boolean(agreed),
          approved_at: agreed?.spent_at ?? null,
          ...(agreed ? { grant_id: agreed.grant_id } : {}),
        }
        if (declarationApproval) {
          let used
          try { used = consumeActionGrant(root, declarationApproval.spec, { grant_id: declarationApproval.grant.grant_id }) } catch (err) { used = { ok: false, reason: String(err?.message ?? err) } }
          if (!used.ok) {
            const again = ensureActionApproval(root, declarationApproval.spec)
            return { ok: false, stopped: 'approval_required', pending_approval: again.request?.id ?? null, declarations: reviewLabels, auto_declarations: autoLabels, filled, mismatches, unverified, questions: plan.questions, error: `The declaration approval is no longer usable (${used.reason || 'expired'}); ask the owner again. Nothing was ticked.` }
          }
          declarationProvenance.approved = true
          declarationProvenance.approved_at = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
          declarationProvenance.grant_id = declarationApproval.grant.grant_id
          trace({ phase: 'declaration_approved', labels: reviewLabels, grant_id: declarationApproval.grant.grant_id })
        }
        // A click turns a box over, so no box is clicked twice: never one already ticked, and a declaration box only here.
        const declared = new Set([...declaration.auto, ...declaration.review])
        const planned = plan.steps.filter((s) => !(s.action === 'click' && (declared.has(s.ref) || ticked(s.ref))))
        const steps = [...planned, ...tickRefs.map((ref) => ({ ref, label: declOf(ref), action: 'click', value: true }))]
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
        // Plan 042 S10: record what the form asked and how the fill went. Labels and counts only; no values or page text.
        {
          const learnSite = hostOf(url) || site.match.platform
          const labels = (form.fields ?? []).map((f) => String(f.label ?? '').trim()).filter(Boolean).slice(0, 40)
          if (learnSite && labels.length) {
            recordLearningSafely(root, { kind: 'form_seen', site: learnSite, form: 'application', summary: `Application form seen on ${learnSite}.`, fields: labels, app_id: args.app_id, agent_id: 'hax' }, new Date())
            recordHistorySafely(root, { kind: 'fill_result', site: learnSite, ok: mismatches.length === 0, mismatches: mismatches.length })
            recordLearningSafely(root, { kind: 'fill_result', site: learnSite, form: 'application', summary: mismatches.length ? `Fill had ${mismatches.length} mismatch${mismatches.length === 1 ? '' : 'es'}.` : 'Form filled cleanly.', ok: mismatches.length === 0, mismatches: mismatches.length, app_id: args.app_id, agent_id: 'hax' }, new Date())
          }
        }
        unverified = back.filter((r) => r.unverified).map((r) => r.label)
        uncovered += unverified.length + (plan.blank ?? []).filter((label) => form.fields.some((f) => f.label === label && f.kind === 'yes_no')).length
        filled += done.length
        for (const step of done) sheet.set(labelOf(step.label), { label: labelOf(step.label), value: step.value === true ? 'ticked' : String(step.value) })
        trace({ phase: 'readback', hop, filled: steps.length, mismatches: mismatches.map((m) => ({ label: m.label, typed: m.typed, shown: m.shown })) })
        if (mismatches.length) return { ok: false, page: 'form', filled, mismatches, unverified, questions: plan.questions }
        if (plan.questions.length) { trace({ phase: 'question', questions: plan.questions }); return { ok: true, page: 'form', filled, mismatches, unverified, blank: plan.blank ?? [], stopped: 'question', questions: plan.questions, ...told() } }
        // The read-back took a new snapshot, so the Next control must come from that one. Every snapshot renumbers uids.
        const afterForm = adapter.readForm(after.root)
        const nextRef = afterForm?.next ?? form.next
        if (nextRef) {
          const bad = await run('mcp__browser__click', { pageId, uid: nextRef }, 'next')
          if (bad) return { ok: false, stopped: 'next', error: bad.error, filled, mismatches }
          trace({ phase: 'next', ref: nextRef })
          lastPage = pageNow
          try { saveSheet(after.title, site, declarationProvenance) } catch (err) { trace({ phase: 'record', error: String(err.message ?? err).slice(0, 200) }) }
          await pages()
          continue
        }

        return finish(after, site, plan, declarationProvenance, 'form', adapter)
      }
      return { ok: false, stopped: 'too_many_pages', filled, mismatches, error: 'the form did not reach its review page in six steps' }
    },
  }

  // Plan 047 S3: a send also keeps what the card needs afterwards: which chat filled the form and, when a run that had
  // the person's yes stops before Submit, why. That yes is then used up, so trying again asks them again.
  const fillForm = siteFill.execute
  siteFill.execute = async (args, exec) => {
    const root = process.env.HAXJOBS_WORKSPACE || findRoot()
    if (!args?.submit || !args?.app_id || !root) return fillForm(args, exec)
    const session = sessionIdOf(exec)
    if (session) noteSend(root, args.app_id, { session })
    const waiting = () => readApprovals(root).grants.filter((g) => g.type === 'submit' && g.state === 'active' && g.app_id === args.app_id)
    const before = new Set(waiting().map((g) => g.grant_id))
    let result, thrown
    try { result = await fillForm(args, exec) } catch (error) { thrown = error }
    const stillHolds = result?.submitted || ['approval_required', 'approval_declined', 'approval', 'reason'].includes(result?.stopped)
    if (!stillHolds) {
      for (const grant of waiting().filter((g) => before.has(g.grant_id))) {
        noteSend(root, args.app_id, { outcome: { request: grant.request_id, state: 'not_sent', why: whyNotSent(result, thrown) } })
        try { revokeGrant(root, { grant_id: grant.grant_id, by: 'site_fill', reason: 'the send stopped before Submit was pressed' }) } catch (error) { trace({ phase: 'revoke_failed', error: String(error?.message ?? error).slice(0, 200) }) }
      }
    }
    if (thrown) throw thrown
    return result
  }
  // Plan 058 slice 3: site_fill is job-seeking work and runs only inside the host's active run. A direct owner request
  // for one role carries the apply run; a due apply step carries its own. The action and its evidence go into that run.
  const withSubmit = siteFill.execute
  siteFill.execute = async (args, exec) => {
    const root = process.env.HAXJOBS_WORKSPACE || findRoot()
    const check = checkJobTool(root, 'site_fill', { args: args ?? {} })
    if (!check.ok) throw new Error(check.error)
    const startedAt = Date.now()
    const out = await withSubmit(args, exec)
    if (root && args?.dry_run !== true) {
      try {
        noteToolAction(root, 'site_fill', { runId: check.run.id, startedAt, result: out, evidence: { kind: 'fill', app_id: args?.app_id ?? null, submitted: out?.submitted === true }, summary: 'site_fill', now: new Date() })
      } catch (error) { console.warn('hj-sites: could not record site_fill in its run', error?.message ?? error) }
    }
    return out
  }

  // Plan 042 S7: the host sign-in specialist. Hax passes one non-secret request; the host asks the owner's card,
  // drives the open page through the separate browser worker and returns only a plain outcome. It never takes a
  // password, code or token from the model. Sign-up and reset with a use-once password wait for the protected fill path.
  // Plan 042 S7: protected mailbox lookup. It finds one recent code from the site's own sender, holds it in the
  // in-process code vault, and returns only the opaque reference, expiry and purpose to the model. The host token stays
  // in this plugin; site_identity code_share uses it after the owner's card.
  const siteCode = {
    name: 'site_code',
    description: 'Find one recent one-time code or sign-in link from the site\'s own email and hold it for a code or link share (Plan 042). Give the exact HTTPS origin and purpose: one_time for a code, reset for a password reset code, link for a clickable sign-in link such as a careers site sends. It returns only an opaque reference and expiry, never the code or link. Then call site_identity with kind code_share (for a code) or link_share (for a link), that reference, the origin and the purpose; the owner sees a card with the exact site before the code is shared or the link opened. It is used once and expires in ten minutes. It stops and reports plainly when nothing recent is found or the mailbox cannot be read.',
    parameters: {
      type: 'object',
      properties: {
        origin: { type: 'string', description: 'The exact HTTPS origin the code is for, such as https://careers.example.com' },
        purpose: { type: 'string', enum: ['one_time', 'reset', 'link'], description: 'one_time for a code, reset for a password reset code, link for a clickable sign-in link' },
        account: { type: 'string', description: 'The mailbox account label, when more than one is connected' },
      },
      required: ['origin'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      const root = process.env.HAXJOBS_WORKSPACE || findRoot()
      if (!root) return { ok: false, stopped: 'no_person', error: 'no person folder is open' }
      const origin = String(args?.origin ?? '').trim()
      const purpose = args?.purpose === 'reset' ? 'reset' : args?.purpose === 'link' ? 'link' : 'one_time'
      if (!/^https:\/\/[^/\s]+\/?$/.test(origin)) return { ok: false, stopped: 'bad_request', error: 'site_code needs an exact HTTPS origin such as https://careers.example.com, with no path' }
      try {
        const searchOpts = { origin, purpose, now: new Date(), vault: sharedVault, account: args?.account ?? null, search: (opts) => mailSearch(root, opts), thread: (opts) => mailThread(root, opts) }
        const out = purpose === 'link' ? await lookupSignInLinkFromMail(root, searchOpts) : await lookupCodeFromMail(root, searchOpts)
        if (!out.ok) return { ok: false, stopped: 'no_code', error: out.error || (purpose === 'link' ? 'No recent sign-in link was found from this site.' : 'No recent one-time code was found from this site.') }
        codeTokens.set(out.reference, { token: out.token, expires_at: out.expires_at, origin: out.host, purpose })
        trace({ phase: 'code_lookup', origin, purpose, ok: true })
        return { ok: true, reference: out.reference, expires_at: out.expires_at, purpose: out.purpose, host: out.host }
      } catch (error) {
        const message = String(error?.message ?? error).slice(0, 240)
        trace({ phase: 'code_lookup', origin, purpose, ok: false })
        return { ok: false, stopped: 'error', error: message }
      }
    },
  }

  const siteIdentity = {
    name: 'site_identity',
    description: 'Sign in on the open site page through the host sign-in specialist (Plan 042). Use it for a saved sign-in, creating an account or resetting a password on the page that is already open. It takes only non-secret details: kind, site, host, login, name and ordinary fields. Never pass a password, one-time code, token or cookie. If it returns approval_required, the owner is being asked on a card inline in the conversation; tell them what needs their yes and carry on with other work. Do not wait for it, and repeat the same call with the same details only after the app hosts the grant. It stops on a CAPTCHA or security check and tells you where; never try to get round a check. For a site that signs in with Google, use kind google with the site and exact host; the owner card asks before one click on Continue with Google and no password is typed. For one-time codes or email sign-in links, first call site_code to get an opaque reference, then call this tool with kind code_share (a code) or link_share (a clickable sign-in link), that reference, the exact origin and purpose; the owner card asks before the code is shared or the link opened, and neither is ever shown to you.',
    parameters: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: ['signin', 'signup', 'google', 'reset', 'code_share', 'link_share'], description: 'signin, signup, google, reset, code_share or link_share' },
        site: { type: 'string', description: 'The site name in plain words, when known' },
        host: { type: 'string', description: 'The exact site host, such as careers.example.com' },
        login: { type: 'string', description: 'The login email or user name for the account' },
        name: { type: 'string', description: 'The person\'s name for a sign-up' },
        fields: { type: 'object', description: 'Ordinary non-secret sign-up fields by label, for example first name or phone' },
        reference: { type: 'string', description: 'For code_share or link_share: the opaque reference from site_code' },
        origin: { type: 'string', description: 'For code_share or link_share: the exact HTTPS origin it is for' },
        purpose: { type: 'string', enum: ['one_time', 'reset', 'link'], description: 'For code_share: one_time or reset; for link_share: link' },
      },
      required: ['kind'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(args, exec) {
      const root = process.env.HAXJOBS_WORKSPACE || findRoot()
      if (!root) return { ok: false, stopped: 'no_person', error: 'no person folder is open' }
      const ws = config.workspace || root
      const kind = String(args?.kind ?? '')
      if (!['signin', 'signup', 'google', 'reset', 'code_share', 'link_share'].includes(kind)) return { ok: false, stopped: 'bad_request', error: 'site_identity needs kind signin, signup, google, reset, code_share or link_share' }
      const shareKind = kind === 'code_share' || kind === 'link_share'
      let host = null
      if (shareKind) {
        if (!String(args?.origin ?? '').trim() || !String(args?.reference ?? '').trim()) return { ok: false, stopped: 'bad_request', error: `${kind} needs a reference from site_code and the exact HTTPS origin` }
        try { host = new URL(String(args.origin)).hostname.toLowerCase() } catch { return { ok: false, stopped: 'bad_request', error: 'the code origin must be an exact HTTPS origin such as https://careers.example.com' } }
      } else {
        const givenHost = String(args?.host ?? '').trim().toLowerCase().replace(/\.$/, '')
        host = normalizeHost(givenHost)
        if (!host || host !== givenHost) return { ok: false, stopped: 'bad_request', error: 'site_identity needs an exact site host such as careers.example.com, with no web address or path' }
      }
      try {
        const listed = await callTool(ctx, exec, 'mcp__browser__list_pages', {}, ws)
        if (listed.isError) return { ok: false, stopped: 'browser', error: listed.text }
        // Plan 042 S7 follow-up: with more than one tab open, use the tab for this exact host. Without this a
        // link share could take the link while another tab was selected and lose the one-time link.
        const rows = [...String(listed.text ?? '').matchAll(/^(\d+):\s+(\S+)(\s+\[selected\])?/gm)].map((m) => ({ pageId: Number(m[1]), url: m[2], selected: !!m[3] }))
        const onHost = rows.find((r) => { try { return new URL(r.url).hostname.toLowerCase() === host } catch { return false } })
        if (onHost && !onHost.selected) {
          const picked = await callTool(ctx, exec, 'mcp__browser__select_page', { pageId: onHost.pageId }, ws)
          if (picked.isError) return { ok: false, stopped: 'browser', error: picked.text }
        }
        const page = onHost ?? selectedPageId(listed.text)
        if (!page) return { ok: false, stopped: 'no_page', error: 'Open the site sign-in or sign-up page in the HaxJobs browser first.' }
        trace({ phase: 'identity_enter', kind, host })
        const workerCall = async (name, callArgs = {}) => callTool(ctx, exec, `mcp__browser__${name}`, callArgs, ws)
        const secretFill = async ({ kind, uid, value, host: h, origin }) => {
          const r = await callTool(ctx, exec, 'mcp__browser__fill_secret', { pageId: page.pageId, uid, value, kind, ...(origin ? { origin } : { host: h ?? host }) }, ws)
          if (r.isError) throw new Error(r.text)
          return r.text
        }
        const browser = makeIdentityBrowser({ call: workerCall, pageId: page.pageId, host, savedNameFor: (h, login) => savedLoginNameFor(h, login), secretFill })
        const hostApi = makeIdentityHost({ root, bankPath: defaultBankPath(), browser, now: () => new Date(), codeVault: sharedVault })
        const request = shareKind ? { kind, reference: args.reference, origin: args.origin, purpose: kind === 'link_share' ? 'link' : (args.purpose ?? 'one_time') } : args
        if (shareKind) {
          const held = codeTokens.get(String(args.reference))
          if (!held || Date.parse(held.expires_at) <= Date.now()) { codeTokens.delete(String(args.reference)); return { ok: false, kind, stopped: 'no_code', error: 'No held one-time code matches that reference. Call site_code again.' } }
          hostApi.rememberCodeToken(String(args.reference), held.token)
        }
        let result
        try { result = await hostApi.run(request) } catch (error) {
          const message = String(error?.message ?? error)
          const waiting = /approval card is waiting|has not approved|needs the owner/i.test(message)
          trace({ phase: 'identity_stop', kind, host, ok: false, stopped: waiting ? 'approval_required' : 'error' })
          return { ok: false, kind, stopped: waiting ? 'approval_required' : 'error', error: message.slice(0, 300) }
        }
        if (shareKind && result?.ok === true) codeTokens.delete(String(args.reference))
        const safe = {
          ok: result?.ok === true, kind: result?.kind ?? kind, outcome: result?.outcome ?? null,
          evidence: typeof result?.evidence === 'string' ? result.evidence.slice(0, 200) : '',
          message: typeof result?.message === 'string' ? result.message.slice(0, 300) : '',
          ...(result?.saved !== undefined ? { saved: result.saved === true } : {}),
          ...(result?.use_once !== undefined ? { use_once: result.use_once === true } : {}),
          ...(result?.ok === true ? {} : { stopped: result?.outcome ?? 'error' }),
        }
        trace({ phase: 'identity_done', kind, host, ok: safe.ok === true, outcome: safe.outcome })
        return safe
      } catch (error) {
        const message = String(error?.message ?? error).slice(0, 300)
        trace({ phase: 'identity_stop', kind, host, ok: false, stopped: 'error' })
        return { ok: false, kind, stopped: 'error', error: message }
      }
    },
  }

  // Register identity first and fill last so callers that pick the last registered site tool still get site_fill.
  ctx.effect(() => { ctx.tools.register(siteIdentity); ctx.tools.register(siteCode); ctx.tools.register(siteFill) })
}
