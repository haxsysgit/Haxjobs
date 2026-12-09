    function DossierSheet({ id, title, focus, onClose }) {
      const ref = React.useRef(null)
      const [papers, setPapers] = React.useState(null)
      const [error, setError] = React.useState(null)
      React.useEffect(() => {
        const opener = typeof document !== 'undefined' ? document.activeElement : null
        const d = ref.current
        if (d && !d.open) d.showModal()
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; if (b.ok) setPapers(b.data.papers ?? []); else setError(b.error ?? 'could not read the papers') })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false; if (d?.open) d.close(); if (opener?.isConnected) opener.focus() }
      }, [id])
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const block = (name, label, paper = false) => by[name]
        ? h('section', { className: 'hx-dos-sect', key: name }, h('h3', null, label),
          // 017k: the papers read as documents (the canvas's own markdown reader), not as raw text.
          paper ? h('div', { className: 'hx-advert' }, by[name]) : h('div', { className: 'hx-dos-paper' }, h(Paper, { text: by[name] })))
        : null
      return h('dialog', { className: 'hx-sheet', ref, onClose, onCancel: (e) => { e.preventDefault(); onClose() }, onClick: (e) => { if (e.target === ref.current) onClose() } },
        h('div', { className: 'hx-sheet-bar' },
          h('span', { className: 'hx-label' }, 'Dossier'),
          h('button', { type: 'button', className: 'hx-sheet-close', onClick: onClose, 'aria-label': 'Close' }, h(Icon, { name: 'close' }))),
        h('div', { className: 'hx-sheet-body' },
          h('h2', { className: 'hx-dos-title' }, title ?? roleTitle(id)),
          h('p', { className: 'hx-dos-stands' }, 'Everything Hax knows about this one, and everything that went out.'),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
          !papers ? h('p', { className: 'hx-muted' }, 'Reading the papers…') : null,
          papers && !papers.length ? h('p', { className: 'hx-muted' }, 'No papers yet for this one. Hax writes them when it packs the application.') : null,
          // 017k: a paper an operation just wrote, or a card asked for, comes first.
          focus ? block(focus, (PAPER_LABELS[focus] ?? focus)) : null,
          focus !== 'fit.md' ? block('fit.md', 'Why it fits') : null,
          block('SEND.md', 'What goes out'),
          block('answers.md', 'Form answers'),
          focus !== 'interview.md' ? block('interview.md', 'Interview notes') : null,
          block('cover.md', 'Cover note'),
          block('cv.md', 'Your CV for this'),
          block('posting.md', 'The advert', true)))
    }

    function SearchView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const [tab, setTab] = React.useState('roles')
      const [dossier, setDossier] = React.useState(null)
      const steps = data.next?.steps ?? []
      const groups = [['replied', 'Heard back'], ['waiting', 'Sent'], ['to_send', 'Ready']].map(([state, label]) => ({ state, label, rows: steps.filter((s) => s.state === state) })).filter((g) => g.rows.length)
      const contacts = data.people?.contacts ?? []
      const roles = data.brief?.roles ?? {}
      return h(HxPage, { id: 'search', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Your search'),
          h('p', { className: 'hx-sub' }, 'Every role by where it stands. Each one opens to its papers.')),
        h('div', { className: 'hx-tabs', role: 'tablist', 'aria-label': 'Your search' },
          h('button', { type: 'button', className: 'hx-tab', role: 'tab', 'aria-selected': tab === 'roles', onClick: () => setTab('roles') }, 'Roles'),
          h('button', { type: 'button', className: 'hx-tab', role: 'tab', 'aria-selected': tab === 'book', onClick: () => setTab('book') }, 'Employers, people, agencies')),
        tab === 'roles' ? h('div', null,
          groups.length ? groups.map((g) => h('section', { className: 'hx-stage', key: g.state },
            h('div', { className: 'hx-stage-head' }, h('h2', null, g.label), h('span', null, String(g.rows.length))),
            g.rows.map((s) => h('button', { key: s.app_id, type: 'button', className: 'hx-role', onClick: () => setDossier({ id: s.app_id, title: roleName(s.app_id, data.roles?.roles) }) },
              h('span', { className: 'hx-role-name' }, h('b', null, roleName(s.app_id, data.roles?.roles)), h('span', null, s.state === 'replied' ? 'Waiting on you' : s.state === 'waiting' ? 'Out' : 'Ready to send')),
              h('span', { className: 'hx-role-stands' }, shortStep(s.step)),
              h('span', { className: 'hx-role-when' }, s.due ? when(s.due) : 'Open'))))) : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your search…' : 'Nothing in flight yet.'),
          h('p', { className: 'hx-faint', style: { fontSize: 'var(--t-s)', marginTop: 'var(--s5)' } },
            `${roles.skipped ?? 0} skipped, ${roles.closed ?? 0} closed, ${roles.saved ?? 0} saved, ${roles.held ?? 0} in the bin.`))
          : h('div', null,
            contacts.length ? contacts.map((c) => h('div', { className: 'hx-book-row', key: c.id },
              h('b', null, c.name ?? c.id), h('span', { className: 'k' }, c.stage ?? ''), h('span', { className: 'n' }, [c.role, c.company].filter(Boolean).join(', '), c.next?.action ? ` · ${c.next.action}` : '')))
              : h('p', { className: 'hx-muted' }, 'No people in the book yet.')),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }

    /** A CV's markdown as the page, without the claim tags or the HTML comments. */
    function CvText({ text }) {
      const clean = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '')
      const out = []
      let para = []
      const flush = () => { if (para.length) { out.push(h('p', { key: out.length }, para.join(' '))); para = [] } }
      for (const raw of clean.split('\n')) {
        const line = raw.trim()
        if (!line) { flush(); continue }
        if (line.startsWith('### ')) { flush(); out.push(h('h5', { key: out.length }, line.slice(4))); continue }
        if (line.startsWith('## ')) { flush(); out.push(h('h4', { key: out.length }, line.slice(3))); continue }
        if (line.startsWith('# ')) { flush(); out.push(h('h3', { key: out.length }, line.slice(2))); continue }
        if (/^[-*] /.test(line)) { flush(); out.push(h('p', { key: out.length, className: 'li' }, `• ${line.slice(2)}`)); continue }
        para.push(line)
      }
      flush()
      return h('div', { className: 'hx-cv-text hx-cv-paper' }, out)
    }

    function CvSheet({ name, onClose }) {
      const ref = React.useRef(null)
      const [doc, setDoc] = React.useState(null)
      const [error, setError] = React.useState(null)
      React.useEffect(() => {
        const opener = typeof document !== 'undefined' ? document.activeElement : null
        const d = ref.current
        if (d && !d.open) d.showModal()
        let live = true
        globalThis.fetch(`/haxjobs/read?q=cv&name=${encodeURIComponent(name)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; if (b.ok) setDoc(b.data); else setError(b.error ?? 'could not read the CV') })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false; if (d?.open) d.close(); if (opener?.isConnected) opener.focus() }
      }, [name])
      return h('dialog', { className: 'hx-sheet hx-wide', ref, onClose, onCancel: (e) => { e.preventDefault(); onClose() }, onClick: (e) => { if (e.target === ref.current) onClose() } },
        h('div', { className: 'hx-sheet-bar' },
          h('span', { className: 'hx-label' }, 'Your CV, line by line'),
          h('button', { type: 'button', className: 'hx-sheet-close', onClick: onClose, 'aria-label': 'Close' }, h(Icon, { name: 'close' }))),
        h('div', { className: 'hx-sheet-body' },
          h('h2', { className: 'hx-dos-title' }, doc?.label ?? 'Your CV'),
          h('p', { className: 'hx-dos-stands' }, 'The CV Hax writes from your record, beside the page it prints as.'),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
          h('div', { className: 'hx-cv' },
            doc ? h(CvText, { text: doc.markdown }) : h('div', { className: 'hx-cv-text hx-cv-paper' }, 'Reading the CV…'),
            doc?.pdfUrl
              ? h('iframe', { src: doc.pdfUrl, title: 'The CV as it prints' })
              : h('div', { className: 'hx-cv-none' }, doc ? 'No PDF for this one yet. The markdown is the CV.' : ' '))))
    }

