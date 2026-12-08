// Operations (Plan 017k; owner, 2026-12-07: "operations should work like inline, but can be inspected" and "haxjobs is
// a ui of hj and the model"). An operation is one thing the person can ask for, with two callers: the app's button and
// Hax's tool. It lives here, never in the app.
//
// - instant: a checked hj write with no model call (put a role aside, keep it for later, and their undos).
// - task: a brief Hax carries out. The app starts Hax on it in the background and shows the steps on the card; Hax,
//   calling op_run itself, gets the same brief and does the work in its own chat. The result is a file in the role's
//   folder, which the dossier opens.
//
//   listOps()                                      every operation, for the tool description and the app
//   planOp(root, name, args)                       what it would do; for a task, the brief and the result file
//   runOp(root, name, args)                        an instant op writes; a task op returns its brief, writing nothing
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { readTimeline, roleStates } from './timeline.mjs'
import { setHold, liftHold } from './hold.mjs'
import { saveRoles, unsaveRoles } from './save.mjs'

const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const MEETING = { interview: 'interview', intro_call: 'intro call', screen: 'intro call' }

const nameOf = (r) => [r?.company, r?.role].filter(Boolean).join(', ') || r?.app_id

function roleOf(root, appId, now) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) throw new Error(`hj op: "${appId ?? ''}" is not a role id`)
  const { events } = readTimeline(paths(root).timeline)
  const r = roleStates(events, now).find((x) => x.app_id === appId)
  if (!r) throw new Error(`hj op: ${appId} is not in the timeline`)
  return r
}

const folder = (root, appId) => join(paths(root).applications, appId)
const rel = (appId, file) => `campaign/applications/${appId}/${file}`

/** The brief for preparing an interview: what to read, what to write, and the rules that hold. */
function interviewBrief(root, r, person) {
  const meeting = MEETING[r.reply?.kind] ?? 'interview'
  const when = r.interview_at ? ` on ${r.interview_at}` : ''
  const have = ['posting.md', 'fit.md', 'SEND.md', 'answers.md', 'cover.md', 'cv.md'].filter((f) => existsSync(join(folder(root, r.app_id), f)))
  const first = (person ?? '').split(' ')[0] || 'the person'
  return [
    `Prepare ${first} for the ${meeting} with ${r.company ?? r.app_id} for ${r.role ?? 'the role'} (${r.app_id})${when}.`,
    '',
    'First list your steps with todo_write, and keep the list current as you work, so the card can show them.',
    `Read the role's papers in ${rel(r.app_id, '')}${have.length ? ` (${have.join(', ')})` : ''} and its timeline lines (timeline_status with app_id).`,
    'Read the person through model_find by the posting\'s themes, and model_get for what you use.',
    `Then write ${rel(r.app_id, 'interview.md')}, short enough to read in ten minutes:`,
    '- who they are and what they make, from their own site if you can read it (say so if you could not);',
    '- what this conversation is likely to test, from the advert;',
    '- three stories from the model that answer it, each with the model paths it rests on;',
    '- the questions they are likely to ask, each with a short answer in his voice;',
    '- two or three questions to ask them;',
    '- the practical part: when, where or which link, who, what to have open.',
    '',
    'The claim rules hold: only usable values, nothing invented, no numbers that are not in the model. Where a story needs',
    'preparation he has not done, say so in the file instead of papering over it. Never send, message or apply.',
    'End with log_entry: what was asked, the file written, how to check it.',
  ].join('\n')
}

export const OPS = Object.freeze({
  not_for_me: {
    label: 'Not this one', kind: 'instant', needs: ['app_id'], undo: 'bring_back',
    does: 'Puts a role aside at the person\'s word: a hold/set line, so it leaves the brief, next and Today.',
    plan: (root, r, a) => ({ says: `Put ${nameOf(r)} aside`, reason: a.reason || 'Not this one (the owner, from Today)' }),
    run: (root, r, a, w) => {
      const out = setHold(root, { ids: [r.app_id], reason: a.reason || 'Not this one (the owner, from Today)', by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      if (!out.held.length) throw new Error(`hj op: ${r.app_id} is ${out.skipped[0]?.why ?? 'not in the bin'}`)
      return { said: `Put ${nameOf(r)} aside`, held: out.held, lines: out.lines }
    },
  },
  bring_back: {
    label: 'Bring it back', kind: 'instant', needs: ['app_id'], undo: 'not_for_me',
    does: 'Brings a role put aside back into view: a hold/lifted line.',
    plan: (root, r) => ({ says: `Bring ${nameOf(r)} back` }),
    run: (root, r, a, w) => {
      const out = liftHold(root, { ids: [r.app_id], reason: a.reason || 'Brought back (the owner, from Today)', by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Brought ${nameOf(r)} back`, lifted: out.lifted }
    },
  },
  later: {
    label: 'Later', kind: 'instant', needs: ['app_id'], undo: 'not_later',
    does: 'Keeps a role to come back to: a role/saved line (apply_later), with an optional by_date.',
    plan: (root, r) => ({ says: `Keep ${nameOf(r)} for later` }),
    run: (root, r, a, w) => {
      if (a.by_date && !DATE.test(a.by_date)) throw new Error('hj op: by_date must be YYYY-MM-DD')
      const out = saveRoles(root, { ids: [r.app_id], reason: a.reason || 'Later (the owner, from Today)', kind: 'apply_later', by_date: a.by_date ?? null, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Kept ${nameOf(r)} for later${a.by_date ? `, by ${a.by_date}` : ''}`, saved: out.saved }
    },
  },
  not_later: {
    label: 'Not later', kind: 'instant', needs: ['app_id'], undo: 'later',
    does: 'Ends a role\'s save: a role/unsaved line.',
    plan: (root, r) => ({ says: `Stop keeping ${nameOf(r)} for later` }),
    run: (root, r, a, w) => {
      const out = unsaveRoles(root, { ids: [r.app_id], reason: a.reason || 'Not later after all (the owner, from Today)', by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Stopped keeping ${nameOf(r)} for later`, unsaved: out.unsaved }
    },
  },
  prepare_interview: {
    label: 'Prepare me', kind: 'task', needs: ['app_id'], result: 'interview.md',
    does: 'Hax prepares the person for an interview or intro call: reads the role\'s papers and the model, and writes interview.md in the role\'s folder.',
    plan: (root, r) => ({
      says: `Prepare you for ${r.company ?? r.app_id}`,
      title: `Prep: ${nameOf(r)}`,
      prompt: interviewBrief(root, r, paths(root).person?.full_name),
    }),
  },
})

/** Every operation, for a tool description, a list or the app. */
export function listOps() {
  return Object.entries(OPS).map(([name, o]) => ({ name, label: o.label, kind: o.kind, needs: o.needs, does: o.does, ...(o.undo ? { undo: o.undo } : {}), ...(o.result ? { result: o.result } : {}) }))
}

function opOf(name) {
  if (typeof name !== 'string' || !Object.hasOwn(OPS, name)) throw new Error(`hj op: "${name ?? ''}" is not an operation; they are ${Object.keys(OPS).join(', ')}`)
  return OPS[name]
}

/** What an operation would do, writing nothing. A task gives its brief and its result file, and whether that exists. */
export function planOp(root, name, args = {}, { now = new Date() } = {}) {
  const o = opOf(name)
  const r = roleOf(root, args.app_id, now)
  const p = o.plan(root, r, args)
  const out = { op: name, kind: o.kind, label: o.label, app_id: r.app_id, ...p }
  if (o.undo) out.undo = o.undo
  if (o.result) {
    out.result = rel(r.app_id, o.result)
    out.exists = existsSync(join(folder(root, r.app_id), o.result))
  }
  return out
}

/**
 * Run an operation. An instant op writes through its checked hj write and says what it did (wrote: true unless a dry
 * run). A task op writes nothing and returns its brief (wrote: false), which the caller carries out: Hax in its own
 * chat, or the app by starting Hax on it.
 */
export function runOp(root, name, args = {}, { by, model, dryRun = false, now = new Date() } = {}) {
  const o = opOf(name)
  if (o.kind === 'task') return { ...planOp(root, name, args, { now }), wrote: false, next: 'Carry out the brief in prompt; the result goes in the file named by result.' }
  if (by !== 'owner' && by !== 'agent') throw new Error('hj op: by must be owner or agent')
  if (typeof model !== 'string' || !model.trim()) throw new Error('hj op: model is required (the caller, for example haxjobs-app)')
  const r = roleOf(root, args.app_id, now)
  const out = o.run(root, r, args, { by, model, dryRun, now })
  return { op: name, kind: 'instant', app_id: r.app_id, ...out, ...(o.undo ? { undo: o.undo } : {}), dry_run: dryRun, wrote: !dryRun }
}
