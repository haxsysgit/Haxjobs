// Today: what the agent needs from its client, and what it did (haxjobs/PRODUCT_DESIGN.md draft 3, sections 3 to 6).
//
// One read for HaxApp's Today page. It adds nothing new to the record: the consultations come from the queue
// (`nextSteps`), the owner's open actions and the questions in the handoff; the report comes from the timeline's last
// day. Each consultation is short on purpose (owner, 2026-12-01: "less text wall please"): a kind, a title, one line of
// why, a deadline, and the answers the client can give.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { effective, readTimeline, roleStates } from './timeline.mjs'
import { nextSteps } from './next.mjs'
import { readHandoff } from './state.mjs'
import { snoozedNeedIds, acceptedOfferIds } from './needs-state.mjs'

export const KINDS = Object.freeze({
  get_ready: 'Get ready',
  go_ahead: 'Go ahead?',
  your_turn: 'Your turn',
  tell_me: 'Tell me',
  news: 'News',
  is_this_right: 'Is this right?',
})
export const MAIN = 4 // shown at once; the rest fold under "more"
const MORE_CAP = 12
const WHY_MAX = 120

const MEETING = { interview: 'Interview', intro_call: 'Intro call' }

/** Cut text to one plain sentence of at most `max` characters, at a word. */
export function oneLine(text, max = WHY_MAX) {
  if (!text) return null
  let t = String(text).replace(/\*\*|__|`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s*\([^)]*\/[^)]*\)/g, '').replace(/\s+/g, ' ').trim()
  const stop = t.search(/[.!?](\s|$)/)
  if (stop > 0) t = t.slice(0, stop + 1)
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}...`
}

/** The first of a fit's reasons, as one line: why this role fits the client. */
export function fitWhy(root, appId) {
  const assess = join(paths(root).applications, appId, 'assess.md')
  const file = existsSync(assess) ? assess : join(paths(root).applications, appId, 'fit.md')
  if (!existsSync(file)) return null
  const text = readFileSync(file, 'utf8')
  const section = text.split(/^## /m).find((s) => /^(The three reasons|Reasons|Why)/i.test(s))
  const first = section?.split('\n').find((l) => /^\s*(1\.|-)\s+\S/.test(l))
  return first ? oneLine(toClient(first.replace(/^\s*(1\.|-)\s+/, ''))) : null
}

/** A fit's note about the person, said to the person: no rule numbers or tool names, "you" for "he". */
export function toClient(text) {
  return String(text)
    .replace(/^Every gate passes:\s*/i, '')
    .replace(/^the job data gives\s*/i, '')
    .replace(/,?\s*which clears.*?(?=[.;](?:\s|$)|$)/i, '')
    .replace(/\s*\((?:person rules|rule|hj |the posting gate|targeting)[^)]*\)/gi, '')
    .replace(/\bhe has\b/g, 'you have').replace(/\bHe has\b/g, 'You have')
    .replace(/\bhe is\b/g, 'you are').replace(/\bHe is\b/g, 'You are')
    .replace(/\bhe was\b/g, 'you were').replace(/\bHe was\b/g, 'You were')
    .replace(/\bhe\b/g, 'you').replace(/\bHe\b/g, 'You')
    .replace(/\bhis\b/g, 'your').replace(/\bHis\b/g, 'Your').replace(/\bhim\b/g, 'you')
    // 033 owner day: the agent's own words for its records read as the person's.
    .replace(/\bthe app_id is the agent's guess\b/gi, 'Hax guessed which job it is')
    .replace(/\bapp_id\b/g, 'job')
    .replace(/\bthe agent's\b/g, "Hax's").replace(/\bThe agent's\b/g, "Hax's")
    .replace(/\bthe agent\b/g, 'Hax').replace(/\bThe agent\b/g, 'Hax')
    .replace(/^\w/, (c) => c.toUpperCase())
}

/** A short title: the first clause, cut at a word, no trailing dots. */
export function shortTitle(text, max = 76) {
  let t = String(text).replace(/\s+/g, ' ').trim().split(/\.\s|:\s/)[0].replace(/\.+$/, '')
  if (t.length > max) {
    // 033 owner day: cut at the last natural break (a comma, a bracket, " for ") rather than mid-phrase ("for Evening").
    const head = t.slice(0, max)
    const brk = Math.max(...[', ', ' (', ' for ', ' about ', ' with ', ' at ', ' on '].map((b) => head.lastIndexOf(b)))
    t = brk > max * 0.4 ? head.slice(0, brk) : head.slice(0, head.lastIndexOf(' '))
  }
  return t.replace(/[,;(]\s*$/, '').trim()
}

const roleName = (r) => [r?.company, r?.role].filter(Boolean).join(', ') || null

/** When a deadline falls, said the way a person says it. */
export function whenLabel(due, now = new Date()) {
  if (!due) return null
  const d = new Date(/Z$|[+-]\d\d:?\d\d$/.test(due) ? due : `${due}Z`)
  if (Number.isNaN(d.getTime())) return null
  const day = (x) => Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate())
  const days = Math.round((day(d) - day(now)) / 86400000)
  const hhmm = d.toISOString().slice(11, 16)
  const midnight = hhmm === '00:00'
  if (d < now) {
    const ago = Math.max(1, Math.round((now - d) / 86400000))
    return ago === 1 ? 'Overdue since yesterday' : `Overdue ${ago} days`
  }
  if (midnight && days === 1) return 'By midnight'
  if (days === 0) return `Today ${hhmm}`
  if (days === 1) return `Tomorrow ${hhmm}`
  // Plan 047 (owner, 21 December: "cant just put the name of a day there"): a day name always carries its date.
  const name = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '')
  return days < 7 ? `${name}${midnight ? '' : ` ${hhmm}`}` : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

// Plan 017k: an answer is an operation (`op`, run by hj op through the app's route), a paper to open (`open`), or, until
// an operation exists for it, a sentence for Hax (`reply`).
const answer = (label, reply, primary = false, extra = {}) => ({ label, reply, primary, ...extra })
const op = (name, app_id) => ({ op: { name, app_id } })
const PREP = 'interview.md'
const hasPaper = (root, appId, file) => existsSync(join(paths(root).applications, appId, file))
/** Send it stays a message to Hax (sending needs a browser); Later and Not this one are operations. */
/** A role card's glance line: when it closes and what the person is asked to do, in one sentence each. */
function roleAsk(due, ask, now) {
  const when = due ? whenLabel(due, now) : null
  if (!when) return ask
  const closes = /^Overdue/.test(when) ? 'The closing date has passed.' : when === 'By midnight' ? 'Closes at midnight tonight.' : `Closes ${when.replace(/ 00:00$/, '')}.`
  return `${closes} ${ask}`
}

/**
 * Plan 047 (hardcoded pass, item 17): Hax's own line for a role, the newest note it left on Needs you about that role
 * (foryou_tell with the app id) in the last week. The code's sentence is only a stand-in until Hax has written one.
 */
const HAX_LINE_DAYS = 7
export function haxLines(root, now = new Date()) {
  const out = new Map()
  let raw = ''
  try { raw = readFileSync(join(root, 'campaign', 'foryou.jsonl'), 'utf8') } catch { return out }
  const cut = now.getTime() - HAX_LINE_DAYS * 86400000
  for (const text of raw.split('\n')) {
    if (!text.trim()) continue
    let l
    try { l = JSON.parse(text) } catch { continue }
    if (l?.event !== 'update/added' || l.by !== 'hax' || !l.app_id || typeof l.text !== 'string') continue
    const ms = Date.parse(l.ts)
    if (!Number.isFinite(ms) || ms < cut) continue
    const was = out.get(l.app_id)
    if (!was || was.ms <= ms) out.set(l.app_id, { ms, text: l.text.trim() })
  }
  return new Map([...out].map(([k, v]) => [k, v.text]))
}

const goAhead = (appId) => [answer('Send it', `I name ${appId} for sending.`, true), answer('Later', null, false, op('later', appId)), answer('Not this one', null, false, op('not_for_me', appId))]

/** The consultations, most pressing first: meetings, then roles to name, then the client's own actions, then questions. */
export function consultations(root, { now = new Date(), steps = null, roles = null } = {}) {
  const queue = steps ?? nextSteps(root, { now }).steps
  const byId = roles ?? new Map()
  const out = []
  const seen = new Set()
  const said = haxLines(root, now)
  for (const s of queue) {
    const r = byId.get(s.app_id)
    const name = roleName(r) ?? s.app_id
    if (s.state === 'replied') {
      const k = r?.reply?.kind ?? null
      if (MEETING[k]) {
        out.push({ id: s.app_id, app_id: s.app_id, kind: 'get_ready', title: `${MEETING[k]} with ${r?.company ?? name}`, why: r?.role ?? null, due: s.due,
          answers: [
            ...(hasPaper(root, s.app_id, PREP)
              ? [answer('Open your prep', null, true, { open: PREP }), answer('Prepare again', null, false, op('prepare_interview', s.app_id))]
              : [answer('Prepare me', null, true, op('prepare_interview', s.app_id))]),
            answer("I can't make it", `I can't make the ${MEETING[k].toLowerCase()} with ${name} (${s.app_id}). Ask them for another slot, and check with me first.`)] })
      } else if (k === 'task' || k === 'offer') {
        out.push({ id: s.app_id, app_id: s.app_id, kind: 'your_turn', title: k === 'offer' ? `An offer from ${r?.company ?? name}` : `A task from ${r?.company ?? name}`, why: r?.role ?? null, due: s.due,
          answers: [answer('Show me', `Show me the ${k} from ${r?.company ?? name} (${s.app_id}) and what it needs.`, true)] })
      } else continue
      seen.add(s.app_id)
    } else if (s.state === 'to_send' && existsSync(join(paths(root).applications, s.app_id, 'assess', 'score.json')) && !hasPaper(root, s.app_id, 'SEND.md')) {
      out.push({ id: s.app_id, app_id: s.app_id, kind: 'prepare_role', title: name, why: roleAsk(s.due, said.get(s.app_id) ?? 'Hax can prepare the application for you to read first.', now), ...(said.has(s.app_id) ? { said_by: 'hax' } : {}), detail: fitWhy(root, s.app_id), due: s.due,
        answers: [answer('Prepare this role', null, true, op('prepare_role', s.app_id)), answer('Later', null, false, op('later', s.app_id))] })
      seen.add(s.app_id)
    } else if (s.state === 'to_send' && /waiting for the owner to name it/.test(s.step)) {
      out.push({ id: s.app_id, app_id: s.app_id, kind: 'go_ahead', title: name, why: roleAsk(s.due, said.get(s.app_id) ?? 'Your application is ready for you to read and send.', now), ...(said.has(s.app_id) ? { said_by: 'hax' } : {}), detail: fitWhy(root, s.app_id), due: s.due,
        answers: goAhead(s.app_id) })
      seen.add(s.app_id)
    }
  }
  for (const a of ownerActions(root)) {
    if (a.app_id && seen.has(a.app_id)) continue
    const ready = /^Ready to send/i.test(a.what)
    // 017k: a role put aside or kept for later leaves Today with its actions; a send for a role no longer to send too.
    const st = a.app_id ? byId.get(a.app_id)?.state : null
    if (st === 'held' || st === 'saved' || (ready && st && st !== 'to_send')) continue
    const title = shortTitle(a.what.replace(/^Ready to send:\s*/i, ''))
    const rest = a.what.slice(a.what.indexOf('. ') + 2)
    // 033 owner day: an interview or meeting to attend whose time has passed is not overdue; it asks how it went.
    const dueIso = a.deadline ? `${a.deadline.replace(' ', 'T')}:00Z` : null
    if (!ready && /^attend\b/i.test(a.what) && dueIso && Date.parse(dueIso) < now.getTime()) {
      const thing = title.replace(/^attend\s+/i, '')
      out.push({ id: `action:${a.app_id || title}`, app_id: a.app_id || null, kind: 'your_turn', title: `How did ${thing} go?`,
        why: null, detail: toClient(a.what).replace(/\s+/g, ' ').trim(), due: dueIso, link: a.link || null, event_past: true,
        answers: [answer('It went ahead', `Done: ${title}. It went ahead.`, true), answer("It didn't happen", `${title}: it did not happen.`, false)] })
      continue
    }
    out.push({ id: `action:${a.app_id || title}`, app_id: a.app_id || null, kind: ready ? 'go_ahead' : 'your_turn', title,
      why: ready ? null : oneLine(toClient(rest)), due: a.deadline ? `${a.deadline.replace(' ', 'T')}:00Z` : null, link: a.link || null,
      // 033 owner day: the whole errand as written, for the person who opens it; why stays the one-line glance.
      detail: ready ? null : toClient(a.what).replace(/\s+/g, ' ').trim(),
      answers: ready ? goAhead(a.app_id)
        : [answer("I've done it", `Done: ${title}.`, true), answer('Tomorrow', `I'll do it tomorrow: ${title}.`)] })
  }
  for (const q of readHandoff(root)?.questions ?? []) {
    out.push({ id: `q:${q}`, app_id: null, kind: 'tell_me', title: oneLine(q, 100), why: null, due: null, answers: [answer('Answer', `About "${q}": `, true)] })
  }
  return out
}

/** Every open owner action, soonest first (the brief shows only the first three). */
function ownerActions(root) {
  const file = paths(root).ownerActions
  if (!file || !existsSync(file)) return []
  const items = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const hit = line.match(/^- \[ \] (.+)$/)
    if (!hit) continue
    const [deadline = '', app_id = '', what = '', link = ''] = hit[1].split(' | ').map((s) => s.trim())
    items.push({ deadline, app_id, what, link })
  }
  return items.sort((a, b) => a.deadline.localeCompare(b.deadline))
}

/** Order: what has a future deadline, soonest first; then what has none; then what is overdue, least overdue first. */
export function order(list, now = new Date()) {
  const t = (c) => (c.due ? new Date(/Z$/.test(c.due) ? c.due : `${c.due}Z`).getTime() : NaN)
  const band = (c) => (Number.isNaN(t(c)) ? 1 : t(c) >= now.getTime() ? 0 : 2)
  const meeting = (c) => (c.kind === 'get_ready' ? 0 : 1)
  return [...list].sort((a, b) => band(a) - band(b) || meeting(a) - meeting(b)
    || (band(a) === 2 ? t(b) - t(a) : (t(a) || 0) - (t(b) || 0)))
}

/** What the agent did in the last day, as counts and names. */
export function report(events, roles, { now = new Date(), hours = 24 } = {}) {
  const since = new Date(now.getTime() - hours * 3600000).toISOString()
  const recent = effective(events).filter((e) => (e.ts ?? '') >= since)
  const company = (id) => roles.get(id)?.company ?? id
  const scoredByRole = new Map()
  for (const e of recent.filter((e) => e.event === 'role/scored')) {
    const prior = scoredByRole.get(e.app_id)
    if (!prior || String(e.ts ?? '') >= String(prior.ts ?? '')) scoredByRole.set(e.app_id, e)
  }
  const scored = [...scoredByRole.values()]
  const verdict = (v) => scored.filter((e) => e.verdict === v)
  const replies = recent.filter((e) => e.event === 'response/received')
  const of = (k) => replies.filter((e) => e.kind === k).map((e) => company(e.app_id))
  return {
    since,
    roles: { found: scored.length, fit: verdict('APPLY').map((e) => roleName(roles.get(e.app_id)) ?? e.app_id), maybe: verdict('MAYBE').length, passed: verdict('SKIP').length },
    replies: { total: replies.length, interviews: of('interview').concat(of('intro_call')), rejections: of('rejection'), acknowledged: of('acknowledged'), tasks: of('task') },
    sent: recent.filter((e) => e.event === 'application/submitted').map((e) => company(e.app_id)),
  }
}

/** Today, in one read. */
export function today(root, { now = new Date() } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const states = roleStates(events, now, { joined: true })
  const roles = new Map((Array.isArray(states) ? states : Object.values(states)).map((r) => [r.app_id, r]))
  const next = nextSteps(root, { now })
  const snoozed = snoozedNeedIds(root, now)
  const accepted = acceptedOfferIds(root)
  const kept = consultations(root, { now, steps: next.steps, roles }).filter((c) => {
    if (c.app_id && accepted.has(c.app_id) && c.kind === 'your_turn' && /\boffer\b/i.test(String(c.title ?? ''))) return false
    const needIds = [c.id, `today:${c.id}`, c.app_id, c.app_id ? `today:${c.app_id}` : null].filter(Boolean)
    return !needIds.some((id) => snoozed.has(String(id)))
  })
  const all = order(kept, now)
    .map((c) => ({ ...c, kind_label: KINDS[c.kind], when: whenLabel(c.due, now) }))
  const drafts = new Map()
  for (const s of next.steps.filter((x) => x.state === 'to_send' && /draft and pack/.test(x.step))) {
    const n = roleName(roles.get(s.app_id)) ?? s.app_id
    drafts.set(n, (drafts.get(n) ?? 0) + 1)
  }
  const upcoming = [...drafts].slice(0, 2).map(([n, k]) => `Draft and pack ${n}${k > 1 ? ` (${k})` : ''}`)
  return {
    at: now.toISOString(),
    person: (paths(root).person?.full_name ?? '').split(' ')[0] || null,
    consultations: all.slice(0, MAIN),
    more: all.slice(MAIN, MAIN + MORE_CAP),
    more_total: Math.max(0, all.length - MAIN),
    report: report(events, roles, { now }),
    next: upcoming,
    standing: { waiting: next.counts?.waiting ?? 0, replied: next.counts?.replied ?? 0, to_send: next.counts?.to_send ?? 0 },
  }
}

export function asTodayText(t) {
  const lines = [`Today, ${t.at.slice(0, 16).replace('T', ' ')} UTC. ${t.consultations.length + t.more_total} things need you.`]
  for (const c of [...t.consultations, ...t.more]) lines.push(`  ${c.when ? `[${c.when}] ` : ''}${c.kind_label} ${c.title}${c.why ? `: ${c.why}` : ''}`)
  const r = t.report
  lines.push(`Last day: ${r.roles.found} roles scored (${r.roles.fit.length} fit, ${r.roles.maybe} maybe, ${r.roles.passed} passed); ${r.replies.total} replies (${r.replies.rejections.length} no, ${r.replies.interviews.length} interviews, ${r.replies.acknowledged.length} acknowledged).`)
  if (t.next.length) lines.push(`Next: ${t.next.join('; ')}.`)
  lines.push(`${t.standing.waiting} out and waiting, ${t.standing.replied} replies to act on.`)
  return lines.join('\n')
}
