// Plan 047 (owner, 24 December: "we should have the power to set that, stop making our settings useless"): the chat's own
// settings. They are saved with the person's settings (hj/lib/user-settings.mjs `chat`), so Hax can change them when asked.
// This file says what each one does: to our own rows (turn-fold.js, chat.css) and to DSH's, which are told the same thing.
import { CHAT_CHOICES, CHAT_DEFAULTS } from '../../../../../hj/lib/chat-choices.mjs'

export { CHAT_CHOICES }

/** The choices as they stand, each known one kept and the rest at their default. */
export function chatView(saved) {
  return Object.fromEntries(Object.entries(CHAT_CHOICES).map(([k, choices]) => [k, Object.hasOwn(choices, String(saved?.[k])) ? saved[k] : CHAT_DEFAULTS[k]]))
}

const WORK = Object.freeze({ hidden: 'compact', short: 'standard', detailed: 'detailed', everything: 'verbose' })
/** What DSH's own two settings forms hold for these choices, so both halves of the chat behave as one. */
export function dshForms(view) {
  return {
    'ui-chat': { transcriptView: WORK[view.work], collapseTiming: view.fold === 'done' ? 'completion' : 'next-input', foldedReplies: view.keep === 'all' ? 'all' : 'final', performanceUsage: view.usage === 'shown' ? 'detailed' : 'compact' },
    'hj-conversation': { busyEnter: view.busy === 'now' ? 'steer' : 'queue' },
  }
}

/** Whether a turn's work is showing before the person presses anything. */
export function staysOpen(view, { closed = false, latest = false } = {}) {
  if (view.fold === 'never') return true
  if (view.fold === 'next') return latest
  return !closed && latest
}

/** Keep DSH's forms on the person's choices. `forms` is DSH's `configForms`; a form that is not there is left alone. */
export function followForms(forms, readView, subscribe) {
  const sync = () => {
    for (const [id, fields] of Object.entries(dshForms(readView()))) {
      const form = forms.get(id), now = form.getSnapshot()
      if (now.status !== 'ready' || now.writable === false) continue
      for (const [field, value] of Object.entries(fields)) {
        const key = `${id}.${field}`
        if (now.value?.[field] === value) { asked.delete(key); continue }
        if (asked.get(key) === value) continue
        asked.set(key, value)
        Promise.resolve(form.set(field, value)).catch((error) => console.warn('haxjobs: could not pass a chat setting on', key, error))
      }
    }
  }
  const asked = new Map()
  const offs = [subscribe(sync), ...Object.keys(dshForms(readView())).map((id) => forms.get(id).subscribe(sync))]
  sync()
  return () => { for (const off of offs) off?.() }
}
