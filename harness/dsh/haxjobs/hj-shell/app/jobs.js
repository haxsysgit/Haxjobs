// Plan 032 S4: the Jobs place and A job place, pure parts. Everything the window draws comes from the `jobs` and
// `role` reads; this module shapes them and words only what their own labels do not. No scores or verdicts are shown.

export const JOB_TAB_IDS = Object.freeze(['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])

export const JOB_TAB_LABELS = Object.freeze({
  new: 'New',
  worth: 'Worth it',
  ready: 'Getting ready',
  sent: 'Sent',
  back: 'Heard back',
  later: 'Later',
  aside: 'Put aside',
})

export const JOB_TAB_ABOUT = Object.freeze({
  new: 'New since you last looked, not yet checked.',
  worth: 'Checked and worth applying.',
  ready: 'Being drafted and packed, or packed and waiting on you.',
  sent: 'Sent and waiting. Mail from the employer is matched to each.',
  back: 'Replies, tasks and interviews.',
  later: 'Kept to come back to, some with a date.',
  aside: 'Not for you, each with why. Bring any back.',
})

export const JOB_TAB_EMPTY = Object.freeze({
  new: 'Nothing new right now.',
  worth: 'Nothing checked and worth applying right now.',
  ready: 'Nothing is being got ready right now.',
  sent: 'Nothing sent yet.',
  back: 'No replies or interviews yet.',
  later: 'Nothing kept for later.',
  aside: 'Nothing put aside.',
})

export const TAB_ACTIONS_NOTE = 'Hax is on it. Watch it in At work.'
export const TASK_NOTE = TAB_ACTIONS_NOTE

export const JOB_TRACK = Object.freeze([
  Object.freeze({ id: 'found', label: 'Found' }),
  Object.freeze({ id: 'checked', label: 'Checked' }),
  Object.freeze({ id: 'drafted', label: 'Drafted' }),
  Object.freeze({ id: 'packed', label: 'Packed' }),
  Object.freeze({ id: 'people', label: 'People' }),
  Object.freeze({ id: 'sent', label: 'Sent' }),
  Object.freeze({ id: 'heard_back', label: 'Heard back' }),
  Object.freeze({ id: 'interview', label: 'Interview' }),
  Object.freeze({ id: 'offer', label: 'Offer' }),
])

export const STAGE_N = Object.freeze({
  found: 1,
  checked: 2,
  drafted: 3,
  packed: 4,
  sent: 5,
  heard_back: 6,
  interview: 7,
  offer: 8,
  started: 9,
})

export const CHAIN_LABELS = Object.freeze({
  posting: 'A real posting',
  form: 'The form',
  facts: 'The facts',
  second: 'Second reader',
  legitimacy: 'Legitimacy',
  class: 'Class of work',
  gates: 'Your rules',
  evidence: 'Evidence',
  score: 'Score',
  against: 'Reasons against',
  review: 'Fresh review',
  commit: 'Commit',
  fit: 'Fit check',
})

export const OUT_PAPERS = Object.freeze([
  Object.freeze({ name: 'cv.md', title: 'CV' }),
  Object.freeze({ name: 'cover.md', title: 'Cover letter' }),
  Object.freeze({ name: 'answers.md', title: 'Form answers' }),
  Object.freeze({ name: 'SEND.md', title: 'What goes out' }),
  Object.freeze({ name: 'follow-up.md', title: 'Follow-up' }),
  Object.freeze({ name: 'outreach.md', title: 'Note to a person' }),
  Object.freeze({ name: 'email.md', title: 'Email' }),
  Object.freeze({ name: 'interview.md', title: 'Interview notes' }),
  Object.freeze({ name: 'online-tests-prep.md', title: 'Test preparation' }),
])

const TASK_OPS = new Set(['check_role', 'onboard_pack', 'walk_application'])
const WORK_ACTIONS = Object.freeze({
  check: Object.freeze({ id: 'check', label: 'Check it', op: 'check_role', kind: 'task', primary: true }),
  ready: Object.freeze({ id: 'ready', label: 'Get it ready', op: 'onboard_pack', kind: 'task', primary: true }),
  notForMe: Object.freeze({ id: 'not_for_me', label: 'Not for me', op: 'not_for_me', kind: 'instant' }),
  later: Object.freeze({ id: 'later', label: 'Later', op: 'later', kind: 'instant', quiet: true }),
  bringBack: Object.freeze({ id: 'bring_back', label: 'Bring back', op: 'bring_back', kind: 'instant' }),
  open: Object.freeze({ id: 'open', label: 'Open', kind: 'open' }),
})

const RESULT_GLYPHS = Object.freeze({ pass: '✓', fail: '!', warn: '!', note: 'i', skip: '-', todo: '○' })
const RESULT_WORDS = Object.freeze({
  pass: 'Passed',
  fail: 'Stopped here',
  warn: 'A doubt',
  note: 'Noted',
  skip: 'Skipped',
  todo: 'Not reached',
})
const RESULT_KEYS = Object.freeze({
  pass: 'pass', passed: 'pass', ok: 'pass', done: 'pass',
  fail: 'fail', failed: 'fail', stop: 'fail', stopped: 'fail', stopped_here: 'fail',
  warn: 'warn', warning: 'warn', doubt: 'warn', unknown: 'warn', flag: 'warn',
  note: 'note', noted: 'note',
  skip: 'skip', skipped: 'skip', na: 'skip', not_applicable: 'skip',
  todo: 'todo', not_reached: 'todo', pending: 'todo', waiting: 'todo',
})

const EMPTY_TABS = JOB_TAB_IDS.map((id) => Object.freeze({ id, label: JOB_TAB_LABELS[id], count: 0, about: JOB_TAB_ABOUT[id] }))

const asList = (value) => (Array.isArray(value) ? value : [])
const textOf = (value) => (typeof value === 'string' ? value.trim() : '')
const lowerFirst = (value) => (value ? value[0].toLowerCase() + value.slice(1) : value)

/** Shape a `jobs` read for the place: the watch, the seven stage tabs with counts and lines, and the rows. */
export function shapeJobs(read) {
  const src = read && typeof read === 'object' && !Array.isArray(read) ? read : {}
  const rawTabs = asList(src.tabs)
  const tabs = JOB_TAB_IDS.map((id) => {
    const raw = rawTabs.find((t) => t && typeof t === 'object' && t.id === id)
    const count = Number(raw?.count)
    return {
      id,
      label: textOf(raw?.label) || JOB_TAB_LABELS[id],
      count: Number.isFinite(count) && count >= 0 ? count : 0,
      about: textOf(raw?.about) || JOB_TAB_ABOUT[id],
    }
  })
  const rows = asList(src.rows).filter((r) => r && typeof r === 'object' && !Array.isArray(r))
  const watch = src.watch && typeof src.watch === 'object' && !Array.isArray(src.watch) ? src.watch : null
  return { at: textOf(src.at), watch, tabs, rows }
}

/** The tab the URL names, falling back to New when it is absent or unknown. */
export function activeJobTab(tab, tabs) {
  const ids = asList(tabs).map((t) => t?.id).filter((id) => typeof id === 'string' && id)
  if (typeof tab === 'string' && ids.includes(tab)) return tab
  if (ids.includes('new')) return 'new'
  return ids[0] || 'new'
}

/** The words of the one empty state for a stage tab. */
export function tabEmpty(tab) {
  return JOB_TAB_EMPTY[tab] || JOB_TAB_EMPTY.new
}

/** The watch strip's parts, with numbers only where the read gave numbers. */
export function watchSummary(watch) {
  if (!watch || typeof watch !== 'object' || Array.isArray(watch) || watch.in_use === false) return null
  const read = watch.read && typeof watch.read === 'object' && !Array.isArray(watch.read) ? watch.read : {}
  const counts = []
  if (Number.isFinite(Number(read.boards))) counts.push(`${Number(read.boards)} boards`)
  if (Number.isFinite(Number(read.sites))) counts.push(`${Number(read.sites)} employers' sites`)
  if (Number.isFinite(Number(read.notices))) counts.push(`${Number(read.notices)} notices`)
  return {
    last: textOf(watch.last_run_when) ? `Last looked ${textOf(watch.last_run_when)}` : 'Not looked yet',
    read: counts.join(', '),
    found: Number.isFinite(Number(watch.found)) ? `${Number(watch.found)} new` : '',
    next: textOf(watch.next_run_when) ? `Next look ${textOf(watch.next_run_when)}` : 'Next look not set',
  }
}

/** Where a role was found, in the read's words: "8 Dec, from you". */
export function foundText(found) {
  if (!found || typeof found !== 'object' || Array.isArray(found)) return ''
  const when = textOf(found.when)
  const via = textOf(found.via_label) || textOf(found.via)
  if (when && via) return `${when}, ${lowerFirst(via)}`
  return when || via
}

/** The row's one quiet line: where, pay, path, where it was found. */
export function rowQuiet(row) {
  if (!row || typeof row !== 'object') return ''
  return [
    textOf(row.place),
    textOf(row.pay),
    textOf(row.path_name) || textOf(row.path),
    foundText(row.found),
  ].filter(Boolean).join(' · ')
}

/** Red is kept for a deadline and a stopped check, whatever else a flag calls itself. */
export function flagHot(flag) {
  if (!flag || typeof flag !== 'object') return false
  const kind = String(flag.kind ?? '')
  const label = String(flag.label ?? '')
  if (/clos|deadline|due/i.test(kind) || /^(clos|due|deadline)/i.test(label)) return true
  if (/stop|gate/i.test(kind) || /^(stopped|stops|stopped here)/i.test(label)) return true
  return false
}

/** The row's flags, with the deadline in `closes_when` shown once when no flag already says it. */
export function rowFlags(row) {
  if (!row || typeof row !== 'object') return []
  const out = []
  for (const raw of asList(row.flags)) {
    if (!raw) continue
    const label = typeof raw === 'string' ? raw.trim() : textOf(raw.label)
    if (!label) continue
    const item = {
      kind: typeof raw === 'string' ? '' : String(raw.kind ?? ''),
      label,
      urgent: typeof raw === 'object' && raw.urgent === true,
    }
    out.push({ ...item, hot: flagHot(item) })
  }
  const closes = textOf(row.closes_when)
  if (closes && !out.some((f) => /clos|deadline|due/i.test(f.kind) || /^(clos|due|deadline)/i.test(f.label))) {
    const item = { kind: 'deadline', label: closes, urgent: true }
    out.push({ ...item, hot: true })
  }
  return out
}

/** A row's answers for its stage tab. A row without an app_id gets no button that could go nowhere. */
export function rowActions(tab, row) {
  if (!row || typeof row !== 'object' || !textOf(row.app_id)) return []
  const pick = (...keys) => keys.map((k) => ({ ...WORK_ACTIONS[k] }))
  if (tab === 'new') {
    if (row.stage === 'checked') return pick('ready', 'notForMe', 'later')
    return pick('check', 'notForMe')
  }
  if (tab === 'worth') return pick('ready', 'notForMe', 'later')
  if (tab === 'later' || tab === 'aside') return pick('bringBack')
  if (tab === 'ready' || tab === 'sent' || tab === 'back') return pick('open')
  return []
}

/** Whether an op starts Hax's own task in At work rather than finishing at once. */
export function opIsTask(name) {
  return typeof name === 'string' && TASK_OPS.has(name)
}

/** The 1-based place of a role in the chain (Found 1 ... Offer 8, started 9). */
export function stageN(role) {
  const raw = Number(role?.stage_n)
  if (Number.isFinite(raw) && raw >= 1) return Math.min(9, Math.max(1, Math.round(raw)))
  const key = textOf(role?.stage).toLowerCase()
  return STAGE_N[key] ?? 1
}

/** Where the job's people stand, in words for its Jobs row. */
export function jobPeopleStatus(way) {
  if (!way || typeof way !== 'object') return ''
  if (way.state === 'binned') return 'People binned'
  if (way.talking) return 'Talking'
  const active = asList(way.people).filter((p) => p && !p.binned)
  if (textOf(way.plan?.opener) || textOf(way.plan?.first_contact)) return 'Opener ready'
  if (active.length) return `${active.length} ${active.length === 1 ? 'person' : 'people'} found`
  return 'People to find'
}

/** The track (Found, Checked, Drafted, Packed, People, Sent, Heard back, Interview, Offer) with each step done, now or ahead.
 * Plan 037 Block 0: `people: false` drops the People step for job families that have no people/way-in work (hands-on and
 * income roles, which follow a strategy path instead); the stage itself is unchanged, so a packed job is Packed and a
 * sent job is Sent. Career work keeps the default track. */
export function trackSteps(role, { people = true } = {}) {
  const raw = stageN(role)
  const steps = people ? JOB_TRACK : JOB_TRACK.filter((s) => s.id !== 'people')
  // The people step sits after Packed: a packed job is working on its people, a sent job has moved past it.
  const n = people
    ? (raw <= 3 ? raw : raw === 4 ? 5 : Math.min(JOB_TRACK.length + 1, raw + 1))
    : (raw <= 4 ? raw : Math.min(steps.length + 1, raw))
  return steps.map((step, i) => ({
    id: step.id,
    label: step.label,
    state: i < n - 1 ? 'done' : i === n - 1 ? 'now' : 'todo',
  }))
}

export function endedLabel(ended) {
  if (!ended || typeof ended !== 'object') return ''
  if (textOf(ended.label)) return textOf(ended.label)
  const words = { rejected: 'Rejected', closed: 'Closed', held: 'Put aside', not_for_me: 'Not for me' }
  return words[ended.kind] || 'Ended'
}

/** A date or time in the read, worded for a meta line; a value the read already worded is kept as it is. */
export function whenText(value) {
  if (typeof value !== 'string') return ''
  const raw = value.trim()
  if (!raw) return ''
  // Only an ISO instant or day is worded here; a value the read already worded stays as it is.
  if (!/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/.test(raw)) return raw
  const time = Date.parse(raw)
  if (!Number.isFinite(time)) return raw
  const date = new Date(time)
  const day = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
  const clock = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
  return clock === '00:00' ? day : `${day}, ${clock}`
}

/** The four facts, from the read's own list, else from the job row when it has them. */
export function shapeFacts(role, row) {
  const out = []
  for (const item of asList(role?.facts)) {
    if (Array.isArray(item) && item.length >= 2) {
      const label = textOf(item[0])
      const value = textOf(item[1])
      if (label && value) out.push({ label, value })
    } else if (item && typeof item === 'object') {
      const label = textOf(item.label) || textOf(item[0])
      const value = textOf(item.value) || textOf(item[1])
      if (label && value) out.push({ label, value })
    }
  }
  if (out.length) return out
  if (!row || typeof row !== 'object') return out
  for (const [label, value] of [
    ['Where', textOf(row.place)],
    ['Pay', textOf(row.pay)],
    ['Closes', textOf(row.closes_when)],
    ['Found', foundText(row.found)],
  ]) {
    if (value) out.push({ label, value })
  }
  return out
}

/** A paper from the role read by its fixed file name, or null. */
export function paperOf(role, name) {
  const found = asList(role?.papers).find((p) => p && p.name === name)
  return found && typeof found === 'object' ? found : null
}

/** The outgoing papers that exist, in the order the design names them. */
export function outPapers(role) {
  const out = []
  for (const def of OUT_PAPERS) {
    const paper = paperOf(role, def.name)
    if (!paper && def.name === 'SEND.md' && typeof role?.pack?.send === 'string' && role.pack.send) {
      out.push({ name: def.name, file: def.name, title: def.title, text: role.pack.send, cut: false })
      continue
    }
    if (!paper) continue
    out.push({
      name: def.name,
      file: def.name,
      title: def.title,
      text: typeof paper.text === 'string' ? paper.text : '',
      cut: paper.cut === true,
    })
  }
  return out
}

/** The path's own name: from the role or row, else the path line in the pack by its id. */
export function rolePathName(role, row, lines) {
  const direct = textOf(role?.path_name) || textOf(row?.path_name)
  if (direct) return direct
  const pathId = textOf(role?.path) || textOf(row?.path)
  if (!pathId) return ''
  const found = asList(lines).find((l) => l && l.id === pathId)
  return textOf(found?.name) || pathId
}

/** One step's result word and mark, from the chain's own result value. */
export function stepResult(step) {
  const raw = textOf(step?.result).toLowerCase()
  const key = RESULT_KEYS[raw] || 'todo'
  return { key, label: RESULT_WORDS[key], glyph: RESULT_GLYPHS[key] }
}

export function stepLabel(step) {
  if (!step || typeof step !== 'object') return 'Step'
  return textOf(step.label) || CHAIN_LABELS[step.step] || textOf(step.step) || 'Step'
}

const byText = (by) => {
  const value = textOf(by)
  if (!value) return ''
  if (value === 'agent') return 'Hax'
  if (value === 'owner') return 'You'
  return value
}

/** A step's at, by and model in one quiet line. */
export function stepMeta(step) {
  if (!step || typeof step !== 'object') return ''
  const when = whenText(textOf(step.when) || step.at)
  return [when, byText(step.by), textOf(step.model)].filter(Boolean).join(' · ')
}

/** The assess chain's steps in order; a found role has none, an older fit-only role has one fit step. */
export function assessSteps(role) {
  if (!role || typeof role !== 'object') return []
  const raw = asList(role.assess?.steps).filter((s) => s && typeof s === 'object')
  if (raw.length) return raw
  if (textOf(role.stage) === 'found') return []
  if (paperOf(role, 'fit.md') || role.assess?.verdict) {
    return [{
      step: 'fit',
      label: 'Fit check',
      result: 'note',
      detail: 'Read with the fit skill. Hax\'s view is in Overview.',
    }]
  }
  return []
}

/** The gates that stopped a step, each with its gate id and its label. */
export function failedGates(step) {
  if (!step || typeof step !== 'object') return []
  const out = []
  for (const gate of asList(step.gates)) {
    if (!gate || typeof gate !== 'object') continue
    if (stepResult(gate).key !== 'fail') continue
    const id = textOf(gate.gate) || textOf(gate.id)
    if (!id) continue
    out.push({ id, label: textOf(gate.label) || id })
  }
  if (out.length) return out
  // Only the gates step and a failed legitimacy check are contestable through `hj assess override`; a failed old fit
  // step or a broken record has no gate to contest, so it offers the record alone.
  if (textOf(step.step) === 'legitimacy' && stepResult(step).key === 'fail') {
    return [{ id: 'legitimacy', label: stepLabel(step) }]
  }
  return []
}

export function contestGateOf(step) {
  return failedGates(step)[0]?.id || null
}

/** The person's own words contesting a gate, from a string or the read's object. */
export function contestedWords(item) {
  const found = item && typeof item === 'object' ? item.contested : null
  if (!found) return ''
  if (typeof found === 'string') return found.trim()
  if (Array.isArray(found)) {
    return found.map((x) => (typeof x === 'string' ? x : textOf(x?.words))).filter(Boolean).join(' ').trim()
  }
  if (typeof found === 'object') return textOf(found.words) || textOf(found.text) || textOf(found.say)
  return ''
}

/** A step's record or file, as raw text for the fold; empty when neither is in the read. */
export function recordOf(step) {
  if (!step || typeof step !== 'object') return ''
  const parts = []
  if (step.record !== undefined && step.record !== null) {
    if (typeof step.record === 'string') {
      if (step.record.trim()) parts.push(step.record.trim())
    } else {
      try { parts.push(JSON.stringify(step.record, null, 2)) } catch { parts.push(String(step.record)) }
    }
  }
  if (textOf(step.file)) parts.push(`File: ${textOf(step.file)}`)
  return parts.join('\n\n')
}

/** Which answer option a SEND.md autonomy says: Hax, you confirm, or only you. */
export function whoAnswers(autonomy) {
  const raw = String(autonomy ?? '').trim()
  if (!raw) return ''
  const norm = raw.toLowerCase().replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (norm.includes('only you') || norm.includes('only me') || norm === 'you only' || norm === 'owner only') return 'only you'
  if (norm.startsWith('agent') || norm === 'hax' || norm === 'ai') return 'Hax'
  if (norm.includes('confirm') || norm.includes('decid') || norm.includes('owner') || norm.includes('you')) return 'you confirm'
  if (norm.includes('only')) return 'only you'
  return raw
}

const tableRow = (line) => /^\s*\|.*\|\s*$/.test(line)
const tableSep = (line) => /^\s*\|?[\s:|-]+\|?\s*$/.test(line) && /-/.test(line)
const tableCells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim())

/** The form fields table in SEND.md: field, answer, and who answers it. Returns [] when there is no table. */
export function parseSendFields(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n')
  for (let i = 0; i < lines.length; i++) {
    if (!tableRow(lines[i]) || i + 1 >= lines.length || !tableSep(lines[i + 1])) continue
    const head = tableCells(lines[i]).map((h) => h.toLowerCase())
    const fieldCol = head.findIndex((h) => /^(field|question)\b/.test(h))
    if (fieldCol === -1) continue
    let answerCol = head.findIndex((h) => /^(answer|value|what goes in|what to put|response)\b/.test(h))
    if (answerCol === -1) answerCol = head.findIndex((h, idx) => idx !== fieldCol && !/autonomy|whose|who|bank/.test(h))
    const whoCol = head.findIndex((h) => /autonomy|whose|who answers|^who$|answered by/.test(h))
    const rows = []
    let j = i + 2
    while (j < lines.length && tableRow(lines[j])) {
      const cells = tableCells(lines[j])
      if (cells.every((c) => !c)) { j++; continue }
      const field = cells[fieldCol] ?? ''
      const answer = answerCol >= 0 ? (cells[answerCol] ?? '') : ''
      const autonomy = whoCol >= 0 ? (cells[whoCol] ?? '') : ''
      if (field || answer) rows.push({ field, answer, autonomy, who: whoAnswers(autonomy) })
      j++
    }
    if (rows.length) return rows
  }
  return []
}

/** Where each claim comes from: the paths in the outgoing papers' `<!-- claims: ... -->` tags, with counts. */
export function claimCounts(role) {
  const names = new Set(OUT_PAPERS.map((p) => p.name))
  const counts = new Map()
  for (const paper of asList(role?.papers)) {
    if (!paper || !names.has(paper.name) || typeof paper.text !== 'string') continue
    const re = /<!--\s*claims:\s*([\s\S]*?)-->/g
    let match
    while ((match = re.exec(paper.text))) {
      for (const path of match[1].split(/\s+/).map((s) => s.trim()).filter(Boolean)) {
        counts.set(path, (counts.get(path) ?? 0) + 1)
      }
    }
  }
  return [...counts.entries()]
    .map(([path, count]) => ({ path, count }))
    .sort((a, b) => b.count - a.count || a.path.localeCompare(b.path))
}

/** One account line from the applying block: whether there is one, how, and when. */
export function accountText(account) {
  if (!account || typeof account !== 'object' || Array.isArray(account)) return ''
  const method = textOf(account.method)
  const created = whenText(account.created)
  if (account.exists === true) return ['Account exists', method, created ? `created ${created}` : ''].filter(Boolean).join(', ')
  if (account.exists === false) return method ? `No account yet (${method})` : 'No account yet'
  return [method, created ? `created ${created}` : ''].filter(Boolean).join(', ')
}

/** The applying block's cards: where, platform, account, how Hax fills it. Empty parts are left out. */
export function applyingCards(applying) {
  if (!applying || typeof applying !== 'object' || Array.isArray(applying)) return []
  const cards = [
    { label: 'Where', value: textOf(applying.site) },
    { label: 'Form runs on', value: textOf(applying.platform) },
    { label: 'Account', value: accountText(applying.account) },
    { label: 'How Hax fills it', value: textOf(applying.mode_label) || textOf(applying.mode) },
  ].filter((c) => c.value)
  return cards
}

/** The applying steps, each with its state's mark and word. */
export function applyingSteps(applying) {
  const steps = asList(applying?.steps).filter((s) => s && typeof s === 'object')
  return steps.map((step) => {
    const state = textOf(step.state).toLowerCase()
    const key = state === 'done' ? 'pass' : state === 'wait' ? 'wait' : state === 'doing' ? 'warn' : 'todo'
    const label = state === 'done' ? 'Done' : state === 'wait' ? 'Waiting' : state === 'doing' ? 'In progress' : state === 'todo' ? 'To do' : textOf(step.state) || 'To do'
    const glyph = key === 'pass' ? '✓' : key === 'wait' ? '!' : key === 'warn' ? '!' : '○'
    return { state: state || 'todo', key, label, glyph, text: textOf(step.text), when: textOf(step.when) }
  })
}

export function canCheck(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && textOf(role?.stage) === 'found' && assessSteps(role).length === 0
}

export function canGetReady(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && stageN(role) < 5
}

export function canWalk(role) {
  const n = stageN(role)
  return Boolean(textOf(role?.app_id)) && !role?.ended && (n === 3 || n === 4)
}

export function canMarkSent(role) {
  return Boolean(textOf(role?.app_id)) && !role?.ended && stageN(role) === 4
}

/** A short, truthful summary of the assess chain when no fit.md or assess.md paper exists. */
export function assessSummary(assess, steps) {
  const list = asList(steps).length ? asList(steps) : asList(assess?.steps)
  if (!list.length) return ''
  const stoppedAt = textOf(assess?.stopped_at)
  const stopped = list.find((s) => stepResult(s).key === 'fail') || (stoppedAt ? list.find((s) => s?.step === stoppedAt) : null)
  if (stopped) {
    const detail = textOf(stopped.detail).replace(/[.\s]+$/, '')
    return detail
      ? `Checked against your record and your rules. Stopped at ${stepLabel(stopped)}: ${detail}.`
      : `Checked against your record and your rules. Stopped at ${stepLabel(stopped)}.`
  }
  const passed = list.filter((s) => stepResult(s).key === 'pass').length
  const doubts = list.filter((s) => stepResult(s).key === 'warn').length
  const parts = []
  if (passed) parts.push(`${passed} ${passed === 1 ? 'step' : 'steps'} passed`)
  if (doubts) parts.push(`${doubts} with a doubt`)
  const tail = parts.length ? ` ${parts.join(', ')}.` : ''
  return `Checked against your record and your rules.${tail} Each step is under How Hax checked it.`
}

const FIELD_LABELS = Object.freeze({
  date: 'Date', time: 'Time', location: 'Where', interviewer: 'Interviewer', interviewer_role: 'Interviewer',
  role: 'Role', company: 'Company', format: 'Format', notes: 'Notes', link: 'Link', outcome: 'Outcome',
  salary: 'Pay', start: 'Start', deadline: 'Deadline', reason: 'Why', subject: 'Subject', from_domain: 'From',
  note: 'Note', duration_minutes: 'Duration',
})

// Internal mail and event plumbing stays out of the After tab; the words the person needs remain.
const HIDDEN_AFTER_KEYS = new Set(['message_id', 'account', 'decided_by', 'confidence', 'source', 'received_at', 'kind'])

export function fieldLabel(key) {
  const raw = String(key ?? '').trim()
  if (!raw) return ''
  if (FIELD_LABELS[raw]) return FIELD_LABELS[raw]
  const words = raw.replace(/[_-]+/g, ' ').trim()
  return words ? words[0].toUpperCase() + words.slice(1) : ''
}

/** The After tab's events, each with its words and its own fields. */
export function afterEvents(role) {
  const out = []
  for (const raw of asList(role?.after)) {
    if (!raw || typeof raw !== 'object') continue
    const fieldMap = raw.fields && typeof raw.fields === 'object' && !Array.isArray(raw.fields) ? raw.fields : {}
    const fields = Object.entries(fieldMap)
      .filter(([key]) => !HIDDEN_AFTER_KEYS.has(key))
      .filter(([, value]) => value !== undefined && value !== null && String(value).trim() !== '')
      .map(([key, value]) => ({
        label: fieldLabel(key),
        value: typeof value === 'object' ? JSON.stringify(value) : String(value).trim(),
      }))
    out.push({
      on: textOf(raw.on),
      event: textOf(raw.event),
      subject: textOf(fieldMap.subject),
      when: textOf(raw.when) || whenText(raw.on),
      kind: textOf(raw.kind_label) || textOf(raw.event),
      text: textOf(raw.text),
      fields,
    })
  }
  return out
}

/** What happened by date, from the role's own story lines. */
export function storyLines(role) {
  return asList(role?.story)
    .filter((item) => item && typeof item === 'object' && textOf(item.text))
    .map((item) => ({ on: textOf(item.on), when: textOf(item.when) || whenText(item.on), text: textOf(item.text) }))
}

/** People links for the After tab, named from the contacts read when it has them. */
export function personRows(ids, peopleList) {
  const known = asList(peopleList)
  const out = []
  for (const raw of asList(ids)) {
    const id = textOf(raw)
    if (!id) continue
    const found = known.find((p) => p && p.id === id)
    out.push({
      id,
      name: textOf(found?.name) || id,
      sub: [textOf(found?.role), textOf(found?.company)].filter(Boolean).join(', '),
    })
  }
  return out
}

export function safeUrl(url) {
  const value = textOf(url)
  if (!value) return ''
  if (typeof URL === 'function') {
    try {
      const parsed = new URL(value)
      return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? value : ''
    } catch {
      return ''
    }
  }
  return /^https?:\/\/[^\s]+$/i.test(value) ? value : ''
}

export { EMPTY_TABS }
