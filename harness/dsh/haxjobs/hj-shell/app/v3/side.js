// Plan 047 S4: which side chat is open beside the page. Asking goes to the host, which decides the chat (one for each
// thing, for the day: hj-data/side-chat.mjs); this only remembers what is on screen, and keeps it over a reload.
import { useSyncExternalStore } from 'react'
import { formatAskEnvelope, subjectOf } from './ask.js'

const KEY = 'haxjobs.side.v1'
const remembered = () => { try { const c = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? 'null'); return typeof c?.sessionId === 'string' ? c : null } catch { return null } }
let state = { chat: null, chats: [], page: false, loaded: false }
const listeners = new Set()
const set = (next) => {
  state = { ...state, ...next }
  if ('chat' in next) { try { if (state.chat) globalThis.sessionStorage?.setItem(KEY, JSON.stringify(state.chat)); else globalThis.sessionStorage?.removeItem(KEY) } catch { /* storage off */ } }
  for (const l of [...listeners]) l()
}
const same = (list, chat) => list.filter((c) => c.sessionId !== chat.sessionId)

export const sideChat = {
  subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
  get: () => state,
  /** The panel says whether a page is on screen: beside Hax's own chat there is no side chat. */
  setPage(page) { if (state.page !== page) set({ page }) },
  open(chat) { set({ chat, chats: [chat, ...same(state.chats, chat)] }) },
  close() { set({ chat: null }) },
  /** Today's side chats. One left open before a reload opens again while it is still today's. */
  async load() {
    const out = await call('GET')
    const chats = Array.isArray(out.chats) ? out.chats : [], was = state.chat ?? remembered()
    set({ chats, loaded: true, chat: chats.find((c) => c.sessionId === was?.sessionId) ?? null })
  },
}
export const useSide = () => useSyncExternalStore(sideChat.subscribe, sideChat.get)

async function call(method, body) {
  const r = await globalThis.fetch('/haxjobs/side', { method, headers: { accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
  const out = await r.json().catch(() => null)
  if (!r.ok || !out?.ok) throw new Error(out?.error || 'Hax could not be asked')
  return out
}

/** Asks in the side chat about `subject` ({ key, label }) and opens it beside the page. */
export async function askBeside(subject, text) {
  const out = await call('POST', { key: subject.key, label: subject.label, text })
  const chat = { sessionId: out.sessionId, key: out.key, label: out.label }
  sideChat.open(chat)
  return chat
}

/** A question about something picked on a page: its words, its references, and the chat about it. */
export async function askAbout({ quote, refs, question, context }) {
  const text = formatAskEnvelope({ quote, refs, question, context }), subject = subjectOf(refs)
  if (!text || !subject) throw new Error('nothing was picked')
  return askBeside(subject, text)
}
