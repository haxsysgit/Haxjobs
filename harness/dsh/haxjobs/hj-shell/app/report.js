// Plan 033: the folded report seat's pure shaping. There is no report read yet, so the seat speaks only from the
// existing reads (watch, foryou, today, jobsNew): what the watch recorded today or last, what roles are new to check,
// what was scored, replied or sent in the last day, and what waits on the person. Nothing is invented; a read that is
// missing or failed simply contributes no line. `shapeReport` is pure so it is tested on fixtures.
import { shapeForyou } from './foryou.js'
import { watchClock } from './v3/team.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const num = (value) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : null
}
const strList = (value) => (Array.isArray(value) ? value.map(clean).filter(Boolean) : [])
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const rowLabel = (row) => {
  const company = clean(row?.company) || clean(row?.employer)
  const role = clean(row?.role) || clean(row?.title)
  if (company && role) return `${company} (${role})`
  return role || company || clean(row?.app_id)
}

/**
 * Shape the quiet report line and its opened lines from existing reads.
 * States stay distinct: `loading` (no read back yet), `not_yet` (no watch look recorded), `quiet` (looked, nothing
 * new), `waiting` (found/work waits on the person), `changed` (something new is recorded).
 */
export function shapeReport({ watch = null, foryou = null, today = null, jobsNew = null, network = null, loaded = true, errors = {} } = {}) {
  const anyRead = Boolean(watch || foryou || today || jobsNew || network)
  const loading = loaded === false && !anyRead
  const shapedForyou = shapeForyou(foryou)
  const needs = shapedForyou.counts.needs
  const urgent = shapedForyou.counts.urgent
  const unread = shapedForyou.counts.updates_unread

  const record = watch && typeof watch.today === 'object' && watch.today && typeof watch.today.record === 'object' ? watch.today.record : null
  const watchFound = record ? num(record.found) : null
  const boards = num(record?.read?.boards)
  const matching = num(record?.matching)
  const lastLook = watch?.last_run ? watchClock(watch) : [clean(watch?.last_day), clean(watch?.last_run_when)].filter(Boolean).join(' ')
  const looked = Boolean(record || watch?.last_run || lastLook)
  const lastFound = num(watch?.last_found)

  const rows = Array.isArray(jobsNew?.rows) ? jobsNew.rows.filter((row) => row && typeof row === 'object') : []
  const jobsCount = rows.length
  const jobNames = rows.map(rowLabel).filter(Boolean).slice(0, 3)

  const report = today && typeof today.report === 'object' && today.report ? today.report : null
  const scored = report ? num(report.roles?.found) : null
  const fitAll = strList(report?.roles?.fit)
  const fit = fitAll.slice(0, 3)
  const maybe = report ? num(report.roles?.maybe) : null
  const passed = report ? num(report.roles?.passed) : null
  const replyTotal = report ? num(report.replies?.total) : null
  const interviews = strList(report?.replies?.interviews)
  const rejections = strList(report?.replies?.rejections)
  const acknowledged = strList(report?.replies?.acknowledged)
  const sent = strList(report?.sent)
  const ways = Array.isArray(network?.ways) ? network.ways.filter((w) => w && typeof w === 'object') : []
  const openWays = ways.filter((w) => w.state === 'open')
  const talkingWays = openWays.filter((w) => w.talking === true)
  const overdueWays = openWays.filter((w) => w.overdue === true)
  const checks = watch && typeof watch === 'object' && watch.checks && typeof watch.checks === 'object' ? watch.checks : null
  const doneCount = (c) => (num(c?.checked) ?? 0) + (num(c?.failed) ?? 0) + (num(c?.put_aside_cheap) ?? 0)
  const checksToday = checks?.today && doneCount(checks.today) > 0 ? checks.today
    : checks?.last && doneCount(checks.last) > 0 ? checks.last : null
  const activeChecks = num(checks?.active_count) ?? 0

  const talkingWords = talkingWays.slice(0, 3).map((w) => {
    const who = Array.isArray(w.talking_names) && w.talking_names[0] ? clean(w.talking_names[0]) : null
    const company = clean(w.company)
    if (who && company) return `${who} at ${company}`
    return who || company || 'a contact'
  }).join(', ') + (talkingWays.length > 3 ? ', …' : '')

  const lines = []
  if (record) {
    let text
    if (watchFound !== null) {
      const bits = [`${plural(watchFound, 'new role')} in today's inbox`]
      if (boards !== null && boards > 0) bits.push(`${plural(boards, 'board')}`)
      text = bits.join(' from ')
    } else {
      text = boards !== null && boards > 0 ? `looked at ${plural(boards, 'board')} today` : 'looked at the boards today'
    }
    lines.push({
      key: 'watch',
      label: 'The watch today',
      text: `${text}${matching !== null && watchFound !== null && matching > watchFound ? `, ${matching} matching` : ''}`,
    })
  } else if (looked && watch?.in_use !== false) {
    const bits = [`last looked ${lastLook || 'earlier'}`]
    if (lastFound !== null) bits.push(lastFound > 0 ? `${plural(lastFound, 'new role')}` : 'nothing new')
    lines.push({ key: 'watch', label: 'The watch', text: bits.join(', ') })
  } else if (watch && watch.in_use !== false) {
    lines.push({ key: 'watch', label: 'The watch', text: 'no look recorded yet' })
  }

  if (jobsCount) {
    lines.push({
      key: 'jobs',
      label: 'In Jobs, to decide',
      text: `${plural(jobsCount, 'new role')}${jobNames.length ? `: ${jobNames.join('; ')}${jobsCount > jobNames.length ? `; +${jobsCount - jobNames.length} more` : ''}` : ''}`,
    })
  }

  if (checksToday || activeChecks > 0) {
    const parts = []
    if (checksToday) {
      const checked = num(checksToday.checked) ?? 0
      if (checked > 0) {
        const breakdown = []
        const apply = num(checksToday.worth_applying) ?? 0
        const maybe = num(checksToday.worth_a_look) ?? 0
        const pass = num(checksToday.not_for_you) ?? 0
        if (apply) breakdown.push(`${plural(apply, 'role')} worth applying`)
        if (maybe) breakdown.push(`${plural(maybe, 'role')} worth a look`)
        if (pass) breakdown.push(`${plural(pass, 'role')} not for you`)
        parts.push(`${plural(checked, 'role')} checked${breakdown.length ? `: ${breakdown.join(', ')}` : ''}`)
      }
      const cheap = num(checksToday.put_aside_cheap) ?? 0
      if (cheap) parts.push(`${plural(cheap, 'role')} put aside without a check`)
      const failed = num(checksToday.failed) ?? 0
      if (failed) parts.push(`${plural(failed, 'role')} could not be checked${checksToday.failed_why ? ` (${String(checksToday.failed_why).replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())})` : ''}`)
      const left = num(checksToday.left) ?? 0
      if (left) parts.push(`${plural(left, 'role')} left to check`)
    }
    if (activeChecks > 0) parts.push(`${plural(activeChecks, 'role')} checking now`)
    if (parts.length) lines.push({ key: 'checks', label: 'Roles checked', text: parts.join('; ') })
  }

  if (scored !== null || fitAll.length || (maybe ?? 0) > 0 || (passed ?? 0) > 0) {
    const count = scored ?? 0
    const fitBit = fitAll.length ? `${fitAll.length} fit (${fit.join(', ')}${fitAll.length > fit.length ? ', …' : ''})` : '0 fit'
    lines.push({
      key: 'scored',
      label: 'Scored in the last day',
      text: `${plural(count, 'role')} (${fitBit}, ${maybe ?? 0} maybe, ${passed ?? 0} passed)`,
    })
  }

  if (replyTotal !== null && replyTotal > 0) {
    const bits = []
    if (interviews.length) bits.push(`interviews: ${interviews.join(', ')}`)
    if (rejections.length) bits.push(`${plural(rejections.length, 'no')}: ${rejections.join(', ')}`)
    if (acknowledged.length) bits.push(`${plural(acknowledged.length, 'acknowledgement')}: ${acknowledged.join(', ')}`)
    lines.push({ key: 'replies', label: 'Replies in the last day', text: `${plural(replyTotal, 'reply', 'replies')}${bits.length ? `: ${bits.join('; ')}` : ''}` })
  }

  if (sent.length) {
    lines.push({ key: 'sent', label: 'Sent in the last day', text: `${plural(sent.length, 'application')}: ${sent.slice(0, 4).join(', ')}${sent.length > 4 ? ', …' : ''}` })
  }

  if (network && (openWays.length || ways.length)) {
    const bitsN = []
    if (talkingWays.length) bitsN.push(`talking to ${talkingWords}`)
    if (overdueWays.length) bitsN.push(`${overdueWays.length} ${overdueWays.length === 1 ? 'job' : 'jobs'} with people to find`)
    if (!bitsN.length) bitsN.push(`${openWays.length} ${openWays.length === 1 ? 'job' : 'jobs'} with people to find`)
    lines.push({ key: 'jobpeople', label: 'Job people', text: bitsN.join('; ') })
  }

  if (needs > 0) {
    lines.push({ key: 'needs', label: 'Waiting on you', text: `${plural(needs, 'thing')}${urgent ? `, ${urgent} urgent` : ''}` })
  }

  if (unread > 0) {
    lines.push({ key: 'updates', label: 'New from Hax', text: `${plural(unread, 'update')} in For you` })
  }

  const bits = []
  const shownFound = record && watchFound !== null ? watchFound : null
  if (shownFound && shownFound > 0) bits.push(`${plural(shownFound, 'new role')}`)
  else if (!shownFound && jobsCount > 0) bits.push(`${plural(jobsCount, 'new role')}`)
  else if (!shownFound && !jobsCount && scored && scored > 0) bits.push(`${plural(scored, 'role')} scored`)
  const checkedCount = checksToday ? num(checksToday.checked) ?? 0 : 0
  const cheapCount = checksToday ? num(checksToday.put_aside_cheap) ?? 0 : 0
  if (checkedCount > 0) bits.push(`${plural(checkedCount, 'role')} checked`)
  else if (cheapCount > 0) bits.push(`${plural(cheapCount, 'role')} put aside`)
  if (replyTotal && replyTotal > 0) bits.push(`${plural(replyTotal, 'reply', 'replies')}`)
  if (sent.length) bits.push(`${plural(sent.length, 'application')} sent`)
  if (talkingWays.length) bits.push(`${plural(talkingWays.length, 'company', 'companies')} talking`)
  else if (overdueWays.length) bits.push(`${overdueWays.length} ${overdueWays.length === 1 ? 'job' : 'jobs'} with people to find`)
  // 033 distill: the closed line says at most two things that changed and what waits on you; the rest is in the body
  // and on For you's own count, so the line never runs to a sentence.
  bits.splice(2)
  if (needs > 0) bits.push(`${plural(needs, 'thing')} ${needs === 1 ? 'needs' : 'need'} you`)
  else if (!bits.length && unread > 0) bits.push(`${plural(unread, 'update')} from Hax`)

  let state
  let summary
  if (loading) {
    state = 'loading'
    summary = 'reading…'
  } else if (needs > 0) {
    state = 'waiting'
    summary = bits.join(' · ')
  } else if (bits.length) {
    state = 'changed'
    summary = bits.join(' · ')
  } else if (!looked && !jobsCount && !report && !shapedForyou.counts.needs) {
    state = 'not_yet'
    summary = 'no report yet'
  } else if (looked || jobsCount || report) {
    state = 'quiet'
    summary = looked ? 'nothing new since the last look' : 'nothing new recorded today'
  } else {
    state = 'quiet'
    summary = 'nothing new recorded today'
  }

  return {
    state,
    summary,
    lines,
    looked,
    lastLook: lastLook || null,
    found: shownFound ?? (jobsCount || null),
    jobsCount,
    scored: scored ?? 0,
    needs,
    urgent,
    unread,
    errors: Object.keys(errors ?? {}).filter((key) => Boolean(errors[key])),
  }
}

export default shapeReport
