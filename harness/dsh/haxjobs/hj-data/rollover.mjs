// Plan 033: the quiet rollover of Hax's DSH session. Hax has one person-facing thread; underneath, its session is
// replaced at the first open of a new London day and whenever Hax's instructions change. The pure half lives here:
// the instruction stamp, the start metadata carried in a session event, the due test, the continuation context and
// the lead-line list.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { homedir } from 'node:os'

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

/**
 * The rollover notes: each rolled session's start day, the Hax instruction stamp it began on, and the session it
 * replaced, kept in a small file of the host's own. Nothing is written into the session itself: DSH requires a session's
 * first surface event to be its system message, so a context message appended before the first turn leaves the
 * session unreadable after a restart (found 16 Dec, using the app). Hax carries on from its handoff through `brief`.
 */
export function createRolloverNotes(file, { readFile = (p) => readFileSync(p, 'utf8'), writeFile = writeFileSync, mkdir = mkdirSync } = {}) {
  let cache = null
  const load = () => {
    if (cache) return cache
    try {
      const parsed = file ? JSON.parse(String(readFile(file))) : {}
      cache = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
    } catch { cache = {} }
    return cache
  }
  return {
    get(sessionId) {
      const v = load()[sessionId]
      if (!v || typeof v !== 'object') return null
      return {
        day: typeof v.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.day) ? v.day : null,
        instructions: typeof v.instructions === 'string' && v.instructions ? v.instructions : null,
        from: typeof v.from === 'string' && v.from ? v.from : null,
      }
    },
    set(sessionId, { day = null, instructions = null, from = null } = {}) {
      if (typeof sessionId !== 'string' || !sessionId) return false
      const all = load()
      all[sessionId] = { day, instructions, from }
      if (!file) return true
      try {
        mkdir(dirname(file), { recursive: true })
        writeFile(file, `${JSON.stringify(all, null, 1)}\n`, { mode: 0o600 })
        return true
      } catch { return false }
    },
  }
}

/** Where a workspace's rollover notes live: beside DSH's own state, one file per workspace. */
export function rolloverNotesFile(workspace, home = homedir()) {
  const key = createHash('sha256').update(String(workspace ?? '')).digest('hex').slice(0, 16)
  return join(home, '.dsh', 'haxjobs-rollover', `${key}.json`)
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
