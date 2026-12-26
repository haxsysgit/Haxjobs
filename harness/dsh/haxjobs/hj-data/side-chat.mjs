// Plan 047 S4 (owner, 24 December: "most things in the app can be selected and you can use the Ask Hax, which will open
// a side chat"). A question asked beside a page has a chat of its own, so it neither takes the person away nor fills
// Hax's own chat.
//
//   Which chat: one for each thing asked about, for the day. Asking again about the same thing carries on in it.
//   What it knows: where it was asked from, the last few things said in Hax's own chat, and how the last side chat about
//   this ended. Everything else it reads from the record, which every chat shares.
//   What Hax knows after: one note in its own chat, which starts no work and costs nothing until Hax next speaks.
import { createHash, randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { handoffParts, dayOf } from './rollover.mjs'

export const SIDE_SOURCE = 'haxjobs-side'
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}', SIDE = new RegExp(`^side-${UUID}$`)
export const sideChatId = () => `side-${randomUUID()}`
export const isSideChat = (sessionId) => SIDE.test(String(sessionId ?? ''))
const KEEP = 60, NOTE_TURNS = 4

export function sideChatFile(workspace, home = homedir()) {
  return join(home, '.dsh', 'haxjobs-side', `${createHash('sha256').update(String(workspace)).digest('hex').slice(0, 16)}.json`)
}

/** What the person typed, without the quote and the references the app put above it. */
export function askedWords(text) {
  const lines = String(text ?? '').split('\n')
  if (!lines[0]?.startsWith('[Quoted from ')) return lines.join('\n').trim()
  const end = lines.findIndex((l) => !l.trim())
  return end < 0 ? '' : lines.slice(end + 1).join('\n').trim()
}

const clip = (text, n) => { const t = String(text ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t }
/** The last few things the person and Hax said, one line each. What a tool returned is left out: it can be read again. */
const lately = (events, keep) => handoffParts(events, { keep }).last.map((t) => ({ asked: clip(askedWords(t.person.join(' ')), 300), answered: clip(t.reply, 500) })).filter((t) => t.asked || t.answered)
const saidLines = (turns) => turns.flatMap((t) => [t.asked ? `- They said: "${t.asked}"` : null, t.answered ? `- You said: "${t.answered}"` : null]).filter(Boolean)

/** How a side chat starts: what it is, how to be in it, and the little it needs from before. */
export function sideStart(label, { main = [], before = null } = {}) {
  return [
    `[Side chat about: ${label}]`,
    'The person is on a page of the app and has asked you something beside it. You are the same Hax, with the same tools, the same rules and the same things that need their yes.',
    'Read what each [ref: ...] names through its tool before you answer; the quote only shows what they picked. A [ref: place:...] is just the page they were on. Stay on this subject, and be brief: the column is narrow and they are still looking at the page. If they settle something, save it now in the usual way, because the record is what your other chats go by. Your main chat is told what was said here, so do not repeat it there.',
    ...(before?.length ? ['', 'How the last side chat about this ended:', ...saidLines(before)] : []),
    ...(main.length ? ['', 'Last said in your main chat, for background only:', ...saidLines(main)] : []),
  ].join('\n')
}

/**
 * @param openChat  (sessionId) => the live agent of a saved chat, or undefined
 * @param startChat (label) => { sessionId, agent }
 * @param readChat  (sessionId) => a side chat's events
 * @param readMain  () => the events of Hax's own chat
 * @param hax       () => Hax's agent when its chat is open; it is never opened for a note
 */
export function createSideChats({ file, openChat, startChat, readChat = async () => [], readMain = async () => [], hax, now = () => new Date(), zone = () => 'UTC', log = () => {} }) {
  let state = null
  const load = () => {
    if (state) return state
    try { state = JSON.parse(readFileSync(file, 'utf8')) } catch { state = {} }
    state = { chats: Array.isArray(state.chats) ? state.chats : [], notes: Array.isArray(state.notes) ? state.notes : [] }
    return state
  }
  const save = () => {
    state.chats = state.chats.slice(-KEEP)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2) + '\n', { mode: 0o600 })
    renameSync(`${file}.tmp`, file)
  }
  const message = (text, source) => ({ role: 'user', id: randomUUID(), content: [{ type: 'text', text }], source })
  const eventsOr = async (read, what) => { try { return await read() } catch (error) { log(`hj-data: ${what} could not be read, so the side chat starts without it`, error); return [] } }

  const busy = new Map()
  /** Sends the question to the chat about this for today, starting it when there is none. */
  const ask = (question) => {
    const next = (busy.get(question.key) ?? Promise.resolve()).catch(() => {}).then(() => askNow(question))
    busy.set(question.key, next)
    return next
  }
  const askNow = async ({ key, label, text }) => {
    load()
    const day = dayOf(now(), zone()), last = state.chats.findLast((c) => c.key === key)
    let agent = last?.day === day ? await openChat(last.sessionId) : undefined, chat = agent ? last : null
    if (!chat) {
      const main = lately(await eventsOr(readMain, "Hax's own chat"), 3)
      const made = await startChat(label)
      agent = made.agent
      agent.inject(message(sideStart(label, { main, before: last?.ended ?? null }), { kind: SIDE_SOURCE, form: 'notice', about: label }))
      chat = { key, label, day, sessionId: made.sessionId, at: null, ended: null }
      state.chats.push(chat)
    }
    chat.at = now().toISOString()
    save()
    agent.followup(message(text, { kind: 'user' }))
    return { sessionId: chat.sessionId, key, label: chat.label }
  }

  /** A side chat finished answering: how it stands is kept, and a note about it waits for Hax. */
  const ended = async (sessionId) => {
    if (!isSideChat(sessionId)) return
    const chat = load().chats.find((c) => c.sessionId === sessionId)
    if (!chat) return
    const [turn] = lately(await eventsOr(() => readChat(sessionId), 'a side chat'), 1)
    if (!turn) return
    chat.ended = [turn]
    const waiting = state.notes.find((n) => n.sessionId === sessionId)
    if (waiting) waiting.turns = [...waiting.turns, turn].slice(-NOTE_TURNS)
    else state.notes.push({ sessionId, label: chat.label, turns: [turn] })
    save()
  }

  let telling = false
  /** Gives Hax the notes that wait, once its own chat is open and it is not in the middle of something. */
  const tell = async () => {
    if (telling || !load().notes.length) return
    telling = true
    try {
      const agent = await hax()
      if (!agent || agent.status === 'running') return
      for (const note of [...state.notes]) {
        agent.inject(message([`[Side chat] For your information, nothing to answer. Beside "${note.label}", in a side chat with you:`, ...saidLines(note.turns), 'What was changed is already in the record.'].join('\n'), { kind: SIDE_SOURCE, form: 'notice', about: note.label }))
        state.notes = state.notes.filter((n) => n !== note)
        save()
      }
    } catch (error) { log('hj-data: Hax could not be told about a side chat; the note is kept', error) } finally { telling = false }
  }
  /** Today's side chats, the newest first. */
  const list = () => load().chats.filter((c) => c.day === dayOf(now(), zone())).map(({ sessionId, key, label, at }) => ({ sessionId, key, label, at })).reverse().sort((a, b) => String(b.at).localeCompare(String(a.at)))
  return { ask, ended, tell, list }
}
