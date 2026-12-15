// Plan 033 S1: You on real data. Applicant model, Person rules, Answer bank and Documents, plus Permissions (S5) and
// Settings. Every value comes from the reads: model, rules, bank, documents. Nothing is invented; a failed read says so.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, loadV3, setV3Theme, setRawTrail, reloadV3, setYouTab } from './store.js'
import { read, op } from '../live.js'
import { showUndo } from './undo.js'
import { tracksFrom } from './tracks.js'
import { iconForTrack } from './team.js'
import { bankRef, cleanLabel, modelRef, permissionRef, refAttrs, ruleRef, trackRef } from './ask.js'

const STATUS_LABEL = { user_reported: 'You told Hax', document_reported: 'From a document', derived: 'Hax worked it out', unresolved: 'Unresolved', unknown: 'Unknown' }
const USAGE_LABEL = { usable: 'Can go out', qualify_if_used: 'Qualify first', form_only: 'Form only', confirm_first: 'Confirm first', history_only: 'History only', unknown: 'Unknown' }
const USAGE_MEANING = {
  usable: 'May go in outgoing text and forms.',
  qualify_if_used: 'May go out only with its qualifier.',
  form_only: 'Form fields only. Never prose, CVs, letters or public text.',
  confirm_first: 'Wait for you before using it.',
  history_only: 'A record of what was true then. Never a current fact.',
  unknown: 'Not known.',
}
const BANK_GROUPS = [
  ['about', 'About you', 'Identity, contact, profile and photo'],
  ['eligibility', 'Eligibility and declarations', 'Right to work, declarations, consent'],
  ['diversity', 'Diversity and equality', 'Monitoring questions and how they are answered'],
  ['preferences', 'Availability and preferences', 'Start dates, shifts, pay and contract'],
  ['experience', 'Experience and written answers', 'Work history, education, drafts and long answers'],
  ['other', 'Everything else', 'Employer-specific, documents and source questions'],
]
const BANK_AUTO_SHORT = { agent_fills: 'Agent fills', agent_drafts: 'Agent drafts', owner_confirms: 'You confirm', owner_only: 'Only you' }
const TABS = [
  ['model', 'Applicant model'], ['rules', 'Person rules'], ['bank', 'Answer bank'], ['docs', 'Documents'],
  ['permissions', 'Permissions'], ['settings', 'Settings'],
]
const MODEL_GROUP_OF = { person: 0, preference: 1, experience: 2, education: 2, project: 2, achievement: 2, skill: 3, gap: 4, view: 5 }

function shortDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '')
  if (!m) return iso || ''
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00Z`)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })
}

export function YouPage() {
  const state = useV3()
  const data = state.data
  const tab = state.youTab || 'model'
  const setTab = setYouTab
  const [ruleQ, setRuleQ] = useState('')
  const [bankQ, setBankQ] = useState('')
  const [bankAuto, setBankAuto] = useState('all')
  const [openGroups, setOpenGroups] = useState(() => new Set())
  const [foundPath, setFoundPath] = useState(null)
  const [doc, setDoc] = useState(null)
  const [docState, setDocState] = useState(null)
  const pageRef = useRef(null)

  useEffect(() => { loadV3().catch(() => {}) }, [])

  const model = data.model
  const rules = data.rules
  const bank = data.bank
  const docs = data.documents
  const modal = useMemo(() => model?.meta ?? null, [model])

  const jumpToModel = (path) => {
    const type = String(path).split('/')[0].split('.')[0]
    const group = MODEL_GROUP_OF[type] ?? 0
    setTab('model')
    setOpenGroups((prev) => new Set(prev).add(group))
    setFoundPath(path)
  }
  useEffect(() => {
    if (!foundPath || tab !== 'model') return undefined
    const timer = setTimeout(() => {
      try {
        const rows = [...(pageRef.current?.querySelectorAll('[data-path]') ?? [])]
        const row = rows.find((r) => r.dataset.path === foundPath) || rows.find((r) => r.dataset.path.split('.')[0] === foundPath.split('.')[0])
        if (!row) return
        let el = row
        while (el && el !== pageRef.current) {
          if (el.tagName === 'DETAILS') el.open = true
          el = el.parentElement
        }
        const group = row.closest('.model-group')
        if (group && group.tagName === 'DETAILS') group.open = true
        row.scrollIntoView?.({ block: 'center', behavior: 'smooth' })
      } catch { /* the row is not drawn */ }
    }, 60)
    return () => clearTimeout(timer)
  }, [foundPath, tab, openGroups])

  const openDoc = async (name) => {
    setDoc(name)
    setDocState({ loading: true })
    try {
      const out = await read('cv', `&name=${encodeURIComponent(name)}`)
      setDocState({ loading: false, data: out })
    } catch (error) {
      setDocState({ loading: false, error: String(error?.message ?? error) })
    }
  }

  const name = state.person.fullName
  const initial = String(name).trim()[0]?.toUpperCase() || 'Y'
  const personError = state.errors.model || state.errors.rules || state.errors.bank || state.errors.documents

  return (
    <V3Frame title="You" sub="Your applicant model and settings" place="you">
      <div className="you-page" ref={pageRef}>
        <div className="you-head">
          <span className="you-avatar">{initial}</span>
          <div>
            <h2 className="you-name">{name}</h2>
            <p className="you-sub">Your applicant model, rules, answers and papers. Everything Hax and the track agents do comes from here.</p>
          </div>
        </div>
        <div className="tabs you-tabs" role="tablist" aria-label="You">
          {TABS.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        {personError ? <p className="empty-line" role="alert">{personError}</p> : null}
        {!state.loaded && state.loading ? <p className="empty-line">Opening your record…</p> : null}

        {tab === 'model' ? (
          !model ? <p className="empty-line">{state.loading ? 'Opening your record…' : state.errors.model || 'Your applicant model could not be read.'}</p> : (
            <>
              <YouModel model={model} bank={bank} meta={modal} openGroups={openGroups}
                toggleGroup={(i) => setOpenGroups((prev) => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next })}
                onBankPath={(path) => { setBankQ(path); setBankAuto('all'); setTab('bank') }} onModelPath={jumpToModel} foundPath={foundPath} />
              <YouTracks />
            </>
          )
        ) : null}
        {tab === 'rules' ? (
          !rules ? <p className="empty-line">{state.loading ? 'Reading the rules…' : state.errors.rules || 'The person rules could not be read.'}</p> : (
            <YouRules rules={rules} q={ruleQ} setQ={setRuleQ} />
          )
        ) : null}
        {tab === 'bank' ? (
          !bank ? <p className="empty-line">{state.loading ? 'Reading the answer bank…' : state.errors.bank || 'The answer bank could not be read.'}</p> : (
            <YouBank bank={bank} q={bankQ} setQ={setBankQ} auto={bankAuto} setAuto={setBankAuto} onModelPath={jumpToModel} onRules={() => setTab('rules')} />
          )
        ) : null}
        {tab === 'docs' ? <YouDocs data={docs} error={state.errors.documents} onOpen={openDoc} /> : null}
        {tab === 'permissions' ? <YouPermissions /> : null}
        {tab === 'settings' ? <YouSettings theme={state.theme} /> : null}
      </div>
      {doc ? <DocSheet name={doc} state={docState} onClose={() => { setDoc(null); setDocState(null) }} /> : null}
    </V3Frame>
  )
}

/* ---------- Applicant model ---------- */

function StatusBadge({ status }) { return <span className={`badge st-${status}`}>{STATUS_LABEL[status] || status}</span> }
function UsageBadge({ usage }) { return <span className={`badge use-${usage}`}>{USAGE_LABEL[usage] || usage}</span> }

function bankReaders(bank, path) {
  const obj = String(path).split('.')[0]
  return (bank?.entries ?? []).filter((e) => (e.answer_from ?? []).some((p) => p === path || (!String(path).includes('.') && String(p).split('.')[0] === obj))).length
}

function ModelField({ f, readers, onBankPath }) {
  const statusGuess = ['derived', 'unresolved', 'unknown'].includes(f.status)
  return (
    <details className="field" data-path={f.path} {...refAttrs(modelRef(f.path), `You · Model: ${f.label}`)}>
      <summary>
        <span className="field-main"><b>{f.label}</b><span>{f.value}</span></span>
        <span className="field-badges">{statusGuess ? <StatusBadge status={f.status} /> : null}<UsageBadge usage={f.usage} /></span>
      </summary>
      <div className="field-more">
        <code className="field-path">{f.path}</code>
        <dl>
          <div><dt>Source</dt><dd>{f.source}</dd></div>
          <div><dt>Status</dt><dd>{STATUS_LABEL[f.status] || f.status}</dd></div>
          <div><dt>Usage</dt><dd>{USAGE_LABEL[f.usage] || f.usage}: {USAGE_MEANING[f.usage] || ''}{f.modelUsage ? ` The model's own label is ${USAGE_LABEL[f.modelUsage] || f.modelUsage}; Hax follows the stricter limit in ${f.limitedBy}.` : ''}</dd></div>
          {f.note ? <div><dt>Why</dt><dd>{f.note}</dd></div> : null}
          {readers ? <div><dt>Forms</dt><dd>{readers} answer-bank question{readers === 1 ? '' : 's'} read this. <button className="link" type="button" onClick={() => onBankPath(f.path)}>See them</button></dd></div> : null}
        </dl>
      </div>
    </details>
  )
}

function ModelAcc({ title, summary, count, open, onToggle, children, groupIndex }) {
  return (
    <details className="acc model-group" open={open} onToggle={(e) => { if (e.currentTarget.open !== open) onToggle?.(groupIndex, e.currentTarget.open) }}>
      <summary><span className="acc-main"><b>{title}</b><span>{summary}</span></span><span className="acc-side">{String(count)}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
      <div className="acc-body">{children}</div>
    </details>
  )
}

function YouModel({ model: M, bank, meta, openGroups, toggleGroup, onBankPath, onModelPath, foundPath }) {
  const read = (f) => bankReaders(bank, f.path)
  const roles = M.experience.roles.map((r) => (
    <div className={`ev-row${foundPath === `experience/${r.id}` ? ' is-found' : ''}`} data-path={`experience/${r.id}`} key={r.id} {...refAttrs(modelRef(`experience/${r.id}`), `You · Model: ${cleanLabel(r.title || r.id, 90)}`)}>
      <div className="ev-main">
        <b>{r.title}{r.lead ? <> <span className="lead-tag">Lead evidence</span></> : null}{r.usage !== 'usable' ? <> <UsageBadge usage={r.usage} /></> : null}</b>
        <span>{[r.employer, r.span, r.place].filter(Boolean).join(' · ')}</span>
        {r.summary ? <p>{r.summary}</p> : null}
        {r.note ? <p className="ev-note">{r.note}</p> : null}
      </div>
      <span className="ev-src">{r.source}</span>
    </div>
  ))
  const edu = M.experience.education.map((e) => (
    <div className="ev-row" data-path={`education/${e.id}`} key={e.id} {...refAttrs(modelRef(`education/${e.id}`), `You · Model: ${cleanLabel(e.qualification || e.id, 90)}`)}>
      <div className="ev-main"><b>{e.qualification}</b><span>{[e.institution, e.span, e.place].filter(Boolean).join(' · ')}</span><p className="ev-note">{e.note}</p></div>
      <span className="ev-src">{e.source}</span>
    </div>
  ))
  const projects = M.experience.projects.map((p) => (
    <div className="ev-row" data-path={`project/${p.id}`} key={p.id} {...refAttrs(modelRef(`project/${p.id}`), `You · Model: ${cleanLabel(p.name || p.id, 90)}`)}>
      <div className="ev-main"><b>{p.name}</b>{p.purpose ? <p>{p.purpose}</p> : null}{p.outcome ? <p className="ev-note">{p.outcome}</p> : null}</div>
      <span className="ev-src">{p.source}</span>
    </div>
  ))
  const achs = M.experience.achievements.map((a, i) => <div className="ach-row" key={`${a.ofId}-${i}`}><b>{a.title}</b><span>{a.of}</span></div>)
  const skills = M.skills.groups.map((g) => (
    <div className="skill-group" key={g.kind}><b>{g.label} <span>{g.names.length}</span></b><div className="chips">{g.names.map((n) => <span className="chip" key={n}>{n}</span>)}</div></div>
  ))
  const gaps = M.gaps.groups.map((g) => (
    <div className="gap-sec" key={g.kind}>
      <h5>{g.label} <span>{g.items.length}</span></h5>
      {g.items.map((it) => <div className="gap-item" data-path={it.id} key={it.id} {...refAttrs(modelRef(it.id), `You · Model: ${cleanLabel(it.what || it.id, 90)}`)}><b>{it.what}</b>{it.themes.length ? <span className="gap-themes">{it.themes.map((t) => <span className="chip" key={t}>{t}</span>)}</span> : null}</div>)}
    </div>
  ))
  const views = M.views.items.map((v) => (
    <details className="subacc" data-path={`view/${v.id}`} key={v.id} {...refAttrs(modelRef(`view/${v.id}`), `You · Model: ${cleanLabel(v.topic || v.id, 90)}`)}>
      <summary><b>{v.topic}</b><span className="subacc-side">{v.source}</span><Icon name="chev" size={14} /></summary>
      <div className="subacc-body"><p>{v.words}</p></div>
    </details>
  ))
  const changes = M.changes.items.map((c, i) => (
    <div className="change-row" key={`${c.on}-${c.path}-${c.field}-${i}`}>
      <time>{c.on}</time>
      <div><b>{c.field.replace(/_/g, ' ')}</b><span className="change-path">{c.path}</span><p>{c.why || ''}</p><span className="change-was">{c.was} <em>to</em> {c.now}</span></div>
    </div>
  ))
  const asOf = String(M.meta.asOf || '').split(' ').slice(0, 2).join(' ')
  const open = (i) => openGroups.has(i)
  return (
    <>
      <div className="model-head">
        <div><h3>Your applicant model</h3><p>{M.person.summary}</p></div>
        <span className="model-updated">Revision {M.meta.revision} · as of {asOf}</span>
      </div>
      <p className="model-from"><Icon name="check" size={12} /> {M.meta.objects} records, {M.meta.facts} facts from {M.meta.sources} sources. Hax and the track agents read this before they act; you can correct anything.</p>
      <details className="legend"><summary>What the labels mean <Icon name="chev" size={14} /></summary><div className="legend-body"><div><b>Can go out</b><span>{USAGE_MEANING.usable}</span></div><div><b>Qualify first</b><span>{USAGE_MEANING.qualify_if_used}</span></div><div><b>Form only</b><span>{USAGE_MEANING.form_only}</span></div><div><b>Confirm first</b><span>{USAGE_MEANING.confirm_first}</span></div><div><b>History only</b><span>{USAGE_MEANING.history_only}</span></div><p>Tapping a fact opens its path, source, status and why it is limited.</p></div></details>
      <section className="model-sec" aria-label="Model detail">
        <div className="sec-head"><h2 className="h2">The model</h2><span className="sec-note">open a group for detail; closed by default</span></div>
        <ModelAcc groupIndex={0} title="Who you are" summary={M.person.summary} count={M.person.fields.length} open={open(0)} onToggle={toggleGroup}>
          {M.person.fields.map((f) => <ModelField key={f.path} f={f} readers={read(f)} onBankPath={onBankPath} />)}
        </ModelAcc>
        <ModelAcc groupIndex={1} title="What you want" summary={M.wants.summary} count={M.wants.fields.length} open={open(1)} onToggle={toggleGroup}>
          {M.wants.fields.map((f) => <ModelField key={f.path} f={f} readers={read(f)} onBankPath={onBankPath} />)}
        </ModelAcc>
        <ModelAcc groupIndex={2} title="Experience and evidence" summary={M.experience.summary} count={M.experience.roles.length} open={open(2)} onToggle={toggleGroup}>
          <div className="sub-head">Work history</div>
          {roles}
          <details className="subacc" open={Boolean(foundPath && foundPath.startsWith('education/'))}><summary><b>Education</b><span className="subacc-side">{M.experience.education.length}</span><Icon name="chev" size={14} /></summary><div className="subacc-body">{edu}</div></details>
          <details className="subacc" open={Boolean(foundPath && foundPath.startsWith('project/'))}><summary><b>Projects</b><span className="subacc-side">{M.experience.projects.length}</span><Icon name="chev" size={14} /></summary><div className="subacc-body">{projects}</div></details>
          <details className="subacc" open={Boolean(foundPath && foundPath.startsWith('achievement/'))}><summary><b>Achievements</b><span className="subacc-side">{M.experience.achievements.length}</span><Icon name="chev" size={14} /></summary><div className="subacc-body">{achs}</div></details>
        </ModelAcc>
        <ModelAcc groupIndex={3} title="Skills" summary={M.skills.summary} count={M.skills.groups.reduce((n, g) => n + g.names.length, 0)} open={open(3)} onToggle={toggleGroup}>{skills}</ModelAcc>
        <ModelAcc groupIndex={4} title="Gaps to close" summary={M.gaps.summary} count={M.gaps.total} open={open(4)} onToggle={toggleGroup}>{gaps}</ModelAcc>
        <ModelAcc groupIndex={5} title="How you work" summary={M.views.summary} count={M.views.items.length} open={open(5)} onToggle={toggleGroup}>{views}</ModelAcc>
        <ModelAcc groupIndex={6} title="Recently changed" summary={M.changes.summary} count={M.changes.items.length} open={open(6)} onToggle={toggleGroup}>{changes}</ModelAcc>
      </section>
      <p className="model-note"><Icon name="eye" size={14} /> To change anything here, tell Hax or select a line and say that's not right. Every run reads this model before it acts.</p>
    </>
  )
}

/* ---------- Person rules ---------- */

function ruleWords(said) {
  if (!said || !/:/.test(said)) return []
  return String(said).split(/;\s*(?=\d{4}-\d{2}-\d{2})/).map((part) => {
    const m = /^(\d{4}-\d{2}-\d{2})(?:,[^:]*)?:\s*(.*)$/s.exec(part.trim())
    const words = (m ? m[2] : part).trim().replace(/^["'\u201c]|["'\u201d]$/g, '')
    return { when: m ? shortDay(m[1]) : '', words }
  }).filter((q) => q.words)
}

function RuleRow({ it }) {
  const words = ruleWords(it.said)
  return (
    <details className="rule" {...refAttrs(ruleRef(it.n), `You · Person rule ${it.n}: ${cleanLabel(it.title, 90)}`)}>
      <summary><span className="rule-title"><b><span className="rulenum">{it.n}</span>{it.title}</b><span>{it.date ? `You decided, ${it.date}` : 'You decided'}</span></span><Icon name="chev" size={14} /></summary>
      <div className="rule-body">
        <p>{it.text}</p>
        {words.length ? (
          <details className="rule-words"><summary>In your words <span className="n">{words.length}</span><Icon name="chev" size={14} /></summary>
            <ul>{words.map((q, i) => <li key={i}>{q.when ? <time>{q.when}</time> : null}<q>{q.words}</q></li>)}</ul>
          </details>
        ) : null}
      </div>
    </details>
  )
}

function YouRules({ rules: R, q, setQ }) {
  const needle = q.trim().toLowerCase()
  const total = R.sections.reduce((n, s) => n + s.items.length, 0)
  const head = (
    <>
      <div className="model-head"><div><h3>Person rules</h3><p>What is true of you, what you have already decided, and how you sound. Hax reads these before acting, so it does not ask again.</p></div><span className="model-updated">{R.sections.length} sections · read first</span></div>
      <p className="model-from"><Icon name="check" size={12} /> From your person pack: standing decisions, right to work, voice and what may be named in public.</p>
    </>
  )
  const search = (
    <div className="rules-bar">
      <div className="rules-search">
        <input className="search" placeholder="Search rules" aria-label="Search person rules" value={q} onChange={(e) => setQ(e.target.value)} />
        {q ? <button className="iconbtn" type="button" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={14} /></button> : null}
      </div>
    </div>
  )
  if (needle) {
    const hits = []
    R.sections.forEach((sec) => sec.items.forEach((it, i) => {
      const title = typeof it === 'object' ? it.title : sec.title
      const text = typeof it === 'object' ? it.text : it
      const hay = `${sec.title} ${title} ${text}`.toLowerCase()
      const rid = typeof it === 'object' && it.n != null ? String(it.n) : `${sec.id}:${i + 1}`
      if (hay.includes(needle) || (it.said || '').toLowerCase().includes(needle)) hits.push({ sec: sec.title, title, text, n: it.n, rid, date: it.date || '' })
    }))
    return (
      <>
        {head}{search}
        {hits.length ? (
          <div className="rule-results">
            {hits.slice(0, 40).map((h, i) => (
              <details className="rule" key={i} {...refAttrs(ruleRef(h.rid), `You · Person rule ${h.n ?? h.sec}: ${cleanLabel(h.title, 90)}`)}>
                <summary><span className="rule-title"><b>{h.n ? <span className="rulenum">{h.n}</span> : null}{h.title}</b><span>{h.sec}{h.date ? ` · ${h.date}` : ''}</span></span><Icon name="chev" size={14} /></summary>
                <div className="rule-body">{h.text}</div>
              </details>
            ))}
          </div>
        ) : <p className="empty-line">No rule says that.</p>}
        {hits.length > 40 ? <p className="model-note">Showing 40 of {hits.length}. Narrow the search.</p> : null}
      </>
    )
  }
  return (
    <>
      {head}{search}
      {R.sections.map((sec) => (
        <details className="acc rule-group" key={sec.id}>
          <summary><span className="acc-main"><b>{sec.title}</b><span>{sec.summary}</span></span><span className="acc-side">{sec.count}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
          <div className="acc-body">
            {sec.id === 'standing' ? sec.items.map((it) => <RuleRow key={it.n} it={it} />) : sec.items.map((it, i) => <div className="rule-plain" key={i} {...refAttrs(ruleRef(`${sec.id}:${i + 1}`), `You · Person rule: ${cleanLabel(sec.title, 90)}`)}>{it}</div>)}
          </div>
        </details>
      ))}
      <p className="model-note"><Icon name="eye" size={14} /> These live in your person pack. Hax follows them until you change them, and asks when one needs revisiting.</p>
    </>
  )
}

/* ---------- Answer bank ---------- */

function BankEntry({ e, onModelPath, onRules }) {
  const w = e.wordings?.[0] || e.question || String(e.id).replace('question/', '').replace(/-/g, ' ')
  return (
    <details className="bank-entry" {...refAttrs(bankRef(e.id), `You · Answer bank: ${cleanLabel(w, 90)}`)}>
      <summary>
        <span className="bank-q"><b>{w}</b><span>{String(e.category).replace(/_/g, ' ')} · {String(e.type || '').replace(/_/g, ' ')}</span></span>
        <span className={`aut aut-${e.autonomy}`}>{BANK_AUTO_SHORT[e.autonomy] || e.autonomy}</span>
        <Icon name="chev" size={14} />
      </summary>
      <div className="bank-more">
        {e.wordings.length > 1 ? <div className="bank-wordings"><b>Asked as</b>{e.wordings.map((x, i) => <span key={i}>“{x}”</span>)}</div> : null}
        <dl>
          <div>
            <dt>Answer from</dt>
            <dd>
              {e.answer_from.map((p) => <button key={p} className="pathlink" type="button" onClick={() => onModelPath(p)} title="Show this in your applicant model">{p}</button>)}
              {e.fromRule ? <>{e.answer_from.length ? ' and ' : ''}a standing rule, not a fact about you (<button className="link" type="button" onClick={onRules}>Person rules</button>)</> : null}
              {!e.answer_from.length && !e.fromRule ? 'Not mapped yet' : null}
            </dd>
          </div>
          {e.render ? <div><dt>How</dt><dd>{e.render}</dd></div> : null}
          {e.rule ? <div><dt>Rule</dt><dd>{e.rule}</dd></div> : null}
          {e.notes ? <div><dt>Note</dt><dd>{e.notes}</dd></div> : null}
          <div><dt>Seen</dt><dd>{e.seen ? `On ${e.seen} application${e.seen === 1 ? '' : 's'}` : 'Not seen on an application yet'}</dd></div>
        </dl>
      </div>
    </details>
  )
}

function YouBank({ bank: B, q, setQ, auto, setAuto, onModelPath, onRules }) {
  const needle = q.trim().toLowerCase()
  const filtered = B.entries.filter((e) => (auto === 'all' || e.autonomy === auto) && (!needle || [e.id, e.category, ...(e.wordings ?? []), e.render, e.notes, ...(e.answer_from ?? [])].join(' ').toLowerCase().includes(needle)))
  const counts = { all: B.entries.length }
  Object.keys(BANK_AUTO_SHORT).forEach((k) => { counts[k] = B.entries.filter((e) => e.autonomy === k).length })
  const filters = [['all', 'All'], ['agent_fills', 'Agent fills'], ['agent_drafts', 'Agent drafts'], ['owner_confirms', 'You confirm'], ['owner_only', 'Only you']]
  const active = Boolean(needle || auto !== 'all')
  const groups = BANK_GROUPS.map(([id, title, sub]) => {
    const list = filtered.filter((e) => e.group === id)
    if (!list.length) return null
    return (
      <details className="acc bank-group" key={id} open={active ? true : undefined}>
        <summary><span className="acc-main"><b>{title}</b><span>{sub}</span></span><span className="acc-side">{list.length}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
        <div className="acc-body">{list.map((e) => <BankEntry key={e.id} e={e} onModelPath={onModelPath} onRules={onRules} />)}</div>
      </details>
    )
  })
  const asOf = String(B.asOf || '').split(' ').slice(0, 2).join(' ')
  return (
    <>
      <div className="model-head">
        <div><h3>Answer bank</h3><p>How forms ask, and where the answer comes from. The bank holds no facts about you; it points at your applicant model.</p></div>
        <span className="model-updated">Revision {B.revision} · as of {asOf}</span>
      </div>
      <p className="model-from"><Icon name="check" size={12} /> {B.total} questions across {new Set(B.entries.map((e) => e.category)).size} categories, met on real applications. It grows with each one, so you are asked less.</p>
      <div className="bank-controls">
        <div className="bank-filters" role="group" aria-label="Filter by who answers">
          {filters.map(([k, l]) => <button key={k} className={`fpill${auto === k ? ' on' : ''}`} type="button" onClick={() => setAuto(k)} aria-pressed={auto === k}>{l} <b>{counts[k] || 0}</b></button>)}
        </div>
        <div className="rules-search">
          <input className="search" placeholder="Search questions" aria-label="Search answer bank" value={q} onChange={(e) => setQ(e.target.value)} />
          {q ? <button className="iconbtn" type="button" onClick={() => setQ('')} aria-label="Clear search"><Icon name="x" size={14} /></button> : null}
        </div>
      </div>
      <details className="legend"><summary>What the four levels mean <Icon name="chev" size={14} /></summary><div className="legend-body">{Object.entries(B.autonomy).map(([k, v]) => <div key={k}><b>{BANK_AUTO_SHORT[k] || k} <span>{counts[k] || 0}</span></b><span>{v}</span></div>)}</div></details>
      {active ? <p className="bank-count">Showing {filtered.length} of {B.total} questions.</p> : null}
      {groups.some(Boolean) ? groups : <p className="empty-line">No question matches that.</p>}
      <details className="acc">
        <summary><span className="acc-main"><b>Platform quirks</b><span>How sites behave when a form is filled</span></span><span className="acc-side">{B.platformNotes.length}</span><span className="acc-chev"><Icon name="chev" size={14} /></span></summary>
        <div className="acc-body">{B.platformNotes.map((p) => <div className="plat" key={p.platform}><b>{String(p.platform).replace(/_/g, ' ')}</b>{p.notes.map((n, i) => <p key={i}>{n}</p>)}</div>)}</div>
      </details>
      <p className="model-note"><Icon name="eye" size={14} /> Open a question for its wordings, the fact it reads, how Hax answers and how often it has come up. Tap a model path to see that fact in your applicant model.</p>
    </>
  )
}

/* ---------- Documents, permissions, settings ---------- */

function YouDocs({ data, error, onOpen }) {
  const items = data?.items ?? []
  return (
    <>
      <p className="tab-note"><Icon name="file" size={14} /> All in your folder. Your track agents draft these from your applicant model; nothing is sent from here.</p>
      {error ? <p className="empty-line" role="alert">{error}</p> : null}
      {!data && !error ? <p className="empty-line">Reading your documents…</p> : null}
      {items.length ? (
        <div className="doclist">
          {items.map((d) => (
            <div className="docrow" key={d.name}>
              <span className="docrow-ic"><Icon name="file" size={14} /></span>
              <span className="docrow-main"><b>{d.label}</b><span>{`campaign/cv/${d.name}.md`}</span></span>
              <span className="docrow-meta"><span className="kind">{d.pdf ? 'PDF and text' : 'Base CV'}</span></span>
              <button className="btn small ghost" type="button" onClick={() => onOpen(d.name)}>Open</button>
            </div>
          ))}
        </div>
      ) : (!error && data ? <p className="empty-line">No documents in your folder yet.</p> : null)}
    </>
  )
}

function DocSheet({ name, state, onClose }) {
  const d = state?.data
  const markdown = String(d?.markdown || '').replace(/<!--[\s\S]*?-->/g, '').trim()
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <aside className="doc-sheet anim" role="dialog" aria-modal="true" aria-label={d?.label || name}>
        <div className="doc-head">
          <div className="doc-head-main">
            <span className="doc-head-ic"><Icon name="file" size={14} /></span>
            <div><h2>{d?.label || name}</h2><p>{`campaign/cv/${name}.md`}{d?.pdf ? ' · Base CV · PDF' : ' · Base CV'}</p></div>
          </div>
          <div className="doc-actions">
            {d?.pdfUrl ? <a className="btn ghost small" href={d.pdfUrl} target="_blank" rel="noreferrer"><Icon name="external" size={12} /> Open PDF</a> : null}
            <button className="iconbtn" type="button" onClick={onClose} aria-label="Close document"><Icon name="close" size={14} /></button>
          </div>
        </div>
        <div className="doc-body">
          {state?.loading ? <p className="empty-line">Opening…</p> : state?.error ? <p className="empty-line" role="alert">{state.error}</p> : <div className="doc-paper"><pre className="doc-md">{markdown}</pre></div>}
        </div>
        <div className="doc-foot"><span><Icon name="lock" size={12} /> From your folder. Nothing is sent from here.</span></div>
      </aside>
    </div>
  )
}

function YouTracks() {
  const state = useV3()
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(null)
  const tr = useMemo(() => tracksFrom(state.data.tracks), [state.data.tracks])
  const run = async (key, body, undoBody, text) => {
    if (busy) return
    setBusy(key); setNote(null)
    try {
      await op(body)
      await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin'])
      if (undoBody) showUndo({ text, undo: async () => { await op(undoBody); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin']) } })
    } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: track action failed', e) } finally { setBusy(null) }
  }
  const row = (t, kind) => {
    const status = kind === 'active' ? `${t.aim}${t.why ? ` · ${t.why}` : ''}` : kind === 'removed' ? `Removed${t.removed_on ? ` ${t.removed_on}` : ''}` : kind === 'proposed' ? `Proposed${t.proposed_on ? ` ${t.proposed_on}` : ''} · ${t.aim}` : `Declined${t.declined_on ? ` ${t.declined_on}` : ''} · ${t.aim}`
    const branch = Array.isArray(t.branches) && t.branches.length ? ` · ${t.branches.join(', ')}` : ''
    return (
      <div key={`${kind}-${t.id}`} className={`track-row is-${kind}`} {...refAttrs(trackRef(t.id), `You · Track: ${cleanLabel(t.name || t.id, 90)}`)}>
        <span className="track-ic" aria-hidden="true"><Icon name={iconForTrack(t.id, t.name)} size={16} /></span>
        <span className="track-main"><b>{t.name}</b><span>{status}{branch}</span></span>
        <span className="track-acts">
          {kind === 'proposed' ? (
            <>
              <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => run(`agree:${t.id}`, { op: 'track_agree', id: t.id }, { op: 'track_remove', id: t.id }, 'Track added.')}>{busy === `agree:${t.id}` ? 'Adding…' : 'Agree'}</button>
              <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`decline:${t.id}`, { op: 'track_decline', id: t.id }, { op: 'track_reopen', id: t.id }, 'Not now.')}>Not now</button>
            </>
          ) : null}
          {kind === 'active' ? <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`remove:${t.id}`, { op: 'track_remove', id: t.id }, { op: 'track_reopen', id: t.id }, 'Track removed.')}>{busy === `remove:${t.id}` ? 'Removing…' : 'Remove'}</button> : null}
          {kind === 'removed' ? <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`reopen:${t.id}`, { op: 'track_reopen', id: t.id }, { op: 'track_remove', id: t.id }, 'Track brought back.')}>Bring it back</button> : null}
          {kind === 'declined' ? <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => run(`reopen:${t.id}`, { op: 'track_reopen', id: t.id }, { op: 'track_decline', id: t.id }, 'Reopened.')}>Reopen</button> : null}
        </span>
      </div>
    )
  }
  const all = tr.active.map((t) => [t, 'active']).concat(tr.proposed.map((t) => [t, 'proposed']), tr.removed.map((t) => [t, 'removed']), tr.declined.map((t) => [t, 'declined']))
  return (
    <section className="plan-sec" aria-label="Tracks">
      <div className="sec-head"><h2 className="h2">Tracks</h2><span className="sec-note">{tr.active.length} active{tr.proposed.length ? ` · ${tr.proposed.length} proposed` : ''}{tr.removed.length ? ` · ${tr.removed.length} removed` : ''}</span></div>
      <p className="tab-note"><span>A track is a line of work you are going for, and each active track has one track agent. Hax proposes; a proposed track starts nothing until you agree. Removing a track stops its agent and keeps it for Bring it back.</span></p>
      {note ? <p className="fy-note" role="alert">{note}</p> : null}
      {state.errors.tracks ? <p className="empty-line" role="alert">{state.errors.tracks}</p> : null}
      {all.length ? <div className="track-list">{all.map(([t, kind]) => row(t, kind))}</div> : (
        <p className="empty-line">{state.data.tracks ? 'No tracks yet. When Hax proposes one from your applicant model, it waits here for your yes.' : 'Reading your tracks…'}</p>
      )}
    </section>
  )
}

function YouPermissions() {
  const state = useV3()
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(null)
  const data = state.data.permissions
  const set = async (row, value) => {
    if (busy || row.locked || row.value === value) return
    const prev = row.value
    setBusy(row.id); setNote(null)
    try {
      await op({ op: 'permission_set', id: row.id, value })
      await reloadV3(['permissions'])
      showUndo({ text: 'Permission saved.', undo: async () => { await op({ op: 'permission_set', id: row.id, value: prev }); await reloadV3(['permissions']) } })
    } catch (e) { setNote('That did not save. Try again when you can.'); console.warn('haxjobs: permission did not save', e) } finally { setBusy(null) }
  }
  return (
    <section className="plan-sec first" aria-label="What Hax may do">
      <div className="sec-head"><h2 className="h2">What Hax may do</h2><span className="sec-note">This rule never moves: send an application only when you name it.</span></div>
      <p className="tab-note"><span>Eight plain rules. Each maps to a lever in your safety policy; the send rule stays locked to <b>Only when I name it</b>. Anything that leaves still asks unless your rules say otherwise.</span></p>
      {note ? <p className="fy-note" role="alert">{note}</p> : null}
      {state.errors.permissions ? <p className="empty-line" role="alert">{state.errors.permissions}</p> : null}
      {!data ? <p className="empty-line">{state.loading ? 'Reading your permissions…' : 'Your permissions could not be read.'}</p> : (
        <div className="perm-list">
          {data.rows.map((row) => (
            <div className="permrow" key={row.id} {...refAttrs(permissionRef(row.id), `You · Permission: ${cleanLabel(row.label, 90)}`)}>
              <div className="perm-main"><b>{row.label}</b><span>{row.say}</span></div>
              {row.locked ? <span className="seg locked" aria-label={`Fixed rule: ${row.options[0]?.label || 'Only when I name it'}`}><Icon name="lock" size={11} /><span>{row.options[0]?.label || 'Only when I name it'}</span></span> : (
                <div className="seg" role="group" aria-label={row.label}>
                  {row.options.map((o) => (
                    <button key={o.key} type="button" className={row.value === o.key ? 'on' : ''} aria-pressed={row.value === o.key} disabled={Boolean(busy)} onClick={() => set(row, o.key)}>{o.label}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="team-note"><Icon name="shield" size={13} /><span>The rows are stored in your permissions file and map to the levers in <code>harness/dsh/hj-policy/policy.json</code>. Hax and every track agent are told these rows before they act, and the send rule is locked in the app; the full tool guard waits for that policy to be mounted at the public release.</span></p>
    </section>
  )
}

function YouSettings({ theme }) {
  const state = useV3()
  const raw = state.rawTrail === true
  return (
    <section className="plan-sec first" aria-label="Look, motion and the raw trail">
      <div className="toggle-row">
        <div className="perm-main"><b>Dark theme</b><span>On by default. Turn it off for a light page.</span></div>
        <button className={`switch${theme === 'dark' ? ' on' : ''}`} type="button" role="switch" aria-checked={theme === 'dark'} onClick={() => setV3Theme(theme === 'dark' ? 'light' : 'dark')} aria-label="Dark theme"><i /></button>
      </div>
      <div className="toggle-row">
        <div className="perm-main"><b>Raw event trail</b><span>Off by default. Shows each session's own log, before HaxJobs shaped it, under Under the desk. It is a power view for you only.</span></div>
        <button className={`switch${raw ? ' on' : ''}`} type="button" role="switch" aria-checked={raw} onClick={() => setRawTrail(!raw)} aria-label="Raw event trail"><i /></button>
      </div>
      <p className="team-note"><Icon name="eye" size={14} /> HaxJobs v3, Plan 033. Your applicant model, person rules and answer bank come from your own folder and show as saved.</p>
    </section>
  )
}

export default YouPage
