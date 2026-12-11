    /** Plan 021: a write Hax makes appears without a reload. */
    // Plan 029 B1: the first-session screen's own sheet. Style() has always joined it, but the block was never defined,
    // so any person mid-onboarding crashed the page with "ONBOARD_CSS is not defined". Calm rows, the shared tokens.
    const ONBOARD_CSS = `
.hxa .ob{flex:1;min-height:0;overflow-y:auto;padding:30px clamp(20px,5vw,56px) 64px;width:100%;max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:22px}
.hxa .ob-top{display:flex;align-items:flex-start;gap:20px}
.hxa .ob-top h1{font-size:24px;font-weight:600;letter-spacing:-.01em}
.hxa .ob-lead{color:var(--text-2);margin-top:6px}
.hxa .ob-meta{color:var(--text-3);font-size:12px;margin-top:4px}
.hxa .ob-talk{margin-left:auto;flex:none;border:1px solid var(--line-2);background:transparent;color:var(--text);border-radius:8px;padding:7px 14px;font-size:13px}
.hxa .ob-talk:hover{background:var(--hover)}
.hxa .ob-steps{display:flex;flex-wrap:wrap;gap:6px 16px;padding:12px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.hxa .ob-step{display:flex;align-items:center;gap:7px;color:var(--text-3);font-size:12.5px}
.hxa .ob-dot{width:9px;height:9px;border-radius:50%;border:1.5px solid var(--text-3);display:inline-block;flex:none}
.hxa .ob-now .ob-dot{border-color:var(--accent);background:var(--accent-soft)}
.hxa .ob-done{color:var(--text-2)}
.hxa .ob-done .ob-dot{border-color:var(--ok);background:var(--ok)}
.hxa .ob-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:34px;align-items:start}
.hxa .ob-col{display:flex;flex-direction:column;gap:10px;min-width:0}
.hxa .ob-col h2{font-size:13px;font-weight:600;color:var(--text-2);margin-top:8px}
.hxa .ob-empty{color:var(--text-3);font-size:13px}
.hxa .ob-docs,.hxa .ob-later{display:flex;flex-direction:column;gap:6px;font-size:13px}
.hxa .ob-docs li{display:flex;gap:10px;justify-content:space-between;padding:7px 10px;border:1px solid var(--line);border-radius:7px;color:var(--text-2)}
.hxa .ob-docs em{color:var(--text-3);font-style:normal;font-size:12px}
.hxa .ob-add-btn{position:relative;display:inline-flex;width:max-content;border:1px dashed var(--line-2);border-radius:8px;padding:7px 12px;font-size:13px;color:var(--text-2);cursor:pointer}
.hxa .ob-add-btn:hover{color:var(--text);border-color:var(--text-3)}
.hxa .ob-add-btn input{position:absolute;inset:0;opacity:0;cursor:pointer}
.hxa .ob-add-err{color:var(--err);font-size:12.5px}
.hxa .ob-add-ok{color:var(--ok);font-size:12.5px}
.hxa .ob-qs{display:flex;flex-direction:column;gap:8px}
.hxa .ob-qs li{border:1px solid var(--line);border-radius:8px;padding:10px 12px;display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--text-2)}
.hxa .ob-qs li.answered{opacity:.62}
.hxa .ob-q-head{display:flex;align-items:center;gap:8px}
.hxa .ob-q-head b{font-weight:600;color:var(--text)}
.hxa .ob-chip{margin-left:auto;font-size:11px;color:var(--text-3);border:1px solid var(--line);border-radius:999px;padding:1px 8px}
.hxa .ob-qs blockquote{margin:0;padding-left:10px;border-left:2px solid var(--line-2);color:var(--text-3)}
.hxa .ob-q-text{color:var(--text)}
.hxa .ob-q-path{font-size:11.5px;color:var(--text-3)}
.hxa .ob-group{display:flex;flex-direction:column;gap:5px;margin-bottom:8px}
.hxa .ob-group h3{font-size:12.5px;color:var(--text-3);font-weight:600}
.hxa .ob-item{border:1px solid var(--line);border-radius:7px;padding:8px 10px;font-size:13px;color:var(--text-2)}
.hxa .ob-item.asking{border-color:var(--accent)}
.hxa .ob-item-head{display:flex;gap:8px;align-items:baseline}
.hxa .ob-item-head b{color:var(--text);font-weight:500}
.hxa .ob-later li{font-size:13px;color:var(--text-2)}
.hxa .ob-kept{color:var(--text-3);font-size:12.5px}
@media (max-width:900px){.hxa .ob-cols{grid-template-columns:1fr}}
`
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
