// Plan 033: the browser's half of the quiet rollover. Pure helpers: the stored draft test, the instruction baseline
// kept for sessions that began before rollover carried its own metadata, and the due decision.
export function draftState(value) {
  let v = value
  if (typeof v === 'string') {
    try { v = JSON.parse(v) } catch { const text = v.trim(); return { text, count: 0, has: Boolean(text) } }
  }
  if (!v || typeof v !== 'object') return { text: '', count: 0, has: false }
  const draft = Object.prototype.hasOwnProperty.call(v, 'draft') ? v.draft : v
  if (typeof draft === 'string') {
    const text = draft.trim()
    return { text, count: 0, has: Boolean(text) }
  }
  if (!draft || typeof draft !== 'object') return { text: '', count: 0, has: false }
  const text = typeof draft.text === 'string' ? draft.text.trim() : ''
  const count = (Array.isArray(draft.references) ? draft.references.length : 0)
    + (Array.isArray(draft.quotes) ? draft.quotes.length : 0)
    + (Array.isArray(draft.attachments) ? draft.attachments.length : 0)
  return { text, count, has: Boolean(text || count) }
}

const baselineKey = (folder) => `haxjobs.rollover.${folder ?? ''}`

export function readStoredBaseline(storage, folder, sessionId) {
  if (!storage || typeof storage.getItem !== 'function' || typeof sessionId !== 'string' || !sessionId) return null
  try {
    const raw = storage.getItem(baselineKey(folder))
    if (!raw) return null
    const map = JSON.parse(raw)
    const value = map && typeof map === 'object' ? map[sessionId] : null
    return typeof value === 'string' && value ? { instructions: value } : null
  } catch { return null }
}

export function writeStoredBaseline(storage, folder, sessionId, instructions) {
  if (!storage || typeof storage.setItem !== 'function' || typeof sessionId !== 'string' || !sessionId || typeof instructions !== 'string' || !instructions) return
  try {
    const raw = storage.getItem(baselineKey(folder))
    let map = null
    try { map = raw ? JSON.parse(raw) : {} } catch { map = {} }
    if (!map || typeof map !== 'object' || Array.isArray(map)) map = {}
    map[sessionId] = instructions
    const keys = Object.keys(map)
    if (keys.length > 20) for (const old of keys.slice(0, keys.length - 20)) delete map[old]
    storage.setItem(baselineKey(folder), JSON.stringify(map))
  } catch { /* storage may be off */ }
}

/** Whether the person has typed a draft for this session, so the rollover must wait. */
export function hasSessionDraft(storage, sessionId) {
  if (!storage || typeof storage.getItem !== 'function' || typeof sessionId !== 'string' || !sessionId) return false
  try {
    const raw = storage.getItem(`dsh.conversation.${sessionId}`)
    return raw == null ? false : draftState(raw).has
  } catch { return false }
}

/**
 * Whether the current lead must roll over. A day mismatch uses the day the session began in the person's zone; instructions are
 * compared with the session's recorded start stamp, or with the browser's baseline for an older session.
 */
export function rolloverDecision({ today = null, instructions = null, session = null, stored = null } = {}) {
  const why = []
  if (!session) return { due: false, why }
  const sessionDay = typeof session.day === 'string' && session.day ? session.day : null
  const sessionInstructions = (typeof session.instructions === 'string' && session.instructions ? session.instructions : null)
    ?? (typeof stored?.instructions === 'string' && stored.instructions ? stored.instructions : null)
  if (sessionDay && today && sessionDay !== today) why.push('day')
  if (sessionInstructions && instructions && sessionInstructions !== instructions) why.push('instructions')
  return { due: why.length > 0, why }
}
