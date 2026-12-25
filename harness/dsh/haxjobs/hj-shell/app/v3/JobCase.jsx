import React, { useMemo } from 'react'
import { Icon } from './icons.jsx'
import { caseView } from './caseView.js'

// Plan 039: the hiring case on A job. One compact dossier: readiness in words, positioning, what the employer needs
// and the evidence that answers it, sources, questions for the owner, gaps, the two checks and the draft reply.
function CaseEvidence({ item }) {
  return (
    <li>
      <span className="case-claim">{item.claim}</span>
      {item.qualifier ? <span className="case-qual">With qualifier: {item.qualifier}</span> : null}
      {item.cites.length ? (
        <span className="case-cites" aria-label="Model cites">{item.cites.map((path) => <code key={path}>{path}</code>)}</span>
      ) : null}
      {item.gap ? <span className="case-gap">Gap: {item.gap}</span> : null}
    </li>
  )
}

export function CaseCard({ hiringCase, lead, busy, running, onReady }) {
  const c = useMemo(() => caseView(hiringCase, lead), [hiringCase, lead])
  if (!c) return null
  const leadLine = c.lead
    ? [c.lead.channelWord, c.lead.sender, c.lead.organisation, c.lead.receivedWhen].filter(Boolean).join(' · ')
    : ''
  const showReady = Boolean(c.lead) && !c.ready && typeof onReady === 'function'
  const drafts = [
    ['Draft reply', c.draft.reply],
    ['Draft message', c.draft.message],
    ['Draft cover note', c.draft.cover],
  ].filter(([, text]) => text)
  const auditTone = c.audit.present ? (c.audit.verdict === 'pass' && c.audit.current ? 'ok' : c.audit.stale ? 'muted' : 'warn') : 'muted'
  const criticTone = c.critic.present ? (c.critic.advance === true && c.critic.current ? 'ok' : c.critic.stale ? 'muted' : 'warn') : 'muted'
  const readyButton = showReady ? (
    <div className="case-acts">
      <button type="button" className="btn primary small" disabled={Boolean(busy) || running} onClick={onReady} aria-label={`Get ${c.role || c.employer || 'the lead'} ready`}>
        {busy === 'lead_ready' ? 'Starting…' : 'Get it ready'}
      </button>
      <span className="job-small">{c.hasCase ? 'Hax updates the case and runs whichever check is missing or stale.' : 'Hax builds the case, asks only what only you can answer, and runs the auditor and blind critic.'}</span>
    </div>
  ) : null
  return (
    <section className="job-sec job-case" aria-label="The hiring case">
      <div className="sec-head">
        <h2 className="h2">The case</h2>
        <span className={`chip case-ready tone-${c.tone}`} aria-label={`Case readiness: ${c.word}`}>{c.word}</span>
        {c.hasCase && c.meta ? <span className="sec-note">{c.meta}</span> : null}
      </div>
      <div className="case-card">
        {c.hasCase ? (
          <>
            {c.reasons.length && !c.ready ? (
              <div className="case-reasons" role="note">
                <span className="case-label">Still needed</span>
                <ul>
                  {c.reasons.slice(0, 4).map((reason, i) => <li key={i}>{reason}</li>)}
                  {c.reasons.length > 4 ? <li>and {c.reasons.length - 4} more</li> : null}
                </ul>
              </div>
            ) : null}
            {c.negativeReason ? <p className="case-negative"><b>Why not:</b> {c.negativeReason}</p> : null}
            {c.lead ? <p className="case-lead"><b>Lead:</b> {leadLine}{c.lead.messageRef ? ` · ${c.lead.messageRef}` : ''}</p> : null}
            {c.positioning ? (
              <div className="case-block">
                <h3 className="case-h">Positioning</h3>
                <p className="case-text">{c.positioning}</p>
              </div>
            ) : null}
            {c.nextStep ? (
              <div className="case-block">
                <h3 className="case-h">Next step</h3>
                <p className="case-text">{c.nextStep}</p>
              </div>
            ) : null}
            {c.questions.length ? (
              <div className="case-block case-ask">
                <h3 className="case-h">Questions for you</h3>
                <ul className="case-list">
                  {c.questions.map((q) => (
                    <li key={q.key}><b>{q.question}</b>{q.why ? <span className="case-why">{q.why}</span> : null}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {c.gaps.length ? (
              <div className="case-block">
                <h3 className="case-h">Gaps</h3>
                <ul className="case-list">
                  {c.gaps.map((g) => (
                    <li key={g.key}>
                      <span>{g.gap}</span>
                      {g.handling ? <span className="case-why">Handled: {g.handling}</span> : null}
                      {g.question ? <span className="case-why">Asked: {g.question}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {c.needs.length ? (
              <div className="case-block">
                <h3 className="case-h">What the employer needs</h3>
                <ul className="case-needs">
                  {c.needs.map((n) => (
                    <li key={n.id} className="case-need">
                      <div className="case-need-head"><b>{n.need}</b>{n.source ? <span className="case-need-src">{n.source}</span> : null}</div>
                      {n.evidence.length ? (
                        <ul className="case-ev">
                          {n.evidence.map((e) => <CaseEvidence key={e.key} item={e} />)}
                        </ul>
                      ) : <span className="case-gap">No evidence mapped yet.</span>}
                    </li>
                  ))}
                </ul>
                {c.looseEvidence.length ? (
                  <div className="case-loose">
                    <h3 className="case-h">More evidence</h3>
                    <ul className="case-ev">{c.looseEvidence.map((e) => <CaseEvidence key={e.key} item={e} />)}</ul>
                  </div>
                ) : null}
              </div>
            ) : null}
            {c.objections.length ? (
              <div className="case-block">
                <h3 className="case-h">Objections and answers</h3>
                <ul className="case-list case-objections">
                  {c.objections.map((o) => (
                    <li key={o.key}><b>{o.objection}</b><span className="case-why">{o.response}</span></li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="case-brain">
              <div className="case-brain-col">
                <h3 className="case-h">Evidence auditor</h3>
                <p className="case-text">
                  <span className={`chip case-brain-chip tone-${auditTone}`}>{c.audit.word}</span>
                  {c.audit.checkedWhen ? <span className="case-when"> {c.audit.checkedWhen}</span> : null}
                  {c.audit.present && c.audit.stale ? <span className="case-when"> · stale, audit again</span> : null}
                </p>
                {c.audit.issues.length ? (
                  <ul className="case-list">
                    {c.audit.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                  </ul>
                ) : null}
              </div>
              <div className="case-brain-col">
                <h3 className="case-h">Blind recruiter critic</h3>
                <p className="case-text">
                  <span className={`chip case-brain-chip tone-${criticTone}`}>{c.critic.word}</span>
                  {c.critic.probabilityWord ? <span className="case-when"> · {c.critic.probabilityWord} likely</span> : null}
                  {c.critic.checkedWhen ? <span className="case-when"> · {c.critic.checkedWhen}</span> : null}
                  {c.critic.present && c.critic.stale ? <span className="case-when"> · stale, critic again</span> : null}
                </p>
                {c.critic.reasonsFor.length ? <p className="case-text case-reasons-line"><b>For:</b> {c.critic.reasonsFor.join(' ')}</p> : null}
                {c.critic.reasonsAgainst.length ? <p className="case-text case-reasons-line"><b>Against:</b> {c.critic.reasonsAgainst.join(' ')}</p> : null}
                {c.critic.improvements.length ? (
                  <details className="case-more">
                    <summary>Improvements ({c.critic.improvements.length})</summary>
                    <ul className="case-list">{c.critic.improvements.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </details>
                ) : null}
              </div>
            </div>
            {c.sources.length ? (
              <div className="case-block">
                <h3 className="case-h">Sources</h3>
                <ul className="case-sources">
                  {c.sources.map((s) => (
                    <li key={s.key}>
                      <span className="case-src-line">
                        {s.url
                          ? <a className="link" href={s.url} target="_blank" rel="noreferrer noopener">{s.title} <Icon name="external" size={11} /></a>
                          : <b>{s.title}</b>}
                        {s.readWhen ? <time dateTime={s.readAt}>{s.readWhen}</time> : null}
                      </span>
                      {s.quote ? <q className="case-quote">{s.quote}</q> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {drafts.map(([label, text]) => (
              <div className="case-block" key={label}>
                <h3 className="case-h">{label}</h3>
                <p className="case-text case-draft">{text}</p>
              </div>
            ))}
            {c.draft.cvNotes ? <p className="case-text case-cv-notes"><b>CV notes:</b> {c.draft.cvNotes}</p> : null}
            {c.narrative ? (
              <details className="case-more">
                <summary>Narrative</summary>
                <p className="case-text case-draft">{c.narrative}</p>
              </details>
            ) : null}
            {readyButton}
          </>
        ) : (
          <div className="case-none">
            <p className="job-small">No hiring case yet.{c.lead ? ' Hax builds it when you get the lead ready.' : ''}</p>
            {c.lead ? <p className="case-lead"><b>Lead:</b> {leadLine}{c.lead.messageRef ? ` · ${c.lead.messageRef}` : ''}</p> : null}
            {readyButton}
          </div>
        )}
      </div>
    </section>
  )
}
