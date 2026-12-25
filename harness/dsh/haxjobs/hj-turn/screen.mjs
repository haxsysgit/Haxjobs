// Plan 047: what Hax has just asked the window to do: open a page, show a setting it changed, or show an email or message it wrote for the person to send. A pure fold over the
// built-in tool events of the chat. A call counts only once its result is back and is not an error, so a page that is not
// there never opens. The window acts on a fresh one and never on an old one (hj-shell/app/screen.js).
import { bareName, parseArgs } from './plan.mjs'

export const SCREEN_KEY = 'haxjobs.screen'
const WAITING_MAX = 8
const str = (v) => (typeof v === 'string' ? v.slice(0, 200) : null)

export const initScreen = () => ({ waiting: [], open: null, changed: null })

function settle(state, id, failed, at) {
  const call = state.waiting.find((c) => c.id === String(id))
  if (!call) return state
  const waiting = state.waiting.filter((c) => c !== call)
  const { kind, ...rest } = call
  // A message Hax may not send yet comes back refused, and that is when its card has just appeared.
  if (failed && kind !== 'card') return { ...state, waiting }
  return kind === 'open' ? { ...state, waiting, open: { ...rest, at } } : { ...state, waiting, changed: { id: call.id, at } }
}

export function foldScreen(rawState, event) {
  const state = rawState ?? initScreen(), d = event?.data ?? {}
  switch (event?.type) {
    case 'tool/call':
    case 'tool/ptc-dispatch-start': {
      const tool = bareName(d.name)
      const card = tool === 'mail_compose' || String(d.name ?? '').endsWith('browser__compose')
      if (tool !== 'app_open' && tool !== 'app_set' && !card) return state
      const id = String(event.type === 'tool/call' ? d.callId : d.subCallId), args = parseArgs(d.arguments)
      const call = tool === 'app_open' ? { kind: 'open', id, page: str(args.page), tab: str(args.tab), about: str(args.id) } : { kind: card ? 'card' : 'set', id }
      return { ...state, waiting: [...state.waiting, call].slice(-WAITING_MAX) }
    }
    case 'tool/result': return settle(state, d.message?.toolCallId, d.message?.isError === true, event.time ?? null)
    case 'tool/ptc-dispatch': return settle(state, d.subCallId, d.isError === true, event.time ?? null)
    default: return state
  }
}

export const screenSchema = {
  parse(value) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.waiting)) throw new Error('haxjobs.screen: not a screen state')
    return value
  },
}
export const screenView = ({ open, changed }) => ({ waiting: [], open, changed })
