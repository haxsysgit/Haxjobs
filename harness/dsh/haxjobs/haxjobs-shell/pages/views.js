// Plan 029 B2: the view table. Hax writes a fenced block; the language names a view, which is drawn from live data
// through GET /haxjobs/read. Hax names things by id and never writes what a view shows, so a view cannot show anything
// Hax made up. One wrapper gives every view the same manners: a quiet placeholder while the fence is still streaming,
// the plain code block when the body is junk, the plain code block again if the view throws, and one enter animation.
// Local choices (a deck card put Later, a choice already answered) live in one store, `haxjobs.views.v1`.

    const VIEW_KEY = 'haxjobs.views.v1'
    const viewSeen = new Set()
    const VIEW_CSS = `
.hj-view{margin:0;padding:0}
.hj-wait{display:flex;align-items:center;gap:8px;min-height:34px;padding:2px 0;color:var(--muted);font-size:13.5px}
.hj-view > .hj-objects{margin:2px 0}
.hj-view > .hj-choice{margin:2px 0}
/* B3: the deck */
.hj-deck{display:flex;flex-direction:column;gap:12px;outline:none}
.hj-deck:focus-visible{outline:2px solid var(--accent);outline-offset:4px;border-radius:14px}
.hj-deck-stack{position:relative;height:196px}
.hj-card{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;background:var(--paper);border:1px solid var(--line2);border-radius:14px;padding:16px 18px;box-shadow:var(--shadow);overflow:hidden;cursor:grab}
.hj-card:active{cursor:grabbing}
.hj-card-top{z-index:3}
.hj-card-top + .hj-card{z-index:2}
.hj-card-top + .hj-card + .hj-card{z-index:1}
.hj-card-body{display:flex;flex-direction:column;gap:6px;min-height:0}
.hj-card-head{display:flex;align-items:center;gap:8px}
.hj-dot{width:7px;height:7px;border-radius:50%;background:var(--accent);flex:none}
.hj-card-kind{font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600}
.hj-card-when{margin-left:auto;font-size:12.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-card-title{font-family:var(--serif);font-size:19px;line-height:1.3;font-weight:600;margin:2px 0 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hj-card-why{font-size:13.5px;line-height:1.45;color:var(--ink2);margin:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hj-swipe-right,.hj-swipe-left{position:absolute;top:18px;font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;pointer-events:none}
.hj-swipe-right{right:18px;color:var(--accent-text)}
.hj-swipe-left{left:18px;color:var(--ink3)}
.hj-deck-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.hj-deck-foot{display:flex;align-items:center;gap:12px;color:var(--ink3);font-size:12px}
.hj-deck-count{font-variant-numeric:tabular-nums}
.hj-deck-keys{margin-left:auto;color:var(--ink3)}
.hj-deck-preview{border:1px solid var(--line);border-radius:12px;background:var(--sunk);padding:10px 12px;display:grid;gap:5px}
.hj-deck-preview-head{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600}
.hj-deck-row{display:flex;gap:12px;font-size:13px;color:var(--ink2);min-width:0}
.hj-deck-k{flex:none;width:92px;color:var(--ink3)}
.hj-deck-v{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-deck-empty{display:flex;flex-direction:column;gap:6px;color:var(--ink3);font-size:14px;padding:6px 0}
.hj-receipt-line{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink2);padding:2px 0;min-width:0}
.hj-receipt-line > span:nth-child(2){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-receipt-tick{color:var(--accent);flex:none}
.hj-receipt-time{margin-left:auto;color:var(--ink3);font-variant-numeric:tabular-nums;flex:none}
`

    function loadViewChoices() {
      try {
        const v = JSON.parse(globalThis.localStorage?.getItem(VIEW_KEY) ?? '{}')
        return v && typeof v === 'object' && !Array.isArray(v) ? v : {}
      } catch { return {} }
    }
    const viewChoices = createStore(loadViewChoices())
    /** The one key for a local choice: the kind, the id, and the day (the deck's Later comes back tomorrow). */
    function viewKey(kind, id, day = todayKey()) { return `${kind}:${id}:${day}` }
    /** Reads a local choice; `ever` is for answers that outlive the day (a choice Hax asked). */
    function viewChoice(kind, id, { day = todayKey() } = {}) { return viewChoices.getSnapshot()[viewKey(kind, id, day)] ?? null }
    /** Writes or clears one local choice; null clears, so Undo is one call. */
    function setViewChoice(kind, id, value, { day = todayKey() } = {}) {
      const all = { ...viewChoices.getSnapshot() }
      const key = viewKey(kind, id, day)
      if (value == null) delete all[key]
      else all[key] = value
      viewChoices.set(all)
      try { globalThis.localStorage?.setItem(VIEW_KEY, JSON.stringify(all)) } catch {}
    }

    /** The role ids in a `role` fence: one per line, or a JSON list; anything else is dropped. */
    function parseRoleIds(code) {
      const text = String(code ?? '').trim()
      let items = []
      try { const j = JSON.parse(text); items = Array.isArray(j) ? j : [j?.app_id ?? j] } catch { items = text.split(/[\s,]+/) }
      return [...new Set(items.map((x) => String(x ?? '').trim()).filter((x) => isRoleId(x)))].slice(0, 6)
    }

    /** A `choice` fence: a question and two to five answers. JSON, or the question then "- answer" lines. */
    function parseChoice(code) {
      const text = String(code ?? '').trim()
      let question = ''
      let options = []
      try {
        const j = JSON.parse(text)
        question = typeof j?.question === 'string' ? j.question.trim() : ''
        options = Array.isArray(j?.options) ? j.options : []
      } catch {
        for (const line of text.split('\n')) {
          const m = line.match(/^\s*[-*]\s+(.+)$/)
          if (m) options.push(m[1])
          else if (line.trim() && !options.length) question = question ? `${question} ${line.trim()}` : line.trim()
        }
      }
      options = [...new Set(options.map((o) => String(typeof o === 'object' && o ? (o.label ?? o.text ?? '') : o).trim()).filter(Boolean))].slice(0, 5)
      return options.length >= 2 ? { question, options } : null
    }

    /** The hash a choice is remembered by: the chat and the question's own words. */
    function choiceId(sessionId, code) {
      let x = 0
      for (const ch of `${sessionId}\n${code}`) x = (Math.imul(x, 31) + ch.charCodeAt(0)) | 0
      return `${sessionId}:${(x >>> 0).toString(36)}`
    }

    /** A quiet one-line placeholder while the fence is still arriving; TextShimmer when DSH has it. */
    function ViewWait({ text }) {
      let P = null
      try { P = require('@deepseek-ai/dsh-client-ui-primitives') } catch {}
      return h('div', { className: 'hj-wait' },
        P && P.TextShimmer ? h(P.TextShimmer, { active: true }, text) : h('span', { className: 'hx-scan' }, text))
    }

    /** A view that throws shows the plain code block for that fence, never the page. */
    let ViewBoundary = null
    function viewBoundary() {
      if (ViewBoundary) return ViewBoundary
      ViewBoundary = class ViewBoundary extends React.Component {
        constructor(props) { super(props); this.state = { failed: false } }
        static getDerivedStateFromError() { return { failed: true } }
        componentDidCatch(error) { console.warn('haxjobs: a view failed, so its block shows', error) }
        render() { return this.state.failed ? this.props.fallback : this.props.children }
      }
      return ViewBoundary
    }

    /** The one shell every view sits in: the theme pair, the enter once, the Motion setting. */
    function ViewShell({ lang, seen, useMotion, children }) {
      const { motion } = motionLib()
      const mode = useMotion ? useMotion((m) => m) : 'Full'
      return h(MotionRoot, { pref: mode },
        h(motion.div, {
          className: `hx-theme hj-view hj-view-${lang}`,
          'data-view': lang,
          initial: seen ? false : { opacity: 0, y: MOTION.rise },
          animate: { opacity: 1, y: 0 },
          transition: MOTION.enter,
        }, children))
    }

    /** The role view: one card per id, where it stands and the way in. */
    function RoleView({ value, useCampaign }) {
      return h('div', { className: 'hj-objects' }, value.ids.map((id) => h(RoleObject, { key: id, id, useCampaign })))
    }

    /** The choice view: the question and its buttons; the answer is the person's reply and is remembered. */
    function ChoiceView({ value, code, sessionId, useViews }) {
      const all = useViews ? useViews((s) => s) : viewChoices.getSnapshot()
      const id = choiceId(sessionId ?? '', String(code ?? ''))
      const key = viewKey('choice', id, '*')
      const chosen = all[key] ?? null
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const pick = async (text) => {
        if (chosen || busy) return
        setBusy(true); setError(null)
        try {
          await sendToHax(sessionId, text)
          setViewChoice('choice', id, text, { day: '*' })
        } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
      }
      return h('div', { className: 'hj-choice', role: 'group', 'aria-label': value.question || 'Hax asks' },
        value.question ? h('p', { className: 'hj-choice-q' }, value.question) : null,
        h('div', { className: 'hj-actions' }, value.options.map((o) => h('button', {
          key: o, type: 'button', className: `hx-btn${chosen === o ? ' hx-primary' : ''}`, disabled: Boolean(chosen) || busy, 'aria-pressed': chosen === o, onClick: () => pick(o),
        }, o))),
        chosen ? h('p', { className: 'hx-faint' }, 'Sent to Hax.') : null,
        error ? h('p', { className: 'hj-err', role: 'alert' }, error) : null)
    }

    /**
     * The table: every fenced block Hax can draw. `parse(code, meta)` returns a value, or null for the code block;
     * `View` draws the value. Later slices add deck, roles, preview and schedule here and nothing else changes.
     */
    const VIEW_TABLE = {
      role: {
        waiting: 'Bringing up the role…',
        parse: (code) => { const ids = parseRoleIds(code); return ids.length ? { ids } : null },
        View: RoleView,
      },
      choice: {
        waiting: 'Writing the question…',
        parse: (code) => parseChoice(code),
        View: ChoiceView,
      },
      deck: {
        waiting: 'Gathering what needs you…',
        parse: () => ({}),
        View: DeckView,
      },
    }

    /** The one layer every language shares: placeholder, parse, boundary, enter. */
    function ViewLayer(props) {
      const entry = VIEW_TABLE[props.lang]
      if (!entry) return props.children
      const key = `${props.lang}\u0000${String(props.code ?? '')}`
      const [seen] = React.useState(() => {
        const before = viewSeen.has(key)
        viewSeen.add(key)
        return before
      })
      const value = React.useMemo(() => {
        try { return entry.parse(String(props.code ?? ''), props.meta) } catch { return null }
      }, [props.code, props.meta])
      if (props.streaming) return h(ViewShell, { lang: props.lang, seen, useMotion: props.useMotion },
        h(ViewWait, { text: entry.waiting }))
      if (value == null) return props.children
      const Boundary = viewBoundary()
      return h(Boundary, { fallback: props.children },
        h(ViewShell, { lang: props.lang, seen, useMotion: props.useMotion }, h(entry.View, { ...props, value })))
    }

    // What the tests and the other pages may ask the table.
    shape.views = () => Object.keys(VIEW_TABLE)
    shape.parseView = (lang, code, meta) => {
      const entry = VIEW_TABLE[lang]
      if (!entry) return undefined
      try { return entry.parse(String(code ?? ''), meta) } catch { return null }
    }
    shape.viewKey = viewKey
    shape.viewChoices = () => viewChoices.getSnapshot()
    shape.setViewChoice = setViewChoice
    shape.deckCards = deckCards
    shape.primaryAnswer = primaryAnswer
    shape.dismissAnswer = dismissAnswer
    shape.sendRows = sendRows
    shape.previewRows = previewRows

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
