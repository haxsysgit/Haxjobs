// Plan 011: the mail commands every harness calls the same way (hj mail ..., and the MCP tools in slice 7).
// Outputs are counts, labels and dates: no subject, address, token or text leaves the mail store through them.
// Plan 011.5: accounts name a provider (imap, gmail or stub); sync and live go through the provider interface.
import { existsSync as _exists } from 'node:fs'
import { paths } from '../root.mjs'
import { loadAccounts, readCursor, listRecords } from './store.mjs'
import { imapClient } from './fetch.mjs'
import { getProvider, accountStatus } from './provider.mjs'
import { requireMailTool } from './tool-permissions.mjs'
import { mailActionPayload } from './approval.mjs'
import { syncJobsAfterMail } from '../jobstate.mjs'

/**
 * Each inbox: its label, provider, whether it is connected (and needs a reconnect), when it was last read, how many
 * records are kept. Counts and labels only: no address, subject, token or client secret leaves this.
 */
export function mailAccounts(root) {
  const p = paths(root)
  const dir = p.mail
  const accounts = loadAccounts(dir)
  const clientReady = _exists(_join(p.secrets, 'gmail-client.json'))
  return {
    mail_folder: dir,
    client_ready: clientReady,
    gmail_client_ready: clientReady,
    accounts: accounts.map((a) => {
      const c = readCursor(dir, a.label)
      const status = accountStatus(root, a)
      return {
        label: a.label,
        provider: status.provider,
        host: a.host ?? null,
        mailboxes: a.mailboxes,
        password_set: status.password_set,
        connected: status.connected,
        needs_reconnect: status.needs_reconnect,
        reconnect_reason: status.reconnect_reason,
        client_ready: status.client_ready,
        synced_at: c?.synced_at ?? null,
        records: listRecords(dir, a.label).length,
      }
    }),
    note: accounts.length ? undefined : 'No accounts yet: connect your email (hj mail connect or the app), or write accounts.json in the mail folder and .secrets.env in the app secrets folder (Plan 011; Plan 041 moved secrets out of the person folder).',
  }
}

/**
 * Reads new mail for one account or all of them, through each account's provider. A login or provider failure stops
 * that account at once (no retry). `provider` may be a provider object or factory for tests; `providerFactory` is an
 * alias; `makeClient` stays for IMAP tests. The IMAP path still calls fetchAccount unchanged, through the adapter.
 */
export async function mailSync(root, { account = null, since = null, dryRun = false, makeClient = imapClient, provider = null, providerFactory = null, now = new Date() } = {}) {
  const dir = paths(root).mail
  const all = loadAccounts(dir)
  const chosen = account ? all.filter((a) => a.label === account) : all
  if (account && !chosen.length) throw new Error(`mail: no account labelled "${account}" in accounts.json`)
  const factory = typeof providerFactory === 'function' ? providerFactory : typeof provider === 'function' ? provider : null
  const results = []
  for (const a of chosen) {
    try {
      const mail = factory ? await factory(a, { mailDir: dir }) : provider && typeof provider === 'object' ? provider : await getProvider(root, a, { mailDir: dir, options: { makeClient } })
      const summary = await mail.listNew({ since, dryRun, now, mailDir: dir })
      results.push({ account: a.label, provider: a.provider ?? 'imap', ...summary })
    } catch (err) {
      results.push({ account: a.label, error: String(err.message ?? err).replace(/[\w.+-]+@[\w.-]+/g, '<address>'), stopped: true, ...(err?.code ? { code: String(err.code) } : {}) })
    }
  }
  return { results }
}

// ---- Slices 4 to 6: review (recognise and match), decide, propose, apply ----
import { mkdirSync as _mkdir, readFileSync as _read, writeFileSync as _write } from 'node:fs'
import { join as _join } from 'node:path'
import { recognise, RULES_VERSION, KINDS } from './recognise.mjs'
import { applications, match } from './match.mjs'
import { updateRecord } from './store.mjs'
import { readTimeline, validate, append } from '../timeline.mjs'
import { modelRevision } from '../root.mjs'
import { loadModel } from '../model.mjs'
import { advanceContactsFromMail } from '../wayin-mail.mjs'

/** Kinds that become a response/received line once matched. */
export const REPLY_KINDS = ['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer']

const brief = (r) => ({ id: r.id, account: r.account, date: r.date, from_domain: r.from?.domain, subject: (r.subject ?? '').slice(0, 120),
  kind: r.recognised?.kind ?? null, decided_by: r.recognised?.decided_by ?? null, match: r.match?.status ?? null, app_id: r.match?.app_id ?? null,
  candidates: (r.match?.candidates ?? []).map((c) => c.app_id), ...(r.match?.among ? { among: r.match.among } : {}), ...(r.match?.group ? { group: r.match.group } : {}),
  ...(r.match?.tie_break ? { tie_break: r.match.tie_break } : {}), deadline: r.recognised?.deadline ?? null, suspicious: r.recognised?.suspicious ?? false })

/** The names in their record that a letter about them would use: projects, courses, places they studied. Not employers. */
function recordNames(root) {
  try {
    return Object.values(loadModel(root)?.objects ?? {}).filter((o) => /^(project|education)\//.test(o.id))
      .flatMap((o) => [o.values?.name, o.values?.qualification, ...(o.values?.aliases ?? [])]).filter((n) => typeof n === 'string' && n.trim().length >= 4)
  } catch { return [] }
}

/** Mail about the person that nobody has dealt with, and what the rules put aside without anyone reading it. */
function notRead(rows, now) {
  const since = new Date(now.getTime() - 14 * 864e5).toISOString()
  const aside = rows.filter((r) => r.decided_by === 'rule:not-job-related' && r.date >= since)
  return {
    about_you: rows.filter((r) => r.kind === 'about_you' && String(r.decided_by).startsWith('rule:')).map(({ id, account, date, from_domain, subject, deadline }) => ({ id, account, date, from_domain, subject, deadline })),
    put_aside_unread: { count: aside.length, subjects: aside.slice(-15).map((r) => r.subject) },
    note: 'about_you is news about the person: open each one, say what it means and any day in it, and put what it changes on their record. The ones put aside were sorted by their subject and words only. Never say they need nothing unless you have opened them; say you have not read them.',
  }
}

/** When each sent role's form was recorded as filled (fill.json), a stand-in for the send time on lines without one. */
function filledTimes(dir, events) {
  const out = {}
  if (!dir) return out
  for (const e of events) {
    if (e.event !== 'application/submitted' || e.submitted_time || out[e.app_id]) continue
    const f = _join(dir, e.app_id, 'fill.json')
    try { if (_exists(f)) { const at = JSON.parse(_read(f, 'utf8')).filled_at; if (at) out[e.app_id] = at } } catch { /* an unreadable record is no time */ }
  }
  return out
}

/**
 * Stages 3 and 4 over every kept record: recognise what is new (or everything with `all`, after the rules change),
 * and match again against the timeline as it stands. A decision the owner or agent made with `decide` is kept.
 */
export function mailReview(root, { all = false, skipGate = false, dryRun = false } = {}) {
  if (!skipGate) requireMailTool(root, 'mail_review', { payload: mailActionPayload('mail_review', { all }) })
  const p = paths(root)
  const { events } = readTimeline(p.timeline)
  const apps = applications(events, { filledAt: filledTimes(p.applications, events) })
  // Oldest first, and each match counted at once: two acknowledgements of one batch must not both go to one role.
  const records = listRecords(p.mail).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  const names = recordNames(root)
  const byId = new Map(apps.map((a) => [a.app_id, a]))
  const apply = (rec, patch) => dryRun ? { ...rec, ...patch } : updateRecord(p.mail, rec, patch)
  const counts = { records: records.length, kind: {}, match: {} }
  const questions = []
  const rows = []
  for (let r of records) {
    const decided = r.recognised?.decided_by && !String(r.recognised.decided_by).startsWith('rule:')
    if (!decided && (all || !r.recognised || r.recognised.rules_version !== RULES_VERSION)) r = apply(r, { recognised: recognise(r, { names }) })
    // Mail with no job words is noise, unless it comes from the domain of a company applied to: a short "can we talk
    // on Tuesday?" from an employer must never be dropped.
    if (r.recognised.decided_by === 'rule:not-job-related') {
      const probe = match({ ...r, recognised: { kind: 'unknown' } }, apps)
      if (probe.candidates.some((c) => c.reasons?.some((x) => x.includes("company's domain")))) {
        r = apply(r, { recognised: { ...r.recognised, kind: 'unknown', decided_by: 'rule:from-an-employer', confidence: 0 } })
      }
    }
    if (r.match?.status !== 'confirmed') r = apply(r, { match: match(r, apps) })
    const k = r.recognised.kind, m = r.match.status
    if (['matched', 'confirmed'].includes(m) && REPLY_KINDS.includes(k)) byId.get(r.match.app_id)?.replies.push({ kind: k, message_id: r.message_id ?? `record:${r.id}` })
    counts.kind[k] = (counts.kind[k] ?? 0) + 1
    counts.match[m] = (counts.match[m] ?? 0) + 1
    rows.push(brief(r))
    const replyish = REPLY_KINDS.includes(k) // a lead is kept and counted, not a question
    if (k === 'unknown' || (k === 'about_you' && !decided) || (r.recognised.suspicious && !decided) || (replyish && !['matched', 'confirmed'].includes(m))) questions.push(brief(r))
  }
  return { counts, questions, rows }
}

/**
 * The fixed shape through which the agent or the owner decides a message the rules could not: a kind from the list,
 * and an application that exists (or none). Anything else is refused. This is the model step of the pipeline.
 */
export function mailDecide(root, id, { kind, app_id = null, by = 'agent' } = {}) {
  requireMailTool(root, 'mail_decide', { payload: mailActionPayload('mail_decide', { id, kind, app_id, by }) })
  const p = paths(root)
  if (!KINDS.includes(kind) || kind === 'unknown') throw new Error(`mail: kind must be one of ${KINDS.filter((k) => k !== 'unknown').join(', ')}`)
  if (!['agent', 'owner'].includes(by)) throw new Error('mail: by must be agent or owner')
  const r = listRecords(p.mail).find((x) => x.id === id)
  if (!r) throw new Error(`mail: no record ${id}`)
  if (app_id && !applications(readTimeline(p.timeline).events).some((a) => a.app_id === app_id)) throw new Error(`mail: ${app_id} is not in the timeline`)
  const recognised = { ...(r.recognised ?? {}), kind, decided_by: by, confidence: 1, rules_version: RULES_VERSION, reasons: [...(r.recognised?.reasons ?? []), `decided by the ${by}`] }
  const m = app_id ? { status: 'confirmed', app_id, points: null, candidates: r.match?.candidates ?? [] } : { status: ['noise', 'about_you'].includes(kind) ? 'skipped' : 'none', app_id: null, points: 0, candidates: [] }
  return brief(updateRecord(p.mail, r, { recognised, match: m }))
}

// A role told apart from others like it by its send time is fairly sure; by being the only one open, less so: that
// one waits for a yes in the live run (0.8).
const matchConfidence = (m) => (m.status === 'confirmed' ? 1 : m.tie_break === 'sent_time' ? 0.85 : m.tie_break === 'only_open' ? 0.75 : m.points >= 10 ? 0.95 : m.points >= 8 ? 0.9 : 0.8)

/**
 * Stage 5: the timeline lines the matched messages would make, each checked, none written. Messages already behind a
 * line are left out (log once). With `minConfidence`, only lines at least that sure (the live run's automatic part).
 */
export function mailPropose(root, { model, by = 'agent', minConfidence = 0, write = true, now = new Date(), skipGate = false } = {}) {
  if (!skipGate) requireMailTool(root, 'mail_propose', { payload: mailActionPayload('mail_propose', { model }) })
  const p = paths(root)
  if (by === 'agent' && !model) throw new Error('mail: propose needs the agent model id (--model)')
  const { events } = readTimeline(p.timeline)
  const logged = new Set(events.filter((e) => e.source === 'mail').map((e) => e.message_id))
  // One line per thing that happened: a reminder of a task already logged (same role and deadline), or a second
  // acknowledgement, adds nothing (Civil Service sent three reminders, Lendable two acknowledgements; 2026-11-16).
  const seenKey = new Set(events.filter((e) => e.event === 'response/received').map((e) => (e.kind === 'acknowledged' ? `${e.app_id}|acknowledged` : `${e.app_id}|${e.kind}|${['rejection', 'offer'].includes(e.kind) ? '' : (e.deadline ?? '')}`)))
  // A role already closed by a rejection or an outcome needs no further acknowledgement or task line.
  // When each role was closed; mail from before that day still happened and is still logged (RWA acknowledged, then said no).
  const closed = new Map()
  for (const e of events) if (e.event === 'outcome/recorded' || (e.event === 'response/received' && e.kind === 'rejection')) {
    const day = String(e.received_at ?? e.ts).slice(0, 10)
    if (!closed.has(e.app_id) || day < closed.get(e.app_id)) closed.set(e.app_id, day)
  }
  // Before 2026-11-15 "screen" was the one word for any next step, a task included (the Civil Service exercises were
  // logged as a screen on 2026-11-02), so an old screen line already covers a task or intro call on that role.
  const screened = new Set(events.filter((e) => e.event === 'response/received' && e.kind === 'screen').map((e) => e.app_id))
  const keyOf = (app, k, deadline) => (k === 'acknowledged' ? `${app}|acknowledged` : `${app}|${k}|${['rejection', 'offer'].includes(k) ? '' : (deadline ?? '')}`)
  const rev = modelRevision(root)
  const out = [], skipped = []
  for (const r of listRecords(p.mail)) {
    const k = r.recognised?.kind, m = r.match
    if (!REPLY_KINDS.includes(k) || !m || !['matched', 'confirmed'].includes(m.status)) continue
    const message_id = r.message_id ?? `record:${r.id}`
    if (logged.has(message_id)) continue
    const key = keyOf(m.app_id, k, r.recognised.deadline)
    if (seenKey.has(key)) { skipped.push({ ...brief(r), error: 'repeats a line already there (a reminder, a second acknowledgement or a second rejection)' }); continue }
    if (['acknowledged', 'task', 'intro_call'].includes(k) && closed.has(m.app_id) && r.date.slice(0, 10) > closed.get(m.app_id)) { skipped.push({ ...brief(r), error: 'the role is already closed in the timeline' }); continue }
    if (['task', 'intro_call'].includes(k) && screened.has(m.app_id)) { skipped.push({ ...brief(r), error: 'an older screen line already covers this step' }); continue }
    const confidence = Math.min(r.recognised.confidence ?? 0, matchConfidence(m))
    if (confidence < minConfidence) { skipped.push({ ...brief(r), confidence }); continue }
    const e = {
      ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'response/received', app_id: m.app_id, campaign_id: p.campaign.id, model_revision: rev,
      by, model: by === 'owner' ? 'owner' : model, kind: k, received_at: r.date.slice(0, 10),
      ...(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(r.date) ? { arrived_at: r.date } : {}),
      ...(r.recognised.deadline ? { deadline: r.recognised.deadline } : {}),
      source: 'mail', message_id, account: r.account, from_domain: r.from?.domain ?? '', subject: (r.subject ?? '').slice(0, 120),
      decided_by: r.recognised.decided_by, confidence,
    }
    const errs = validate(e, p.campaign.id)
    if (errs.length) { skipped.push({ ...brief(r), error: errs.join('; ') }); continue }
    logged.add(message_id)
    seenKey.add(key)
    out.push(e)
  }
  out.sort((a, b) => (a.received_at < b.received_at ? -1 : a.received_at > b.received_at ? 1 : 0))
  let file = null
  if (write && out.length) {
    const dir = _join(p.mail, 'proposals')
    _mkdir(dir, { recursive: true })
    file = _join(dir, `${now.toISOString().replace(/[:.]/g, '-')}.json`)
    _write(file, JSON.stringify({ made_at: now.toISOString(), events: out }, null, 2) + '\n')
  }
  return { file, events: out, skipped }
}

/** Stage 6: writes the approved lines of a proposals file through the timeline's own append (its checks and log-once). */
export function mailApply(root, file, { only = null, now = new Date(), skipGate = false } = {}) {
  if (!skipGate) requireMailTool(root, 'mail_apply', { payload: mailActionPayload('mail_apply', { file, only }) })
  const p = paths(root)
  if (!_exists(file)) throw new Error(`mail: no proposals file ${file}`)
  const { events } = JSON.parse(_read(file, 'utf8'))
  const pick = only ? new Set(only) : null
  const added = [], refused = []
  events.forEach((e, i) => {
    if (pick && !pick.has(i + 1)) return
    try { append(p.timeline, { ...e, ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }, { campaignId: p.campaign.id }); added.push(i + 1) }
    catch (err) { refused.push({ n: i + 1, error: err.message }) }
  })
  // Plan 034 S4: mail from a recorded contact moves that contact to replied and the company to Talking.
  let contact_mail = []
  try { contact_mail = advanceContactsFromMail(root, { now, model: events.find((e) => typeof e.model === 'string' && e.model !== 'owner')?.model ?? 'deepseek-flash', by: 'agent' }) } catch { contact_mail = [] }
  // Plan 042 S1: a mail reply or outcome moves the job to its one working state and wakes its owning agent.
  let job_wake = []
  try {
    const addedEvents = events.filter((_, i) => added.includes(i + 1))
    job_wake = syncJobsAfterMail(root, addedEvents, { now, by: 'agent', model: events.find((e) => typeof e.model === 'string' && e.model !== 'owner')?.model ?? 'deepseek-flash' })
  } catch { job_wake = [] }
  return { added, refused, ...(contact_mail.length ? { contact_mail } : {}), ...(job_wake.length ? { job_wake } : {}) }
}

/**
 * Slice 7, the live read (the scheduled watch tower and Hax's briefing): read every inbox, recognise and match, write
 * the lines that are matched and at least `minConfidence` sure, and leave the rest waiting for the owner's yes. Writes
 * nothing when a read failed or an inbox's unread count moved, because then the run cannot be trusted.
 */
export async function mailLive(root, { model, minConfidence = 0.8, makeClient = imapClient, now = new Date(), provider = null, providerFactory = null } = {}) {
  if (!model) throw new Error('mail: live needs the agent model id (--model)')
  requireMailTool(root, 'mail_live', { payload: mailActionPayload('mail_live', { model }) })
  const sync = await mailSync(root, { makeClient, provider, providerFactory, now })
  const reads = sync.results.map((x) => {
    // A provider that does not measure the unread count (Gmail's read-only API) reports null: not unchanged, unknown.
    const unread = !x.mailboxes ? null
      : x.mailboxes.some((m) => m.unread_unchanged === null) ? null
        : x.mailboxes.every((m) => m.unread_unchanged !== false)
    return { account: x.account, error: x.error ?? null, new_records: x.new_records ?? 0, unread_unchanged: unread }
  })
  const bad = reads.find((x) => x.error || x.unread_unchanged === false)
  if (bad) return { reads, stopped: bad.error ?? `the unread count changed in ${bad.account}: stop and tell the owner`, written: [], refused: [], waiting: null, to_decide: null }
  const review = mailReview(root, { skipGate: true })
  const sure = mailPropose(root, { model, minConfidence, now, skipGate: true })
  const applied = sure.file ? mailApply(root, sure.file, { now, skipGate: true }) : { added: [], refused: [] }
  const written = applied.added.map((n) => sure.events[n - 1]).map((e) => ({ app_id: e.app_id, kind: e.kind, received_at: e.received_at, ...(e.deadline ? { deadline: e.deadline } : {}), confidence: e.confidence }))
  const waiting = mailPropose(root, { model, write: false, now, skipGate: true }).events.length
  return { reads, stopped: null, written, refused: applied.refused, waiting, to_decide: review.questions.length, ...notRead(review.rows, now) }
}

// The mail_* tools live in tools.mjs; re-exported here so the CLI and MCP server can import every mail command from
// one place. The read path here stays apart from the notification module.
export { mailSearch, mailThread, mailMessage, mailAttachment, mailLabels, mailLabelCreate, mailFile, mailDraft } from './tools.mjs'
