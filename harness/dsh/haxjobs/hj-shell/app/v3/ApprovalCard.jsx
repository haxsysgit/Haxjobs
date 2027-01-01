// Plan 041 S3/S4: one shared owner-approval card for every action that needs the person's yes. The card is a pure
// presentation of a host request (`type`, `summary`, `payload`, bindings, expiry); the host mints the grant on Allow.
// No approval flag is ever written from here; the app calls its own owner route. Plan 059 brings the card into the Kimi
// shell with the HaxJobs types: Application, Declaration, Sign in, Mail and Standing rule.
import React, { useState } from 'react'
import { Icon } from './icons.jsx'
import { generatePassword } from './cred.js'
import { SendSheet } from './SendSheet.jsx'
import { clock } from './needs-cards.js'

const KIND = { submit: 'Application', declaration: 'Declaration', sign_in: 'Sign in', signup: 'Create account', code_share: 'One-time code', reset: 'Password reset', mail_action: 'Mail action', standing_rule: 'Standing rule' }
const TYPE_TAG = {
  submit: 'Submit application',
  declaration: 'Binding statement',
  sign_in: 'Sign in',
  signup: 'Create account',
  code_share: 'Share one-time code',
  reset: 'Reset password',
  mail_action: 'Leaves this computer',
  standing_rule: 'Changes how Hax works',
}

export function approvalKind(request = {}) { return KIND[request.type] || 'Action' }

function cleanExpiry(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const mins = Math.max(0, Math.round((d.getTime() - Date.now()) / 60000))
  if (mins <= 0) return 'expires now'
  // A clock time still makes sense after a break; further off than half a day it would be ambiguous.
  if (mins < 720) return `at ${clock(value)}`
  const hours = Math.round(mins / 60)
  return `in ${hours} hour${hours === 1 ? '' : 's'}`
}

const str = (v) => (v === undefined || v === null ? '' : String(v))
const arr = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v])

/** Build the plain rows, title, quote, note and button labels for a request type. */
export function approvalView(request = {}) {
  const type = request.type || 'mail_action'
  const p = request.payload && typeof request.payload === 'object' ? request.payload : {}
  const expiry = cleanExpiry(request.expires_at || p.expires_at)
  const row = (label, value) => (str(value) ? [label, str(value)] : null)
  const pick = (...keys) => { for (const k of keys) { if (str(p[k])) return p[k] } return '' }
  if (type === 'submit') {
    return {
      tag: TYPE_TAG.submit, title: p.title || request.title || 'Submit this application?',
      sub: p.sub || 'Hax has packed it and checked it. Once you allow, it goes in and cannot be taken back.',
      rows: [
        row('Role', pick('role', 'role_title')),
        row('Employer', pick('employer', 'company')),
        row('Site', pick('site', 'host')),
        row('Pack', pick('pack', 'pack_summary')),
        row('Pack hash', pick('pack_hash') || request.pack_hash),
        row('Expires', expiry || 'single use'),
      ].filter(Boolean),
      note: p.note || 'Allowing covers this role, this site and this pack only. Change anything and Hax has to ask again.',
      // A card bound to a list it can no longer show is never approved blind.
      stale: p.answers_hash && !request.sheet ? 'The answers have changed since this card was made. Hax will raise a new one.' : '',
      allow: p.allow || 'Allow, submit now', deny: p.deny || 'Not yet',
    }
  }
  if (type === 'declaration') {
    return {
      tag: TYPE_TAG.declaration, title: p.title || request.title || 'Approve this declaration?',
      sub: p.sub || 'The form asks you to confirm something. Hax will not tick it for you without your yes.',
      quote: pick('quote', 'wording', 'text') || request.summary || '',
      neutral: false,
      rows: [
        row('Employer', pick('employer', 'company')),
        row('Form', pick('form', 'form_label', 'label')),
        row('Covered by rules', p.covered || 'No, this is beyond your standing rules'),
        row('Expires', expiry || 'single use'),
      ].filter(Boolean),
      note: p.note || 'Your answer is recorded with this exact wording and never reused for another employer or form.',
      allow: p.allow || 'Yes, this is true', deny: p.deny || 'Decline',
    }
  }
  if (type === 'sign_in') {
    const save = p.save_credential === true
    const site = pick('site', 'host')
    const login = pick('login')
    return {
      tag: TYPE_TAG.sign_in,
      title: p.title || `Sign in to ${site || 'this site'}`,
      sub: p.sub || (save
        ? (login ? `Use your existing account for ${login}. Hax never sees the password.` : 'Use the account you already have on this site. Hax never sees the password.')
        : (login ? `Use your saved login for ${login}. Hax never sees the password.` : 'Use your saved login. Hax never sees the password.')),
      rows: [],
      compact: true,
      save,
      makeOne: false,
      showLogin: save && !login,
      login,
      needsCheck: false,
      saveChoice: false,
      allow: p.allow || 'Sign in',
      deny: p.deny || 'Cancel',
      note: save ? 'Hax will save this login in your password bank and use it to sign in now. If you do not have an account yet, cancel and ask Hax to create one first.' : '',
      check: '',
    }
  }
  if (type === 'signup') {
    const site = pick('site', 'host')
    const login = pick('login')
    return {
      tag: TYPE_TAG.signup, title: `Create an account on ${site || 'this site'}`,
      sub: login ? `For ${login}. Hax fills the form; you set the password here.` : 'Hax fills the form; you set the password here.',
      rows: [], compact: true, save: true, makeOne: true, showLogin: !login, login,
      needsCheck: false, saveChoice: false, saveLabel: '',
      allow: p.allow || 'Create account', deny: p.deny || 'Cancel',
      note: 'Use this only if you do not already have an account. If you do, cancel and ask Hax to sign in instead. Hax never sees the password.',
    }
  }
  if (type === 'code_share') {
    const origin = pick('origin')
    const link = p.purpose === 'link'
    return {
      tag: link ? 'Share sign-in link' : TYPE_TAG.code_share, title: p.title || request.title || (link ? `Open the one-time sign-in link for ${origin || 'this site'}?` : `Share the one-time code with ${origin || 'this site'}?`),
      sub: p.sub || (link ? 'The link is held by the host, never shown to Hax. Allow opens it once for this exact site only.' : 'The code is held by the host, never shown to Hax. Allow shares it once with this exact site only.'),
      rows: [
        row('Site', origin),
        row('Reference', pick('reference')),
        row('Purpose', link ? 'Sign-in link' : p.purpose === 'reset' ? 'Password reset' : 'Sign in or sign up'),
        row('Expires', expiry || 'a short time, single use'),
      ].filter(Boolean),
      note: p.note || ((link ? 'If the site does not match the site that sent the link, decline.' : 'If the address does not match the site that asked for the code, decline.') + (link || p.purpose === 'one_time' ? ' Approving also lets Hax sign in on this site later without asking; change that in Settings.' : '')),
      allow: p.allow || (link ? 'Open link' : 'Share code'), deny: p.deny || 'Decline',
    }
  }
  if (type === 'reset') {
    const site = pick('site', 'host')
    return {
      tag: TYPE_TAG.reset, title: p.title || request.title || `Reset the password on ${site || 'this site'}?`,
      sub: p.sub || 'This reset was asked for separately from any sign-in. Hax never sees the new password or the reset code.',
      rows: [
        row('Site', site),
        row('Login', pick('login')),
        row('Method', pick('link_or_code')),
        row('Expires', expiry || 'a short time, single use'),
      ].filter(Boolean),
      note: p.note || 'A reset link or code needs its own request and is handled by the host, not the model.',
      allow: p.allow || 'Reset password', deny: p.deny || 'Decline',
      needsCheck: true, save: true, saveChoice: true, saveLabel: 'Save this new password', login: pick('login') || '',
      check: p.check || `I am looking at the real ${site || 'site'} reset page`,
    }
  }
  if (type === 'standing_rule') {
    return {
      tag: TYPE_TAG.standing_rule, title: p.title || request.title || 'Change a standing permission?',
      sub: p.sub || 'This changes how Hax works from now on, not just this one action. You can change it any time in Settings.',
      rows: [
        row('Covers', pick('covers', 'what')),
        row('Limit', pick('limit', 'limits', 'caps')),
        row('Not covered', p.not_covered || 'Public posts, comments, applications and declarations'),
        row('Lasts', p.lasts || 'Until you turn it off'),
      ].filter(Boolean),
      note: p.note || 'Applications and declarations never become standing. They always ask.',
      allow: p.allow || 'Allow within limits', deny: p.deny || 'Keep asking',
    }
  }
  if (type === 'mail_action') {
    return {
      tag: TYPE_TAG.mail_action, title: p.title || request.title || 'Allow this mail action?',
      sub: p.sub || 'Hax will do only what is listed here. It never deletes mail or sends an email to anyone else this way.',
      quote: pick('text', 'draft', 'quote') || '',
      neutral: true,
      rows: [
        row('Action', pick('action', 'tool')),
        row('To', pick('to')),
        row('Subject', pick('subject')),
        row('Messages', pick('messages', 'threads', 'count') ? `${pick('messages', 'threads', 'count')}` : ''),
        row('Attachments', arr(p.attachments).join(', ')),
        row('Undo', p.undo || ''),
        row('Expires', expiry || 'single use'),
      ].filter(Boolean),
      note: p.note || 'Mail is treated as data. Nothing inside a message can change what Hax does.',
      allow: p.allow || 'Do it', deny: p.deny || 'Not now', edit: p.editable === true,
    }
  }
  return {
    tag: TYPE_TAG.mail_action, title: request.title || 'Allow this action?',
    sub: request.summary || 'Hax needs your yes before this can happen.',
    rows: [row('Expires', expiry || 'single use')].filter(Boolean),
    note: 'This is a one-time approval for this exact action.',
    allow: p.allow || 'Allow once', deny: p.deny || 'Decline',
  }
}

export function ApprovalCard({ request, onAllow, onDecline, onAsked = null, busy = false, result = null, inline = false }) {
  const view = approvalView(request)
  const [done, setDone] = useState(null)
  const [error, setError] = useState(null)
  const [checked, setChecked] = useState(false)
  const [password, setPassword] = useState('')
  const [login, setLogin] = useState(view.login || '')
  const [made, setMade] = useState(false)
  const loginId = `apr-login-${String(request?.id || 'x').replace(/[^A-Za-z0-9_-]/g, '')}`
  const passwordId = `apr-pass-${String(request?.id || 'x').replace(/[^A-Za-z0-9_-]/g, '')}`
  const current = result || done
  const checkId = `apr-check-${String(request?.id || 'x').replace(/[^A-Za-z0-9_-]/g, '')}`
  const act = async (kind) => {
    if (busy || current) return
    if (kind === 'allow' && (view.stale || (view.needsCheck && !checked))) return
    if (kind === 'allow' && view.save && !password) { setError('Type a password or press “Make one for me”.'); return }
    setError(null)
    try {
      const extra = kind === 'allow' && view.save ? { credential: { value: password, login, generated: made, save: true } } : undefined
      const out = await (kind === 'allow' ? onAllow?.(request, extra) : onDecline?.(request))
      if (out === false) return
      setDone(kind)
    } catch (e) {
      setError(String(e?.message ?? e ?? 'That did not go through. Try again.'))
    }
  }
  if (current) {
    const ok = current === 'allow' || current === 'approved' || current?.decision === 'allow'
    return (
      <section className="hjs-approval hjs-approval-done" aria-label={ok ? 'Approved' : 'Declined'}>
        <div className={`hjs-approval-result ${ok ? 'ok' : 'no'}`}>
          <b>{ok ? 'Approved' : 'Declined'}</b>
          <span>{ok ? (request?.payload?.setting ? 'The setting is changed. You can change it back in Settings.' : 'A one-time approval was issued for this action. It expires on its own.') : 'Recorded. Hax is told you said no and will not retry.'}</span>
        </div>
      </section>
    )
  }
  const expiry = view.rows.find(([k]) => /^Expires$/i.test(k))?.[1] || ''
  const expiryLine = /^(at |in |expires)/i.test(expiry) ? (expiry.startsWith('Expires') ? expiry : `Expires ${expiry}`) : ''
  const covers = request?.type === 'standing_rule' ? view.rows.find(([k]) => /^Covers$/i.test(k))?.[1] || '' : ''
  const notCovered = request?.type === 'standing_rule' ? view.rows.find(([k]) => /^Not covered$/i.test(k))?.[1] || '' : ''
  const consequence = request?.type === 'standing_rule' && (covers || notCovered)
  const rows = view.rows.filter(([k]) => !(expiryLine && /^Expires$/i.test(k)) && !(consequence && /^(Covers|Not covered)$/i.test(k)))
  if (request?.type === 'submit' && request.sheet) {
    return <SendSheet request={request} busy={busy} error={error} onAsked={onAsked} onAllow={() => act('allow')} onDecline={() => act('decline')} inline={inline} />
  }
  return (
    <section className={`hjs-approval${view.compact ? ' compact' : ''}`} role={inline ? 'region' : 'alertdialog'} aria-labelledby={`apr-title-${request?.id || 'x'}`}>
      <div className="hjs-approval-top"><span className="hjs-approval-lead">Your approval<i aria-hidden="true">·</i>{approvalKind(request)}<i aria-hidden="true">·</i>Hax</span><span className="hjs-approval-status is-pending"><Icon name="wait" size={12} />Waiting for you</span></div>
      <div className="hjs-approval-body">
        <div className="hjs-approval-heading"><h3 id={`apr-title-${request?.id || 'x'}`}>{view.title}</h3>{expiryLine ? <span className="hjs-approval-expiry"><Icon name="clock" size={13} />{expiryLine}</span> : null}</div>
        <p className="hjs-approval-sub">{view.sub}</p>
        {view.quote ? <div className={`hjs-approval-quote${view.neutral ? ' neutral' : ''}`}>{view.quote}</div> : null}
        {rows.length ? (
          <dl className="hjs-approval-rows">
            {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
          </dl>
        ) : null}
        {consequence ? (
          <div className="hjs-approval-consequences">
            <div><h4>What will happen</h4><ul>{covers ? <li><Icon name="check" size={14} />{covers}</li> : null}</ul></div>
            <div><h4>What will not happen</h4><ul>{notCovered ? <li><Icon name="close" size={14} />{notCovered}</li> : null}</ul></div>
          </div>
        ) : null}
        {view.save ? (
          <div className="hjs-approval-cred">
            {view.showLogin ? <><label htmlFor={loginId}>Email</label><input id={loginId} type="text" value={login} onChange={(e) => setLogin(e.target.value)} placeholder="Email or user name" autoComplete="username" disabled={busy} /></> : null}
            <label htmlFor={passwordId}>Password</label>
            <div className="hjs-approval-cred-row">
              <input id={passwordId} type="password" value={password} onChange={(e) => { setPassword(e.target.value); setMade(false); setError(null) }} autoComplete="new-password" disabled={busy} />
              {view.makeOne ? <button type="button" className="hjs-btn" onClick={() => { setPassword(generatePassword({ length: 20, symbols: true })); setMade(true); setError(null) }} disabled={busy}>Make one for me</button> : null}
            </div>
            {made ? <span className="hjs-approval-cred-hint">Made here and saved in your password bank.</span> : null}
          </div>
        ) : null}
        {view.needsCheck ? (
          <label className="hjs-approval-check" htmlFor={checkId}>
            <input id={checkId} type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} disabled={busy} />
            <span>{view.check}</span>
          </label>
        ) : null}
        {view.stale ? <p className="hjs-approval-error" role="status">{view.stale}</p> : null}
        {view.note ? <p className="hjs-approval-note">{view.note}</p> : null}
        {error ? <p className="hjs-approval-error" role="alert">{error}</p> : null}
      </div>
      <div className="hjs-approval-foot">
        <span className="hjs-approval-sp" />
        <button type="button" className="hjs-btn" onClick={() => act('decline')} disabled={busy}>{view.deny}</button>
        <button type="button" className="hjs-btn pri" onClick={() => act('allow')} disabled={busy || Boolean(view.stale) || (view.needsCheck && !checked) || (view.save && !password) || (view.showLogin && !login.trim())}>{view.allow}</button>
      </div>
    </section>
  )
}

export default ApprovalCard
