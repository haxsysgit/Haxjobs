import React, { useMemo, useState } from 'react'
import { NavLink, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { HaxMark } from './HaxMark.jsx'
import { groups, read, lines, gaps, readText, bank, accounts as liveAccounts, permissions, mail, mailStatus, mailIsGmail } from '../data.js'
import { op } from '../live.js'

// You, shaped like Claude's Settings (Plan 029 Part C.1): three jobs only. Check Hax has you right, change it (by hand
// or by asking Hax), and decide what Hax may do. Each row: a title, one plain line of meaning, the control on the right.
// Real values from the model; what is marked "mock" below is made up for the prototype.

const G = Object.fromEntries(groups.map((g) => [g.id, (g.facts ?? []).filter((f) => f.usage !== 'history_only')]))
const factsOf = (id) => G[id] ?? []
const val = (path) => groups.flatMap((g) => g.facts).find((f) => f.path === path)
const ym = (s) => (s ? new Date(`${s}-01`).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '')

const NAV = [
  { group: 'You', items: [['overview', 'Overview', 'home'], ['work', 'Work', 'briefcase'], ['projects', 'Projects', 'cube'], ['skills', 'Skills', 'spark'], ['education', 'Education', 'cap']] },
  { group: 'Applying', items: [['lines', 'Lines of work', 'layers'], ['rtw', 'Right to work', 'shield'], ['when', 'When you can work', 'clock'], ['where', 'Where you will work', 'pin'], ['pay', 'Pay', 'pound'], ['answers', 'Answers Hax gives', 'chat']] },
  { group: 'Hax', items: [['may', 'What Hax may do', 'bot'], ['accounts', 'Accounts Hax made', 'key'], ['notify', 'Notifications', 'bell']] },
]
const FOOT = [['appearance', 'Appearance', 'palette']]
const TITLE = Object.fromEntries([...NAV.flatMap((g) => g.items), ...FOOT].map(([id, t]) => [id, t]))

const ease = [0.2, 0.7, 0.2, 1]

export function YouPage(look) {
  const { theme, setTheme } = look
  const { section = 'overview' } = useParams()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const match = (t) => !q || t.toLowerCase().includes(q.toLowerCase())
  return (
    <div className="st-frame">
      <nav className="st-nav">
        <div className="st-search"><Icon name="search" size={16} /><input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {NAV.map((g) => {
          const items = g.items.filter(([, t]) => match(t))
          if (!items.length) return null
          return (
            <div key={g.group} className="st-group">
              {items.map(([id, t, ic]) => <NavItem key={id} id={id} t={t} ic={ic} on={section === id} />)}
            </div>
          )
        })}
        <span className="grow" />
        {FOOT.map(([id, t, ic]) => <NavItem key={id} id={id} t={t} ic={ic} on={section === id} />)}
      </nav>
      <div className="st-body">
        <header className="st-head">
          <span>{TITLE[section] ?? 'You'}</span>
          <button className="hx-icon-btn" aria-label="Close" onClick={() => (look.onClose ? look.onClose() : nav('/'))}>✕</button>
        </header>
        <AnimatePresence mode="wait">
          <motion.section key={section} className="st-content" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.18, ease }}>
            {SECTIONS[section]?.(look) ?? <p className="muted">Nothing here yet.</p>}
          </motion.section>
        </AnimatePresence>
      </div>
    </div>
  )
}

function NavItem({ id, t, ic, on }) {
  return (
    <NavLink to={`/you/${id}`} className={`st-item ${on ? 'on' : ''}`}>
      {on && <motion.span layoutId="st-pill" className="st-pill" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
      <span className="st-item-in"><Icon name={ic} size={17} />{t}</span>
    </NavLink>
  )
}

/* ---- rows ---- */

function Stagger({ children }) {
  return React.Children.toArray(children).map((c, i) => (
    <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03, duration: 0.2, ease }}>{c}</motion.div>
  ))
}

function H({ children }) { return <h2 className="st-h">{children}</h2> }

/** Title, one line of meaning, a control. Hover shows Ask Hax. */
function Row({ title, note, children, ask = true }) {
  const [asked, setAsked] = useState(false)
  return (
    <div className="st-row">
      <div className="st-row-text">
        <div className="st-row-title">{title}</div>
        {note && <div className="st-row-note">{note}</div>}
        <AnimatePresence>{asked && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="st-asked">Hax will look at "{title}" and bring you a change to agree.</motion.div>}</AnimatePresence>
      </div>
      <div className="st-row-ctl">
        {ask && <button className="st-ask" onClick={() => setAsked(!asked)}>Ask Hax</button>}
        {children}
      </div>
    </div>
  )
}

/** A value with Edit: opens in place, Save ticks. */
function Editable({ value }) {
  const [edit, setEdit] = useState(false)
  const [v, setV] = useState(value)
  const [saved, setSaved] = useState(false)
  if (edit) {
    return (
      <form className="st-edit" onSubmit={(e) => { e.preventDefault(); setV(e.target.v.value); setEdit(false); setSaved(true); setTimeout(() => setSaved(false), 1500) }}>
        <input name="v" defaultValue={v} autoFocus />
        <button type="button" className="st-btn quiet" onClick={() => setEdit(false)}>Cancel</button>
        <button className="st-btn primary">Save</button>
      </form>
    )
  }
  return (
    <>
      <span className="st-value">{v}</span>
      <AnimatePresence>{saved && <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="st-tick"><Icon name="check" size={15} /></motion.span>}</AnimatePresence>
      <button className="st-btn" onClick={() => setEdit(true)}>Edit</button>
    </>
  )
}

function Toggle({ on, set }) {
  return (
    <button className={`st-toggle ${on ? 'on' : ''}`} onClick={set} role="switch" aria-checked={on}>
      <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 34 }} />
    </button>
  )
}

function Seg({ options, value, set, id }) {
  return (
    <div className="st-seg">
      {options.map((o) => (
        <button key={o} className={value === o ? 'on' : ''} onClick={() => set(o)}>
          {value === o && <motion.span layoutId={`seg-${id}`} className="st-seg-pill" transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span style={{ position: 'relative' }}>{o}</span>
        </button>
      ))}
    </div>
  )
}

/** A row that opens in place to its details. */
function Opening({ title, note, meta, children }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`st-open ${open ? 'is-open' : ''}`}>
      <button className="st-open-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className="st-row-text">
          <div className="st-row-title">{title}</div>
          {note && <div className="st-row-note">{note}</div>}
        </div>
        {meta && <span className="st-meta">{meta}</span>}
        <motion.span animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.18 }} className="hx-chev"><Icon name="chev" size={16} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22, ease }} style={{ overflow: 'hidden' }}>
            <div className="st-open-body">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/* ---- sections ---- */

function Overview() {
  // The model's own open gaps, worded as questions, a few at a time.
  const needs = (gaps ?? []).slice(0, 3).map((g) => [g.id, `What can you tell Hax about: ${g.what}?`, (g.themes ?? []).join(', ')])
  return (
    <>
      <p className="st-read">{readText()}</p>
      <H>Hax still needs</H>
      <div className="st-cards">
        <AnimatePresence initial={false}>
          {needs.map(([id, qn, why]) => (
            <motion.div key={id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.2 }} className="st-card">
              <div className="st-row-title">{qn}</div>
              <div className="st-row-note">{why}</div>
              <div className="row" style={{ gap: 6, marginTop: 10 }}>
                <button className="st-btn" onClick={() => location.assign('/you')}>Tell Hax</button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {!needs.length && <p className="muted">Nothing for now. Thank you.</p>}
      </div>
      <H>Your lines of work</H>
      <Stagger>
        {lines.filter((l) => l.roles.length).map((l) => (
          <Row key={l.id} title={l.name} note={`${l.roles.length} open roles Hax thinks you fit`} ask={false}>
            <NavLink className="st-btn" to={`/roles/${l.id}`}>See roles</NavLink>
          </Row>
        ))}
      </Stagger>
    </>
  )
}

function Work() {
  const jobs = factsOf('work').filter((f) => f.value?.title)
  return (
    <>
      <H>Jobs</H>
      <Stagger>
        {jobs.map((f) => (
          <Opening key={f.path} title={f.value?.title ?? f.label} note={f.value?.employer ?? f.display} meta={f.value?.end ? ym(f.value.end) : 'Now'}>
            <p className="st-para">{f.value?.summary ?? f.meaning}</p>
            {f.value?.start && <div className="st-mini"><span>From</span><span>{ym(f.value.start)}</span></div>}
            {f.value?.location && <div className="st-mini"><span>Where</span><span>{f.value.location}</span></div>}
            <div className="row" style={{ gap: 6, marginTop: 10 }}><button className="st-btn">Edit</button><button className="st-btn">Ask Hax</button></div>
          </Opening>
        ))}
      </Stagger>
    </>
  )
}

function Projects() {
  return (
    <>
      <H>What you have built</H>
      <Stagger>
        {factsOf('built').map((f) => (
          <Opening key={f.path} title={f.value?.name ?? f.label} note={f.value?.purpose?.split(/[;.]/)[0] ?? f.display}>
            <p className="st-para">{f.value?.purpose ?? f.meaning}</p>
            {f.value?.links?.repository && <div className="st-mini"><span>Code</span><span>{f.value.links.repository.replace('https://', '')}</span></div>}
            <div className="row" style={{ gap: 6, marginTop: 10 }}><button className="st-btn">Edit</button><button className="st-btn">Ask Hax</button></div>
          </Opening>
        ))}
      </Stagger>
    </>
  )
}

function Skills() {
  const kinds = useMemo(() => factsOf('skills').reduce((m, f) => ((m[f.value?.kind ?? 'other'] ??= []).push(f.value?.name ?? f.display ?? f.label), m), {}), [])
  const NAME = { language: 'Languages', framework: 'Frameworks', library: 'Libraries', tool: 'Tools', practice: 'Ways of working', platform: 'Platforms', other: 'Other' }
  return (
    <>
      {Object.entries(kinds).map(([k, names]) => (
        <div key={k}>
          <H>{NAME[k] ?? k[0].toUpperCase() + k.slice(1)}</H>
          <div className="st-chips">
            {names.map((n, i) => <motion.span key={n} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 20) * 0.015 }} className="st-chip">{n}</motion.span>)}
            <button className="st-chip add">+ Add</button>
          </div>
        </div>
      ))}
    </>
  )
}

function Education() {
  return (
    <>
      <H>Qualifications</H>
      <Stagger>
        {factsOf('education').map((f) => <Row key={f.path} title={String(f.display ?? f.label).split(' · ')[0]} note={f.label}><button className="st-btn">Edit</button></Row>)}
      </Stagger>
    </>
  )
}

function Lines() {
  const [on, setOn] = useState(Object.fromEntries(lines.map((l) => [l.id, l.roles.length > 0])))
  const [how, setHow] = useState(Object.fromEntries(lines.map((l) => [l.id, 'Most fits'])))
  return (
    <>
      <p className="st-intro">The kinds of work Hax looks for you. Switch one off and Hax stops applying to it.</p>
      <Stagger>
        {lines.map((l) => (
          <Row key={l.id} title={l.name} note={on[l.id] ? `${l.roles.length} open roles` : 'Hax is not looking'} ask={false}>
            <AnimatePresence>{on[l.id] && <motion.div initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }}><Seg id={l.id} options={['Best only', 'Most fits', 'Everything']} value={how[l.id]} set={(v) => setHow({ ...how, [l.id]: v })} /></motion.div>}</AnimatePresence>
            <Toggle on={on[l.id]} set={() => setOn({ ...on, [l.id]: !on[l.id] })} />
          </Row>
        ))}
      </Stagger>
    </>
  )
}

function Rtw() {
  return (
    <Stagger>
      <Row title="What Hax says" note="Used only when a form or a person asks."><Editable value={val('person/right-to-work.public_wording')?.display ?? 'full right to work in the UK'} /></Row>
      <Row title="Sponsorship" note="Your answer to “will you need sponsorship now or in the future?”"><Seg id="spons" options={['Yes', 'No']} value="Yes" set={() => {}} /></Row>
      <Row title="Dates and route" note="Go into form fields that ask for them, never into what you write." ask={false}><span className="st-value muted">Kept private</span></Row>
    </Stagger>
  )
}

function When() {
  const [shift, setShift] = useState('Overnight')
  return (
    <Stagger>
      <Row title="Start" note="What Hax tells employers."><Editable value={val('person/availability.earliest_start')?.display ?? 'Immediately'} /></Row>
      <Row title="Shifts you want" note="For hands-on work, Hax looks for these first."><Seg id="shift" options={['Overnight', 'Early', 'Day', 'Evening', 'Any']} value={shift} set={setShift} /></Row>
      <Row title="Fewest hours a week" note="Hax skips roles with fewer."><Editable value="20" /></Row>
      <Row title="Now working" note="Said on forms that ask for your current job."><Editable value={val('person/availability.employment_status')?.display ?? ''} /></Row>
    </Stagger>
  )
}

function Where() {
  const places = val('preference/location.places')?.value ?? []
  return (
    <>
      <Stagger>
        <Row title="Home" note="City only, never your address."><Editable value={val('preference/location.home')?.display ?? 'London'} /></Row>
        <Row title="Commuting" note="Hax answers Yes to commute questions unless it is impossible." ask={false}><Toggle on set={() => {}} /></Row>
      </Stagger>
      <H>Places Hax looks</H>
      <div className="st-chips">{places.map((p) => <span key={p} className="st-chip">{p}</span>)}<button className="st-chip add">+ Add</button></div>
    </>
  )
}

function Pay() {
  return (
    <Stagger>
      <Row title="Salary questions" note="Hax answers “Open to discussion” and never names a number."><span className="st-value">Open to discussion</span></Row>
      <Row title="Hands-on hourly rate" note="Hax skips adverts below this."><Editable value="£13.50" /></Row>
      <Row title="Zero hour contracts" note="Hax never applies to them." ask={false}><Toggle on={false} set={() => {}} /></Row>
    </Stagger>
  )
}

function Answers() {
  const qs = (bank?.entries ?? []).map((e) => [e.question || e.id, (e.wordings ?? [])[0] ?? 'Kept for forms'])
  return (
    <>
      <p className="st-intro">How Hax answers questions forms ask again and again.</p>
      {qs.length ? <Stagger>{qs.map(([qn, a]) => <Row key={qn} title={qn}><Editable value={a} /></Row>)}</Stagger> : <p className="muted">Nothing in the answer bank yet. Hax adds to it as forms ask.</p>}
    </>
  )
}

function May() {
  const ways = permissions?.ways ?? {}
  const ACTS = [
    ['apply', 'Apply to roles you have already said yes to'],
    ['smaller_boards', 'Apply on the smaller boards'],
    ['message', 'Send messages it wrote'],
    ['chase', 'Chase employers who went quiet'],
    ['calendar', 'Add interviews to your calendar'],
  ]
  return (
    <>
      <Stagger>
        {ACTS.map(([id, t]) => (
          <Row key={id} title={t} note={ways[id] === 'tell_me_after' ? 'Do it, tell me after' : 'Ask me first'} ask={false}><span className="st-value muted">{ways[id] === 'tell_me_after' ? 'Tells me after' : 'Asks first'}</span></Row>
        ))}
      </Stagger>
      <H>Always yours</H>
      <p className="st-intro">Signing anything, fees, accepting an offer, Indeed, your passwords.</p>
    </>
  )
}

function Accounts() {
  return (
    <>
      {liveAccounts.length ? <Stagger>{liveAccounts.map((a) => (
        <Row key={`${a.site}-${a.host}`} title={a.site || a.host} note={a.how ?? a.method ?? 'Signed in'} ask={false}><span className="st-value muted">{a.host}</span></Row>
      ))}</Stagger> : <p className="muted">No accounts Hax has made for you.</p>}
    </>
  )
}

const EMAIL_NOTE = {
  connected: 'Connected. Hax reads new replies and job alerts from your inbox.',
  needs_reconnect: 'Your Google sign-in has expired. Sign in again so Hax can keep reading replies and alerts.',
  pending: 'Email setup is not ready on this computer yet. You can connect once it is set up.',
  none: 'Not connected. Connect your email so Hax can read replies and job alerts.',
}

/** Plan 011.5: the email connection, reachable in You after setup even when the first-run step was skipped. */
function EmailConnection({ onRefresh }) {
  const st = mailStatus(mail)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const run = async (name) => {
    if (busy) return
    setBusy(name); setError(null)
    try {
      await op({ op: name })
      await onRefresh?.()
    } catch (e) {
      const said = String(e?.message ?? e ?? '')
      setError(name === 'mail_connect' && /client|config|not ready|not set up|gmail-client/i.test(said)
        ? 'Email setup is not ready on this computer yet.'
        : 'That did not finish. Try again when you can.')
    } finally { setBusy(null) }
  }
  const note = st === 'connected' && mailIsGmail(mail)
    ? 'Connected. Hax reads new replies and job alerts from your Gmail.'
    : EMAIL_NOTE[st]
  return (
    <>
      <H>Email</H>
      <Stagger>
        <Row title="Your email" note={note} ask={false}>
          {st === 'connected' && mailIsGmail(mail) ? <button className="st-btn" disabled={!!busy} onClick={() => run('mail_disconnect')}>{busy === 'mail_disconnect' ? 'Disconnecting…' : 'Disconnect'}</button> : null}
          {st === 'needs_reconnect' ? <button className="st-btn primary" disabled={!!busy} onClick={() => run('mail_connect')}>{busy === 'mail_connect' ? 'Waiting for Google…' : 'Reconnect'}</button> : null}
          {st === 'none' ? <button className="st-btn primary" disabled={!!busy} onClick={() => run('mail_connect')}>{busy === 'mail_connect' ? 'Waiting for Google…' : 'Connect email'}</button> : null}
          {st === 'pending' ? <span className="st-value muted">Not ready yet</span> : null}
        </Row>
      </Stagger>
      {error ? <p className="st-intro" role="alert">{error}</p> : null}
    </>
  )
}

function Notify({ onRefresh }) {
  const [n, setN] = useState({ needs: true, reply: true, interview: true, daily: false })
  return (
    <>
      <EmailConnection onRefresh={onRefresh} />
      <H>Reminders</H>
      <Stagger>
        {[['needs', 'Something needs you', 'A role is ready to send, or Hax has a question.'], ['reply', 'An employer replied', 'Any reply, good or bad.'], ['interview', 'Interviews', 'Booked, moved, or tomorrow.'], ['daily', 'A morning summary', 'One message with the day ahead.']].map(([k, t, d]) => (
          <Row key={k} title={t} note={d} ask={false}><Toggle on={n[k]} set={() => setN({ ...n, [k]: !n[k] })} /></Row>
        ))}
      </Stagger>
    </>
  )
}

const SKINS = [
  ['hax', 'Hax', 'The default', ['#111111', '#EDEBE5', '#1C9CE5']],
  ['paper', 'Paper', 'Warm and editorial', ['#1F1B16', '#F4EFE6', '#C2603A']],
  ['slate', 'Slate', 'Cool and precise', ['#14161C', '#F3F4F7', '#5B5BD6']],
  ['moss', 'Moss', 'Soft and quiet', ['#171A16', '#F2F3EF', '#4F8A5B']],
  ['contrast', 'Contrast', 'Easiest to read', ['#000000', '#FFFFFF', '#0057D9']],
]

function Appearance({ theme, setTheme, skin, setSkin, motionPref, setMotionPref }) {
  const [demo, setDemo] = useState('working')
  return (
    <>
      <H>Theme</H>
      <div className="sk-grid">
        {SKINS.map(([id, name, note, [ink, bg, acc]]) => (
          <motion.button key={id} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} className={`sk-card ${skin === id ? 'on' : ''}`} onClick={() => setSkin(id)}>
            <div className="sk-prev" data-skin={id} style={{ background: theme === 'dark' ? ink : bg }}>
              <span style={{ '--accent': acc, '--mark': '#1b1b1b', '--mark-edge': '#000', '--mark-dots': '#3a3a3a' }}><HaxMark size={34} state={skin === id ? 'working' : 'idle'} /></span>
              <span className="lines">
                <i style={{ width: '80%', background: theme === 'dark' ? bg : ink, opacity: 0.85 }} />
                <i style={{ width: '55%', background: theme === 'dark' ? bg : ink, opacity: 0.35 }} />
                <i style={{ width: '35%', background: acc }} />
              </span>
            </div>
            <div className="sk-name"><span>{name}</span><small>{note}</small></div>
          </motion.button>
        ))}
      </div>
      <Row title="Light or dark" note="Each theme has both." ask={false}>
        <Seg id="theme" options={['Light', 'Dark']} value={theme === 'dark' ? 'Dark' : 'Light'} set={(v) => setTheme(v.toLowerCase())} />
      </Row>
      <Row title="Motion" note="Off also follows your computer's reduce motion setting." ask={false}>
        <Seg id="motion" options={['Full', 'Off']} value={motionPref} set={setMotionPref} />
      </Row>
      <H>Hax</H>
      <p className="st-intro">Hax's eye shows what it is doing. It rests when Hax is idle, reads along the visor while it works, hops when a job is done, and glows when something needs you.</p>
      <div className="sig-row">
        {[['idle', 'Resting'], ['working', 'Working'], ['done', 'Done'], ['needs', 'Needs you']].map(([s, label]) => (
          <figure key={s}><button className="sk-card" style={{ padding: 10 }} onClick={() => setDemo(s)}><HaxMark key={s + demo} size={52} state={s} /></button><figcaption>{label}</figcaption></figure>
        ))}
      </div>
    </>
  )
}

const SECTIONS = {
  overview: () => <Overview />, work: () => <Work />, projects: () => <Projects />, skills: () => <Skills />, education: () => <Education />,
  lines: () => <Lines />, rtw: () => <Rtw />, when: () => <When />, where: () => <Where />, pay: () => <Pay />, answers: () => <Answers />,
  may: () => <May />, accounts: () => <Accounts />, notify: (p) => <Notify onRefresh={p?.onRefresh} />, appearance: (p) => <Appearance {...p} />,
}
