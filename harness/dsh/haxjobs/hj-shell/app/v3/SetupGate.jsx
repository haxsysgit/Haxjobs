// Plan 043 slice 2: the first-run Setup gate. It gets Hax running before the first Hax conversation. The model
// connection belongs to DSH: this page uses the existing DeepSeek account sign-in and API-key credential paths, never
// stores or prints a key itself. Copy apps are rehearsals and skip the gate.
import React, { useEffect, useRef, useState } from 'react'
import { useV3 } from './store.js'
import CSS_SETUP from './setup.css'

const API_REF = 'DEEPSEEK_API_KEY'
const configuredKey = (reply) => {
  const body = reply?.value ?? reply
  const entry = Array.isArray(body)
    ? body.find((row) => row && (row.ref === API_REF || row.name === API_REF))
    : body?.[API_REF] ?? body?.entries?.[API_REF] ?? body?.credentials?.[API_REF] ?? body?.credentials?.[API_REF.toLowerCase()]
  return entry?.configured === true || entry?.set === true || entry?.present === true
}

export function SetupGate({ remote, accountSignIn, accountUi }) {
  const { theme, themeId } = useV3()
  const [host, setHost] = useState(null)
  const [checking, setChecking] = useState(true)
  const [ready, setReady] = useState(false)
  const [verified, setVerified] = useState(false)
  const [health, setHealth] = useState(null)
  const [account, setAccount] = useState(false)
  const [keySet, setKeySet] = useState(false)
  const [keyText, setKeyText] = useState('')
  const [name, setName] = useState('')
  const [made, setMade] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const stop = useRef(false)

  const readHost = async () => {
    try {
      const res = await fetch('/haxjobs/setup', { headers: { accept: 'application/json' } })
      const body = await res.json().catch(() => null)
      if (res.ok && body?.ok) return body
    } catch { /* the gate still checks the model; it will show an error if it cannot */ }
    return null
  }

  const readModel = async () => {
    let signed = false
    try { signed = accountUi?.getSnapshot?.()?.view?.status === 'credential-stored' } catch { signed = false }
    let key = false
    try {
      if (remote?.credentials?.describe) key = configuredKey(await remote.credentials.describe([API_REF]))
    } catch { key = false }
    setAccount(signed)
    setKeySet(key)
    setReady(signed || key)
    return signed || key
  }

  const verifyConnection = async () => {
    const res = await fetch('/haxjobs/setup', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action: 'check_model' }) })
    const body = await res.json().catch(() => null)
    if (!res.ok || body?.ok === false) throw new Error(body?.error || 'The model could not be reached. Check the connection and try again.')
    setHealth(body)
    setVerified(true)
    return body
  }

  const healthCheck = async () => {
    setError(''); setBusy('health')
    try { await verifyConnection() } catch (err) { setError(String(err?.message ?? err)) } finally { setBusy('') }
  }

  useEffect(() => {
    stop.current = false
    readHost().then(async (info) => {
      if (stop.current) return
      setHost(info)
      if (info?.copy) { setChecking(false); return }
      let ok = await readModel().catch(() => false)
      // The account stream can arrive a moment after the app boots. Do not flash a gate at someone already signed in.
      if (!ok) { await new Promise((resolve) => setTimeout(resolve, 700)); if (!stop.current) ok = await readModel().catch(() => false) }
      if (!stop.current) { if (ok) setVerified(true); setChecking(false) }
    }).catch(() => { if (!stop.current) setChecking(false) })
    return () => { stop.current = true }
  }, [])

  // The DSH account dialog is separate from this page. While it is open, watch for the credential to arrive.
  useEffect(() => {
    if (!host || host.copy || ready || verified || busy !== 'waiting') return undefined
    let left = 25
    const timer = setInterval(async () => {
      left -= 1
      const ok = await readModel().catch(() => false)
      if (ok) {
        try { await verifyConnection() } catch (err) { setError(String(err?.message ?? err)) }
        setBusy('')
      }
      if (left <= 0) setBusy('')
    }, 900)
    return () => clearInterval(timer)
  }, [host, ready, verified, busy])

  const signIn = () => {
    setError('')
    try {
      if (typeof accountSignIn?.open !== 'function') throw new Error('DeepSeek sign-in is not available in this build.')
      accountSignIn.open()
      setBusy('waiting')
    } catch (err) { setError(String(err?.message ?? err)) }
  }

  const saveKey = async (event) => {
    event?.preventDefault?.()
    const value = keyText.trim()
    if (!value) { setError('Paste a DeepSeek API key first.'); return }
    setError(''); setBusy('key')
    try {
      if (typeof remote?.credentials?.set !== 'function') throw new Error('The credential store is not available in this build.')
      await remote.credentials.set(API_REF, value)
      setKeyText('')
      try { await remote.models?.initializeDefaultModel?.() } catch { /* the default can be chosen later */ }
      const ok = await readModel()
      if (!ok) throw new Error('The key was saved, but the model still does not look ready. Check it again.')
      await verifyConnection()
    } catch (err) { setError(String(err?.message ?? err)) } finally { setBusy('') }
  }

  const createPerson = async (event) => {
    event?.preventDefault?.()
    const clean = name.trim()
    if (!clean) { setError('Tell Hax what to call you first.'); return }
    setError(''); setBusy('person')
    try {
      const res = await fetch('/haxjobs/setup', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ action: 'create_person', name: clean }) })
      const body = await res.json().catch(() => null)
      if (!res.ok || body?.ok === false) throw new Error(body?.error || 'The local folder could not be created.')
      setHost((h) => ({ ...h, personReady: true }))
      setMade(clean)
    } catch (err) { setError(String(err?.message ?? err)) } finally { setBusy('') }
  }

  const checkAgain = async () => {
    setError(''); setBusy('check')
    try { const ok = await readModel(); if (ok && !verified) await verifyConnection() } catch (err) { setError(String(err?.message ?? err)) } finally { setBusy('') }
  }

  if (!host || host.copy) return null
  if (verified && host.personReady && !made) return null
  if (made) return (
    <div className="hjs-setup-scrim hj3" data-theme={theme} data-hj-theme={themeId} role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <style>{CSS_SETUP}</style>
      <main className="hjs-setup-card hjs-setup-done">
        <section className="hjs-setup-intro">
          <p className="hjs-setup-mark">HaxJobs</p>
          <h1 id="setup-title">Your folder is ready, {made}.</h1>
          <p className="hjs-setup-lede">HaxJobs made a private folder on this computer. Close and reopen HaxJobs once so the window opens on it. Then Hax will start the first conversation.</p>
        </section>
      </main>
    </div>
  )
  if (checking) {
    return (
      <div className={`hjs-setup-scrim hj3${theme === 'light' ? ' is-light' : ''}`} data-theme={theme} data-hj-theme={themeId} role="status" aria-live="polite">
        <style>{CSS_SETUP}</style>
        <p className="hjs-setup-loading">Checking how Hax can talk…</p>
      </div>
    )
  }
  return (
    <div className="hjs-setup-scrim hj3" data-theme={theme} data-hj-theme={themeId} role="dialog" aria-modal="true" aria-labelledby="setup-title">
      <style>{CSS_SETUP}</style>
      <main className="hjs-setup-card">
        <section className="hjs-setup-intro">
          <p className="hjs-setup-mark">HaxJobs</p>
          <h1 id="setup-title">Let's get Hax running.</h1>
          <p className="hjs-setup-lede">Hax needs a model before it can talk. Connect your DeepSeek account, or use a DeepSeek API key. We will get to know you and your search in the first conversation.</p>
          <ul className="hjs-setup-points">
            <li>Hax reads what you give it and asks only what changes the next step.</li>
            <li>You decide what leaves the house.</li>
          </ul>
        </section>
        <section className="hjs-setup-form">
        {ready && !host.personReady ? (
          <section className="hjs-setup-option">
            <h2>What should Hax call you?</h2>
            <p>HaxJobs will make a private folder on this computer for you. It never uses this name to search for you; it is just your workspace.</p>
            <form className="hjs-setup-key" onSubmit={createPerson}>
              <label htmlFor="hjs-setup-name">Your name</label>
              <input id="hjs-setup-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sam Taylor" disabled={Boolean(busy)} />
              <button type="submit" className="hjs-setup-second" disabled={Boolean(busy) || !name.trim()}>{busy === 'person' ? 'Making it…' : 'Make my folder'}</button>
            </form>
          </section>
        ) : null}
        <section className="hjs-setup-option">
          <h2>Use your DeepSeek account</h2>
          <p>Sign in in your browser. HaxJobs keeps the sign-in in the app's credential store, never in your person folder or a log.</p>
          <button type="button" className="hjs-setup-primary" onClick={signIn} disabled={Boolean(busy)}>{busy === 'waiting' ? 'Waiting for sign-in…' : 'Sign in with DeepSeek'}</button>
        </section>
        <div className="hjs-setup-or"><span>or</span></div>
        <section className="hjs-setup-option">
          <h2>Use an API key</h2>
          <p>For developers and headless use. The key is stored write-only through DeepSeek Harness; it is never shown again in HaxJobs.</p>
          <form className="hjs-setup-key" onSubmit={saveKey}>
            <label htmlFor="hjs-setup-key">DeepSeek API key</label>
            <input id="hjs-setup-key" type="password" autoComplete="off" value={keyText} onChange={(e) => setKeyText(e.target.value)} placeholder="sk-…" disabled={Boolean(busy)} />
            <button type="submit" className="hjs-setup-second" disabled={Boolean(busy) || !keyText.trim()}>{busy === 'key' ? 'Saving…' : 'Use this key'}</button>
          </form>
        </section>
        {!host.personReady ? <p className="hjs-setup-note">Your local workspace will be created after the model is ready.</p> : null}
        {ready && !verified && !error ? <p className="hjs-setup-note">Checking the connection before we open Hax.</p> : null}
        {health?.model ? <p className="hjs-setup-note">Connection works with {health.model}.</p> : null}
        {error ? <p className="hjs-setup-error" role="alert">{error}</p> : null}
        <div className="hjs-setup-foot">
          <span>{account ? 'DeepSeek account connected.' : keySet ? 'DeepSeek API key saved.' : 'No model connection yet.'}</span>
          <span className="hjs-setup-foot-actions">{ready && !verified ? <button type="button" className="hjs-setup-link" onClick={healthCheck} disabled={Boolean(busy)}>{busy === 'health' ? 'Checking…' : 'Check connection'}</button> : null}<button type="button" className="hjs-setup-link" onClick={checkAgain} disabled={Boolean(busy)}>{busy === 'check' ? 'Checking…' : 'Check again'}</button></span>
        </div>
        </section>
      </main>
    </div>
  )
}
