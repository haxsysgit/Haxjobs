// Plan 047 S3: the send card with every answer and file that will go. It shows and asks; the yes and Not yet are the
// same calls ApprovalCard has always made. Change and Open decide nothing.
import React, { useState } from 'react'
import { Icon } from './icons.jsx'
import { approvalOwner } from '../live.js'
import { opensInTab } from './compose.js'
import { clock, sheetGroups, sendTitle, waitingWhen } from './needs-cards.js'
import CSS from './needs.css'

const LONG = 70

/** Opens one file the card lists. The app hands it over only while it is unchanged since the card was made. */
export async function openSheetFile(requestId, name) {
  const res = await approvalOwner({ action: 'sheet_file', request_id: requestId, name })
  const got = res.data ?? res
  const type = /\.pdf$/i.test(got.name) ? 'application/pdf' : /\.(txt|md)$/i.test(got.name) ? 'text/plain' : 'application/octet-stream'
  const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(got.base64), (c) => c.charCodeAt(0))], { type }))
  const a = document.createElement('a')
  a.href = url; a.rel = 'noopener'
  if (opensInTab(type)) a.target = '_blank'; else a.download = got.name
  a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000)
}

/** The lists themselves. `onChange` is given only where an answer can still be changed. */
export function SheetBody({ sheet, requestId, onChange = null, busy = false }) {
  const groups = sheetGroups(sheet)
  const [editing, setEditing] = useState(null)
  const [words, setWords] = useState('')
  const [error, setError] = useState('')
  const open = async (name) => {
    setError('')
    try { await openSheetFile(requestId, name) } catch (e) { setError(String(e?.message ?? e)) }
  }
  const send = (e, label) => {
    e.preventDefault()
    if (words.trim()) onChange(label, words.trim())
  }
  const row = (a) => (
    <div key={a.label} className={`ny-qa${String(a.value).length > LONG ? ' long' : ''}`}>
      <span className="ny-qa-q">{a.label}</span>
      <span className="ny-qa-a">{a.value}
        {a.why ? <small>{a.why}</small> : null}
        {a.unread ? <small>This site does not show which button is pressed. Hax chose this one.</small> : null}
      </span>
      {onChange ? <button type="button" className="link" disabled={busy} aria-label={`Change the answer to ${a.label}`} onClick={() => { setEditing(editing === a.label ? null : a.label); setWords('') }}>Change</button> : <span />}
      {editing === a.label && onChange ? (
        <form className="ny-change" onSubmit={(e) => send(e, a.label)}>
          <input autoFocus value={words} onChange={(e) => setWords(e.target.value)} placeholder="Say what it should be" aria-label={`What ${a.label} should say`} />
          <button type="submit" className="btn small primary" disabled={!words.trim() || busy}>Tell Hax</button>
        </form>
      ) : null}
    </div>
  )
  return (
    <>
      {groups.check.length ? (
        <>
          <h3 className="check">Check {groups.check.length === 1 ? 'this one' : `these ${groups.check.length}`} first</h3>
          <div className="ny-box check">{groups.check.map(row)}</div>
        </>
      ) : null}
      {groups.files.length ? (
        <>
          <h3>Files that go <small>{groups.files.length}</small></h3>
          <div className="ny-box">
            {groups.files.map((f) => (
              <div className="ny-file" key={f.label}>
                <Icon name="file" size={15} />
                <span>{f.name} <small>{f.label}</small></span>
                <button type="button" className="link" aria-label={`Open ${f.name}`} onClick={() => open(f.name)}>Open</button>
              </div>
            ))}
          </div>
          {error ? <p className="ny-sheet-note bad" role="alert">{error}</p> : null}
        </>
      ) : null}
      {groups.rest.length ? (
        <>
          <h3>{groups.restTitle} <small>{groups.rest.length} {groups.rest.length === 1 ? 'answer' : 'answers'}</small></h3>
          <div className="ny-box">{groups.rest.map(row)}</div>
        </>
      ) : null}
      {groups.ticked.length ? (
        <>
          <h3>Ticked for you</h3>
          <div className="ny-box">{groups.ticked.map((label) => <div className="ny-file" key={label}><Icon name="check" size={15} /><span>{label}</span></div>)}</div>
        </>
      ) : null}
      {groups.blank.length ? (
        <>
          <h3>Left blank <small>optional on the form</small></h3>
          <div className="ny-box">{groups.blank.map((label) => <div className="ny-file" key={label}><Icon name="minus" size={15} /><span>{label}</span></div>)}</div>
        </>
      ) : null}
    </>
  )
}

/** The wide card that asks before an application goes. */
export function SendSheet({ request, onAllow, onDecline, onAsked = null, busy = false, error = null, inline = false }) {
  const p = request.payload ?? {}
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const wait = waitingWhen(request.expires_at)
  const change = async (label, words) => {
    setAsking(true); setNote('')
    try {
      const out = await approvalOwner({ action: 'change_answer', request_id: request.id, label, words })
      if (out.told) onAsked?.()
      else setNote('Hax could not be told. Say the change in the chat.')
    } catch (e) { setNote(String(e?.message ?? e)) }
    setAsking(false)
  }
  const tech = [['Site', p.site || request.site], ['Files', p.pack], ['Fingerprint', p.pack_hash || request.pack_hash]].filter(([, v]) => v)
  return (
    <section className="ny-sheet" role={inline ? 'region' : 'alertdialog'} aria-labelledby={`ny-sheet-${request.id}`}>
      <style>{CSS}</style>
      <div className="ny-sheet-head">
        <div className="ny-sheet-kind"><i />Hax needs your yes · Send application<span className={wait.soon ? 'amber' : ''}>{wait.soon ? wait.when : `Waits until ${clock(request.expires_at)}`}</span></div>
        <h2 id={`ny-sheet-${request.id}`}>{sendTitle(p.employer)}</h2>
        <p>{p.role ? `${p.role}. ` : ''}Hax has filled in the form{p.site ? ` on ${p.site}` : ''} and read it back. Nothing is sent yet.</p>
      </div>
      {request.earlier_press ? <p className="ny-sheet-note bad" role="alert">An earlier press at {clock(request.earlier_press)} may have gone through. Look for their email, or open the form, before you say yes.</p> : null}
      <div className="ny-sheet-body"><SheetBody sheet={request.sheet} requestId={request.id} onChange={change} busy={busy || asking} />
        {tech.length ? <details className="ny-tech"><summary>Technical details</summary><dl>{tech.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></details> : null}
      </div>
      {note || error ? <p className="ny-sheet-note bad" role="alert">{note || error}</p> : null}
      <div className="ny-sheet-foot">
        <p>Your yes sends these answers and files, once. Just before Submit, Hax reads the last page again. If an answer there or a file has changed, nothing goes and it asks again.</p>
        <button type="button" className="hjs-btn" onClick={onDecline} disabled={busy}>Not yet</button>
        <button type="button" className="hjs-btn pri" onClick={onAllow} disabled={busy}>Send application</button>
      </div>
    </section>
  )
}

/** The same lists with nothing to approve: after a card ran out, after sending, or where the person presses Submit. */
export function SheetReader({ card, title, note, actions = [], onClose }) {
  return (
    <section className="ny-sheet" role="dialog" aria-labelledby="ny-reader-title">
      <style>{CSS}</style>
      <div className="ny-sheet-head">
        <h2 id="ny-reader-title">{title}</h2>
        <p>{note}</p>
      </div>
      <div className="ny-sheet-body">{card.sheet ? <SheetBody sheet={card.sheet} requestId={card.request_id ?? card.id} /> : <p className="ny-tech">The list of answers for this card is no longer saved.</p>}</div>
      <div className="ny-sheet-foot">
        <button type="button" className="hjs-btn" onClick={onClose}>Close</button>
        {actions.map((a) => <button key={a.id} type="button" className={`hjs-btn${a.primary ? ' pri' : ''}`} onClick={a.run}>{a.label}</button>)}
      </div>
    </section>
  )
}

export default SendSheet
