// Plan 047 step 4: what the Team page draws. One read of the records: the jobs as they stand, what each agent did
// with them over the last thirty days, and what the agents said to each other. Nothing is stored and nothing is guessed: a job nobody on the team has is Hax's,
// and a part of an application counts as done only when its file or its timeline line exists.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { readRoster } from '../../../../hj/lib/agents.mjs'
import { readJobClaim } from '../../../../hj/lib/jobclaim.mjs'
import { readJobs } from '../../../../hj/lib/jobteam.mjs'
import { agentName } from '../../../../hj/lib/roles.mjs'
import { paths } from '../../../../hj/lib/root.mjs'
import { readRecord } from '../../../../hj/lib/teamrecord.mjs'
import { foundJobs } from '../../../../hj/lib/team-life.mjs'
import { senderOf } from '../../../../hj/lib/teamtalk.mjs'
import { joinedEvents, readTimeline, roleStates } from '../../../../hj/lib/timeline.mjs'
import { dayOf } from './rollover.mjs'
import { zoneFor } from '../../../../hj/lib/place.mjs'

export const TEAM_DAY_SCHEMA = 'hax.teamday/2'
/** The five parts every application goes through, in order; the page draws one line of the sheet for each. */
export const PARTS = Object.freeze(['advert', 'checked', 'cv', 'packed', 'sent'])
/** How far back the story on the page goes. */
export const STORY_DAYS = 30
const GAP = 45 * 60e3
const DAY = 86400e3

const orNone = (fn, none) => { try { return fn() } catch { return none } }
const nameOf = (r) => ({ company: r?.company ?? null, role: r?.role ?? null })

/** Who each job belongs to, read once: the same rule as roles.ownerOf, or for a job not started, who will get it. */
export function jobOwners(root, { now = new Date(), found: given = null } = {}) {
  const roster = orNone(() => readRoster(root).agents, []).filter((a) => a.state !== 'removed')
  const onTeam = new Set(roster.map((a) => a.id)), listed = new Map(roster.flatMap((a) => a.owned_jobs.map((j) => [j, a.id])))
  const ledger = new Map(orNone(() => readJobs(root).jobs, []).map((j) => [j.app_id, j]))
  const found = new Map((given ?? orNone(() => foundJobs(root, { now }), [])).map((j) => [j.app_id, agentName(j.agent)]))
  return {
    ledger, onTeam,
    of: (id) => {
      const job = ledger.get(id), agent = job ? agentName(job.agent) : 'hax'
      if (agent !== 'hax') return onTeam.has(agent) ? agent : 'hax'
      return (!job || job.state === 'unassigned' ? listed.get(id) : null) ?? found.get(id) ?? 'hax'
    },
  }
}

function partsOf(dir, { scored, staged, sent }) {
  if (sent) return PARTS.map(() => true)
  const has = (name) => existsSync(join(dir, name))
  return [has('posting.md'), scored, has('cv.md') || has('send'), staged || has('SEND.md'), false]
}

const NO = new Set(['rejection'])
const SILENT = new Set(['acknowledged', 'no_response'])
/** What an event was, for the story: checked, got ready, sent, an employer's no, or an employer who wants to talk. */
function kindOf(e) {
  if (e.event === 'role/scored') return 'check'
  if (e.event === 'application/staged') return 'pack'
  if (e.event === 'application/submitted') return 'send'
  if (e.event === 'interview/scheduled') return 'yes'
  if (e.event === 'response/received' && !SILENT.has(e.kind)) return NO.has(e.kind) ? 'no' : 'yes'
  return null
}

/**
 * The last thirty days as a few items per agent per day, oldest first. An agent that checked eleven jobs on a Tuesday did
 * one thing, not eleven; today is told in sittings, so the morning and the afternoon stay apart. A job got ready and sent
 * on the same earlier day is only told as sent.
 */
function storyOf(events, record, { owners, today, since, until, zone }) {
  const items = [], open = new Map()
  for (const e of events) {
    const arrived = e.event === 'response/received' && typeof e.arrived_at === 'string' && Number.isFinite(Date.parse(e.arrived_at)) ? e.arrived_at : null
    const kind = kindOf(e), at = kind === 'send' ? e.submitted_at ?? e.ts : (arrived ?? e.ts), t = Date.parse(at)
    if (!kind || !e.app_id || !(t >= since && t <= until)) continue
    const day = dayOf(at, zone), from = owners.of(e.app_id), key = `${day} ${from} ${kind}`, last = open.get(key)
    if (last && (day !== today || t - Date.parse(last.until) <= GAP)) {
      if (!last.jobs.includes(e.app_id)) last.jobs.push(e.app_id)
      if (at > last.until) last.until = at
      if (kind === 'yes') last.replies[e.app_id] = e.kind ?? 'interview'
      continue
    }
    const item = { id: `${kind}-${from}-${at}`, kind, day, at, until: at, from, jobs: [e.app_id], ...(kind === 'yes' ? { replies: { [e.app_id]: e.kind ?? 'interview' } } : {}) }
    open.set(key, item); items.push(item)
  }
  for (const pack of items.filter((i) => i.kind === 'pack' && i.day !== today)) {
    const gone = new Set(items.filter((i) => i.kind === 'send' && i.day === pack.day).flatMap((i) => i.jobs))
    pack.jobs = pack.jobs.filter((id) => !gone.has(id))
  }
  const talk = record.filter((e) => Date.parse(e.at) >= since && Date.parse(e.at) <= until).map((e) => ({
    id: e.id, kind: e.kind === 'handover' ? 'hand' : e.marks.length ? 'msg' : 'note', day: dayOf(e.at, zone), at: e.at, until: e.at, from: senderOf(e),
    to: e.marks.map(agentName), text: e.text, jobs: e.about ? [e.about] : [], ...(e.data?.handover ? { how: e.data.handover } : {}),
  }))
  return [...items.filter((i) => i.jobs.length), ...talk].sort((a, b) => a.day.localeCompare(b.day) || a.until.localeCompare(b.until) || a.id.localeCompare(b.id))
}

export function readTeamDay(root, { now = new Date(), found = null } = {}) {
  const zone = zoneFor(root)
  const today = dayOf(now, zone), until = now.getTime(), since = until - STORY_DAYS * DAY
  // One hiring is one job: lines of an application carried on in a newer posting are told under the newer one.
  const events = joinedEvents(orNone(() => readTimeline(paths(root).timeline).events, []))
  const record = orNone(() => readRecord(root), [])
  const owners = jobOwners(root, { now, found })
  const byId = new Map(roleStates(events, now).map((r) => [r.app_id, r]))
  const scored = new Set(events.filter((e) => e.event === 'role/scored').map((e) => e.app_id))

  const jobs = []
  for (const r of byId.values()) {
    const ledger = owners.ledger.get(r.app_id), staged = r.state === 'to_send' && r.staged
    const group = r.state === 'to_send' ? 'open' : r.state === 'waiting' || r.state === 'replied' ? 'wait'
      : r.state === 'closed' && until - Date.parse(r.latest?.ts) <= 7 * DAY ? 'done' : null
    if (!group) continue
    const preparing = staged || ['preparing', 'ready', 'applying'].includes(ledger?.state)
    const claim = group === 'open' ? orNone(() => readJobClaim(root, r.app_id, { now }), null) : null
    const stage = r.state === 'to_send' ? (preparing || claim ? 2 : 1) : r.state === 'waiting' ? 3 : r.sent_at ? 4 : 1
    jobs.push({
      app_id: r.app_id, ...nameOf(r), agent: owners.of(r.app_id), group, stage,
      yours: staged, working: Boolean(claim), found: r.app_id.slice(0, 10),
      next: group === 'open' && !staged ? ledger?.next ?? null : null,
      reply: r.reply?.kind ?? (r.reply ? 'interview' : null), outcome: r.latest?.event === 'outcome/recorded' ? r.latest.outcome : null,
      sent_at: r.sent_at ?? null, at: r.latest?.ts ?? null,
      parts: partsOf(join(paths(root).applications ?? join(root, 'campaign', 'applications'), r.app_id), { scored: scored.has(r.app_id), staged, sent: Boolean(r.sent_at) }),
    })
  }
  // Being worked on first, then what an employer has answered, then the newest.
  jobs.sort((a, b) => Number(b.working) - Number(a.working) || (a.group === 'wait' && b.group === 'wait' ? b.stage - a.stage : 0) || String(b.at ?? '').localeCompare(String(a.at ?? '')))

  const story = storyOf(events, record, { owners, today, since, until, zone })
  // Names for every job the story mentions, and what the last check of each made of it, so no line shows a file's name.
  const verdicts = new Map(events.filter((e) => e.event === 'role/scored').map((e) => [e.app_id, e])), named = {}
  const checked = new Set(story.filter((i) => i.kind === 'check').flatMap((i) => i.jobs))
  for (const id of new Set(story.flatMap((i) => i.jobs))) {
    const v = checked.has(id) ? verdicts.get(id) : null
    named[id] = { ...nameOf(byId.get(id) ?? owners.ledger.get(id) ?? v), agent: owners.of(id), ...(v ? { kept: v.verdict !== 'SKIP', why: [v.reason, v.note].find((x) => typeof x === 'string' && x.trim())?.slice(0, 200) ?? null } : {}) }
  }
  // Every job an agent has, including ones held or saved, so a question about one reaches the right agent.
  const theirs = Object.fromEntries([...new Set([...byId.keys(), ...owners.ledger.keys()])].map((id) => [id, owners.of(id)]).filter(([, a]) => a !== 'hax'))
  return { schema: TEAM_DAY_SCHEMA, today, story, jobs, named, theirs }
}

/** What one chat used on a day, from its own log: the model, words in and out (in tokens) and how full the chat is. */
export function chatUsage(events, day, zone = 'UTC') {
  let model = null, room = null, full = null, read = 0, written = 0, replies = 0
  for (const e of Array.isArray(events) ? events : []) {
    if (e?.type === 'request/context') { model = e.data?.model ?? model; room = Number(e.data?.contextWindow) || room }
    const u = e?.type === 'assistant/message' ? e.data?.usage : null
    if (!u) continue
    const into = (Number(u.inputTokens) || 0) + (Number(u.cacheReadTokens) || 0) + (Number(u.cacheWriteTokens) || 0), out = Number(u.outputTokens) || 0
    if (into) full = into + out
    if (dayOf(e.time, zone) !== day) continue
    read += into; written += out; replies += 1
  }
  return { model, read, written, replies, full: full && room ? Math.min(100, Math.round((full / room) * 100)) : null }
}
