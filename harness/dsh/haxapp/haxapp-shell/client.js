// haxapp-shell, Client half (Plan 017a S5): HaxApp's front door.
//
// A classic module for window.__ModuleLoader__, like harness/dsh/hax/hax-label/client.js. It registers, the way DSH's
// own Schedule plugin does (017a learning.md, S1 (a)):
// - a page in the window's `main` seat under the key `haxapp`;
// - an entry in the sidebar's panel list (`sidebar.panellist`, id `haxapp`) that opens it;
// - then opens the page once at start with `layout.selectPanel('haxapp')`. The chat stays one click away: choosing a
//   session or New Session in the sidebar goes back to it (S1 gate (b)).
//
// Data: only GET /haxapp/read?q=brief|next|people (haxapp-data, S3). Nothing here writes, sends or submits. The held
// list and the call key come from the host half's page global `__HAXAPP_CONFIG__`.
//
// The look is the one the owner approved on the S4 sample (deliverables/017a-app-profile-and-shell/s4-sample.html):
// the mockup's dark palette, scoped under `.hxa` so it touches nothing else in the window.
window.__ModuleLoader__.load({
  id: '@local/dsh-haxapp-shell',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const PANEL = 'haxapp'
    const NS = 'haxapp'

    // ---- shaping: plain functions, tested in harness/dsh/haxapp/test/haxapp-shell.test.mjs ----

    /** An app_id as words: the date dropped, the first letter capitalised. */
    function humanise(appId) {
      const words = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-').filter(Boolean).join(' ')
      return words.charAt(0).toUpperCase() + words.slice(1)
    }

    /** A watch-tower inbox line ("Company: Role | Place | ...") as its parts. */
    function inboxRole(entry) {
      const parts = String(entry?.line ?? '').split(' | ')
      const head = parts[0] ?? ''
      const at = head.indexOf(': ')
      return {
        company: at > 0 ? head.slice(0, at) : head,
        role: at > 0 ? head.slice(at + 2) : '',
        place: parts[1] ?? '',
        url: entry?.url ?? '',
      }
    }

    /** Held means: a role still to send whose app_id starts with a held prefix. Never a reply or an interview. */
    function isHeld(step, held) {
      if (!step || step.state !== 'to_send') return false
      return (held ?? []).some((rule) => String(step.app_id ?? '').startsWith(rule.match))
    }

    /** The Waiting for you list: groups in order, empty ones left out, held roles folded and counted apart. */
    function waiting({ next, brief, held }) {
      const steps = next?.steps ?? []
      const groups = []
      const replies = steps.filter((s) => s.state === 'replied')
      if (replies.length) groups.push({ id: 'replies', title: 'Replies and interviews', items: replies })
      const inbox = (next?.inbox?.roles ?? []).map(inboxRole)
      if (inbox.length) groups.push({ id: 'inbox', title: 'New roles not scored', items: [{ kind: 'inbox', roles: inbox }] })
      const mail = brief?.mail?.to_decide ?? 0
      if (mail > 0) groups.push({ id: 'mail', title: 'Mail', items: [{ kind: 'mail', n: mail }] })
      const questions = brief?.questions ?? []
      if (questions.length) groups.push({ id: 'questions', title: 'Questions from the last handoff', items: questions })
      const toSend = steps.filter((s) => s.state === 'to_send')
      const heldSteps = toSend.filter((s) => isHeld(s, held))
      const open = toSend.filter((s) => !isHeld(s, held))
      if (open.length) groups.push({ id: 'to_send', title: 'Roles to send', items: open })
      const count = groups.reduce((n, g) => n + g.items.length, 0)
      return { groups, held: heldSteps, count }
    }

    /** The sidebar's numbers, from the same reads. */
    function counts({ next, brief, people, held }) {
      const steps = next?.steps ?? []
      return {
        waiting: waiting({ next, brief, held }).count,
        roles: brief?.roles?.total ?? 0,
        people: (people?.contacts ?? []).length,
        replies: steps.filter((s) => s.state === 'replied').length,
        sent_no_reply: steps.filter((s) => s.state === 'waiting').length,
        on_hold: steps.filter((s) => isHeld(s, held)).length,
      }
    }

    function when(due) {
      if (!due) return ''
      const d = new Date(/T\d\d:\d\d$/.test(due) ? due : due)
      if (Number.isNaN(d.getTime())) return due
      const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      return /T00:00(:00)?Z?$/.test(due) ? `by ${day}` : `${day}, ${String(due).slice(11, 16)}`
    }

    const shape = { humanise, inboxRole, isHeld, waiting, counts, when }

    // Set in apply: hands `main` back to the chat. DSH returns to the chat only when a session opens, which "New
    // session" does not do with no workspace chosen (seen live, 2026-11-24), so the page offers it itself.
    let toChat = () => {}

    // ---- data ----

    async function read(q) {
      const res = await fetch(`/haxapp/read?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })
      const body = await res.json()
      if (!body.ok) throw new Error(body.error || `read ${q} failed`)
      return body.data
    }

    function useCampaign() {
      const [state, setState] = React.useState({ loading: true })
      React.useEffect(() => {
        let live = true
        Promise.all([read('brief'), read('next'), read('people')])
          .then(([brief, next, people]) => { if (live) setState({ brief, next, people, at: new Date() }) })
          .catch((error) => { if (live) setState({ error: String(error.message || error) }) })
        return () => { live = false }
      }, [])
      return state
    }

    function config() {
      const c = globalThis.__HAXAPP_CONFIG__
      return { held: Array.isArray(c?.held) ? c.held : [], callKey: c?.callKey ?? null }
    }

    // ---- view ----

    const CSS = `
.hxa{--bg:#0e0f11;--side:#121316;--panel:#16171b;--panel-2:#1b1c21;--hover:#1f2026;--line:#24262c;--line-2:#2e3037;--text:#e4e5e9;--text-2:#a3a6ae;--text-3:#6c707a;--accent:#4c7dff;--wait:#f2a93b;--wait-soft:rgba(242,169,59,.12);--stale:#b48cf2;--mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
 position:relative;width:100%;height:100%;min-height:0;display:flex;background:var(--bg);color:var(--text);font:13px/1.45 Inter,system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;overflow:hidden}
.hxa *{box-sizing:border-box}
.hxa .side{width:228px;flex:none;background:var(--side);border-right:1px solid var(--line);display:flex;flex-direction:column;padding:12px 8px;overflow-y:auto}
.hxa .ws{display:flex;align-items:center;gap:8px;padding:4px 8px 12px}
.hxa .logo{width:20px;height:20px;border-radius:5px;background:var(--accent);display:grid;place-items:center;font-weight:600;font-size:11px;color:#fff}
.hxa .ws span{color:var(--text-3);margin-left:auto;font-size:12px}
.hxa .cmd{display:flex;align-items:center;gap:8px;margin:0 4px 12px;padding:6px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-3)}
.hxa kbd{margin-left:auto;font:500 10.5px var(--mono);color:var(--text-3);border:1px solid var(--line-2);border-bottom-width:2px;border-radius:4px;padding:0 4px;background:var(--panel)}
.hxa .nav button{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:9px;width:100%;padding:5px 8px;border-radius:5px;color:var(--text-2);cursor:pointer}
.hxa .nav button:hover{background:var(--hover);color:var(--text)}
.hxa .nav button.on{background:var(--panel-2);color:var(--text)}
.hxa .nav .n{margin-left:auto;font-size:12px;color:var(--text-3)}
.hxa .nav .n.wait{color:var(--wait)}
.hxa .nav .later{margin-left:auto;font:10.5px var(--mono);color:var(--text-3)}
.hxa .grp{margin:16px 8px 4px;font-size:11.5px;color:var(--text-3)}
.hxa .foot{margin-top:auto;padding:10px 8px 2px;border-top:1px solid var(--line);color:var(--text-3);font-size:12px;line-height:1.6}
.hxa .main{flex:1;display:flex;flex-direction:column;min-width:0}
.hxa .top{height:46px;flex:none;display:flex;align-items:center;gap:12px;padding:0 18px;border-bottom:1px solid var(--line)}
.hxa .top h1{font-size:13.5px;font-weight:600;margin:0}
.hxa .top .sub{color:var(--text-3)}
.hxa .list{flex:1;overflow-y:auto;padding:14px 18px 40px}
.hxa .wrap{max-width:820px}
.hxa .sec{display:flex;gap:8px;margin:18px 2px 8px;font-size:12px;color:var(--text-3)}
.hxa .sec:first-child{margin-top:4px}
.hxa .card{background:var(--panel);border:1px solid var(--line);border-radius:10px;margin-bottom:8px;padding:12px 14px}
.hxa .card.wait{border-color:rgba(242,169,59,.35)}
.hxa .row{display:flex;gap:10px;align-items:flex-start}
.hxa .kind{font-size:11.5px;color:var(--text-3);margin-bottom:2px}
.hxa .title{font-weight:600;font-size:13.5px}
.hxa .line{color:var(--text-2);margin-top:3px}
.hxa .when{margin-left:auto;flex:none;font-size:11.5px;padding:1px 8px;border-radius:10px;background:var(--panel-2);color:var(--text-2);white-space:nowrap}
.hxa .card.wait .when{background:var(--wait-soft);color:var(--wait)}
.hxa .rows{margin:6px 0 0;padding:0;list-style:none}
.hxa .rows li{display:flex;gap:10px;padding:4px 0;border-top:1px solid var(--line);font-size:12.5px;color:var(--text-2)}
.hxa .rows li:first-child{border-top:none}
.hxa .rows li b{color:var(--text);font-weight:500}
.hxa .rows li .r{margin-left:auto;color:var(--text-3)}
.hxa .held{display:flex;gap:10px;padding:10px 14px;border:1px dashed var(--line-2);border-radius:10px;color:var(--text-3);font-size:12.5px;margin-top:18px}
.hxa .held b{color:var(--text-2);font-weight:500}
.hxa .empty{color:var(--text-3);padding:24px 2px}
.hxa .err{color:#eb5757;padding:24px 2px}
`

    const VIEWS = [
      { id: 'chat', label: 'Chat', action: () => toChat() },
      { id: 'waiting', label: 'Waiting for you', count: 'waiting', wait: true },
      { id: 'running', label: 'Running', later: '017b' },
      { id: 'stale', label: 'Stale', later: '017e' },
      { group: 'Campaign' },
      { id: 'roles', label: 'Roles', count: 'roles' },
      { id: 'people', label: 'People', count: 'people' },
      { id: 'writing', label: 'Writing', later: '017c' },
      { id: 'cvs', label: 'CVs', later: '017d' },
      { id: 'sprint', label: 'Sprint', later: '014' },
      { group: 'Views' },
      { id: 'replies', label: 'Replies and interviews', count: 'replies' },
      { id: 'sent', label: 'Sent, no reply', count: 'sent_no_reply' },
      { id: 'held', label: 'On hold', count: 'on_hold' },
    ]

    function Step({ s, wait }) {
      return h('div', { className: wait ? 'card wait' : 'card' },
        h('div', { className: 'row' },
          h('div', null,
            h('div', { className: 'kind' }, s.state === 'replied' ? 'reply' : s.state === 'to_send' ? 'to send' : s.state),
            h('div', { className: 'title' }, humanise(s.app_id)),
            h('div', { className: 'line' }, s.step)),
          s.due ? h('span', { className: 'when' }, when(s.due)) : null))
    }

    function Waiting({ data, cfg }) {
      const w = waiting({ next: data.next, brief: data.brief, held: cfg.held })
      if (!w.groups.length) return h('div', { className: 'empty' }, 'Nothing is waiting for you.')
      const out = []
      for (const g of w.groups) {
        const n = g.id === 'inbox' ? g.items[0].roles.length : g.id === 'mail' ? g.items[0].n : g.items.length
        out.push(h('div', { className: 'sec', key: `s-${g.id}` }, g.title, h('span', null, String(n))))
        if (g.id === 'replies') for (const s of g.items) out.push(h(Step, { key: s.app_id, s, wait: true }))
        if (g.id === 'to_send') for (const s of g.items) out.push(h(Step, { key: s.app_id, s }))
        if (g.id === 'inbox') out.push(h('div', { className: 'card', key: 'inbox' },
          h('div', { className: 'kind' }, 'Watch tower'),
          h('div', { className: 'title' }, `${g.items[0].roles.length} new roles not scored yet`),
          h('ul', { className: 'rows' }, g.items[0].roles.map((r, i) => h('li', { key: i }, h('b', null, r.company), r.role, h('span', { className: 'r' }, r.place))))))
        if (g.id === 'mail') out.push(h('div', { className: 'card', key: 'mail' },
          h('div', { className: 'kind' }, 'Mail'),
          h('div', { className: 'title' }, `${g.items[0].n} messages Hax could not place on its own`)))
        if (g.id === 'questions') for (const [i, q] of g.items.entries()) out.push(h('div', { className: 'card', key: `q${i}` },
          h('div', { className: 'kind' }, q.app_id === 'handoff' ? 'From the last handoff' : humanise(q.app_id)),
          h('div', { className: 'title' }, q.text)))
      }
      if (w.held.length) out.push(h('div', { className: 'held', key: 'held' },
        h('span', null, h('b', null, `On hold, ${w.held.length}: `), cfg.held.map((r) => r.why).join('; '), '. Kept out of this list.')))
      return out
    }

    function StepList({ steps, empty }) {
      if (!steps.length) return h('div', { className: 'empty' }, empty)
      return steps.map((s) => h(Step, { key: s.app_id, s, wait: s.state === 'replied' }))
    }

    function People({ people }) {
      const list = people?.contacts ?? []
      if (!list.length) return h('div', { className: 'empty' }, 'No people yet.')
      return h('div', { className: 'card' }, h('ul', { className: 'rows' }, list.map((p) =>
        h('li', { key: p.id }, h('b', null, p.name || p.id), `${p.role ?? ''}${p.company ? `, ${p.company}` : ''}`, h('span', { className: 'r' }, p.stage)))))
    }

    function Later({ plan, label }) {
      return h('div', { className: 'empty' }, `${label} arrives with Plan ${plan}.`)
    }

    function Body({ view, data, cfg }) {
      const steps = data.next?.steps ?? []
      if (view.later) return h(Later, { plan: view.later, label: view.label })
      if (view.id === 'waiting') return h(Waiting, { data, cfg })
      if (view.id === 'people') return h(People, { people: data.people })
      if (view.id === 'replies') return h(StepList, { steps: steps.filter((s) => s.state === 'replied'), empty: 'No replies waiting.' })
      if (view.id === 'sent') return h(StepList, { steps: steps.filter((s) => s.state === 'waiting'), empty: 'Nothing sent is waiting for a reply.' })
      if (view.id === 'held') return h(StepList, { steps: steps.filter((s) => isHeld(s, cfg.held)), empty: 'Nothing is on hold.' })
      if (view.id === 'roles') return h(StepList, { steps: steps.filter((s) => !isHeld(s, cfg.held)), empty: 'No roles in flight.' })
      return null
    }

    function Page() {
      const data = useCampaign()
      const [viewId, setView] = React.useState('waiting')
      const cfg = config()
      const view = VIEWS.find((v) => v.id === viewId)
      const c = data.next ? counts({ next: data.next, brief: data.brief, people: data.people, held: cfg.held }) : {}
      const nav = []
      let section = []
      for (const v of VIEWS) {
        if (v.group) { nav.push(h('nav', { className: 'nav', key: `n${nav.length}` }, section)); nav.push(h('div', { className: 'grp', key: v.group }, v.group)); section = []; continue }
        section.push(h('button', { key: v.id, type: 'button', className: v.id === viewId ? 'on' : '', onClick: () => (v.action ? v.action() : setView(v.id)) },
          v.label,
          v.later ? h('span', { className: 'later' }, v.later) : v.count && c[v.count] !== undefined ? h('span', { className: v.wait ? 'n wait' : 'n' }, String(c[v.count])) : null))
      }
      nav.push(h('nav', { className: 'nav', key: 'last' }, section))
      const body = data.error ? h('div', { className: 'err' }, `Could not read the campaign: ${data.error}`)
        : data.loading ? h('div', { className: 'empty' }, 'Reading the campaign...')
          : h(Body, { view, data, cfg })
      const at = data.at ? data.at.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''
      return h('div', { className: 'hxa', 'data-haxapp': 'front-door' },
        h('style', null, CSS),
        h('aside', { className: 'side' },
          h('div', { className: 'ws' }, h('div', { className: 'logo' }, 'H'), h('b', null, 'HaxApp'), h('span', null, data.brief?.person?.full_name?.split(' ')[0] ?? '')),
          h('div', { className: 'cmd' }, 'Ask Hax or do anything', h('kbd', null, cfg.callKey ?? 'key not set')),
          nav,
          h('div', { className: 'foot' }, at ? `Read ${at}` : '', h('br'), data.brief ? `Model revision ${data.brief.model_revision} · read only` : '')),
        h('main', { className: 'main' },
          h('div', { className: 'top' }, h('h1', null, view.label), view.id === 'waiting' && c.waiting !== undefined ? h('span', { className: 'sub' }, `${c.waiting} things, most urgent first`) : null),
          h('div', { className: 'list' }, h('div', { className: 'wrap' }, body))))
    }

    function Icon({ size }) {
      return h('span', { style: { width: size, height: size, borderRadius: 4, background: '#4c7dff', color: '#fff', display: 'inline-grid', placeItems: 'center', fontSize: Math.round(size * 0.6), fontWeight: 600 } }, 'H')
    }

    return {
      inject: ['slots', 'layout', 'locale'],
      shape,
      openChat: () => toChat(),
      apply(ctx) {
        try {
          toChat = () => ctx.layout.selectPanel(null)
          ctx.effect(() => ctx.locale.register(NS, { en: { panel: 'HaxApp' } }))
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL, locale: NS }, Page)))
          ctx.effect(() => ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({ name: 'sidebar.panellist', id: PANEL, order: -10, locale: NS, label: () => 'HaxApp' }, Icon)))
          // Open the page once at start. selectPanel throws until `main` holds the key, so try for a few seconds.
          let tries = 50
          const open = () => {
            try { ctx.layout.selectPanel(PANEL) } catch (error) { if (--tries > 0) setTimeout(open, 100); else console.warn('haxapp-shell: could not open the page', error) }
          }
          setTimeout(open, 0)
        } catch (error) {
          console.error('haxapp-shell: apply failed', error)
          throw error
        }
      },
    }
  },
})
