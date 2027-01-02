// hj-data: the host half that answers HaxJobs' reads (Plan 017a S3).
//
// The page asks `GET /haxjobs/read?q=<name>`; this runs one of the read-only hj commands below and returns its JSON:
//   brief  -> hj brief --json
//   next   -> hj next --json
//   status -> hj timeline status --json
//   people -> hj contact show --json
//   agencies -> hj agency list --json
//   events -> hj events list --json
//   today  -> hj today --json   (the Today page, 2026-12-01)
//   role   -> one role's papers by a fixed list of file names (q=role&app=<app_id>; Plan 017g slice 2)
//   mail   -> hj mail accounts --json   (Plan 011.5: the email connection, never an address or a token)
//   jobs   -> hj jobs --json [--tab <tab>]   (Plan 032 S4: the Jobs tabs)
//   watch_inbox -> hj watch inbox --json [--day <day>]   (Plan 032 S4: the watch tower's day inbox)
// Anything else is refused by name before a process starts. No command that writes (timeline add, mail apply,
// contact stage, bank, log, handoff, pack, fill ...) can be reached: the table below is the whole list.
//
// Three guards keep the route to this server's own page:
// - the webserver answers 405 to any method but GET and HEAD for a resource route, so no body is ever read;
// - the Host header must be this server's loopback address and port (no DNS rebinding);
// - a request that says it came from another site (Origin or Sec-Fetch-Site) is refused, and no CORS header is sent.
// A local process can still read the route, as it can read the campaign files themselves.
//
// The repo root is configuration (`config.root`, pinned in cordis.patch.yml), never the working folder: the dsh
// process runs from wherever it was started.
import { claimJob, releaseJobClaim } from '@haxsys/hj/lib/jobclaim.mjs'
import { execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { access as fsAccess, readFile as fsReadFile, readdir as fsReaddir } from 'node:fs/promises'
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
const require = createRequire(import.meta.url)
const HJ_CLI = (() => { try { return require.resolve('@haxsys/hj/bin/hj.mjs') } catch { return null } })()
const hjBin = (code) => HJ_CLI ?? join(code, 'hj', 'bin', 'hj.mjs')
import { readModel, readBank, readRules } from './v3read.mjs'
import { TRACK_OPS, TRACK_ID, TRACK_AIMS, readTracks } from '@haxsys/hj/lib/tracks.mjs'
import { readApprovals, decideApproval, revokeGrant, consumeGrant } from '@haxsys/hj/lib/approvals.mjs'
import { sheetFile, withSheets } from '@haxsys/hj/lib/send-sheet.mjs'
import { noteSend, readSendState, sendCards } from '@haxsys/hj/lib/send-state.mjs'
import { askChange, attach, choices, clearCopies, detach, original, readFile as readCardFile, sendCard } from '@haxsys/hj/lib/outbox.mjs'
import { mailboxFor } from '@haxsys/hj/lib/mail/compose.mjs'
import { FILES_MAX } from '@haxsys/hj/lib/mail/files.mjs'
import { readStrategies, readPaths, readResearch, readPath } from '@haxsys/hj/lib/strategies.mjs'
import { readJobs as readJobLedger, readJob as readJobRecord, updateJob as updateJobRecord, jobDependencies, agentTrack, teamTracks } from '@haxsys/hj/lib/jobteam.mjs'
import { readJobStates } from '@haxsys/hj/lib/jobstate.mjs'
import { putPendingSignup } from '@haxsys/hj/lib/signup-pending.mjs'
import { readRecord as readTeamRecord, readTeamInbox, inboxCounts as teamInboxCounts } from '@haxsys/hj/lib/teamrecord.mjs'
import { truthOfNeeds } from '@haxsys/hj/lib/needs-truth.mjs'
import { acceptedOfferIds } from '@haxsys/hj/lib/offers.mjs'
import { readRoster, readProposals, readChangeLog, listAgents, addNote } from '@haxsys/hj/lib/agents.mjs'
import { loadProfiles } from '@haxsys/hj/lib/profile.mjs'
import * as teamLife from '@haxsys/hj/lib/team-life.mjs'
import { keepInstructions } from '@haxsys/hj/lib/instructions.mjs'
import { agentName, giveJob, ownerOf, restingReason, takeBackJob } from '@haxsys/hj/lib/roles.mjs'
import { CREATOR_PRESET, creatorActivateRule, creatorDeclineRule, ensureCreatorPreset } from '@haxsys/hj/lib/creator-mode.mjs'
import { homeFor, paths as rootPaths } from '@haxsys/hj/lib/root.mjs'
import { initPerson } from '@haxsys/hj/lib/init.mjs'
import { createCreatorRunner } from './creator-runner.mjs'
import { workshopTry, workshopOff, workshopAskPrompt, workshopRecordAsk } from '@haxsys/hj/lib/workshop.mjs'
import { agentChatId, createTeamMail } from './team-mail.mjs'
import { zoneFor } from '@haxsys/hj/lib/place.mjs'
import { createSideChats, isSideChat, sideChatFile, sideChatId } from './side-chat.mjs'
import { chatUsage, readTeamDay } from './team-day.mjs'
import { createReadCache } from './read-cache.mjs'
import { withLooks } from '@haxsys/hj/lib/agent-looks.mjs'
import { readCase as readHiringCase, readAudit as readCaseAudit, readCritic as readCaseCritic, caseReady as caseReadiness } from '@haxsys/hj/lib/case.mjs'
import { PERMISSION_ROWS, readPermissions } from '@haxsys/hj/lib/permissions.mjs'
import { MAIL_TOOL_IDS, MAIL_TOOL_GROUP_IDS, TOOL_PERMISSION_VALUES } from '@haxsys/hj/lib/mail/tool-permissions.mjs'
import { readWatchState, watchSlotDue, readScheduleState, writeScheduleState, zoneParts, digestHour } from '@haxsys/hj/lib/watchstate.mjs'
import { readUserSettings, setUserSettings } from '@haxsys/hj/lib/user-settings.mjs'
import { lookDone, saveSetting, settingFromCard, takeLook } from '@haxsys/hj/lib/app-control.mjs'
import { allowSigninSite, revokeSigninSite, listSigninSites } from '@haxsys/hj/lib/signin-rules.mjs'
import { readAppInfo, createBackup, switchPerson } from '@haxsys/hj/lib/app-info.mjs'
import { candidateReport, dshInfo, useVersion, versionInfo } from '@haxsys/dsh-runtime/bin/release.mjs'
import { readWatchInbox } from '@haxsys/hj/lib/watchinbox.mjs'
import { readRecipes } from '@haxsys/hj/lib/watchrecipes.mjs'
import { runWatch, writeWatchInbox, lookFailed, LOOK_FAILED_MESSAGE, OLD_LISTS_MESSAGE } from '@haxsys/hj/lib/watchloop.mjs'
import { makeFetchText } from '@haxsys/hj/lib/watchfetch.mjs'
import { runStrategyLook } from '@haxsys/hj/lib/strategyclock.mjs'
import { boardUse, generalLook, generalRecipes, runStrategyLooks } from '@haxsys/hj/lib/boarduse.mjs'
import { agreedFor, agreedStrategies, stepsOf } from '@haxsys/hj/lib/strategy.mjs'
import { jobPlan } from '@haxsys/hj/lib/strategyrecord.mjs'
import { planView, planAct } from '@haxsys/hj/lib/planview.mjs'
import { youView, youAct } from '@haxsys/hj/lib/youview.mjs'
import { attachTaskUsage } from './task-usage.mjs'
import { enqueueDueWatch, readWorkerState, runDueChores, writeWorkerState, failLook } from '@haxsys/hj/lib/wakeworker.mjs'
import { cancelOwnerRun, claimOwnerRun, finishActiveRun, OWNER_TASK_ABILITIES, readRuns, startOwnerRun } from '@haxsys/hj/lib/strategyrun.mjs'
import { activeRun } from '@haxsys/hj/lib/runcontext.mjs'
import { claimNextWake, completeWake, failWake } from '@haxsys/hj/lib/wakequeue.mjs'
import { buildMorning } from '@haxsys/hj/lib/morning.mjs'
import { mailLive } from '@haxsys/hj/lib/mail/index.mjs'
import { wayInBrief } from '@haxsys/hj/lib/wayin.mjs'
import { inboxKeys, planChecksForLook, readChecksSummary } from '@haxsys/hj/lib/checks.mjs'
import { planOp, canonicalOp } from '@haxsys/hj/lib/ops.mjs'
import { lintCv } from '@haxsys/hj/lib/cv.mjs'
import { list as listKeptDocuments } from '@haxsys/hj/lib/document.mjs'
import { defaultBankPath, maskLogin, readBank as readCredBank, updateBank, setCredential, removeCredential, credentialOwnerList, isValidName, normalizeHost, MADE, maskOf, isDeniedHost } from '@haxsys/hj/lib/cred.mjs'
import { recordCredentialResult } from '@haxsys/hj/lib/credential-results.mjs'
import { importChromeLogins } from '@haxsys/hj/lib/chrome-import.mjs'
import { createCheckRunner, checkOutcomeOf } from './check-runner.mjs'
import { readControlActions } from '@haxsys/hax-browser/lib/control.mjs'
import { sessionWorkspaceRefusal as serveSessionWorkspaceRefusal } from '@haxsys/dsh-runtime/bin/serve.mjs'
import { effective } from '@haxsys/hj/lib/timeline.mjs'
import {
  haxInstructionsStamp, dayOf, rolloverSourceOf, eventsTurnIsOpen, rolloverDecision,
  createRolloverNotes, rolloverNotesFile, listLeadSessions, carryFromEvents, personHasSpoken,
} from './rollover.mjs'
import { summariseConversation, withSummary } from './handoff.mjs'

export {
  readModel, readBank, readRules,
  haxInstructionsStamp, dayOf, rolloverSourceOf, rolloverDecision,
  createRolloverNotes, rolloverNotesFile, listLeadSessions,
}

export const name = 'hj-data'
export const inject = ['webServer', 'agents', 'agentPresets', 'permissionPresets', 'sessionTitle', 'workspaceRegistry', 'agentDefaultModel']
export const ROUTE = '/haxjobs/read'
// Plan 017i slice 3: the answer route. A consultation answer is the client's message to Hax, sent to the agent that
// already owns the home chat. Plan 021 adds one more: the owner's own document upload, which runs hj document add (the
// checked tool). Everything else the app writes stays the agent's alone.
export const ANSWER_ROUTE = '/haxjobs/answer'
/** Plan 047: opens an agent's own ongoing chat: { agent, fresh? } gives { sessionId, name }. */
export const AGENT_CHAT_ROUTE = '/haxjobs/agent-chat'
export const SIDE_ROUTE = '/haxjobs/side'
// Plan 032 S3: the client's note naming the lead talk (the home session), and the morning event's host seam.
export const HOME_ROUTE = '/haxjobs/home'
// Plan 033: the quiet rollover of Hax's DSH session and the lead line's day list.
export const ROLLOVER_ROUTE = '/haxjobs/rollover'
export const MORNING_EVENT = 'haxjobs/morning'
export const MORNING_RETRY_MS = 60000
export const CV_ROUTE = '/haxjobs/cv'
// Plan 021: the owner adds a document from the first-session screen, without typing a path into the chat.
export const DOCUMENT_ROUTE = '/haxjobs/document'
// Plan 033 UI-4: the owner's credential manager. The list read never carries a value; the route carries reveal and the
// owner's own add, edit and delete. No Hax tool calls this route; the agent gets only metadata from credential_list.
export const CREDENTIAL_ROUTE = '/haxjobs/credential'
export const APPROVAL_ROUTE = '/haxjobs/approval'
export const SETTINGS_ROUTE = '/haxjobs/settings'
export const DSH_REPORT_ROUTE = '/haxjobs/dsh-report'
export const APP_ROUTE = '/haxjobs/app'
export const TEAM_ROUTE = '/haxjobs/team'
/** Plan 048 slice 7: the person's own buttons on a strategy or a question about their record. */
export const PLAN_ROUTE = '/haxjobs/plan'
export const YOU_ROUTE = '/haxjobs/you'
export const SIGNIN_ALLOW_ROUTE = '/haxjobs/signin-allow'
export const RUNTIME_ROUTE = '/haxjobs/runtime'
export const DOCUMENT_MAX = 25 * 1024 * 1024
// Plan 029: the same browser Hax drives, as a picture for the app's browser pane.
export const BROWSER_ROUTE = '/haxjobs/browser'
/**
 * C4: the accounts Hax made, for You > Accounts. The site, how to sign in, the day; never a password (the file holds
 * none, and this read returns only these fields).
 */
export async function readAccounts({ root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  if (!root) throw new Error('hj-data: config.root (the person folder) is not set')
  let data
  try { data = JSON.parse(await readFile(join(root, 'campaign', 'sites', 'accounts.json'))) } catch (error) {
    if (error?.code === 'ENOENT') return { accounts: [] }
    throw error
  }
  const accounts = (Array.isArray(data.accounts) ? data.accounts : []).map((a) => ({
    site: String(a.site ?? a.host ?? ''), host: String(a.host ?? ''), kind: String(a.kind ?? ''), platform: String(a.platform ?? ''),
    method: String(a.method ?? ''), created: String(a.created ?? ''),
  })).filter((a) => a.site || a.host)
  return { accounts }
}

// Plan 017k: the operations route. The app's buttons run hj operations here: an instant one is `hj op run` (a checked
// write, logged with the app as caller); a task one is Hax, started in the background on the brief `hj op plan` gives,
// in a chat of its own that the card shows and the person can open. The operation itself lives in hj, never here.
export const OP_ROUTE = '/haxjobs/op'
export const WATCH_ROUTE = '/haxjobs/watch'
export const CREATOR_ROUTE = '/haxjobs/creator'
export const WORKSHOP_ROUTE = '/haxjobs/workshop'
export const SETUP_ROUTE = '/haxjobs/setup'
export const OP_CALLER = Object.freeze({ by: 'owner', model: 'haxjobs-app', client: 'HaxJobs app' })
const OP_NAME = /^[a-z][a-z_]{0,39}$/
const OP_DATE = /^\d{4}-\d{2}-\d{2}$/
const ANSWER_MAX = 4000
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
const cleanRecordId = (value) => {
  if (typeof value !== 'string') return null
  const id = value.trim()
  if (!id || id.length > 240) return null
  if (/[\u0000-\u001f\u007f<>]/.test(id)) return null
  return id
}

export const READS = Object.freeze({
  brief: Object.freeze(['brief', '--json']),
  next: Object.freeze(['next', '--json']),
  status: Object.freeze(['timeline', 'status', '--json']),
  people: Object.freeze(['contact', 'show', '--json']),
  agencies: Object.freeze(['agency', 'list', '--json']),
  events: Object.freeze(['events', 'list', '--json']),
  wayin: Object.freeze(['way', 'show', '--json']),
  today: Object.freeze(['today', '--json']),
  profile: Object.freeze(['model', 'view', '--json']),
  profiles: Object.freeze(['profile', 'list', '--json']),
  saves: Object.freeze(['save', 'list', '--json']),
  holds: Object.freeze(['hold', 'list', '--json']),
  elicitation: Object.freeze(['elicitation', 'show', '--json']),
  modelling: Object.freeze(['modelling', 'show', '--json']),
  mail: Object.freeze(['mail', 'accounts', '--json']),
  mail_permissions: Object.freeze(['mail', 'permissions', '--json']),
  mail_people: Object.freeze(['mail', 'people', '--json']),
  mail_activity: Object.freeze(['mail', 'activity', '--json']),
  foryou: Object.freeze(['foryou', '--json']),
  morning: Object.freeze(['morning', '--json']),
  jobs: Object.freeze(['jobs', '--json']),
  watch_inbox: Object.freeze(['watch', 'inbox', '--json']),
  hub: Object.freeze(['hub', '--json']),
  workshop: Object.freeze(['workshop', '--json']),
  reports: Object.freeze(['run', 'list', '--json']),
  connections: Object.freeze(['connections', '--json']),
})

// Plan 033 decision 8 as changed 2026-12-15: the UI is the person's own, so no read is scrubbed (owner: "I'm very sure I
// need to see my details"). scrubForUi stays for anything shown to others; a contact's public work route keeps its shape.
const SCRUBBED_READS = new Set()
const DROP_KEYS = new Set(['phone', 'phones', 'mobile', 'mobiles', 'tel', 'telephone', 'email', 'emails', 'rawemail', 'rawemails', 'account', 'profileurl'])
const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const ISO_DATE_TIME = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?\b/g
const PHONE_RUN = /\+?\d(?:[ \t().-]*\d){8,}/g
const URL_SPAN = /https?:\/\/[^\s)"']+/g

function privateKey(key) {
  const norm = String(key ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
  if (!norm) return false
  if (DROP_KEYS.has(norm)) return true
  if (norm.endsWith('email') || norm.endsWith('emails')) return true
  if (norm.includes('phone') || norm.includes('mobile')) return true
  if (norm.includes('linkedin')) return true
  if (norm.endsWith('url') && (norm.includes('profile') || norm.includes('professional') || norm.includes('personal'))) return true
  if (norm.startsWith('account')) return true
  if (norm === 'answeredby') return true
  if (norm === 'migratedfrom') return true
  return false
}

function scrubString(value) {
  let text = String(value).replace(EMAIL_ADDRESS, '')
  const urls = []
  text = text.replace(URL_SPAN, (match) => { urls.push(match); return `\uE000${urls.length - 1}\uE001` })
  const dates = []
  text = text.replace(ISO_DATE_TIME, (match) => { dates.push(match); return `\uE002${dates.length - 1}\uE003` })
  text = text.replace(PHONE_RUN, (match) => (match.replace(/\D/g, '').length >= 9 ? '' : match))
  text = text.replace(/\uE002(\d+)\uE003/g, (_m, index) => dates[Number(index)])
  text = text.replace(/\uE000(\d+)\uE001/g, (_m, index) => urls[Number(index)])
  return text.replace(/[ \t]{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim()
}

/**
 * A recursive UI scrub: drop private keys and scrub email addresses and phone-like digit runs from every string,
 * keeping names, roles, dates, links and the rest of the record.
 */
export function scrubForUi(value) {
  if (value === null || value === undefined) return value
  if (typeof value === 'string') return scrubString(value)
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((item) => scrubForUi(item))
  const out = {}
  for (const [key, item] of Object.entries(value)) {
    if (key === 'reach' && item && typeof item === 'object' && !Array.isArray(item)) { out.reach = workRouteForUi(item); continue }
    if (privateKey(key)) continue
    out[key] = scrubForUi(item)
  }
  return out
}

const WORK_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
const httpUrl = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u.trim()) ? u.trim() : null)
/** A contact's public work route, kept whole except anything phone-like: email, socials, best way in and why. */
function workRouteForUi(reach) {
  const address = typeof reach.email?.address === 'string' && WORK_EMAIL.test(reach.email.address.trim()) ? reach.email.address.trim() : null
  const socials = {}
  for (const key of ['linkedin', 'github', 'x', 'site']) { const url = httpUrl(reach.socials?.[key]); if (url) socials[key] = url }
  return {
    email: address ? { address, guessed: reach.email.guessed === true, source: httpUrl(reach.email.source) } : null,
    socials,
    best: typeof reach.best === 'string' ? scrubString(reach.best) : null,
    why: typeof reach.why === 'string' ? scrubString(reach.why) : null,
    updated_on: typeof reach.updated_on === 'string' ? scrubString(reach.updated_on) : null,
  }
}

// Plan 032 S4: the Jobs tabs, in the contract's order. A tab read names one of these; no tab reads the strip and tabs.
export const JOB_TABS = Object.freeze(['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])
const JOB_TAB_SET = new Set(JOB_TABS)

/** Plan 033 UI-3: POST /haxjobs/cv/lint, check a base CV's outgoing text with the same linter a save enforces. */
export const CV_LINT_ROUTE = '/haxjobs/cv/lint'

export function parseCvLint(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw Object.assign(new Error('the body must be a JSON object'), { status: 400 })
  if (typeof body.name !== 'string' || !CV_NAME.test(body.name)) throw Object.assign(new Error('name is not a base CV name'), { status: 400 })
  if (typeof body.text !== 'string' || !body.text.trim()) throw Object.assign(new Error('text is required'), { status: 400 })
  if (Buffer.byteLength(body.text, 'utf8') > 100 * 1024) throw Object.assign(new Error('the CV text is over 100 KB'), { status: 413 })
  return { name: body.name, text: body.text }
}

export function makeCvLint({ port, root }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let parsed
    try { parsed = parseCvLint(JSON.parse(await readBody(req, 512 * 1024))) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    try {
      const lint = lintCv(root, parsed.text)
      return sendNode(res, 200, { ok: true, lint })
    } catch (error) {
      return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) })
    }
  }
}

// Plan 017g slice 2: one role's papers for the canvas. Only these names, only inside that role's folder.
export const PAPERS = Object.freeze([
  Object.freeze({ name: 'SEND.md', label: 'What goes out' }),
  Object.freeze({ name: 'assess.md', label: 'The assessment' }),
  Object.freeze({ name: 'fit.md', label: 'Why it fits' }),
  Object.freeze({ name: 'interview.md', label: 'Interview notes' }),
  Object.freeze({ name: 'cv.md', label: 'Your CV for this' }),
  Object.freeze({ name: 'cover.md', label: 'Cover letter' }),
  Object.freeze({ name: 'answers.md', label: 'Form answers' }),
  Object.freeze({ name: 'posting.md', label: 'The advert' }),
  // 033 owner day: what Hax writes after the send (a follow-up, a note to a person, an email) is a paper too.
  Object.freeze({ name: 'follow-up.md', label: 'Follow-up' }),
  Object.freeze({ name: 'outreach.md', label: 'Note to a person' }),
  Object.freeze({ name: 'email.md', label: 'Email' }),
  Object.freeze({ name: 'online-tests-prep.md', label: 'Test preparation' }),
])
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/
const PAPER_MAX = 200 * 1024

// Plan 032 S4: A job detail comes from hj's jobs library, the same code `hj jobs` uses. Loaded lazily so the host
// still starts and a role read stays its papers and pack when the library is absent or fails.
let jobDetailPromise = null
async function loadJobDetail() {
  if (!jobDetailPromise) {
    jobDetailPromise = import('@haxsys/hj/lib/jobs.mjs')
      .then((mod) => (typeof mod.jobDetail === 'function' ? mod.jobDetail : null))
      .catch(() => { jobDetailPromise = null; return null })
  }
  return jobDetailPromise
}

/**
 * One role's papers that exist, in PAPERS order, each cut at 200 kB. A bad id throws before any file is read.
 * Plan 032 S4: merges `jobDetail(root, appId)` over the papers and pack (stage, facts, state, assess, timeline story,
 * applying, after, people, row fields). When the detail is unavailable the base read is returned unchanged.
 */
export async function readRole(appId, { root, readFile = (p) => fsReadFile(p, 'utf8'), jobDetail = null } = {}) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) throw Object.assign(new Error(`hj-data: "${appId}" is not a role id`), { status: 400 })
  if (!root) throw new Error('hj-data: config.root (the HaxJobs repo folder) is not set')
  const dir = join(root, 'campaign', 'applications', appId)
  const papers = []
  for (const { name, label } of PAPERS) {
    let text
    try { text = await readFile(join(dir, name)) } catch (error) { if (error?.code === 'ENOENT') continue; throw error }
    const cut = text.length > PAPER_MAX
    papers.push({ name, label, text: cut ? text.slice(0, PAPER_MAX) : text, ...(cut ? { cut: true } : {}) })
  }
  // Plan 015: the pack the assess, draft and pack chain wrote: the score, the CV plan, the pieces and their evidence,
  // the company facts, the reader's doubts and SEND.md. One read, so the view does not run the CLI per field.
  const readJson = async (rel) => { try { return JSON.parse(await readFile(join(dir, rel))) } catch { return null } }
  const pack = {
    score: (await readJson('assess/score.json'))?.data ?? null,
    cv: (await readJson('pack/cv-plan.json'))?.data ?? null,
    plan: (await readJson('draft/plan.json'))?.data ?? null,
    company: (await readJson('draft/company.json'))?.data ?? null,
    read: (await readJson('draft/read.json'))?.data ?? null,
    send: papers.find((p) => p.name === 'SEND.md')?.text ?? null,
  }
  // What the person last discarded and can still bring back (hj/lib/prep-discard.mjs).
  const dropped = await readJson('discarded/last.json')
  const discarded = dropped?.folder ? { paper: dropped.paper ?? null, at: dropped.at ?? null } : null
  // Plan 039: the hiring case and its two-brain records ride the role read, so A job can show the case and its
  // readiness without another request. Missing files are null, never invented.
  let hiring = null
  try {
    const held = readHiringCase(root, appId)
    hiring = { case: held?.case ?? null, case_sha: held?.sha ?? null, audit: readCaseAudit(root, appId), critic: readCaseCritic(root, appId), ready: caseReadiness(root, appId) }
  } catch { hiring = null }
  const base = { app_id: appId, papers, pack, ...(discarded ? { discarded } : {}), ...(hiring ? { hiring_case: hiring } : {}), ...(await readStory(appId, { root, readFile })) }
  let ledger = null
  try { ledger = readJobRecord(root, appId) } catch { ledger = null }
  if (ledger) {
    if (ledger.lead) base.lead = ledger.lead
    if (!base.company && ledger.company) base.company = ledger.company
    if (!base.role && ledger.role) base.role = ledger.role
    if (!base.url && ledger.url) base.url = ledger.url
  }
  let detail = null
  try {
    const fn = typeof jobDetail === 'function' ? jobDetail : await loadJobDetail()
    if (fn) detail = await fn(root, appId)
  } catch {
    detail = null
  }
  if (!detail || typeof detail !== 'object' || Array.isArray(detail)) return base
  // An error-only answer (no role fields) leaves the papers read as it was.
  if (typeof detail.error === 'string' && !detail.app_id && !detail.stage) return base
  const merged = { ...base, ...detail }
  if (!Object.hasOwn(detail, 'story')) merged.story = base.story
  for (const key of ['company', 'role', 'url']) {
    if ((detail[key] === undefined || detail[key] === null || detail[key] === '') && base[key]) merged[key] = base[key]
  }
  merged.app_id = appId
  merged.papers = base.papers
  merged.pack = base.pack
  // Plan 037 Block 3: the job ledger and strategy path belong to the role read, so A job can say who owns it and how
  // the search path stands without inventing anything.
  try {
    const j = readJobRecord(root, appId)
    if (j) {
      merged.owner = j.track ? { id: j.track.id, name: j.track.name, aim: j.track.aim ?? null, agent: j.agent, called: calledOf(root, j.agent) } : { id: null, name: 'Hax', aim: null, agent: j.agent }
      merged.job_state = j.state; merged.job_next = j.next ?? null; merged.job_strategy = j.strategy_id ? { id: j.strategy_id, version: j.strategy_version } : null
    }
    const path = readPath(root, appId); if (path) merged.job_path = path
    // Plan 048: the plan the person agreed says what happens to this job. Steps from the older kind show only where no
    // agreed plan has taken that line over.
    const plan = jobPlan(root, appId)
    if (plan) merged.job_plan = plan
    else if (path && j?.track && agreedFor(root, j.track).length) merged.job_path_over = true
    merged.job_owner_requests = readRuns(root, { source: 'owner' }).filter((r) => r.subject?.id === appId).map((r) => ({
      id: r.id, request_id: r.owner_request?.id ?? null, action: r.owner_request?.action ?? null, status: r.status,
      outcome: r.outcome?.says ?? null, started_at: r.started_at, finished_at: r.finished_at,
      actions: r.actions?.length ?? 0, evidence: r.evidence?.length ?? 0,
    }))
  } catch { /* role reads still work without the ledger */ }
  return merged
}

// Plan 017j S5: what a role object in the chat shows, from the role's own timeline lines. Corrections are honoured: a
// voided line is dropped, a corrected one takes its `set` fields.
const STORY_MAX = 40
const STORY_KEEP = ['ts', 'event', 'kind', 'verdict', 'score', 'treatment', 'stage', 'date', 'reason', 'until', 'received_at', 'submitted_at']
export async function readStory(appId, { root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  let text = ''
  try { text = await readFile(join(root, 'campaign', 'timeline.jsonl')) } catch (error) { if (error?.code !== 'ENOENT') throw error }
  const lines = []
  for (const line of String(text).split('\n')) {
    if (!line.trim() || !line.includes(appId)) continue
    let e
    try { e = JSON.parse(line) } catch { continue }
    if (e?.app_id === appId) lines.push(e)
  }
  const fixes = lines.filter((e) => e.event === 'timeline/corrected')
  const role = { company: null, role: null, url: null }
  const story = []
  for (const e of lines) {
    if (e.event === 'timeline/corrected') continue
    const fix = fixes.filter((f) => f.corrects_ts === e.ts && f.corrects_event === e.event)
    if (fix.some((f) => f.void)) continue
    const merged = Object.assign({}, e, ...fix.map((f) => (f.set && typeof f.set === 'object' ? f.set : {})))
    for (const k of ['company', 'role', 'url']) if (merged[k] && !role[k]) role[k] = merged[k]
    const kept = {}
    for (const k of STORY_KEEP) if (merged[k] !== undefined && merged[k] !== null && merged[k] !== '') kept[k] = merged[k]
    story.push(kept)
  }
  return { ...role, story: story.slice(-STORY_MAX) }
}

const TIMEOUT_MS = 30000
// Plan 011.5: `mail_connect` opens Google sign-in in the person's browser and waits for them to finish, so the route
// gives it four minutes; every other operation keeps the short timeout.
export const MAIL_CONNECT_TIMEOUT_MS = 240000
export const opTimeoutMs = (op) => (op === 'mail_connect' ? MAIL_CONNECT_TIMEOUT_MS : TIMEOUT_MS)
const MAX_BUFFER = 16 * 1024 * 1024
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

const MORNING_ID = /^\d{4}-\d{2}-\d{2}$/

/** Whether one value is a real calendar day in YYYY-MM-DD form. */
export function validMorningId(id) {
  if (typeof id !== 'string' || !MORNING_ID.test(id)) return false
  const [year, month, day] = id.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

/** The morning id for one instant: its calendar day in the person's zone, where the watch tower runs. */
export function morningIdFor(now = new Date(), zone = 'UTC') {
  const date = now instanceof Date ? now : new Date(now)
  return dayOf(date, zone)
}

/** The hj arguments for one read, or null when the name is not one of the reads. */
export function planRead(q, input = {}) {
  if (typeof q !== 'string' || !Object.hasOwn(READS, q)) return null
  if (q === 'morning') {
    const id = typeof input === 'string' ? input : input?.id
    if (!validMorningId(id)) return null
    return [...READS.morning, '--id', id]
  }
  if (q === 'jobs') {
    const hasTab = input != null && typeof input === 'object' && Object.hasOwn(input, 'tab')
    if (typeof input === 'string') return JOB_TAB_SET.has(input) ? [...READS.jobs, '--tab', input] : null
    if (!hasTab) return [...READS.jobs]
    const tab = input.tab
    if (!JOB_TAB_SET.has(tab)) return null
    return [...READS.jobs, '--tab', tab]
  }
  if (q === 'watch_inbox') {
    const hasDay = input != null && typeof input === 'object' && Object.hasOwn(input, 'day')
    if (typeof input === 'string') return validMorningId(input) ? [...READS.watch_inbox, '--day', input] : null
    if (!hasDay) return [...READS.watch_inbox]
    const day = input.day
    if (!validMorningId(day)) return null
    return [...READS.watch_inbox, '--day', day]
  }
  return [...READS[q]]
}

/** Runs one read in the person's folder and returns its parsed JSON. A name not in the table never starts a process. */
export async function runRead(q, { root, code = root, exec = promisify(execFile), timeout = TIMEOUT_MS, id, tab, day } = {}) {
  const input = {}
  if (id !== undefined) input.id = id
  if (tab !== undefined) input.tab = tab
  if (day !== undefined) input.day = day
  const args = planRead(q, input)
  if (!args) {
    if (q === 'morning') throw Object.assign(new Error('hj-data: morning needs a day id (YYYY-MM-DD)'), { status: 400 })
    if (q === 'jobs') throw Object.assign(new Error('hj-data: jobs tab must be one of new, worth, ready, sent, back, later, aside'), { status: 400 })
    if (q === 'watch_inbox') throw Object.assign(new Error('hj-data: watch inbox day must be a calendar day (YYYY-MM-DD)'), { status: 400 })
    throw new Error(`hj-data: "${q}" is not a read`)
  }
  if (!root) throw new Error('hj-data: config.root (the person folder) is not set')
  try {
    const { stdout } = await exec(process.execPath, [hjBin(code), ...args], { cwd: root, timeout, maxBuffer: MAX_BUFFER })
    return JSON.parse(stdout)
  } catch (error) {
    // hj prints `{ "error": "<words>" }` to stdout before exiting non-zero; keep its clear words.
    const said = hjJsonError(error)
    if (said) throw Object.assign(new Error(said), { status: q === 'morning' ? 404 : 500, hj: true, cause: error })
    throw error
  }
}

/** Read hj's JSON `{ error }` from a rejected exec/read error's stdout (or a JSON line there), or null. */
function hjJsonError(error) {
  const candidates = [error?.stdout, error?.stderr]
  for (const raw of candidates) {
    if (typeof raw !== 'string' || !raw.trim()) continue
    const lines = raw.trim().split('\n').map((line) => line.trim()).filter(Boolean)
    for (const line of [raw.trim(), ...lines.reverse()]) {
      try {
        const parsed = JSON.parse(line)
        if (parsed && typeof parsed === 'object' && typeof parsed.error === 'string' && parsed.error.trim()) return parsed.error.trim()
      } catch {}
    }
  }
  return null
}

/** One morning, read through hj's read-only CLI. Missing/bad ids and failed reads throw with a status. */
export async function readMorning(id, { root, code = root, read = runRead } = {}) {
  if (!root) throw new Error('hj-data: config.root (the person folder) is not set')
  if (!validMorningId(id)) throw Object.assign(new Error('id is not a morning day (YYYY-MM-DD)'), { status: 400 })
  let out
  try {
    out = await read('morning', { root, code, id })
  } catch (error) {
    if (error?.hj === true) throw Object.assign(new Error(String(error.message ?? error)), { status: error.status ?? 404, cause: error })
    const saidFromHj = hjJsonError(error)
    if (saidFromHj) throw Object.assign(new Error(saidFromHj), { status: 404, cause: error })
    const said = String(error?.message ?? error)
    throw Object.assign(new Error(`could not read the morning: ${said}`), { status: error?.status === 400 ? 400 : 500, cause: error })
  }
  if (out && typeof out === 'object' && !Array.isArray(out) && typeof out.error === 'string' && out.error.trim()) {
    throw Object.assign(new Error(out.error.trim()), { status: 500 })
  }
  return out
}

// Plan 032 S2: For you. hj gathers the dated errands and its own `campaign/foryou.jsonl`; the host adds every live root
// Hax session's pending timed questions from the `userQuestions` projection, then joins both into the read contract.
const FORYOU_EVENTS = Object.freeze(new Set(['item/seen', 'item/unseen', 'item/put_away', 'item/brought_back', 'item/done', 'item/undone']))

/** The state carried by `campaign/foryou.jsonl` event lines: read/unread, put away, and done needs. */
export function foryouStateFromLines(lines = []) {
  const seen = new Set()
  const unseen = new Set()
  const putAway = new Set()
  const explicitPutAway = new Map()
  const done = new Map()
  const rows = Array.isArray(lines) ? lines : String(lines ?? '').split('\n')
  for (const raw of rows) {
    let e = raw
    if (typeof raw === 'string') {
      const text = raw.trim()
      if (!text) continue
      try { e = JSON.parse(text) } catch { continue }
    }
    if (!e || typeof e !== 'object' || typeof e.event !== 'string') continue
    if (!FORYOU_EVENTS.has(e.event)) continue
    const id = typeof e.id === 'string' ? e.id : ''
    if (!id) continue
    if (e.event === 'item/seen') { seen.add(id); unseen.delete(id) }
    else if (e.event === 'item/unseen') { seen.delete(id); unseen.add(id) }
    else if (e.event === 'item/put_away') { putAway.add(id); explicitPutAway.set(id, true) }
    else if (e.event === 'item/brought_back') { putAway.delete(id); explicitPutAway.set(id, false) }
    else if (e.event === 'item/done') done.set(id, {
      ts: typeof e.ts === 'string' ? e.ts : null,
      title: typeof e.title === 'string' && e.title.trim() ? e.title.trim() : id,
      source: typeof e.source === 'string' ? e.source : null,
      go: e.go && typeof e.go === 'object' ? e.go : null,
    })
    else if (e.event === 'item/undone') done.delete(id)
  }
  return { seen, unseen, putAway, explicitPutAway, done }
}

/** Sessions from a store, an array or a getter; a missing store is an empty list. */
export function sessionListOf(source) {
  let value = source
  if (typeof value === 'function') { try { value = value() } catch { return [] } }
  if (!value) return []
  if (Array.isArray(value)) return value
  if (typeof value.list === 'function') {
    try { const list = value.list(); return Array.isArray(list) ? list : [] } catch { return [] }
  }
  return []
}

const emptyQuestionView = () => ({ active: [], settled: [] })
function questionViewShape(value) {
  if (!value || typeof value !== 'object') return null
  if (value.questions && typeof value.questions === 'object') return value.questions
  if (Array.isArray(value.active) || Array.isArray(value.settled)) return value
  return null
}
function questionViewOf(session, projections = null) {
  if (!session) return emptyQuestionView()
  try {
    if (projections && typeof projections.getProjections === 'function') {
      const snap = projections.getProjections(session, ['userQuestions'])
      const wire = snap?.values?.userQuestions
      const view = questionViewShape(wire)
      if (view) return { active: Array.isArray(view.active) ? view.active : [], settled: Array.isArray(view.settled) ? view.settled : [] }
    }
  } catch {}
  try {
    const readonly = typeof session.readonlyView === 'function' ? session.readonlyView() : null
    const entry = readonly?.getState?.('userQuestions')
    if (entry) {
      const state = entry && typeof entry === 'object' && 'value' in entry ? entry.value : entry
      const view = questionViewShape(state)
      if (view) return { active: Array.isArray(view.active) ? view.active : [], settled: Array.isArray(view.settled) ? view.settled : [] }
    }
  } catch {}
  try {
    const view = questionViewShape(session.userQuestions)
    if (view) return { active: Array.isArray(view.active) ? view.active : [], settled: Array.isArray(view.settled) ? view.settled : [] }
  } catch {}
  return emptyQuestionView()
}

/** Whether a session is a live root Hax session (not a subagent child and not another preset). */
export function isRootHaxSession(session) {
  if (!session || typeof session !== 'object') return false
  const meta = session.header && typeof session.header === 'object' ? session.header : {}
  const origin = meta.origin ?? session.origin
  if (origin === 'subagent' || origin === 'side') return false
  const preset = meta.agentPreset ?? session.agentPreset
  if (typeof preset === 'string' && preset && preset !== 'hax') return false
  return true
}

/** The active question call for one session and callId, or null. */
export function activeQuestionOf(session, callId, projections = null) {
  if (!session || typeof callId !== 'string' || !callId) return null
  const view = questionViewOf(session, projections)
  return view.active.find((item) => item && item.callId === callId) ?? null
}

/** Pending timed questions from every live root Hax session, as For you needs. */
// The assistant's options may carry the ask_user_question recommendation marker; the Web card shows and submits the
// label without it (dsh-client-ui-user-questions parseRecommendedLabel), and so does For you.
const RECOMMENDED_SUFFIX = /\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/i
export function questionOptions(question) {
  const raw = Array.isArray(question?.options) ? question.options.filter((o) => o && typeof o.label === 'string') : []
  const labels = raw.map((o) => o.label)
  return raw.map((option, i) => {
    const display = option.label.replace(RECOMMENDED_SUFFIX, '')
    // Mirrors submittedLabel: if stripping would collide with another offered label, keep the original label.
    const submitted = labels.includes(display) ? option.label : display
    return { label: display, submitted }
  })
}

export function pendingQuestionNeeds({ sessions = [], projections = null, sessionTitle = null, state = null, events = null } = {}) {
  const stateValue = Array.isArray(state) || typeof state === 'string' ? foryouStateFromLines(state) : state
  const source = stateValue ?? (events ? foryouStateFromLines(events) : null)
  const seen = source?.seen instanceof Set ? source.seen : new Set(Array.isArray(source?.seen) ? source.seen : [])
  const unseen = source?.unseen instanceof Set ? source.unseen : new Set(Array.isArray(source?.unseen) ? source.unseen : [])
  const putAway = source?.putAway instanceof Set ? source.putAway : new Set(Array.isArray(source?.putAway) ? source.putAway : [])
  const done = source?.done instanceof Map ? source.done : new Map()
  const needs = []
  for (const session of sessionListOf(sessions)) {
    if (!isRootHaxSession(session)) continue
    const sessionId = typeof session.id === 'string' ? session.id : typeof session.header?.id === 'string' ? session.header.id : ''
    if (!sessionId) continue
    let title = ''
    try {
      const snap = sessionTitle?.get?.(session)
      title = typeof snap?.title === 'string' ? snap.title.trim() : ''
    } catch {}
    const view = questionViewOf(session, projections)
    for (const item of view.active) {
      if (!item || typeof item.callId !== 'string' || !item.callId) continue
      // Only a question whose foreground timed wait has ended (continued) can be answered through
      // ctx.userQuestions.answer; an open call is still being asked by the chat's own card.
      if (item.state === 'open') continue
      const questions = Array.isArray(item.questions) ? item.questions.filter((q) => q && typeof q === 'object') : []
      if (!questions.length) continue
      // A batch of several questions needs one answer batch for all of them; the sheet holds one question per card,
      // so those are answered in their chat rather than shown here and silently skipping the rest.
      if (questions.length !== 1) continue
      const first = questions[0]
      const questionText = typeof first.question === 'string' ? first.question : ''
      const header = typeof first.header === 'string' ? first.header.trim() : ''
      const urgent = header ? /^urgent\b/i.test(header) : false
      const urgentWhy = urgent ? (header.replace(/^urgent\b[\s:-]*/i, '').trim() || header) : null
      const id = `question:${sessionId}:${item.callId}`
      if (done.has(id)) continue
      const options = questionOptions(first)
      const read = unseen.has(id) ? false : seen.has(id) ? true : false
      needs.push({
        id,
        source: 'question',
        needs_you: true,
        kind: 'question',
        kind_label: 'Answer',
        urgent,
        urgent_why: urgentWhy,
        title: questionText,
        say: questionText,
        work: title || header || 'Hax',
        more: null,
        meanwhile: null,
        due: null,
        when: null,
        at: typeof item.at === 'string' && item.at ? item.at : new Date().toISOString(),
        group: urgent ? 'now' : 'later',
        answers: options.map((o, i) => ({ label: o.label, reply: o.submitted, primary: i === 0 })),
        reply_hint: 'Your answer',
        go: { place: 'search' },
        done: 'answered',
        app_id: null,
        new: !read,
        read,
        put_away: putAway.has(id),
      })
    }
  }
  return needs
}

const dueMsOf = (need) => {
  if (typeof need?.due !== 'string' || !need.due.trim()) return null
  const ms = Date.parse(need.due)
  return Number.isFinite(ms) ? ms : null
}

/** For you order: urgent first, then due ascending with no due last, then id. */
export function compareForyouNeeds(a, b) {
  const au = a?.urgent === true ? 0 : 1
  const bu = b?.urgent === true ? 0 : 1
  if (au !== bu) return au - bu
  const ad = dueMsOf(a)
  const bd = dueMsOf(b)
  if (ad !== null && bd !== null && ad !== bd) return ad - bd
  if (ad !== null && bd === null) return -1
  if (ad === null && bd !== null) return 1
  return String(a?.id ?? '').localeCompare(String(b?.id ?? ''))
}

/** Merge hj's read with the host's question needs and recompute the board counts. */
export function joinForyou(hjRead = {}, questionNeeds = [], state = null) {
  const base = hjRead && typeof hjRead === 'object' && !Array.isArray(hjRead) ? hjRead : {}
  const stateValue = Array.isArray(state) || typeof state === 'string' ? foryouStateFromLines(state) : state
  const source = stateValue && typeof stateValue === 'object' ? stateValue : null
  const seen = source?.seen instanceof Set ? source.seen : new Set(Array.isArray(source?.seen) ? source.seen : [])
  const unseen = source?.unseen instanceof Set ? source.unseen : new Set(Array.isArray(source?.unseen) ? source.unseen : [])
  const putAway = source?.putAway instanceof Set ? source.putAway : new Set(Array.isArray(source?.putAway) ? source.putAway : [])
  const explicitPutAway = source?.explicitPutAway instanceof Map ? source.explicitPutAway : null
  const applyState = (raw, isQuestion) => {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id) return null
    const id = raw.id
    let isNew = raw.new === false ? false : true
    let read = typeof raw.read === 'boolean' ? raw.read : !isNew
    let away = raw.put_away === true
    if (source) {
      if (isQuestion || id.startsWith('question:')) {
        read = unseen.has(id) ? false : seen.has(id) ? true : (typeof raw.read === 'boolean' ? raw.read : false)
        isNew = !read
        away = putAway.has(id)
      } else {
        if (seen.has(id)) { isNew = false; read = true }
        if (unseen.has(id)) { isNew = true; read = false }
        if (explicitPutAway?.has(id)) away = Boolean(explicitPutAway.get(id))
      }
    }
    return { ...raw, new: isNew, read, put_away: away }
  }
  const hjNeeds = Array.isArray(base.needs) ? base.needs.map((n) => applyState(n, false)).filter(Boolean) : []
  const extra = Array.isArray(questionNeeds) ? questionNeeds.map((n) => applyState(n, true)).filter(Boolean) : []
  const byId = new Map()
  for (const n of hjNeeds) byId.set(n.id, n)
  for (const n of extra) byId.set(n.id, n)
  const needs = [...byId.values()].sort(compareForyouNeeds)
  const updates = Array.isArray(base.updates) ? base.updates.filter((u) => u && typeof u === 'object').map((u) => {
    if (!u.id) return u
    if (unseen.has(u.id)) return { ...u, read: false }
    if (seen.has(u.id)) return { ...u, read: true }
    return u
  }) : []
  const itemsById = new Map()
  if (Array.isArray(base.items)) {
    for (const item of base.items) {
      const applied = applyState(item, String(item?.id ?? '').startsWith('question:'))
      if (applied) itemsById.set(applied.id, applied)
    }
  } else {
    for (const item of [...hjNeeds, ...updates]) {
      const applied = applyState(item, String(item?.id ?? '').startsWith('question:'))
      if (applied) itemsById.set(applied.id, applied)
    }
  }
  for (const item of extra) itemsById.set(item.id, item)
  const timeOf = (value) => { const ms = Date.parse(String(value ?? '')); return Number.isFinite(ms) ? ms : 0 }
  const items = [...itemsById.values()].sort((a, b) => (timeOf(b.at) - timeOf(a.at)) || String(b.id).localeCompare(String(a.id)))
  const activeNeeds = needs.filter((n) => n.put_away !== true)
  const counts = {
    needs: activeNeeds.length,
    urgent: activeNeeds.filter((n) => n.urgent === true).length,
    put_away: needs.filter((n) => n.put_away === true).length,
    updates: typeof base.counts?.updates === 'number' ? base.counts.updates : updates.length,
    updates_unread: typeof base.counts?.updates_unread === 'number'
      ? base.counts.updates_unread
      : updates.filter((u) => u.read !== true).length,
    unread: items.filter((i) => i.read !== true && i.finished !== true).length,
    all: items.length,
    done: items.filter((i) => i.finished === true).length,
  }
  return {
    at: typeof base.at === 'string' ? base.at : new Date().toISOString(),
    needs,
    updates,
    items,
    ...(base.sources && typeof base.sources === 'object' ? { sources: base.sources } : {}),
    counts,
    headline: headlineStillHolds(base.headline, needs),
  }
}

/** Plan 047 S1: Hax's For you headline passes through only while its need is still waiting here (not put away in the app). */
function headlineStillHolds(headline, needs) {
  if (!headline || typeof headline !== 'object' || typeof headline.headline !== 'string') return null
  if (['clear', 'working', 'first'].includes(headline.about)) return headline.about === 'clear' && needs.some((n) => !n.put_away) ? null : headline
  return needs.some((n) => n.id === headline.about && !n.put_away) ? headline : null
}

/** GET q=foryou: hj's read joined with the campaign/foryou.jsonl state. Plan 059 slice 3C retired the old timed
 * questions here; HaxJobs questions live in the artifact store and its own card, never in Needs you. */
export async function readForyou({
  root, code = root, sessions = [], projections = null, sessionTitle = null,
  read = runRead, run = null, runRead: injectedRunRead = null, readFile = (p) => fsReadFile(p, 'utf8'),
} = {}) {
  if (!root) throw new Error('hj-data: config.root (the person folder) is not set')
  const readFn = typeof injectedRunRead === 'function' ? injectedRunRead : typeof run === 'function' ? run : read
  let hjRead
  try {
    hjRead = await readFn('foryou', { root, code })
  } catch (error) {
    const said = String(error?.message ?? error)
    throw Object.assign(new Error(`could not read Needs you: ${said}`), { status: error?.status ?? 500, cause: error })
  }
  let text = ''
  try { text = await readFile(join(root, 'campaign', 'foryou.jsonl')) } catch (error) { if (error?.code !== 'ENOENT') throw error }
  const state = foryouStateFromLines(String(text).split('\n'))
  const joined = joinForyou(hjRead, [], state)
  // Plan 042 S5: the truth view keeps real owner decisions and moves Hax working or settled items aside.
  let truth = null
  try { truth = truthOfNeeds(joined.needs, { now: new Date(), acceptedOffers: (() => { try { return acceptedOfferIds(root) } catch { return [] } })(), staleReplyDays: readUserSettings(root).waiting?.reply_days ?? null }) } catch { truth = null }
  return { ...joined, ...(truth ? { truth } : {}) }
}

/** Read an optional service through Cordis's ctx.get(), which needs no inject declaration. Never touch ctx[name] directly. */
export function serviceOf(ctx, name) {
  if (!ctx || typeof ctx.get !== 'function') return null
  try { return ctx.get(name) ?? null } catch { return null }
}

// ---- Plan 032 S3: the morning event and the home session ----
//
// The morning is one log-only session event, `haxjobs/morning { id }`, appended to the lead talk between turns:
// - the host only checks that today's morning file (campaign/mornings/<YYYY-MM-DD>.json, read-only) exists; it never
//   writes campaign files;
// - the home session is the client-noted lead talk (POST /haxjobs/home), the chat the answer route creates or answers,
//   else the app workspace's live root Hax session titled `config.title` (Today), else the only live root Hax session
//   in the app workspace;
// - an append waits while a turn is open (`ctx.agents.turnBoundaryOf(session).openTurnStartSeq !== null`), and is
//   deferred outside every event dispatch (session/created, turn/end) so it never reenters an append;
// - it is idempotent: a session that already has `haxjobs/morning` with the same id is never given another one.
// Restore caveat: DSH's persistence read path refuses stored event types outside its generated known list unless
// `ignorable: true`; Session.append cannot set that marker. See haxjobs-on-dsh.md for the proof and the limitation.
// Because of that, the live append is GATED OFF by default (`config.morningEvent === true` is needed to enable it,
// only in a throwaway temp profile until DSH has a restore-safe seam). The keeper still exists and the read does not
// depend on it; without the flag no timer, listener or append touches a home session.
const samePath = (a, b) => {
  if (typeof a !== 'string' || !a || typeof b !== 'string' || !b) return false
  const norm = (p) => { try { return realpathSync(p) } catch { return resolve(p) } }
  return norm(a) === norm(b)
}

/** Read-only existence check for one day's morning file; never writes anything. */
export async function morningFileExists(root, id, { access = fsAccess } = {}) {
  if (!root || !validMorningId(id)) return false
  try {
    await access(join(root, 'campaign', 'mornings', `${id}.json`))
    return true
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false
    throw error
  }
}

async function sessionEventsOf(session) {
  if (!session || typeof session !== 'object') return []
  try {
    if (typeof session.readEvents === 'function') return await session.readEvents()
    const view = typeof session.readonlyView === 'function' ? session.readonlyView() : null
    if (view && typeof view.readEvents === 'function') return await view.readEvents()
    if (typeof session.snapshotEvents === 'function') return session.snapshotEvents()
  } catch {}
  return []
}

/** Whether a session already carries the morning event for this id. */
export async function sessionHasMorning(session, id) {
  if (!session || typeof id !== 'string' || !id) return false
  const events = await sessionEventsOf(session)
  return events.some((event) => event?.type === MORNING_EVENT && event?.data?.id === id)
}

/** Whether a session has an open turn: the agent turn-boundary projection first, else the committed turn events. */
export async function sessionTurnIsOpen(session, agents = null) {
  if (!session) return false
  if (agents && typeof agents.turnBoundaryOf === 'function') {
    try {
      const boundary = agents.turnBoundaryOf(session)
      if (boundary && typeof boundary === 'object' && 'openTurnStartSeq' in boundary) {
        return boundary.openTurnStartSeq !== null && boundary.openTurnStartSeq !== undefined
      }
    } catch {}
  }
  let open = false
  for (const event of await sessionEventsOf(session)) {
    if (event?.type === 'turn/start') open = true
    else if (event?.type === 'turn/end') open = false
  }
  return open
}

/** Title words of one session from the title service, or ''. */
function sessionTitleOf(session, sessionTitle) {
  if (!sessionTitle || !session) return ''
  try {
    const snap = typeof sessionTitle.get === 'function' ? sessionTitle.get(session) : null
    return typeof snap?.title === 'string' ? snap.title.trim() : ''
  } catch { return '' }
}

/** The app workspace's live root Hax sessions, newest first. */
export function homeCandidates({ sessions = [], workspace, sessionTitle = null } = {}) {
  const rows = sessionListOf(sessions)
    .filter((session) => isRootHaxSession(session))
    .filter((session) => {
      const cwd = session?.header?.cwd ?? session?.cwd ?? null
      return cwd ? samePath(cwd, workspace) : false
    })
  return rows.slice().sort((a, b) => {
    const ac = Number(a?.header?.createdAt ?? a?.createdAt ?? 0)
    const bc = Number(b?.header?.createdAt ?? b?.createdAt ?? 0)
    return bc - ac
  })
}

/**
 * The home session for the morning, or null when none can be named yet. Deterministic rule:
 * 1. the client-noted lead talk (or chat the answer route created/answered) when it is live;
 * 2. else a live root Hax session in the app workspace titled config.title (Today), newest first;
 * 3. else the only live root Hax session in the app workspace;
 * 4. else null: wait for session/created, the client's lead note, a read, or the retry timer.
 */
export function homeSessionOf({ homeId = null, sessions = [], workspace, sessionTitle = null, title = 'Today' } = {}) {
  const live = sessionListOf(sessions)
  const byId = new Map(live.map((session) => [session?.id ?? session?.header?.id, session]))
  if (homeId && byId.has(homeId)) {
    const noted = byId.get(homeId)
    if (isRootHaxSession(noted)) return noted
  }
  const candidates = homeCandidates({ sessions: live, workspace, sessionTitle })
  const titled = candidates.filter((session) => sessionTitleOf(session, sessionTitle) === title)
  if (titled.length) return titled[0]
  if (candidates.length === 1) return candidates[0]
  return null
}

/** Append one morning event to one session: never while a turn is open, never twice for one id. */
export async function appendMorning({ session, id, agents = null, flush = null, log = null } = {}) {
  if (!session) return { appended: false, reason: 'no-session' }
  if (!validMorningId(id)) return { appended: false, reason: 'bad-id' }
  if (await sessionHasMorning(session, id)) return { appended: false, reason: 'already', sessionId: session.id }
  if (await sessionTurnIsOpen(session, agents)) return { appended: false, reason: 'turn-open', sessionId: session.id }
  let event
  try {
    event = session.append(MORNING_EVENT, { id })
  } catch (error) {
    return { appended: false, reason: 'append-failed', sessionId: session.id, error }
  }
  if (typeof flush === 'function') {
    try { await flush(session) } catch (error) {
      if (typeof log === 'function') log(`hj-data: could not flush the morning append on ${session.id}`, error)
    }
  }
  return { appended: true, id, sessionId: session.id, event }
}

/**
 * The morning keeper: state for the noted home session, event trigger scheduling, and the idempotent append.
 * Services are read through getters so the keeper can be tested with fixtures and sees live services in the host.
 */
export function createMorningKeeper({
  root, workspace = root, title = 'Today',
  enabled = false,
  now = () => new Date(), access = fsAccess,
  getSessions = () => null, getAgents = () => null, getSessionTitle = () => null,
  homeStore = null,
  log = (message, error) => { try { console.warn(message, error ?? '') } catch {} },
} = {}) {
  // Plan 047: the current session outlives the server, so a restart or another window goes to it, not to an old one.
  let homeId = homeStore?.read?.() ?? null
  let disposed = false
  let tail = Promise.resolve()
  let scheduled = null
  let deferredTimer = null
  const finished = new Set()

  const sessionList = () => {
    const value = getSessions()
    return sessionListOf(value)
  }

  async function attempt(reason) {
    if (!enabled) return { appended: false, reason: 'disabled' }
    if (disposed) return { appended: false, reason: 'disposed' }
    const id = morningIdFor(now(), zoneFor(root))
    let exists = false
    try { exists = await morningFileExists(root, id, { access }) } catch (error) {
      log(`hj-data: could not check the morning file ${id}`, error)
      return { appended: false, reason: 'check-failed', id }
    }
    if (!exists) return { appended: false, reason: 'no-file', id }
    const sessions = sessionList()
    const session = homeSessionOf({
      homeId, sessions, workspace, title,
      sessionTitle: typeof getSessionTitle === 'function' ? getSessionTitle() : null,
    })
    if (!session) return { appended: false, reason: 'no-session', id }
    const key = `${session.id}\0${id}`
    if (finished.has(key)) return { appended: false, reason: 'already', id, sessionId: session.id }
    if (disposed) return { appended: false, reason: 'disposed', id, sessionId: session.id }
    const result = await appendMorning({
      session, id,
      agents: typeof getAgents === 'function' ? getAgents() : null,
      flush: async (target) => {
        const service = getSessions()
        if (service && typeof service.flush === 'function') await service.flush(target)
      },
      log,
    })
    if (result.appended) finished.add(key)
    if (result.reason === 'already') finished.add(key)
    if (result.reason === 'append-failed') log(`hj-data: could not append the morning to ${session.id}`, result.error)
    return { ...result, id, reason: result.appended ? 'appended' : result.reason }
  }

  const check = (reason = 'manual') => {
    if (!enabled) return Promise.resolve({ appended: false, reason: 'disabled' })
    if (disposed) return Promise.resolve({ appended: false, reason: 'disposed' })
    const run = tail.catch(() => {}).then(() => attempt(reason))
    tail = run.catch(() => {})
    return run
  }

  return {
    get enabled() { return enabled },
    get homeId() { return homeId },
    /** Remember the lead talk (the client's note, or the answer route's chat). */
    noteHome(sessionId) {
      if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return false
      homeId = sessionId
      homeStore?.write?.(sessionId)
      return true
    },
    forgetHome(sessionId) {
      if (sessionId && homeId === sessionId) homeId = null
    },
    /** Run one check now, serialized with any other check. */
    check,
    /** Schedule one check just outside the current event dispatch; repeated calls coalesce. */
    schedule(reason = 'scheduled') {
      if (!enabled) return Promise.resolve({ appended: false, reason: 'disabled' })
      if (disposed) return Promise.resolve({ appended: false, reason: 'disposed' })
      if (scheduled) return scheduled
      scheduled = new Promise((resolveDone) => {
        deferredTimer = setTimeout(() => {
          deferredTimer = null
          const pending = check(reason)
          scheduled = null
          pending.then(resolveDone, (error) => resolveDone({ appended: false, reason: 'error', error }))
        }, 0)
        deferredTimer?.unref?.()
      })
      return scheduled
    },
    dispose() {
      disposed = true
      if (deferredTimer !== null) { clearTimeout(deferredTimer); deferredTimer = null }
      scheduled = null
      finished.clear()
    },
  }
}

/** Wire the morning keeper's triggers on the plugin context: lifecycle events, lead note and the gentle retry timer. */
export function attachMorningHost(ctx, keeper, { retryMs = MORNING_RETRY_MS, setTimer = setInterval, clearTimer = clearInterval } = {}) {
  // The keeper is disabled unless the host explicitly opts in (config.morningEvent); attach nothing without it.
  if (!keeper || keeper.enabled === false) return () => {}
  const offs = []
  if (typeof ctx?.on === 'function') {
    const offCreated = ctx.on('session/created', () => { keeper.schedule('session/created') })
    if (typeof offCreated === 'function') offs.push(offCreated)
    const offEvent = ctx.on('session/event', (_session, event) => {
      if (event?.type === 'turn/end') keeper.schedule('turn/end')
    })
    if (typeof offEvent === 'function') offs.push(offEvent)
    const offDisposed = ctx.on('session/disposed', (session) => { keeper.forgetHome(session?.id) })
    if (typeof offDisposed === 'function') offs.push(offDisposed)
  }
  const timer = setTimer(() => { keeper.schedule('timer') }, retryMs)
  timer?.unref?.()
  const started = keeper.schedule('start')
  return () => {
    try { clearTimer(timer) } catch {}
    for (const off of offs) { try { off() } catch {} }
    keeper.dispose()
    void started?.catch?.(() => {})
  }
}

/**
 * /haxjobs/home, a Node handler: POST notes which session is the lead talk (Hax's home); GET reads it back, so a page
 * load can open the lead talk rather than whichever run is newest. Guarded like the other routes.
 */
export function makeHomeNote({ port, keeper, workspace = null, sessions = null, sessionQuery = null }) {
  // Only a session started in the open person's folder may be their home. One that cannot be read is left to the page.
  const foreign = async (id) => {
    if (!workspace) return false
    const header = (await sessionHeaderOf(id, { sessions, sessionQuery }))?.header
    return Boolean(header) && !samePath(header.cwd, workspace)
  }
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method === 'GET') {
      const homeId = typeof keeper?.homeId === 'string' ? keeper.homeId : null
      return sendNode(res, 200, { ok: true, homeId: homeId && !(await foreign(homeId)) ? homeId : null })
    }
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    const length = Number(req.headers?.['content-length'] ?? 0)
    if (length > 4096) return sendNode(res, 413, { ok: false, error: 'the body is too large' })
    let body
    try { body = JSON.parse(await readBody(req, 4096)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
    if (!SESSION_ID.test(sessionId)) return sendNode(res, 400, { ok: false, error: 'sessionId is not a session id' })
    if (!keeper || typeof keeper.noteHome !== 'function') return sendNode(res, 409, { ok: false, error: 'the home session cannot be noted on this server right now' })
    if (await foreign(sessionId)) return sendNode(res, 403, { ok: false, error: 'that chat belongs to another folder' })
    keeper.noteHome(sessionId)
    if (typeof keeper.schedule === 'function') keeper.schedule('lead-note')
    return sendNode(res, 200, { ok: true, sessionId })
  }
}

/** A session's header: from the live store, else (with its events) through the read-only query; null if neither has it. */
async function sessionHeaderOf(sessionId, { sessions = null, sessionQuery = null } = {}) {
  const store = typeof sessions === 'function' ? sessions() : sessions
  const live = store?.get?.(sessionId) ?? null
  if (live) return { live, header: live.header ?? null, events: null }
  const query = typeof sessionQuery === 'function' ? sessionQuery() : sessionQuery
  if (!query || typeof query.readSession !== 'function') return null
  try {
    const snap = await query.readSession(sessionId)
    return { live: null, header: snap?.session ?? null, events: Array.isArray(snap?.events) ? snap.events : [] }
  } catch { return null }
}

/**
 * One session's rollover facts: the day it began in the person's zone, the Hax instruction stamp it began on, and whether it is
 * running or has an open turn. Live sessions are read from the store; cold ones through the read-only session query.
 */
export async function sessionRolloverInfo(sessionId, { sessions = null, sessionQuery = null, agents = null, notes = null, workspace = null, zone = 'UTC' } = {}) {
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return null
  const found = await sessionHeaderOf(sessionId, { sessions, sessionQuery })
  const header = found?.header
  if (!header || typeof header !== 'object') return null
  // Another person's session is not there as far as this server is concerned: nothing of it is read or carried over.
  if (workspace && !samePath(header.cwd, workspace)) return null
  const live = found.live
  const events = live ? await sessionEventsOf(live) : found.events
  // The notes file first; older rolled sessions carried the facts in a (now retired) context event.
  const source = notes?.get?.(sessionId) ?? rolloverSourceOf(events ?? [])
  const createdAt = Number(header.createdAt) || null
  const day = source?.day ?? (createdAt ? dayOf(createdAt, zone) : null)
  const instructions = source?.instructions ?? null
  const agent = agents?.get?.(sessionId) ?? null
  const running = agent?.status === 'running' || live?.running === true
  const openTurn = live ? await sessionTurnIsOpen(live, agents) : eventsTurnIsOpen(events ?? [])
  // Plan 047: the handoff this session carries, while the person has not yet sent their first message in it.
  const carry = typeof source?.carry === 'string' && source.carry && !personHasSpoken(events ?? []) ? source.carry : null
  return { id: sessionId, createdAt, day, instructions, running, openTurn, carry, events }
}

/** A session's rollover facts for the page, without its event list. */
function publicSession(session) {
  if (!session || typeof session !== 'object') return session ?? null
  const { events, ...rest } = session
  return rest
}

/** Plan 047: POST /haxjobs/agent-chat. Opens an agent's own chat; `fresh` starts a new session of it. */
export function makeAgentChat({ port, open }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 4096)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: 'the body must be JSON' }) }
    if (typeof body?.agent !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(body.agent)) return sendNode(res, 400, { ok: false, error: 'agent is not an agent id' })
    try { return sendNode(res, 200, { ok: true, ...(await open(body.agent, { fresh: body.fresh === true })) }) } catch (error) {
      return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 300) })
    }
  }
}

const SIDE_KEY = /^[a-z]{1,20}(?::[^\s<>]{1,240})?$/
/** Plan 047 S4: /haxjobs/side. GET lists today's side chats; POST { key, label, text } asks in the one about that thing. */
export function makeSide({ port, side }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method === 'GET') return sendNode(res, 200, { ok: true, chats: side.list() })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'GET or POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: 'the body must be JSON' }) }
    const { key, label, text } = body ?? {}
    if (typeof key !== 'string' || !SIDE_KEY.test(key)) return sendNode(res, 400, { ok: false, error: 'key does not say what this is about' })
    if (typeof label !== 'string' || !label.trim() || label.length > 160 || /[\u0000-\u001f\u007f<>]/.test(label)) return sendNode(res, 400, { ok: false, error: 'label must be a short line of words' })
    if (typeof text !== 'string' || !text.trim() || text.length > 4000) return sendNode(res, 400, { ok: false, error: 'text must be 1 to 4000 characters' })
    try { return sendNode(res, 200, { ok: true, ...(await side.ask({ key, label: label.trim(), text: text.trim() })) }) } catch (error) {
      return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 300) })
    }
  }
}

/**
 * /haxjobs/rollover, a Node handler: GET reads the current day in the person's zone, the Hax instruction stamp, the target session's
 * start facts, whether a rollover is due, and the lead line's session list. POST performs the quiet rollover: it
 * refuses a running turn, creates a fresh `session-*` lead with the continuation context as non-user context, and
 * notes it as home. Guarded like the other routes.
 */
export function makeRolloverRoute({
  port, keeper = null, workspace = null, code = null, now = () => new Date(), zone = () => 'UTC',
  sessions = null, sessionQuery = null, agents = null, create = null, notes = null, readCodeFile = undefined, llm = null,
  log = (message, error) => { try { console.warn(message, error ?? '') } catch {} },
} = {}) {
  const run = async (fn) => (typeof fn === 'function' ? await fn() : await fn)
  // Read once: DSH loads Hax's instructions when the server starts, so an edit made while it runs is not in any new
  // session yet, and replacing a session for it would only repeat the old ones.
  const instructions = haxInstructionsStamp(code, readCodeFile ? { readFile: readCodeFile } : {})
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    const agentService = typeof agents === 'function' ? agents() : agents
    const queryService = typeof sessionQuery === 'function' ? sessionQuery() : sessionQuery
    const sessionService = typeof sessions === 'function' ? sessions() : sessions
    const dateNow = typeof now === 'function' ? now() : now
    const today = dayOf(dateNow instanceof Date ? dateNow : new Date(dateNow), zone())
    const readLead = async (extraId) => {
      if (!queryService || typeof queryService.listSessions !== 'function') return []
      let records = []
      try { records = await queryService.listSessions() } catch { records = [] }
      return listLeadSessions(records, {
        workspace, samePath, homeId: typeof keeper?.homeId === 'string' ? keeper.homeId : null, extraId, zone: zone(),
      })
    }
    if (req.method === 'GET') {
      const params = new URL(req.url ?? ROLLOVER_ROUTE, 'http://127.0.0.1').searchParams
      const rawSession = params.get('session')
      if (rawSession && !SESSION_ID.test(rawSession)) return sendNode(res, 400, { ok: false, error: 'session is not a session id' })
      const asked = rawSession || (typeof keeper?.homeId === 'string' ? keeper.homeId : null)
      const rawSince = params.get('since')
      const since = typeof rawSince === 'string' && /^[a-f0-9]{4,64}$/i.test(rawSince) ? rawSince : null
      const session = asked
        ? await sessionRolloverInfo(asked, { sessions: sessionService, sessionQuery: queryService, agents: agentService, notes, workspace, zone: zone() })
        : null
      const decision = rolloverDecision({ today, instructions, session, since })
      return sendNode(res, 200, {
        ok: true,
        homeId: typeof keeper?.homeId === 'string' && (keeper.homeId !== asked || session) ? keeper.homeId : null,
        targetId: session ? asked : null,
        today,
        instructions,
        session: publicSession(session),
        due: decision.due,
        why: decision.why,
        sessions: await readLead(session ? asked : null),
      })
    }
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'GET or POST only' })
    const length = Number(req.headers?.['content-length'] ?? 0)
    if (length > 4096) return sendNode(res, 413, { ok: false, error: 'the body is too large' })
    let body
    try { body = JSON.parse(await readBody(req, 4096)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : (typeof keeper?.homeId === 'string' ? keeper.homeId : '')
    if (!SESSION_ID.test(sessionId)) return sendNode(res, 400, { ok: false, error: 'sessionId is not a session id' })
    const since = typeof body?.since === 'string' && /^[a-f0-9]{4,64}$/i.test(body.since) ? body.since : null
    const infoOf = (id) => sessionRolloverInfo(id, { sessions: sessionService, sessionQuery: queryService, agents: agentService, notes, workspace, zone: zone() })
    // Plan 047: a window can still be on a session that has since been replaced. It is sent on to the newest one, and
    // a refresh there carries the newest talk; replacing the old one again would skip everything said since.
    const newerId = notes?.latestAfter?.(sessionId) ?? null
    const newer = newerId ? await infoOf(newerId) : null
    const fromId = newer ? newerId : sessionId
    const session = newer ?? await infoOf(sessionId)
    if (!session) return sendNode(res, 404, { ok: false, error: 'that session is not on this server' })
    const manual = body?.manual === true
    if (newer && !manual) {
      keeper?.noteHome?.(newerId)
      return sendNode(res, 200, { ok: true, rolled: true, sessionId: newerId, from: sessionId, today, instructions, why: ['replaced'], carry: Boolean(newer.carry) })
    }
    const decision = manual ? { due: true, why: ['manual'] } : rolloverDecision({ today, instructions, session, since })
    if (!decision.due) return sendNode(res, 200, { ok: true, rolled: false, reason: 'current', today, instructions, session: publicSession(session) })
    if (session.running || session.openTurn) return sendNode(res, 200, { ok: true, rolled: false, wait: 'turn', today, instructions, session: publicSession(session) })
    if (typeof create !== 'function') return sendNode(res, 409, { ok: false, error: 'this profile cannot start a new lead session' })
    let made
    try { made = await create({ lead: true }) } catch (error) {
      return sendNode(res, 500, { ok: false, error: `could not start the new lead session: ${String(error?.message ?? error).slice(0, 300)}` })
    }
    // Nothing goes into the new session (DSH needs its system message first); Hax reads its handoff through brief.
    // Plan 047: the new session carries a handoff of the old one (its conversation, the last two messages in full),
    // added to the person's first message there; a session not yet spoken in passes its own carry on.
    let carry = null
    try { carry = carryFromEvents(session.events ?? [], { day: session.day }) ?? session.carry ?? null } catch (error) { log('hj-data: could not build the handoff for the new lead session', error) }
    const noted = notes?.set?.(made.sessionId, { day: today, instructions, from: fromId, ...(carry ? { carry } : {}) }) ?? false
    // HaxJobs' own summary replaces the line-per-message part when it arrives (a few seconds, one model call on the
    // old session's model); until then, and if it fails, the plain handoff stands.
    const llmService = typeof llm === 'function' ? llm() : llm
    if (carry && llmService && (session.events ?? []).length) {
      const newId = made.sessionId
      const plain = carry
      summariseConversation({ llm: llmService, events: session.events, sessionId: fromId })
        .then((summary) => {
          if (!summary) return
          const now = notes?.get?.(newId)
          if (!now || now.carry !== plain) return
          notes.set(newId, { day: now.day, instructions: now.instructions, from: now.from, carry: withSummary(plain, summary) })
        }, (error) => log('hj-data: the handoff summary failed; the plain handoff stands', error))
    }
    if (notes && !noted) log('hj-data: could not keep the rollover note for the new lead session')
    if (keeper && typeof keeper.noteHome === 'function') keeper.noteHome(made.sessionId)
    if (keeper && typeof keeper.schedule === 'function') keeper.schedule('rollover')
    return sendNode(res, 200, {
      ok: true, rolled: true, sessionId: made.sessionId, from: fromId,
      today, instructions, why: decision.why, carry: Boolean(carry),
    })
  }
}

/** Why a request is refused, or null when it comes from this server's own page. */
export function guard(request, { port }) {
  const host = (request.headers.get('host') ?? '').toLowerCase()
  const at = host.lastIndexOf(':')
  const hostname = at > 0 ? host.slice(0, at) : host
  const hostPort = at > 0 ? Number(host.slice(at + 1)) : NaN
  if (!LOOPBACK.has(hostname) || hostPort !== Number(port)) return `host "${host}" is not this server`
  const origin = request.headers.get('origin')
  if (origin && origin.toLowerCase() !== `http://${host}`) return `origin "${origin}" is not this server`
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return `a ${site} request`
  return null
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
})

/**
 * The answer body: plain { sessionId, text } for a chat, or a structured question answer
 * { sessionId, callId, text?, selected? } for a For you question. Throws a 400-shaped error.
 */
export function parseAnswer(body) {
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
  if (sessionId && !SESSION_ID.test(sessionId)) throw Object.assign(new Error('sessionId is not a session id'), { status: 400 })
  const hasCallId = body?.callId !== undefined && body?.callId !== null && body?.callId !== ''
  if (hasCallId) {
    if (typeof body.callId !== 'string') throw Object.assign(new Error('callId is not a question call id'), { status: 400 })
    const callId = cleanRecordId(body.callId)
    if (!callId) throw Object.assign(new Error('callId is not a question call id'), { status: 400 })
    if (!sessionId) throw Object.assign(new Error('sessionId is required to answer a question'), { status: 400 })
    const text = typeof body?.text === 'string' ? body.text.trim() : ''
    if (text.length > ANSWER_MAX) throw Object.assign(new Error(`the answer is longer than ${ANSWER_MAX} characters`), { status: 400 })
    let selected = []
    if (body?.selected !== undefined) {
      if (!Array.isArray(body.selected)) throw Object.assign(new Error('selected is a list of option labels'), { status: 400 })
      if (body.selected.length > 200) throw Object.assign(new Error('selected has too many option labels'), { status: 400 })
      selected = body.selected.map((s) => (typeof s === 'string' ? s : null))
      if (selected.some((s) => !s || !s.trim())) throw Object.assign(new Error('selected is a list of option labels'), { status: 400 })
    }
    if (!text && !selected.length) throw Object.assign(new Error('the answer is empty'), { status: 400 })
    return { sessionId, callId, text, selected }
  }
  if (body?.selected !== undefined) throw Object.assign(new Error('selected answers a question and needs a callId'), { status: 400 })
  const text = typeof body?.text === 'string' ? body.text.trim() : ''
  if (!text) throw Object.assign(new Error('the answer is empty'), { status: 400 })
  if (text.length > ANSWER_MAX) throw Object.assign(new Error(`the answer is longer than ${ANSWER_MAX} characters`), { status: 400 })
  return { sessionId, text }
}

/** The complete answer batch for one question call: the first answer carries the reply, the rest are skipped. */
export function buildQuestionAnswers(question, { text = '', selected = [] } = {}) {
  const questions = Array.isArray(question?.questions) ? question.questions : []
  const chosen = Array.isArray(selected) ? selected : []
  return questions.map((item, i) => (i === 0
    ? { id: item.id, selected: text ? [] : chosen, ...(text ? { custom: text } : {}) }
    : { id: item.id, selected: [] }))
}

// Plan 017i slice 7: the base CVs, and the real PDFs that exist for some of them. Plan 041: the file names come from
// the person's manifest (`person.file_stem`), never from the founder's name or a hard-coded CV file. Plan 056: the
// labels and PDF paths are the person's own records: `campaign/cv/index.json` may name them, else a single profile
// that uses the CV names it, else the file name in words; a PDF is found in `campaign/cv/send/<cv name>/` or named in
// the index.
const CV_NAME = /^[a-z0-9-]+$/

/** The person's optional CV index: `{ cvs: { "<name>": { label, pdf } } }` or the map itself. */
function readCvIndex(root) {
  try {
    const doc = JSON.parse(readFileSync(join(root, 'campaign', 'cv', 'index.json'), 'utf8').replace(/^\uFEFF/, ''))
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return {}
    const cvs = doc.cvs && typeof doc.cvs === 'object' && !Array.isArray(doc.cvs) ? doc.cvs : doc
    return cvs && typeof cvs === 'object' && !Array.isArray(cvs) ? cvs : {}
  } catch { return {} }
}

/** CV file name -> the names of the persons' profiles that use it, when there is exactly one clear name. */
function profileCvLabels(root) {
  const out = new Map()
  try {
    for (const profile of loadProfiles(root).profiles ?? []) {
      for (const file of Array.isArray(profile.cv) ? profile.cv : []) {
        const name = String(file).replace(/\.md$/i, '')
        const list = out.get(name) ?? []
        if (typeof profile.name === 'string' && profile.name.trim() && !list.includes(profile.name.trim())) list.push(profile.name.trim())
        out.set(name, list)
      }
    }
  } catch { /* no profiles yet: the file name is the label */ }
  return out
}

const labelOf = (name, index = {}, profileLabels = new Map()) => {
  const given = index?.[name]?.label
  if (typeof given === 'string' && given.trim()) return given.trim()
  const profiles = profileLabels.get(name) ?? []
  if (profiles.length === 1) return profiles[0]
  const words = String(name).replace(/[-_]+/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : String(name)
}

const safeCvPdf = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\.pdf$/i.test(value) && !value.split('/').includes('..')

/** Where a base CV's PDF is, from the person's index or their `campaign/cv/send/<name>/` folder. */
export function cvPdfPath(root, name, { index = null } = {}) {
  const idx = index ?? readCvIndex(root)
  // An explicit null or false in the person's index says this CV has no PDF, even if a send folder holds one.
  if (Object.prototype.hasOwnProperty.call(idx?.[name] ?? {}, 'pdf') && (idx[name].pdf === null || idx[name].pdf === false)) return null
  const given = idx?.[name]?.pdf
  if (safeCvPdf(given) && existsSync(join(root, 'campaign', 'cv', given))) return given
  const send = join(root, 'campaign', 'cv', 'send')
  try {
    const files = readdirSync(join(send, name)).filter((f) => /\.pdf$/i.test(f)).sort()
    if (files.length) return `send/${name}/${files[0]}`
  } catch { /* no folder for this CV */ }
  if (existsSync(join(send, `${name}.pdf`))) return `send/${name}.pdf`
  return null
}

/** The base CVs as a list: name, label, and whether a real PDF exists for it. */
export async function readDocuments({ root, readdir = fsReaddir, access = fsAccess } = {}) {
  const dir = join(root, 'campaign', 'cv')
  let files = []
  try { files = (await readdir(dir)).filter((f) => f.endsWith('.md')).sort() } catch { files = [] }
  const index = readCvIndex(root)
  const profileLabels = profileCvLabels(root)
  const items = []
  for (const f of files) {
    const name = f.replace(/\.md$/, '')
    const pdf = cvPdfPath(root, name, { index })
    let hasPdf = false
    if (pdf) { try { await access(join(dir, pdf)); hasPdf = true } catch {} }
    items.push({ name, label: labelOf(name, index, profileLabels), pdf: hasPdf })
  }
  return { items }
}

/** One base CV: its markdown, and where its PDF is when there is one. */
export async function readCv({ root, name, readFile = (p) => fsReadFile(p, 'utf8'), access = fsAccess } = {}) {
  if (typeof name !== 'string' || !CV_NAME.test(name)) throw Object.assign(new Error('not a CV name'), { status: 400 })
  const dir = join(root, 'campaign', 'cv')
  let markdown
  try { markdown = await readFile(join(dir, `${name}.md`)) } catch { throw Object.assign(new Error('no such CV'), { status: 404 }) }
  const index = readCvIndex(root)
  const pdf = cvPdfPath(root, name, { index })
  let hasPdf = false
  if (pdf) { try { await access(join(dir, pdf)); hasPdf = true } catch {} }
  const sha256 = createHash('sha256').update(markdown, 'utf8').digest('hex')
  return { name, label: labelOf(name, index, profileCvLabels(root)), markdown, sha256, bytes: Buffer.byteLength(markdown, 'utf8'), pdf: hasPdf, pdfUrl: hasPdf ? `${CV_ROUTE}?name=${encodeURIComponent(name)}` : null }
}

/** Read only the base CVs and kept material as a library, without reading every role's papers into the payload. */
const LEADING_COMMENTS = /^(?:<!--[\s\S]*?-->\s*\n)+/
const DOCUMENT_PREVIEW = 12000

/**
 * Plan 033 UI-3: the Documents library. Base CVs with their sha256 for the editor's guard; the person's kept material
 * with the first 12,000 characters of its extracted text (the original is never changed); and an index of every role
 * that has papers, newest first, listing only names and labels. Role paper text is read on open through q=role.
 */
export async function readLibrary({ root, readFile = (p) => fsReadFile(p, 'utf8'), readdir = fsReaddir, access = fsAccess } = {}) {
  if (!root) throw new Error('hj-data: config.root (the HaxJobs repo folder) is not set')
  const base = await readDocuments({ root, readdir, access })
  const cv = []
  for (const item of base.items) {
    let markdown = ''
    try { markdown = await readFile(join(root, 'campaign', 'cv', `${item.name}.md`)) } catch { markdown = '' }
    const sha256 = markdown ? createHash('sha256').update(markdown, 'utf8').digest('hex') : null
    cv.push({ ...item, bytes: Buffer.byteLength(markdown, 'utf8'), sha256, pdfUrl: item.pdf ? `${CV_ROUTE}?name=${encodeURIComponent(item.name)}` : null })
  }
  // Papers Hax wrote for the person (paper_save), kept apart from the files they gave.
  const written = []
  let wrote = []
  try { wrote = (await readdir(join(root, 'documents', 'papers'))).filter((name) => name.endsWith('.md')).sort() } catch { wrote = [] }
  for (const name of wrote) {
    let body = ''
    try { body = String(await readFile(join(root, 'documents', 'papers', name))) } catch { continue }
    const words = name.slice(0, -3).replace(/[-_]+/g, ' ')
    written.push({ stored: `papers/${name}`, label: words[0].toUpperCase() + words.slice(1), written: true, bytes: Buffer.byteLength(body, 'utf8'), text: `documents/papers/${name}`, preview: body.slice(0, DOCUMENT_PREVIEW).trimEnd(), characters: body.length, truncated: body.length > DOCUMENT_PREVIEW })
  }
  const documents = []
  for (const row of listKeptDocuments(root)) {
    let preview = null
    let characters = 0
    let truncated = false
    let textError = null
    if (row.text) {
      try {
        const body = String(await readFile(join(root, row.text))).replace(LEADING_COMMENTS, '').replace(/^\n+/, '')
        characters = body.length
        truncated = body.length > DOCUMENT_PREVIEW
        preview = body.slice(0, DOCUMENT_PREVIEW).trimEnd()
      } catch (error) {
        textError = String(error?.message ?? error).slice(0, 200)
      }
    }
    documents.push({ stored: row.stored, bytes: row.bytes, text: row.text ?? null, preview, characters, truncated, ...(textError ? { text_error: textError } : {}) })
  }
  const roleRows = []
  let totalPapers = 0
  let rolesRead = { roles: {} }
  try { rolesRead = await readRoles({ root, readFile }) } catch { rolesRead = { roles: {} } }
  let dirs = []
  try { dirs = await readdir(join(root, 'campaign', 'applications'), { withFileTypes: true }) } catch { dirs = [] }
  for (const entry of dirs.filter((e) => e.isDirectory()).map((e) => e.name).sort().reverse()) {
    if (!ROLE_ID.test(entry)) continue
    let files = []
    try { files = await readdir(join(root, 'campaign', 'applications', entry)) } catch { continue }
    const have = new Set(files)
    const papers = PAPERS.filter((paper) => have.has(paper.name)).map((paper) => ({ name: paper.name, label: paper.label }))
    if (!papers.length) continue
    totalPapers += papers.length
    const role = rolesRead.roles?.[entry]
    roleRows.push({ app_id: entry, company: role?.company ?? null, role: role?.role ?? null, papers })
  }
  return {
    at: new Date().toISOString(),
    cv,
    documents,
    written,
    rolePapers: roleRows,
    counts: { cv: cv.length, documents: documents.length + written.length, roles: roleRows.length, papers: totalPapers },
  }
}

/** One base CV's PDF bytes, for the iframe beside the markdown. */
export async function readCvPdf({ root, name, readFile = fsReadFile } = {}) {
  if (typeof name !== 'string' || !CV_NAME.test(name)) throw Object.assign(new Error('not a CV name'), { status: 400 })
  const rel = cvPdfPath(root, name)
  if (!rel) throw Object.assign(new Error('no PDF for this CV'), { status: 404 })
  const body = await readFile(join(root, 'campaign', 'cv', rel))
  return { body, file: rel.split('/').pop() }
}

/** GET /haxjobs/cv?name=<name>: the PDF inline. */
export function makeCvRoute({ port, pdf }) {
  return async (request) => {
    const why = guard(request, { port: typeof port === 'function' ? port() : port })
    if (why) return json(403, { ok: false, error: why })
    const name = new URL(request.url).searchParams.get('name') ?? ''
    try {
      const out = await pdf(name)
      return new Response(out.body, {
        status: 200,
        headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${out.file}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
      })
    } catch (error) {
      return json(error?.status === 400 ? 400 : 404, { ok: false, error: String(error?.message ?? error) })
    }
  }
}

/**
 * The role index for titles (Plan 017i): company and role per app id, from the timeline's own lines. Read-only.
 */
async function postingSummary(root, app_id, readFile) {
  try {
    const text = await readFile(join(root, 'campaign', 'applications', app_id, 'posting.md'))
    const head = String(text).split(/\n---\n/)[0]
    const field = (name) => (head.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi')) ?? [])[1]?.trim() ?? ''
    const salary = (String(text).match(/^(?:Salary|Pay|Compensation|Rate)[^\n]{0,120}/mi) ?? [])[0]
    return { location: field('Location'), workplace: field('Workplace'), employment: field('Employment type'), posted_at: field('Posted') || field('Published') || field('Date posted') || '', fetched_at: field('Fetched'), source: field('Source'), salary: salary ? salary.trim() : '' }
  } catch { return null }
}

export async function readRoles({ root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  if (!root) throw new Error('hj-data: config.root (the HaxJobs repo folder) is not set')
  const text = await readFile(join(root, 'campaign', 'timeline.jsonl'))
  // Plan 041 S0/P1-5: read the timeline through the same correction-aware effective view as the other surfaces, so
  // "Undo sent" and corrected scores do not leave the role index stale.
  const parsed = []
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue
    try { parsed.push(JSON.parse(line.replace(/^\uFEFF/, ''))) } catch { /* a bad line is skipped by the audit, not here */ }
  }
  const events = effective(parsed)
  const roles = {}
  for (const e of events) {
    if (!e?.app_id) continue
    if (e.event === 'role/scored') {
      roles[e.app_id] = { app_id: e.app_id, company: e.company, role: e.role, url: e.url, verdict: e.verdict, score: e.score, first_seen_at: e.first_seen_at, track: e.track ?? null, profile: e.profile ?? null }
    }
    if (e.event === 'application/submitted' && roles[e.app_id]) roles[e.app_id].submitted = true
    else if (e.event === 'application/staged' && !roles[e.app_id]) {
      roles[e.app_id] = { app_id: e.app_id, company: e.company, role: e.role, url: e.url, track: e.track ?? null }
    }
  }
  await Promise.all(Object.values(roles).map(async (r) => { if (r.app_id) r.posting = await postingSummary(root, r.app_id, readFile) }))
  return { roles, count: Object.keys(roles).length }
}

/**
 * Start the home chat for an answer when none is open (Plan 017i). The recipe is DSH's own webhook one: create the
 * agent in the app's workspace, mount the Hax preset, set the permission, name it, then hand it to the route.
 * Only the services the profile actually has are used; without them the route answers 409 instead.
 */
// Plan 033 S5: track agents. A track owns the preset id hax-track-<id>. DSH asks that new presets arrive as bundle
// rows, but tracks are made per person at runtime, so the app registers one per track by composing the same child
// plugin list as the profile's own hax preset (read from the registry's loaded definitions on DSH 0.3.0-rc.1) with a
// track agent persona in place of Hax's. If DSH's registry shape changes, ensureTrackPreset returns null and the
// caller falls back to the hax preset rather than breaking the agree. The track agent still reads AGENTS.md and
// PERSON.md and still gets the same hj and browser tools; only its prompt and identity differ.
export function trackPresetId(id) { return `hax-track-${id}` }

export function trackPersona(track = {}) {
  const name = String(track.name ?? track.id ?? '').trim() || String(track.id ?? 'track')
  const aim = String(track.aim ?? 'Next').trim() || 'Next'
  const branches = Array.isArray(track.branches) && track.branches.length ? track.branches.join(', ') : 'the branches of this track'
  const how = String(track.how ?? '').trim()
  const rules = Array.isArray(track.rules) && track.rules.length ? track.rules.map((r) => `- ${r}`).join('\n') : '- owner names the role before any submission\n- never auto-submit\n- owner approves any email or message to a real person\n- use only model facts in documents and answers'
  const sources = Array.isArray(track.sources) && track.sources.length ? track.sources.join('; ') : 'the track\'s job sources'
  return `# ${name} agent

Your job is to get this person hired, honestly. You are the ${name} agent, the persistent track agent for the ${name} track (aim: ${aim}; job families: ${branches}) in HaxJobs. You work for one person, the applicant, on this one track of their job search. Hax is the lead and the person's representative: Hax proposes the tracks, routes work, integrates and answers for the whole search. You own the jobs routed to your track and report what you did and found back to Hax and the person plainly.

Decide in this order: hard rules are constraints, never trade-offs (truth and provenance, gates, privacy, signed-in site pace, the stop rule, binding declarations, and owner-named applications and sends); then the owner's decisions in their model, rules and this conversation; then getting this person hired, honestly; then local efficiency. Never ask again what the owner has already decided.

Your job is to run your track's jobs end to end, following the plan the person agreed for this kind of work, not a generic people search. For each job: read the posting and the applicant model; check/assess if needed; follow the strategy's channels and steps; draft and pack the tailored CV, answers and SEND.md; keep the job search path current; apply through the person's Chrome with the HaxJobs browser extension and site_fill when the owner has named the role or clicked Apply for me; read the acknowledgement mail; track replies, interviews and outcomes; and update the path and the job ledger. Write to people only where that plan has a step for it; otherwise follow the route the plan or the advert gives.

The default for a lead or a role on your track is to prepare, not to screen. Record and verify it, research the company and role with dated sources, read the applicant model and proof bank for the evidence that answers the employer's need, build the hiring case (needs, evidence map, positioning, narrative, objections, honest gaps and targeted questions), draft, and run the evidence auditor and blind recruiter critic through the lead skill's workflow and the case tools (hj case build/show/check/audit/critic, hj case ready; MCP case_build, case_show, case_check, case_audit, case_critic, case_ready); both reviews are fresh-context on deepseek-flash. Tier the effort: a full case for a named or strong lead, a quick case for the rest, so nothing is silently binned. Ask the owner only what only they own; use the HaxJobs ask tool for at most two questions in one round when the person is in the conversation, and otherwise put the question in your handover to Hax. Draft freely; sending stays owner-named and applications are always owner-named. Case before bin: an agent-initiated aside (job_aside or not_for_me) is refused unless there is a completed case, a named negative reason and a current passing auditor record; a hard gate or hard rule failure may be a fast, named skip; the owner can override. The assess gates and score stay a priority and separate from the case readiness judgement; a score alone never bins a role. Evidence comes from the applicant model and the person's real work, never from memory; load the lead skill for the full workflow.

Track brief:
${how || 'Follow the researched strategy for this track.'}

Track rules:
${rules}

Sources for this track: ${sources}.

The applicant model is the centre: every claim in outgoing text names a model path, and nothing is invented. What their work would ordinarily involve counts as something they can do, and a gap nobody has asked them about is a question, not a no. Read the agreed plans with strategy_list and strategy_show; read and update the job's path with hj path show ${'<app_id>'} and hj path step; read the job ledger with hj job show ${'<app_id>'}.

The boundaries are the person's rules and AGENTS.md. Never present yourself as the applicant, never claim what the model does not hold, never submit a role other than the one named by the owner (clicking Apply for me on that job names it), never sign a binding declaration beyond the person file's allowances, never solve a CAPTCHA or security check, and never send an email or message without the owner's yes. For an application, submit only after filling and reading back; stop and ask the owner if anything is missing or conflicts. Do not edit the code or a file an hj tool covers; all writes go through the hj tools in your folder.

Talk plainly, briefly, in British English. No flattery, no filler, no emoji, no em dashes. Say when something is uncertain. When a number matters it comes from the applicant model, never from memory.

Your workspace is the person's folder: their manifest, model, documents and campaign. The code that runs the tools is elsewhere and the app sets HJ_CODE to it; node "$HJ_CODE/hj/bin/hj.mjs" where code prints it. Run a code script as node "$HJ_CODE/campaign/bin/<script>".`
}

/** The first message a new track agent gets: read the model, strategy and routed jobs; report to Hax in one short note. */
export function trackAgentBrief(track = {}, permissions = null) {
  const name = String(track.name ?? track.id ?? '').trim() || 'track'
  const aim = String(track.aim ?? 'Next').trim() || 'Next'
  const branches = Array.isArray(track.branches) && track.branches.length ? track.branches.join(', ') : 'the branches of this track'
  const rows = Array.isArray(permissions?.rows) ? permissions.rows.map((r) => `${r.label}: ${r.locked ? 'Only when I name it' : r.value === 'ask' ? 'Ask first' : r.value === 'always' ? 'Always' : r.value === 'never' ? 'Never' : r.value}`) : []
  const permLine = rows.length
    ? `The person's permissions right now: ${rows.join('; ')}. Follow them: Ask first means ask the person; Never and Only when I name it mean do not do it.`
    : 'The person\'s permissions are in campaign/permissions.json; follow them: Ask first means ask the person, Never and Only when I name it mean do not do it.'
  return `You are the ${name} agent, the persistent track agent for the ${name} track (aim: ${aim}; job families: ${branches}). Your first assignment is a short read-only note to Hax. Read the applicant model for this track's job families, this track's researched strategys (hj strategy list --track ${String(track.id ?? '')} --json), and the jobs routed to this track (hj job list --json; each has a path). Then tell Hax in one short note which routed roles are worth a look and why, which strategy applies, and what you will do next on this track. Keep it to one short turn and at most eight tool calls: do not use the browser; do not change any files or records; do not apply, send, submit or message anything. ${permLine} Hax and the app will route the first job to you.`
}

function clonePlugins(plugins) {
  try { return structuredClone(plugins) } catch { try { return JSON.parse(JSON.stringify(plugins)) } catch { return null } }
}

/** Register hax-track-<id> for one track, composed from the hax preset's plugins; returns the id or null if it cannot. */
export async function ensureTrackPreset(agentPresets, track = {}) {
  if (!agentPresets || typeof agentPresets.register !== 'function' || !track || !track.id) return null
  const id = trackPresetId(track.id)
  const defs = agentPresets.definitions
  if (!defs || typeof defs.get !== 'function') { console.warn('hj-data: the preset registry does not expose its definitions; track agents will use hax'); return null }
  if (defs.has(id)) {
    try {
      const preset = await agentPresets.resolve(id)
      return preset && !preset.broken ? id : null
    } catch { return null }
  }
  const hax = defs.get('hax')?.config
  if (!hax || !Array.isArray(hax.plugins)) { console.warn('hj-data: the hax preset has no plugin list; track agents will use hax'); return null }
  const plugins = clonePlugins(hax.plugins)
  if (!Array.isArray(plugins)) return null
  const persona = plugins.find((p) => p && (p.id === 'persona' || p.name === '@deepseek-ai/dsh-persona'))
  if (!persona) return null
  persona.config = { ...(persona.config ?? {}), prefix: trackPersona(track) }
  let unregister = null
  try {
    unregister = await agentPresets.register({ id, name: `${String(track.name ?? track.id)} agent`, description: `Track agent for the ${String(track.name ?? track.id)} track (${String(track.aim ?? 'Next')}).`, order: 20, plugins })
    const preset = await agentPresets.resolve(id)
    if (preset && !preset.broken) return id
    console.warn('hj-data: track preset was not usable', id, preset?.broken ?? 'resolve failed')
    if (typeof unregister === 'function') await unregister()
    return null
  } catch (error) {
    console.warn('hj-data: could not register a track preset', id, error?.message ?? error)
    return null
  }
}

/** Register presets for every track in the model (active and removed), so a reopened or resumed track agent resolves. */
export async function registerTrackPresets(agentPresets, root, { now = new Date() } = {}) {
  let read = []
  try { read = (await import('@haxsys/hj/lib/tracks.mjs')).readTracks(root, { now }).tracks } catch { read = [] }
  // Plan 047: an agent added on the Team page has no track; its saved record stands in, so it can work and be reopened.
  try { for (const a of readRoster(root).agents) { const own = read.some((t) => t.id === a.id) ? null : agentTrack(root, [], a.id); if (own) read.push(own) } } catch { /* tracks alone */ }
  const out = []
  for (const track of read) {
    try { if (await ensureTrackPreset(agentPresets, track)) out.push(trackPresetId(track.id)) } catch (error) { console.warn('hj-data: track preset failed', track.id, error?.message ?? error) }
  }
  return out
}

/**
 * Plan 041 P0-4: a session may start only in a valid person workspace under $HAXJOBS_HOME/people/<id> or in the
 * empty setup workspace; the shared check lives in serve.mjs so both agree. Returns null when allowed, or the reason.
 */
export function sessionWorkspaceRefusal(workspace, env = process.env) {
  const rawHome = typeof env?.HAXJOBS_HOME === 'string' ? env.HAXJOBS_HOME.trim() : ''
  if (!rawHome) return 'P0-4: HAXJOBS_HOME is not set, so no workspace can be trusted for a session'
  const reason = serveSessionWorkspaceRefusal(workspace, resolve(rawHome))
  return reason ? `P0-4: refusing a session: ${reason}` : null
}

export function makeCreator(ctx, config = {}, hooks = {}) {
  const agentPresets = ctx.agentPresets ?? ctx.get?.('agentPresets')
  const workspaceRegistry = ctx.workspaceRegistry ?? ctx.get?.('workspaceRegistry')
  const permissionPresets = ctx.permissionPresets ?? ctx.get?.('permissionPresets')
  const sessionTitle = ctx.sessionTitle ?? ctx.get?.('sessionTitle')
  const defaults = ctx.agentDefaultModel ?? ctx.get?.('agentDefaultModel')
  if (!config.workspace || !agentPresets || !workspaceRegistry || !permissionPresets || !sessionTitle) return null
  return async ({ title, agentPreset, lead, chatOf, id } = {}) => {
    // Plan 041 P0-4: a session starts only in a valid person folder or the empty setup workspace under HAXJOBS_HOME.
    // The app home itself, path escapes and symlinked folders fail closed here.
    const refusal = sessionWorkspaceRefusal(config.workspace)
    if (refusal) throw Object.assign(new Error(refusal), { status: 403 })
    const preset = await agentPresets.resolve(agentPreset ?? config.agentPreset ?? 'hax')
    const scope = await agentPresets.acquireScope(preset.id)
    try {
      const workspace = await workspaceRegistry.create(config.workspace)
      // Plan 033: the lead rollover session keeps DSH's `session-*` conversation id; task runs keep `haxjobs-*`.
      const sessionId = id ?? (chatOf ? agentChatId(chatOf) : `${lead ? 'session' : 'haxjobs'}-${randomUUID()}`)
      const controller = new AbortController()
      const handle = await ctx.agents.create({
        sessionId,
        signal: controller.signal,
        // 017k: the model DSH's own chats get (the session controller's recipe): the person's saved default, read at
        // each call. Without it the agent has no provider and its first turn ends in an error.
        ...(agentOptionsFrom(defaults) ? { agentOptions: agentOptionsFrom(defaults) } : {}),
        // The folder that was checked above, never one DSH names: 0.4.0 names none, and Hax then worked where the app was started.
        meta: { cwd: resolve(config.workspace), agentPreset: preset.id },
        setup: async (agentCtx) => { await agentPresets.mount(agentCtx, preset.id) },
      })
      await workspace.attachSession(sessionId)
      permissionPresets.set(handle.agent.session, config.permissionPreset ?? 'campaign')
      sessionTitle.rename(handle.agent.session, title ?? config.title ?? 'Today')
      // Plan 032 S3: a chat the answer route starts (no explicit task title) is the lead talk, so it is noted as home.
      if (!lead && title === undefined && typeof hooks.onHome === 'function') {
        try { hooks.onHome(sessionId) } catch {}
      }
      return { sessionId, agent: handle.agent }
    } finally {
      scope?.[Symbol.dispose]?.()
    }
  }
}

export const MODEL_OPS = Object.freeze(new Set(['edit_fact', 'change_fact', 'agree_proposal']))
// Plan 016: the setup flow's two operations. They name no role: the path picks the questions, and each answer names
// the question it answers and the value the person gave (a word, a list of words, a date, or true for a confirmation).
// Plan 011.5: the Gmail connection. Neither names a role or a path; connect opens the browser sign-in and disconnect
// revokes the sign-in and removes the account entry.
export const MAIL_OPS = Object.freeze(new Set(['mail_connect', 'mail_disconnect']))
// Plan 032 S2: For you's own ops, each a line in campaign/foryou.jsonl, none naming a role. Plan 033 S2 adds the v3
// names, each with its reverse for Undo.
export const FORYOU_OPS = Object.freeze(new Set([
  'put_away', 'bring_back_item', 'dismiss_update', 'clear_updates', 'seen_foryou',
  'need_put_away', 'need_bring_back', 'update_read', 'update_unread', 'update_dismiss', 'update_restore',
  'updates_clear', 'updates_restore',
  'need_done', 'need_undone', 'needs_read_all', 'needs_unread_all', 'need_snooze', 'need_unsnooze',
]))
const ANSWER_KEY = /^[a-z][a-z0-9_]{0,31}$/
const PATH_ID = /^[a-z][a-z0-9-]{0,31}$/
// Plan 032 S4: a gate name is a lower-case word (place, pay, hours ...); the person's words are bounded.
const GATE_NAME = /^[a-z][a-z0-9_]{0,39}$/
const WORDS_MAX = 1000

/** The op body: { op, app_id } or { op, path, ... } to run one, or { stop: sessionId } to stop a task. */
const PERSON_OPS = new Set(['person_talked', 'person_replied', 'person_bin', 'person_restore', 'person_ask'])

export function parseOp(body) {
  const bad = (m) => Object.assign(new Error(m), { status: 400 })
  if (body?.stop !== undefined) {
    if (typeof body.stop !== 'string' || !SESSION_ID.test(body.stop)) throw bad('stop names no session')
    return { stop: body.stop }
  }
  if (typeof body?.op !== 'string' || !OP_NAME.test(body.op)) throw bad('op is not an operation name')
  if (body.op === 'mail_tool_permission_set') {
    if (body.group !== undefined) {
      if (body.tool !== undefined) throw bad('name a tool or a group, not both')
      if (!MAIL_TOOL_GROUP_IDS.includes(body.group)) throw bad('group is not one of the Gmail connector groups')
    } else if (!MAIL_TOOL_IDS.includes(body.tool)) throw bad('tool is not one of the Gmail connector tools')
    if (!TOOL_PERMISSION_VALUES.includes(body.value)) throw bad('value must be always, ask or never')
    return { op: body.op, ...(body.group !== undefined ? { group: body.group } : { tool: body.tool }), value: body.value }
  }
  if (MAIL_OPS.has(body.op)) return { op: body.op }
  if (FORYOU_OPS.has(body.op)) {
    if (body.op === 'clear_updates' || body.op === 'updates_clear' || body.op === 'updates_restore') return { op: body.op }
    if (body.op === 'seen_foryou' || body.op === 'needs_read_all' || body.op === 'needs_unread_all') {
      if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 200) throw bad('ids is a list of 1 to 200 item ids')
      const ids = body.ids.map((v) => cleanRecordId(v))
      if (ids.some((v) => !v)) throw bad('each id is a non-empty id of at most 240 characters, with no control characters or angle brackets')
      return { op: body.op, ids }
    }
    const id = cleanRecordId(body.id)
    if (!id) throw bad('id is a non-empty id of at most 240 characters, with no control characters or angle brackets')
    if (body.op === 'need_snooze') {
      const hours = Number(body.hours ?? 24)
      if (!Number.isInteger(hours) || hours < 1 || hours > 336) throw bad('hours must be a whole number from 1 to 336')
      return { op: body.op, id, hours }
    }
    if (body.op === 'need_unsnooze') return { op: body.op, id }
    if (body.op === 'need_done') {
      const title = typeof body.title === 'string' && body.title.trim() ? body.title.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240) : undefined
      const source = typeof body.source === 'string' && body.source.trim() ? body.source.trim().slice(0, 64) : undefined
      if (body.source !== undefined && body.source !== null && !source) throw bad('source must be a source id')
      let go
      if (body.go !== undefined && body.go !== null) {
        if (typeof body.go !== 'object' || Array.isArray(body.go) || typeof body.go.place !== 'string') throw bad('go must name a place')
        go = body.go
      }
      return { op: body.op, id, ...(title ? { title } : {}), ...(source ? { source } : {}), ...(go ? { go } : {}) }
    }
    return { op: body.op, id }
  }
  if (MODEL_OPS.has(body.op)) {
    if (body.op === 'agree_proposal') {
      const id = body.id ?? (Number.isInteger(body.index) ? body.index : null)
      if (typeof id !== 'string' && !Number.isInteger(id)) throw bad('agree_proposal needs an id or an index')
      if (typeof body.agree !== 'boolean') throw bad('agree must be true or false')
      return { op: body.op, id: typeof id === 'string' ? id : undefined, ...(Number.isInteger(id) ? { index: id } : {}), agree: body.agree, ...(typeof body.words === 'string' ? { words: body.words } : {}) }
    }
    if (typeof body.path !== 'string' || !body.path.includes('/')) throw bad('path is not a model path')
    return {
      op: body.op, path: body.path,
      ...(body.value !== undefined ? { value: body.value } : {}),
      ...(body.expect !== undefined ? { expect: body.expect } : {}),
      ...(typeof body.words === 'string' ? { words: body.words } : {}),
      ...(typeof body.quote === 'string' ? { quote: body.quote } : {}),
      ...(typeof body.ask === 'string' ? { ask: body.ask } : {}),
    }
  }
  // Plan 032 S4: the person says why a stopped or doubt gate is not right. hj runs the override as the owner.
  // Plan 033 S4: check_dispute also takes a non-gate failed check (a check name, no gate).
  if (body.op === 'contest_gate' || body.op === 'check_dispute') {
    if (typeof body.app_id !== 'string' || !ROLE_ID.test(body.app_id)) throw bad('app_id is not a role id')
    if (typeof body.words !== 'string' || !body.words.trim()) throw bad('words is not empty')
    const words = body.words.trim()
    if (words.length > WORDS_MAX) throw bad(`words is at most ${WORDS_MAX} characters`)
    if (body.gate !== undefined || body.op === 'contest_gate') {
      if (typeof body.gate !== 'string' || !GATE_NAME.test(body.gate)) throw bad('gate is a gate name (a lower-case word)')
      return { op: body.op, app_id: body.app_id, gate: body.gate, words }
    }
    if (typeof body.check !== 'string' || !GATE_NAME.test(body.check)) throw bad('check is a check name (a lower-case word)')
    return { op: body.op, app_id: body.app_id, check: body.check, words }
  }
  // Plan 033 S5: track and permission ops name no role. A track op takes an id and, for a proposal, a name, aim,
  // branches, profile and why; a permission op takes a row id and always/ask/never.
  if (TRACK_OPS.has(body.op)) {
    if (typeof body.id !== 'string' || !TRACK_ID.test(body.id)) throw bad('id is not a track id')
    const aim = body.aim === undefined ? undefined : String(body.aim)
    if (aim !== undefined && !TRACK_AIMS.includes(aim)) throw bad(`aim must be one of ${TRACK_AIMS.join(', ')}`)
    if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80)) throw bad('name is a track name of at most 80 characters')
    if (body.branches !== undefined && (!Array.isArray(body.branches) || body.branches.length > 12 || body.branches.some((b) => typeof b !== 'string' || !b.trim() || b.length > 80))) throw bad('branches is a list of up to 12 names')
    if (body.profile !== undefined && body.profile !== null && (typeof body.profile !== 'string' || !GATE_NAME.test(body.profile))) throw bad('profile is a profile id')
    if (body.why !== undefined && body.why !== null && (typeof body.why !== 'string' || body.why.length > 600)) throw bad('why is at most 600 characters')
    return {
      op: body.op, id: body.id,
      ...(body.name !== undefined ? { name: body.name.trim() } : {}),
      ...(aim !== undefined ? { aim } : {}),
      ...(body.branches !== undefined ? { branches: body.branches.map((b) => b.trim()) } : {}),
      ...(body.profile !== undefined ? { profile: body.profile } : {}),
      ...(body.why !== undefined ? { why: body.why } : {}),
    }
  }
  if (body.op === 'permission_set') {
    if (typeof body.id !== 'string' || !PERMISSION_ROWS.some((r) => r.id === body.id)) throw bad('id is not one of the permission rows')
    if (!['always', 'ask', 'never'].includes(body.value)) throw bad('value must be always, ask or never')
    if (body.id === 'submit') throw bad('Send an application is locked to Only when I name it; it never moves')
    return { op: body.op, id: body.id, value: body.value }
  }
  // Network (2026-12-15): the person ops name a contact, not a role, so people with no job can be acted on too.
  if (PERSON_OPS.has(body.op)) {
    const contact_id = cleanRecordId(body.contact_id)
    if (!contact_id) throw bad('contact_id is a non-empty id of at most 240 characters, with no control characters or angle brackets')
    return { op: body.op, contact_id }
  }
  // Plan 033 S6: building today's morning names no role. Plan 033 check-new-jobs: so does starting the new checks.
  if (body.op === 'morning_build' || body.op === 'checks_start') return { op: body.op }
  // Plan 033 UI-3: saving a base CV from the Documents editor. The name is a base CV name; expect is the sha256 of the
  // version opened; the text is capped so it fits one argument to hj op run.
  if (body.op === 'cv_save') {
    if (typeof body.name !== 'string' || !/^[a-z0-9-]+$/.test(body.name)) throw bad('name is not a base CV name')
    if (typeof body.text !== 'string' || !body.text.trim()) throw bad('text is required')
    if (Buffer.byteLength(body.text, 'utf8') > 100 * 1024) throw bad('the CV text is over 100 KB')
    if (typeof body.expect !== 'string' || !/^[0-9a-f]{64}$/.test(body.expect)) throw bad('expect is the sha256 of the version you opened')
    return { op: 'cv_save', name: body.name, text: body.text, expect: body.expect }
  }
  if (typeof body?.app_id !== 'string' || !ROLE_ID.test(body.app_id)) throw bad('app_id is not a role id')
  if (body.by_date !== undefined && (typeof body.by_date !== 'string' || !OP_DATE.test(body.by_date))) throw bad('by_date must be YYYY-MM-DD')
  let contact_id
  if (body.contact_id !== undefined) {
    contact_id = cleanRecordId(body.contact_id)
    if (!contact_id) throw bad('contact_id is a non-empty id of at most 240 characters, with no control characters or angle brackets')
  }
  if (body.reason !== undefined && body.reason !== null && (typeof body.reason !== 'string' || body.reason.length > 600)) throw bad('reason is at most 600 characters')
  if (body.paper !== undefined && (body.op !== 'prep_discard' || !['cover.md', 'outreach.md'].includes(body.paper))) throw bad('paper is not one that can be discarded on its own')
  return { op: body.op, app_id: body.app_id, ...(body.paper ? { paper: body.paper } : {}), ...(body.by_date ? { by_date: body.by_date } : {}), ...(contact_id ? { contact_id } : {}), ...(typeof body.reason === 'string' && body.reason.trim() ? { reason: body.reason.trim() } : {}) }
}

/** The hj arguments for an op: plan (read-only) or run (as the app, the owner's caller). */
export function opArgs(kind, opBody) {
  const { op, app_id, by_date, contact_id, path, value, expect, words, quote, ask, id, ids, index, agree, key, gate, check, name, text, aim, branches, profile, why, title, source, go, tool, group, reason, paper } = opBody
  const base = ['op', kind, op, '--json']
  if (title) base.splice(base.length - 1, 0, '--title', title)
  if (source) base.splice(base.length - 1, 0, '--source', source)
  if (go && typeof go === 'object') base.splice(base.length - 1, 0, '--go-json', JSON.stringify(go))
  if (app_id) base.splice(3, 0, '--app', app_id)
  if (path) base.splice(3, 0, '--path', path)
  if (key) base.splice(3, 0, '--key', key)
  if (value !== undefined) base.splice(base.length - 1, 0, typeof value === 'string' ? '--value' : '--value-json', typeof value === 'string' ? value : JSON.stringify(value))
  if (expect !== undefined) base.splice(base.length - 1, 0, typeof expect === 'string' ? '--expect' : '--expect-json', typeof expect === 'string' ? expect : JSON.stringify(expect))
  if (typeof text === 'string') base.splice(base.length - 1, 0, '--text', text)
  if (gate) base.splice(base.length - 1, 0, '--gate', gate)
  if (check) base.splice(base.length - 1, 0, '--check', check)
  if (name) base.splice(base.length - 1, 0, '--name', name)
  if (tool) base.splice(base.length - 1, 0, '--tool', tool)
  if (group) base.splice(base.length - 1, 0, '--group', group)
  if (aim) base.splice(base.length - 1, 0, '--aim', aim)
  if (Array.isArray(branches)) base.splice(base.length - 1, 0, '--branches-json', JSON.stringify(branches))
  if (profile) base.splice(base.length - 1, 0, '--profile', profile)
  if (why) base.splice(base.length - 1, 0, '--why', why)
  if (reason) base.splice(base.length - 1, 0, '--reason', reason)
  if (paper) base.splice(base.length - 1, 0, '--paper', paper)
  if (words) base.splice(base.length - 1, 0, '--words', words)
  if (quote) base.splice(base.length - 1, 0, '--quote', quote)
  if (ask) base.splice(base.length - 1, 0, '--ask', ask)
  if (id) base.splice(base.length - 1, 0, '--id', id)
  if (contact_id) base.splice(base.length - 1, 0, '--contact-id', contact_id)
  // JSON keeps ids that hold a comma (a handoff question can); `--ids` stays for the CLI's own comma-joined form.
  if (Array.isArray(ids) && ids.length) base.splice(base.length - 1, 0, '--ids-json', JSON.stringify(ids))
  if (Number.isInteger(index)) base.splice(base.length - 1, 0, '--index', String(index))
  if (typeof agree === 'boolean') base.splice(base.length - 1, 0, '--agree', agree ? 'yes' : 'no')
  if (kind === 'plan') return base
  return [...base, '--by', OP_CALLER.by, '--model', OP_CALLER.model, '--client', OP_CALLER.client, ...(by_date ? ['--by-date', by_date] : [])]
}

/** Run hj from the root and parse its JSON; a refusal comes back as an error carrying hj's own words. */
export async function runHj(args, { root, code = root, exec = promisify(execFile), timeout = TIMEOUT_MS } = {}) {
  if (!root) throw new Error('hj-data: config.root (the person folder) is not set')
  try {
    const { stdout } = await exec(process.execPath, [hjBin(code), ...args], { cwd: root, timeout, maxBuffer: MAX_BUFFER })
    return JSON.parse(stdout)
  } catch (error) {
    const said = String(error?.stderr ?? '').trim().split('\n').filter(Boolean).at(-1)
    throw Object.assign(new Error(said || String(error?.message ?? error)), { status: said ? 422 : 500 })
  }
}

/**
 * POST /haxjobs/op, a Node handler: run an operation, or stop a task the app started. `hj(args, { timeout })` is the
 * subprocess runner; `mail_connect` gets the longer sign-in timeout, every other op the short one.
 */
/** Attach the host's session-event listener for the check queue and finished manual Check it tasks. Testable alone. */
export function attachCheckEvents(ctx, { root, checkRunner, started, routeJobAfterCheck, outcomeOf = checkOutcomeOf, log = (message, error) => console.warn(message, error?.message ?? error ?? '') }) {
  const off = typeof ctx?.on === 'function' ? ctx.on('session/event', (session, event) => {
    if (event?.type !== 'turn/end') return
    if (checkRunner?.live?.size) {
      const kickLater = () => { checkRunner.kick().catch((error) => log('hj-data: the check queue could not finish a check', error)) }
      const timer = setTimeout(kickLater, 0)
      timer?.unref?.()
    }
    const sid = session?.id ?? session?.sessionId ?? event?.sessionId ?? null
    const info = sid && started instanceof Map ? started.get(sid) : null
    // Plan 045 P1-3: a prepare/apply task's job claim is released when its turn ends, as well as on owner stop or expiry.
    if (info?.claim) {
      started.delete(sid)
      try { releaseJobClaim(root, info.claim.app_id ?? info.app_id, { holder: info.claim.holder }) } catch (error) { log('hj-data: could not release the job claim at turn end', error) }
      // A person's Stop: the job is not being prepared any more, so no page may go on saying that it is.
      if (event?.data?.reason?.kind === 'aborted') {
        const id = info.claim.app_id ?? info.app_id
        try { if (['preparing', 'applying'].includes(readJobRecord(root, id)?.state)) updateJobRecord(root, id, { state: 'routed', next: 'Stopped by the person; carry on only when they ask' }, { by: 'owner', model: 'haxjobs-app' }) } catch (error) { log('hj-data: could not note that the work was stopped', error) }
      }
    }
    if (info && info.op === 'check_role' && info.app_id) {
      started.delete(sid)
      try {
        const outcome = outcomeOf(root, info.app_id)
        if (outcome) Promise.resolve(routeJobAfterCheck({ appId: info.app_id, verdict: outcome.verdict })).catch((error) => log('hj-data: after-check routing failed', error))
      } catch (error) { log('hj-data: could not read a finished manual check', error) }
    }
  }) : null
  try { checkRunner?.start?.() } catch (error) { log('hj-data: the check queue did not start', error) }
  return () => { try { off?.() } catch { /* listener already gone */ } try { checkRunner?.dispose?.() } catch { /* already disposed */ } }
}

export function makeOp({ port, hj, create, agents, started = new Map(), trackPreset = null, trackBrief = null, wayBrief = null, checkRunner = null, root = null }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let parsed
    try { parsed = parseOp(JSON.parse(await readBody(req, 512 * 1024))) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    parsed.op = canonicalOp(parsed.op)
    if (parsed.stop) {
      const info = started.get(parsed.stop)
      const agent = agents?.get?.(parsed.stop)
      if (!agent || !info) return sendNode(res, 404, { ok: false, error: 'that task is not one the app started, or it has ended' })
      try { agent.cancel({ kind: 'user' }) } catch (error) { return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 300) }) }
      if (info.claim && root) { try { releaseJobClaim(root, info.claim.app_id, { holder: info.claim.holder }) } catch (error) { console.warn('hj-data: could not release the job claim after stop', error?.message ?? error) } }
      return sendNode(res, 200, { ok: true, stopped: parsed.stop, ...(info.claim ? { jobClaimReleased: true } : {}) })
    }
    const timeout = opTimeoutMs(parsed.op)
    let plan
    try { plan = await hj(opArgs('plan', parsed), { timeout }) } catch (error) { return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) }) }
    if (plan.kind === 'instant') {
      try {
        const done = await hj(opArgs('run', parsed), { timeout })
        // Plan 029 C3: an operation that refused says so and keeps what it knows (the value changed under the page, or
        // the model is busy), instead of reporting success for a write that did not happen.
        if (done.ok === false) return sendNode(res, 409, { ok: false, error: done.error, changed: done.changed === true, current: done.current, busy: done.busy === true, ...(done.lint !== undefined ? { lint: done.lint } : {}) })
        const extra = {}
        // Plan 037: the old "I sent it starts a people way-in" is retired. A manual send still records the job, routes
        // its ledger/strategy path and marks it awaiting acknowledgement; Apply for me is the normal sent path.
        if (parsed.op === 'job_sent' && done.app_id) {
          try {
            const route = await hj(['job', 'route', done.app_id, '--json'])
            try { await hj(['job', 'update', done.app_id, '--state', 'awaiting_ack', '--next', 'Read the acknowledgement and track the reply', '--json']) } catch (error) { console.warn('hj-data: could not update the manually sent job', error?.message ?? error) }
            extra.jobRoute = { track: route?.track ?? null, agent: route?.job?.agent ?? 'hax', strategy_id: route?.job?.strategy_id ?? null, path: Boolean(route?.job?.path_id) }
          } catch (error) { console.warn('hj-data: could not route the manually sent job', error?.message ?? error) }
        }
        // Plan 033 S5: agreeing to a track (or bringing one back) starts a track agent session in the app's workspace.
        // The session runs the Hax preset today, titled "<track> agent"; the track records hax-track-<id>.
        if ((parsed.op === 'track_agree' || parsed.op === 'track_reopen') && done.track && done.track.state === 'active' && create) {
          try {
            let presetId = null
            if (typeof trackPreset === 'function') { try { presetId = await trackPreset(done.track) } catch (error) { console.warn('hj-data: could not prepare the track preset', error?.message ?? error) } }
            const made = await create({ title: `${done.track.name} agent`, ...(presetId ? { agentPreset: presetId } : {}) })
            const brief = typeof trackBrief === 'function' ? await trackBrief(done.track) : trackAgentBrief(done.track)
            made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: brief }], source: { kind: 'user' } })
            started.set(made.sessionId, { op: parsed.op, track: done.track.id, at: Date.now() })
            extra.trackSessionId = made.sessionId
            if (presetId) extra.trackAgentPreset = presetId
          } catch (error) { console.warn('hj-data: could not start the track agent', error?.message ?? error) }
        }
        // Plan 037: agreeing, reopening or removing a track reroutes existing jobs/paths to the active tracks.
        if ((parsed.op === 'track_agree' || parsed.op === 'track_reopen' || parsed.op === 'track_remove') && done.track && done.track.state === 'active' || parsed.op === 'track_remove') {
          try {
            const reroute = await hj(['job', 'route', '--all', '--json'])
            extra.jobsRerouted = { routed: reroute?.routed ?? 0, total: reroute?.total ?? 0 }
          } catch (error) { console.warn('hj-data: could not reroute jobs after the track change', error?.message ?? error) }
        }
        if (parsed.op === 'track_remove' && done.track?.id) {
          let stopped = 0
          for (const [sid, info] of [...started.entries()]) {
            if (info?.track !== done.track.id) continue
            try { agents?.get?.(sid)?.cancel?.({ kind: 'user' }); stopped += 1 } catch (error) { console.warn('hj-data: could not stop the track agent', error?.message ?? error) }
            started.delete(sid)
          }
          extra.trackAgentsStopped = stopped
        }
        // Plan 033 check-new-jobs: the For you need's button queues the waiting finds; the host starts them next.
        if (parsed.op === 'checks_start') {
          if (checkRunner && typeof checkRunner.kick === 'function') {
            try { await checkRunner.kick() } catch (error) { console.warn('hj-data: could not start the queued checks', error?.message ?? error) }
          }
          extra.checks = done
        }
        return sendNode(res, 200, { ok: true, kind: 'instant', op: parsed.op, app_id: parsed.app_id, said: done.said, undo: done.undo ?? null, ...(done.track ? { track: done.track } : {}), ...(done.agent ? { agent: done.agent } : {}), ...(done.proposal ? { proposal: done.proposal } : {}), ...(done.name ? { name: done.name } : {}), ...(done.sha256 ? { sha256: done.sha256 } : {}), ...(done.previous_sha256 ? { previous_sha256: done.previous_sha256 } : {}), ...(done.bytes !== undefined ? { bytes: done.bytes } : {}), ...(done.lint !== undefined ? { lint: done.lint } : {}), ...(done.unchanged ? { unchanged: true } : {}), ...extra })
      } catch (error) { return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (plan.kind !== 'task' || !plan.prompt) return sendNode(res, 500, { ok: false, error: `hj gave no brief for ${parsed.op}` })
    if (!create) return sendNode(res, 409, { ok: false, error: 'this profile cannot start Hax in the background' })
    // Plan 034: way_start runs the track agent of the job's track (or Hax when no active track fits) on the way-in.
    // Plan 037: job_get_ready and job_apply route the job first (ledger + strategy path), then run the owning track
    // agent rather than Hax; Hax stays the fallback when no active track fits.
    const planWay = plan.way ?? null
    let jobRoute = null
    if ((parsed.op === 'job_get_ready' || parsed.op === 'job_apply') && parsed.app_id) {
      try {
        const routeArgs = ['job', 'route', parsed.app_id, '--json']
        const hint = plan.route_hint && typeof plan.route_hint === 'object' ? plan.route_hint : null
        if (hint) { if (hint.title) routeArgs.push('--title', hint.title); if (hint.company) routeArgs.push('--company', hint.company); if (hint.url) routeArgs.push('--url', hint.url); if (hint.profile) routeArgs.push('--profile', hint.profile); if (hint.cls) routeArgs.push('--class', hint.cls) }
        jobRoute = await hj(routeArgs)
        if (jobRoute?.track) plan.track = jobRoute.track
      } catch (error) { console.warn('hj-data: could not route the job before starting its agent', error?.message ?? error) }
    }
    // Plan 047: work on a job goes to the agent that has it, whichever button started it. Hax is refused that work.
    if (root && parsed.app_id && !plan.track && !plan.way?.track) {
      try { const owner = ownerOf(root, parsed.app_id); if (owner && owner !== 'hax' && !restingReason(root, owner)) plan.track = agentTrack(root, readTracks(root).tracks, owner) } catch (error) { console.warn('hj-data: could not read who has the job', error?.message ?? error) }
    }
    // Plan 047: a paused or removed agent starts nothing, whoever asks.
    const resting = root && ['job_get_ready', 'job_apply', 'way_start'].includes(parsed.op) ? restingReason(root, plan.track?.id ?? plan.way?.track?.id ?? 'hax') : null
    if (resting) return sendNode(res, 409, { ok: false, error: resting })
    // Plan 045 P1-3: one live prepare/apply task per job; a second is refused before any agent starts.
    let jobClaim = null
    if ((parsed.op === 'job_get_ready' || parsed.op === 'job_apply') && parsed.app_id && root) {
      try { const deps = jobDependencies(root, parsed.app_id); if (!deps.ok) return sendNode(res, 409, { ok: false, error: `job ${parsed.app_id} waits on ${deps.unmet.map((u) => `${u.id} (${u.state ?? 'missing'})`).join(', ')}; finish those first`, unmet: deps.unmet }) } catch (error) { console.warn('hj-data: could not check job dependencies', error?.message ?? error) }
      try { jobClaim = claimJob(root, parsed.app_id, { holder: `app-${randomUUID()}`, by: 'app', model: null }) } catch (error) { return sendNode(res, error?.status ?? 409, { ok: false, error: String(error?.message ?? error).slice(0, 400), busy: true, claim: error?.claim ?? null }) }
    }
    const releaseClaim = () => { if (jobClaim && root) { try { releaseJobClaim(root, parsed.app_id, { holder: jobClaim.holder }) } catch { /* expires on its own */ } } }
    // Plan 058 slice 3: a task started by the person's own button is a direct owner request for one named role or one
    // contact. The host records it and its requirement check before any agent starts. Hax cannot create this request.
    let ownerRun = null
    let ownerSubject = null
    const ownerAbilities = root ? OWNER_TASK_ABILITIES[parsed.op] : null
    if (ownerAbilities && (parsed.app_id || parsed.contact_id)) {
      ownerSubject = parsed.app_id
        ? { kind: 'job', id: parsed.app_id, name: plan.title ?? null }
        : { kind: 'contact', id: parsed.contact_id, name: null }
      let startedRun
      try {
        startedRun = startOwnerRun(root, { subject: ownerSubject, action: parsed.op, abilities: ownerAbilities, ownerWords: parsed.reason ?? parsed.words ?? null, now: new Date() })
      } catch (error) {
        releaseClaim()
        return sendNode(res, 409, { ok: false, error: `could not record the person's request: ${String(error?.message ?? error).slice(0, 400)}` })
      }
      if (!startedRun.ok) {
        releaseClaim()
        return sendNode(res, 409, { ok: false, error: `This needs something first. ${startedRun.run.outcome?.says ?? 'Its run is blocked.'}`, missing: startedRun.run.blocked_by ?? [], owner_request: { role: ownerSubject.id, action: parsed.op, run: startedRun.run.id } })
      }
      ownerRun = startedRun.run
    }
    const planTrack = plan.track ?? planWay?.track ?? null
    let planPreset = null
    if (planTrack && typeof trackPreset === 'function') {
      try { planPreset = await trackPreset(planTrack) } catch (error) { console.warn('hj-data: could not prepare the track preset', error?.message ?? error) }
    }
    const planTitle = parsed.op === 'way_start' && planWay?.track?.name ? `${planWay.track.name} agent` : (plan.title || (planTrack?.name ? `${planTrack.name} agent` : 'Hax'))
    let made
    try { made = await create({ title: planTitle, ...(planPreset ? { agentPreset: planPreset } : {}) }) } catch (error) {
      releaseClaim()
      if (ownerRun) { try { cancelOwnerRun(root, ownerRun.id, { now: new Date(), says: 'The agent could not be started.' }) } catch { /* the failed start is enough */ } }
      return sendNode(res, 500, { ok: false, error: `could not start Hax: ${String(error?.message ?? error).slice(0, 300)}` })
    }
    if (ownerRun) {
      const ownerClaim = claimOwnerRun(root, ownerRun.id, { sessionId: made.sessionId, now: new Date() })
      if (!ownerClaim.ok) {
        releaseClaim()
        try { cancelOwnerRun(root, ownerRun.id, { now: new Date(), says: ownerClaim.error ?? 'The owner request could not start.' }) } catch { /* keep the refusal */ }
        return sendNode(res, ownerClaim.blocked ? 409 : 500, { ok: false, error: String(ownerClaim.error ?? 'The person\'s request could not start.').slice(0, 400), ...(ownerClaim.run?.blocked_by?.length ? { missing: ownerClaim.run.blocked_by } : {}) })
      }
    }
    try {
      const basePrompt = parsed.op === 'way_start' && planWay && typeof wayBrief === 'function' ? await wayBrief(planWay) : plan.prompt
      const prompt = ownerRun
        ? `The person directly asked for this one ${ownerSubject.kind === 'job' ? 'role' : 'contact'} and action: ${parsed.op} on ${ownerSubject.id}${ownerSubject.name && ownerSubject.kind === 'job' ? ` (${ownerSubject.name})` : ''}. It is recorded as their request under run ${ownerRun.id}. Work on that ${ownerSubject.kind} only; anything else needs its own strategy step.\n\n${basePrompt}`
        : basePrompt
      made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: prompt }], source: { kind: 'user' } })
    } catch (error) {
      releaseClaim()
      if (ownerRun) { try { finishActiveRun(root, { now: new Date(), reason: 'error', sessionId: made.sessionId }) } catch { /* keep the refusal */ } }
      return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) })
    }
    if (jobRoute && parsed.app_id) {
      try {
        await hj(['job', 'update', parsed.app_id, '--state', parsed.op === 'job_apply' ? 'applying' : 'preparing', '--next', parsed.op === 'job_apply' ? 'Fill, read back and submit the application in the owner\'s Chrome' : 'Check, follow the strategy, draft and pack; then report ready', '--json'])
      } catch (error) { console.warn('hj-data: could not update the job ledger after starting its agent', error?.message ?? error) }
    }
    started.set(made.sessionId, { op: parsed.op, app_id: parsed.app_id, ...(planTrack ? { track: planTrack.id ?? null } : {}), ...(planWay ? { way_in: planWay.app_id } : {}), ...(jobRoute ? { job: parsed.app_id } : {}), ...(jobClaim ? { claim: { app_id: parsed.app_id, holder: jobClaim.holder } } : {}), ...(ownerRun ? { owner_run: ownerRun.id } : {}), at: Date.now() })
    return sendNode(res, 200, { ok: true, kind: 'task', op: parsed.op, app_id: parsed.app_id, sessionId: made.sessionId, title: planTitle, result: plan.result, ...(planPreset ? { wayAgentPreset: planPreset } : {}), ...(jobRoute ? { track: jobRoute.track ?? null, agent: jobRoute.agent, strategy_id: jobRoute.strategy_id ?? null } : {}), ...(ownerRun ? { owner_request: { kind: ownerSubject.kind, id: ownerSubject.id, ...(ownerSubject.kind === 'job' ? { role: ownerSubject.id } : {}), action: parsed.op, run: ownerRun.id } } : {}) })
  }
}

/** The agent options DSH's session controller gives a new chat: the saved default model, read live. */
export function agentOptionsFrom(defaults) {
  if (typeof defaults?.currentSelection !== 'function') return null
  return {
    get provider() { return defaults.currentSelection().provider },
    get model() { return defaults.currentSelection().model },
    get reasoningEffort() { return defaults.currentSelection().reasoningEffort },
  }
}

/** Node response helper for the one write route. */
function sendNode(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}

/** Read a request body up to a bound; rejects with status 413 when it is larger. */
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > max) { reject(Object.assign(new Error('the body is too large'), { status: 413 })); req.destroy?.(); return }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** A Node request's headers through the Fetch-shaped getter the guard uses. */
function headerGetter(req) {
  return { get: (name) => { const v = req.headers?.[String(name).toLowerCase()]; return Array.isArray(v) ? v[0] ?? null : v ?? null } }
}

/**
 * POST /haxjobs/answer, a Node handler: the client's answer to Hax, or the first message of the chat it starts. A
 * structured question answer ({ sessionId, callId, ... }) goes through ctx.userQuestions.answer, never an op.
 */
export function makeAnswer({ port, agents, create, userQuestions = null, projections = null, sessionProjections = null, onHome = null, resolveAgent = null, getHomeId = null }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    const length = Number(req.headers?.['content-length'] ?? 0)
    if (length > 16 * 1024) return sendNode(res, 413, { ok: false, error: 'the body is too large' })
    let raw
    try { raw = await readBody(req, 16 * 1024) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: String(error?.message ?? error) })
    }
    let body
    try { body = JSON.parse(raw) } catch { return sendNode(res, 400, { ok: false, error: 'the body must be JSON' }) }
    let parsed
    try { parsed = parseAnswer(body) } catch (error) { return sendNode(res, 400, { ok: false, error: String(error?.message ?? error) }) }
    // Plan 033: after a quiet rollover the old lead session may be cold; resume it to answer a question waiting there.
    const agentOf = async (id) => {
      const live = agents?.get?.(id)
      if (live) return live
      if (typeof resolveAgent === 'function') {
        try { return (await resolveAgent(id)) ?? undefined } catch { return undefined }
      }
      return undefined
    }
    if (parsed.callId) {
      const agent = await agentOf(parsed.sessionId)
      if (!agent) return sendNode(res, 409, { ok: false, error: 'that chat is not open, so the question cannot be answered from here' })
      const origin = agent.session?.header?.origin ?? agent.session?.origin
      if (origin === 'subagent') return sendNode(res, 409, { ok: false, error: 'that question belongs to a helper session and is answered from there' })
      const service = typeof userQuestions === 'function' ? userQuestions() : userQuestions
      if (!service || typeof service.answer !== 'function') return sendNode(res, 409, { ok: false, error: 'questions cannot be answered on this server right now' })
      const projectionOption = projections ?? sessionProjections
      const projectionRegistry = typeof projectionOption === 'function' ? projectionOption() : projectionOption
      const question = activeQuestionOf(agent.session, parsed.callId, projectionRegistry)
      if (!question) return sendNode(res, 409, { ok: false, error: 'that question is no longer waiting' })
      if (question.state === 'open') {
        return sendNode(res, 409, { ok: false, error: 'that question is still being asked in its chat; it can be answered here once it is waiting' })
      }
      if (!Array.isArray(question.questions) || question.questions.length !== 1) {
        return sendNode(res, 409, { ok: false, error: 'that run asked several questions at once; answer them in its chat' })
      }
      const answers = buildQuestionAnswers(question, parsed)
      let answered
      try { answered = await service.answer(agent, parsed.callId, { answers }) } catch (error) {
        return sendNode(res, error?.status === 422 ? 422 : 409, { ok: false, error: String(error?.message ?? error).slice(0, 500) })
      }
      if (answered === false) return sendNode(res, 409, { ok: false, error: 'that question is no longer waiting' })
      return sendNode(res, 200, { ok: true, sessionId: parsed.sessionId, callId: parsed.callId, answered: true })
    }
    let sessionId = parsed.sessionId
    let agent = sessionId ? await agentOf(sessionId) : undefined
    const existingChat = Boolean(agent && sessionId)
    if (!agent && create) {
      try {
        const made = await create()
        sessionId = made.sessionId
        agent = made.agent
      } catch (error) {
        return sendNode(res, 500, { ok: false, error: `could not start the chat: ${String(error?.message ?? error).slice(0, 300)}` })
      }
    }
    if (!agent) return sendNode(res, 409, { ok: false, error: 'that chat is not open; open it and the answer will go' })
    if (existingChat && typeof onHome === 'function') {
      const homeId = typeof getHomeId === 'function' ? getHomeId() : null
      if (!homeId || homeId === sessionId) { try { onHome(sessionId) } catch {} }
    }
    try {
      agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: parsed.text }], source: { kind: 'user' } })
    } catch (error) {
      return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) })
    }
    return sendNode(res, 200, { ok: true, sessionId })
  }
}

/** One uploaded document, checked before anything is written: a name with no folder, base64 of at most 25 MB. */
export function parseDocument(body) {
  const bad = (msg, status = 400) => {
    const e = new Error(msg)
    e.status = status
    throw e
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) bad('the body must be a JSON object')
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!name) bad('name is required')
  if (name.length > 160) bad('the name is too long')
  if (/[\\/]|[\u0000-\u001f]/.test(name) || name === '.' || name === '..') bad('the name may not hold a folder or control characters')
  const base64 = typeof body.base64 === 'string' ? body.base64.trim() : ''
  if (!base64) bad('base64 is required')
  if (!/^[A-Za-z0-9+/=]+$/.test(base64)) bad('base64 is not base64')
  const bytes = Math.floor((base64.length * 3) / 4) - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)
  if (bytes > DOCUMENT_MAX) bad(`the file is ${(bytes / 1048576).toFixed(1)} MB, over the 25 MB limit`, 413)
  const what = typeof body.what === 'string' && body.what.trim() ? body.what.trim().slice(0, 300) : null
  return { name, base64, bytes, what }
}

/** POST /haxjobs/document, a Node handler: the owner's document goes through hj document add, then its text is read. */
export function makeDocument({ port, hj }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    const max = DOCUMENT_MAX * 1.4 + 4096
    const length = Number(req.headers?.['content-length'] ?? 0)
    if (length > max) return sendNode(res, 413, { ok: false, error: 'the body is too large' })
    let parsed
    try {
      parsed = parseDocument(JSON.parse(await readBody(req, max)))
    } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!hj) return sendNode(res, 500, { ok: false, error: 'the app cannot run hj here' })
    const dir = mkdtempSync(join(tmpdir(), 'haxjobs-doc-'))
    const file = join(dir, parsed.name)
    try {
      writeFileSync(file, Buffer.from(parsed.base64, 'base64'))
      const added = await hj(['document', 'add', file, '--json', ...(parsed.what ? ['--what', parsed.what] : [])])
      let text = null
      let text_error = null
      try { text = await hj(['document', 'text', added.stored, '--json']) } catch (error) { text_error = String(error?.message ?? error).slice(0, 300) }
      return sendNode(res, 200, { ok: true, document: added, text, ...(text_error ? { text_error } : {}) })
    } catch (error) {
      return sendNode(res, error?.status === 422 ? 422 : 500, { ok: false, error: String(error?.message ?? error).slice(0, 500) })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

/** Plan 033 UI-4: one credential metadata view for the owner's screen; never a password value. */
function credentialView(entry) {
  return {
    name: entry.name,
    mask: `{{cred:${entry.name}}}`,
    hosts: [...entry.hosts],
    login: entry.login ?? null,
    made: entry.made,
    note: entry.note ?? null,
    created_at: entry.created_at,
    last_used_at: entry.last_used_at ?? null,
  }
}

const credBad = (msg, status = 400) => Object.assign(new Error(msg), { status })
const CRED_NOTE_MAX = 300
const CRED_VALUE_MAX = 1024

function credHosts(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 8) throw credBad('hosts must list one to eight sites')
  const out = []
  for (const raw of value) {
    const h = normalizeHost(raw)
    if (!h) throw credBad(`${String(raw).slice(0, 80)} is not a host name or web address`)
    if (!out.includes(h)) out.push(h)
  }
  return out
}
function credLogin(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || value.length > 200) throw credBad('login must be text of at most 200 characters')
  return value.trim() || null
}
function credNote(value) {
  if (value === null || value === undefined || value === '') return null
  if (typeof value !== 'string' || value.length > CRED_NOTE_MAX) throw credBad(`note must be at most ${CRED_NOTE_MAX} characters`)
  return value.trim() || null
}
function credValue(value, { required = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw credBad('a password is required')
    return undefined
  }
  if (typeof value !== 'string') throw credBad('the password must be text')
  if (value.length > CRED_VALUE_MAX) throw credBad(`the password is over ${CRED_VALUE_MAX} characters`)
  return value
}
function credMade(value, fallback = 'owner_set') {
  if (value === undefined || value === null) return fallback
  if (!MADE.includes(value)) throw credBad(`made must be one of ${MADE.join(', ')}`)
  return value
}
function credName(value) {
  if (!isValidName(value)) throw credBad('name must be lower-case letters, digits and hyphens, at most 64 characters')
  return value
}

/** Plain view of DSH's permission catalog for Settings: default for new chats and the configured presets. */
export function runtimeValue(pp) {
  const cat = pp?.catalog?.()
  if (!cat) throw new Error('runtime access is not available in this profile')
  const option = (o) => ({ value: o.value, name: o.name ?? o.value, description: o.description ?? '' })
  return {
    defaultPreset: cat.defaultPreset,
    options: (cat.options ?? []).map(option),
    defaultOptions: (cat.defaultOptions ?? []).map(option),
    note: 'This controls Hax\'s own tools on this computer. HaxJobs still asks before applications, declarations, sign-ins or mail leave the house.',
  }
}

/**
 * Plan 041 S2: POST /haxjobs/runtime. The owner's screen sets the default preset for new chats through DSH's own
 * settings service, which writes the permission namespace and pins later sessions. Full access is opt-in and needs
 * explicit confirmation; no current session is rewritten here. The current chat's picker lives in the composer.
 */
export function makeRuntime({ port, permissionPresets, settings } = {}) {
  const get = (value) => (typeof value === 'function' ? value() : value)
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    if (body.action !== 'set_default') return sendNode(res, 400, { ok: false, error: 'action must be set_default' })
    try {
      const pp = get(permissionPresets)
      const cat = pp?.catalog?.()
      if (!cat) throw Object.assign(new Error('runtime access is not available in this profile'), { status: 500 })
      const preset = typeof body.preset === 'string' ? body.preset : ''
      const allowed = (cat.defaultOptions ?? []).map((o) => o.value)
      if (!allowed.includes(preset)) throw Object.assign(new Error(`preset must be one of ${allowed.join(', ')}`), { status: 400 })
      if (preset === 'danger-full-access' && body.confirm_full_access !== true) {
        throw Object.assign(new Error('Full access needs your explicit confirmation'), { status: 400 })
      }
      const st = get(settings)
      if (!st || typeof st.describe !== 'function' || typeof st.update !== 'function') {
        throw Object.assign(new Error('runtime defaults are not available in this profile'), { status: 500 })
      }
      const descriptor = st.describe().find((d) => d.ns === 'permission')
      if (!descriptor) throw Object.assign(new Error('the permission settings form is not available'), { status: 500 })
      await st.update('permission', { defaultPreset: preset }, descriptor.revision)
      const next = runtimeValue(pp)
      if (next.defaultPreset !== preset) throw Object.assign(new Error('the runtime default did not change'), { status: 500 })
      return sendNode(res, 200, { ok: true, action: 'set_default', defaultPreset: preset, runtime: next })
    } catch (error) {
      return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

/**
 * Plan 041 S4: POST /haxjobs/approval. The owner's own screen is the only caller: Allow mints a single-use grant,
 * Decline records the refusal, Revoke cancels an active grant. For an email or a message the card's own buttons are Send
 * (with the person's edits), ask for a change, and read the email being answered. Hax's tools read the ledger and checks, never this route.
 */
/** Plan 043: read-only setup facts for the first-run gate. The model connection itself stays with DSH. */
export function makeSetup({ port, root = null, checkModel = null } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    const home = root ? homeFor(root) : null
    if (req.method === 'POST') {
      let body
      try { body = JSON.parse(await readBody(req, 8192)) } catch { return sendNode(res, 400, { ok: false, error: 'the body must be JSON' }) }
      if (body && body.action === 'check_model') {
        if (typeof checkModel !== 'function') return sendNode(res, 503, { ok: false, error: 'The model health check is not available in this build' })
        try {
          const health = await checkModel()
          return sendNode(res, 200, { ok: true, action: 'check_model', ...(health && typeof health === 'object' ? health : {}) })
        } catch (error) {
          return sendNode(res, 502, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
        }
      }
      if (!body || body.action !== 'create_person') return sendNode(res, 400, { ok: false, error: 'action must be create_person or check_model' })
      if (typeof body.name !== 'string' || !body.name.trim()) return sendNode(res, 400, { ok: false, error: 'A name is needed before HaxJobs can make your folder' })
      if (!home) return sendNode(res, 500, { ok: false, error: 'the app home is not available' })
      try {
        const made = initPerson(body.name, { home })
        return sendNode(res, 200, { ok: true, action: 'create_person', person: made.id, restartRequired: true })
      } catch (error) {
        return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
      }
    }
    if (req.method !== 'GET') return sendNode(res, 405, { ok: false, error: 'GET or POST only' })
    let open = null, personReady = false
    if (home) {
      try { open = JSON.parse(readFileSync(join(home, 'haxjobs.json'), 'utf8')).open ?? null } catch { open = null }
      if (open) personReady = existsSync(join(home, 'people', open, 'hax.person.json'))
    }
    return sendNode(res, 200, { ok: true, schema: 'haxjobs.setup/1', copy: Boolean(process.env.HAXJOBS_CREATOR_COPY), open, personReady })
  }
}

/** Plan 053b slice 6b: the Workshop's person-facing ask route. It sends the person's words to Hax; it never builds. */
export function makeWorkshop({ port, tell, create = null, root = null, appHome = null, now = () => new Date() } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 8192)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    if (!['ask', 'try', 'off', 'change', 'repair'].includes(body.action)) return sendNode(res, 400, { ok: false, error: 'action must be ask, try, off, change or repair' })
    if (body.action === 'try') {
      if (!root) return sendNode(res, 409, { ok: false, error: 'The Workshop has no person open.' })
      try {
        const result = workshopTry(root, body.jobId, { ...(appHome ? { appHome } : {}), now: typeof now === 'function' ? now() : new Date(now) })
        return sendNode(res, 200, { ok: true, action: 'try', result })
      } catch (error) {
        return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
      }
    }
    const sendToHax = async (text) => {
      let sent = false
      try { if (typeof tell === 'function') sent = (await tell(text)) === true } catch { sent = false }
      let sessionId = null
      if (!sent && typeof create === 'function') {
        try {
          const made = await create({ title: 'Today' })
          if (made?.agent && typeof made.agent.followup === 'function') {
            made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text }], source: { kind: 'user' } })
            sessionId = made.sessionId ?? null
            sent = true
          }
        } catch { sent = false }
      }
      return { sent, sessionId }
    }
    if (body.action === 'off') {
      if (!root) return sendNode(res, 409, { ok: false, error: 'The Workshop has no person open.' })
      try {
        const result = workshopOff(root, body.jobId, { ...(appHome ? { appHome } : {}), now: typeof now === 'function' ? now() : new Date(now) })
        return sendNode(res, 200, { ok: true, action: 'off', ...result })
      } catch (error) {
        return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
      }
    }
    if (body.action === 'change' || body.action === 'repair') {
      if (!root) return sendNode(res, 409, { ok: false, error: 'The Workshop has no person open.' })
      const raw = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
      if (raw.length > 2000) return sendNode(res, 413, { ok: false, error: 'That is longer than 2,000 characters. Keep it short.' })
      let asked
      try {
        asked = workshopAskPrompt(root, body.jobId, body.action, { ...(appHome ? { appHome } : {}), now: typeof now === 'function' ? now() : new Date(now), text: raw })
      } catch (error) {
        return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
      }
      const sent = await sendToHax(asked.prompt)
      if (!sent.sent) return sendNode(res, 409, { ok: false, error: 'Hax is not open right now. Open Hax and send it there.' })
      try { workshopRecordAsk(root, body.jobId, body.action, { ...(appHome ? { appHome } : {}), now: typeof now === 'function' ? now() : new Date(now) }) } catch (error) { console.warn('hj-data: could not record the Workshop ask', error?.message ?? error) }
      return sendNode(res, 200, { ok: true, action: body.action, sent: true, ...(sent.sessionId ? { sessionId: sent.sessionId } : {}) })
    }
    const raw = typeof body.text === 'string' ? body.text.replace(/\s+/g, ' ').trim() : ''
    if (!raw) return sendNode(res, 400, { ok: false, error: 'Write what you need Hax to look at.' })
    if (raw.length > 2000) return sendNode(res, 413, { ok: false, error: 'That is longer than 2,000 characters. Keep it short.' })
    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(raw)) return sendNode(res, 400, { ok: false, error: 'That text has a character the app cannot keep.' })
    const text = `The person wrote this in the Workshop: ${raw}`
    const sent = await sendToHax(text)
    if (!sent.sent) return sendNode(res, 409, { ok: false, error: 'Hax is not open right now. Open Hax and send it there.' })
    return sendNode(res, 200, { ok: true, action: 'ask', sent: true, ...(sent.sessionId ? { sessionId: sent.sessionId } : {}) })
  }
}

export function makeApproval({ port, root, bankPath = defaultBankPath, now = () => new Date(), mailbox = mailboxFor(root), tell = null, afterExtension = null } = {}) {
  // Plan 047 S3: after a press on a card, the chat that filled the form is woken. The press stands either way.
  const carryOn = async (appId, text) => {
    if (typeof tell !== 'function') return false
    try { return (await tell(text, readSendState(root, appId).session ?? null)) === true } catch (error) { console.warn('hj-data: could not tell Hax about a card', error?.message ?? error); return false }
  }
  const jobWords = (c) => `${c.role ?? 'this job'}${c.employer ? ` at ${c.employer}` : ''} (app_id ${c.app_id})`
  const allowedWords = (request) => request.type === 'submit'
    ? `The owner said yes on the card: send the application for ${jobWords({ ...request.payload, app_id: request.app_id })}. Call site_fill now with the same app_id, answers and reason, and submit: true. The yes covers exactly the answers and files on the card and does not last: do it first. Do not press Submit yourself.`
    : `The owner said yes to the statement on the card for ${jobWords({ ...request.payload, app_id: request.app_id })}. Call site_fill again now with the same app_id and answers. Do not tick anything yourself.`
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, FILES_MAX * 1.4 + 65536)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    try {
      if (body.action === 'send') return sendNode(res, 200, { ok: true, action: 'send', data: await sendCard(root, { id: body.request_id, edit: body.edit ?? null, mailbox, now: now() }) })
      if (body.action === 'change') return sendNode(res, 200, { ok: true, action: 'change', data: askChange(root, { id: body.request_id, words: body.words, edit: body.edit ?? null, now: now() }) })
      if (body.action === 'choices') return sendNode(res, 200, { ok: true, action: 'choices', data: choices(root, { id: body.request_id, now: now() }) })
      if (body.action === 'attach') return sendNode(res, 200, { ok: true, action: 'attach', data: attach(root, { id: body.request_id, path: body.path ?? null, picked: body.picked ?? null, now: now() }) })
      if (body.action === 'detach') return sendNode(res, 200, { ok: true, action: 'detach', data: detach(root, { id: body.request_id, path: body.path, now: now() }) })
      if (body.action === 'file') return sendNode(res, 200, { ok: true, action: 'file', data: readCardFile(root, { id: body.request_id, file: body.file, now: now() }) })
      if (body.action === 'original') return sendNode(res, 200, { ok: true, action: 'original', data: await original(root, { id: body.request_id, mailbox, now: now() }) })
      if (body.action === 'decide') {
        // Plan 041 S4 follow-up: one-window sign-in. Allow on a save-sign-in request carries the password the owner
        // typed or made in the card. The host saves it in the password bank, mints the grant, then records a one-time
        // result (no password) so the retried credential_request returns without opening the extension prompt.
        if (body.credential !== undefined) {
          if (body.decision !== 'allow') return sendNode(res, 400, { ok: false, error: 'a credential can only be sent with Allow' })
          const view = readApprovals(root, { now: now() })
          if (!view.valid || view.closed) return sendNode(res, 409, { ok: false, error: `the approval record cannot be trusted (${view.error || 'closed'})` })
          const req = view.requests.find((r) => r.id === body.request_id)
          // Plan 042 S7: a sign-up card collects the password on the secure card. Save it, or hold it briefly for one
          // use outside the bank. The password never enters the approval record, the response or any log.
          if (req && req.type === 'signup') {
            if (req.state !== 'pending') return sendNode(res, 409, { ok: false, error: `this sign-up request is ${req.state}` })
            const cred = body.credential && typeof body.credential === 'object' && !Array.isArray(body.credential) ? body.credential : {}
            const host = normalizeHost(req.payload.host)
            if (!host) throw credBad('the sign-up request has no valid host')
            if (isDeniedHost(host)) return sendNode(res, 403, { ok: false, error: `HaxJobs never signs in or signs up on ${host}; that account is the owner's own` })
            const value = credValue(cred.value, { required: true })
            const login = credLogin(cred.login ?? req.payload.login ?? null)
            const made = credMade(cred.generated ? 'generated' : 'owner_set')
            const save = cred.save !== false
            const file = typeof bankPath === 'function' ? bankPath() : bankPath
            // Replacing a saved login by signing up with a new username: one existing entry on the exact host is updated;
            // two entries on one host are ambiguous and refused. Otherwise sign-up uses its own signup-<host> name.
            let existing = []
            try { const bank = readCredBank(file); existing = Object.values(bank.entries ?? {}).filter((e) => Array.isArray(e.hosts) && e.hosts.some((h) => normalizeHost(h) === host)) } catch { existing = [] }
            if (existing.length > 1) throw credBad('more than one saved login covers this site, so the sign-up cannot choose which one to replace; remove the extra saved login in Settings first')
            const name = existing[0]?.name ?? credName(('signup-' + host.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 48))
            // Decide first so a refused or expired card never writes a password or a pending value.
            const out = decideApproval(root, { id: body.request_id, decision: 'allow', by: 'owner', now: now() })
            if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
            if (save) updateBank(file, (bank, at) => { setCredential(bank, { name, hosts: [host], login, value, made, now: at }); return { changed: true } }, { now: now() })
            else putPendingSignup(root, { request_id: req.id, name, host, login, value, now: now() })
            if (save) { try { recordCredentialResult(root, { id: out.request.id, name, host, login, status: made === 'generated' ? 'generated' : 'set', approval_id: req.id, now: now() }) } catch { /* best effort */ } }
            return sendNode(res, 200, { ok: true, action: 'decide', decision: out.decision, request: out.request, grant: out.grant, credential: { name, host, mask: maskOf(name), login: login ? maskLogin(login) : null, status: save ? (made === 'generated' ? 'generated' : 'set') : 'use_once', saved: save, use_once: !save } })
          }
          // Plan 042 S7: a reset card collects its own new password, separately from sign-in. The same save or use-once
          // rule applies, and the decision is made before any write.
          if (req && req.type === 'reset') {
            if (req.state !== 'pending') return sendNode(res, 409, { ok: false, error: `this reset request is ${req.state}` })
            const cred = body.credential && typeof body.credential === 'object' && !Array.isArray(body.credential) ? body.credential : {}
            const host = normalizeHost(req.payload.host)
            if (!host) throw credBad('the reset request has no valid host')
            if (isDeniedHost(host)) return sendNode(res, 403, { ok: false, error: `HaxJobs never signs in or signs up on ${host}; that account is the owner's own` })
            const value = credValue(cred.value, { required: true })
            const login = credLogin(cred.login ?? req.payload.login ?? null)
            const made = credMade(cred.generated ? 'generated' : 'owner_set')
            const save = cred.save !== false
            const file = typeof bankPath === 'function' ? bankPath() : bankPath
            let existing = []
            try { const bank = readCredBank(file); existing = Object.values(bank.entries ?? {}).filter((e) => Array.isArray(e.hosts) && e.hosts.some((h) => normalizeHost(h) === host)) } catch { existing = [] }
            if (existing.length > 1) throw credBad('more than one saved login covers this site, so the reset cannot choose one; remove the extra saved login in Settings first')
            const name = existing[0]?.name ?? credName(('reset-' + host.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')).slice(0, 48))
            const out = decideApproval(root, { id: body.request_id, decision: 'allow', by: 'owner', now: now() })
            if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
            if (save) updateBank(file, (bank, at) => { setCredential(bank, { name, hosts: [host], login, value, made, now: at }); return { changed: true } }, { now: now() })
            else putPendingSignup(root, { request_id: req.id, name, host, login, value, now: now() })
            if (save) { try { recordCredentialResult(root, { id: out.request.id, name, host, login, status: made === 'generated' ? 'generated' : 'set', approval_id: req.id, now: now() }) } catch { /* best effort */ } }
            return sendNode(res, 200, { ok: true, action: 'decide', decision: out.decision, request: out.request, grant: out.grant, credential: { name, host, mask: maskOf(name), login: login ? maskLogin(login) : null, status: save ? (made === 'generated' ? 'generated' : 'set') : 'use_once', saved: save, use_once: !save } })
          }

          if (!req || req.type !== 'sign_in' || req.payload?.save_credential !== true) return sendNode(res, 400, { ok: false, error: 'this approval does not take a password' })
          if (req.state !== 'pending') return sendNode(res, 409, { ok: false, error: `this sign-in request is ${req.state}` })
          const cred = body.credential && typeof body.credential === 'object' && !Array.isArray(body.credential) ? body.credential : {}
          const name = credName(req.payload.credential)
          const host = normalizeHost(req.payload.host)
          if (!host) throw credBad('the sign-in request has no valid host')
          if (isDeniedHost(host)) return sendNode(res, 403, { ok: false, error: `HaxJobs never signs in or signs up on ${host}; that account is the owner's own` })
          const value = credValue(cred.value, { required: true })
          const login = credLogin(cred.login ?? req.payload.login ?? null)
          const made = credMade(cred.generated ? 'generated' : 'owner_set')
          const file = typeof bankPath === 'function' ? bankPath() : bankPath
          const saveCred = cred.save !== false
          const out = decideApproval(root, { id: body.request_id, decision: 'allow', by: 'owner', now: now() })
          if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
          if (saveCred) updateBank(file, (bank, at) => {
            setCredential(bank, { name, hosts: [host], login, value, made, now: at })
            return { changed: true }
          }, { now: now() })
          else putPendingSignup(root, { request_id: req.id, name, host, login, value, now: now() })
          let recorded = true
          if (saveCred) { try { recordCredentialResult(root, { id: out.request.id, name, host, login, status: made === 'generated' ? 'generated' : 'set', approval_id: req.id, now: now() }) } catch { recorded = false } }
          return sendNode(res, 200, { ok: true, action: 'decide', decision: out.decision, request: out.request, grant: out.grant, credential: { name, host, mask: maskOf(name), login: login ? maskLogin(login) : null, status: saveCred ? (made === 'generated' ? 'generated' : 'set') : 'use_once', saved: saveCred, use_once: !saveCred, recorded } })
        }
        if (body.decision === 'allow') {
          const pendingReq = readApprovals(root, { now: now() }).requests.find((r) => r.id === body.request_id)
          if (pendingReq && (pendingReq.type === 'signup' || pendingReq.type === 'reset')) return sendNode(res, 400, { ok: false, error: `this ${pendingReq.type} card needs its password on the card` })
          if (pendingReq?.type === 'send') return sendNode(res, 400, { ok: false, error: 'an email or a message goes with its own Send button' })
          // Plan 053b slice 3: the person's yes to a rule Creator Hax built. The host mints the grant, activates the job,
          // spends the grant and puts the rule in force; Hax never receives the grant or writes the rule itself.
          if (pendingReq?.type === 'standing_rule' && pendingReq.payload?.creator_job) {
            const job = pendingReq.payload.creator_job
            let openPerson = null
            try { openPerson = rootPaths(root).person.id } catch { openPerson = null }
            if (!openPerson || job.person !== openPerson) return sendNode(res, 409, { ok: false, error: 'this extension card belongs to another person' })
            let out
            try { out = decideApproval(root, { id: pendingReq.id, decision: 'allow', by: 'owner', now: now() }) } catch (error) { return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) }) }
            if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
            try {
              const applied = creatorActivateRule(root, job.person, { jobId: job.job, approval: pendingReq.payload, grantId: out.grant.grant_id, now: now() })
              try { if (typeof afterExtension === 'function') await afterExtension(applied) } catch (error) { console.warn('hj-data: could not refresh presets after an extension', error?.message ?? error) }
              return sendNode(res, 200, { ok: true, action: 'decide', decision: 'allow', request: out.request, ...applied })
            } catch (error) {
              return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
            }
          }
          // Plan 047: a setting Hax asked to loosen. The yes is the person's own, so the app makes the change here and
          // spends the approval with it; Hax is never handed one.
          if (pendingReq?.type === 'standing_rule' && pendingReq.payload?.setting !== undefined) {
            let patch
            try { patch = settingFromCard(root, pendingReq); saveSetting(root, patch, { now: now(), dryRun: true }) } catch (error) { return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) }) }
            const out = decideApproval(root, { id: pendingReq.id, decision: 'allow', by: 'owner', now: now() })
            if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
            consumeGrant(root, { grant_id: out.grant.grant_id, type: pendingReq.type, payload: pendingReq.payload, now: now() })
            const settings = saveSetting(root, patch, { now: now() })
            return sendNode(res, 200, { ok: true, action: 'decide', decision: 'allow', request: out.request, settings })
          }
        }
        const out = decideApproval(root, { id: body.request_id, decision: body.decision, by: 'owner', ...(body.reason ? { reason: body.reason } : {}), now: now() })
        if (out.ok && out.request?.type === 'send') clearCopies(root, { now: now() })
        if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
        if (out.ok && (out.decision === 'decline' || out.decision === 'declined') && out.request?.type === 'standing_rule' && out.request.payload?.creator_job) {
          const job = out.request.payload.creator_job
          try { creatorDeclineRule(root, job.person, { jobId: job.job, reason: body.reason ?? 'No, not now', now: now() }) } catch (error) {
            return sendNode(res, 409, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
          }
        }
        const resumes = out.decision === 'allow' && (out.request.type === 'submit' || out.request.type === 'declaration') && out.request.app_id
        const told = resumes ? await carryOn(out.request.app_id, allowedWords(out.request)) : undefined
        // The card must not say Hax is sending when nothing told it to.
        if (told === false) noteSend(root, out.request.app_id, { untold: out.request.id })
        return sendNode(res, 200, { ok: true, action: 'decide', decision: out.decision, request: out.request, ...(out.grant ? { grant: out.grant } : {}), ...(out.declined ? { declined: out.declined } : {}), ...(resumes ? { told } : {}) })
      }
      // Plan 047 S3: Ask me again only asks Hax to check the form; the new card is Hax's ordinary one. The app never
      // makes a card itself, and nothing old is extended or reused.
      if (body.action === 'ask_again') {
        const card = sendCards(root, { now: now() }).find((c) => c.request_id === body.request_id)
        if (!card || !['ran_out', 'yes_ran_out', 'not_sent'].includes(card.state)) return sendNode(res, 409, { ok: false, error: 'there is nothing to ask again for this card' })
        const how = card.type === 'submit' ? 'with the same app_id, answers and reason, and submit: true' : 'again with the same app_id and answers'
        const told = await carryOn(card.app_id, `The owner pressed Ask me again on the card for ${jobWords(card)}. Check the form is still filled: call site_fill ${how}. That raises a new card; nothing is sent until they say yes to it.`)
        return sendNode(res, 200, { ok: true, action: 'ask_again', told })
      }
      // Plan 047 S3: Change, Put away and opening a file decide nothing: no approval is made, ended or used.
      if (body.action === 'change_answer') {
        const card = withSheets(root, readApprovals(root, { now: now() })).pending.find((r) => r.id === body.request_id)
        const words = String(body.words ?? '').trim().slice(0, 2000)
        const listed = card?.sheet?.answers.some((a) => a.label === body.label)
        if (!listed || !words) return sendNode(res, 409, { ok: false, error: card ? 'say which answer and what it should say' : 'this card is no longer waiting' })
        const told = await carryOn(card.app_id, `On the send card for ${jobWords({ ...card.payload, app_id: card.app_id })}, the owner wants the answer to ${JSON.stringify(body.label)} changed. Their words: ${JSON.stringify(words)}. Fill the form again with site_fill, the same app_id and submit: true, so a new card is raised. Nothing is sent until they say yes to it.`)
        return sendNode(res, 200, { ok: true, action: 'change_answer', told })
      }
      if (body.action === 'put_away') {
        const card = sendCards(root, { now: now() }).find((c) => c.request_id === body.request_id)
        if (!card || card.state === 'sending') return sendNode(res, 409, { ok: false, error: 'this card cannot be put away' })
        noteSend(root, card.app_id, { hidden: [...(readSendState(root, card.app_id).hidden ?? []), card.request_id].slice(-20) })
        return sendNode(res, 200, { ok: true, action: 'put_away' })
      }
      if (body.action === 'sheet_file') {
        const at = { now: now() }
        const waiting = readApprovals(root, at).pending.find((r) => r.id === body.request_id)
        const card = waiting ? { app_id: waiting.app_id, hash: waiting.payload?.answers_hash } : sendCards(root, at).find((c) => c.request_id === body.request_id)
        if (!card) return sendNode(res, 409, { ok: false, error: 'this card is gone' })
        try { return sendNode(res, 200, { ok: true, action: 'sheet_file', data: sheetFile(root, card, String(body.name ?? '')) }) } catch (error) { return sendNode(res, 409, { ok: false, error: String(error?.message ?? error) }) }
      }
      if (body.action === 'arrived') {
        const card = sendCards(root, { now: now() }).find((c) => c.request_id === body.request_id)
        if (card?.state === 'press_yourself') {
          noteSend(root, card.app_id, { press: { ...readSendState(root, card.app_id).press, done: now().toISOString() } })
          const told = await carryOn(card.app_id, `The owner says they pressed Submit themselves and sent the application for ${jobWords(card)}. Record it as submitted by the owner. Do not press Submit.`)
          return sendNode(res, 200, { ok: true, action: 'arrived', told })
        }
        if (card?.state !== 'unconfirmed') return sendNode(res, 409, { ok: false, error: 'this application is not waiting to be checked' })
        noteSend(root, card.app_id, { outcome: { request: card.request_id, state: 'sent', by: 'owner' } })
        const told = await carryOn(card.app_id, `The owner checked: the application for ${jobWords(card)} did arrive. If it is not recorded as submitted yet, record it. Do not press Submit.`)
        return sendNode(res, 200, { ok: true, action: 'arrived', told })
      }
      if (body.action === 'revoke') {
        const out = revokeGrant(root, { grant_id: body.grant_id, by: 'owner', ...(body.reason ? { reason: body.reason } : {}), now: now() })
        if (!out.ok) return sendNode(res, 409, { ok: false, error: out.reason })
        return sendNode(res, 200, { ok: true, action: 'revoke', grant: out.grant })
      }
      return sendNode(res, 400, { ok: false, error: 'that is not something a card can do' })
    } catch (error) {
      return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

/**
 * Plan 041 S6: POST /haxjobs/app. Owner actions for the person folder: create a backup snapshot, or switch the open
 * person for the next app start. Snapshots exclude mail and secrets; switching a person never restarts a running app.
 * Plan 054: use_version puts another numbered version in use and has the starter begin it at once. It waits for nobody: while
 * Hax or an agent is working it refuses.
 */
export function makeApp({ port, root, now = () => new Date(), home = null, running = () => false, env = process.env, change = useVersion, tell = (pid) => process.kill(pid, 'SIGUSR2') } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    try {
      if (body.action === 'snapshot') return sendNode(res, 200, { ok: true, action: 'snapshot', backup: createBackup(root, { now: now(), home }) })
      if (body.action === 'switch_person') {
        if (typeof body.id !== 'string' || !body.id.trim()) return sendNode(res, 400, { ok: false, error: 'id is required' })
        return sendNode(res, 200, { ok: true, action: 'switch_person', ...switchPerson(root, body.id.trim(), { home }) })
      }
      if (body.action === 'use_version') {
        const starter = Number(env.HAXJOBS_STARTER)
        if (!env.HAXJOBS_VERSION || !Number.isInteger(starter) || starter < 2) return sendNode(res, 409, { ok: false, error: 'this HaxJobs runs from its working folder, so there is no version to change' })
        if (!Number.isInteger(body.number) || body.number < 1) return sendNode(res, 400, { ok: false, error: 'number is required' })
        if (running()) return sendNode(res, 409, { ok: false, busy: true, error: 'Hax is working. Try again when it has finished' })
        const out = change(body.number, { how: body.back === true ? 'back' : 'use', knowing: body.knowing === true, appHome: home ?? env.HAXJOBS_HOME ?? null, env, now: now() })
        sendNode(res, 200, { ok: true, action: 'use_version', number: out.to })
        setTimeout(() => { try { tell(starter) } catch (error) { console.error(`hj-data: the starter was not told about version ${out.to}: ${error.message}`) } }, 300)
        return undefined
      }
      return sendNode(res, 400, { ok: false, error: 'action must be snapshot, switch_person or use_version' })
    } catch (error) {
      if (error?.code === 'records') return sendNode(res, 409, { ok: false, records: true, error: error.message })
      return sendNode(res, 400, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}


/** The saved roster with each agent's team name, bot and colour on it. */
/** What the team calls the agent that has a job, or null when Hax or nobody on the team has it. */
const calledOf = (root, agent) => { try { return lookedRoster(root).agents.find((a) => a.id === agentName(agent) && a.state !== 'removed')?.team_name ?? null } catch { return null } }
/** Waiting proposals, each suggested agent with the name, bot and colour it would get. */
const lookedProposals = (root) => {
  const out = readProposals(root, { state: 'proposed' }), team = readRoster(root).agents
  return { ...out, proposals: out.proposals.map((p) => (p.kind === 'team' || p.kind === 'add' ? { ...p, agents: withLooks([...team, ...p.agents.map((a) => ({ ...a, created_at: '9999' }))]).slice(team.length).map(({ created_at, ...a }) => a) } : p)) }
}
/** The team for its page: each agent with the kinds of job that reach it now, and every kind there is to choose. */
const teamView = (root) => {
  const roster = lookedRoster(root)
  let kinds = []; try { kinds = loadProfiles(root).profiles.map((p) => ({ id: p.id, name: p.name })) } catch { kinds = [] }
  roster.agents = roster.agents.map((a) => { const t = teamTracks(root, { keep: a.id }).find((x) => x.id === a.id); return { ...a, kinds: t?.profiles ?? a.kinds ?? [], words: t?.sector_keywords ?? a.words ?? [] } })
  return { roster, agents: roster.agents, kinds, proposals: lookedProposals(root), changes: readChangeLog(root) }
}
const lookedRoster = (root) => { const roster = readRoster(root); return { ...roster, agents: withLooks(roster.agents) } }

/**
 * Plan 042 S2: POST /haxjobs/team. The person's own actions on the agent team: accept or reject Hax's proposal
 * (whole, or one suggested agent), edit, pause or remove an agent, add a note and assign or release a job. There is
 * no way to create an agent here: only Hax suggests one. The caller is always the
 * person; a model cannot use this route. Hax's proposals come from the host/CLI side.
 */
export function makeTeam({ port, root, now = () => new Date() } = {}) {
  const view = () => teamView(root)
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 512 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    const at = now()
    try {
      const base = { by: 'person', now: at }
      let jobs = []
      if (body.action === 'accept') { if (!body.id) throw new Error('accept needs a proposal id'); jobs = teamLife.accept(root, { id: body.id, only: body.only, why: body.why, now: at }).jobs }
      else if (body.action === 'reject') { if (!body.id) throw new Error('reject needs a proposal id'); teamLife.refuse(root, { id: body.id, only: body.only, why: body.why, now: at }) }
      else if (body.action === 'edit') { if (!body.id) throw new Error('edit needs an agent id'); const a = body.agent && typeof body.agent === 'object' ? body.agent : body; jobs = teamLife.edit(root, { id: body.id, name: a.name, team_name: a.team_name, tone: a.tone, kinds: a.kinds, words: a.words, purpose: a.purpose, instructions: a.instructions, area: a.area, why: a.why ?? body.why, now: at }).jobs }
      else if (body.action === 'set_state') { if (!body.id) throw new Error('set_state needs an agent id'); jobs = teamLife.setState(root, { id: body.id, state: body.state, why: body.why, now: at }).jobs }
      else if (body.action === 'note') { if (!body.id || !body.text) throw new Error('note needs an agent id and text'); addNote(root, { id: body.id, text: body.text, who: body.who ?? 'person', why: body.why, ...base }) }
      else if (body.action === 'assign') { if (!body.id || !(body.job ?? body.app_id)) throw new Error('assign needs an agent id and a job'); giveJob(root, { id: body.id, job: body.job ?? body.app_id, why: body.why, ...base }) }
      else if (body.action === 'release') { if (!body.id || !(body.job ?? body.app_id)) throw new Error('release needs an agent id and a job'); takeBackJob(root, { id: body.id, job: body.job ?? body.app_id, why: body.why, ...base }) }
      else return sendNode(res, 400, { ok: false, error: 'action must be accept, reject, edit, set_state, note, assign or release' })
      return sendNode(res, 200, { ok: true, action: body.action, jobs, team: view() })
    } catch (error) {
      return sendNode(res, 400, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

/**
 * Plan 048 slice 7: POST /haxjobs/plan. A press on a strategy card or its page is the person's own yes, no or change; the
 * route does the work, then `tell` wakes Hax in the person's chat so it can carry on. No tool of Hax's reaches this.
 */
export function makePlan({ port, root, tell = null, now = () => new Date() } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    let out
    try { out = planAct(root, body, { now: now() }) } catch (error) { return sendNode(res, 400, { ok: false, error: String(error?.message ?? error).slice(0, 400) }) }
    // The press is saved whether or not Hax could be told: say which, never undo the person's choice over it.
    let told = null
    if (out.tell && typeof tell === 'function') { try { told = (await tell(out.tell)) === true } catch (error) { told = false; console.warn('hj-data: could not tell Hax about a press', error?.message ?? error) } }
    return sendNode(res, 200, { ok: true, told, also: out.also ?? [], ...(out.proof ? { proof: out.proof } : {}), ...(out.unkept ? { unkept: true } : {}), plan: planView(root, { now: now() }) })
  }
}

/**
 * Plan 047 S4: POST /haxjobs/you. The person changes, confirms or puts back one fact on the You page. Their own press, so
 * no tool of Hax's reaches this. Answers with the page as it now stands.
 */
export function makeYou({ port, root, now = () => new Date() } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 64 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    try {
      const out = youAct(root, body, { now: now() })
      if (!out.ok) return sendNode(res, out.busy ? 409 : 400, { ok: false, error: out.busy ? 'Hax is saving something to your record. Try again in a moment' : String(out.error).slice(0, 400), ...(out.changed ? { changed: true } : {}) })
      return sendNode(res, 200, { ok: true, path: out.path, revision: out.revision ?? null, you: youView(root, { now: now() }) })
    } catch (error) { return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) }) }
  }
}

/**
 * Plan 041 S5: POST /haxjobs/settings. The owner's screen changes how Hax runs the search: watch schedule,
 * notification budget, quiet hours, digest and email notices. Email notices update the Gmail mail_notify row too.
 */

/**
 * Plan 042 S7: owner-only allow list for saved sign-ins. One exact host at a time; the model never calls this route.
 * It only covers using a saved sign-in; sign-up, code sharing and reset keep their own cards.
 */
export function makeSigninAllow({ port, root, now = () => new Date() } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    try {
      if (body.action === 'allow') {
        const entry = allowSigninSite(root, body.host, { by: 'owner', now: now(), ...(body.note !== undefined ? { note: body.note } : {}) })
        return sendNode(res, 200, { ok: true, site: entry, sites: listSigninSites(root) })
      }
      if (body.action === 'revoke') {
        revokeSigninSite(root, body.host, { by: 'owner', now: now() })
        return sendNode(res, 200, { ok: true, sites: listSigninSites(root) })
      }
      return sendNode(res, 400, { ok: false, error: 'action must be allow or revoke' })
    } catch (error) { return sendNode(res, 400, { ok: false, error: String(error?.message ?? error).slice(0, 400) }) }
  }
}

export function makeSettings({ port, root, now = () => new Date() } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) { return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) }) }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    try {
      const settings = setUserSettings(root, body, { now: now() })
      return sendNode(res, 200, { ok: true, settings })
    } catch (error) {
      return sendNode(res, 400, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

/** Plan 055: the owner review page for a promoted DSH candidate, read from the recorded local file. */
export function makeDshReport({ port } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'GET') return sendNode(res, 405, { ok: false, error: 'GET only' })
    let version = ''
    try { version = new URL(req.url, 'http://127.0.0.1').searchParams.get('version') ?? '' } catch { version = '' }
    const report = version ? candidateReport(version) : null
    if (!report) return sendNode(res, 404, { ok: false, error: 'no review page is recorded for that candidate' })
    const escape = (text) => text.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))
    res.statusCode = 200
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.setHeader('x-content-type-options', 'nosniff')
    res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HaxJobs DSH review ${escape(version)}</title><style>body{font:15px/1.55 system-ui,sans-serif;max-width:900px;margin:32px auto;padding:0 20px;color:#1c1c1c}pre{white-space:pre-wrap;font:14px/1.55 ui-monospace,monospace}</style></head><body><pre>${escape(report.text)}</pre></body></html>`)
  }
}

/**
 * Plan 033 UI-4: POST /haxjobs/credential. The owner's screen is the only caller: reveal returns a password to that
 * screen; create, update and remove change the owner's bank under its lock. The bank path is fixed by the host (outside
 * the repo) and no value is ever logged or echoed in an error.
 */
export function makeCredential({ port, bankPath = defaultBankPath, now = () => new Date() } = {}) {
  const file = typeof bankPath === 'function' ? bankPath : () => bankPath
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 32 * 1024)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    const action = body.action
    try {
      if (action === 'import_chrome') {
        const out = importChromeLogins({ bankPath: file(), now: now() })
        return sendNode(res, 200, { ok: true, action, found: out.found, updated: out.updated, added: out.added })
      }
      if (action === 'reveal') {
        const name = credName(body.name)
        const bank = readCredBank(file())
        const entry = bank.entries[name]
        if (!entry) throw credBad(`no credential is saved as ${name}`, 404)
        return sendNode(res, 200, { ok: true, action, name, value: entry.value })
      }
      if (action === 'create') {
        const name = credName(body.name)
        const hosts = credHosts(body.hosts)
        const login = credLogin(body.login)
        const value = credValue(body.value, { required: true })
        const made = credMade(body.made)
        const note = credNote(body.note)
        const out = updateBank(file(), (bank, at) => {
          if (bank.entries[name]) throw credBad(`a credential named ${name} already exists; open it to edit it`, 409)
          const entry = setCredential(bank, { name, hosts, login, value, made, note, now: at })
          return { changed: true, entry: credentialView(entry) }
        }, { now: now() })
        return sendNode(res, 200, { ok: true, action, entry: out.entry })
      }
      if (action === 'update') {
        const name = credName(body.name)
        const hosts = body.hosts === undefined ? undefined : credHosts(body.hosts)
        const login = body.login === undefined ? undefined : credLogin(body.login)
        const note = body.note === undefined ? undefined : credNote(body.note)
        const value = credValue(body.value)
        const made = body.made === undefined ? undefined : credMade(body.made)
        const out = updateBank(file(), (bank, at) => {
          const before = bank.entries[name]
          if (!before) throw credBad(`no credential is saved as ${name}`, 404)
          const entry = setCredential(bank, {
            name,
            hosts: hosts ?? before.hosts,
            login: login === undefined ? before.login : login,
            value: value === undefined ? before.value : value,
            made: value === undefined ? before.made : (made ?? 'owner_set'),
            note: note === undefined ? before.note ?? null : note,
            now: at,
          })
          return { changed: true, entry: credentialView(entry) }
        }, { now: now() })
        return sendNode(res, 200, { ok: true, action, entry: out.entry })
      }
      if (action === 'remove') {
        const name = credName(body.name)
        const out = updateBank(file(), (bank) => {
          if (!removeCredential(bank, name)) throw credBad(`no credential is saved as ${name}`, 404)
          return { changed: true, removed: name }
        }, { now: now() })
        return sendNode(res, 200, { ok: true, action, removed: out.removed })
      }
      throw credBad('action must be reveal, create, update or remove')
    } catch (error) {
      return sendNode(res, error?.status ?? 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

/** The route's resource: GET /haxjobs/read?q=<name>. */
/**
 * What Hax's browser is doing, for the thread's browser view. It reads the hax-activity log (the same record the owner
 * reads) for the current session, so it shows the real calls, their duration and their errors. No screenshot, no second
 * driver: the extension remains the only browser.
 */
const BROWSER_WORDS = {
  new_page: 'Opened a page', navigate_page: 'Went to a page', list_pages: 'Listed the pages', select_page: 'Chose a page',
  take_snapshot: 'Read the page', take_screenshot: 'Looked at the page', click: 'Clicked', fill: 'Filled a field',
  fill_form: 'Filled the form', select_option: 'Chose an option', upload_file: 'Uploaded a file', type_text: 'Typed', press_key: 'Pressed a key',
  wait_for: 'Waited for the page', evaluate_script: 'Read the page', compose: 'Typed a message',
  handle_dialog: 'Dismissed a dialog', close_page: 'Closed a page', get_console_message: 'Read the console',
  list_console_messages: 'Read the console', drag: 'Dragged', hover: 'Hovered', get_css_styles: 'Read the styles',
}
const BROWSER_HUMAN_HOSTS = /(^|\.)(linkedin\.com|indeed\.com|glassdoor\.co\.uk|totaljobs\.com)$/i
const BROWSER_ERR = /(stopped by the owner|captcha|security check|refused|denied|not allowed|failed)/i

export function browserStatusFrom(lines, { session = null, now = Date.now(), extra = [] } = {}) {
  const rows = [...lines.map((line) => { try { return JSON.parse(line) } catch { return null } }), ...extra].filter(Boolean)
    .filter((row) => /^mcp__browser__/.test(row.tool ?? ''))
  // Plan 038 S1: site_fill calls the browser through the local control bridge, not DSH tools; its action rows are
  // merged here and ordered with the ordinary browser calls so the browser pane and Under the desk show real steps.
  rows.sort((a, b) => (Date.parse(a.ts) || 0) - (Date.parse(b.ts) || 0))
  const sessions = [...new Set(rows.map((row) => row.session).filter(Boolean))]
  const chosen = session && sessions.includes(session) ? session : sessions.at(-1)
  const mine = rows.filter((row) => !chosen || row.session === chosen)
  const actions = mine.slice(-12).map((row) => {
    const tool = String(row.tool).replace(/^mcp__browser__/, '')
    const result = String(row.result ?? '')
    const input = (() => { try { return JSON.parse(row.input ?? '{}') } catch { return {} } })()
    const url = String(input.url ?? (result.match(/https?:\/\/[^\s"']+/) ?? [])[0] ?? '')
    return { at: row.ts, tool, label: BROWSER_WORDS[tool] ?? tool.replace(/_/g, ' '), url,
      detail: String(input.url ?? '').replace(/^https?:\/\//, '').slice(0, 120), ok: row.ok !== false && !BROWSER_ERR.test(result), ms: row.ms ?? null, error: row.ok === false || BROWSER_ERR.test(result) ? result.slice(0, 200) : '' }
  })
  if (!actions.length) return { ok: true, active: false, actions: [], session: chosen ?? null }
  const last = actions.at(-1)
  const at = Date.parse(last.at) || 0
  const host = (() => { try { return new URL(actions.map((a) => a.url).filter(Boolean).at(-1) ?? '').hostname.replace(/^www\./, '') } catch { return '' } })()
  const human = BROWSER_HUMAN_HOSTS.test(host)
  const stopped = /stopped by the owner/i.test(last.error)
  const blocked = !last.ok
  const fresh = now - at < 120000
  const status = stopped ? 'stopped' : blocked ? 'blocked' : fresh ? 'working' : /compose|fill_form|upload/.test(last.tool) ? 'waiting' : 'idle'
  const pages = (() => {
    const list = [...mine].reverse().find((row) => /list_pages|new_page/.test(row.tool ?? ''))
    return (String(list?.result ?? '').match(/\b\d+:\s+(?:https?|about):/g) ?? []).length
  })()
  return { ok: true, active: true, session: chosen, status, human, host, page: { url: actions.map((a) => a.url).filter(Boolean).at(-1) ?? '', host },
    action: { label: last.label, detail: last.detail, tool: last.tool, at: last.at, ok: last.ok, ms: last.ms }, actions,
    calls: mine.length, errors: mine.filter((row) => row.ok === false || BROWSER_ERR.test(String(row.result ?? ''))).length, pages }
}

export function makeBrowserStatus({ port, root }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'GET') return sendNode(res, 405, { ok: false, error: 'GET only' })
    try {
      const session = new URL(req.url, 'http://127.0.0.1').searchParams.get('session')
      const days = [new Date(), new Date(Date.now() - 86400000)]
      let lines = []
      for (const day of days) {
        const file = join(root, 'logs', 'hax', `${day.toISOString().slice(0, 10)}.jsonl`)
        try { lines = readFileSync(file, 'utf8').split('\n').filter(Boolean); if (lines.some((l) => /mcp__browser__/.test(l))) break } catch {}
      }
      const status = browserStatusFrom(lines, { session, extra: readControlActions({ workspace: root }) })
      return sendNode(res, 200, status)
    } catch (error) {
      return sendNode(res, 200, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

// Plan 033 S6: the watch tower run. The app's own sweep runs the campaign's board check (the same script the watch
// tower's Find step runs), which writes its inbox; the host returns counts, never the role lines, so the page reads
// them from the inbox read. The scheduled slot builds the morning too at 08:00. Nothing is sent or submitted.
const dayInZone = (root, now = new Date()) => dayOf(now, zoneFor(root))

/** Run the watch's board check for this person folder. Returns counts and whether it finished. */
async function binOverdueRoles(root, now) {
  const { binOverdue } = await import('@haxsys/hj/lib/hold.mjs')
  return binOverdue(root, { by: 'agent', model: 'haxjobs-app', now })
}

/**
 * Plan 011.5 M2: read new mail during a watch run, write the sure matches and leave the rest for the owner. A mail
 * failure never fails the watch or the morning: it is reported in the summary and the rest of the run carries on.
 */
export async function runMailForWatch({ root, model = 'deepseek-flash', now = new Date(), mailRun = null } = {}) {
  try {
    const run = typeof mailRun === 'function' ? mailRun : ({ root: r, model: m, now: at }) => mailLive(r, { model: m, now: at })
    const out = await run({ root, model, now })
    const reads = Array.isArray(out?.reads) ? out.reads : []
    return {
      ok: !out?.stopped,
      accounts: reads.length,
      written: Array.isArray(out?.written) ? out.written.length : 0,
      waiting: typeof out?.waiting === 'number' ? out.waiting : null,
      to_decide: typeof out?.to_decide === 'number' ? out.to_decide : null,
      ...(out?.stopped ? { error: String(out.stopped).slice(0, 240) } : {}),
    }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error).slice(0, 240), accounts: 0, written: 0, waiting: null, to_decide: null }
  }
}

/**
 * Plan 048 slice 8: the set round, morning and evening. It reads boards only for someone who had a watch before
 * strategies; for everyone it reads the mail and clears what is overdue. `asked` is Look now: every agreed strategy's
 * boards are read too. With no boards anywhere, nothing was looked at, so the counts are null and not nought.
 */
export async function runWatchSweep({ root, code = root, timeout = 300000, now = new Date(), mailModel = 'deepseek-flash', mailRun = null, fetchText = null, asked = false } = {}) {
  const started = Date.now()
  const looks = asked ? await runStrategyLooks(root, { fetchText: typeof fetchText === 'function' ? fetchText : makeFetchText({}), now }) : []
  if (generalLook(root) === null) {
    let binned = 0
    try { binned = (await binOverdueRoles(root, now)).held.length } catch (error) { console.warn('hj-data: overdue roles were not binned', error?.message ?? error) }
    const mail = await runMailForWatch({ root, model: mailModel, now, mailRun })
    const failed = looks.length > 0 && looks.every((l) => !l.ok)
    const roles = looks.length ? readWatchInbox(root, { day: dayInZone(root, now) })?.roles ?? [] : []
    const fresh = roles.filter((r) => !/^already in the timeline/.test(String(r.note ?? ''))).length
    return { ok: !failed, source: looks.length ? 'strategies' : 'none', ...(failed ? { read_nothing: true, error: LOOK_FAILED_MESSAGE } : {}), day: dayInZone(root, now), boards: looks.length, found: looks.length ? fresh : null, matching: looks.length ? roles.length : null, binned, mail, took_ms: Date.now() - started }
  }
  // Plan 042 S6: saved recipes are the watch, with the inbox, the overdue bin and the mail read after it.
  let recipes = []
  try { recipes = readRecipes(root) } catch { recipes = [] }
  if (recipes.length) {
    try {
      const fetcher = typeof fetchText === 'function' ? fetchText : makeFetchText({})
      // Plan 048: an agreed strategy looks at its own recipes in its own time, so this look leaves them alone.
      recipes = generalRecipes(root)
      const out = await runWatch(root, { fetchText: fetcher, dryRun: false, now, recipes, by: 'hax', model: mailModel })
      if (lookFailed(out)) {
        const mail = await runMailForWatch({ root, model: mailModel, now, mailRun })
        return { ok: false, read_nothing: true, source: 'recipes', error: LOOK_FAILED_MESSAGE, exit: null, day: dayInZone(root, now), boards: recipes.length, found: 0, matching: 0, binned: 0, mail, took_ms: Date.now() - started }
      }
      writeWatchInbox(root, out.candidates, { now, run: 'scheduled' })
      const rec = readWatchInbox(root, { day: dayInZone(root, now) }) ?? readWatchInbox(root)
      const roles = rec?.roles ?? []
      const fresh = roles.filter((r) => !/^already in the timeline/.test(String(r.note ?? ''))).length
      let binned = 0
      try { binned = (await binOverdueRoles(root, now)).held.length } catch (error) { console.warn('hj-data: overdue roles were not binned', error?.message ?? error) }
      const mail = await runMailForWatch({ root, model: mailModel, now, mailRun })
      return { ok: true, source: 'recipes', recipes: recipes.length, errors: out.errors.length, day: rec?.day ?? dayInZone(root, now), boards: recipes.length, found: fresh, matching: roles.length, binned, mail, took_ms: Date.now() - started }
    } catch (error) {
      const mail = await runMailForWatch({ root, model: mailModel, now, mailRun })
      return { ok: false, source: 'recipes', error: String(error?.message ?? error).slice(0, 300), exit: null, day: dayInZone(root, now), boards: recipes.length, found: 0, matching: 0, binned: 0, mail, took_ms: Date.now() - started }
    }
  }
  // A list from before saved boards is not read any more: say so, and still do the rest.
  let binned = 0
  try { binned = (await binOverdueRoles(root, now)).held.length } catch (error) { console.warn('hj-data: overdue roles were not binned', error?.message ?? error) }
  const mail = await runMailForWatch({ root, model: mailModel, now, mailRun })
  return { ok: false, read_nothing: true, source: 'lists', error: OLD_LISTS_MESSAGE, exit: null, day: dayInZone(root, now), boards: 0, found: 0, matching: 0, binned, mail, took_ms: Date.now() - started }
}

/** POST /haxjobs/watch: run the watch now (one run at a time). Guarded like the op route. */
export function makeWatchRoute({ port, root, code = root, run = runWatchSweep, timeout = 300000, gate = { running: false }, afterLook = null, now = () => new Date() }) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
    if (gate.running) return sendNode(res, 409, { ok: false, error: 'the watch is already looking at the boards' })
    gate.running = true
    try {
      const beforeKeys = typeof afterLook === 'function' ? inboxKeys(root) : null
      const out = await run({ root, code, timeout, asked: true })
      if (!out?.ok) return sendNode(res, 502, { ok: false, error: out?.error || 'the watch did not finish', ...out })
      let checks = null
      if (typeof afterLook === 'function') {
        try { checks = await afterLook(out, { beforeKeys, now: now(), run: 'run_now' }) } catch (error) { console.warn('hj-data: planning checks after the watch failed', error?.message ?? error) }
      }
      return sendNode(res, 200, { ok: true, watch: out, ...(checks ? { checks } : {}) })
    } catch (error) {
      return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 300) })
    } finally { gate.running = false }
  }
}

/** The watch read, with whether this person has a Watchtower at all and which strategies it looks for. */
export async function watchView(root, { now = new Date(), auto = false, hours = [8, 20], on = true } = {}) {
  const state = await readWatchState(root, { now, auto, hours })
  const use = boardUse(root, { now })
  const next = on ? [use.general ? state.next_run : null, use.next].filter(Boolean).sort()[0] ?? null : null
  return { ...state, in_use: use.in_use, general: use.general, looks: use.looks, next_run: next, next_run_when: next ? lookWhen(next, now, zoneFor(root)) : null }
}
/** "08:00" for the next look today or tomorrow morning, else its day too: "Monday 08:00". */
function lookWhen(next, now, zone) {
  const at = new Date(next)
  const clock = new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  return at - now < 86400000 ? clock : `${new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', weekday: 'long' }).format(at)} ${clock}`
}

/** The Team screen's list: agreed strategies first, then the older library's, less any that have moved across. */
export function strategyView(root) {
  const old = readStrategies(root)
  const agreed = agreedStrategies(root)
  const moved = new Set(agreed.flatMap((s) => [s.id, s.from_old?.id]))
  const view = agreed.map((s) => ({ id: s.id, title: s.title, status: 'active', track: s.tracks[0] ?? s.goal, thesis: s.why.says, evidence: s.why.sources, steps: stepsOf(s).map((x) => ({ label: x.label, actor: x.actor })), channels: [], eligibility: s.judge.gates }))
  return { ...old, strategies: [...view, ...old.strategies.filter((s) => !moved.has(s.id))] }
}

/**
 * Plan 033 S6: the app's own watch clock. Every tick it asks whether the person's 08:00 or 20:00 slot is due and not yet
 * run (state in campaign/watch/app-schedule.json); if so it runs the sweep and, for 08:00, builds the morning. The
 * first few minutes of the hour count so a late start still runs once. Disabled unless the profile sets watchSchedule.
 */
export function startWatchScheduler({
  root, code = root, watchAuto = false, useQueue = false,
  runSweep = (args) => runWatchSweep(args), build = (r, now) => buildMorning(r, { now }),
  runBookLook = (r, id, step, options) => runStrategyLook(r, id, step, options),
  afterLook = null,
  now = () => new Date(), setTimer = setInterval, clearTimer = clearInterval, everyMs = 30000,
  gate = { running: false },
  log = (message, error) => { try { console.warn(message, error ?? '') } catch {} },
} = {}) {
  if (!watchAuto) return () => {}
  // Plan 048: one strategy's own look, when one has come due. True when it had one, so the general look waits a tick.
  const strategyLook = async (at) => {
    let wake
    try { wake = claimNextWake(root, { now: at, owner: 'app', kinds: ['strategy_look'], leaseMs: 120000 }) } catch (error) {
      if (error?.code !== 'wake_queue_busy') log('hj-data: could not claim a strategy look', error)
      return false
    }
    if (!wake) return false
    gate.running = true
    try {
      const beforeKeys = typeof afterLook === 'function' ? inboxKeys(root) : null
      const out = await runBookLook(root, wake.payload.strategy, wake.payload.step, { fetchText: makeFetchText({}), now: at, run: wake.payload.run ?? wake.id })
      completeWake(root, { id: wake.id, state: 'done', result: { ok: true, candidates: out.candidates ?? 0 }, now: at })
      if (typeof afterLook === 'function') { try { await afterLook(out, { beforeKeys, now: at, run: 'scheduled' }) } catch (error) { log('hj-data: planning checks after a strategy look failed', error) } }
    } catch (error) {
      failLook(root, wake, { error: String(error?.message ?? error).slice(0, 240), now: at })
    } finally { gate.running = false }
    return true
  }
  const tick = async () => {
    if (gate.running) return
    const at = now()
    // Follow-ups and expiring approvals wake Hax whether or not the scheduled look is on.
    if (useQueue) { try { runDueChores(root, { now: at, owner: 'app' }) } catch (error) { log('hj-data: could not do the due chores', error) } }
    // Plan 047: a look Hax asked for runs whether or not the set times are on, as the person's own Run now does.
    if (takeLook(root, { now: at })) {
      gate.running = true
      let out = null
      try {
        const beforeKeys = typeof afterLook === 'function' ? inboxKeys(root) : null
        out = await runSweep({ root, code, asked: true })
        if (out?.ok && typeof afterLook === 'function') await afterLook(out, { beforeKeys, now: at, run: 'run_now' })
      } catch (error) { log('hj-data: the look Hax asked for failed', error); out ??= { ok: false, error: String(error?.message ?? error) } } finally {
        gate.running = false
        try { lookDone(root, out, { now: now() }) } catch (error) { log('hj-data: could not note how the look went', error) }
      }
      return
    }
    const user = readUserSettings(root)
    if (!user.watch.schedule) return
    if (useQueue && await strategyLook(at)) return
    const state = readScheduleState(root)
    const hours = user.watch.hours
    const due = watchSlotDue(at, state.last_slot, hours, zoneFor(root))
    // Plan 042 S9: when useQueue is on, the app and the worker share one saved wake queue and one worker state, so a
    // slot is claimed once and a live lease keeps them from running the same look twice.
    if (useQueue) {
      let queued
      try { queued = enqueueDueWatch(root, { now: at, user }) } catch (error) { log('hj-data: could not queue the watch slot', error); return }
      if (!queued.enqueued && !queued.duplicate) return
      let wake
      try { wake = claimNextWake(root, { now: at, owner: 'app', kinds: ['schedule'], leaseMs: 120000 }) } catch (error) {
        if (error?.code === 'wake_queue_busy') return
        log('hj-data: could not claim the watch wake', error); return
      }
      if (!wake) return
      gate.running = true
      try {
        const beforeKeys = typeof afterLook === 'function' ? inboxKeys(root) : null
        const out = await runSweep({ root, code })
        if (typeof afterLook === 'function') { try { await afterLook(out, { beforeKeys, now: at, run: 'scheduled' }) } catch (error) { log('hj-data: planning checks after the scheduled watch failed', error) } }
        const slots = Array.isArray(wake.payload?.missed_due) ? wake.payload.missed_due.map(String).filter((s) => Number.isFinite(Date.parse(s))) : []
        const doneDue = slots.length ? slots.sort().at(-1) : wake.due_at
        const doneHour = due?.hour ?? (doneDue ? zoneParts(zoneFor(root), new Date(doneDue)).hour : null)
        let morning = null
        // The morning build never depends on the boards: it still happens on the first try of a look that failed.
        const failed = out?.read_nothing === true
        if (doneHour === digestHour(user) && (!failed || wake.attempts === 1)) { try { morning = await build(root, at) } catch (error) { log('hj-data: the scheduled morning build failed', error) } }
        if (failed) failLook(root, wake, { error: out.error, now: at })
        else completeWake(root, { id: wake.id, state: 'done', result: { ok: out?.ok === true, found: out?.found ?? null }, now: at })
        const ws = readWorkerState(root)
        writeWorkerState(root, { ...ws, last_due: failed ? ws.last_due : doneDue, last_at: new Date(at).toISOString().replace(/\.\d{3}Z$/, 'Z'), last_ok: out?.ok === true, last_error: out?.ok === true ? null : String(out?.error ?? '').slice(0, 240), runs: ws.runs + 1 })
        writeScheduleState(root, { ...state, last_slot: due?.slot ?? state.last_slot, last_at: due?.at ?? state.last_at, last_ok: out?.ok === true, found: out && typeof out.found === 'number' && Number.isFinite(out.found) ? out.found : null, morning_id: morning?.id ?? (due ? null : state.morning_id) })
      } catch (error) {
        log('hj-data: the scheduled watch failed', error)
        try { failWake(root, { id: wake.id, error: String(error?.message ?? error).slice(0, 240), now: at }) } catch { /* queue stays */ }
        try { writeScheduleState(root, { ...state, last_slot: due?.slot ?? state.last_slot, last_at: due?.at ?? state.last_at, last_ok: false, found: null, morning_id: null }) } catch {}
      } finally { gate.running = false }
      return
    }
    if (!due) return
    gate.running = true
    try {
      // The slot is written only after the attempt, so a crash or kill mid-run leaves it to retry; a failure marks it
      // done for the slot rather than hammering the boards. The shared gate keeps Run now and the clock apart.
      const beforeKeys = typeof afterLook === 'function' ? inboxKeys(root) : null
      const out = await runSweep({ root, code })
      if (typeof afterLook === 'function') {
        try { await afterLook(out, { beforeKeys, now: at, run: 'scheduled' }) } catch (error) { log('hj-data: planning checks after the scheduled watch failed', error) }
      }
      let morning = null
      if (due.hour === digestHour(user)) { try { morning = await build(root, at) } catch (error) { log('hj-data: the scheduled morning build failed', error) } }
      writeScheduleState(root, { ...state, last_slot: due.slot, last_at: due.at, last_ok: out?.ok === true, found: out && typeof out.found === 'number' && Number.isFinite(out.found) ? out.found : null, morning_id: morning?.id ?? null })
    } catch (error) {
      log('hj-data: the scheduled watch failed', error)
      try { writeScheduleState(root, { ...state, last_slot: due.slot, last_at: due.at, last_ok: false, found: null, morning_id: null }) } catch {}
    } finally { gate.running = false }
  }
  const timer = setTimer(() => { tick().catch((error) => log('hj-data: the scheduled watch tick failed', error)) }, everyMs)
  timer?.unref?.()
  tick().catch((error) => log('hj-data: the scheduled watch failed', error))
  return () => { try { clearTimer(timer) } catch {} }
}

/**
 * Whether an automatic check session has finished. Reads the live agent's status and its session events first, then
 * falls back to the open-turn check. Never starts a cold session: a session that is no longer live is gone.
 */
export async function probeCheckSession({ sessionId, agent = null, agents = null, sessions = null } = {}) {
  const store = typeof sessions === 'function' ? sessions() : sessions
  const liveAgent = agent ?? (typeof agents?.get === 'function' ? agents.get(sessionId) : null)
  const session = liveAgent?.session ?? (typeof store?.get === 'function' ? store.get(sessionId) : null)
  if (!session) return { done: true, failed: true, reason: 'it stopped before it finished' }
  let events = []
  try { events = await sessionEventsOf(session) } catch { events = [] }
  let lastStart = -1
  let lastEnd = -1
  let endReason = null
  for (let i = 0; i < events.length; i++) {
    const e = events[i]
    if (e?.type === 'turn/start') lastStart = i
    else if (e?.type === 'turn/end') { lastEnd = i; endReason = e?.data?.reason ?? null }
  }
  if (lastStart >= 0 && lastEnd > lastStart) {
    const kind = endReason?.kind ?? null
    if (kind === 'error') return { done: true, failed: true, reason: String(endReason?.error?.message ?? 'the check ended with an error').slice(0, 160) }
    if (kind === 'blocked') return { done: true, failed: true, reason: 'the check was blocked before it started' }
    if (kind === 'aborted') return { done: true, failed: true, reason: 'the check was stopped' }
    if (kind === 'interrupted' || kind === 'forked') return { done: true, failed: true, reason: 'the check was interrupted' }
    return { done: true }
  }
  if (liveAgent?.status === 'running') return { done: false }
  let open = false
  try { open = await sessionTurnIsOpen(session, agents) } catch { open = false }
  if (open) return { done: false }
  return { done: false }
}

export function makeResource({ port, read, role, model, roles, documents, cv, library = null, credentials = null, bank, rules, accounts, foryou = null, morning = null, tracks = null, permissions = null, runtime = null, approvals = null, watch = null, strategies = null, plan = null, you = null, paths = null, research = null, jobteam = null, team = null, teamDay = null, teamUsage = null, leads = null, settings = null, about = null }) {
  return async (request) => {
    const why = guard(request, { port: typeof port === 'function' ? port() : port })
    if (why) return json(403, { ok: false, error: why })
    const params = new URL(request.url).searchParams
    const q = params.get('q') ?? ''
    if (q === 'documents') {
      try {
        return json(200, { ok: true, q, data: await documents() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'cv') {
      try {
        return json(200, { ok: true, q, data: await cv(params.get('name') ?? '') })
      } catch (error) {
        return json(error?.status === 400 ? 400 : 500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'credentials') {
      if (!credentials) return json(500, { ok: false, q, error: 'the credential manager is not available' })
      try {
        return json(200, { ok: true, q, data: await credentials() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'library') {
      if (!library) return json(500, { ok: false, q, error: 'the documents library is not available' })
      try {
        return json(200, { ok: true, q, data: await library() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'accounts') {
      try {
        return json(200, { ok: true, q, data: await accounts() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'bank') {
      try {
        return json(200, { ok: true, q, data: await bank() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'rules') {
      try {
        return json(200, { ok: true, q, data: await rules() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    // Plan 033 S5: tracks (model tracks plus proposals) and the You Permissions rows.
    if (q === 'tracks' && tracks) {
      try { return json(200, { ok: true, q, data: await tracks() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    // Plan 037: the researched strategy library, append-only research notes and per-job search paths.
    if (q === 'strategies' && strategies) { try { return json(200, { ok: true, q, data: await strategies() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'plan' && plan) { try { return json(200, { ok: true, q, data: await plan() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'you' && you) { try { return json(200, { ok: true, q, data: await you() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'paths' && paths) { try { return json(200, { ok: true, q, data: await paths() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'research' && research) { try { return json(200, { ok: true, q, data: await research() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'jobteam' && jobteam) { try { return json(200, { ok: true, q, data: await jobteam() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'team' && team) { try { return json(200, { ok: true, q, data: await team() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    // Plan 047 step 4: the Team page's day, and what each chat used (asked for only when technical details are on).
    if (q === 'team_day' && teamDay) { try { return json(200, { ok: true, q, data: await teamDay() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'team_usage' && teamUsage) { try { return json(200, { ok: true, q, data: await teamUsage() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'leads' && leads) { try { return json(200, { ok: true, q, data: await leads() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) } }
    if (q === 'permissions' && permissions) {
      try { return json(200, { ok: true, q, data: await permissions() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (q === 'runtime' && runtime) {
      try { return json(200, { ok: true, q, data: await runtime() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (q === 'about' && about) {
      try { return json(200, { ok: true, q, data: await about() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (q === 'settings' && settings) {
      try { return json(200, { ok: true, q, data: await settings() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (q === 'approvals' && approvals) {
      try { return json(200, { ok: true, q, data: await approvals() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    // Plan 033 S6: the watch tower (schedule, configured sources, last/next look, today's inbox).
    if (q === 'watch' && watch) {
      try { return json(200, { ok: true, q, data: await watch() }) } catch (error) { return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) }) }
    }
    if (q === 'morning') {
      const id = params.get('id') ?? ''
      if (!validMorningId(id)) return json(400, { ok: false, q, error: 'id must be a morning day (YYYY-MM-DD)' })
      if (!morning) return json(500, { ok: false, q, error: 'the morning read is not set up here' })
      try {
        return json(200, { ok: true, q, data: await morning(id) })
      } catch (error) {
        // Plan 033 S2: the v3 app asks for today's morning before it exists; optional=1 makes that an empty answer, not
        // a failed request. A morning that exists but cannot be read is still an error.
        if (params.get('optional') === '1' && error?.status === 404) return json(200, { ok: true, q, data: null })
        const status = error?.status === 400 || error?.status === 404 ? error.status : 500
        return json(status, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'foryou' && foryou) {
      try {
        const data = await (typeof foryou === 'function' ? foryou() : foryou)
        return json(200, { ok: true, q, data })
      } catch (error) {
        return json(error?.status === 400 ? 400 : 500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    // Plan 032 S4: Jobs tab reads and the watch inbox take their fixed query fields to the read.
    if (q === 'jobs' || q === 'watch_inbox') {
      const input = {}
      if (q === 'jobs') {
        const tab = params.get('tab')
        if (tab !== null) input.tab = tab
        if (!planRead(q, input)) return json(400, { ok: false, q, error: `tab must be one of ${JOB_TABS.join(', ')}` })
      } else {
        const day = params.get('day')
        if (day !== null) input.day = day
        if (!planRead(q, input)) return json(400, { ok: false, q, error: 'day must be a calendar day (YYYY-MM-DD)' })
      }
      try {
        return json(200, { ok: true, q, data: await read(q, input) })
      } catch (error) {
        return json(error?.status === 400 ? 400 : 500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'roles') {
      try {
        return json(200, { ok: true, q, data: await roles() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'role') {
      try {
        return json(200, { ok: true, q, data: await role(params.get('app') ?? '') })
      } catch (error) {
        return json(error?.status === 400 ? 400 : 500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (q === 'model') {
      try {
        return json(200, { ok: true, q, data: await model() })
      } catch (error) {
        return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (!planRead(q)) return json(400, { ok: false, error: `"${q}" is not a read; the reads are ${Object.keys(READS).join(', ')}, role, model, bank, rules, documents, accounts` })
    try {
      const data = await read(q)
      return json(200, { ok: true, q, data: SCRUBBED_READS.has(q) ? scrubForUi(data) : data })
    } catch (error) {
      return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
    }
  }
}

async function checkDefaultModel(ctx) {
  const llm = typeof ctx.get === 'function' ? ctx.get('llm') : null
  const selection = ctx.agentDefaultModel?.currentSelection?.()
  if (!llm || !selection?.provider || !selection?.model) throw new Error('No model route is configured yet')
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 15000)
  let text = ''
  try {
    for await (const chunk of llm.stream({
      provider: selection.provider, model: selection.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: 'Reply with OK.' }] }],
      reasoningEffort: 'low', maxTokens: 64, signal: abort.signal,
    })) {
      if (chunk?.type === 'text-delta') { text += String(chunk.text ?? ''); if (text.trim()) { abort.abort(); break } }
    }
  } catch (error) {
    if (!text.trim()) throw new Error(String(error?.message ?? error))
  } finally { clearTimeout(timer) }
  if (!text.trim()) throw new Error('The model returned no text')
  return { provider: selection.provider, model: selection.model, reply: text.trim().slice(0, 40) }
}

export function apply(ctx, config = {}) {
  try {
    const root = config.root
    if (!root) throw new Error('hj-data: config.root is required (the person folder)')
    const code = config.code ?? root
    // These services are not in `inject`: read them through ctx.get(), which Cordis allows without a declaration.
    // Reading ctx.sessions directly throws "cannot get property ... without inject" at request time.
    const sessions = () => serviceOf(ctx, 'sessions')
    const projections = () => serviceOf(ctx, 'sessionProjections')
    const userQuestions = () => serviceOf(ctx, 'userQuestions')
    const sessionTitle = () => ctx.sessionTitle ?? ctx.get?.('sessionTitle')
    const morningEvent = config.morningEvent === true
    const rolloverNotes = createRolloverNotes(config.rolloverNotes ?? rolloverNotesFile(config.workspace ?? root))
    const keeper = createMorningKeeper({
      homeStore: { read: () => rolloverNotes.home(), write: (id) => rolloverNotes.setHome(id) },
      root,
      workspace: config.workspace ?? root,
      title: config.title ?? 'Today',
      enabled: morningEvent,
      now: config.now,
      access: config.morningAccess,
      getSessions: sessions,
      getAgents: () => ctx.agents,
      getSessionTitle: sessionTitle,
    })
    const watchAuto = config.watchSchedule === true
    // Plan 047: a read is worked out once and kept until the person's folder changes; a write goes past it and clears it.
    const answers = createReadCache({ root })
    /** Who will get each job nobody has started. Kept until a file changes, since pages ask for it often. */
    const foundNow = () => answers.keep('found_jobs', () => { try { return teamLife.foundJobs(root) } catch { return [] } })
    // The Workshop changes when the builder moves a job, which is under the app home, not the person folder. Read it fresh.
    const quickRead = (q, input = {}) => runRead(q, { root, code, ...input, ...(q === 'workshop' ? {} : { exec: answers.exec }) })
    const runHjHere = (args, opts = {}) => runHj(args, { root, code, ...opts, exec: (...a) => answers.write(...a) })
    // The first page asks for these together; having them ready means it does not wait.
    const ready = setTimeout(() => { for (const q of ['foryou', 'brief', 'jobs', 'next', 'elicitation', 'hub', 'today', 'people', 'profile', 'profiles', 'saves', 'holds', 'events', 'needs', 'mail', 'agencies', 'wayin', 'reports', 'mail_permissions', 'mail_people', 'mail_activity']) quickRead(q).catch(() => {}); quickRead('jobs', { tab: 'new' }).catch(() => {}) }, 300)
    ready.unref?.()
    ctx.effect(() => () => clearTimeout(ready))
    const resource = makeResource({
      port: () => ctx.webServer.port,
      read: quickRead,
      role: (id) => readRole(id, { root }),
      model: () => readModel({ root }),
      roles: () => readRoles({ root }),
      documents: () => readDocuments({ root }),
      cv: (name) => readCv({ root, name }),
      library: () => readLibrary({ root }),
      credentials: () => ({ entries: credentialOwnerList(readCredBank(defaultBankPath())) }),
      bank: () => readBank({ root }),
      rules: () => readRules({ root }),
      accounts: () => readAccounts({ root }),
      tracks: () => readTracks(root),
      team: () => ({ schema: 'hax.team/1', ...teamView(root), tracks: (() => { try { return readTracks(root) } catch { return null } })(), record: (() => { try { return readTeamRecord(root, { limit: 30 }) } catch { return [] } })(), inbox: (() => { try { return readTeamInbox(root, { agent: 'hax' }) } catch { return { count: 0, wakes: [] } } })(), counts: (() => { try { return teamInboxCounts(root) } catch { return null } })() }),
      teamDay: () => answers.keep('team_day', async () => readTeamDay(root, { found: await foundNow() })),
      teamUsage: async () => {
        const day = dayOf(new Date(), zoneFor(root)), agents = {}
        const chats = { ...teamMail.chats(), ...(keeper.homeId ? { hax: keeper.homeId } : {}) }
        await Promise.all(Object.entries(chats).map(async ([id, sessionId]) => {
          const info = await sessionRolloverInfo(sessionId, { sessions: sessions(), sessionQuery: serviceOf(ctx, 'sessionQuery'), agents: ctx.agents, zone: zoneFor(root) }).catch(() => null)
          if (info) agents[id] = chatUsage(info.events, day, zoneFor(root))
        }))
        return { schema: 'hax.teamusage/1', day, agents }
      },
      about: () => ({ ...readAppInfo(root), version: versionInfo(process.env.HAXJOBS_VERSION), harness: dshInfo() }),
      settings: async () => {
        const user = readUserSettings(root)
        const watch = await watchView(root, { auto: watchAuto && user.watch.schedule, hours: user.watch.hours, on: user.watch.schedule })
        return { settings: user, watch: { in_use: watch.in_use, general: watch.general, looks: watch.looks, schedule: watch.schedule, next_run: watch.next_run, next_run_when: watch.next_run_when, last_run: watch.last_run, sources: watch.sources, configured: watch.configured, auto: watch.schedule.auto } }
      },
      strategies: () => strategyView(root),
      plan: () => planView(root),
      you: () => youView(root),
      paths: () => readPaths(root),
      research: () => readResearch(root),
      // Plan 042 S1: the app reads one derived working state per job, not the raw ledger state.
      jobteam: async () => { const base = readJobLedger(root); const states = readJobStates(root); const byId = new Map(states.states.map((x) => [x.app_id, x])); return { ...base, found: (await foundNow()).map(({ app_id, agent }) => ({ app_id, agent })), jobs: base.jobs.map((j) => { const d = byId.get(j.app_id); return d ? { ...j, state: d.state, next: d.next ?? j.next, derived_state: d.state, ledger_state: j.state, owner_agent: d.owner_agent } : j }) } },
      leads: () => ({ leads: readJobLedger(root).jobs.filter((j) => j.lead).map((j) => ({ app_id: j.app_id, company: j.company ?? null, role: j.role ?? null, url: j.url ?? null, lead: j.lead, state: j.state, agent: j.agent, track: j.track ?? null, updated_at: j.updated_at ?? null, case_ready: (() => { try { const r = caseReadiness(root, j.app_id); return { ready: r.ready, state: r.state, reasons: r.reasons ?? [] } } catch { return null } })() })) }),
      permissions: () => readPermissions(root),
      approvals: () => ({ ...withSheets(root, { ...readApprovals(root), sends: (() => { try { return sendCards(root) } catch { return [] } })() }), signin_allow: (() => { try { return listSigninSites(root) } catch { return [] } })() }),
      runtime: () => runtimeValue(ctx.permissionPresets ?? serviceOf(ctx, 'permissionPresets')),
      watch: async () => { const user = readUserSettings(root); return { ...(await watchView(root, { auto: watchAuto && user.watch.schedule, hours: user.watch.hours, on: user.watch.schedule })), checks: readChecksSummary(root, { now: new Date() }) } },
      foryou: () => readForyou({
        root, code, read: (q) => quickRead(q),
        sessions: sessions(),
        projections: projections(),
        sessionTitle: sessionTitle(),
      }),
      morning: async (id) => {
        const out = await readMorning(id, { root, code })
        keeper.schedule('morning-read')
        return out
      },
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, resource }))
    // Plan 017i slice 3: the one write, and it is a message to Hax, not a campaign write.
    const onHome = (sessionId) => { keeper.noteHome(sessionId); keeper.schedule('answer-chat') }
    const resolveAgent = async (sessionId) => {
      const controller = serviceOf(ctx, 'sessionController')
      if (!controller || typeof controller.resolveAgent !== 'function') return undefined
      const found = await controller.resolveAgent(sessionId)
      return found && found.agent ? found.agent : undefined
    }
    const rawCreate = makeCreator(ctx, config, { onHome })
    // Plan 042 S4: when the person has enabled helpers in a run, switch DSH Team mode on for that new session only.
    const enableRunHelpers = async (agent) => {
      if (!agent) return
      try {
        let helpers = false
        try { helpers = readUserSettings(root).agents?.helpers === true } catch { helpers = false }
        if (!helpers) return
        const teams = typeof ctx.get === 'function' ? ctx.get('agentTeams') : null
        if (teams && typeof teams.setEnabled === 'function') await teams.setEnabled(agent, true)
      } catch (error) { console.warn('hj-data: could not switch on helpers for this run', error?.message ?? error) }
    }
    const create = async (opts) => { const made = await rawCreate(opts); await enableRunHelpers(made?.agent); return made }
    // Plan 053b slice 2: open the dedicated Creator Hax mode for this person. Hax routes a job to it; a person never
    // talks to it directly. The owner's app or HaxjobsDev asks the host here; the model cannot call this route.
    const creatorOpen = async (req, res) => {
      const why = guard({ headers: headerGetter(req) }, { port: ctx.webServer.port })
      if (why) return sendNode(res, 403, { ok: false, error: why })
      if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'POST only' })
      let body
      try { body = JSON.parse(await readBody(req, 4096)) } catch (error) {
        return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
      }
      if (!body || body.action !== 'open') return sendNode(res, 400, { ok: false, error: 'action must be open' })
      try {
        const presetId = await ensureCreatorPreset(ctx.agentPresets)
        if (!presetId) return sendNode(res, 409, { ok: false, error: 'Creator Hax mode is not available in this app' })
        const made = await create({ title: 'Creator Hax', agentPreset: CREATOR_PRESET })
        return sendNode(res, 200, { ok: true, action: 'open', sessionId: made.sessionId, agentPreset: CREATOR_PRESET })
      } catch (error) {
        return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
      }
    }
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: CREATOR_ROUTE, handler: creatorOpen }))
    const answer = makeAnswer({
      port: () => ctx.webServer.port, agents: ctx.agents, create, userQuestions, projections,
      onHome, resolveAgent, getHomeId: () => keeper.homeId,
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ANSWER_ROUTE, handler: answer }))
    // Plan 032 S3: the client's note naming the lead talk, the morning's home session.
    const homeNote = makeHomeNote({
      port: () => ctx.webServer.port, keeper, workspace: config.workspace ?? root,
      sessions, sessionQuery: () => serviceOf(ctx, 'sessionQuery'),
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: HOME_ROUTE, handler: homeNote }))
    // Plan 033: the quiet rollover of Hax's DSH session by the person's day or changed instructions.
    const rollover = makeRolloverRoute({
      port: () => ctx.webServer.port, keeper, workspace: config.workspace ?? root, code,
      now: config.now ? () => new Date(config.now) : () => new Date(),
      zone: () => zoneFor(root),
      sessions, sessionQuery: () => serviceOf(ctx, 'sessionQuery'), agents: () => ctx.agents, create,
      // Plan 047: DSH's model service, when present, for HaxJobs' own handoff summary (optional: absent, the plain handoff).
      llm: () => serviceOf(ctx, 'llm'),
      notes: rolloverNotes,
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROLLOVER_ROUTE, handler: rollover }))
    // Gated off by default: DSH 0.3.0-rc.1 cannot reopen a session with the event (see haxjobs-on-dsh.md).
    // A rule changed while the app runs is in what Hax reads on the next turn, not after a restart.
    if (existsSync(join(root, 'hax.person.json'))) ctx.effect(() => keepInstructions(root, { log: (message) => console.warn('hj-data: ' + message) }))
    if (morningEvent) ctx.effect(() => attachMorningHost(ctx, keeper))
    // Plan 021: the owner's own document, added from the first-session screen through the checked tool.
    const document = makeDocument({ port: () => ctx.webServer.port, hj: (args) => runHjHere(args) })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: DOCUMENT_ROUTE, handler: document }))
    // Plan 033 UI-4: the owner's credential manager (metadata read, and reveal/add/edit/delete from the app screen).
    const credential = makeCredential({ port: () => ctx.webServer.port })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: CREDENTIAL_ROUTE, handler: credential }))
    // Plan 041 S4: the owner's approval decisions and revocations; Hax never calls this route.
    // Copies of files picked for an email that ran out while the app was closed.
    clearCopies(root)
    // A rested chat is woken; with none named, or one that is gone, Hax's own chat is told.
    const tellChat = async (text, sessionId = null) => {
      let agent
      for (const id of [sessionId, keeper.homeId]) {
        if (agent || !id) continue
        agent = ctx.agents.get(id) ?? await resolveAgent(id).catch(() => undefined)
      }
      if (!agent) return false
      agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text }], source: { kind: 'haxjobs-press', form: 'notice' } })
      return true
    }
    const approval = makeApproval({ port: () => ctx.webServer.port, root, now: config.now ? () => new Date(config.now) : () => new Date(), tell: tellChat,
      afterExtension: async (applied) => { if (applied?.agent) await registerTrackPresets(ctx.agentPresets, root) },
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: APPROVAL_ROUTE, handler: approval }))
    const workshopRoute = makeWorkshop({ port: () => ctx.webServer.port, tell: tellChat, create, root, appHome: homeFor(root), now: config.now ? () => new Date(config.now) : () => new Date() })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: WORKSHOP_ROUTE, handler: workshopRoute }))
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: SETUP_ROUTE, handler: makeSetup({ port: () => ctx.webServer.port, root, checkModel: () => checkDefaultModel(ctx) }) }))
    // Plan 053b: Hax routes a job to Creator Hax; the host starts one Creator Hax session for a waiting job and wakes
    // Hax when the builder has a card or a refusal. The runner never builds or approves; the builder's tools do that.
    let creatorPerson = null
    try { creatorPerson = rootPaths(root).person.id } catch { creatorPerson = null }
    if (creatorPerson) {
      const creatorRunner = createCreatorRunner({
        root, appHome: homeFor(root), person: creatorPerson,
        create: async (opts) => {
          const presetId = await ensureCreatorPreset(ctx.agentPresets)
          if (!presetId) throw new Error('Creator Hax mode is not available in this app')
          return create({ ...opts, agentPreset: presetId })
        },
        tell: tellChat,
        now: config.now ? () => new Date(config.now) : () => new Date(),
      })
      ctx.effect(() => { creatorRunner.start(); return () => creatorRunner.dispose() })
    }
    const settingsRoute = makeSettings({ port: () => ctx.webServer.port, root, now: config.now ? () => new Date(config.now) : () => new Date() })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: SETTINGS_ROUTE, handler: settingsRoute }))
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: DSH_REPORT_ROUTE, handler: makeDshReport({ port: () => ctx.webServer.port }) }))
    const signinAllowRoute = makeSigninAllow({ port: () => ctx.webServer.port, root, now: config.now ? () => new Date(config.now) : () => new Date() })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: SIGNIN_ALLOW_ROUTE, handler: signinAllowRoute }))
    const appRoute = makeApp({ port: () => ctx.webServer.port, root, running: () => ctx.agents.list().some((a) => a.status === 'running'), now: config.now ? () => new Date(config.now) : () => new Date() })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: APP_ROUTE, handler: appRoute }))
    const teamRoute = makeTeam({ port: () => ctx.webServer.port, root, now: config.now ? () => new Date(config.now) : () => new Date() })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: TEAM_ROUTE, handler: teamRoute }))
    // Plan 041 S2: the owner's runtime default (DSH permission namespace); the current chat uses DSH's composer picker.
    const runtimeRoute = makeRuntime({ port: () => ctx.webServer.port, permissionPresets: () => ctx.permissionPresets ?? serviceOf(ctx, 'permissionPresets'), settings: () => serviceOf(ctx, 'settings') })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: RUNTIME_ROUTE, handler: runtimeRoute }))
    // Plan 017k: the operations, which live in hj. Plan 033 S5: a track answer also starts its hax-track-<id> agent.
    const trackPreset = (track) => ensureTrackPreset(ctx.agentPresets, track)
    const eventsOfChat = async (sessionId) => (await sessionRolloverInfo(sessionId, { sessions: sessions(), sessionQuery: serviceOf(ctx, 'sessionQuery'), agents: ctx.agents, zone: zoneFor(root) }))?.events ?? []
    // Plan 047: the team's messages wake the one they are for, each agent in its own chat for the day.
    const teamMail = createTeamMail({
      root,
      openChat: async (_id, sessionId) => ctx.agents.get(sessionId) ?? resolveAgent(sessionId).catch(() => undefined),
      startChat: async (id, name) => {
        const agentPreset = await trackPreset(agentTrack(root, readTracks(root).tracks, id))
        if (!agentPreset) throw new Error(`the ${name} agent could not be set up`)
        return create({ title: name, agentPreset, chatOf: id })
      },
      readChat: eventsOfChat,
      hax: async ({ wake }) => { const id = keeper.homeId; return id ? ctx.agents.get(id) ?? (wake ? await resolveAgent(id).catch(() => undefined) : undefined) : undefined },
      log: (text, error) => console.warn(text, error?.message ?? error ?? ''),
    })
    // Plan 058: a strategy run's active context lives only for the turn that was woken for it. When Hax's own chat
    // ends its turn, finish the run and clear the context; another agent's turn must not clear Hax's run.
    ctx.effect(() => {
      if (typeof ctx.on !== 'function') return () => {}
      const off = ctx.on('session/event', (session, event) => {
        const id = session?.id ?? session?.sessionId ?? event?.sessionId ?? null
        if (event?.type !== 'turn/end' || !id) return
        let should = id === keeper.homeId
        if (!should) {
          try {
            const active = activeRun(root)
            should = Boolean(active?.session_id && active.session_id === id)
          } catch { should = false }
        }
        if (!should) return
        try {
          finishActiveRun(root, { now: config.now ? new Date(config.now) : new Date(), reason: event?.data?.reason?.kind ?? null, sessionId: id })
        } catch (error) {
          console.warn('hj-data: could not finish the active strategy run', error?.message ?? error)
        }
      })
      return () => { try { off?.() } catch { /* already gone */ } }
    })
    // Plan 047 S4: a question asked beside a page has its own chat, and Hax's own is told what came of it.
    const sideChats = createSideChats({
      file: sideChatFile(root),
      zone: () => zoneFor(root),
      openChat: async (sessionId) => ctx.agents.get(sessionId) ?? resolveAgent(sessionId).catch(() => undefined),
      startChat: async (label) => create({ title: `Beside: ${label}`, id: sideChatId() }),
      readChat: eventsOfChat,
      readMain: async () => (keeper.homeId ? eventsOfChat(keeper.homeId) : []),
      hax: async () => (keeper.homeId ? ctx.agents.get(keeper.homeId) : undefined),
      log: (text, error) => console.warn(text, error?.message ?? error ?? ''),
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: SIDE_ROUTE, handler: makeSide({ port: () => ctx.webServer.port, side: sideChats }) }))
    ctx.effect(() => {
      const off = typeof ctx.on === 'function' ? ctx.on('session/event', (session, event) => {
        const id = session?.id ?? session?.sessionId ?? event?.sessionId ?? null
        if (event?.type === 'turn/end' && isSideChat(id)) setTimeout(() => { sideChats.ended(id).then(() => sideChats.tell()).catch((error) => console.warn('hj-data: a side chat was not noted', error?.message ?? error)) }, 0).unref?.()
      }) : null
      const timer = setInterval(() => { sideChats.tell() }, 5000)
      timer.unref?.()
      return () => { clearInterval(timer); try { off?.() } catch { /* already gone */ } }
    })
    // Plan 048: only Hax's own chat is told, and it is woken if it was resting.
    const tellHax = (text) => tellChat(text)
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: YOU_ROUTE, handler: makeYou({ port: () => ctx.webServer.port, root }) }))
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: PLAN_ROUTE, handler: makePlan({ port: () => ctx.webServer.port, root, tell: tellHax }) }))
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: AGENT_CHAT_ROUTE, handler: makeAgentChat({ port: () => ctx.webServer.port, open: teamMail.open }) }))
    ctx.effect(() => {
      const timer = setInterval(() => { teamMail.deliver() }, 2000)
      timer.unref?.()
      return () => clearInterval(timer)
    })
    // Plan 033 S5/S6: the first track assignment names the person's permissions so a row set to Ask first or Never reaches
    // the agent that would otherwise act on it. The full DSH tool guard (hj-policy) stays unmounted until public release.
    const sweepGate = { running: false }
    const mailModel = config.mailModel ?? 'deepseek-flash'
    const runWatch = (args) => runWatchSweep({ ...args, mailModel })
    const trackBrief = async (track) => trackAgentBrief(track, readPermissions(root, { now: config.now ? new Date(config.now) : new Date() }))
    const wayBrief = async (way) => wayInBrief(way, readPermissions(root, { now: config.now ? new Date(config.now) : new Date() }))
    // Plan 037 Block 3: a checked role is routed to its track automatically. APPLY/MAYBE roles then start their track
    // agent on preparation; SKIP roles are left in the ledger without work. No submission or message happens here.
    const routeJobAfterCheck = async ({ appId, verdict }) => {
      if (!appId) return
      let route = null
      try { route = await runHjHere(['job', 'route', appId, '--json']) } catch (error) { console.warn('hj-data: could not route the checked job', appId, error?.message ?? error); return }
      if (!route?.track || !['APPLY', 'MAYBE'].includes(verdict) || restingReason(root, route.track.id)) return
      let plan = null
      try { plan = await runHjHere(['op', 'plan', 'job_get_ready', '--app', appId, '--json']) } catch (error) { console.warn('hj-data: could not plan the track preparation', appId, error?.message ?? error); return }
      if (!plan?.prompt) return
      let presetId = null
      try { presetId = await trackPreset(route.track) } catch (error) { console.warn('hj-data: could not prepare the track preset after check', error?.message ?? error) }
      try {
        const made = await create({ title: plan.title || `${route.track.name} agent`, ...(presetId ? { agentPreset: presetId } : {}) })
        made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: plan.prompt }], source: { kind: 'user' } })
        started.set(made.sessionId, { op: 'job_get_ready', app_id: appId, track: route.track.id, job: appId, auto: 'after_check', at: Date.now() })
        try { await runHjHere(['job', 'update', appId, '--state', 'preparing', '--next', 'Being prepared', '--json']) } catch (error) { console.warn('hj-data: could not mark the job preparing', appId, error?.message ?? error) }
      } catch (error) { console.warn('hj-data: could not start the track agent after check', appId, error?.message ?? error) }
    }
    const checkRunner = createCheckRunner({
      root,
      create,
      planCheck: async (appId) => planOp(root, 'check_role', { app_id: appId }, { now: new Date() }),
      // A paused agent's checks go to Hax, so a job found meanwhile is still checked.
      trackPreset: async (track) => (restingReason(root, track.id) ? null : trackPreset(track)),
      probe: ({ sessionId, agent }) => probeCheckSession({ sessionId, agent, agents: ctx.agents, sessions: sessions() }),
      afterCheck: routeJobAfterCheck,
      now: config.now ? () => new Date(config.now) : () => new Date(),
      log: (message, error) => console.warn(message, error?.message ?? error ?? ''),
    })
    const afterWatchLook = async (out, { beforeKeys = null, now = new Date(), run = 'watch' } = {}) => {
      if (!out?.ok) return null
      const at = now instanceof Date ? now : new Date(now)
      const plan = planChecksForLook(root, { day: dayInZone(root, at), run, now: at, beforeKeys, by: 'agent', model: 'haxjobs-app' })
      await checkRunner.kick()
      return { mode: plan.mode, found: plan.found, queued: plan.queued.length, aside: plan.aside.length, left: plan.left, ask: plan.ask, carried: plan.carried }
    }
    // Plan 037: one shared map of app-started sessions (op, app_id, track) for the op handler and the check follow-up.
    const started = new Map()
    const op = makeOp({ port: () => ctx.webServer.port, agents: ctx.agents, create, hj: (args, opts) => runHjHere(args, opts), started, trackPreset, trackBrief, wayBrief, checkRunner, root })
    // Register a preset per track already in the model, so a track agent resumed or reopened after a restart resolves.
    ctx.effect(() => {
      registerTrackPresets(ctx.agentPresets, root).catch((error) => console.warn('hj-data: track presets did not all register', error?.message ?? error))
      ensureCreatorPreset(ctx.agentPresets).catch((error) => console.warn('hj-data: Creator Hax preset did not register', error?.message ?? error))
      return () => {}
    })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: OP_ROUTE, handler: op }))
    // Plan 033 S6: the watch tower's Run now route and its 08:00/20:00 clock (only when the profile turns it on).
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: WATCH_ROUTE, handler: makeWatchRoute({ port: () => ctx.webServer.port, root, code, gate: sweepGate, afterLook: afterWatchLook, run: runWatch }) }))
    ctx.effect(() => startWatchScheduler({ root, code, watchAuto, useQueue: true, gate: sweepGate, afterLook: afterWatchLook, runSweep: runWatch, log: (message, error) => console.warn(message, error?.message ?? error ?? '') }))
    // Plan 033 check-new-jobs + Plan 037: turn/end wakes the check queue and finishes a manual Check it task (routes the
    // role; for APPLY/MAYBE starts its track agent on preparation). No submission happens here.
    ctx.effect(() => attachCheckEvents(ctx, { root, checkRunner, started, routeJobAfterCheck }))
    // Plan 048: what each job task used, against its job.
    ctx.effect(() => attachTaskUsage(ctx, { root, started, homeId: keeper.homeId }))
    // Plan 017i slice 7: the base CV's PDF, inline beside its markdown.
    const cvRoute = makeCvRoute({ port: () => ctx.webServer.port, pdf: (name) => readCvPdf({ root, name }) })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: CV_ROUTE, resource: cvRoute }))
    const cvLint = makeCvLint({ port: () => ctx.webServer.port, root })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: CV_LINT_ROUTE, handler: cvLint }))
    // Plan 029: the app's browser pane reads the selected page and its picture; it never drives it.
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: BROWSER_ROUTE, handler: makeBrowserStatus({ port: () => ctx.webServer.port, root }) }))
    ctx.logger?.info?.(`hj-data: GET ${ROUTE}?q=${Object.keys(READS).join('|')} POST ${ANSWER_ROUTE} and POST ${OP_ROUTE} from ${root} (code ${code})`)
  } catch (error) {
    // Cordis marks a failed apply without printing why (dsh-client-plugin skill, rule 4).
    console.error('hj-data: apply failed', error)
    throw error
  }
}
