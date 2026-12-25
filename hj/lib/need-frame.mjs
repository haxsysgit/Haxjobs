// Plan 047 (owner, 22 December: Needs you is "sloppy ... with different kinds of useless buttons not decided by" Hax):
// Hax words a waiting item for the person. One question, one line on why, and one or two answers it would act on, kept as
// an item/framed line in campaign/foryou.jsonl. A button only sends its words to Hax, so a framing can never approve,
// send or accept anything by itself. The app's own plain buttons stand in until Hax has framed the item, and again once
// the item changes under it.
import { foryou, appendForyouEvent, validateForyouId, needPrint, FORYOU_FILE } from './foryou.mjs'

export const FRAME_MAX = Object.freeze({ ask: 90, why: 220, label: 32, reply: 400, options: 2 })
const clean = (v) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()

function field(value, name) {
  const s = clean(value)
  if (!s) throw new Error(`need frame: ${name} is required`)
  if (s.length > FRAME_MAX[name]) throw new Error(`need frame: ${name} is at most ${FRAME_MAX[name]} characters`)
  return s
}

/** Put Hax's question, reason and answers on one waiting item. */
export function frameNeed(root, { id, ask, why, options, now = new Date(), dryRun = false } = {}) {
  const cleanId = validateForyouId(id, 'id')
  const need = foryou(root, { now }).needs.find((n) => n.id === cleanId)
  if (!need) throw new Error(`need frame: ${cleanId} is not waiting on Needs you`)
  // A question Hax asked in a chat, and an approval, carry their own exact answers.
  if (cleanId.startsWith('question:') || need.source === 'approval') throw new Error('need frame: a question or an approval keeps its own answers')
  if (!Array.isArray(options) || options.length < 1 || options.length > FRAME_MAX.options) throw new Error('need frame: give one or two options, the recommended one first')
  const list = options.map((o) => ({ label: field(o?.label, 'label'), reply: field(o?.reply, 'reply') }))
  if (new Set(list.map((o) => o.label.toLowerCase())).size !== list.length) throw new Error('need frame: the two options need different labels')
  const frame = { ask: field(ask, 'ask'), why: field(why, 'why'), options: list }
  appendForyouEvent(root, { event: 'item/framed', id: cleanId, by: 'hax', now, dryRun, extra: { ...frame, of: needPrint(need) } })
  return { said: `Worded for Needs you: ${frame.ask}`, id: cleanId, ...frame, file: FORYOU_FILE, dry_run: dryRun, wrote: !dryRun }
}
