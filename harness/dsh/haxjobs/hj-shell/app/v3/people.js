// Everyone Hax knows for the person, from the v3 reads, shaped once for every place that shows people (Network's
// People and A job's people behind the job), so a person reads and acts the same everywhere.
import { shapeNetwork } from './network.js'
import { shapePeople, day, dueWords } from './networkView.js'

/** The ways in, the binned ids and the shaped people from the v3 store's reads. */
export function peopleFrom(data, today) {
  const ways = Array.isArray(data?.wayin?.ways) ? data.wayin.ways : []
  const holds = Array.isArray(data?.holds) ? data.holds : Array.isArray(data?.holds?.holds) ? data.holds.holds : []
  const network = shapeNetwork({ people: data?.people, roles: data?.roles, agencies: data?.agencies, events: data?.events, wayins: data?.wayin, today })
  return { network, ways, holds, rows: shapePeople(network, { ways, holds, today }) }
}

/** The people tied to one job, the one who goes first leading, then whose move it is. */
export function peopleForJob(rows, appId) {
  const mine = (rows || []).filter((r) => (r.appIds || []).includes(appId))
  return mine.sort((a, b) => Number(Boolean(b.wayJob?.first && b.wayJob.appId === appId)) - Number(Boolean(a.wayJob?.first && a.wayJob.appId === appId)))
}

/** The job's people in one sentence, and its next step in words. */
export function jobPeopleSummary(way, people, today) {
  if (!way) return { head: '', next: '', late: false }
  if (way.state === 'binned') return { head: 'The people for this job are in the bin.', next: '', late: false }
  const active = people.filter((p) => !p.binned && p.stageKey !== 'closed')
  const talking = active.find((p) => p.stageKey === 'talking')
  const first = active.find((p) => p.wayJob?.first)
  let head
  if (!active.length && people.some((p) => p.binned)) head = 'The people for this job are in the bin.'
  else if (!active.length && people.length) head = 'Hax is not reaching anyone for this job now.'
  else if (!active.length) head = 'Hax has not found the people behind this job yet.'
  else if (talking) head = `You are talking to ${talking.displayName}.`
  else if (first) head = `${first.displayName} goes first.`
  else head = `Hax found ${active.length} ${active.length === 1 ? 'person' : 'people'} and has not chosen who goes first.`
  // Once someone is talking, the step that matters is theirs, not the plan's first message.
  const step = talking ? (talking.next ? { action: talking.next.action, due: talking.next.due } : null) : way.next
  if (!step?.action) return { head, next: '', late: false }
  // Whose step it is only when the record says; a contact's own next step does not.
  const whose = step.owner === true || step.actor === 'owner' ? ' Yours.' : step.owner === false && !talking ? ' Hax\'s.' : step.actor === 'hax' ? ' Hax\'s.' : ''
  const late = Boolean(step.due && today && step.due < today)
  const when = step.due ? `Due ${day(step.due)}${dueWords(step.due, today) ? `, ${dueWords(step.due, today)}` : ''}.` : ''
  const action = step.action.charAt(0).toLowerCase() + step.action.slice(1)
  // The short form the section leads with: the step, whose it is, and its due as a mark (today, 2 days late).
  const mark = step.due ? dueWords(step.due, today) : ''
  return { head, next: `Next step: ${action}.${whose}`, when, late, action: action.charAt(0).toUpperCase() + action.slice(1), whose: whose.replace(/[ .]/g, ''), mark }
}
