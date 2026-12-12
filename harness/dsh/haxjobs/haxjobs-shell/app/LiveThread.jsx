import React, { useMemo } from 'react'
import { Thread } from './proto/Thread.jsx'
import { threadItems } from './thread.js'
import { op } from './live.js'

/** The prototype's Thread, filled from DSH's event window for the session the app is showing. */
export function LiveThread({ thread, browser = null, useChat, useSession, inputActions, renderSlot, onRefresh, onWalk }) {
  const order = useChat ? useChat((s) => s.order) : []
  const nodes = useChat ? useChat((s) => s.nodes) : null
  const running = useSession ? useSession((s) => s.running) : false
  const items = useMemo(() => {
    try { return threadItems({ order, node: (key) => nodes?.get(key), running, staticThread: thread, deck: thread?.id === 'today', browser }) } catch { return thread?.items ?? [] }
  }, [order, nodes, running, thread])
  const onSend = (text) => {
    if (!inputActions || !text.trim()) return
    try { inputActions.setDraft(text); inputActions.submit() } catch (e) { console.warn('haxjobs: the composer could not send', e) }
  }
  const onCard = (it, answer) => {
    const a = String(answer?.label ?? answer ?? '').toLowerCase()
    if (answer?.op?.name) {
      const call = op({ op: answer.op.name, ...answer.op }).then((out) => { if (answer.op.name === 'walk_application') onWalk?.(it, out) }).catch((e) => console.warn('haxjobs: could not run the answer', e))
      void call.then(() => onRefresh?.()).catch(() => {})
      return
    }
    if (answer?.reply) { onSend(answer.reply); return }
    if (!it?.app_id) return
    const call = /get it ready|send|go ahead|apply/.test(a)
      ? op({ op: 'walk_application', app_id: it.app_id }).then((out) => onWalk?.(it, out)).catch((e) => console.warn('haxjobs: could not prepare the role', e))
      : /not this|never/.test(a)
        ? op({ op: 'not_for_me', app_id: it.app_id }).catch((e) => console.warn('haxjobs: could not put the role aside', e))
        : /done|remind/.test(a)
          ? Promise.resolve()
          : op({ op: 'later', app_id: it.app_id, reason: 'From Today' }).catch((e) => console.warn('haxjobs: could not keep the role', e))
    void call.then(() => onRefresh?.()).catch(() => {})
  }
  return <Thread thread={{ ...(thread ?? {}), items }} onSend={onSend} onCard={onCard} renderSlot={renderSlot} />
}
