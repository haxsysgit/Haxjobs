// Plan 011.5, 16 December 2026: Connectors in You, with Gmail as its first connector. Modelled on the owner's images
// of Claude's Gmail connector: a list, then the connector's Overview and Permissions tabs, account actions and a
// permission for each tool (Always allow, Needs approval, Never). Every value comes from the mail and mail_permissions
// reads; nothing here invents a connection, a tool or a state.
import React, { useEffect, useState } from 'react'
import { useV3, reloadV3, setYouConnector } from './store.js'
import { op } from '../live.js'
import { showUndo } from './undo.js'
import { Icon } from './icons.jsx'
import { connectorStatus, overviewTools, permissionGroups } from './connectors.js'
import { PaneHeader } from './PaneHeader.jsx'
import CSS_CONNECTORS from './connectors.css'

const VALUE_LABEL = { always: 'Always allow', ask: 'Needs approval', never: 'Never' }
const VALUE_ORDER = ['always', 'ask', 'never']

function GmailLogo() {
  return (
    <svg className="conn-gmail-logo" viewBox="52 42 88 66" aria-hidden="true" focusable="false">
      <path fill="#4285f4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" />
      <path fill="#34a853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" />
      <path fill="#fbbc04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" />
      <path fill="#ea4335" d="M72 74V48l24 18 24-18v26L96 92" />
      <path fill="#c5221f" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" />
    </svg>
  )
}

function Mark({ big = false }) {
  return <span className={`conn-mark${big ? ' big' : ''}`} aria-hidden="true"><GmailLogo /></span>
}

function ChromeLogo() {
  return (
    <svg className="conn-chrome-logo" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hj-chrome-red" x1="3.2173" y1="15" x2="44.7812" y2="15" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#d93025" /><stop offset="1" stopColor="#ea4335" /></linearGradient>
        <linearGradient id="hj-chrome-yellow" x1="20.7219" y1="47.6791" x2="41.5039" y2="11.6837" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#fcc934" /><stop offset="1" stopColor="#fbbc04" /></linearGradient>
        <linearGradient id="hj-chrome-green" x1="26.5981" y1="46.5015" x2="5.8161" y2="10.506" gradientUnits="userSpaceOnUse"><stop offset="0" stopColor="#1e8e3e" /><stop offset="1" stopColor="#34a853" /></linearGradient>
      </defs>
      <circle cx="24" cy="23.9947" r="12" fill="#fff" />
      <path d="M24,12H44.7812a23.9939,23.9939,0,0,0-41.5639.0029L13.6079,30l.0093-.0024A11.9852,11.9852,0,0,1,24,12Z" fill="url(#hj-chrome-red)" />
      <circle cx="24" cy="24" r="9.5" fill="#1a73e8" />
      <path d="M34.3913,30.0029,24.0007,48A23.994,23.994,0,0,0,44.78,12.0031H23.9989l-.0025.0093A11.985,11.985,0,0,1,34.3913,30.0029Z" fill="url(#hj-chrome-yellow)" />
      <path d="M13.6086,30.0031,3.218,12.006A23.994,23.994,0,0,0,24.0025,48L34.3931,30.0029l-.0067-.0068a11.9852,11.9852,0,0,1-20.7778.007Z" fill="url(#hj-chrome-green)" />
    </svg>
  )
}

function StatusChip({ status }) {
  return <span className={`conn-chip tone-${status.tone}`}>{status.tone === 'ok' ? <Icon name="check" size={12} /> : null}{status.label}</span>
}

function ConnectorList({ status, error, onOpen, connections, onCheck, checking = false, checkNote = null }) {
  const openWord = status.key === 'connected' ? 'Open Gmail' : status.key === 'reconnect' ? 'Reconnect Gmail' : status.key === 'none' || status.key === 'not_connected' || status.key === 'not_set_up' ? 'Set up Gmail' : 'Open Gmail'
  return (
    <section className="plan-sec first conn-page" aria-label="Connectors">
      <PaneHeader title="Connectors" sub="Connections that let Hax read and act in your world. You choose what each one may do, tool by tool." />
      {error ? <p className="empty-line" role="alert">{error}</p> : null}
      <div className="conn-cards">
        <article className="conn-card conn-summary">
          <div className="conn-summary-top">
            <span className="conn-mark big conn-mark-chrome" aria-hidden="true"><ChromeLogo /></span>
            <div className="conn-summary-main">
              <div className="conn-summary-title"><h3>Chrome</h3><StatusChip status={{ tone: connections?.browser?.connected ? 'ok' : 'muted', label: connections?.browser ? (connections.browser.connected ? 'Connected' : 'Not connected') : 'Reading…' }} /></div>
              <p className="conn-summary-desc">Hax uses your own Chrome for site forms, sign-in and applications. It acts in the HaxJobs tab group only.</p>
              <div className="conn-summary-meta">
                <span>{connections?.browser ? (connections.browser.connected ? `${connections.browser.name || 'Chrome'} is ready. One browser is shared by every plan that needs it.` : connections.browser.help) : 'Checking Chrome…'}</span>
              </div>
              {checkNote ? <p className="conn-check-note" role="status">{checkNote}</p> : null}
            </div>
            <button type="button" className="btn small ghost conn-open" onClick={onCheck} disabled={checking}>{checking ? 'Checking…' : 'Check again'}</button>
          </div>
          <div className="conn-summary-foot">
            <span><Icon name="shield" size={12} /> Hax never sees your passwords. Every sign-in, application and declaration still needs your yes.</span>
            <span>Chrome and the HaxJobs extension</span>
          </div>
        </article>
        <article className="conn-card conn-summary">
          <div className="conn-summary-top">
            <Mark big />
            <div className="conn-summary-main">
              <div className="conn-summary-title"><h3>Gmail</h3><StatusChip status={status} /></div>
              <p className="conn-summary-desc">Read replies and job alerts, sort them into your search and tell you what needs you.</p>
              <div className="conn-summary-meta">
                {status.connected ? (
                  <>
                    {status.lastRead ? <span><Icon name="clock" size={12} /> Last read {status.lastRead}</span> : <span>Connected, nothing read yet</span>}
                    {status.records !== null ? <span>{status.records} message{status.records === 1 ? '' : 's'} kept</span> : null}
                  </>
                ) : <span>{status.detail || status.accountText}</span>}
              </div>
            </div>
            <button type="button" className="btn small primary conn-open" onClick={onOpen}>{openWord} <Icon name="arrow" size={12} /></button>
          </div>
          <div className="conn-summary-foot">
            <span><Icon name="shield" size={12} /> Hax reads mail; it never replies, deletes or marks mail. Every write needs your yes.</span>
            <span>Sign-in with Google</span>
          </div>
        </article>
      </div>
      <p className="conn-foot">Gmail and Chrome are the connectors HaxJobs has today.</p>
    </section>
  )
}

function GmailOverview({ status, mail, policy, busy, note, confirmOff, setConfirmOff, connect, disconnect }) {
  const tools = overviewTools(policy)
  return (
    <>
      <p className="conn-intro">
        Hax reads your Gmail so replies, interview invites and job alerts reach the right job and the right need.
        It never replies to an employer, deletes mail or marks mail as read. Every write needs your say.
      </p>
      {note ? <p className="conn-note" role="alert">{note}</p> : null}
      <div className="conn-card">
        <div className="conn-card-head">
          <Mark />
          <b>Gmail</b>
          <span className="conn-card-note">by Google</span>
        </div>
        <div className={`conn-band tone-${status.tone}`}>
          <span className={`conn-account-state tone-${status.tone}`}>{status.tone === 'ok' ? <Icon name="check" size={13} /> : null}{status.accountText}</span>
          {status.connected && status.lastRead ? <span>Last read {status.lastRead}</span> : null}
          {status.connected && status.records !== null ? <span>{status.records} message{status.records === 1 ? '' : 's'} kept</span> : null}
          {!status.connected && status.detail ? <span>{status.detail}</span> : null}
        </div>
        <dl className="conn-facts">
          <div><dt>Sign-in</dt><dd>Required, with Google</dd></div>
          <div>
            <dt>Read-only tools</dt>
            <dd className="conn-tools">{tools.read.length ? tools.read.join(', ') : <span className="conn-quiet">{policy ? 'None' : 'Reading the tools…'}</span>}</dd>
          </div>
          <div>
            <dt>Write tools</dt>
            <dd className="conn-tools">{tools.write.length ? tools.write.join(', ') : <span className="conn-quiet">{policy ? 'None' : 'Reading the tools…'}</span>}</dd>
          </div>
          <div>
            <dt>Sorting tools</dt>
            <dd className="conn-tools">{tools.sort.length ? tools.sort.join(', ') : <span className="conn-quiet">{policy ? 'None' : 'Reading the tools…'}</span>}</dd>
          </div>
        </dl>
        <div className="conn-account">
          <span className="conn-account-name"><Icon name="lock" size={14} /> Your Google account</span>
          <span className="conn-account-acts">
            {status.key === 'connected' ? (
              confirmOff ? (
                <span className="conn-confirm" role="group" aria-label="Disconnect Gmail">
                  <span>Disconnect Gmail? Hax stops reading it until you connect again.</span>
                  <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={disconnect}>{busy === 'disconnect' ? 'Disconnecting…' : 'Disconnect'}</button>
                  <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => setConfirmOff(false)}>Keep it</button>
                </span>
              ) : (
                <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => setConfirmOff(true)}>Disconnect</button>
              )
            ) : null}
            {status.key === 'reconnect' ? (
              <button type="button" className="btn small primary" disabled={Boolean(busy) || !status.canConnect} onClick={connect}>{busy === 'connect' ? 'Waiting for Google…' : 'Reconnect'}</button>
            ) : null}
            {status.key === 'none' || status.key === 'not_connected' || status.key === 'not_set_up' ? (
              <button type="button" className="btn small primary" disabled={Boolean(busy) || !status.canConnect} onClick={connect}>{busy === 'connect' ? 'Waiting for Google…' : 'Connect with Google'}</button>
            ) : null}
          </span>
        </div>
        {mail && status.key !== 'connected' && status.canConnect ? (
          <p className="conn-quiet">The Google sign-in opens in your browser. HaxJobs never sees your password or token.</p>
        ) : null}
      </div>
      <p className="conn-tip">Want to change what Hax may do with Gmail? Open <b>Permissions</b> above.</p>
    </>
  )
}

function ToolPermission({ tool, busy, setTool }) {
  return (
    <div className="conn-tool-row">
      <span className="conn-tool-main">
        <b>{tool.name}</b>
        <span>{tool.description}</span>
      </span>
      <select
        className="conn-select"
        aria-label={`${tool.name} permission`}
        value={tool.value}
        disabled={Boolean(busy)}
        onChange={(e) => setTool(tool, e.target.value)}
      >
        {VALUE_ORDER.map((key) => <option key={key} value={key}>{VALUE_LABEL[key]}</option>)}
      </select>
    </div>
  )
}

function GmailPermissions({ policy, error, busy, note, setTool, setGroup }) {
  const groups = permissionGroups(policy)
  return (
    <>
      <p className="conn-intro">
        Choose when Hax may use each tool with your Gmail. Read-only tools never change your mail. Tools set to
        <b> Needs approval </b> wait for your yes before Hax uses them; <b>Never</b> turns a tool off. HaxJobs has no
        tool that deletes, replies or sends a message to an employer; the only mail HaxJobs sends is a fixed notice to
        your own address.
      </p>
      {note ? <p className="conn-note" role="alert">{note}</p> : null}
      {error ? <p className="empty-line" role="alert">{error}</p> : null}
      {!policy && !error ? <p className="empty-line">Reading the Gmail permissions…</p> : null}
      {policy ? groups.map((g) => (
        <section className="conn-group" key={g.id} aria-label={g.label}>
          <div className="conn-group-head">
            <div className="conn-group-main">
              <h3>{g.label}</h3>
              <p>{g.note}</p>
            </div>
            <label className="conn-group-set">
              <span className="conn-sr">Set every {g.label} tool</span>
              <select
                className="conn-select"
                aria-label={`Set every ${g.label} tool`}
                value={g.value ?? ''}
                disabled={Boolean(busy)}
                onChange={(e) => setGroup(g, e.target.value)}
              >
                {g.value === null ? <option value="">Mixed</option> : null}
                {VALUE_ORDER.map((key) => <option key={key} value={key}>{VALUE_LABEL[key]}</option>)}
              </select>
            </label>
          </div>
          <div className="conn-tool-list">
            {g.tools.map((t) => <ToolPermission key={t.id} tool={t} busy={busy} setTool={setTool} />)}
          </div>
        </section>
      )) : null}
    </>
  )
}

export function YouConnectors() {
  const state = useV3()
  const mail = state.data.mail
  const connections = state.data.connections
  const policy = state.data.mailPermissions
  const connector = state.youConnector || null
  const [tab, setTab] = useState('overview')
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [checking, setChecking] = useState(false)
  const [checkNote, setCheckNote] = useState(null)
  const [confirmOff, setConfirmOff] = useState(false)

  useEffect(() => {
    setNote(null); setConfirmOff(false); setTab('overview')
    if (connector === 'gmail') reloadV3(['mail', 'mailPermissions']).catch(() => {})
    reloadV3(['connections']).catch(() => {})
  }, [connector])

  const checkConnections = async () => {
    if (checking) return
    setChecking(true); setCheckNote(null)
    try {
      const next = await reloadV3(['connections', 'plan'])
      const browser = next?.data?.connections?.browser
      if (!browser) setCheckNote('Could not read the Chrome connection just now. Try again.')
      else if (browser.connected) setCheckNote('Chrome is connected.')
      else if (browser.profile === 'HaxjobsDev') setCheckNote('Checked just now. The development app uses its temporary browser.')
      else setCheckNote('Checked just now. Chrome is still not connected. Install the HaxJobs extension in Chrome, keep Chrome open, then try again.')
    } catch {
      setCheckNote('Could not check Chrome just now. Try again.')
    } finally { setChecking(false) }
  }

  const status = mail
    ? connectorStatus(mail)
    : state.errors.mail
      ? { key: 'error', label: 'Could not read', tone: 'warn', accountText: 'Could not read', detail: null, canConnect: false, canDisconnect: false, lastRead: null, records: null }
      : { key: 'loading', label: 'Reading…', tone: 'muted', accountText: 'Reading…', detail: null, canConnect: false, canDisconnect: false, lastRead: null, records: null }

  const connect = async () => {
    if (busy) return
    setBusy('connect'); setNote(null)
    try {
      await op({ op: 'mail_connect' })
      await reloadV3(['mail', 'mailPermissions', 'foryou', 'hub'])
      setNote('Gmail is connected. Hax reads new mail when it next runs.')
    } catch (e) {
      const said = String(e?.message ?? '')
      setNote(/client|config|not ready|not set up|gmail-client/i.test(said)
        ? 'Google sign-in is not set up on this computer yet.'
        : 'Google sign-in did not finish. Try again when you can.')
      console.warn('haxjobs: Gmail connect did not finish', e)
    } finally { setBusy(null) }
  }

  const disconnect = async () => {
    if (busy) return
    setBusy('disconnect'); setNote(null)
    try {
      await op({ op: 'mail_disconnect' })
      await reloadV3(['mail', 'mailPermissions', 'foryou', 'hub'])
      setConfirmOff(false)
      setNote('Gmail is disconnected. Hax will not read it until you connect again.')
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Gmail disconnect did not finish', e)
    } finally { setBusy(null) }
  }

  const setTool = async (tool, value) => {
    if (busy || tool.value === value) return
    const prev = tool.value
    setBusy(tool.id); setNote(null)
    try {
      await op({ op: 'mail_tool_permission_set', tool: tool.id, value })
      await reloadV3(['mailPermissions'])
      showUndo({
        text: `${tool.name}: ${VALUE_LABEL[value]}.`,
        undo: async () => { await op({ op: 'mail_tool_permission_set', tool: tool.id, value: prev }); await reloadV3(['mailPermissions']) },
      })
    } catch (e) {
      setNote('That did not save. Try again when you can.')
      console.warn('haxjobs: Gmail tool permission did not save', e)
    } finally { setBusy(null) }
  }

  const setGroup = async (group, value) => {
    if (busy || !value || group.value === value) return
    const prev = group.tools.map((t) => ({ id: t.id, value: t.value }))
    setBusy(`group:${group.id}`); setNote(null)
    try {
      await op({ op: 'mail_tool_permission_set', group: group.id, value })
      await reloadV3(['mailPermissions'])
      showUndo({
        text: `${group.label}: ${VALUE_LABEL[value]}.`,
        undo: async () => {
          const before = new Set(prev.map((p) => p.value))
          if (before.size === 1) await op({ op: 'mail_tool_permission_set', group: group.id, value: [...before][0] })
          else for (const p of prev) if (p.value !== value) await op({ op: 'mail_tool_permission_set', tool: p.id, value: p.value })
          await reloadV3(['mailPermissions'])
        },
      })
    } catch (e) {
      setNote('That did not save. Try again when you can.')
      console.warn('haxjobs: Gmail group permission did not save', e)
    } finally { setBusy(null) }
  }

  if (!connector) {
    return (
      <>
        <style>{CSS_CONNECTORS}</style>
        <ConnectorList status={status} error={state.errors.mail} onOpen={() => setYouConnector('gmail')} connections={connections} onCheck={checkConnections} checking={checking} checkNote={checkNote} />
      </>
    )
  }

  return (
    <section className="plan-sec first conn-page conn-detail" aria-label="Gmail connector">
      <style>{CSS_CONNECTORS}</style>
      <button type="button" className="link conn-back" onClick={() => setYouConnector(null)}><Icon name="back" size={14} /> Connectors</button>
      <div className="conn-head">
        <Mark big />
        <div className="conn-head-main">
          <div className="conn-head-eyebrow">Connector</div>
          <h2>Gmail</h2>
          <p>By Google · Read replies, sort mail and tell you what needs you</p>
        </div>
        <StatusChip status={status} />
      </div>
      <div className="tabs conn-tabs" role="tablist" aria-label="Gmail connector">
        <button type="button" role="tab" aria-selected={tab === 'overview'} className={`tab${tab === 'overview' ? ' on' : ''}`} onClick={() => setTab('overview')}>Overview</button>
        <button type="button" role="tab" aria-selected={tab === 'permissions'} className={`tab${tab === 'permissions' ? ' on' : ''}`} onClick={() => setTab('permissions')}>Permissions</button>
      </div>
      {state.errors.mail && tab === 'overview' && !mail ? <p className="empty-line" role="alert">{state.errors.mail}</p> : null}
      {tab === 'overview' ? (
        <GmailOverview
          status={status} mail={mail} policy={policy} busy={busy} note={note}
          confirmOff={confirmOff} setConfirmOff={setConfirmOff} connect={connect} disconnect={disconnect}
        />
      ) : (
        <GmailPermissions policy={policy} error={state.errors.mailPermissions} busy={busy} note={note} setTool={setTool} setGroup={setGroup} />
      )}
    </section>
  )
}

export default YouConnectors
