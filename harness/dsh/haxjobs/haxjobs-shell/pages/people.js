    // Plan 029 C2: People, grouped by company. A company opens its thread with Hax.

    /** The contacts grouped by company, the fullest group first, each person's name and what they do. */
    function peopleGroups(people) {
      const list = Array.isArray(people?.contacts) ? people.contacts : []
      const groups = new Map()
      for (const p of list) {
        const company = String(p?.company ?? '').trim() || 'No company yet'
        if (!groups.has(company)) groups.set(company, { company, people: [] })
        groups.get(company).people.push({ id: p.id, name: p.name ?? '', role: p.role ?? '', kind: p.kind ?? '', url: p.profile_url ?? null })
      }
      return [...groups.values()].sort((a, b) => b.people.length - a.people.length || a.company.localeCompare(b.company))
    }
    shape.peopleGroups = peopleGroups

    function PeoplePage({ useCampaign, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const groups = peopleGroups(data?.people)
      const ask = (g) => {
        startTask(`Who do I know at ${g.company}, and what should I do about them? ${g.people.map((p) => `${p.name} (${p.role})`).join('; ')}`)
        select(null)
      }
      return h('div', { className: 'hx-theme hx-page', 'data-page': 'people' },
        h(HxStyleTag),
        h('div', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'People'),
          h('p', { className: 'hx-sub' }, groups.length ? `${groups.length} ${groups.length === 1 ? 'company' : 'companies'} with people worth knowing.` : 'No one yet.')),
        groups.length
          ? h('div', { className: 'hx-people' }, groups.map((g) => h('button', { key: g.company, type: 'button', className: 'hx-person-group', onClick: () => ask(g) },
            h('span', { className: 'hx-role-tile', 'aria-hidden': 'true' }, g.company.slice(0, 1).toUpperCase()),
            h('span', { className: 'hx-role-text' }, h('b', null, g.company), h('span', null, g.people.map((p) => p.name).filter(Boolean).join(', ') || 'No names yet')),
            h('span', { className: 'hx-role-date' }, `${g.people.length}`))))
          : h('p', { className: 'hx-empty' }, 'People Hax finds for the companies you applied to will be here.'))
    }
