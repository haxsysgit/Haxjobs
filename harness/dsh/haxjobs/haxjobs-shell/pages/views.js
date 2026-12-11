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
/* B4: roles, preview, schedule */
.hj-roles{display:flex;flex-direction:column;gap:1px}
.hj-roles-title{font-size:11.5px;letter-spacing:.07em;text-transform:uppercase;color:var(--ink3);font-weight:600;padding:2px 0 6px}
.hj-roles-row{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;padding:8px;border-radius:9px;text-align:left;color:var(--ink);min-width:0}
.hj-roles-row:hover{background:var(--sunk)}
.hj-tile{width:28px;height:28px;flex:none;border-radius:7px;border:1px solid var(--line2);background:var(--paper);display:grid;place-items:center;font-size:12.5px;font-weight:600;color:var(--ink2)}
.hj-roles-text{display:flex;flex-direction:column;min-width:0;gap:1px}
.hj-roles-text b{font-weight:600;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-roles-text span{font-size:12.5px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-roles-date{margin-left:auto;flex:none;font-size:12px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-preview{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:10px;background:var(--paper);overflow:hidden}
.hj-preview-group + .hj-preview-group{border-top:1px solid var(--line)}
.hj-preview-head{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:10px 12px;text-align:left;color:var(--ink)}
.hj-preview-head:hover{background:var(--sunk)}
.hj-preview-title{font-size:13.5px;font-weight:500;flex:none;min-width:64px}
.hj-preview-count{font-size:11.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-preview-head .hj-chev{margin-left:auto;color:var(--ink3);transition:transform .18s var(--ease, ease);display:inline-block}
.hj-preview-group.open .hj-chev{transform:rotate(90deg)}
.hj-preview-line{margin:0;padding:0 12px 10px 86px;font-size:13px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hj-preview-body{padding:0 12px 10px 86px;display:grid;gap:4px}
.hj-preview-body p{margin:0;font-size:13px;color:var(--ink2);line-height:1.45}
.hj-preview-q{display:block;color:var(--ink3);font-size:12.5px}
.hj-preview-empty,.hj-schedule-empty{color:var(--ink3);font-size:13.5px;padding:2px 0}
.hj-schedule{display:flex;flex-direction:column;gap:1px}
.hj-schedule-row{display:flex;gap:14px;width:100%;border:0;background:none;padding:9px 8px;border-radius:9px;text-align:left;color:var(--ink);min-width:0}
.hj-schedule-row:hover{background:var(--sunk)}
.hj-schedule-when{flex:none;width:88px;font-size:12.5px;color:var(--ink3);font-variant-numeric:tabular-nums}
.hj-schedule-row.is-today .hj-schedule-when{color:var(--accent-text, var(--accent));font-weight:600}
.hj-schedule-row.is-late .hj-schedule-when{color:var(--due)}
.hj-schedule-what{display:flex;flex-direction:column;min-width:0;gap:1px}
.hj-schedule-what b{font-weight:500;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-schedule-what span{font-size:12.5px;color:var(--ink3);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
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
      roles: {
        waiting: 'Bringing the roles up…',
        parse: (code) => parseRolesList(code),
        View: RolesView,
      },
      pack: {
        waiting: 'Reading the pack…',
        parse: (code) => parsePack(code),
        View: PackView,
      },
      preview: {
        waiting: 'Reading what would go out…',
        parse: (code, meta) => parsePreview(code, meta),
        View: PreviewView,
      },
      schedule: {
        waiting: 'Checking the dates…',
        parse: (code, meta) => parseSchedule(code, meta),
        View: ScheduleView,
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
    shape.parseRolesList = parseRolesList
    shape.parsePreview = parsePreview
    shape.parsePack = parsePack
    shape.parseSchedule = parseSchedule
    shape.scheduleRows = scheduleRows
    shape.previewGroups = previewGroups
    shape.answerPairs = answerPairs

    // ---- B4: a short list of roles, what would go out, and the dates that matter. ----

    /** A `roles` fence: an optional "# Title" first line, then app ids one per line, at most eight. */
    function parseRolesList(code) {
      const lines = String(code ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
      let title = ''
      if (lines[0]?.startsWith('#')) title = lines.shift().replace(/^#+\s*/, '').trim()
      const ids = lines.map((l) => l.replace(/^[-*]\s*/, '')).filter((x) => isRoleId(x))
      const unique = [...new Set(ids)].slice(0, 8)
      return unique.length ? { title, ids: unique } : null
    }

    /** A `preview` fence: one app id, and optionally a meta word naming one group. */
    function parsePreview(code, meta) {
      const first = String(code ?? '').trim().split(/\s+/)[0] ?? ''
      if (!isRoleId(first)) return null
      const group = ['cv', 'answers', 'message'].includes(String(meta ?? '').trim().toLowerCase()) ? String(meta).trim().toLowerCase() : null
      return { appId: first, group }
    }

    /** A `schedule` fence: a number of days (body or meta), two by default; junk is not a schedule. */
    function parseSchedule(code, meta) {
      const body = String(code ?? '').trim()
      const m = (body || String(meta ?? '')).match(/^\s*(\d{1,2})\s*$/)
      if (!m && body !== '') return null
      const days = m ? Math.min(31, Math.max(1, Number(m[1]))) : 2
      return { days }
    }

    /** The dates that matter in the next `days` days: deadlines and interviews, soonest first, overdue kept. */
    function scheduleRows(next, { days = 2, now = new Date() } = {}) {
      const end = new Date(now)
      end.setDate(end.getDate() + days)
      end.setHours(23, 59, 59, 999)
      const start = new Date(now)
      start.setHours(0, 0, 0, 0)
      const rows = (Array.isArray(next?.steps) ? next.steps : [])
        .filter((s) => s && s.due)
        .map((s) => {
          const at = new Date(s.due)
          const today = !Number.isNaN(at.getTime()) && at.toDateString() === now.toDateString()
          return { id: `${s.app_id}:${s.step}`, app_id: s.app_id, at, due: s.due, when: when(s.due), step: shortStep(s.step), today, overdue: at < now && !today }
        })
        .filter((r) => !Number.isNaN(r.at.getTime()) && r.at >= start && r.at <= end)
        .sort((a, b) => a.at - b.at)
      return rows.slice(0, 8)
    }

    /** A role's answers.md as question and answer pairs, claims stripped: values only. */
    function answerPairs(text) {
      const clean = (line) => String(line ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      const body = String(text ?? '')
      const headings = /^## /m.test(body)
      const pairs = []
      let question = ''
      let skip = false
      for (const raw of body.split('\n')) {
        const line = clean(raw)
        if (!line) continue
        if (line.startsWith('#')) {
          if (line.startsWith('## ')) {
            question = line.slice(3).trim()
            skip = /^questions? for (the )?owner/i.test(question)
          }
          continue
        }
        if (skip) continue
        if (question) { pairs.push({ q: question, a: line }); question = '' }
        else if (!headings) pairs.push({ q: '', a: line })
      }
      return pairs
    }

    /** The groups a preview shows: CV, answers and message, values only. */
    function previewGroups(papers) {
      const by = Object.fromEntries((papers ?? []).map((p) => [p.name, p.text]))
      const fields = sendRows(by['SEND.md'])
      const pick = (re) => fields.find((r) => re.test(r.label))?.value ?? null
      const cv = pick(/^cv$/i) ?? pick(/curriculum|resume/i)
      const answers = answerPairs(String(by['answers.md'] ?? '').replace(/^\s*[-*]\s+/gm, ''))
      const message = String(by['cover.md'] ?? '').replace(/^#.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
      const groups = [
        { id: 'cv', title: 'CV', rows: cv ? [String(cv).split('/').pop()] : [] },
        { id: 'answers', title: 'Answers', rows: answers.slice(0, 6) },
        { id: 'message', title: 'Message', rows: message ? [message.length > 220 ? `${message.slice(0, 218)}…` : message] : [] },
      ]
      return groups.filter((g) => g.rows.length)
    }

    /** The roles view: two-line rows, a first-letter tile, the date on the right; a row opens the dossier. */
    function RolesView({ value, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const index = data?.roles?.roles ?? {}
      const { motion } = motionLib()
      const [dossier, setDossier] = React.useState(null)
      return h('div', { className: 'hj-roles' },
        value.title ? h('div', { className: 'hj-roles-title' }, value.title) : null,
        value.ids.map((id, i) => {
          const r = index[id] ?? {}
          const company = r.company ?? ''
          const role = r.role ?? roleTitle(id)
          const date = r.first_seen_at ? new Date(r.first_seen_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
          return h(motion.div, { key: id, initial: { opacity: 0, x: -4 }, animate: { opacity: 1, x: 0 }, transition: { delay: Math.min(i, 8) * MOTION.stagger, ...MOTION.fast } },
            h('button', { type: 'button', className: 'hj-roles-row', onClick: () => setDossier({ id, title: company ? `${company}, ${role}` : role }) },
              h('span', { className: 'hj-tile', 'aria-hidden': 'true' }, (company || role || '?').slice(0, 1).toUpperCase()),
              h('span', { className: 'hj-roles-text' }, h('b', null, company || roleTitle(id)), company && role ? h('span', null, role) : null),
              date ? h('span', { className: 'hj-roles-date' }, date) : null))
        }),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }

    /** What would go out: CV, answers, message, each a row that opens. Values only. */
    /** Plan 015: a `pack` fence, one role's score, pieces, company facts and the reader's doubts. */
    function parsePack(code) {
      const first = String(code ?? '').trim().split(/\s+/)[0] ?? ''
      return isRoleId(first) ? { appId: first } : null
    }

    function PackView({ value }) {
      const [pack, setPack] = React.useState(null)
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(value.appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setPack(b.ok ? b.data?.pack ?? {} : {}) })
          .catch(() => { if (live) setPack({}) })
        return () => { live = false }
      }, [value.appId])
      if (pack === null) return h(ViewWait, { text: 'Reading the pack…' })
      const score = pack.score
      const cv = pack.cv
      if (!score && !cv) return h('p', { className: 'hj-preview-empty' }, 'This role has no pack yet.')
      const pieces = pack.plan?.pieces ?? []
      const pieceRows = pieces.slice(0, 8).map((p) => h('p', { key: p.id }, h('span', { className: 'hj-preview-q' }, p.route + ': '), p.question))
      const doubtRows = (pack.read?.sections ?? []).filter((s) => s.doubt || s.interview_question).slice(0, 8)
        .map((s) => h('p', { key: s.question }, h('span', { className: 'hj-preview-q' }, s.question), h('span', null, [s.doubt, s.interview_question].filter(Boolean).join(' / '))))
      const scoreHead = h('div', { className: 'hj-preview-head' },
        h('span', { className: 'hj-preview-title' }, score ? `${score.verdict} ${score.score}, ${score.class}` : 'Packed'),
        h('span', { className: 'hj-preview-count' }, score?.profile ?? ''))
      const readerHead = h('div', { className: 'hj-preview-head' },
        h('span', { className: 'hj-preview-title' }, 'The reader'),
        h('span', { className: 'hj-preview-count' }, String(pack.read?.sections?.length ?? 0)))
      return h('div', { className: 'hj-preview' },
        h('div', { className: 'hj-preview-group open' }, scoreHead,
          h('div', { className: 'hj-preview-body' }, h('p', null, cv?.cv_note ?? 'The CV is not planned yet.'), ...pieceRows)),
        h('div', { className: 'hj-preview-group' }, readerHead,
          h('div', { className: 'hj-preview-body' }, ...doubtRows)))
    }

    function PreviewView({ value }) {
      const { motion, AnimatePresence } = motionLib()
      const [groups, setGroups] = React.useState(null)
      const [open, setOpen] = React.useState({})
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(value.appId)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setGroups(b.ok ? previewGroups(b.data?.papers) : []) })
          .catch(() => { if (live) setGroups([]) })
        return () => { live = false }
      }, [value.appId])
      if (groups === null) return h(ViewWait, { text: 'Reading what would go out…' })
      const shown = value.group ? groups.filter((g) => g.id === value.group) : groups
      if (!shown.length) return h('p', { className: 'hj-preview-empty' }, 'Nothing is prepared for this one yet.')
      return h('div', { className: 'hj-preview' }, shown.map((g) => h('div', { key: g.id, className: `hj-preview-group${open[g.id] ? ' open' : ''}` },
        h('button', { type: 'button', className: 'hj-preview-head', 'aria-expanded': Boolean(open[g.id]), onClick: () => setOpen({ ...open, [g.id]: !open[g.id] }) },
          h('span', { className: 'hj-preview-title' }, g.title),
          h('span', { className: 'hj-preview-count' }, g.rows.length === 1 && g.id !== 'answers' ? '' : `${g.rows.length}`),
          h('span', { className: 'hj-chev', 'aria-hidden': 'true' }, '›')),
        h(AnimatePresence, { initial: false }, open[g.id]
          ? h(motion.div, { key: 'body', initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 }, transition: MOTION.enter, style: { overflow: 'hidden' } },
            h('div', { className: 'hj-preview-body' }, g.rows.map((r, i) => h('p', { key: i }, typeof r === 'object' && r ? [r.q ? h('span', { key: 'q', className: 'hj-preview-q' }, r.q) : null, h('span', { key: 'a' }, r.a)] : r))))
          : h(motion.p, { key: 'line', className: 'hj-preview-line', initial: { opacity: 0 }, animate: { opacity: 1 }, transition: MOTION.fast }, typeof g.rows[0] === 'object' && g.rows[0] ? g.rows[0].a : g.rows[0])))))
    }

    /** The dates that matter: soonest first, today in blue, a row opens the role's dossier. */
    function ScheduleView({ value, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const [dossier, setDossier] = React.useState(null)
      const rows = scheduleRows(data?.next, { days: value.days })
      if (!rows.length) return h('p', { className: 'hj-schedule-empty' }, 'Nothing has a date in this window.')
      return h('div', { className: 'hj-schedule' },
        rows.map((r) => h('button', {
          key: r.id, type: 'button', className: `hj-schedule-row${r.today ? ' is-today' : ''}${r.overdue ? ' is-late' : ''}`,
          onClick: () => setDossier({ id: r.app_id, title: roleName(r.app_id, data?.roles?.roles) }),
        },
          h('span', { className: 'hj-schedule-when' }, r.when),
          h('span', { className: 'hj-schedule-what' }, h('b', null, roleName(r.app_id, data?.roles?.roles)), r.step ? h('span', null, r.step) : null))),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, onClose: () => setDossier(null) }) : null)
    }
