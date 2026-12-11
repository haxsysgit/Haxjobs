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
