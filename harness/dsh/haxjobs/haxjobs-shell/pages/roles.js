    // Plan 029 C2: Roles, one page whose tabs are the lines of work with open roles, then Saved and Bin. A role's line
    // is its profile, from `from_tracks` on the person's own profiles, never a guess from its title.

    /** The profile a scored role was routed to, by the track the timeline recorded on its scored line. */
    function profileOfTrack(profiles, track) {
      if (!track) return null
      for (const p of Array.isArray(profiles) ? profiles : []) if ((p.from_tracks ?? []).includes(track)) return p
      return null
    }
    /** The lines of work that have open roles: APPLY or MAYBE, not submitted, grouped by profile, most first. */
    function roleLines(rolesIndex, profiles) {
      const lines = new Map()
      for (const r of Object.values(rolesIndex?.roles ?? {})) {
        if (r?.verdict !== 'APPLY' && r?.verdict !== 'MAYBE') continue
        if (r.submitted) continue
        const p = profileOfTrack(profiles, r.track)
        if (!p) continue
        if (!lines.has(p.id)) lines.set(p.id, { id: p.id, name: p.name, roles: [] })
        lines.get(p.id).roles.push(r)
      }
      return [...lines.values()]
        .map((l) => ({ ...l, roles: l.roles.slice().sort((a, b) => String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? ''))) }))
        .sort((a, b) => b.roles.length - a.roles.length)
    }
    /** The bin: the roles put aside (holds), with their company and title from the scored line when there is one. */
    function holdRows(holds, rolesIndex) {
      const index = rolesIndex?.roles ?? {}
      return (Array.isArray(holds) ? holds : Array.isArray(holds?.holds) ? holds.holds : [])
        .map((h) => {
          const r = index[h.id] ?? {}
          return { app_id: h.id, id: h.id, company: r.company ?? roleTitle(h.id), role: r.role ?? '', since: h.since, reason: h.reason ?? '', url: r.url ?? null }
        })
        .sort((a, b) => String(b.since ?? '').localeCompare(String(a.since ?? '')))
    }
    /** The saved list, whatever shape the read gives (an array or {saves}). */
    function savedList(saves) { return Array.isArray(saves) ? saves : Array.isArray(saves?.saves) ? saves.saves : [] }
    /** A role row's date, as the person reads dates. */
    function roleDate(r) {
      const d = r?.first_seen_at ?? r?.since
      if (!d) return ''
      const at = new Date(d)
      return Number.isNaN(at.getTime()) ? '' : at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    }
    shape.roleLines = roleLines
    shape.holdRows = holdRows
    shape.savedList = savedList
    shape.profileOfTrack = profileOfTrack

    function RoleRow({ r, onClick, children }) {
      return h('div', { className: 'hx-role-row' },
        h('button', { type: 'button', className: 'hx-role-main', onClick },
          h('span', { className: 'hx-role-tile', 'aria-hidden': 'true' }, String(r.company ?? r.role ?? '?').slice(0, 1).toUpperCase()),
          h('span', { className: 'hx-role-text' }, h('b', null, r.company ?? r.id), r.role ? h('span', null, r.role) : null)),
        h('span', { className: 'hx-role-date' }, roleDate(r)),
        children)
    }

    function RolesPage({ useCampaign, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const lines = roleLines(data?.roles, data?.profiles)
      const saved = savedList(data?.saves)
      const bin = holdRows(data?.holds, data?.roles)
      const [tab, setTab] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [done, setDone] = React.useState(null)
      const [busy, setBusy] = React.useState(null)
      const current = tab ?? lines[0]?.id ?? (saved.length ? 'saved' : bin.length ? 'bin' : null)
      const line = lines.find((l) => l.id === current) ?? null
      const bringBack = async (r) => {
        setBusy(r.app_id)
        try {
          const out = await callOp({ op: 'bring_back', app_id: r.app_id })
          setDone({ id: r.app_id, said: out.said ?? 'Brought it back', undo: out.undo ?? 'not_for_me' })
          refresh()
        } catch (e) { setDone({ id: r.app_id, error: String(e?.message ?? e) }) } finally { setBusy(null) }
      }
      const undo = async () => {
        if (!done?.undo) return
        setBusy(done.id)
        try { await callOp({ op: done.undo, app_id: done.id }); setDone(null); refresh() } catch (e) { setDone({ ...done, error: String(e?.message ?? e) }) } finally { setBusy(null) }
      }
      const applyNow = (r) => { startTask(`Apply to ${r.company ?? r.id}${r.role ? `, ${r.role}` : ''} (${r.id ?? r.app_id}). Draft it and show me before anything is sent.`); select(null) }
      const rows = current === 'saved' ? saved.map((s) => ({ ...s, app_id: s.id })) : current === 'bin' ? bin : line?.roles ?? []
      const tabs = [
        ...lines.map((l) => ({ id: l.id, label: l.name, n: l.roles.length })),
        { id: 'saved', label: 'Saved', n: saved.length },
        { id: 'bin', label: 'Bin', n: bin.length },
      ]
      return h('div', { className: 'hx-theme hx-page', 'data-page': 'roles' },
        h(HxStyleTag),
        h('div', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Roles'),
          h('p', { className: 'hx-sub' }, `${lines.reduce((n, l) => n + l.roles.length, 0)} open roles, by the kind of work.`)),
        h('div', { className: 'hx-tabs', role: 'tablist' }, tabs.map((t) => h('button', {
          key: t.id, type: 'button', role: 'tab', className: `hx-tab${current === t.id ? ' on' : ''}`, 'aria-selected': current === t.id,
          onClick: () => setTab(t.id),
        }, t.label, t.n ? h('span', { className: 'hx-tab-n' }, String(t.n)) : null))),
        done ? h('div', { className: 'hx-role-receipt', role: 'status' },
          h('span', null, done.error ?? done.said),
          !done.error ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: Boolean(busy) }, 'Undo') : null) : null,
        rows.length
          ? h('div', { className: 'hx-roles' }, rows.map((r) => h(RoleRow, {
            key: r.app_id ?? r.id, r,
            onClick: () => (current === 'saved' ? applyNow(r) : current === 'bin' ? null : setDossier({ id: r.app_id, title: roleName(r.app_id, data?.roles?.roles) })),
          },
            current === 'saved' ? h('button', { type: 'button', className: 'hx-btn hx-primary hx-role-act', onClick: () => applyNow(r) }, 'Apply now') : null,
            current === 'bin' ? h('button', { type: 'button', className: 'hx-btn hx-role-act', disabled: busy === r.app_id, onClick: () => bringBack(r) }, busy === r.app_id ? 'Bringing back…' : 'Bring back') : null)))
          : h('p', { className: 'hx-empty' }, current === 'saved' ? 'Nothing saved.' : current === 'bin' ? 'The bin is empty.' : 'No open roles in this line yet.'),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }
