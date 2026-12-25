// Plan 041 S2: HaxJobs' calm presentation of DSH's native runtime approval request. DSH still owns the pending
// interaction, the answer ('allowed-once' or 'rejected') and the audit events; this bridge only replaces the composer
// takeover so the prompt reads like HaxJobs (plain words, one calm card, no developer chrome) instead of DSH's
// developer approval panel. HaxJobs' own owner approvals stay on the separate ApprovalCard and host ledger.
import React, { useMemo, useState } from 'react'
import CSS from './hax-approval.css'

const MODE_WORDS = {
  'danger-full-access': { access: 'Full access to this computer', title: 'Let Hax use Full access for this command?' },
  'workspace-write': { access: 'Write outside your person folder', title: 'Let Hax write outside your person folder?' },
  'read-only': { access: 'Read only', title: 'Let Hax run this command?' },
}

/** Shape a DSH approval request into the calm HaxJobs prompt. Pure, for tests. */
export function runtimeApprovalView(pending) {
  const raw = String(pending?.displayReason?.en ?? pending?.reason ?? '').trim()
  const escalation = raw.match(/^Allow this operation(?: on (.+?) in (.+?))? with ([a-z-]+) permissions:\s*([\s\S]+)$/)
  if (escalation) {
    const [, hostName, directory, mode, why] = escalation
    const words = MODE_WORDS[mode] || { access: mode, title: 'Let Hax do this outside your person folder?' }
    return {
      kicker: 'Runtime access',
      title: words.title,
      desc: why,
      access: words.access,
      scope: 'Once, for this command only',
      where: hostName ? `${hostName}${directory ? ` in ${directory}` : ''}` : null,
      allow: 'Allow once',
      deny: 'Not now',
    }
  }
  const tool = String(pending?.toolName ?? 'a tool')
  return {
    kicker: 'Runtime access',
    title: 'Let Hax use this tool?',
    desc: raw || `Hax's ${tool} tool asked for your permission before it runs.`,
    access: `Tool: ${tool}`,
    scope: 'Once, for this call only',
    where: null,
    allow: 'Allow once',
    deny: 'Not now',
  }
}

export function HaxApprovalPanel({ matched }) {
  const pending = matched
  const view = useMemo(() => runtimeApprovalView(pending), [pending?.key])
  const [answered, setAnswered] = useState(false)
  const [error, setError] = useState(null)
  if (!pending || pending.kind !== 'approval' || typeof pending.answer !== 'function') return null
  const decide = async (outcome) => {
    if (answered || !pending.answerable) return
    setAnswered(true); setError(null)
    try { await pending.answer(outcome) } catch (e) {
      if (pending.answerable) {
        setAnswered(false)
        setError('That did not go through. Try again.')
      }
      console.warn('haxjobs: runtime approval answer did not finish', e)
    }
  }
  const onKeyDown = (event) => {
    if (event.defaultPrevented || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const tag = event.target?.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return
    if (event.key === 'Enter') { if (tag === 'BUTTON') return; event.preventDefault(); void decide('allowed-once') }
    else if (event.key === 'Escape') { event.preventDefault(); void decide('rejected') }
  }
  return (
    <div className="hxs-seat" data-runtime-approval={pending.key} onKeyDown={onKeyDown}>
      <style>{CSS}</style>
      <div className="hxs-card" role="alertdialog" aria-labelledby="hxs-runtime-title">
        <div className="hxs-top"><span className="hxs-dot" aria-hidden="true" />Hax needs your yes · {view.kicker}</div>
        <div className="hxs-body">
          <h3 id="hxs-runtime-title">{view.title}</h3>
          <p className="hxs-sub">{view.desc}</p>
          <div className="hxs-rows">
            <div><span>Access</span><b>{view.access}</b></div>
            <div><span>Applies</span><b>{view.scope}</b></div>
            {view.where ? <div><span>Where</span><b>{view.where}</b></div> : null}
          </div>
          <p className="hxs-note">This applies once. HaxJobs still asks before applications, declarations, sign-ins and mail leave the house.</p>
          {error ? <p className="hxs-error" role="alert">{error}</p> : null}
        </div>
        <div className="hxs-foot">
          <button type="button" className="hxs-btn" disabled={answered} onClick={() => void decide('rejected')}>{view.deny}</button>
          <button type="button" className="hxs-btn pri" disabled={answered} onClick={() => void decide('allowed-once')}>{answered ? 'Working…' : view.allow}</button>
        </div>
      </div>
    </div>
  )
}

export default HaxApprovalPanel
