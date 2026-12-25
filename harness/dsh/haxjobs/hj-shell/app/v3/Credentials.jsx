// Plan 033 UI-4: Credentials, the owner's password manager in You. List left (search, Add, rows by site with the
// site mark, host, login and account count), detail right (username, sites, masked password with owner-only reveal and
// copy, note, mask name, dates, Edit and Delete). Add and edit open a hidden-password sheet that can type a password or
// make one in the browser. Reveal and copy call the app's owner route only; Hax never sees a value and its tools get
// names, hosts and logins only. Nothing here is invented: every row and date comes from the bank's metadata read.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { read } from '../live.js'
import { credentialOwner } from '../live.js'
import { generatePassword, primaryHost, siteMark, suggestCredentialName, credDay } from './cred.js'
import { PaneHeader } from './PaneHeader.jsx'
import CSS_CREDENTIALS from './credentials.css'

const errorText = (error) => String(error?.message ?? error ?? 'Something went wrong.')
const sortEntries = (list) => [...list].sort((a, b) => primaryHost(a).localeCompare(primaryHost(b), 'en-GB') || a.name.localeCompare(b.name))
const splitHosts = (text) => String(text ?? '').split(/[\s,]+/).map((h) => h.trim()).filter(Boolean)

async function copyToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch { /* fall through to the textarea copy */ }
  try {
    const el = document.createElement('textarea')
    el.value = text
    el.setAttribute('readonly', '')
    el.style.position = 'fixed'
    el.style.left = '-9999px'
    document.body.appendChild(el)
    el.select()
    const ok = document.execCommand('copy')
    el.remove()
    return ok
  } catch { return false }
}

function FormSheet({ form, onClose, onChange, onGenerate, onToggleShow, onSave }) {
  const editing = form.mode === 'edit'
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !form.busy) onClose?.() }}>
      <aside className="doc-sheet cred-sheet anim" role="dialog" aria-modal="true" aria-label={editing ? `Edit ${form.mask}` : 'Add a password'}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="key" size={14} /></span>
            <div><h2>{editing ? `Edit ${form.mask}` : 'Add a password'}</h2><p>{editing ? 'Change the sites, login, note or password' : 'Saved in your own bank outside the campaign'}</p></div>
          </div>
          <div className="doc-actions"><button type="button" className="iconbtn" onClick={onClose} aria-label="Close password form" disabled={Boolean(form.busy)}><Icon name="close" size={14} /></button></div>
        </div>
        <div className="doc-body">
          {!editing ? (
            <label className="cred-field" htmlFor="cred-name">
              <span className="cred-label">Name for Hax <em>The mask is <code className="cred-mask-inline">{`{{cred:${form.name || 'name'}}}`}</code></em></span>
              <input id="cred-name" type="text" value={form.name} onChange={(e) => onChange({ name: e.target.value })} placeholder="work-main" maxLength={64} autoComplete="off" spellCheck="false" disabled={Boolean(form.busy)} />
              <span className="cred-hint">Lower-case letters, digits and hyphens. Hax types this mask, never the password.</span>
            </label>
          ) : (
            <div className="cred-edit-name"><span className="cred-label">Name for Hax</span><code>{form.mask}</code><span className="cred-hint">A saved credential keeps its mask name. Delete it and add another if you want a new name.</span></div>
          )}
          <label className="cred-field" htmlFor="cred-hosts">
            <span className="cred-label">Sites</span>
            <textarea id="cred-hosts" rows={2} value={form.hosts} onChange={(e) => onChange({ hosts: e.target.value })} placeholder="careers.example.com" spellCheck="false" disabled={Boolean(form.busy)} />
            <span className="cred-hint">One or more sites, separated by a comma or a new line. The helper fills only on these hosts and their subdomains.</span>
          </label>
          <label className="cred-field" htmlFor="cred-login">
            <span className="cred-label">Username or email <em>optional</em></span>
            <input id="cred-login" type="text" value={form.login} onChange={(e) => onChange({ login: e.target.value })} placeholder="you@example.com" maxLength={200} autoComplete="off" spellCheck="false" disabled={Boolean(form.busy)} />
          </label>
          <div className="cred-field">
            <label className="cred-label" htmlFor="cred-value">Password {editing ? <em>leave blank to keep the current one</em> : null}</label>
            <div className="cred-password-row">
              <input id="cred-value" type={form.show ? 'text' : 'password'} value={form.value} onChange={(e) => onChange({ value: e.target.value, generated: false })} placeholder={editing ? 'Current password stays if blank' : 'Type a password, or make one'} autoComplete="new-password" spellCheck="false" disabled={Boolean(form.busy)} aria-describedby="cred-value-hint" />
              <button type="button" className="btn small ghost cred-inline-btn" onClick={onToggleShow} disabled={Boolean(form.busy)} aria-pressed={form.show}>{form.show ? 'Hide' : 'Show'}</button>
            </div>
            <div className="cred-generate-row">
              <button type="button" className="btn small ghost" onClick={onGenerate} disabled={Boolean(form.busy)}><Icon name="key" size={12} /> Make one for me</button>
              <label className="cred-inline-check"><input type="checkbox" checked={form.symbols} onChange={(e) => onChange({ symbols: e.target.checked })} disabled={Boolean(form.busy)} /> Include symbols</label>
              {form.generated ? <span className="cred-generated-note">Made in this browser. It is not shown in the chat.</span> : null}
            </div>
            <span id="cred-value-hint" className="cred-hint">{editing ? 'Leave blank to change only the sites, login or note.' : '20 characters, letters, digits and symbols when included. The value goes straight to your bank; Hax never sees it.'}</span>
          </div>
          <label className="cred-field" htmlFor="cred-note">
            <span className="cred-label">Note <em>optional</em></span>
            <textarea id="cred-note" rows={2} value={form.note} onChange={(e) => onChange({ note: e.target.value })} placeholder="Anything you want to remember, without the password" maxLength={300} disabled={Boolean(form.busy)} />
          </label>
          {form.error ? <p className="cred-form-error" role="alert">{form.error}</p> : null}
        </div>
        <div className="doc-foot cred-foot">
          <span><Icon name="lock" size={12} /> Your password stays in your own bank. It is never shown to Hax.</span>
          <span className="cred-foot-acts">
            <button type="button" className="btn small ghost" onClick={onClose} disabled={Boolean(form.busy)}>Cancel</button>
            <button type="button" className="btn small primary" onClick={onSave} disabled={Boolean(form.busy)}>{form.busy ? 'Saving…' : editing ? 'Save changes' : 'Add password'}</button>
          </span>
        </div>
      </aside>
    </div>
  )
}

export function CredentialsTab() {
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState(null)
  const [reveal, setReveal] = useState({ name: null, value: null })
  const [copyNote, setCopyNote] = useState(null)
  const [form, setForm] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState(null)
  const [importing, setImporting] = useState(false)
  const revealTimer = useRef(null)
  const copyTimer = useRef(null)
  const nameTouched = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const out = await read('credentials')
      const list = sortEntries(Array.isArray(out?.entries) ? out.entries : [])
      setEntries(list)
      setError(null)
      return list
    } catch (err) {
      setError(errorText(err))
      return null
    } finally { setLoading(false) }
  }, [])

  useEffect(() => { load() }, [load])

  const hideReveal = useCallback(() => {
    if (revealTimer.current) { clearTimeout(revealTimer.current); revealTimer.current = null }
    setReveal({ name: null, value: null })
  }, [])
  useEffect(() => () => { if (revealTimer.current) clearTimeout(revealTimer.current); if (copyTimer.current) clearTimeout(copyTimer.current) }, [])

  const showNote = (text) => {
    setCopyNote(text)
    if (copyTimer.current) clearTimeout(copyTimer.current)
    copyTimer.current = setTimeout(() => setCopyNote(null), 2400)
  }
  const selectEntry = (name) => {
    if (name !== selected) { hideReveal(); setConfirmDelete(null); setCopyNote(null) }
    setSelected(name)
  }

  const shown = entries || []
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase()
    if (!needle) return shown
    return shown.filter((e) => `${e.name} ${e.mask} ${e.hosts.join(' ')} ${e.login || ''} ${e.note || ''}`.toLowerCase().includes(needle))
  }, [shown, q])
  const hostCounts = useMemo(() => {
    const map = new Map()
    for (const e of shown) { const h = primaryHost(e); map.set(h, (map.get(h) || 0) + 1) }
    return map
  }, [shown])
  const current = shown.find((e) => e.name === selected) || null
  const isRevealed = Boolean(current && reveal.name === current.name && reveal.value !== null)

  const importChrome = async () => {
    if (busy || importing) return
    setImporting(true); setNotice(null)
    try {
      const out = await credentialOwner({ action: 'import_chrome' })
      await load()
      setNotice(out.found ? `Chrome: ${out.found} saved login${out.found === 1 ? '' : 's'} read, ${out.updated} updated, ${out.added} added.` : 'Chrome: no saved logins were found.')
    } catch (err) { showNote(`Could not import from Chrome: ${errorText(err)}`) } finally { setImporting(false) }
  }
  const doReveal = async () => {
    if (!current) return
    if (isRevealed) { hideReveal(); return }
    try {
      const out = await credentialOwner({ action: 'reveal', name: current.name })
      setReveal({ name: current.name, value: out.value })
      if (revealTimer.current) clearTimeout(revealTimer.current)
      revealTimer.current = setTimeout(() => { revealTimer.current = null; setReveal({ name: null, value: null }) }, 20000)
    } catch (err) { showNote(`Could not reveal it: ${errorText(err)}`) }
  }
  const copyText = async (text, label) => {
    if (!text) return
    const ok = await copyToClipboard(text)
    showNote(ok ? `${label} copied.` : `Could not copy the ${label.toLowerCase()}. Reveal it and copy it by hand.`)
  }
  const copyPassword = async () => {
    if (!current) return
    try {
      const out = await credentialOwner({ action: 'reveal', name: current.name })
      const ok = await copyToClipboard(out.value)
      showNote(ok ? 'Password copied.' : 'Could not copy the password. Reveal it and copy it by hand.')
    } catch (err) { showNote(`Could not copy it: ${errorText(err)}`) }
  }

  const openAdd = () => {
    hideReveal(); setNotice(null); setConfirmDelete(null)
    nameTouched.current = false
    setForm({ mode: 'add', name: '', mask: '', hosts: '', login: '', note: '', value: '', show: false, symbols: true, generated: false, busy: false, error: null })
  }
  const openEdit = (entry) => {
    if (!entry) return
    hideReveal(); setNotice(null); setConfirmDelete(null)
    setForm({ mode: 'edit', name: entry.name, mask: entry.mask, hosts: entry.hosts.join('\n'), login: entry.login || '', note: entry.note || '', value: '', show: false, symbols: true, generated: false, busy: false, error: null })
  }
  const updateForm = (patch) => {
    setForm((f) => {
      if (!f) return f
      const next = { ...f, ...patch }
      if (f.mode === 'add') {
        if ('name' in patch) nameTouched.current = true
        if ('hosts' in patch && !nameTouched.current) {
          const first = splitHosts(patch.hosts)[0]
          if (first) next.name = suggestCredentialName(first, shown.map((e) => e.name))
        }
      }
      return next
    })
  }
  const generate = () => {
    setForm((f) => f ? { ...f, value: generatePassword({ length: 20, symbols: f.symbols }), generated: true, show: true, error: null } : f)
  }
  const saveForm = async () => {
    if (!form || form.busy) return
    const hosts = splitHosts(form.hosts)
    const name = form.mode === 'add' ? form.name.trim() : form.name
    if (!name) { setForm((f) => ({ ...f, error: 'Give the password a name for Hax, such as work-main.' })); return }
    if (!hosts.length) { setForm((f) => ({ ...f, error: 'Add at least one site, such as careers.example.com.' })); return }
    if (form.mode === 'add' && !form.value) { setForm((f) => ({ ...f, error: 'Type a password or press “Make one for me”.' })); return }
    setForm((f) => ({ ...f, busy: true, error: null }))
    try {
      const body = {
        action: form.mode === 'add' ? 'create' : 'update',
        name,
        hosts,
        login: form.login.trim() || null,
        note: form.note.trim() || null,
        ...(form.value ? { value: form.value, made: form.generated ? 'generated' : 'owner_set' } : {}),
      }
      const out = await credentialOwner(body)
      const list = await load()
      const saved = out?.entry?.name || name
      setSelected(saved)
      setForm(null)
      hideReveal()
      setNotice(form.mode === 'add' ? 'Password saved.' : 'Changes saved.')
      if (!(list || []).some((e) => e.name === saved)) setSelected(null)
    } catch (err) {
      setForm((f) => f ? { ...f, busy: false, error: errorText(err).replace(/^haxjobs:/, '').trim() } : f)
    }
  }

  const removeSelected = async () => {
    if (!current || busy) return
    setBusy(true)
    try {
      await credentialOwner({ action: 'remove', name: current.name })
      const gone = current.name
      const list = await load()
      setConfirmDelete(null)
      hideReveal()
      setSelected(list?.length ? list[0].name : null)
      setNotice(`Deleted ${gone}.`)
    } catch (err) { showNote(`Could not delete it: ${errorText(err)}`) } finally { setBusy(false) }
  }

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      if (form) { if (!form.busy) { event.preventDefault(); setForm(null) } return }
      if (confirmDelete) { event.preventDefault(); setConfirmDelete(null); return }
      if (reveal.value !== null) { event.preventDefault(); hideReveal() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [form, confirmDelete, reveal, hideReveal])

  if (error && !entries) {
    return (
      <section className="cred" aria-label="Credentials">
        <style>{CSS_CREDENTIALS}</style>
        <div className="cred-err" role="alert"><p>Could not read your credentials: {error}</p><button type="button" className="btn small ghost" onClick={load}>Try again</button></div>
      </section>
    )
  }
  if (loading && !entries) return <section className="cred" aria-label="Credentials"><style>{CSS_CREDENTIALS}</style><p className="empty-line">Opening your credentials…</p></section>

  const empty = shown.length === 0
  return (
    <section className="cred" aria-label="Credentials">
      <style>{CSS_CREDENTIALS}</style>
      <PaneHeader title="Credentials" sub="Your logins, kept outside the campaign. Hax types a mask; only the browser helper resolves it, for the sites you save here."
        action={<span className="cred-head-actions"><button type="button" className="btn small ghost" onClick={importChrome} disabled={importing || busy}>{importing ? 'Importing…' : 'Import from Chrome'}</button>{!empty ? <button type="button" className="btn small primary cred-add-btn" onClick={openAdd}><Icon name="plus" size={13} /> Add password</button> : null}</span>} />
      {notice ? <p className="cred-notice" role="status" aria-live="polite">{notice}</p> : null}
      {copyNote ? <p className="cred-copy-note" role="status" aria-live="polite">{copyNote}</p> : null}

      {empty ? (
        <div className="cred-empty">
          <span className="cred-empty-ic" aria-hidden="true"><Icon name="key" size={26} /></span>
          <h3>No passwords saved yet</h3>
          <p>Hax never sees a password. It types a mask such as <code>{'{{cred:work-main}}'}</code> into a password field, and the browser helper resolves it only for the sites saved here. Add a login now, or let Hax ask in a prompt when a sign-up needs one.</p>
          <button type="button" className="btn primary cred-empty-btn" onClick={openAdd}><Icon name="plus" size={14} /> Add a password</button>
          <ol className="cred-steps">
            <li><b>1</b><span>Save the site, login and password here.</span></li>
            <li><b>2</b><span>Hax fills the field with <code>{'{{cred:name}}'}</code>.</span></li>
            <li><b>3</b><span>The helper checks the site and types it; results show only the mask.</span></li>
          </ol>
        </div>
      ) : (
        <div className={`cred-layout${current ? ' has-selection' : ''}`}>
          <aside className="cred-list-pane" aria-label="Saved passwords">
            <div className="cred-pane-head">
              <h3>Passwords <span>{shown.length}</span></h3>
            </div>
            <label className="cred-search"><Icon name="search" size={14} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search passwords" aria-label="Search saved passwords" /></label>
            {filtered.length ? (
              <div className="cred-rows" role="listbox" aria-label="Saved credentials">
                {filtered.map((e) => {
                  const host = primaryHost(e)
                  const accounts = hostCounts.get(host) || 1
                  return (
                    <button key={e.name} type="button" role="option" aria-selected={selected === e.name} className={`cred-row${selected === e.name ? ' on' : ''}`} onClick={() => selectEntry(e.name)}>
                      <span className="cred-mark" aria-hidden="true">{siteMark(e)}</span>
                      <span className="cred-row-copy"><b>{host || e.name}</b><span>{e.login || 'No login name'}{accounts > 1 ? ` · ${accounts} accounts` : ''}</span></span>
                      <span className="cred-row-side"><Icon name="chevR" size={13} /></span>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="cred-no-match"><p>No passwords match “{q.trim()}”.</p><button type="button" className="btn small ghost" onClick={() => setQ('')}>Clear search</button></div>
            )}
            <div className="cred-list-note"><Icon name="lock" size={12} /> Hax only ever sees names, sites, logins and the mask. Your password never reaches the chat.</div>
          </aside>

          <div className="cred-detail-pane">
            {!current ? (
              <div className="cred-placeholder">
                <span className="cred-placeholder-ic" aria-hidden="true"><Icon name="key" size={22} /></span>
                <h3>Choose a password</h3>
                <p>Pick a saved login on the left to see its sites, username and note, or to reveal or copy its password.</p>
              </div>
            ) : (
              <article className="cred-detail" aria-label={`${current.mask} details`}>
                <div className="cred-detail-head">
                  <button type="button" className="btn small ghost cred-back" onClick={() => selectEntry(null)}><Icon name="back" size={13} /> Passwords</button>
                  <span className="cred-mark is-big" aria-hidden="true">{siteMark(current)}</span>
                  <div className="cred-detail-title">
                    <h3>{primaryHost(current) || current.name}</h3>
                    <div className="cred-detail-tags"><code>{current.mask}</code><span className={`cred-chip${current.made === 'generated' ? ' is-generated' : ''}`}>{current.made === 'generated' ? 'Made by HaxJobs' : 'Set by you'}</span></div>
                  </div>
                  <div className="cred-detail-acts">
                    <button type="button" className="btn small ghost" onClick={() => openEdit(current)}>Edit</button>
                    <button type="button" className="btn small ghost cred-danger" onClick={() => { setConfirmDelete(current.name); hideReveal() }}>Delete</button>
                  </div>
                </div>

                {confirmDelete === current.name ? (
                  <div className="cred-confirm" role="alert">
                    <span>Delete <b>{current.mask}</b> for {primaryHost(current) || current.name}? It cannot be undone.</span>
                    <span className="cred-confirm-acts">
                      <button type="button" className="btn small ghost" onClick={() => setConfirmDelete(null)} disabled={busy}>Cancel</button>
                      <button type="button" className="btn small cred-danger-btn" onClick={removeSelected} disabled={busy}>{busy ? 'Deleting…' : 'Delete password'}</button>
                    </span>
                  </div>
                ) : null}

                <dl className="cred-fields">
                  <div className="cred-row-field">
                    <dt>Username</dt>
                    <dd><span className="cred-value">{current.login || 'No login name'}</span>{current.login ? <button type="button" className="cred-copy" onClick={() => copyText(current.login, 'Username')}>Copy</button> : null}</dd>
                  </div>
                  <div className="cred-row-field">
                    <dt>Sites</dt>
                    <dd>{current.hosts.map((host) => <a key={host} className="cred-site-link" href={`https://${host}`} target="_blank" rel="noreferrer">{host} <Icon name="external" size={11} /></a>)}</dd>
                  </div>
                  <div className="cred-row-field">
                    <dt>Password</dt>
                    <dd className="cred-pw-line">
                      {isRevealed ? <code className="cred-secret">{reveal.value}</code> : <span className="cred-dots" aria-label="Password hidden">••••••••••</span>}
                      <span className="cred-pw-acts">
                        <button type="button" className="cred-copy" onClick={doReveal} aria-pressed={isRevealed}>{isRevealed ? 'Hide' : 'Reveal'}</button>
                        <button type="button" className="cred-copy" onClick={copyPassword}>Copy</button>
                      </span>
                    </dd>
                    {isRevealed ? <dd className="cred-reveal-note">Visible only on this screen. It hides by itself after 20 seconds.</dd> : null}
                  </div>
                  <div className="cred-row-field">
                    <dt>Note</dt>
                    <dd><span className="cred-value">{current.note || 'No note added'}</span></dd>
                  </div>
                  <div className="cred-row-field">
                    <dt>Mask for Hax</dt>
                    <dd><code>{current.mask}</code><button type="button" className="cred-copy" onClick={() => copyText(current.mask, 'Mask')}>Copy</button></dd>
                  </div>
                </dl>
                <div className="cred-detail-foot">
                  <span>{current.made === 'generated' ? 'Made by HaxJobs' : 'Set by you'} · {credDay(current.created_at)}</span>
                  <span>{current.last_used_at ? `Last used ${credDay(current.last_used_at)}` : 'Never used yet'}</span>
                </div>
              </article>
            )}
          </div>
        </div>
      )}

      {form ? <FormSheet form={form} onClose={() => { if (!form.busy) setForm(null) }} onChange={updateForm} onGenerate={generate} onToggleShow={() => setForm((f) => f ? { ...f, show: !f.show } : f)} onSave={saveForm} /> : null}
    </section>
  )
}

export default CredentialsTab
