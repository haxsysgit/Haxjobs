import React, { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useTransform, animate } from 'framer-motion'
import { HaxMark } from './proto/HaxMark.jsx'
import { Icon } from './proto/Icon.jsx'
import { lines as liveLines, lineOf, mailConnected, setupScreens, setupTarget } from './data.js'

// Plan 029: the prototype's setup, from the same cards and the same CSS. The questions come from the pack's one table
// (hj/lib/onboard-paths.json, through GET /haxjobs/read?q=onboarding), every answer is the onboard_answer op, and a
// reload lands on the card the pack says is next. The first three are the pack's own scored roles, read in code; no Hax
// run is started for them.
const ease = [0.2, 0.7, 0.2, 1]
const FIRST_KEY = 'haxjobs.setup.first.v1'

const firstChoices = () => { try { return JSON.parse(globalThis.localStorage?.getItem(FIRST_KEY) ?? '{}') || {} } catch { return {} } }
const keepChoice = (appId, how) => { try { const all = firstChoices(); all[appId] = { how, at: new Date().toISOString() }; globalThis.localStorage?.setItem(FIRST_KEY, JSON.stringify(all)) } catch {} }
const answersOf = (view) => Object.fromEntries(Object.entries(view?.answers ?? {}).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v.value : v]))

export function Welcome({ view, onAnswer, onFinish, onSkip, busy, error, theme = 'dark', onUpload, onStartRead, mail = null, onMailConnect }) {
  const flow = (view && view.flow) || {}
  const panels = flow.questions ?? []
  const PATHS = (flow.paths ?? []).map((p) => ({ id: p.id, title: p.title, note: p.note, first: p.first ?? [], qs: p.questions ?? [] }))
  const WANT = (flow.lines ?? []).map((l) => ({ id: l.id, name: l.name, kind: l.kind }))
  const [a, setA] = useState(() => answersOf(view))
  const [step, setStep] = useState(0)
  const [dir, setDir] = useState(1)
  const [emailDone, setEmailDone] = useState(false)
  const emailFinished = emailDone || mailConnected(mail)
  const path = PATHS.find((p) => p.id === a.path)
  const screens = useMemo(() => setupScreens(path, a), [path, a])
  const at = Math.min(step, screens.length - 1)
  const s = screens[at]
  const pct = Math.round((at / (screens.length - 1)) * 100)
  const markState = busy ? 'working' : 'idle'

  useEffect(() => {
    // A setup back at Hello is a new run: swipes kept in this browser belong to an earlier run and would hide its cards.
    if (view?.next === 'hello' && !(view?.answers && Object.keys(view.answers).length)) { try { globalThis.localStorage?.removeItem(FIRST_KEY) } catch {} }
  }, [view?.next])
  const booted = React.useRef(false)
  useEffect(() => {
    const fromView = answersOf(view)
    const chosen = PATHS.find((p) => p.id === fromView.path)
    const list = setupScreens(chosen, fromView)
    const next = view?.next ? list.indexOf(view.next) : -1
    // Plan 011.5: the email step sits between "Here's what I understood." and "I'll ask before I do anything."; the
    // pack's next screen is still `may`, so land on email while the inbox is not connected yet.
    if (view?.next === 'may' && !mailConnected(mail)) setStep(list.indexOf('email'))
    else if (next >= 0) setStep(next)
    setA((x) => ({ ...fromView, ...(!fromView.want && x.want?.length ? { want: x.want } : {}), ...(x.name ? { name: x.name } : {}) }))
    booted.current = true
    // The pack moves the card. A local edit stays until its own answer is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view?.next, view?.at])

  const go = (d = 1) => { setDir(d); setStep((n) => Math.max(0, Math.min(screens.length - 1, n + d))) }
  const leaveEmail = () => { setEmailDone(true); go(1) }
  const screenFor = (next) => setupTarget(screens, next, emailFinished)
  const set = (k, v) => setA((x) => ({ ...x, [k]: v }))
  const save = async (key, value) => {
    set(key, value)
    if (key === 'path') {
      const ids = (PATHS.find((p) => p.id === value)?.first ?? []).filter((id) => WANT.some((w) => w.id === id))
      set('want', ids)
      if (ids.length) await onAnswer('want', ids)
    }
    const next = await onAnswer(key, value)
    if (next) { const to = screenFor(next); if (to >= 0) { setDir(1); setStep(to) } }
  }
  const saveOnly = async (key, value) => { set(key, value); return onAnswer(key, value) }
  const finishMay = async () => { try { await save('may', true); await onFinish?.() } catch {} }
  const saveMany = async (pairs) => {
    let next = null
    for (const [key, value] of pairs) { if (value === undefined || value === '') continue; set(key, value); next = await onAnswer(key, value) }
    if (next) { const to = screenFor(next); if (to >= 0) { setDir(1); setStep(to) } }
  }
  const edit = (id) => { const to = screens.indexOf(id); if (to >= 0) { setDir(-1); setStep(to) } }
  const toggleWant = (id) => setA((x) => ({ ...x, want: x.want?.includes(id) ? x.want.filter((v) => v !== id) : [...(x.want ?? []), id] }))

  return (
    <div className="ob2" data-theme={theme}>
      <div className="ob2-bar"><motion.span animate={{ width: `${pct}%` }} transition={{ duration: 0.4, ease }} /></div>
      <header className="ob2-top">
        {at > 0 ? <button className="hx-icon-btn" onClick={() => go(-1)} aria-label="Back"><Icon name="back" /></button> : <span style={{ width: 32 }} />}
        <span className="grow" />
        <button className="ob2-skip" onClick={() => onSkip?.()}>Finish later</button>
      </header>
      <div className="ob2-stage">
        <motion.div className="ob2-mark" layout><HaxMark key={markState} size={s === 'hello' ? 72 : 40} state={markState} /></motion.div>
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={s} className="ob2-card" custom={dir}
            initial={{ opacity: 0, x: 40 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 * dir }} transition={{ duration: 0.24, ease }}>
            <Screen s={s} a={a} set={set} save={save} saveOnly={saveOnly} saveMany={saveMany} toggleWant={toggleWant} path={path} next={() => go(1)} edit={edit} view={view} flow={flow} panels={panels} paths={PATHS} want={WANT} onFinish={finishMay} onSkip={onSkip} onUpload={onUpload} onStartRead={onStartRead} busy={busy} error={error} mail={mail} onMailConnect={onMailConnect} onEmailLeave={leaveEmail} onEmailConnected={() => setEmailDone(true)} />
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}

function Choice({ options, value, onPick, big }) {
  return (
    <div className={big ? 'ob2-cards' : 'ob2-chips'}>
      {(options ?? []).map((o) => {
        const label = typeof o === 'string' ? o : o.title ?? o.name
        const id = typeof o === 'string' ? o : o.id
        return (
          <motion.button key={id} whileTap={{ scale: 0.97 }} whileHover={big ? { y: -2 } : {}} className={`${big ? 'ob2-pick' : 'ob2-chip'} ${value === id ? 'on' : ''}`} onClick={() => onPick(id)}>
            <span>{label}</span>{big && o.note && <small>{o.note}</small>}
          </motion.button>
        )
      })}
    </div>
  )
}

function Next({ onClick, disabled, children = 'Next' }) {
  return <motion.button whileTap={{ scale: 0.97 }} className="ob2-next" disabled={disabled} onClick={onClick}>{children}</motion.button>
}

const optionName = (q, v) => (q?.options ?? []).find((o) => (typeof o === 'string' ? o : o.id) === v)?.name ?? (typeof v === 'string' ? v : '')

function Done({ a, set, save, saveOnly, saveMany, next, onUpload, onStartRead }) {
  const [mode, setMode] = useState(a.cv && a.cv !== 'later' ? 'reading' : a.linkedin ? 'reading' : a.last_role ? 'beginner' : 'choose')
  const [link, setLink] = useState(a.linkedin ?? '')
  const [job, setJob] = useState(a.last_role ?? '')
  const [did, setDid] = useState(a.did_what ?? '')
  const [proud, setProud] = useState(a.proud_of ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const upload = async (file) => {
    if (!file) return
    setBusy(true); setError(null)
    try {
      const stored = await onUpload(file)
      await saveOnly('cv', stored)
      await onStartRead?.('onboard_read')
      setMode('reading')
    } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
  }
  const useLink = async () => {
    if (!/linkedin\.com\//i.test(link)) { setError('Paste your LinkedIn link, like linkedin.com/in/your-name.'); return }
    setBusy(true); setError(null)
    try { await saveOnly('linkedin', link); await onStartRead?.('onboard_linkedin'); setMode('reading') } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
  }
  const beginner = async () => {
    if (!job.trim()) { setError('Your last job, school or project is the one thing Hax needs.'); return }
    setBusy(true); setError(null)
    try { await saveMany([['last_role', job], ['did_what', did], ['proud_of', proud]]); next() } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
  }
  return (
    <>
      <h1>What have you done so far?</h1>
      <p className="ob2-why">A CV or LinkedIn is quickest. I read it and carry on; you can also answer three questions.</p>
      {mode === 'choose' && (
        <div className="ob2-cards">
          <label className="ob2-pick" style={{ cursor: 'pointer' }}>
            <span>Upload my CV</span><small>PDF, Word or text</small>
            <input type="file" accept=".pdf,.doc,.docx,.txt,.md,application/pdf" style={{ display: 'none' }} onChange={(e) => upload(e.target.files?.[0])} />
          </label>
          <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="ob2-pick" onClick={() => setMode('linkedin')}><span>Use my LinkedIn</span><small>Paste the link</small></motion.button>
          <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} className="ob2-pick" onClick={() => setMode('beginner')}><span>I don't have one</span><small>Three quick questions instead</small></motion.button>
        </div>
      )}
      {mode === 'linkedin' && (
        <>
          <input className="ob2-input" placeholder="https://www.linkedin.com/in/your-name" value={link} onChange={(e) => setLink(e.target.value)} autoFocus />
          <div className="row" style={{ gap: 8 }}>
            <Next onClick={useLink} disabled={busy || !link.trim()}>{busy ? 'Saving…' : 'Read it'}</Next>
            <button className="ob2-skip" onClick={() => setMode('choose')}>Back</button>
          </div>
        </>
      )}
      {mode === 'beginner' && (
        <>
          <input className="ob2-input" placeholder="Your last job, school or project" value={job} onChange={(e) => setJob(e.target.value)} autoFocus />
          <input className="ob2-input" placeholder="What did you do there?" value={did} onChange={(e) => setDid(e.target.value)} />
          <input className="ob2-input" placeholder="Anything you're proud of? (optional)" value={proud} onChange={(e) => setProud(e.target.value)} />
          <Next onClick={beginner} disabled={busy || !job.trim()}>{busy ? 'Saving…' : 'Next'}</Next>
        </>
      )}
      {mode === 'reading' && (
        <>
          <p className="ob2-read"><Icon name="check" size={16} /> {a.linkedin ? 'I have your LinkedIn' : 'I have your CV'}. Hax is reading it now.</p>
          <p className="ob2-why">You can carry on; what I find goes into your record as it reads.</p>
          <Next onClick={next}>Next</Next>
        </>
      )}
      {error ? <p className="ob2-why" role="alert">{error}</p> : null}
    </>
  )
}

/** Plan 011.5: Connect your email. One Google sign-in, calm about a missing client config or a failed attempt, and
 * always skippable; the mail read is the truth, so a connected inbox simply shows as connected. */
function EmailStep({ mail, onConnect, onLeave, onConnected }) {
  const connected = mailConnected(mail)
  const pending = !connected && mail?.gmail_client_ready === false
  const [state, setState] = useState(connected ? 'connected' : pending ? 'pending' : 'idle')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (connected) setState('connected')
    else if (mail?.gmail_client_ready === false && state !== 'working' && state !== 'error') setState('pending')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, mail?.gmail_client_ready])
  const connect = async () => {
    if (busy || !onConnect) return
    setBusy(true); setState('working')
    try {
      await onConnect()
      setState('connected')
      onConnected?.()
    } catch (e) {
      const said = String(e?.message ?? e ?? '')
      if (/client|config|not ready|not set up|gmail-client/i.test(said)) setState('pending')
      else setState('error')
    } finally { setBusy(false) }
  }
  if (state === 'connected') return (
    <>
      <h1>Connect your email</h1>
      <p className="ob2-read"><Icon name="check" size={16} /> Your email is connected. Hax will read new mail and tell you when something needs you.</p>
      <p className="ob2-why">You can change this later in You, under Notifications.</p>
      <Next onClick={onLeave}>Next</Next>
    </>
  )
  if (state === 'pending') return (
    <>
      <h1>Connect your email</h1>
      <p className="ob2-lead">Hax can read replies from employers and job alerts from your inbox, and tell you when something needs you.</p>
      <p className="ob2-why">Email setup is not ready on this computer yet. You can carry on and connect later in You, under Notifications.</p>
      <Next onClick={onLeave}>Continue</Next>
    </>
  )
  return (
    <>
      <h1>Connect your email</h1>
      <p className="ob2-lead">Hax can read replies from employers and job alerts from your inbox, and tell you when something needs you.</p>
      <p className="ob2-why">Your email stays yours: Hax never replies to an employer, never deletes and never marks mail as read. You can also connect later in You, under Notifications.</p>
      {state === 'working' ? <p className="ob2-why">Finish signing in with Google in the browser tab that opened. This can take a minute.</p> : null}
      {state === 'error' ? <p className="ob2-why" role="alert">That did not finish. You can try again now, or connect later in You, under Notifications.</p> : null}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <Next onClick={connect} disabled={busy}>{busy ? 'Waiting for Google…' : state === 'error' ? 'Try again' : 'Connect with Google'}</Next>
        <button className="ob2-skip" onClick={onLeave} disabled={busy}>Not now</button>
      </div>
    </>
  )
}

function Screen({ s, a, set, save, saveOnly, saveMany, toggleWant, path, next, edit, view, flow, panels, paths, want, onDeck, onFinish, onSkip, onUpload, onStartRead, busy, error, mail, onMailConnect, onEmailLeave, onEmailConnected }) {
  const copy = flow.copy || {}
  const pickThen = (k) => (v) => { set(k, v); setTimeout(() => save(k, v), 220) }
  if (s === 'hello') return (
    <>
      <h1>{copy.hello?.title ?? "Hi, I'm Hax."}</h1>
      <p className="ob2-lead">{copy.hello?.lead ?? "I find jobs that fit you, check them, and get them ready to send. A few questions, then I start your search."}</p>
      <Next onClick={next}>{copy.hello?.cta ?? "Let's start"}</Next>
    </>
  )
  if (s === 'path') return (
    <>
      <h1>{copy.path?.title ?? 'Which sounds most like you right now?'}</h1>
      <Choice big options={paths} value={a.path} onPick={pickThen('path')} />
      {error ? <p className="ob2-why" role="alert">{error}</p> : null}
    </>
  )
  if (s === 'name') return (
    <>
      <h1>{copy.name?.title ?? 'What should I call you?'}</h1>
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'name')?.placeholder ?? 'First name'} value={a.name ?? ''} onChange={(e) => set('name', e.target.value)} autoFocus />
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'email')?.placeholder ?? 'Email'} value={a.email ?? ''} onChange={(e) => set('email', e.target.value)} />
      <Next onClick={() => saveMany([['name', a.name], ['email', a.email]])} disabled={!a.name}>Next</Next>
    </>
  )
  if (s === 'where') return (
    <>
      <h1>Where are you, {a.name || 'there'}?</h1>
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'place')?.placeholder ?? 'Town, city or postcode area'} value={a.place ?? ''} onChange={(e) => set('place', e.target.value)} autoFocus />
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'country')?.placeholder ?? 'Country'} value={a.country ?? ''} onChange={(e) => set('country', e.target.value)} />
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'time_zone')?.placeholder ?? 'Time zone'} value={a.time_zone ?? ''} onChange={(e) => set('time_zone', e.target.value)} />
      <input className="ob2-input" placeholder={panels.find((q) => q.key === 'currency')?.placeholder ?? 'Three-letter currency code'} value={a.currency ?? ''} onChange={(e) => set('currency', e.target.value)} />
      <p className="ob2-q">How far will you travel?</p>
      <Choice options={panels.find((q) => q.key === 'travel')?.options ?? []} value={a.travel} onPick={(v) => set('travel', v)} />
      <Next onClick={() => saveMany([['country', a.country], ['time_zone', a.time_zone], ['currency', a.currency], ['place', a.place], ['travel', a.travel]])} disabled={!a.place || !a.country || !a.time_zone || !a.currency || !a.travel}>Next</Next>
    </>
  )
  if (s === 'rtw') {
    const q = panels.find((x) => x.key === 'rtw')
    return (
      <>
        <h1>{q?.question ?? 'Can you work without sponsorship?'}</h1>
        <p className="ob2-why">{q?.why ?? 'I ask because employers can only take some people on. It decides which roles I show you.'}</p>
        <Choice big options={(q?.options ?? []).map((o) => ({ id: o.id, title: o.name }))} value={a.rtw} onPick={pickThen('rtw')} />
      </>
    )
  }
  const q = (path?.qs ?? []).find((x) => x.key === s)
  if (q) {
    if (!q.options || !q.options.length) return (
      <>
        <p className="ob2-kicker">{path.title}</p>
        <h1>{q.question}</h1>
        <input className="ob2-input" placeholder={q.placeholder ?? 'YYYY-MM-DD'} value={a[q.key] ?? ''} onChange={(e) => set(q.key, e.target.value)} autoFocus />
        <Next onClick={() => save(q.key, a[q.key])} disabled={!a[q.key]}>Next</Next>
      </>
    )
    return (
      <>
        <p className="ob2-kicker">{path.title}</p>
        <h1>{q.question}</h1>
        <Choice options={q.options} value={a[q.key]} onPick={pickThen(q.key)} />
      </>
    )
  }
  if (s === 'done') return <Done a={a} set={set} save={save} saveOnly={saveOnly} saveMany={saveMany} next={next} onUpload={onUpload} onStartRead={onStartRead} />
  if (s === 'want') {
    const toggle = toggleWant
    return (
      <>
        <h1>{copy.want?.title ?? 'What kind of work should I look for?'}</h1>
        <p className="ob2-why">{copy.want?.why ?? "Pick any. I've marked the ones your answers point to."}</p>
        <div className="ob2-chips wrap">
          {want.map((w) => (
            <motion.button key={w.id} layout whileTap={{ scale: 0.96 }} className={`ob2-chip ${a.want?.includes(w.id) ? 'on' : ''}`} onClick={() => toggle(w.id)}>
              {a.want?.includes(w.id) && <Icon name="check" size={14} />}{w.name}
            </motion.button>
          ))}
          <button className="ob2-chip ghost" onClick={() => set('want', (path?.first ?? []).filter((id) => want.some((w) => w.id === id)))}>Help me decide</button>
        </div>
        <Next onClick={() => save('want', a.want)} disabled={!a.want?.length}>Next</Next>
      </>
    )
  }
  if (s === 'when') {
    const when = panels.find((x) => x.key === 'when')
    const start = panels.find((x) => x.key === 'start')
    const wait = panels.find((x) => x.key === 'wait_days')
    const checks = panels.find((x) => x.key === 'checks_per_look')
    return (
      <>
        <h1>{copy.when?.title ?? 'When can you work?'}</h1>
        <Choice options={when?.options ?? []} value={a.when} onPick={(v) => set('when', v)} />
        <p className="ob2-q">{start?.question ?? 'When could you start?'}</p>
        <Choice options={start?.options ?? []} value={a.start} onPick={(v) => set('start', v)} />
        <p className="ob2-q">{wait?.question ?? 'After how many days without a reply should I follow up?'}</p>
        <input className="ob2-input" placeholder={wait?.placeholder ?? 'Days'} value={a.wait_days ?? ''} onChange={(e) => set('wait_days', e.target.value)} />
        <p className="ob2-q">{checks?.question ?? 'How many new jobs should I check after each look?'}</p>
        <input className="ob2-input" placeholder={checks?.placeholder ?? 'Whole number'} value={a.checks_per_look ?? ''} onChange={(e) => set('checks_per_look', e.target.value)} />
        <Next onClick={() => saveMany([['when', a.when], ['start', a.start], ['wait_days', a.wait_days], ['checks_per_look', a.checks_per_look]])} disabled={!a.when || !a.start || a.wait_days === undefined || a.wait_days === '' || a.checks_per_look === undefined || a.checks_per_look === ''}>Next</Next>
      </>
    )
  }
  if (s === 'doors') {
    const opts = flow.doors ?? []
    const has = a.doors ?? []
    return (
      <>
        <h1>{copy.doors?.title ?? 'Anything that opens doors?'}</h1>
        <p className="ob2-why">{copy.doors?.why ?? 'Optional. Some jobs need one of these.'}</p>
        <div className="ob2-chips wrap">
          {opts.map((o) => <motion.button key={o.id} whileTap={{ scale: 0.96 }} className={`ob2-chip ${has.includes(o.id) ? 'on' : ''}`} onClick={() => set('doors', has.includes(o.id) ? has.filter((x) => x !== o.id) : [...has, o.id])}>{o.name}</motion.button>)}
        </div>
        <Next onClick={() => save('doors', has)}>{has.length ? 'Next' : 'Skip'}</Next>
      </>
    )
  }
  if (s === 'understood') {
    const chosen = paths.find((p) => p.id === a.path)
    const wantNames = want.filter((w) => a.want?.includes(w.id)).map((w) => w.name.toLowerCase())
    const rows = [
      [chosen?.title ?? 'You', 'path'],
      [`In ${a.place || 'your area'}, ${a.travel ? `up to ${optionName(panels.find((q) => q.key === 'travel'), a.travel).toLowerCase()}` : 'nearby'}`, 'where'],
      [{ yes: 'Full right to work', limits: 'Right to work, with limits', no: 'Needs sponsorship' }[a.rtw] ?? 'Right to work', 'rtw'],
      [`Looking for ${wantNames.slice(0, 3).join(', ')}${wantNames.length > 3 ? ` and ${wantNames.length - 3} more` : ''}`, 'want'],
      [`${optionName(panels.find((q) => q.key === 'when'), a.when)}, starting ${String(optionName(panels.find((q) => q.key === 'start'), a.start) || 'now').toLowerCase()}`, 'when'],
    ]
    const items = (view?.model?.items ?? []).filter((x) => /^(experience|education|project|achievement|skill)\//.test(x.id))
    if (items.length) rows.push([`From what you told me: ${items.length} things in your record`, 'done'])
    return (
      <>
        <h1>{copy.understood?.title ?? "Here's what I understood."}</h1>
        <div className="ob2-rows">
          {rows.map(([t, id], i) => (
            <motion.div key={i} className="ob2-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
              <Icon name="check" size={16} /><span className="grow">{t}</span><button className="st-btn" onClick={() => edit(id)}>Edit</button>
            </motion.div>
          ))}
        </div>
        <Next onClick={() => save('understood', true)}>That's right</Next>
        {error ? <p className="ob2-why" role="alert">{error}</p> : null}
      </>
    )
  }
  if (s === 'may') return (
    <>
      <h1>{copy.may?.title ?? "I'll ask before I do anything."}</h1>
      <p className="ob2-lead">{copy.may?.lead ?? "I won't send or apply for anything without your yes. You can let me do more later, on your profile."}</p>
      <div className="ob2-rows">
        {['Apply for roles', 'Message people', 'Chase employers'].map((t, i) => (
          <motion.div key={t} className="ob2-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <span className="grow">{t}</span><span className="muted">Ask me first</span>
          </motion.div>
        ))}
      </div>
      <Next onClick={onFinish} disabled={busy}>{busy ? 'Finishing…' : (copy.may?.cta ?? 'Finish setup')}</Next>
      {error ? <p className="ob2-why" role="alert">{error}</p> : null}
    </>
  )
  if (s === 'email') return <EmailStep mail={mail} onConnect={onMailConnect} onLeave={onEmailLeave} onConnected={onEmailConnected} />
  return null
}

function FirstThree({ view, onDeck, onFinish, busy, error }) {
  const picks = (view?.first?.roles ?? []).map((r) => ({ ...r, line: r.line?.name ?? r.line ?? liveLines.find((l) => l.id === lineOf(r.role))?.name ?? '' }))
  const kept = firstChoices()
  const [finding, setFinding] = useState(picks.length > 0)
  const [gone, setGone] = useState(() => picks.filter((p) => kept[p.app_id]).map((p) => p.app_id))
  const [last, setLast] = useState(null)
  useEffect(() => { if (!finding) return undefined; const t = setTimeout(() => setFinding(false), 1200); return () => clearTimeout(t) }, [finding])
  const left = picks.filter((p) => !gone.includes(p.app_id))
  const answer = (p, how) => {
    if (gone.includes(p.app_id)) return
    keepChoice(p.app_id, how)
    setGone((g) => [...g, p.app_id])
    setLast({ p, how })
    onDeck?.(p, how)
  }
  if (finding) return (
    <>
      <h1>Finding your first three…</h1>
      <div className="ob2-steps">
        {['Searching near ' + (view?.answers?.place?.value || 'you'), 'Checking each one can take you on', 'Picking the best fits'].map((t, i) => (
          <motion.p key={t} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.3 }} className={i === 2 ? 'hx-scan' : ''}>{t}</motion.p>
        ))}
      </div>
    </>
  )
  return (
    <>
      <h1>{left.length ? 'Your first three.' : "That's me set up."}</h1>
      <p className="ob2-lead">{left.length ? 'Swipe right to go ahead, left for not now, down if it is never your kind of thing.' : "I'll keep looking and tell you when something needs you."}</p>
      <div className="dk">
        <AnimatePresence>
          {left.slice(0, 3).reverse().map((p, i, arr) => {
            const depth = arr.length - 1 - i
            return <DeckCard key={p.app_id} p={p} depth={depth} top={depth === 0} onAnswer={(how) => answer(p, how)} />
          })}
        </AnimatePresence>
      </div>
      <AnimatePresence mode="wait">
        {last && (
          <motion.p key={last.p.app_id} className="ob2-receipt" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {last.p.company}: {{ right: "I'll get it ready. Nothing is sent without you.", left: 'Saved for later.', down: "Got it. I won't show you that kind again." }[last.how]}
          </motion.p>
        )}
      </AnimatePresence>
      {!left.length && <Next onClick={onFinish} disabled={busy}>Go to Hax</Next>}
      {error ? <p className="ob2-why" role="alert">{error}</p> : null}
    </>
  )
}

function DeckCard({ p, depth, top, onAnswer }) {
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const rotate = useTransform(x, [-220, 220], [-8, 8])
  const yes = useTransform(x, [30, 120], [0, 1])
  const no = useTransform(x, [-120, -30], [1, 0])
  const never = useTransform(y, [30, 120], [0, 1])
  const [peek, setPeek] = useState(false)
  const [out, setOut] = useState(null)
  const [hidden, setHidden] = useState(false)
  useEffect(() => { if (!out) return undefined; const t = setTimeout(() => setHidden(true), 450); return () => clearTimeout(t) }, [out])
  const fly = (how) => {
    if (out) return
    setOut(how)
    const to = { right: { x: 520 }, left: { x: -520 }, down: { y: 420 } }[how]
    if (to.x) animate(x, to.x, { duration: 0.28, ease }); else animate(y, to.y, { duration: 0.28, ease })
    setTimeout(() => onAnswer(how), 220)
  }
  useEffect(() => {
    if (!top || out) return undefined
    const k = (e) => { if (e.key === 'ArrowRight') fly('right'); if (e.key === 'ArrowLeft') fly('left'); if (e.key === 'ArrowDown') fly('down') }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  let hover
  return (
    <motion.div className="dk-slot" style={{ zIndex: out ? 0 : 10 - depth, pointerEvents: out ? 'none' : 'auto', visibility: hidden ? 'hidden' : 'visible' }}
      initial={{ scale: 0.9, opacity: 0, y: 20 }}
      animate={{ scale: 1 - depth * 0.04, opacity: 1 - depth * 0.15, y: depth * 12 }}
      exit={{ opacity: 0, transition: { duration: 0.18 } }}
      transition={{ type: 'spring', stiffness: 380, damping: 32 }}>
      <motion.div className="dk-card" style={{ x, y, rotate }}
        drag={top && !out} dragSnapToOrigin={!out} dragElastic={0.6}
        onDragEnd={(e, info) => {
          if (info.offset.x > 110 || info.velocity.x > 600) fly('right')
          else if (info.offset.x < -110 || info.velocity.x < -600) fly('left')
          else if (info.offset.y > 110 || info.velocity.y > 600) fly('down')
        }}
        onHoverStart={() => { if (top) hover = setTimeout(() => setPeek(true), 400) }}
        onHoverEnd={() => { clearTimeout(hover); setPeek(false) }}>
        <motion.span className="dk-tag yes" style={{ opacity: yes }}>Go ahead</motion.span>
        <motion.span className="dk-tag no" style={{ opacity: no }}>Not now</motion.span>
        <motion.span className="dk-tag never" style={{ opacity: never }}>Never this kind</motion.span>
        <div className="dk-line">{p.line}</div>
        <div className="dk-co">{p.company}</div>
        <div className="dk-role">{p.role}</div>
        <AnimatePresence>
          {peek && (
            <motion.div className="dk-peek" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
              <div className="st-mini"><span>Why</span><span>{p.why || 'It matches work you have done'}</span></div>
              <div className="st-mini"><span>CV</span><span>Your main CV, tailored</span></div>
              <div className="st-mini"><span>Checks</span><span>Right to work, place and hours pass</span></div>
            </motion.div>
          )}
        </AnimatePresence>
        {top && (
          <div className="dk-btns">
            <button className="st-btn" onClick={() => fly('left')}>Not now</button>
            <button className="st-btn quiet" onClick={() => fly('down')}>Never</button>
            <button className="st-btn primary" onClick={() => fly('right')}>Go ahead</button>
          </div>
        )}
      </motion.div>
    </motion.div>
  )
}
