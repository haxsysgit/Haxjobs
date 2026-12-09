     *  so a write Hax makes appears without a reload. */
    function OnboardingPane({ data, reload, select }) {
      const view = onboardingScreen(data?.onboarding)
      // Plan 021: the owner adds a document from here, through the app's one upload route; nothing is typed into a chat.
      const [upload, setUpload] = React.useState({ busy: false, error: null, added: null })
      React.useEffect(() => {
        const t = setInterval(() => reload?.(), 5000)
        return () => clearInterval(t)
      }, [reload])
      const addFile = (file) => {
        if (!file) return
        setUpload({ busy: true, error: null, added: null })
        const reader = new FileReader()
        reader.onerror = () => setUpload({ busy: false, error: 'That file could not be read.', added: null })
        reader.onload = async () => {
          try {
            const base64 = String(reader.result).split(',')[1] ?? ''
            const response = await fetch('/haxjobs/document', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, base64 }) })
            const out = await response.json().catch(() => ({}))
            if (!response.ok || !out.ok) throw new Error(out.error ?? `the app answered ${response.status}`)
            setUpload({ busy: false, error: null, added: out.document?.stored ?? file.name })
            reload?.()
          } catch (error) {
            setUpload({ busy: false, error: String(error?.message ?? error), added: null })
          }
        }
        reader.readAsDataURL(file)
      }
      if (!view) return null
      const cut = (text, max = 150) => {
        const t = String(text ?? '').replace(/\s+/g, ' ').trim()
        return t.length > max ? `${t.slice(0, max - 1)}...` : t
      }
      const later = [
        ...view.notes.map((n) => ({ id: n.id, kind: n.kind, text: n.note })),
        ...view.gaps.map((g) => ({ id: g.id, kind: 'gap', text: g.what })),
      ]
      return h('div', { className: 'hxa', 'data-haxjobs': 'page-onboarding' },
        h(Style),
        h('div', { className: 'ob' },
          h('div', { className: 'ob-top' },
            h('div', null,
              h('h1', null, 'Your first session'),
              h('p', { className: 'ob-lead' }, view.step ?? 'Where the first session stands'),
              h('p', { className: 'ob-meta' }, `${view.label ?? ''} · question ${Math.min(view.asked, view.of)} of about ${view.of} · model revision ${view.revision}`)),
            h('button', { type: 'button', className: 'ob-talk', onClick: () => select?.(null) }, 'Talk to Hax')),
          h('div', { className: 'ob-steps', role: 'list' }, view.steps.map((x) => h('div', { key: x.id, className: `ob-step ${x.state}`, role: 'listitem' }, h('span', { className: 'ob-dot' }), x.label))),
          h('div', { className: 'ob-cols' },
            h('section', { className: 'ob-col', 'aria-label': 'Your material and the questions' },
              h('h2', null, 'Your material'),
              view.documents.length
                ? h('ul', { className: 'ob-docs' }, view.documents.map((d) => h('li', { key: d.stored }, h('span', null, d.stored), h('em', null, d.read ? 'read' : 'not read yet'))))
                : h('p', { className: 'ob-empty' }, 'No document yet: a CV, a letter, anything you have.'),
              h('div', { className: 'ob-add' },
                h('label', { className: `ob-add-btn${upload.busy ? ' busy' : ''}` },
                  upload.busy ? 'Adding...' : 'Add a document',
                  h('input', { type: 'file', accept: '.pdf,.doc,.docx,.txt,.md,.html,.htm,.zip', disabled: upload.busy, onChange: (e) => { const f = e.target.files?.[0]; addFile(f); e.target.value = '' } })),
                upload.error ? h('p', { className: 'ob-add-err' }, upload.error) : null,
                upload.added ? h('p', { className: 'ob-add-ok' }, `${upload.added} is kept. Talk to Hax when you are ready.`) : null),
              h('h2', null, 'Questions'),
              view.questions.length
                ? h('ol', { className: 'ob-qs' }, view.questions.map((q) => h('li', { key: q.n, className: q.answered ? 'answered' : 'open' },
                  h('div', { className: 'ob-q-head' }, h('b', null, `Question ${q.n}`), h('span', { className: 'ob-chip' }, q.answered ? 'answered' : 'asking')),
                  q.line ? h('blockquote', null, cut(q.line, 180)) : null,
                  q.question ? h('p', { className: 'ob-q-text' }, q.question) : null,
                  h('span', { className: 'ob-q-path' }, q.about))))
                : h('p', { className: 'ob-empty' }, view.step ?? 'Hax reads your material first.')),
            h('section', { className: 'ob-col', 'aria-label': 'The model forming, and what Hax will ask later' },
              h('h2', null, 'The model, as it forms'),
              view.groups.length
                ? view.groups.map((g) => h('div', { key: g.type, className: 'ob-group' },
                  h('h3', null, g.label),
                  g.items.map((x) => h('div', { key: x.id, className: `ob-item${x.asking ? ' asking' : ''}` },
                    h('div', { className: 'ob-item-head' }, h('b', null, x.title), h('span', { className: 'ob-chip' }, x.asking ? 'asking' : (x.origin ?? 'in the model'))),
                    x.line ? h('p', null, cut(x.line)) : null))))
                : h('p', { className: 'ob-empty' }, 'Nothing in the model yet.'),
              h('h2', null, 'Hax will ask later'),
              later.length
                ? h('ul', { className: 'ob-later' }, later.map((x) => h('li', { key: x.id }, h('b', null, x.kind), ` ${cut(x.text, 140)}`)))
                : h('p', { className: 'ob-empty' }, 'Nothing waiting.'),
              h('h2', null, 'Kept'),
              h('p', { className: 'ob-kept' }, `${view.profiles.length} kind(s) of work kept · ${view.scored} posting(s) scored`)))))
    }
