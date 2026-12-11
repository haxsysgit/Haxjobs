    // Plan 029 C3: You, a settings-style page on the real model. Check Hax has you right, change it by hand or by
    // asking Hax, and decide what Hax may do. Values only: no sources, no confidence, no model paths on screen.

    const YOU_FORM_ONLY = 'Kept private'

    /** Every fact in the profile view, from every section. */
    function youFacts(profile) {
      return (profile?.sections ?? []).flatMap((s) => (s.facts ?? []).map((f) => ({ ...f, section: s.id })))
    }
    /** The facts under a path prefix, in the model's own order. */
    function factsUnder(profile, prefix) {
      return youFacts(profile).filter((f) => String(f.path ?? '').startsWith(prefix))
    }
    /** What the page shows for a fact: its words, or "Kept private" when it only ever goes in a form field. */
    function factText(f) {
      if (f?.usage === 'form_only') return YOU_FORM_ONLY
      return String(f?.display ?? '').trim() || 'Not known yet'
    }
    /** What Edit starts with: one item per line for a list, the plain words otherwise. */
    function factEditText(f) {
      const v = f?.value
      if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join('\n')
      if (v && typeof v === 'object') return String(f?.display ?? '')
      return v == null ? '' : String(v)
    }
    /** The edit_fact body: the path, what was typed, the value the page showed as its guard, and the person's words. */
    function editPayload(f, typed) {
      return { op: 'edit_fact', path: f.path, value: String(typed ?? ''), expect: f.value, words: `Changed by hand in You: ${String(typed ?? '').trim().replace(/\s+/g, ' ')}` }
    }
    /** The change_fact body: the fact and the person's ask. */
    function askPayload(f, ask) {
      return { op: 'change_fact', path: f.path, ask: String(ask ?? '').trim() || `Change ${f.label ?? f.path}` }
    }
    /** What the page says after an edit: a tick, the new value when it changed under them, or the busy sentence. */
    function editOutcome(res, typed, shown) {
      if (res?.ok) return { state: 'saved', value: String(res.now ?? typed), note: '' }
      if (res?.busy) return { state: 'busy', value: shown, note: 'Hax is changing your record right now. Try again in a moment.', keep: String(typed ?? '') }
      if (res?.changed) return { state: 'changed', value: res.current == null ? shown : String(res.current), note: 'It changed while you were editing. Here it is now; your words are still in the box.', keep: String(typed ?? '') }
      return { state: 'error', value: shown, note: String(res?.error ?? 'That did not save.'), keep: String(typed ?? '') }
    }
    /** A section with no facts says what will go there, in one line. */
    function sectionEmpty(id) {
      return {
        overview: 'Hax reads your record and the search here.',
        work: 'Add a job and Hax can use it in your CV and your answers.',
        projects: 'Add something you built and Hax can lead with it.',
        skills: 'Skills appear here as Hax reads them from your material.',
        education: 'Add a qualification and Hax can put it on a form.',
        rtw: 'Tell Hax how you answer right-to-work questions.',
        when: 'Tell Hax when you can start and which shifts you want.',
        where: 'Tell Hax where you will work and how far you will travel.',
        pay: 'Tell Hax what pay makes a role worth taking.',
        answers: 'How Hax answers the questions forms ask again and again.',
        lines: 'The kinds of work Hax looks for you.',
        may: 'What Hax may do without asking.',
        accounts: 'Accounts Hax made for you.',
        notify: 'When Hax tells you something.',
        appearance: 'The theme, light or dark, and motion.',
      }[id] ?? 'Nothing here yet.'
    }
    shape.youFacts = youFacts
    shape.factsUnder = factsUnder
    shape.factText = factText
    shape.factEditText = factEditText
    shape.editPayload = editPayload
    shape.askPayload = askPayload
    shape.editOutcome = editOutcome
    shape.sectionEmpty = sectionEmpty

    const YOU_NAV = [
      { group: 'You', items: [['overview', 'Overview'], ['work', 'Work'], ['projects', 'Projects'], ['skills', 'Skills'], ['education', 'Education']] },
      { group: 'Applying', items: [['lines', 'Lines of work'], ['rtw', 'Right to work'], ['when', 'When you can work'], ['where', 'Where you will work'], ['pay', 'Pay'], ['answers', 'Answers Hax gives']] },
      { group: 'Hax', items: [['may', 'What Hax may do'], ['accounts', 'Accounts Hax made'], ['notify', 'Notifications']] },
      { group: '', items: [['appearance', 'Appearance']] },
    ]
    const YOU_TITLE = Object.fromEntries(YOU_NAV.flatMap((g) => g.items))

    /** One row: a title, one plain line of meaning, the control on the right. Hover or focus shows Edit and Ask Hax. */
    function YouRow({ title, note, children, onAsk, askLabel = 'Ask Hax' }) {
      return h('div', { className: 'st-row' },
        h('div', { className: 'st-row-text' },
          h('div', { className: 'st-row-title' }, title),
          note ? h('div', { className: 'st-row-note' }, note) : null),
        h('div', { className: 'st-row-ctl' },
          onAsk ? h('button', { type: 'button', className: 'st-ask', onClick: onAsk }, askLabel) : null,
          children))
    }

    /** Edit in place: Save posts edit_fact with the value the page showed as its guard. */
    function EditableFact({ f, onAsk }) {
      const [edit, setEdit] = React.useState(false)
      const [typed, setTyped] = React.useState(() => factEditText(f))
      const [shown, setShown] = React.useState(() => factText(f))
      const [note, setNote] = React.useState('')
      const [saved, setSaved] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      React.useEffect(() => { setShown(factText(f)); setTyped(factEditText(f)) }, [f.path, f.display, f.value])
      const save = async () => {
        setBusy(true); setNote('')
        try {
          const out = await callOp(editPayload(f, typed))
          const r = editOutcome(out, typed, shown)
          setShown(r.value); setNote(r.note)
          if (r.state === 'saved') { setEdit(false); setSaved(true); setTimeout(() => setSaved(false), 1500); refresh() }
          else setTyped(r.keep ?? typed)
        } catch (e) { const r = editOutcome(e, typed, shown); setShown(r.value); setNote(r.note); setTyped(r.keep ?? typed) } finally { setBusy(false) }
      }
      if (edit) {
        return h('div', { className: 'st-edit' },
          h('textarea', { value: typed, rows: String(typed).includes('\n') ? 3 : 1, autoFocus: true, onChange: (e) => setTyped(e.target.value), 'aria-label': `New value for ${f.label}` }),
          h('button', { type: 'button', className: 'st-btn quiet', onClick: () => { setEdit(false); setTyped(factEditText(f)); setNote('') } }, 'Cancel'),
          h('button', { type: 'button', className: 'st-btn primary', disabled: busy, onClick: save }, busy ? 'Saving…' : 'Save'))
      }
      return h(React.Fragment, null,
        h('span', { className: 'st-value' }, shown),
        saved ? h('span', { className: 'st-tick', 'aria-hidden': 'true' }, '✓') : null,
        h('button', { type: 'button', className: 'st-btn', onClick: () => setEdit(true) }, 'Edit'),
        note ? h('p', { className: 'st-note', role: 'status' }, note) : null)
    }

    /** A fact as a row, with its note and controls. */
    function FactRow({ f, onAsk, ask = true }) {
      return h(YouRow, {
        title: f.label ?? '',
        note: f.meaning ?? '',
        onAsk: ask ? () => onAsk(f) : null,
      }, h(EditableFact, { f, onAsk: ask ? () => onAsk(f) : null }))
    }

    /** A row that opens in place: title, note, then the fact's details and the controls. */
    function OpeningFact({ f, onAsk }) {
      const [open, setOpen] = React.useState(false)
      return h('div', { className: `st-open${open ? ' is-open' : ''}` },
        h('button', { type: 'button', className: 'st-open-head', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('div', { className: 'st-row-text' },
            h('div', { className: 'st-row-title' }, f.label ?? ''),
            h('div', { className: 'st-row-note' }, firstLine(f))),
          h('span', { className: 'hx-chev', 'aria-hidden': 'true' }, open ? '⌄' : '›')),
        open ? h('div', { className: 'st-open-body' },
          h('p', { className: 'st-para' }, factText(f)),
          h('div', { className: 'st-row-ctl' },
            h('button', { type: 'button', className: 'st-ask', onClick: () => onAsk(f) }, 'Ask Hax')),
          h(EditableFact, { f, onAsk: () => onAsk(f) })) : null)
    }
    function firstLine(f) {
      const t = String(f?.display ?? '').replace(/\s+/g, ' ').trim()
      return t.length > 96 ? `${t.slice(0, 93)}…` : t
    }

    function YouProfilePage({ useCampaign, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const profile = data?.profileView
      const [section, setSection] = React.useState('overview')
      const [q, setQ] = React.useState('')
      const lines = roleLines(data?.roles, data?.profiles)
      const ask = async (f) => {
        const text = `Change ${f.label ?? f.path}: ${factText(f)}. What should it say?`
        startTask(text); select(null)
      }
      const choose = (id) => setSection(id)
      const match = (t) => !q || t.toLowerCase().includes(q.toLowerCase())
      const facts = (prefix) => factsUnder(profile, prefix)
      const items = (prefix) => facts(prefix).map((f) => h(OpeningFact, { key: f.path, f, onAsk: ask }))
      const rowFacts = (prefix) => facts(prefix).map((f) => h(FactRow, { key: f.path, f, onAsk: ask }))
      const note = (prefix) => facts(prefix)[0]?.meaning ?? ''
      const empty = (id) => h('p', { className: 'st-intro' }, sectionEmpty(id))
      const groups = (prefix) => {
        const by = {}
        for (const f of facts(prefix)) {
          const kind = String(f.value?.kind ?? 'other')
          ;(by[kind] ??= []).push(f)
        }
        return by
      }
      const skills = () => {
        const by = groups('skill/')
        const names = { language: 'Languages', framework: 'Frameworks', library: 'Libraries', tool: 'Tools', practice: 'Ways of working', platform: 'Platforms', other: 'Other' }
        return Object.entries(by).map(([k, list]) => h('div', { key: k },
          h('h2', { className: 'st-h' }, names[k] ?? k),
          h('div', { className: 'st-chips' }, list.map((f) => h('span', { key: f.path, className: 'st-chip' }, f.value?.name ?? f.label)))))
      }
      const body = () => {
        if (section === 'overview') {
          const open = openCount(data?.today)
          const read = data?.brief ? `${open ? `${open} ${open === 1 ? 'thing needs' : 'things need'} you` : 'Nothing needs you'}${(data.brief.roles?.to_send ?? 0) ? `; ${data.brief.roles.to_send} ready to send.` : '.'}` : ''
          const gaps = factsUnder(profile, 'gap/')
          return h(React.Fragment, null,
            h('p', { className: 'st-read' }, read || 'Reading your record…'),
            h('h2', { className: 'st-h' }, 'Hax still needs'),
            gaps.length
              ? h('div', { className: 'st-cards' }, gaps.slice(0, 6).map((f) => h('div', { className: 'st-card', key: f.path },
                h('div', { className: 'st-row-title' }, f.label ?? ''),
                h('div', { className: 'st-row-note' }, 'Hax needs this to open more roles.'),
                h('div', { className: 'st-row-ctl' }, h('button', { type: 'button', className: 'st-btn', onClick: () => ask(f) }, 'Tell Hax')))))
              : h('p', { className: 'st-intro' }, 'Nothing right now. Thank you.'),
            h('h2', { className: 'st-h' }, 'Your lines of work'),
            lines.length
              ? lines.map((l) => h(YouRow, { key: l.id, title: l.name, note: `${l.roles.length} open roles Hax thinks you fit`, onAsk: null },
                h('button', { type: 'button', className: 'st-btn', onClick: () => select(KEY('roles')) }, 'See roles')))
              : empty('lines'))
        }
        if (section === 'work') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Jobs'), items('experience/').length ? items('experience/') : empty('work'))
        if (section === 'projects') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'What you have built'), items('project/').length ? items('project/') : empty('projects'))
        if (section === 'skills') return skills()
        if (section === 'education') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Qualifications'), facts('education/').length ? facts('education/').map((f) => h(FactRow, { key: f.path, f, onAsk: ask })) : empty('education'))
        if (section === 'rtw') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'The wording Hax uses, and the parts kept for forms only.'), rowFacts('person/right-to-work.').length ? rowFacts('person/right-to-work.') : empty('rtw'))
        if (section === 'when') return h(React.Fragment, null, rowFacts('person/availability.').length ? rowFacts('person/availability.') : empty('when'))
        if (section === 'where') return h(React.Fragment, null, rowFacts('preference/location.').length ? rowFacts('preference/location.') : empty('where'))
        if (section === 'pay') return h(React.Fragment, null, rowFacts('preference/pay.').length ? rowFacts('preference/pay.') : empty('pay'))
        if (section === 'lines') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'The kinds of work Hax looks for you, from your profiles.'), lines.map((l) => h(YouRow, { key: l.id, title: l.name, note: `${l.roles.length} open roles`, onAsk: null }, h('button', { type: 'button', className: 'st-btn', onClick: () => select(KEY('roles')) }, 'See roles'))))
        return empty(section)
      }
      return h('div', { className: 'hx-theme st-frame', 'data-page': 'you' },
        h(HxStyleTag),
        h('nav', { className: 'st-nav', 'aria-label': 'You' },
          h('label', { className: 'st-search' }, h('span', { className: 'sr' }, 'Search'), h('input', { value: q, placeholder: 'Search', onChange: (e) => setQ(e.target.value) })),
          YOU_NAV.map((g) => {
            const list = g.items.filter(([, t]) => match(t))
            if (!list.length) return null
            return h('div', { key: g.group || 'foot', className: 'st-group' },
              list.map(([id, t]) => h('button', { key: id, type: 'button', className: `st-item${section === id ? ' on' : ''}`, onClick: () => choose(id) }, h('span', { className: 'st-item-in' }, t))))
          })),
        h('div', { className: 'st-body' },
          h('header', { className: 'st-head' }, h('span', null, YOU_TITLE[section] ?? 'You')),
          h('section', { className: 'st-content' }, profile ? body() : h('p', { className: 'st-intro' }, data?.loading ? 'Reading your record…' : 'Your record could not be read.'))))
    }
    shape.youNav = () => YOU_NAV
