// Plan 047 step 3: the agents' own chats. Each agent has one ongoing chat in the same view as Hax. Its session ids carry
// the agent's id (`agent-<agent>-<uuid>`, made by hj-data/team-mail.mjs), so a chat says whose it is by its id alone.
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const CHAT = new RegExp(`^agent-([a-z][a-z0-9-]*)-${UUID}$`)
/** The place key that opens an agent's chat, such as `hj-agent:ai-software`. */
export const AGENT_PLACE = 'hj-agent'
/** Whether two labels say the same thing, whatever their capitals. */
export const sameWords = (a, b) => !b || String(a ?? '').trim().toLowerCase() === String(b).trim().toLowerCase()
/** What everyone calls an agent: its team name, or what it looks after when it has none yet. */
export const calledName = (agent) => String(agent?.team_name || agent?.name || agent?.id || '')
export const agentPlace = (id) => `${AGENT_PLACE}:${id}`
export const agentOfPlace = (key) => (String(key ?? '').startsWith(`${AGENT_PLACE}:`) ? String(key).slice(AGENT_PLACE.length + 1) : null)
export const agentOfSession = (sessionId) => CHAT.exec(String(sessionId ?? ''))?.[1] ?? null

const samePath = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '')

/** One agent's chats, oldest first, without the one on screen: its earlier days. */
export function agentLineIds({ list = null, workspaces = null, workspace = null, currentId = null } = {}) {
  const agent = agentOfSession(currentId)
  if (!agent) return []
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  return Object.values(list?.byId ?? {})
    .filter((s) => s && s.id !== currentId && agentOfSession(s.id) === agent && s.blank !== true && !archived.has(s.id))
    .filter((s) => !workspace || !s.cwd || samePath(s.cwd, workspace))
    .sort((a, b) => (Number(a.updatedAt) || 0) - (Number(b.updatedAt) || 0) || String(a.id).localeCompare(String(b.id)))
    .map((s) => s.id)
}

/** The chat of a person's team in the main view, or null: whose it is. */
export function agentOnScreen(list) {
  const shown = Object.values(list?.byId ?? {}).filter((s) => (s?.retainedBy?.mainView ?? 0) > 0)
  return shown.length ? agentOfSession(shown.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))[0].id) : null
}

/** The team as the sidebar and the header list it: team name, what it looks after, its bot, and one state (working,
 *  needs you, new, paused or none). */
export function agentRows({ team = null, list = null, statuses = null } = {}) {
  const chats = {}
  for (const s of Object.values(list?.byId ?? {})) {
    const id = agentOfSession(s?.id)
    if (!id) continue
    const st = typeof statuses?.get === 'function' ? statuses.get(s.id) : statuses?.[s.id]
    const row = (chats[id] ??= { running: false, asks: false, unread: false })
    row.running ||= Boolean(st?.running ?? s.running)
    row.asks ||= Boolean(st?.pendingInteraction)
    row.unread ||= Boolean(st?.completionUnread)
  }
  return (team?.roster?.agents ?? []).filter((a) => a && a.state !== 'removed').map((a) => {
    const c = chats[a.id] ?? {}
    const state = c.asks ? 'asks' : c.running ? 'working' : c.unread ? 'new' : a.state === 'paused' ? 'paused' : ''
    return { id: a.id, name: calledName(a), role: sameWords(calledName(a), a.name) ? '' : String(a.name ?? a.id), look: a.look, tone: a.tone, state, says: { asks: 'Has a question for you', working: 'Working', new: 'New reply', paused: 'Paused' }[state] ?? '' }
  })
}

export async function openAgentChat(agent, { fresh = false } = {}) {
  const r = await globalThis.fetch('/haxjobs/agent-chat', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ agent, ...(fresh ? { fresh } : {}) }) })
  const out = await r.json().catch(() => null)
  if (!r.ok || !out?.ok) throw new Error(out?.error || 'the chat did not open')
  return out
}

let jobsRead = null, jobsBy = new Map()
/** The agent on the team that has this job, or takes its kind if nobody has started it. Null when it is Hax's. Every page colours a job by this. */
export function whoHas(data, appId) {
  if (!appId) return null
  if (jobsRead !== data?.jobteam) { jobsRead = data?.jobteam; jobsBy = new Map([...(jobsRead?.found ?? []), ...(jobsRead?.jobs ?? [])].map((j) => [j.app_id, String(j.agent ?? '').replace(/^hax-track-/, '')])) }
  const id = jobsBy.get(appId)
  return (data?.team?.agents ?? []).find((a) => a.id === id && a.state !== 'removed') ?? null
}
