import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { roles, lines as allLines } from '../data.js'
import { lists } from './threads.js'
import { read } from '../live.js'
import { Markdown } from '../markdown.jsx'

const fmtDay = (d) => {
  if (!d || Number.isNaN(Date.parse(d))) return ''
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

const postingOf = (detail) => {
  const paper = (detail?.papers ?? []).find((p) => p.name === 'posting.md')
  const text = paper?.text ?? ''
  const field = (name) => (text.match(new RegExp(`^${name}:\\s*(.+)$`, 'mi')) ?? [])[1]?.trim() ?? ''
  const raw = text.split(/\n---\n/).slice(1).join('\n---\n').trim()
  const body = raw.split('\n').filter((line) => !/^(Title|Location|Employer|Employment type|Posted|Closes|Job Title|Rate of Pay|Position Type|Hours|Shift|Contract|Salary|Workplace|Fetched|Source):/i.test(line.trim())).join('\n').trim()
  const pay = (text.match(/^(?:Rate of Pay|Salary|Pay|Compensation):[^\n]{0,100}/mi) ?? [])[0]?.replace(/^[^:]+:\s*/, '') ?? ''
  return { text, body, location: field('Location'), workplace: field('Workplace'), employment: field('Employment type'), fetched: field('Fetched'), source: field('Source'), pay }
}

/** All roles, classified by the lines in the applicant model, with the advert beside the list. */
export function RolesPage() {
  const { tab } = useParams()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(false)
  const [paper, setPaper] = useState(null)

  const live = allLines.filter((l) => l.roles.length)
  const tabs = [
    { id: 'all', name: 'All roles', n: roles.length },
    ...live.map((l) => ({ id: l.id, name: l.name, n: l.roles.length })),
    { id: 'saved', name: 'Saved', n: lists.saved.rows.length, shelf: true },
    { id: 'bin', name: 'Bin', n: lists.bin.rows.length, shelf: true },
  ]
  const current = tab && tabs.some((t) => t.id === tab) ? tab : 'all'
  const line = live.find((l) => l.id === current)
  const source = current === 'saved' || current === 'bin'
    ? (lists[current]?.rows ?? []).map((r) => ({ app_id: r.id, company: r.title, role: r.sub, first_seen_at: r.date }))
    : current === 'all' ? roles : (line?.roles ?? [])

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return source
      .filter((r) => !needle || `${r.company ?? ''} ${r.role ?? ''}`.toLowerCase().includes(needle))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? '')))
  }, [source, q])

  useEffect(() => {
    const first = rows[0]?.app_id ?? null
    if (!first) { setSelected(null); return }
    if (!rows.some((r) => r.app_id === selected)) setSelected(first)
  }, [rows, selected])

  useEffect(() => {
    if (!selected) { setDetail(null); return undefined }
    let live = true
    setLoading(true)
    read('role', `&app=${encodeURIComponent(selected)}`).then((d) => { if (live) setDetail(d) }).catch(() => { if (live) setDetail(null) }).finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [selected])

  const pick = rows.find((r) => r.app_id === selected) ?? null
  const posting = postingOf(detail)
  const roleLine = allLines.find((l) => l.id === (pick?.profile ?? detail?.profile))

  return (
    <div className="hx-list hx-roles">
      <div className="hx-list-head"><h1>Roles</h1><span className="hx-side-count">{rows.length}</span><span className="grow" /><input className="hx-you-search" placeholder="Search roles" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: 0, width: 240 }} /></div>
      <div className="hx-tabs hx-roles-tabs" role="tablist">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={current === t.id} className={`hx-tab ${current === t.id ? 'on' : ''} ${t.shelf ? 'shelf' : ''}`} onClick={() => { setQ(''); nav(`/roles/${t.id}`) }}>
            {current === t.id && <motion.span layoutId="roletab" className="hx-tab-pill" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
            <span style={{ position: 'relative' }}>{t.name} <span className="hx-side-count">{t.n}</span></span>
          </button>
        ))}
      </div>

      <div className="hx-roles-split">
        <div className="hx-roles-list">
          {!rows.length && <p className="muted" style={{ padding: '18px 10px' }}>{q ? 'Nothing matches.' : 'Nothing here yet. Hax keeps looking.'}</p>}
          {rows.map((r, i) => (
            <motion.button key={r.app_id} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.012 }} className={`hx-role-row ${r.app_id === selected ? 'on' : ''}`} onClick={() => setSelected(r.app_id)}>
              <span className="hx-tile">{String(r.company ?? '?')[0]}</span>
              <span className="hx-role-main"><span className="hx-role-company ellipsis">{r.company}</span><span className="hx-role-title ellipsis">{r.role}</span></span>
              <span className="hx-role-side"><span className="hx-role-score">{r.score ?? ''}</span><span className="hx-role-date">{fmtDay(r.first_seen_at)}</span></span>
            </motion.button>
          ))}
        </div>

        <aside className="hx-role-detail">
          {!pick ? <div className="hx-role-empty">Pick a role to see the advert and where it stands.</div> : (
            <AnimatePresence mode="wait">
              <motion.div key={pick.app_id} initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
                <div className="hx-role-head">
                  <div className="hx-role-kicker">{roleLine?.name ?? 'Role'}</div>
                  <h2>{pick.company}</h2>
                  <p>{pick.role}</p>
                  <div className="hx-role-badges">
                    {pick.verdict && <span className={`hx-role-badge ${String(pick.verdict).toLowerCase()}`}>{pick.verdict}</span>}
                    {pick.score != null && <span className="hx-role-badge score">{pick.score}% fit</span>}
                    {pick.submitted && <span className="hx-role-badge">Sent</span>}
                    {pick.first_seen_at && <span className="hx-role-badge quiet">Seen {fmtDay(pick.first_seen_at)}</span>}
                  </div>
                  <div className="hx-role-actions">
                    {pick.url && <a className="btn small" href={pick.url} target="_blank" rel="noreferrer noopener">Open advert <Icon name="external" size={13} /></a>}
                    <button className="btn small primary" onClick={() => nav(`/t/${pick.app_id}`)}>Open role</button>
                  </div>
                </div>
                {loading ? <p className="muted">Reading the advert…</p> : (
                  <>
                    <div className="hx-role-facts">
                      {posting.location && <span><b>Location</b>{posting.location}</span>}
                      {posting.workplace && <span><b>Workplace</b>{posting.workplace}</span>}
                      {posting.employment && <span><b>Type</b>{posting.employment}</span>}
                      {posting.pay && <span><b>Pay</b>{posting.pay}</span>}{posting.fetched && <span><b>Fetched</b>{fmtDay(posting.fetched)}</span>}
                    </div>
                    {posting.body ? <div className="hx-role-advert">{posting.body.split(/\n{2,}/).filter((p) => !/^[A-Z][A-Z\s&]+$/.test(p.trim())).slice(0, 4).map((p, i) => <p key={i}>{p.replace(/^#+\s*/, '').slice(0, 700)}</p>)}</div> : <p className="muted">{detail?.papers?.length ? 'The advert is in the pack.' : 'No advert saved yet.'}</p>}
                    {detail?.papers?.length ? <div className="hx-role-papers">{detail.papers.map((p) => <button type="button" key={p.name} className="hx-paper-chip" onClick={() => setPaper(p)}>{p.label ?? p.name}</button>)}</div> : null}
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </aside>
      </div>
      {paper ? <PaperViewer paper={paper} onClose={() => setPaper(null)} /> : null}
    </div>
  )
}

function PaperViewer({ paper, onClose }) {
  const markdown = /\.md$/i.test(paper.name)
  return (
    <div className="hx-paper-scrim" onClick={onClose} role="presentation">
      <div className="hx-paper" role="dialog" aria-modal="true" aria-label={paper.label ?? paper.name} onClick={(e) => e.stopPropagation()}>
        <div className="hx-paper-head">
          <span className="hx-paper-title">{paper.label ?? paper.name}</span>
          <span className="hx-paper-file">{paper.name}</span>
          <span className="grow" />
          <button type="button" className="hx-icon-btn" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <div className="hx-paper-body">{markdown ? <Markdown text={paper.text} /> : <pre>{paper.text}</pre>}</div>
      </div>
    </div>
  )
}
