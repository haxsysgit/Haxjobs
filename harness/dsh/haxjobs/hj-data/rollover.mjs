// Plan 033: the quiet rollover of Hax's DSH session. Hax has one person-facing thread; underneath, its session is
// replaced at the first open of a new London day and whenever Hax's instructions change. The pure half lives here:
// the instruction stamp, the start metadata carried in a session event, the due test, the continuation context and
// the lead-line list.
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile as fsReadFile } from 'node:fs/promises'
import { join } from 'node:path'

/** The Hax bundle files whose text DSH fixes into a session's instructions when it is created. */
export const HAX_INSTRUCTION_FILES = Object.freeze(['persona.md', 'cordis.patch.yml'])

/** A stable, short fingerprint of Hax's instructions (the bundle's persona and patch). */
export function haxInstructionsStamp(codeDir, { readFile = (p) => readFileSync(p, 'utf8') } = {}) {
  const hash = createHash('sha256')
  for (const name of HAX_INSTRUCTION_FILES) {
    let text = ''
    try {
      const out = readFile(join(codeDir, 'harness', 'dsh', 'hax', name))
      text = typeof out === 'string' ? out : ''
    } catch { text = '' }
    hash.update(name); hash.update('\0'); hash.update(text); hash.update('\0')
  }
  return hash.digest('hex').slice(0, 16)
}

/** One instant's calendar day in Europe/London (YYYY-MM-DD), where the watch tower and the day rollover run. */
export function londonDayOf(instant) {
  const date = instant instanceof Date ? instant : new Date(instant)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const part = (type) => parts.find((p) => p.type === type)?.value ?? ''
  const year = part('year'), month = part('month'), day = part('day')
  return year && month && day ? `${year}-${month}-${day}` : null
}

/** The rollover metadata source of a session event log, if this session began at a rollover. */
export function rolloverSourceOf(events = []) {
  let found = null
  for (const event of Array.isArray(events) ? events : []) {
    if (event?.type !== 'user/message') continue
    const source = event?.data?.source
    if (source?.kind !== 'haxjobs-rollover') continue
    found = {
      day: typeof source.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(source.day) ? source.day : null,
      instructions: typeof source.instructions === 'string' && source.instructions ? source.instructions : null,
      from: typeof source.from === 'string' && source.from ? source.from : null,
    }
  }
  return found
}

/** Whether an event list has an open turn (a turn/start without its turn/end). */
export function eventsTurnIsOpen(events = []) {
  let open = false
  for (const event of Array.isArray(events) ? events : []) {
    if (event?.type === 'turn/start') open = true
    else if (event?.type === 'turn/end') open = false
  }
  return open
}

/**
 * Whether the session must roll over. A day mismatch uses the London day the session began; an instruction mismatch
 * compares the current stamp with the session's recorded start stamp, or with a browser-supplied baseline when the
 * session began before rollover carried its own metadata.
 */
export function rolloverDecision({ today = null, instructions = null, session = null, since = null } = {}) {
  const why = []
  if (!session) return { due: false, why }
  const sessionDay = typeof session.day === 'string' && session.day ? session.day : null
  const sessionInstructions = (typeof session.instructions === 'string' && session.instructions ? session.instructions : null)
    ?? (typeof since === 'string' && since ? since : null)
  if (sessionDay && today && sessionDay !== today) why.push('day')
  if (sessionInstructions && instructions && sessionInstructions !== instructions) why.push('instructions')
  return { due: why.length > 0, why }
}

/** Read the last handoff file, or null when none is written yet. */
export async function readHandoff(root, { readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  if (!root) return null
  try {
    const text = await readFile(join(root, 'state', 'handoff.json'))
    const parsed = JSON.parse(String(text))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch { return null }
}

const asText = (value) => (typeof value === 'string' ? value.trim() : '')
const asList = (value) => (Array.isArray(value) ? value : [])

/**
 * The continuation context Hax carries into a fresh session: where it left off and what it promised (its handoff),
 * the brief, and what is waiting on the person (For you). It is injected as context, never as a message from the
 * person. Bounded so a long handoff cannot crowd the new session's first request.
 */
export function buildRolloverContext({ handoff = null, brief = null, foryou = null, today = null, why = [] } = {}) {
  const lines = [
    '[HaxJobs] Continuation for Hax. This DSH session replaced your previous session'
      + `${today ? ` on ${today}` : ''}`
      + `${Array.isArray(why) && why.length ? ` (${why.map((w) => w === 'day' ? 'a new day' : w === 'instructions' ? 'updated Hax instructions' : String(w)).join(', ')})` : ''}. `
      + 'The person did not send this message. Carry on where you left off; do not greet them as new and do not ask them to repeat anything already here.',
  ]

  if (handoff && typeof handoff === 'object') {
    const doing = asText(handoff.doing)
    const next = asText(handoff.next)
    const questions = asList(handoff.open_questions).map(asText).filter(Boolean)
    if (doing) lines.push(`Where you left off: ${doing}`)
    if (next) lines.push(`What you promised next: ${next}`)
    if (questions.length) {
      lines.push('Open questions:')
      for (const q of questions.slice(0, 6)) lines.push(`- ${q}`)
    }
  }

  if (brief && typeof brief === 'object') {
    const roles = brief.roles && typeof brief.roles === 'object' ? brief.roles : {}
    const bits = []
    for (const key of ['total', 'to_send', 'overdue', 'waiting', 'replied']) {
      if (Number.isFinite(Number(roles[key]))) bits.push(`${key.replace(/_/g, ' ')} ${Number(roles[key])}`)
    }
    if (Number.isFinite(Number(brief.steps_waiting))) bits.push(`${Number(brief.steps_waiting)} steps waiting`)
    if (Number.isFinite(Number(brief.inbox?.count))) bits.push(`inbox ${Number(brief.inbox.count)}`)
    if (bits.length) lines.push(`Brief: ${bits.join(', ')}.`)
    const questions = asList(brief.questions).map((q) => asText(q?.text)).filter(Boolean)
    if (questions.length) {
      lines.push('Questions in the brief:')
      for (const q of questions.slice(0, 4)) lines.push(`- ${q}`)
    }
  }

  if (foryou && typeof foryou === 'object') {
    const counts = foryou.counts && typeof foryou.counts === 'object' ? foryou.counts : null
    const needs = asList(foryou.needsActive ?? foryou.needs)
    const updates = foryou.counts?.updates_unread ?? foryou.counts?.updatesUnread
    if (counts) {
      const bits = []
      if (Number.isFinite(Number(counts.needs))) bits.push(`${Number(counts.needs)} active needs`)
      if (Number.isFinite(Number(counts.urgent))) bits.push(`${Number(counts.urgent)} urgent`)
      if (Number.isFinite(Number(updates))) bits.push(`${Number(updates)} unread updates`)
      if (bits.length) lines.push(`For you: ${bits.join(', ')}.`)
    }
    if (needs.length) {
      lines.push('Waiting on the person:')
      for (const need of needs.slice(0, 8)) {
        const title = asText(need?.title) || asText(need?.say) || asText(need?.work) || asText(need?.id)
        if (!title) continue
        const when = asText(need?.when)
        lines.push(`- ${need?.urgent ? '[urgent] ' : ''}${title}${when ? ` (${when})` : ''}`)
      }
    }
  }

  const text = lines.join('\n')
  return text.length > 4000 ? `${text.slice(0, 3900)}\n[continuation context cut at 4000 characters]` : text
}

/** The durable model-visible context message that carries the continuation into a fresh session. */
export function rolloverContextMessage({ text, today = null, instructions = null, from = null, now = new Date(), id = null } = {}) {
  return {
    role: 'user',
    id: id ?? randomUUID(),
    content: [{ type: 'text', text: String(text ?? '') }],
    source: {
      kind: 'haxjobs-rollover',
      ...(today ? { day: today } : {}),
      ...(instructions ? { instructions } : {}),
      ...(from ? { from } : {}),
      at: (now instanceof Date ? now : new Date(now)).toISOString(),
    },
  }
}

/** The lead-line session headers, oldest first: DSH-created person chats plus the current home. */
export function listLeadSessions(records = [], { workspace, samePath = null, homeId = null, extraId = null } = {}) {
  const same = typeof samePath === 'function'
    ? samePath
    : (a, b) => String(a ?? '') === String(b ?? '')
  const wanted = new Set([homeId, extraId].filter((id) => typeof id === 'string' && id))
  const out = []
  for (const record of Array.isArray(records) ? records : []) {
    const header = record?.header ?? record
    if (!header || typeof header.id !== 'string') continue
    const cwd = header.cwd ?? null
    if (!workspace || !cwd || !same(cwd, workspace)) continue
    if (header.origin === 'subagent' || header.origin === 'side') continue
    const preset = header.agentPreset
    if (typeof preset === 'string' && preset && preset !== 'hax') continue
    if (!String(header.id).startsWith('session-') && !wanted.has(header.id)) continue
    const createdAt = Number(header.createdAt) || 0
    out.push({ id: header.id, createdAt, day: createdAt ? londonDayOf(createdAt) : null })
  }
  return out.sort((a, b) => a.createdAt - b.createdAt)
}
