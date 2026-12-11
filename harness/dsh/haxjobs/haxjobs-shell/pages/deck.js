// Plan 029 B3: the deck. What needs the person as a stack of cards they can swipe, with the action's effect behind
// it. The table entry and the local-choice store live in pages/views.js; everything here is a function, so the table can
// name the deck before this file runs.

    // ---- B3: the deck. What needs the person, as a stack you swipe, with the action's effect behind it. ----

    /** The primary answer of a consultation: the one marked primary, else the first. */
    function primaryAnswer(c) { const list = c?.answers ?? []; return list.find((a) => a.primary) ?? list[0] ?? null }
    /** The dismiss answer, when the card has one: the last answer that acts and is not the primary. */
    function dismissAnswer(c) {
      const first = primaryAnswer(c)
      const list = (c?.answers ?? []).filter((a) => a !== first && (a.reply || a.op?.name || a.open))
      return list.at(-1) ?? null
    }
    /** The cards the deck shows: today's consultations not answered and not put Later today, in their own order. */
    function deckCards(today, { sent = {}, choices = {}, day = todayKey() } = {}) {
      const list = Array.isArray(today?.consultations) ? today.consultations : []
      return list.filter((c) => c && c.id && !sent[c.id] && choices[viewKey('deck', c.id, day)] !== 'Later')
    }
    /** The rows of a SEND.md fields table: label and value only, no notes. */
    function sendRows(text) {
      const rows = []
      let inFields = false
      for (const line of String(text ?? '').split('\n')) {
        if (/^##\s+Fields/i.test(line)) { inFields = true; continue }
        if (!inFields) continue
        if (/^##\s/.test(line)) break
        const m = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|/)
        if (!m) continue
        const label = m[1]
        const value = m[2].replace(/`/g, '').trim()
        if (!value || /^-+$/.test(label) || /^field$/i.test(label)) continue
        rows.push({ label, value })
      }
      return rows
    }
    /** What the card's action will do: CV, answers and message, values only, no sources and no reasons. */
    function previewRows(papers) {
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const fields = sendRows(by['SEND.md'])
      const pick = (re) => fields.find((r) => re.test(r.label))?.value ?? null
      const rows = []
      const cv = pick(/^cv$/i) ?? pick(/curriculum|resume/i)
      if (cv) rows.push({ label: 'CV', value: String(cv).split('/').pop() })
      const rtw = pick(/right to work|sponsor/i)
      if (rtw) rows.push({ label: 'Right to work', value: rtw })
      const start = pick(/start|notice/i)
      if (start) rows.push({ label: 'Start', value: start })
      const money = pick(/salary|pay|rate/i)
      if (money) rows.push({ label: 'Pay', value: money })
      const answers = String(by['answers.md'] ?? '').split('\n').filter((l) => /^\s*[-*]\s+\S/.test(l))
      if (answers.length) rows.push({ label: 'Answers', value: `${answers.length} ready` })
      const message = String(by['cover.md'] ?? '').replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      if (message) rows.push({ label: 'Message', value: message.length > 90 ? `${message.slice(0, 88)}…` : message })
      return rows
    }
    /** The first line of a paper's text, for the preview's quiet fallback. */
    function previewNothing() { return [{ label: 'What goes out', value: 'Nothing is prepared yet.' }] }

    /** One card of the stack: kind, title, one line, when. No sources, no reasons. */
    function DeckCardBody({ c, motion: motionApi, whenStyle }) {
      const M = motionApi
      return h('div', { className: 'hj-card-body' },
        h('div', { className: 'hj-card-head' },
          h('span', { className: 'hj-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'hj-card-kind' }, c.kind_label ?? c.kind ?? 'Hax'),
          c.when || c.due ? (M ? h(M.motion.span, { className: 'hj-card-when', style: whenStyle }, c.when ?? when(c.due)) : h('span', { className: 'hj-card-when' }, c.when ?? when(c.due))) : null),
        h('h4', { className: 'hj-card-title' }, c.title),
        c.why ? h('p', { className: 'hj-card-why' }, c.why) : null)
    }

    /** The preview under the stack: three or four rows of what the action sends. */
    function DeckPreview({ appId }) {
      const [state, setState] = React.useState({ loading: true, rows: [] })
      React.useEffect(() => {
        let live = true
        setState({ loading: true, rows: [] })
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (!live) return; const rows = b.ok ? previewRows(b.data?.papers) : []; setState({ loading: false, rows: rows.length ? rows : previewNothing() }) })
          .catch(() => { if (live) setState({ loading: false, rows: previewNothing() }) })
        return () => { live = false }
      }, [appId])
      return h('div', { className: 'hj-deck-preview', role: 'status', 'aria-live': 'polite' },
        h('div', { className: 'hj-deck-preview-head' }, 'What this sends'),
        state.loading
          ? h(ViewWait, { text: 'Reading what would go out…' })
          : state.rows.map((r, i) => h('div', { className: 'hj-deck-row', key: i }, h('span', { className: 'hj-deck-k' }, r.label), h('span', { className: 'hj-deck-v' }, r.value))))
    }

    /** The deck itself. Reads today; Later lives in the one store; the op decides whether anything is sent. */
    function DeckView({ useCampaign, useViews }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const choices = useViews ? useViews((s) => s) : viewChoices.getSnapshot()
      const { motion, useMotionValue, useTransform, AnimatePresence } = motionLib()
      const [sent, setSent] = React.useState(() => loadSent())
      const [ops, setOps] = React.useState(() => loadOps())
      const [busy, setBusy] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [preview, setPreview] = React.useState(null)
      const [total, setTotal] = React.useState(null)
      const [left, setLeft] = React.useState(0)
      const [receipt, setReceipt] = React.useState(null)
      const [dir, setDir] = React.useState(1)
      const timer = React.useRef(null)
      const today = data.today
      const day = todayKey()
      const cards = deckCards(today, { sent, choices, day })
      React.useEffect(() => { if (total === null && today) setTotal(deckCards(today, { sent: {}, choices: {}, day }).length) }, [today])
      React.useEffect(() => () => clearTimeout(timer.current), [])
      const x = useMotionValue(0)
      const rotate = useTransform(x, [-220, 220], [-8, 8])
      const right = useTransform(x, [20, 110], [0, 1])
      const leftWord = useTransform(x, [-110, -20], [1, 0])
      const whenFade = useTransform(x, [-60, -12, 0, 12, 60], [0, 0, 1, 0, 0])
      const top = cards[0] ?? null
      const primary = top ? primaryAnswer(top) : null
      const dismiss = top ? dismissAnswer(top) : null
      if (!today) return h('div', { className: 'hj-wait' }, h(ViewWait, { text: 'Reading what needs you…' }))

      const finish = (c, a) => {
        if (a?.open) { setDossier({ id: c.app_id, title: c.title, focus: a.open }); return }
        setBusy(c.id); setError(null)
        const done = (undo) => {
          setSent(markSent(c.id)); setLeft((n) => n + 1)
          setReceipt({ id: c.id, title: c.title, label: a.label, at: new Date(), undo: undo ?? null })
          setBusy(null); refresh()
        }
        if (a?.op?.name) {
          callOp({ op: a.op.name, app_id: a.op.app_id ?? c.app_id }).then((out) => {
            if (out.kind === 'task') setOps(keepOp(c.id, { kind: 'task', op: a.op.name, app_id: a.op.app_id ?? c.app_id, sessionId: out.sessionId, title: out.title, result: out.result, card: c }))
            else { const next = keepOp(c.id, { kind: 'instant', op: a.op.name, app_id: a.op.app_id ?? c.app_id, said: out.said, undo: out.undo, card: c }); setOps(next) }
            done(out.undo)
          }).catch((e) => { setError(`${a.label} did not go through: ${String(e?.message ?? e)}`); setBusy(null); x.set(0) })
          return
        }
        if (!a?.reply) { setBusy(null); x.set(0); return }
        postAnswer(homeId() || undefined, a.reply).then(() => done(null)).catch((e) => { setError(String(e?.message ?? e)); setBusy(null); x.set(0) })
      }
      const doPrimary = () => { if (top && primary && !busy) { setDir(1); finish(top, primary) } }
      const doLater = () => {
        if (!top || busy) return
        setDir(-1)
        setViewChoice('deck', top.id, 'Later', { day }); setLeft((n) => n + 1)
        setReceipt({ id: top.id, title: top.title, label: 'Later', at: new Date(), undo: null })
        x.set(0)
      }
      const doDismiss = () => { if (top && dismiss && !busy) { setDir(-1); finish(top, dismiss) } }
      const undo = async () => {
        if (!receipt?.undo) return
        const o = ops[receipt.id]
        setBusy(receipt.id)
        try {
          await callOp({ op: receipt.undo, app_id: o?.app_id })
          setOps(keepOp(receipt.id, null)); setSent(unmarkSent(receipt.id)); setLeft((n) => Math.max(0, n - 1))
          setReceipt(null); refresh()
        } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(null) }
      }
      const startPreview = () => {
        clearTimeout(timer.current)
        timer.current = setTimeout(() => setPreview(top?.id ?? null), 400)
      }
      const stopPreview = () => { clearTimeout(timer.current); setPreview(null) }
      const onKey = (e) => {
        const tag = e.target?.tagName ?? ''
        if (/^(INPUT|TEXTAREA|BUTTON|A|SELECT)$/.test(tag) || e.target?.isContentEditable) return
        if (e.key === 'ArrowRight') { e.preventDefault(); doPrimary() }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); doLater() }
        else if (e.key === 'ArrowDown') { e.preventDefault(); if (dismiss) doDismiss() }
        else if (e.key === 'Enter') { e.preventDefault(); if (top) setDossier({ id: top.app_id, title: top.title }) }
        else return
      }
      const shown = total === null ? Math.min(left + 1, 4) : Math.min(left + 1, total)
      if (!cards.length) {
        return h('div', { className: 'hj-deck-empty' },
          receipt ? h('div', { className: 'hj-receipt-line' }, h('span', { className: 'hj-receipt-tick' }, '✓'), h('span', null, receipt.label === 'Later' ? `Later: ${receipt.title}` : `${receipt.label}: ${receipt.title}`), h('span', { className: 'hj-receipt-time' }, receipt.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), receipt.undo ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: busy === receipt.id }, 'Undo') : null) : null,
          h('p', null, 'Nothing needs you.'))
      }
      return h('div', { className: 'hj-deck', tabIndex: 0, onKeyDown: onKey, 'aria-label': `${cards.length} things need you`, role: 'group' },
        receipt ? h('div', { className: 'hj-receipt-line' }, h('span', { className: 'hj-receipt-tick' }, '✓'), h('span', null, receipt.label === 'Later' ? `Later: ${receipt.title}` : `${receipt.label}: ${receipt.title}`), h('span', { className: 'hj-receipt-time' }, receipt.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })), receipt.undo ? h('button', { type: 'button', className: 'hx-link', onClick: undo, disabled: busy === receipt.id }, 'Undo') : null) : null,
        h('div', { className: 'hj-deck-stack', onMouseEnter: startPreview, onMouseLeave: stopPreview, onFocus: startPreview, onBlur: stopPreview },
          h(AnimatePresence, { initial: false },
            cards.slice(0, 3).map((c, i) => {
              const isTop = i === 0
              return h(motion.div, {
                key: c.id,
                className: `hj-card${isTop ? ' hj-card-top' : ''}`,
                style: isTop ? { x, rotate } : undefined,
                initial: isTop ? false : { opacity: 0, y: 8, scale: 0.97 },
                animate: { opacity: 1 - i * 0.14, y: i * 10, scale: 1 - i * 0.03 },
                exit: { x: dir * 420, opacity: 0, transition: { duration: 0.22, ease: MOTION.ease } },
                transition: MOTION.enter,
                drag: isTop ? 'x' : false,
                dragConstraints: { left: 0, right: 0 },
                dragElastic: 0.6,
                dragSnapToOrigin: true,
                onDragEnd: isTop ? (_e, info) => {
                  const far = Math.abs(info.offset.x) > 100 || Math.abs(info.velocity.x) > 500
                  if (!far) return
                  if (info.offset.x > 0) doPrimary(); else doLater()
                } : undefined,
                'aria-hidden': isTop ? undefined : 'true',
              },
                isTop ? h(motion.span, { className: 'hj-swipe-right', style: { opacity: right }, 'aria-hidden': 'true' }, primary?.label ?? 'Go ahead') : null,
                isTop ? h(motion.span, { className: 'hj-swipe-left', style: { opacity: leftWord }, 'aria-hidden': 'true' }, 'Later') : null,
                h(DeckCardBody, { c, motion: isTop ? { motion } : null, whenStyle: isTop ? { opacity: whenFade } : undefined }))
            }))),
        h('div', { className: 'hj-deck-actions' },
          primary ? h('button', { type: 'button', className: 'hx-btn hx-primary', disabled: Boolean(busy), onClick: doPrimary }, primary.label) : null,
          h('button', { type: 'button', className: 'hx-btn', disabled: Boolean(busy), onClick: doLater }, 'Later'),
          dismiss ? h('button', { type: 'button', className: 'hx-btn hx-quiet', disabled: Boolean(busy), onClick: doDismiss }, dismiss.label) : (top ? h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: () => setDossier({ id: top.app_id, title: top.title }) }, 'Open it') : null)),
        error ? h('p', { className: 'hj-err', role: 'alert' }, error) : null,
        h('div', { className: 'hj-deck-foot' },
          h('span', { className: 'hj-deck-count' }, `${shown} of ${total ?? cards.length + left}`),
          h('span', { className: 'hj-deck-keys' }, '← later · → send · ↓ not this one · Enter opens it')),
        preview && top && preview === top.id ? h(DeckPreview, { appId: top.app_id }) : null,
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, focus: dossier.focus, onClose: () => setDossier(null) }) : null)
    }

