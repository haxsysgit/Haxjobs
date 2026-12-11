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
    /** A gap as a question, not the gap's own words: the first clause, asked plainly. */
    function gapQuestion(f) {
      const text = String(f?.label ?? '').replace(/\s*\(.*$/, '').split(/[;.]/)[0].trim()
      const bare = text.replace(/^No\s+/i, '').replace(/\s+in the model.*$/i, '').trim()
      if (!bare) return 'What can you tell Hax?'
      const firstWord = bare.split(' ')[0]
      const lead = firstWord.length > 1 && firstWord === firstWord.toUpperCase() ? bare : `${bare.charAt(0).toLowerCase()}${bare.slice(1)}`
      const q = `What can you tell Hax about ${lead}?`
      return q.length > 120 ? `${q.slice(0, 117)}…` : q
    }
    /** The value the bank would give for a question: the first model fact it names, in the person's words. */
    function bankAnswer(entry, profile) {
      const facts = youFacts(profile)
      for (const path of entry?.answer_from ?? []) {
        const f = facts.find((x) => x.path === path || String(x.path ?? '').startsWith(`${path}.`))
        if (f && f.usage !== 'history_only') return factText(f)
      }
      return 'Hax writes it for each form'
    }
    /** The modelling plan's proposed rules, open or answered, with their index in the plan. */
    function proposalsOf(modelling) {
      const plan = modelling && typeof modelling === 'object' && 'plan' in modelling ? modelling.plan : modelling
      const safe = plan ?? null
      const list = Array.isArray(safe?.proposed_rules) ? safe.proposed_rules : []
      return {
        plan: safe,
        rules: list.map((r, index) => ({ index, text: String(r?.text ?? ''), why: String(r?.why ?? ''), by: String(r?.raised_by ?? ''), answer: r?.answer ?? null, words: r?.words ?? null })).filter((r) => r.text),
      }
    }
    shape.proposalsOf = proposalsOf

    shape.gapQuestion = gapQuestion
    shape.bankAnswer = bankAnswer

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


    // Plan 016 S6: Hax's one card a day. The daily pick comes from the notes and the open gaps; an answer here is
    // written to the model without a chat (onboard_needs_answer), so the record grows as the person answers.
    function NeedCard({ need }) {
      const [text, setText] = React.useState('')
      const [busy, setBusy] = React.useState(false)
      const [sent, setSent] = React.useState(false)
      const [error, setError] = React.useState(null)
      if (sent) {
        return h('div', { className: 'st-card' },
          h('div', { className: 'st-row-title' }, need.question),
          h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, 'Saved. That is today\'s question.')))
      }
      const save = async () => {
        setBusy(true); setError(null)
        try { await callOp({ op: 'onboard_needs_answer', id: need.id, value: text.trim() }); setSent(true); refresh() }
        catch (e) { setError(String(e && e.message ? e.message : e)) } finally { setBusy(false) }
      }
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, need.question),
        h('div', { className: 'st-row-note' }, 'Hax still needs this. It is the one question for today; your answer goes into your record.'),
        h('div', { className: 'st-row-ctl st-q-answer' },
          h('textarea', { rows: 2, value: text, placeholder: 'Your answer', onChange: (e) => setText(e.target.value), 'aria-label': need.question }),
          h('button', { type: 'button', className: 'st-btn primary', disabled: busy || !text.trim(), onClick: save }, busy ? 'Saving...' : 'Save')),
        error ? h('div', { className: 'st-row-note' }, error) : null)
    }

    /** Hax still needs: today's one card, then the open gaps, or a thank you when there is nothing. */
    function NeedsBlock({ gaps, onTell }) {
      const [need, setNeed] = React.useState(null)
      React.useEffect(() => {
        let live = true
        fetch('/haxjobs/read?q=needs', { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live && b && b.ok && b.data && b.data.card) setNeed(b.data.card) })
          .catch(() => {})
        return () => { live = false }
      }, [])
      return h(React.Fragment, null,
        need ? h(NeedCard, { need }) : null,
        gaps.length ? h('div', { className: 'st-cards' }, gaps.slice(0, 6).map((f) => h(QuestionCard, { key: f.path, f, onTell }))) : null,
        !gaps.length && !need ? h('p', { className: 'st-intro' }, 'Nothing right now. Thank you.') : null)
    }

    /** A question from a gap: the question in one line, an answer box, and the answer goes to Hax. */
    function QuestionCard({ f, onTell }) {
      const [text, setText] = React.useState('')
      const [sent, setSent] = React.useState(false)
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, gapQuestion(f)),
        h('div', { className: 'st-row-note' }, 'Hax needs this to open more roles.'),
        sent
          ? h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, 'Sent to Hax'))
          : h('div', { className: 'st-row-ctl st-q-answer' },
            h('textarea', { rows: 2, value: text, placeholder: 'Your answer', onChange: (e) => setText(e.target.value), 'aria-label': gapQuestion(f) }),
            h('button', { type: 'button', className: 'st-btn primary', disabled: !text.trim(), onClick: () => { onTell(f, text.trim()); setSent(true) } }, 'Send')))
    }

    /** One proposed rule: what it would do, why Hax raises it, and Agree or Not agree, with the person's words. */
    function ProposalCard({ rule }) {
      const [words, setWords] = React.useState(rule.words ?? '')
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const answer = async (agree) => {
        setBusy(true); setError(null)
        try {
          await callOp({ op: 'agree_proposal', index: rule.index, agree, ...(words.trim() ? { words: words.trim() } : {}) })
          refresh()
        } catch (e) { setError(String(e?.message ?? e)); setBusy(false) }
      }
      return h('div', { className: 'st-card' },
        h('div', { className: 'st-row-title' }, rule.text),
        h('div', { className: 'st-row-note' }, rule.why),
        rule.answer
          ? h('div', { className: 'st-row-ctl' }, h('span', { className: 'st-tick' }, rule.answer === 'yes' ? 'You agreed' : 'You said no'))
          : h('div', { className: 'st-row-ctl st-q-answer' },
            h('textarea', { rows: 2, value: words, placeholder: 'Why, if you want to say', onChange: (e) => setWords(e.target.value), 'aria-label': `Why: ${rule.text}` }),
            h('div', { className: 'st-proposal-actions' },
              h('button', { type: 'button', className: 'st-btn quiet', disabled: busy, onClick: () => answer(false) }, 'Not agree'),
              h('button', { type: 'button', className: 'st-btn primary', disabled: busy, onClick: () => answer(true) }, busy ? 'Saving…' : 'Agree'))),
        error ? h('p', { className: 'st-note', role: 'alert' }, error) : null)
    }

    /** Appearance: the five themes as live previews, light or dark, and motion. */
    function AppearanceSection({ skin, theme, motionPref }) {
      const mode = theme === 'light' ? 'light' : 'dark'
      const seg = (options, value, onPick, label) => h('div', { className: 'st-seg', role: 'radiogroup', 'aria-label': label },
        options.map((o) => h('button', { key: o.value, type: 'button', role: 'radio', 'aria-checked': value === o.value, className: value === o.value ? 'on' : '', onClick: () => onPick(o.value) }, o.label)))
      return h(React.Fragment, null,
        h('h2', { className: 'st-h' }, 'Theme'),
        h('div', { className: 'sk-grid' }, SKINS.map((s2) => {
          const c = s2[mode]
          return h('button', {
            key: s2.id, type: 'button', className: `sk-card${skin === s2.id ? ' on' : ''}`, 'aria-pressed': skin === s2.id, 'aria-label': `${s2.name}: ${s2.note}`, onClick: () => setSkin(s2.id),
          },
            h('div', { className: 'sk-prev', style: { background: c.bg } },
              h('span', { style: { '--hj-accent': c.accent, '--hj-mark': c.ink, '--hj-mark-edge': c.ink, '--hj-mark-dots': c.ink, opacity: 0.95 } }, h(HaxMark, { size: 32, state: skin === s2.id ? 'working' : 'idle' })),
              h('span', { className: 'lines' }, h('i', { style: { width: '80%', background: c.ink, opacity: 0.85 } }), h('i', { style: { width: '55%', background: c.ink, opacity: 0.35 } }), h('i', { style: { width: '35%', background: c.accent } }))),
            h('div', { className: 'sk-name' }, h('span', null, s2.name), h('small', null, s2.note)))
        })),
        h(YouRow, { title: 'Light or dark', note: 'Each theme has both.', onAsk: null },
          seg([{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }], mode, setTheme, 'Light or dark')),
        h(YouRow, { title: 'Motion', note: 'Off also follows your computer’s reduce motion setting.', onAsk: null },
          seg([{ value: 'Full', label: 'Full' }, { value: 'Off', label: 'Off' }], motionPref, setMotion, 'Motion')),
        h('h2', { className: 'st-h' }, 'Hax'),
        h('p', { className: 'st-intro' }, 'Hax’s eye shows what it is doing: it rests when Hax is idle, reads along the visor while it works, hops when a job is done, and glows when something needs you.'),
        h('div', { className: 'sig-row' }, [['idle', 'Resting'], ['working', 'Working'], ['done', 'Done'], ['needs', 'Needs you']].map(([state, label]) => h('figure', { key: state }, h(HaxMark, { size: 48, state }), h('figcaption', null, label)))))
    }

    function YouProfilePage({ useCampaign, useTheme, useMotion, useSkin, select }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const profile = data?.profileView
      const [section, setSection] = React.useState('overview')
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const motionPref = useMotion ? useMotion((m) => m) : 'Full'
      const skin = useSkin ? useSkin((k) => k) : 'hax'
      const tell = (f, answer) => { startTask(`You asked me: ${gapQuestion(f)} My answer is: ${answer}`); select(null) }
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
            h(NeedsBlock, { gaps, onTell: tell }),
            h('h2', { className: 'st-h' }, 'Your lines of work'),
            lines.length
              ? lines.map((l) => h(YouRow, { key: l.id, title: l.name, note: `${l.roles.length} open roles Hax thinks you fit`, onAsk: null },
                h('button', { type: 'button', className: 'st-btn', onClick: () => select(KEY('roles')) }, 'See roles')))
              : empty('lines'),
            h('h2', { className: 'st-h' }, 'Hax’s proposals'),
            (() => {
              const P = proposalsOf(data?.modelling)
              if (!P.plan) return h('p', { className: 'st-intro' }, 'Hax has no proposals right now. Ask Hax to build a modelling plan and they will appear here.')
              if (!P.rules.length) return h('p', { className: 'st-intro' }, 'The plan has no proposed rules to answer.')
              return h('div', { className: 'st-cards' }, P.rules.map((r) => h(ProposalCard, { key: r.index, rule: r })))
            })())
        }
        if (section === 'work') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Jobs'), items('experience/').length ? items('experience/') : empty('work'))
        if (section === 'projects') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'What you have built'), items('project/').length ? items('project/') : empty('projects'))
        if (section === 'skills') return skills()
        if (section === 'education') return h(React.Fragment, null, h('h2', { className: 'st-h' }, 'Qualifications'), facts('education/').length ? facts('education/').map((f) => h(FactRow, { key: f.path, f, onAsk: ask })) : empty('education'))
        if (section === 'rtw') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'The wording Hax uses, and the parts kept for forms only.'), rowFacts('person/right-to-work.').length ? rowFacts('person/right-to-work.') : empty('rtw'))
        if (section === 'when') return h(React.Fragment, null, rowFacts('person/availability.').length ? rowFacts('person/availability.') : empty('when'))
        if (section === 'where') return h(React.Fragment, null, rowFacts('preference/location.').length ? rowFacts('preference/location.') : empty('where'))
        if (section === 'pay') return h(React.Fragment, null, rowFacts('preference/pay.').length ? rowFacts('preference/pay.') : empty('pay'))
        if (section === 'answers') {
          const entries = Array.isArray(data?.bank?.entries) ? data.bank.entries : []
          const known = entries.map((en) => ({ en, value: bankAnswer(en, profile) })).filter((x) => x.value !== 'Hax writes it for each form')
          const rest = entries.length - known.length
          if (!entries.length) return empty('answers')
          return h(React.Fragment, null,
            h('p', { className: 'st-intro' }, 'How Hax answers questions forms ask again and again.'),
            known.length
              ? known.slice(0, 14).map(({ en, value }) => h(YouRow, { key: en.id, title: en.question || en.id, note: '', onAsk: () => { startTask(`Change how you answer "${en.question}": `); select(null) } },
                h('span', { className: 'st-value' }, value)))
              : h('p', { className: 'st-intro' }, 'No answer of yours is on the page yet; Hax writes these from your record for each form.'),
            rest > 0 ? h('p', { className: 'st-intro' }, `${rest} more ${rest === 1 ? 'question is' : 'questions are'} answered from your record when a form asks.`) : null)
        }
        if (section === 'may') return h(React.Fragment, null,
          h('p', { className: 'st-intro' }, 'Hax asks you first for anything outside your rules.'),
          h('h2', { className: 'st-h' }, 'Always yours'),
          h('p', { className: 'st-intro' }, 'Signing anything, fees, accepting an offer, your passwords, and anything on a site that asks for a person. No switch changes that.'))
        if (section === 'accounts') {
          const list = Array.isArray(data?.accounts?.accounts) ? data.accounts.accounts : []
          if (!list.length) return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'No accounts are recorded yet. Hax never stores a password here.'))
          return h(React.Fragment, null,
            h('p', { className: 'st-intro' }, 'Sites where you have an account, and how to sign in. No password is kept here.'),
            list.map((a) => h(YouRow, { key: `${a.host}:${a.site}`, title: a.site || a.host, note: `${a.host}${a.method ? ` · sign in with ${a.method}` : ''}${a.created ? ` · made ${roleDate({ first_seen_at: a.created })}` : ''}`, onAsk: null },
              a.host ? h('a', { className: 'st-btn', href: `https://${a.host}`, target: '_blank', rel: 'noreferrer' }, 'Open') : null)))
        }
        if (section === 'notify') return h(React.Fragment, null, h('p', { className: 'st-intro' }, 'Notifications are not set up yet. Hax tells you in the app when something needs you.'))
        if (section === 'appearance') return h(AppearanceSection, { skin, theme, motionPref })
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
          h('header', { className: 'st-head' }, h('span', { className: 'st-head-who' }, h(HaxMark, { size: 18, state: 'idle' }), h('span', null, YOU_TITLE[section] ?? 'You'))),
          h('section', { className: 'st-content' }, profile ? body() : h('p', { className: 'st-intro' }, data?.loading ? 'Reading your record…' : 'Your record could not be read.'))))
    }
    shape.youNav = () => YOU_NAV
