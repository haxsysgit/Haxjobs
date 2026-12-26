// Plan 033 S3: the words and pure shaping for Track team and Under the desk. No JSX, no CSS, no React: DSH's session
// list, statuses and task projection go in; the roster, the runs by day and one session's detail come out. Tested on
// hand-made sessions in the shape of recorded ones in harness/dsh/haxjobs/test/haxjobs-team.test.mjs.
import { appWorkspace, isSideSession } from '../sessions.js'
import { workTaskOf, workLabel, workStatus } from '../atwork.js'
import { toolSay, toolArgs, toolResultText, toolState } from '../run.js'
import { dateFormat } from '../when.js'

const STOP_REASONS = new Set(['cancelled', 'canceled', 'interrupted', 'stopped', 'aborted', 'user'])
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const clip = (value, max = 200) => { const s = clean(value); return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s }
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)+$/i

export const STATE_WORD = { working: 'Working', waiting: 'Waiting on you', quiet: 'Quiet', listening: 'Listening' }
export const RUN_WORD = { running: 'Running', waiting: 'Waiting on you', done: 'Done', stopped: 'Stopped' }

const VERB_SAY = {
  read: 'Read', run: 'Ran a command', search: 'Searched', edit: 'Changed a file', write: 'Wrote a file',
  model: 'Read your record', lint: 'Checked the wording', timeline: 'Wrote to your timeline',
  research: 'Read a page', agent: 'Worked with a helper', ask: 'Asked you a question', browser: 'Used the browser',
  assess: 'Checked the job', skill: 'Read a guide', brief: 'Read the brief', posting: 'Read the advert',
}

// 16 Dec, used as the owner: the trail showed "Read: campaign/applications/<id>/posting.md" and the job's id after every
// verb. A file reads as what it is; the run's own job is already in its title, so its id is left out.
const FILE_WORDS = {
  'posting.md': 'the saved advert', 'form.md': 'the form', 'fit.md': 'why it fits', 'score.json': 'the score',
  'facts.json': 'the advert, read into facts', 'send.md': 'the send notes', 'gates.json': 'the gates', 'brief.md': 'the brief',
}
const APP_ID_LIKE = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/i
function plainTarget(target) {
  const t = clean(target)
  if (!t || APP_ID_LIKE.test(t) || !/[a-z0-9]/i.test(t)) return ''
  if (/[\\/]/.test(t) || /\.(md|json|jsonl|ya?ml|txt|mjs|js)$/i.test(t)) {
    const base = t.split(/[\\/]/).filter(Boolean).pop() ?? ''
    const words = FILE_WORDS[base.toLowerCase()] ?? base.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').trim()
    return /[a-z0-9]/i.test(words) ? words : ''
  }
  return t.replace(/[-_]+/g, ' ')
}

// The hj tools by family, so "assess_facts" or "profile_list" never shows as a code name.
const VERB_FAMILY = [
  [/^assess/i, 'Checked the job'], [/^profile/i, 'Matched the kind of work'], [/^posting/i, 'Read the advert'],
  [/^model/i, 'Read your record'], [/^timeline/i, 'Wrote to your timeline'], [/^(bank|answer)/i, 'Looked up an answer'],
  [/^site/i, 'Looked up the site'], [/^draft/i, 'Worked on the draft'], [/^pack/i, 'Worked on the papers'],
  [/^(contact|wayin)/i, 'Looked at people'], [/^(hold|save|unsave)/i, 'Put a job aside'], [/^(log|handoff)/i, 'Wrote the work log'],
  [/^source/i, 'Checked the source'], [/^(brief|next)/i, 'Read the brief'],
]
export function verbSay(verb) {
  const v = clean(verb)
  if (!v) return 'Worked'
  if (VERB_SAY[v]) return VERB_SAY[v]
  for (const [re, say] of VERB_FAMILY) if (re.test(v)) return say
  return titleCase(v)
}

// What each step sounds like while it is happening.
const NOW_SAY = [[/^Read\b/, 'Reading'], [/^Checked/, 'Checking'], [/^Looked/, 'Looking'], [/^Wrote/, 'Writing'], [/^Worked/, 'Working'], [/^Matched/, 'Matching'], [/^Searched/, 'Searching'], [/^Ran\b/, 'Running'], [/^Changed/, 'Changing'], [/^Asked/, 'Asking'], [/^Researched/, 'Researching'], [/^Put\b/, 'Putting'], [/^Went/, 'Going'], [/^Opened/, 'Opening'], [/^Filled/, 'Filling'], [/^Used/, 'Using']]
/** One step of a running chat in the present tense: "Reading the advert". */
export function doingWords(action) {
  const say = verbSay(action?.verb)
  for (const [re, now] of NOW_SAY) if (re.test(say)) return say.replace(re, now)
  return say
}

/** Consecutive actions with the same verb read as one line: "Read your record: aws, python and 9 more". */
export function groupActions(actions) {
  const out = []
  for (const a of actions) {
    const last = out[out.length - 1]
    if (last && last.verb === a.verb && last.failed === a.failed) {
      last.count += 1
      if (a.target && !last.targets.includes(a.target)) last.targets.push(a.target)
      continue
    }
    out.push({ verb: a.verb, failed: a.failed, count: 1, targets: a.target ? [a.target] : [] })
  }
  return out.map((g) => {
    const shown = g.targets.slice(0, 3)
    const rest = g.targets.length - shown.length
    const list = shown.length ? `: ${shown.join(', ')}${rest > 0 ? ` and ${rest} more` : ''}` : (g.count > 1 ? ` (${g.count} times)` : '')
    return { say: clip(`${g.verb}${list}`, 140), failed: g.failed }
  })
}

/** Which kind of worker a session is, from its preset. Hax is the lead; hax-track-<id> is a track agent; runs are runs. */
export function workerOf(preset) {
  const p = String(preset ?? 'hax')
  if (p.startsWith('hax-track-')) {
    const trackId = p.slice('hax-track-'.length) || 'track'
    return { kind: 'track', trackId, preset: p }
  }
  if (p.startsWith('hax-run-')) return { kind: 'run', trackId: null, preset: p }
  return { kind: 'hax', trackId: null, preset: p }
}

const TRACK_ICONS = Object.freeze(['trackAi', 'trackSoftware', 'trackData', 'trackGrad', 'trackCleaning', 'team'])

/** The icon the record chose, else a steady one from its id. Work words in a name never choose the picture. */
export function iconForTrack(id, name, chosen = null) {
  if (typeof chosen === 'string' && TRACK_ICONS.includes(chosen)) return chosen
  let h = 2166136261
  for (const c of String(id ?? '')) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  return TRACK_ICONS[(h >>> 0) % TRACK_ICONS.length]
}

export function titleCase(value) {
  return String(value ?? '').split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

function timeOf(ms) {
  if (!Number.isFinite(ms)) return ''
  try { return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) } catch { return '' }
}

function dayKey(ms) {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Whether a session's task ended because it was stopped. */
export function isStopped(state, status, task, stoppedIds) {
  if (state === 'running' || state === 'waiting') return false
  if (stoppedIds && typeof stoppedIds.has === 'function' && stoppedIds.has(state?.id)) return true
  const reason = task?.ended?.reason
  if (typeof reason === 'string' && STOP_REASONS.has(reason)) return true
  if (status?.completionFailed === true && state !== 'stopped') return true
  return false
}

/** What the agent is doing now, in words: the step in progress, else its last step, else its state. */
export function doingNow(task, state, worker) {
  const steps = Array.isArray(task?.steps) ? task.steps : []
  const running = steps.find((s) => s?.status === 'in_progress')
  const last = [...steps].reverse().find((s) => s?.status === 'completed') ?? steps[steps.length - 1]
  const step = running ?? last
  const stepText = clean(step?.content ?? step?.text)
  if (state === 'waiting') return 'Waiting for you'
  if (stepText && (state === 'running' || state === 'done' || state === 'stopped')) return stepText
  if (state === 'running') return 'Working'
  if (state === 'stopped') return 'Stopped'
  // A finished run with no steps has nothing more to say than its state, which the row already shows.
  if (state === 'done') return ''
  return worker.kind === 'hax' ? 'Listening for your next word' : 'Quiet'
}

/** One session as the roster and the runs list read it. */
export function sessionRow({ summary, task, status, stoppedIds = new Set(), trackName = null, agentName = null, worker: givenWorker = null } = {}) {
  const id = summary?.id ?? ''
  // DSH 0.3.0-rc.1 session summaries carry the preset in projectionValues.agentPreset; older fixtures put it at the top.
  const preset = summary?.projectionValues?.agentPreset ?? summary?.agentPreset ?? summary?.preset ?? task?.preset ?? 'hax'
  const worker = givenWorker ?? workerOf(preset)
  let state = workStatus(summary, status, task)
  const stoppedByPerson = stoppedIds?.has?.(id) || (typeof task?.ended?.reason === 'string' && STOP_REASONS.has(task.ended.reason))
  if (state !== 'running' && state !== 'waiting' && (stoppedByPerson || status?.completionFailed === true)) state = 'stopped'
  // 16 Dec, used as the owner: a turn that ended on an error (DeepSeek out of reach) read "You stopped this". DSH's
  // completionFailed means the latest turn ended with an execution error; only a stop the person or app made is theirs.
  const failed = state === 'stopped' && !stoppedByPerson && status?.completionFailed === true
  const updatedAt = Number.isFinite(summary?.updatedAt) ? summary.updatedAt : 0
  const startedAt = Number.isFinite(task?.startedAt) ? task.startedAt : updatedAt
  const steps = Array.isArray(task?.steps) ? task.steps : []
  const actions = steps.flatMap((s) => (Array.isArray(s?.actions) ? s.actions : []))
  const beforeActions = steps.length ? [] : (Array.isArray(task?.before?.actions) ? task.before.actions : [])
  const doingRaw = doingNow(task, state, worker)
  const doing = failed && doingRaw === 'Stopped' ? '' : doingRaw
  return {
    id, worker, preset, state, stateText: failed ? 'Did not finish' : (RUN_WORD[state] ?? 'Done'), doing, failed,
    title: workLabel(summary, task),
    summary: doing,
    item: typeof task?.item === 'string' ? task.item : null,
    updatedAt, startedAt,
    time: timeOf(updatedAt),
    day: dayKey(updatedAt),
    current: (summary?.retainedBy?.mainView ?? 0) > 0,
    trackName, agentName: agentName ?? (worker.kind === 'hax' ? 'Hax' : (trackName ? `${trackName} agent` : `${titleCase(worker.trackId ?? 'track')} agent`)),
    stepCount: steps.length,
    actionCount: actions.length + beforeActions.length,
    tokens: Number.isFinite(summary?.tokenUsage?.totalTokens) ? summary.tokenUsage.totalTokens
      : Number.isFinite(summary?.tokens) ? summary.tokens : null,
    summaryRaw: summary,
    task,
  }
}

/** Every top-level session in the app's folder, newest first, with its task projection folded in. */
export function sessionRows({ list, workspaces, statuses, workspace, stoppedIds = new Set(), tracks = [] } = {}) {
  const ws = appWorkspace(workspaces?.items, workspace)
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  const byId = list?.byId ?? {}
  const ids = ws ? (ws.sessionIds ?? []) : (workspace ? [] : (list?.ids ?? Object.keys(byId)))
  const statusOf = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
  const trackNames = new Map()
  const titleTracks = new Map()
  for (const t of Array.isArray(tracks) ? tracks : []) if (t && t.id) {
    const name = clean(t.name) || titleCase(t.id)
    trackNames.set(String(t.id), name)
    // Plan 033 S5: a track agent session started by the app runs the Hax preset today and is titled "<track> agent";
    // a session on a hax-track-<id> preset matches by preset instead. Both read as the track's agent here.
    titleTracks.set(`${name} agent`.toLowerCase(), { trackId: String(t.id), trackName: name })
  }
  const rows = []
  for (const id of ids) {
    const summary = byId[id]
    if (!summary || summary.blank === true || archived.has(id)) continue
    if (summary.origin === 'subagent' || summary.origin === 'side' || isSideSession(id)) continue
    const task = workTaskOf(summary, list, id)
    const preset = summary.projectionValues?.agentPreset ?? summary.agentPreset ?? summary.preset ?? task?.preset ?? 'hax'
    let worker = workerOf(preset)
    let trackName = worker.kind === 'track' ? (trackNames.get(worker.trackId) ?? titleCase(worker.trackId)) : null
    if (worker.kind !== 'track') {
      const byTitle = titleTracks.get(clean(summary.title).toLowerCase())
      if (byTitle) { worker = { kind: 'track', trackId: byTitle.trackId, preset }; trackName = byTitle.trackName }
    }
    const agentName = worker.kind === 'hax' ? 'Hax' : (worker.kind === 'track' ? `${trackName} agent` : `${trackName ? `${trackName} ` : ''}run`)
    rows.push(sessionRow({ summary, task, status: statusOf(id), stoppedIds, trackName, agentName, worker }))
  }
  return rows.sort((a, b) => (b.updatedAt - a.updatedAt) || String(a.id).localeCompare(String(b.id)))
}

/** The lead talk: the home session when it is alive, else the main view's, else the newest Hax session. */
export function leadSessionId(rows, homeId = null) {
  const list = Array.isArray(rows) ? rows : []
  const alive = (id) => list.some((r) => r.id === id)
  if (homeId && alive(homeId)) return homeId
  const main = list.find((r) => r.current)
  if (main) return main.id
  const hax = list.filter((r) => r.worker.kind === 'hax')
  return hax[0]?.id ?? null
}

/** Plan 034: the open way-ins read for the track agents and Under the desk. */
export function waysFrom(read) {
  const list = Array.isArray(read?.ways) ? read.ways : []
  return list.filter((w) => w && typeof w === 'object' && w.app_id && w.state !== 'binned' && w.state !== 'closed')
}

/** One open way-in as a work row: its job, the agent that owns it, the next step and the due day. */
export function wayWorkOf(way) {
  const company = clean(way?.company) || 'Unknown employer'
  const role = clean(way?.role)
  const agentName = clean(way?.track?.name) ? `${clean(way.track.name)} agent` : 'Hax'
  return {
    key: `way:${way?.app_id ?? ''}`, kind: 'wayin', id: way?.app_id ?? '', app_id: way?.app_id ?? '',
    title: `People: ${company}${role ? `, ${role}` : ''}`,
    summary: clean(way?.next?.action) || 'Find the people behind the job',
    agentName, trackId: clean(way?.track?.id) || null,
    company, role: role || null,
    due: clean(way?.next?.due) || null, overdue: way?.overdue === true,
    state: 'open',
  }
}

export function wayWorkRows(ways = []) {
  return (Array.isArray(ways) ? ways : []).map(wayWorkOf)
}

/**
 * Track team: Hax first, then one row per active track. Track rows come from the tracks read when it exists; a track
 * agent session (`hax-track-<id>`) without a track row still gets a row, so a working agent is never hidden. A
 * proposed track waiting for a yes is listed separately and starts no agent.
 */
export function teamRoster({ rows = [], tracks = [], leadId = null, ways = [], jobs = [] } = {}) {
  const sessions = Array.isArray(rows) ? rows : []
  const work = wayWorkRows(ways)
  const lead = sessions.find((r) => r.id === leadId) ?? null
  const haxRuns = sessions.filter((r) => r.worker?.kind === 'hax' && r.id !== leadId && (r.state === 'running' || r.state === 'waiting'))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  const haxRun = haxRuns[0] ?? null
  const leadState = !lead ? 'listening' : lead.state === 'running' ? 'working' : lead.state === 'waiting' ? 'waiting' : 'listening'
  const haxState = leadState === 'listening' && haxRun ? (haxRun.state === 'waiting' ? 'waiting' : 'working') : leadState
  const haxRunDoing = haxRun ? (haxRuns.length === 1 ? (clean(haxRun.title) || clean(haxRun.doing) || 'Working') : `${haxRuns.length} runs working`) : null
  const haxBase = haxRunDoing || (!lead ? 'Listening for your next word'
    : lead.state === 'running' ? lead.doing
      : lead.state === 'waiting' ? 'Waiting for you'
        : 'Your lead')
  const trackList = Array.isArray(tracks) ? tracks : []
  const activeIds = new Set(trackList.filter((t) => t && t.id && t.removed !== true && t.proposed !== true && t.state !== 'proposed').map((t) => String(t.id)))
  // Plan 037: a track's work is its owned jobs from the job ledger, not just the old people way-ins.
  const jobWork = (Array.isArray(jobs) ? jobs : []).filter((j) => j && j.app_id && j.state !== 'closed' && j.state !== 'unassigned')
    .map((j) => ({ key: `job:${j.app_id}`, app_id: j.app_id, trackId: j.track?.id ?? null, title: [j.company, j.role].filter(Boolean).join(' ') || j.app_id, summary: j.next || j.state, agentName: j.agent === 'hax' || !j.track ? 'Hax' : `${j.track.name} agent` }))
  const haxJobWork = jobWork.filter((w) => !w.trackId || !activeIds.has(w.trackId))
  const haxWork = [...work.filter((w) => !w.trackId || !activeIds.has(w.trackId)), ...haxJobWork]
  const haxDoing = haxState === 'listening' && haxWork.length
    ? (haxWork.length === 1 ? haxWork[0].title : `${haxWork.length} jobs owned`)
    : haxBase
  const hax = { key: 'hax', kind: 'hax', id: 'hax', name: 'Hax', tag: null, tagId: null, doing: haxDoing, state: haxState, stateText: STATE_WORD[haxState], sessionId: lead?.id ?? null, icon: 'mark', work: haxWork }
  const trackRows = []
  const seen = new Set()
  for (const t of trackList) {
    if (!t || !t.id) continue
    const id = String(t.id)
    if (t.removed === true) continue
    if (t.proposed === true || t.state === 'proposed') continue
    seen.add(id)
    const match = sessions.filter((r) => r.worker.kind === 'track' && r.worker.trackId === id).sort((a, b) => b.updatedAt - a.updatedAt)[0] ?? null
    const name = clean(t.agent_name ?? t.agentName) || `${clean(t.name) || titleCase(id)} agent`
    const state = match ? (match.state === 'running' ? 'working' : match.state === 'waiting' ? 'waiting' : 'quiet') : (t.state === 'working' || t.state === 'waiting' ? t.state : 'quiet')
    const wayWork = work.filter((w) => w.trackId === id)
    const owned = jobWork.filter((w) => w.trackId === id)
    const ownedText = owned.length === 1 ? owned[0].title : `${owned.length} jobs owned`
    const rowWork = [...wayWork, ...owned]
    const doing = match && (match.state === 'running' || match.state === 'waiting')
      ? match.doing
      : rowWork.length ? (rowWork.length === 1 ? rowWork[0].title : (owned.length ? ownedText : `${rowWork.length} jobs owned`))
        : match ? (match.time ? `Last ran ${match.time}` : '') : (clean(t.now) || (state === 'quiet' ? 'No runs yet' : STATE_WORD[state]))
    trackRows.push({
      key: `track:${id}`, kind: 'track', id, name, tag: clean(t.name) || titleCase(id), tagId: id,
      doing, state, stateText: STATE_WORD[state] ?? 'Quiet', sessionId: match?.id ?? null, work: rowWork,
      icon: t.icon || iconForTrack(id, t.name),
    })
  }
  // A track agent session with no track row (the tracks read is not there yet, or it is still being written).
  // 033 owner day: a removed track's old session is not drawn back as an agent, and once the tracks read is there only
  // its active tracks are drawn; a session still running is drawn so live work never disappears.
  const removedIds = new Set(trackList.filter((t) => t && t.id && t.removed === true).map((t) => String(t.id)))
  for (const r of sessions) {
    if (r.worker.kind !== 'track' || !r.worker.trackId || seen.has(r.worker.trackId)) continue
    const live = r.state === 'running' || r.state === 'waiting'
    if (!live && (removedIds.has(r.worker.trackId) || trackList.length)) continue
    seen.add(r.worker.trackId)
    const id = r.worker.trackId
    const state = r.state === 'running' ? 'working' : r.state === 'waiting' ? 'waiting' : 'quiet'
    const wayWork = work.filter((w) => w.trackId === id)
    trackRows.push({
      key: `track:${id}`, kind: 'track', id, name: `${titleCase(id)} agent`, tag: titleCase(id), tagId: id,
      doing: r.state === 'running' || r.state === 'waiting' ? r.doing : wayWork.length ? (wayWork.length === 1 ? wayWork[0].title : `${wayWork.length} jobs need people`) : (r.time ? `Last ran ${r.time}` : ''), state, stateText: STATE_WORD[state] ?? 'Quiet',
      sessionId: r.id, icon: iconForTrack(id, id), work: wayWork,
    })
  }
  const proposed = trackList.filter((t) => t && t.id && t.removed !== true && (t.proposed === true || t.state === 'proposed')).map((t) => ({
    key: `proposed:${t.id}`, id: String(t.id), name: clean(t.name) || titleCase(t.id), note: clean(t.note) || 'A new track and its track agent start only when you say yes. Not now leaves it out.',
    // Plan 037 Block 1: show how the proposed track and its agent would work before the owner agrees.
    aim: clean(t.aim) || '', branches: Array.isArray(t.branches) ? t.branches.map(clean).filter(Boolean) : [],
    profiles: Array.isArray(t.profiles) ? t.profiles.map(clean).filter(Boolean) : [],
    why: clean(t.why) || '', how: clean(t.how) || '', rules: Array.isArray(t.rules) ? t.rules.map(clean).filter(Boolean) : [],
    sources: Array.isArray(t.sources) ? t.sources.map(clean).filter(Boolean) : [],
  }))
  return { hax, tracks: trackRows, proposed }
}

/** Under the desk level 1: runs by day (today, yesterday, earlier), newest first, and the lead separately. */
export function runsByDay({ rows = [], leadId = null, now = Date.now() } = {}) {
  const sessions = Array.isArray(rows) ? rows : []
  const today = dayKey(now)
  const yesterday = dayKey(now - 24 * 60 * 60 * 1000)
  const buckets = { today: [], yesterday: [], earlier: [] }
  for (const r of sessions) {
    if (r.id === leadId) continue
    const bucket = r.day === today ? 'today' : r.day === yesterday ? 'yesterday' : 'earlier'
    buckets[bucket].push(r)
  }
  const order = ['today', 'yesterday', 'earlier']
  const labels = { today: "Today's work", yesterday: 'Yesterday', earlier: 'Earlier' }
  return order.map((key) => ({
    key, label: labels[key],
    rows: buckets[key].slice().sort((a, b) => (b.updatedAt - a.updatedAt) || String(a.id).localeCompare(String(b.id))),
  }))
}

/** The events inside a DSH event-window snapshot, without transient stream chunks. */
export function eventsOf(snapshot) {
  const entries = Array.isArray(snapshot?.entries) ? snapshot.entries : []
  const out = []
  for (const e of entries) {
    if (!e || e.type !== 'event' || !e.event) continue
    out.push(e.event)
  }
  return out
}

const textBlocks = (content) => {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.map((b) => (typeof b === 'string' ? b : (b && (b.type === 'text' || b.kind === 'text') ? String(b.text ?? '') : ''))).filter(Boolean).join('\n')
}

const iso = (ms) => { try { return Number.isFinite(ms) ? new Date(ms).toISOString() : '' } catch { return '' } }

/** Messages delivered between sessions or helpers, from the session's own log: inbox messages and reports. */
export function messagesBetween(events = [], { agentName = 'the agent', writer = 'Hax', answersTo = 'Hax' } = {}) {
  const out = []
  const seen = new Set()
  const push = (time, from, text, to = agentName) => {
    const cleanText = clean(text)
    if (!cleanText || /^<system-reminder>/i.test(cleanText) || /^Instructions from:/i.test(cleanText)) return
    if (/^The following workspace instructions/i.test(cleanText) || /^The following information describes your current session/i.test(cleanText)) return
    const key = `${time}|${from}|${cleanText.slice(0, 80)}`
    if (seen.has(key)) return
    seen.add(key)
    // 033 owner day: the whole message is kept; the desk shows the short form with "Show all".
    // A brief from Hax shows its first sentence; the commands it lists are behind "Show all".
    const first = from === writer ? (cleanText.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? '') : ''
    const short = first && first.length < cleanText.length ? clip(first, 260) : clip(cleanText, 260)
    out.push({ time: timeOf(time), from, to, text: short, ...(short !== cleanText ? { full: String(text).trim() } : {}) })
  }
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    const data = e.data ?? {}
    if (e.type === 'agent/inbox/spliced') {
      for (const m of Array.isArray(data.inserted) ? data.inserted : []) {
        const text = textBlocks(m?.content ?? m)
        if (!text) continue
        const from = /^Background subagent|^Subagent|^A subagent/i.test(clean(text)) ? 'Helper' : writer
        push(e.time, from, text)
      }
    } else if (e.type === 'agent/message' || e.type === 'session/message') {
      const text = textBlocks(data.content ?? data.message?.content ?? data.text)
      if (text) push(e.time, data.from ?? writer, text)
    } else if (e.type === 'assistant/message') {
      const text = textBlocks(data.message?.content ?? data.content)
      if (text) push(e.time, agentName, text, answersTo)
    }
  }
  return out.slice(0, 12)
}

/**
 * Plan 047 (walkthrough, 21 December): what came of a run, in its own last words. The last reply the agent wrote,
 * cut to its first two sentences, with the whole kept for Show all. Empty while the run is still working or wrote
 * nothing; the app never makes up an outcome.
 */
export function outcomeOf(events = []) {
  let last = ''
  for (const e of Array.isArray(events) ? events : []) {
    if (!e || typeof e !== 'object' || e.type !== 'assistant/message') continue
    const text = clean(textBlocks(e.data?.message?.content ?? e.data?.content))
    if (text && !/^<system-reminder>/i.test(text)) last = text
  }
  if (!last) return null
  const plainText = last.replace(/[#*`>_]+/g, '').replace(/\s+/g, ' ').trim()
  const sentences = plainText.match(/[^.!?]+[.!?]+(?=\s|$)/g) || [plainText]
  const short = clip(sentences.slice(0, 2).join(' ').trim(), 320)
  return { short, ...(short.length < plainText.length ? { full: last } : {}) }
}

/** The helpers and subagents a session used. */
export function helpersOf(events = []) {
  const out = []
  const seen = new Set()
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    if (e.type !== 'subagent/catalog' && e.type !== 'subagent/descriptor') continue
    const d = e.data ?? {}
    const label = clean(d.label ?? d.name ?? 'A helper')
    const name = clean(d.name ?? d.label ?? 'helper')
    if (seen.has(label)) continue
    seen.add(label)
    const bits = [clean(d.mode), clean(d.provider)].filter(Boolean)
    out.push({ name, what: bits.length ? `${label} · ${bits.join(' · ')}` : label })
  }
  return out.slice(0, 10)
}

/** Files the session's tool calls wrote or edited, from the event window. */
export function filesOf(events = []) {
  const out = []
  const seen = new Set()
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    if (e.type !== 'tool/call' && e.type !== 'tool/ptc-dispatch' && e.type !== 'tool/ptc-dispatch-start') continue
    const d = e.data ?? {}
    const name = String(d.name ?? '')
    if (!/(write|edit|apply_patch|multi_edit|create)/i.test(name)) continue
    const args = toolArgs({ ...d, args: d.arguments ?? d.args })
    const path = clean(args?.file_path ?? args?.path ?? args?.file ?? '')
    if (!path || seen.has(path)) continue
    seen.add(path)
    out.push(path)
  }
  return out.slice(0, 12)
}

/** Tool rows from the raw events when the task projection has no steps (for example a lead talk). */
function actionsFromEvents(events = []) {
  const out = []
  for (const e of events) {
    if (!e || typeof e !== 'object') continue
    const bridge = e.type === 'haxjobs/browser-action'
    if (!bridge && e.type !== 'tool/call' && e.type !== 'tool/ptc-dispatch') continue
    const d = e.data ?? {}
    const name = String(d.name ?? '')
    if (!name || name === 'run_code' || name === 'todo_write') continue
    const args = toolArgs({ ...d, args: d.arguments ?? d.args })
    let say = ''
    try { say = clean(toolSay(name, args)?.say) } catch { say = '' }
    if (!say) say = clean(String(name).replace(/^mcp__[a-z]+__/, '').replace(/[_-]+/g, ' ')) || 'Tool call'
    const failed = d.isError === true
    out.push({ say: clip(say, 120), failed, key: bridge ? `bridge:${d.id}:${say}:${failed}` : null })
  }
  // `tool/ptc-dispatch-start` and `tool/ptc-dispatch` share a subCallId; count each call once. Bridge events are
  // already one per call and keep their own ids, so two identical reads remain two visible steps.
  const uniq = []
  const seen = new Set()
  for (const a of out) {
    const key = a.key ?? `${a.say}|${a.failed}`
    if (seen.has(key)) continue
    seen.add(key)
    uniq.push(a)
  }
  return uniq.slice(0, 40)
}

/** What it did: the task projection's steps and actions, else the tool calls from the event window. */
export function stepsOf(task, events = []) {
  const steps = Array.isArray(task?.steps) ? task.steps : []
  if (steps.length) {
    return steps.map((s) => ({
      text: clean(s?.content ?? s?.text) || 'Step',
      status: s?.status === 'completed' ? 'done' : s?.status === 'in_progress' ? 'running' : 'todo',
      actions: groupActions((Array.isArray(s?.actions) ? s.actions : []).map((a) => ({
        verb: verbSay(a?.verb),
        // A command line is for the Raw trail; in words it is just "Ran a command".
        target: a?.verb === 'run' ? '' : plainTarget(a?.target),
        failed: a?.failed === true,
      }))),
      more: Number.isInteger(s?.more) ? s.more : 0,
    }))
  }
  const before = (Array.isArray(task?.before?.actions) ? task.before.actions : []).map((a) => {
    let say = ''
    try {
      const words = toolSay(`mcp__hj__${String(a?.verb ?? '')}`, { app_id: a?.target, contact_id: a?.target, name: a?.target })
      say = clean(words?.say)
    } catch { say = '' }
    if (!say) say = `${VERB_SAY[a?.verb] ?? titleCase(a?.verb ?? 'Worked')}${a?.target ? `: ${a.target}` : ''}`
    return { say: clip(say, 140), failed: a?.failed === true }
  })
  const actions = before.length ? before : actionsFromEvents(events)
  // One unlabelled step: the section heading already says what it did.
  return actions.length ? [{ text: '', status: 'done', actions, more: 0 }] : []
}

/**
 * Under the desk level 2: one session's detail, in words and (behind the switch) raw.
 */
export function detailOf({ row, events = [], trackName = null, rawTrail = false, isLead = false } = {}) {
  if (!row) return null
  const worker = row.worker ?? workerOf('hax')
  const agentName = row.agentName || (worker.kind === 'track' ? `${trackName ?? titleCase(worker.trackId)} agent` : 'Hax')
  const kindLine = worker.kind === 'track'
    ? `Track agent for ${trackName ?? titleCase(worker.trackId)}`
    : isLead ? 'Your lead and representative'
      : `Run under Hax${row.item ? ` · ${row.item}` : ''}`
  const steps = stepsOf(row.task, events)
  // The route a message shows: Hax writes to the run or the track agent; a run under Hax is not another Hax.
  const sessionName = worker.kind === 'track' ? agentName : (isLead ? 'Hax' : 'the run')
  // Who writes in and who the answer goes back to: you and Hax in the lead talk; Hax and the run or agent elsewhere.
  const messages = messagesBetween(events, isLead ? { agentName: 'Hax', writer: 'You', answersTo: 'You' } : { agentName: sessionName, writer: 'Hax', answersTo: 'Hax' })
  const team = helpersOf(events)
  const files = filesOf(events)
  const job = row.item && APP_ID.test(row.item) ? row.item : null
  const prompt = clean(row.task?.prompt)
  const trackLabel = trackName ?? (worker.kind === 'track' ? titleCase(worker.trackId) : null)
  const whatFor = worker.kind === 'track'
    ? `The ${agentName} for the ${trackLabel} track: it reads your record and watches this track's branches. Hax assigns work; anything that leaves asks you first.`
    : (isLead
      ? 'Your conversation with Hax: the morning, the one ask, and whatever you bring.'
      : (prompt ? clip(prompt, 520) : (job ? `The work on ${job}.` : (row.title ? `The work in this session: ${row.title}.` : 'The work in this session.'))))
  const whatMay = worker.kind === 'track'
    ? 'Read your folder and the sites for this track; run the checked tools your rules allow; stop and ask through Hax when a step needs your yes. Nothing is sent or submitted unless you named it.'
    : 'Read your folder and the sites you have allowed; run the checked tools your rules allow; stop and ask when a step needs your yes. Nothing is sent or submitted unless you named it.'
  // The raw trail is a power view, not a download: show the latest events, capped by count and size, and say when the
  // log is longer than what is drawn.
  const RAW_EVENTS = 220
  const RAW_CHARS = 120000
  const allLines = events.map((e) => JSON.stringify({ seq: e.seq, at: iso(e.time), type: e.type, data: e.data }))
  let kept = allLines.slice(-RAW_EVENTS)
  let rawText = kept.join('\n')
  while (rawText.length > RAW_CHARS && kept.length > 1) {
    kept = kept.slice(Math.max(1, Math.ceil(kept.length / 8)))
    rawText = kept.join('\n')
  }
  if (rawText.length > RAW_CHARS) rawText = `${rawText.slice(0, RAW_CHARS)}\n…`
  const rawTruncated = kept.length < events.length || rawText.length >= RAW_CHARS
  return {
    id: row.id, title: row.title, agentName, kindLine, worker, preset: row.preset,
    state: row.state, stateText: row.failed ? 'Did not finish' : (RUN_WORD[row.state] ?? 'Done'), failed: row.failed === true,
    canStop: row.state === 'running',
    canResume: row.state === 'stopped',
    startedAt: row.startedAt ? iso(row.startedAt) : null,
    updatedAt: row.updatedAt ? iso(row.updatedAt) : null,
    whatFor, whatMay, steps, messages, team, files, job,
    outcome: row.state === 'running' ? null : outcomeOf(events),
    raw: { lineCount: events.length, text: rawText, shown: rawTrail, shownCount: kept.length, truncated: rawTruncated },
    underHood: {
      sessionId: row.id, agent: agentName, preset: row.preset,
      started: row.startedAt ? iso(row.startedAt) : null,
      steps: row.stepCount, actions: row.actionCount,
      tokens: row.tokens,
      updated: row.updatedAt ? iso(row.updatedAt) : null,
    },
  }
}

// 033 distill: the watch row on Under the desk and the watch sheet say when it last looked in the same words.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const londonToday = () => { try { return dateFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date()) } catch { return '' } }

/** When the watch last looked, in words: the time today, else "14 Dec 20:00". */
export function watchClock(w, today = londonToday()) {
  if (!w || !w.last_run) return ''
  const day = String(w.last_day ?? '')
  const time = String(w.last_run_when ?? '')
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  if (!m || day === today) return time || 'today'
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]}${time ? ` ${time}` : ''}`
}
