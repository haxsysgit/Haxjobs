// haxjobs-shell, Client half: HaxJobs' window.
//
// A classic module for window.__ModuleLoader__, like harness/dsh/hax/hax-label/client.js.
//
// Plan 017a S5 made the front door: a page in the window's `main` seat. Plan 017b S1 makes the app own the window: the
// shipped sidebar (`ui-sidebar`) is not in the bundle (switched off in 017b S1, cut from haxjobs-web in Plan 018), and this
// module registers the left column itself, as the only occupant of the frame's `sidebar` seat. The column declares two of the seats the shipped sidebar declared, so the plugins that fill them still do:
// - `sidebar.settings`: ui-settings-general draws its Settings row there;
// - `sidebar.panellist`: the Plugins page and Automation tasks register their entries; the column lists them, folded,
//   under System.
// `sidebar.workspaces` (the folder-and-sessions list) is not declared, so it is not drawn (owner, 2026-11-24: "is that
// Workspaces section needed? then thats 2 sidebar").
//
// Each view is its own page in `main` (key `haxjobs-<view>`), chosen with `layout.selectPanel(key)`; the column marks the
// one `usePanelInfo` says is shown. Chat hands `main` back to the conversation (`selectPanel(null)`).
//
// Data: only GET /haxjobs/read?q=brief|next|people (haxjobs-data, 017a S3), kept in one store the column and the pages
// share. Nothing here writes, sends or submits. The held list, the call key and the app's visible name come from the
// host half's page global `__HAXJOBS_CONFIG__`: no code below spells the name (owner, 2026-11-24, the rename).
//
// The look: DSH's theme tokens (`--dsw-alias-*`, read from the running page 2026-11-25), so light and dark follow the
// host, with the reference mockup's density (plans/017-running-view-mockup.html): 32px rows, 13px type, one accent.
window.__ModuleLoader__.load({
  id: '@local/dsh-haxjobs-shell',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'haxjobs'
    const KEY = (id) => `haxjobs-${id}`
    // The rename of 2026-12-07 (HaxApp to Haxjobs): the theme, the sent marks and the open papers carry over once. The
    // home chat does not: it lived in the sandbox copy, and the app's home chat now runs in the real search.
    try {
      for (const k of ['theme', 'sent', 'canvas']) {
        const from = `haxapp.${k}.v1`, to = `haxjobs.${k}.v1`
        const old = globalThis.localStorage?.getItem(from)
        if (old != null && globalThis.localStorage.getItem(to) == null) globalThis.localStorage.setItem(to, old)
      }
    } catch {}

    // ---- shaping: plain functions, tested in harness/dsh/haxjobs/test/haxjobs-shell.test.mjs ----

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

    /** The column's numbers, from the same reads. */
    function counts({ next, brief, people, held, today = null }) {
      const steps = next?.steps ?? []
      return {
        waiting: waiting({ next, brief, held }).count,
        today: today ? (today.consultations?.length ?? 0) + (today.more_total ?? 0) : 0,
        roles: brief?.roles?.total ?? 0,
        people: (people?.contacts ?? []).length,
        replies: steps.filter((s) => s.state === 'replied').length,
        // next leaves quiet waiting roles out of its steps (2026-12-01), so the total comes from its counts.
        sent_no_reply: next?.counts?.waiting ?? steps.filter((s) => s.state === 'waiting').length,
        on_hold: steps.filter((s) => isHeld(s, held)).length,
      }
    }

    function when(due) {
      if (!due) return ''
      const d = new Date(due)
      if (Number.isNaN(d.getTime())) return due
      const day = d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
      return /T00:00(:00)?Z?$/.test(due) ? `by ${day}` : `${day}, ${String(due).slice(11, 16)}`
    }

    /** The host's page global, with defaults. The visible name is config, so a rename is one line. */
    function config() {
      const c = globalThis.__HAXJOBS_CONFIG__
      return {
        held: Array.isArray(c?.held) ? c.held : [],
        callKey: c?.callKey ?? null,
        appName: typeof c?.appName === 'string' && c.appName !== '' ? c.appName : 'App',
        workspace: typeof c?.workspace === 'string' && c.workspace !== '' ? c.workspace : null,
        brand: c?.brand && typeof c.brand === 'object' ? c.brand : {},
        screens: c?.screens && typeof c.screens === 'object' ? c.screens : null,
      }
    }

    /** The app's workspace (the campaign folder, or the sandbox copy in HaxjobsDev), or null. */
    function appWorkspace(items, path) {
      if (!path) return null
      return (items ?? []).find((w) => w?.path === path) ?? null
    }

    // The views, in the column's order. `later` names the plan that fills a view not built yet.
    // 017g S1: the column holds four places: Today (the home chat, not a page), Your search, You, Plan. The groups
    // fold; Hax at work has no row of its own and is reached from the live strip.
    const VIEWS = [
      { id: 'running', label: 'Hax at work', hidden: true },
      { group: 'Your search', fold: 'search', icon: 'roles' },
      { id: 'roles', label: 'Roles', in: 'search', icon: 'roles' },
      { id: 'replies', label: 'Replies and interviews', in: 'search', icon: 'replies' },
      { id: 'sent', label: 'Sent, no reply', in: 'search', icon: 'sent' },
      { id: 'people', label: 'People', in: 'search', icon: 'people' },
      { id: 'events', label: 'Events', later: '031', in: 'search', icon: 'sent' },
      { id: 'held', label: 'Saved and Bin', in: 'search', icon: 'held' },
      { group: 'You', fold: 'you', icon: 'writing' },
      { id: 'record', label: 'Profile', in: 'you', icon: 'writing' },
      { id: 'looking_for', label: "What you're looking for", later: '029', in: 'you', icon: 'search' },
      { id: 'answers', label: 'Your answers', later: '029', in: 'you', icon: 'writing' },
      { id: 'cvs', label: 'CVs and documents', in: 'you', icon: 'cvs' },
      { id: 'public_text', label: 'Public text', later: '032', in: 'you', icon: 'writing' },
      { id: 'work', label: 'Hax at work', later: '030', icon: 'running' },
      { id: 'setup', label: 'Setup', later: '032', icon: 'system' },
      { id: 'plan', label: 'Plan', hidden: true, icon: 'sprint' },
    ]
    /** The places in the column, in order. */
    const places = () => ['Today', ...VIEWS.filter((v) => v.group || (v.id && !v.hidden && !v.in)).map((v) => v.group ?? v.label)]
    const viewKeys = () => [...PLACES.filter((p) => p.id !== 'talk').map((p) => KEY(p.id)), KEY('running')]

    /** The panel list's entries (Plugins, Automation tasks ...) as { id, label }, by order. */
    function systemEntries(entries) {
      return (entries ?? [])
        .map(({ options }) => ({ id: options?.id, order: options?.order ?? 0, label: typeof options?.label === 'function' ? options.label() : options?.label }))
        .filter((e) => typeof e.id === 'string' && e.id !== '')
        .sort((a, b) => a.order - b.order)
        .map(({ id, label }) => ({ id, label: typeof label === 'string' && label !== '' ? label : id }))
    }

    /** The chats with Hax: the app workspace's sessions, newest first, without blank or archived ones (017b S3). */
    function chatRows({ list, workspaces, statuses, workspace }) {
      const ws = appWorkspace(workspaces?.items, workspace)
      if (!ws) return []
      const archived = new Set(workspaces?.archivedSessionIds ?? [])
      const byId = list?.byId ?? {}
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      return (ws.sessionIds ?? [])
        .map((id) => byId[id])
        .filter((s) => s && !s.blank && !archived.has(s.id))
        .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .map((s) => {
          const st = get(s.id)
          const state = st?.pendingInteraction ? 'waiting' : (st?.running ?? s.running) ? 'running' : st?.completionUnread ? 'unread' : 'idle'
          return { id: s.id, title: (s.title ?? '').trim() || 'Untitled', state, updatedAt: s.updatedAt ?? 0, current: (s.retainedBy?.mainView ?? 0) > 0 }
        })
    }

    const STEPS_FIRST = 'List your steps with todo_write before you start, and keep the list current as you work.'

    /** The first message of a task started on an item. A draft: the owner reads it and sends it (017b S3). */
    function taskPrompt(item) {
      if (item?.kind === 'step' && item.s?.app_id) {
        return `Work on ${item.s.app_id}. hj next says: "${item.s.step}". ${STEPS_FIRST}`
      }
      if (item?.kind === 'inbox' && item.r) {
        const r = item.r
        return `A new role from the watch tower: ${r.company}, ${r.role}${r.place ? ` (${r.place})` : ''}, ${r.url}. Run fit on it and log the verdict. ${STEPS_FIRST}`
      }
      if (item?.kind === 'person' && item.p?.id) {
        const p = item.p
        return `Work on the contact ${p.id} (${p.name || p.id}${p.company ? `, ${p.company}` : ''}), at stage ${p.stage ?? 'unknown'}. Say what the next step with them is and prepare it. ${STEPS_FIRST}`
      }
      if (item?.kind === 'question' && item.q?.text) {
        return `From the last handoff: "${item.q.text}". ${STEPS_FIRST}`
      }
      return ''
    }

    // ---- 017b S5: the Running lanes ----

    const MAX_LANES = 6
    const DAY = 86400e3
    const RANK = { running: 0, waiting: 1 }

    /** The chats shown as lanes: running, waiting for the owner, or changed in the last day; running first, at most six. */
    function laneIds(rows, now = Date.now()) {
      return (rows ?? [])
        .filter((r) => r.state === 'running' || r.state === 'waiting' || now - (r.updatedAt ?? 0) < DAY)
        .sort((a, b) => (RANK[a.state] ?? 2) - (RANK[b.state] ?? 2) || (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
        .slice(0, MAX_LANES)
        .map((r) => r.id)
    }

    const FAILED = new Set(['error', 'failed', 'failure'])

    /** A step's state in its lane, and whether it starts open: the step at work, waiting or failed is open; done folds. */
    function stepState(step, live) {
      if (step?.status === 'completed') return { state: 'done', open: false }
      if (step?.status !== 'in_progress') return { state: 'todo', open: false }
      if (live?.waiting) return { state: 'waiting', open: true }
      if (live?.running) return { state: 'running', open: true }
      if (live?.ended && FAILED.has(live.ended.reason)) return { state: 'failed', open: true }
      return { state: 'stopped', open: true }
    }

    /** The task's own state, from its projection and the session's status. */
    function taskState(task, status) {
      if (status?.pendingInteraction) return 'waiting'
      if (task?.running || status?.running) return 'running'
      if (!task?.ended) return 'idle'
      if (FAILED.has(task.ended.reason)) return 'failed'
      return (task.steps ?? []).every((s) => s.status === 'completed') ? 'done' : 'stopped'
    }

    // ---- 017b S6: steering the steps not yet run ----

    /** The steps Hax has not started, in order: the part of a task the owner may change. */
    function pendingOf(steps) {
      return (steps ?? []).filter((s) => s.status === 'pending').map((s) => s.text)
    }

    /** One edit to a list of pending steps; a new list, the old one untouched. */
    function editSteps(list, edit) {
      const out = [...(list ?? [])]
      if (edit?.kind === 'remove' && edit.at >= 0 && edit.at < out.length) out.splice(edit.at, 1)
      if (edit?.kind === 'move') {
        const to = edit.at + edit.by
        if (edit.at >= 0 && edit.at < out.length && to >= 0 && to < out.length) [out[edit.at], out[to]] = [out[to], out[edit.at]]
      }
      if (edit?.kind === 'add') {
        const text = String(edit.text ?? '').trim()
        if (text) out.push(text)
      }
      return out
    }

    const norm = (t) => String(t ?? '').toLowerCase().replace(/\s+/g, ' ').replace(/[.\s]+$/, '').trim()
    const started = (steps) => (steps ?? []).filter((s) => s.status === 'completed' || s.status === 'in_progress')

    /** A proposal without the steps Hax has started since it was made: Hax moves on while the owner edits. */
    function openPart(steps, proposal) {
      const done = new Set(started(steps).map((s) => norm(s.text)))
      return (proposal ?? []).filter((t) => !done.has(norm(t)))
    }

    /** The message that steers Hax: the steps done or at work as they are, then the new list of steps not yet run. */
    function steerText(steps, list) {
      const kept = started(steps)
      const proposal = openPart(steps, list)
      const lines = ['The owner has changed the steps you have not started yet.']
      // One line per paragraph: the composer turns each line into a paragraph, so an empty line would be a gap.
      if (kept.length) {
        lines.push('Keep these as they are.')
        for (const s of kept) lines.push(`- ${s.text} (${s.status === 'completed' ? 'done' : 'in progress'})`)
      }
      if (proposal?.length) {
        lines.push(`${kept.length ? 'After those, do' : 'Do'} these steps, in this order, and drop any other step you had not started.`)
        proposal.forEach((t, i) => lines.push(`${i + 1}. ${t}`))
      } else {
        lines.push('There are no further steps: stop after the step in progress and drop the rest.')
      }
      lines.push('Update your to-do list with todo_write to match before you carry on.')
      return lines.join('\n')
    }

    /** Whether Hax's list now matches a proposal: its pending steps, or the step it just started plus its pending ones. */
    function proposalMatches(steps, proposal) {
      const want = (proposal ?? []).map(norm)
      const pending = pendingOf(steps).map(norm)
      const same = (a) => a.length === want.length && a.every((t, i) => t === want[i])
      if (same(pending)) return true
      const at = (steps ?? []).find((s) => s.status === 'in_progress')
      return at ? same([norm(at.text), ...pending]) : false
    }

    // ---- 017g S1: the home, a standing chat with Hax ----

    const HOME_KEY = 'haxjobs.home.v1'

    /** The home chat: the stored session while it is in the app's workspace and not archived; otherwise a new one is made. */
    function homeSession({ list, workspaces, workspace, stored }) {
      const ws = appWorkspace(workspaces?.items, workspace)
      const archived = new Set(workspaces?.archivedSessionIds ?? [])
      // 2026-12-07: a stored home that never had a message is an empty draft, not a home. One left from the HaxApp days
      // (its permission preset gone) could not be opened, and DSH's own new chat reused it, so Talk stayed blank.
      const ok = stored && ws && (ws.sessionIds ?? []).includes(stored) && !archived.has(stored) && list?.byId?.[stored] && !list.byId[stored].blank
      return ok ? { id: stored, make: false } : { id: null, make: true }
    }

    /** How soon a consultation needs the person: within 24 hours (or overdue) is now; a later date soon; no date later. */
    function urgency(c, now = new Date()) {
      const t = c?.due ? new Date(c.due).getTime() : NaN
      if (Number.isNaN(t)) return 'later'
      return t - now.getTime() < 86400e3 ? 'now' : 'soon'
    }

    const dayPart = (d) => (d.getHours() < 12 ? 'Morning' : d.getHours() < 18 ? 'Afternoon' : 'Evening')

    /** What the pins show: a greeting, the lead line, the pins in hj today's order with their urgency, and the rest. */
    function pinsView(t, now = new Date()) {
      const all = (t?.consultations?.length ?? 0) + (t?.more_total ?? 0)
      return {
        greeting: `${dayPart(now)}${t?.person ? `, ${t.person}` : ''}.`,
        lead: all ? `${all} thing${all > 1 ? 's' : ''} need${all > 1 ? '' : 's'} you.` : 'Nothing needs you right now.',
        pins: (t?.consultations ?? []).map((c) => ({ ...c, urgency: urgency(c, now) })),
        more: (t?.more ?? []).map((c) => ({ ...c, urgency: urgency(c, now) })),
      }
    }

    /** The folded pins' one line: the first thing that needs the person, with its time; null when nothing does. */
    function pinsFolded(v) {
      const c = v?.pins?.[0] ?? v?.more?.[0]
      if (!c) return null
      return `Next: ${c.title}${c.when ? `, ${c.when[0].toLowerCase()}${c.when.slice(1)}` : ''}`
    }

    /** The column's live line: the newest running chat, and how many more run; null when Hax is not working. */
    function liveStrip(rows) {
      const run = (rows ?? []).filter((r) => r.state === 'running')
      if (!run.length) return null
      return { id: run[0].id, text: `Hax is working: ${run[0].title}${run.length > 1 ? `, and ${run.length - 1} more` : ''}` }
    }

    // ---- 017g S2: the canvas ----

    /** Markdown as blocks to draw as React elements: headings, list items, paragraphs. Comments (claims tags) go. */
    function mdBlocks(text) {
      const out = []
      let para = []
      let table = null
      const flush = () => { if (para.length) { out.push({ t: 'p', text: para.join(' ') }); para = [] } table = null }
      for (const raw of String(text ?? '').replace(/<!--[\s\S]*?-->/g, '').split('\n')) {
        const line = raw.trim()
        if (!line) { flush(); continue }
        if (line.startsWith('|')) {
          const cells = line.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim())
          if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue
          if (!table) { flush(); table = { t: 'table', rows: [] }; out.push(table) }
          table.rows.push(cells)
          continue
        }
        const h = /^(#{1,6})\s+(.*)$/.exec(line)
        const li = /^(?:[-*+]|\d+[.)])\s+(.*)$/.exec(line)
        // 017k: an indented line under a list item is that item wrapped, not a new paragraph.
        const last = out.at(-1)
        if (h) { flush(); out.push({ t: 'h', level: h[1].length, text: h[2].trim() }) }
        else if (li) { flush(); out.push({ t: 'li', text: li[1].trim() }) }
        else if (!para.length && last?.t === 'li' && /^\s+/.test(raw)) last.text = `${last.text} ${line}`
        else para.push(line)
      }
      flush()
      return out
    }

    /** The canvas shows one thing at a time; opening the thing on top again does nothing; back steps; close empties. */
    function canvasStack(stack, action) {
      if (action?.close) return []
      if (action?.back) return stack.slice(0, -1)
      if (action?.open) return stack.at(-1)?.app_id === action.open.app_id ? stack : [...stack, action.open]
      return stack
    }

    const PAPER_LEAD = {
      go_ahead: ['SEND.md', 'fit.md', 'cv.md', 'cover.md', 'answers.md', 'posting.md'],
      your_turn: ['interview.md', 'posting.md', 'fit.md'],
    }
    /** The papers in the order that answers what the pin asks: what goes out first for a go-ahead, notes for a meeting. */
    function paperOrder(kind, papers) {
      const lead = PAPER_LEAD[kind] ?? []
      const rank = (p) => { const i = lead.indexOf(p.name); return i < 0 ? lead.length : i }
      return [...(papers ?? [])].map((p, i) => [p, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(([p]) => p)
    }

    // ---- 017g S3: cards in the thread ----

    /** The reply text of one turn: its assistant nodes' text blocks, in order. Reasoning and tools never count. */
    function turnText(nodes, turnNo) {
      return (Array.isArray(nodes) ? nodes : [])
        .filter((n) => n?.kind === 'assistant' && n.turn === turnNo)
        .flatMap((n) => (n.blocks ?? []).filter((b) => b?.kind === 'text' && b.text).map((b) => b.text))
        .join('\n\n')
    }

    /** Where a role is first named in the text: by its id (whole, not inside a longer id) or by its exact title. */
    function firstNamed(text, lower, appId, title) {
      let at = -1
      if (appId) {
        const m = new RegExp(`(?<![a-z0-9-])${appId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z0-9-])`).exec(text)
        if (m) at = m.index
      }
      if (title) {
        const t = lower.indexOf(String(title).toLowerCase())
        if (t >= 0 && (at < 0 || t < at)) at = t
      }
      return at
    }

    /** The roles a reply names, as cards drawn from the search's own data: consultations first, then next steps. */
    function roleCards(text, campaignData) {
      if (!text) return []
      const lower = text.toLowerCase()
      const found = new Map()
      const consult = [...(campaignData?.today?.consultations ?? []), ...(campaignData?.today?.more ?? [])]
      for (const c of consult) {
        if (!c?.app_id || found.has(c.app_id)) continue
        const at = firstNamed(text, lower, c.app_id, c.title)
        if (at >= 0) found.set(c.app_id, { at, card: { ...c } })
      }
      for (const st of campaignData?.next?.steps ?? []) {
        if (!st?.app_id || found.has(st.app_id)) continue
        const at = firstNamed(text, lower, st.app_id, null)
        if (at >= 0) found.set(st.app_id, { at, card: { id: st.app_id, app_id: st.app_id, title: humanise(st.app_id), step: st.step, state: st.state } })
      }
      return [...found.values()].sort((a, b) => a.at - b.at).slice(0, 3).map((x) => x.card)
    }

    /** A next step in plain words: the system prefix ("APPLY:", "reply:") goes and the first letter is capital. */
    function humanStep(step) {
      const t = String(step ?? '').replace(/^[A-Za-z_]+:\s*/, '').trim()
      return t ? t[0].toUpperCase() + t.slice(1) : ''
    }

    // ---- Plan 021: the first session's screen ----
    const OB_GROUP = { person: 'You', preference: 'What you will take', experience: 'Work', education: 'Education', project: 'Projects', achievement: 'What you did', skill: 'Skills', view: 'Your view', gap: 'Gaps' }

    /** Whether the app should show the first session in place of Today. */
    const onboardingOpen = (data) => Boolean(data && data.onboarding && data.onboarding.state && data.onboarding.state !== 'done')

    /** The first-session payload as the screen draws it: the stepper, the questions, the model by group, the later list. */
    function onboardingScreen(v) {
      if (!v || typeof v !== 'object' || !v.state) return null
      const steps = (v.stepper ?? []).map((x) => ({ id: x.id, label: x.label, state: x.current ? 'current' : x.past ? 'past' : 'next' }))
      const questions = (v.questions ?? []).map((q) => ({ n: q.n, about: q.about, line: q.line, question: q.question ?? null, answered: q.open === false }))
      const items = (v.model?.items ?? []).map((x) => ({ id: x.id, type: x.type, title: x.title, line: x.line ?? null, origin: x.origin_label ?? null, asking: x.asking === true }))
      const order = ['person', 'preference', 'experience', 'education', 'project', 'achievement', 'skill', 'view', 'gap']
      const groups = order.map((type) => ({ type, label: OB_GROUP[type] ?? type, items: items.filter((x) => x.type === type) })).filter((g) => g.items.length)
      return {
        state: v.state, label: v.label ?? null, step: v.step?.step ?? null, tool: v.step?.tool ?? null,
        asked: v.questions_asked ?? 0, of: v.of_about ?? 6, revision: v.model?.revision ?? 0,
        steps, questions, items, groups,
        notes: v.notes ?? [], gaps: v.gaps ?? [], documents: v.documents ?? [], profiles: v.profiles ?? [], scored: v.scored ?? 0,
      }
    }

    const screenIds = () => [...new Set(['today', 'search', 'you', 'plan', 'running', ...VIEWS.filter((v) => v.id).map((v) => v.id)])]
    const unbuiltArea = (area) => `  ${area?.label ?? 'This screen'}\n\n  This screen is not built yet. Plan ${area?.built ?? 'later'} builds it.\n\n  Ask Hax`
    const shape = { onboardingOpen, onboardingScreen, onboardingPane: () => OnboardingPane, pinsFolded, humanStep, turnText, roleCards, mdBlocks, canvasStack, paperOrder, humanise, inboxRole, isHeld, waiting, counts, when, config, viewKeys, screenIds, unbuiltArea, systemEntries, appWorkspace, chatRows, taskPrompt, laneIds, stepState, taskState, pendingOf, editSteps, openPart, steerText, proposalMatches, homeSession, urgency, pinsView, liveStrip, places, openCount, roleName, reportText, shortStep, hjSay, eventWords, receiptLines, parseRoleIds, parseChoice, standsLine, pathWords, hjTools: () => Object.keys(HJ_WORDS) }

    // ---- stores: getSnapshot / subscribe sources, turned into hooks by the slot renderer ----

    function createStore(initial) {
      let value = initial
      const listeners = new Set()
      return {
        getSnapshot: () => value,
        subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn) },
        set: (next) => { value = next; for (const fn of [...listeners]) fn() },
      }
    }

    const campaign = createStore({ loading: true })
    // 017b S6: the owner's proposed steps per chat, { [sessionId]: { list, sent } }. Kept here, not in the lane, so a
    // proposal survives leaving Running for the chat and coming back.
    const proposals = createStore({})

    // 017g S2: what the canvas beside the chat shows, a stack: one view at a time and a back step.
    const CANVAS = 'haxjobs-canvas'
    // Kept in this browser's storage, as DSH keeps the tab open across a reload; lost storage only means an empty canvas.
    const CANVAS_KEY = 'haxjobs.canvas.v1'
    const savedCanvas = () => {
      try { const v = JSON.parse(globalThis.localStorage?.getItem(CANVAS_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.app_id === 'string') : [] } catch { return [] }
    }
    const canvas = createStore(savedCanvas())
    const stepCanvas = (action) => {
      canvas.set(canvasStack(canvas.getSnapshot(), action))
      try { globalThis.localStorage?.setItem(CANVAS_KEY, JSON.stringify(canvas.getSnapshot())) } catch {}
    }
    let rightPanel = null
    let warnedNoPanel = false
    // What opened the canvas, so closing it gives focus back to the thread.
    let opener = null
    const returnFocus = () => setTimeout(() => { if (opener?.isConnected) opener.focus(); opener = null }, 0)
    const isRoleId = (id) => typeof id === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(id)
    /** Shows a role's papers in DSH's right panel, beside the chat. False when the panel service is not there. */
    function openCanvas(item) {
      if (!isRoleId(item?.app_id)) return false
      if (!rightPanel) {
        if (!warnedNoPanel) { warnedNoPanel = true; console.warn('haxjobs-shell: the right panel is not ready, so the canvas cannot open') }
        return false
      }
      opener = typeof document === 'undefined' ? null : document.activeElement
      stepCanvas({ open: item })
      try { rightPanel.openTab(CANVAS, { revealIfOpened: true }) } catch (error) { console.warn('haxjobs-shell: could not open the canvas', error); return false }
      return true
    }
    function propose(sessionId, list, sent = false) {
      const next = { ...proposals.getSnapshot() }
      if (list === null) delete next[sessionId]
      else next[sessionId] = { list, sent }
      proposals.set(next)
    }

    async function read(q) {
      const res = await globalThis.fetch(`/haxjobs/read?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })
      const body = await res.json()
      if (!body.ok) throw new Error(body.error || `read ${q} failed`)
      return body.data
    }

    async function refresh() {
      if (typeof globalThis.fetch !== 'function') return
      const before = campaign.getSnapshot()
      campaign.set({ ...before, loading: true })
      try {
        const [brief, next, people, today, model, roles, documents, onboarding] = await Promise.all([
          read('brief'), read('next'), read('people'), read('today').catch(() => null), read('model').catch(() => null),
          read('roles').catch(() => null), read('documents').catch(() => null), read('onboarding').catch(() => null),
        ])
        campaign.set({ brief, next, people, today, model, roles, documents, onboarding, at: new Date() })
      } catch (error) {
        campaign.set({ ...before, loading: false, error: String(error?.message || error) })
      }
    }

    // Set in apply.
    let toChat = () => {}
    // The workspace and navigation services, once they exist (017b S2, S3).
    let workspaceService = null
    let navigation = null
    const appWorkspaceId = () => appWorkspace(workspaceService?.list?.getSnapshot()?.items, config().workspace)?.workspaceId ?? null
    /** A new chat in the app's workspace, in Hax mode; with a prompt, the prompt is put in the composer as a draft. */
    function startTask(prompt) {
      const id = appWorkspaceId()
      if (!navigation || !id) { console.warn('haxjobs-shell: the workspace is not ready yet'); return false }
      navigation.startSession(id, prompt ? { prompt, whenDraftExists: 'replace', agentPreset: 'hax' } : { agentPreset: 'hax' })
      return true
    }
    const newTask = () => startTask(null)
    const ask = (item) => startTask(taskPrompt(item))
    const openChat = (sessionId) => navigation?.openSession(sessionId)

    // 017g S1: the home chat's id lives in this browser's storage; lost storage only means a new home chat.
    const stash = {
      get: () => { try { return globalThis.localStorage?.getItem(HOME_KEY) ?? null } catch { return null } },
      set: (id) => { try { if (id) globalThis.localStorage?.setItem(HOME_KEY, id); else globalThis.localStorage?.removeItem(HOME_KEY) } catch {} homeStore.set(id ?? null) },
    }
    // The pins listen to this, so a home made at start shows them at once, not after a reload (2026-12-03).
    const homeStore = createStore(stash.get())
    let sessionList = null
    const homeId = () => stash.get()
    /** Whether the services the home needs have loaded. */
    // Both lists must be 'ready': on a reload the session list is 'pending' with nothing in it, and reading it then
    // would lose the home.
    const homeReady = () => Boolean(navigation && appWorkspaceId() && sessionList?.getSnapshot()?.phase === 'ready'
      && workspaceService?.list?.getSnapshot()?.phase === 'ready')
    /** Opens the home chat, making it when there is none. False when the services are not ready yet. */
    function openHome() {
      if (!homeReady()) return false
      const r = homeSession({ list: sessionList.getSnapshot(), workspaces: workspaceService.list.getSnapshot(), workspace: config().workspace, stored: stash.get() })
      if (!r.make) { navigation.openSession(r.id); return true }
      // No home yet: the empty chat with our composer, whose first message makes the home through /haxjobs/answer (in
      // the app's workspace, under its permission, with the model). No DSH blank draft, which it would reuse.
      if (stash.get()) stash.set(null)
      if (typeof navigation.clearMain === 'function') { navigation.clearMain(); return true }
      const before = navigation.mainReference?.sessionId
      navigation.startSession(appWorkspaceId(), { agentPreset: 'hax' })
      // startSession returns nothing; the new chat is the main view's session once it has switched away from the
      // one shown before.
      let tries = 30
      const learn = () => {
        const id = navigation?.mainReference?.sessionId
        if (id && id !== before) stash.set(id)
        else if (--tries > 0) setTimeout(learn, 100)
      }
      learn()
      return true
    }
    const isHome = (sessionId) => Boolean(sessionId) && sessionId === homeId()
    /** Plan 020 slice 5: a fresh home chat. The old one stays in DSH's history; pins and answers go to the new one. */
    function newHome() {
      if (!homeReady()) return false
      stash.set(null)
      return openHome()
    }

    // 017g S1: answering a pin sends the answer into the home chat as the person's own message (owner approved the
    // design 2026-12-02). Each pin sends once, so a second press does nothing.
    const answered = new Set()
    function answerPin(input, pinId, text) {
      if (!input || answered.has(pinId)) return false
      answered.add(pinId)
      input.setDraft(text); input.submit()
      return true
    }

    // ---- look ----

    // Dark by default (owner, 2026-12-01), the palette of plans/017-today-sample.html: ink on night navy, brass only for real deadlines.
    // 017i S1: the Register palette, shared by the app's own screens and the chat surfaces the old pieces draw. The old
    // names (--bg, --text ...) stay so the composer, the lanes and the sheets take the same colours in one change.
    const TOKENS = `--bg:#0e1311;--side:#141b18;--panel:#141b18;--panel-2:#1b2420;--hover:#ffffff0d;--active:#1b2420;--line:rgba(235,231,218,.11);--line-2:rgba(235,231,218,.24);--text:#ebe7da;--text-2:#a9b1a5;--text-3:#8d968b;--accent:#cdae5c;--on-accent:#15110a;--wait:#e9a58c;--wait-soft:#2a1f16;--done:#b9a6f2;--ok:#9fcca9;--err:#f28b82;--mono:ui-monospace,SFMono-Regular,Menlo,monospace;--font:'Segoe UI',system-ui,-apple-system,sans-serif;--serif:'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif;--paper:#f6f5f1;--paper-ink:#1b1f1c;--paper-muted:#4f5751;--brass-soft:rgba(205,174,92,.12);--focus:#cfe5d5;`

    const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:wght@400;500;700&display=swap');
.hxa,.hxa-col{${TOKENS}color:var(--text);font-family:var(--font);font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased}
.hxa,.hxa-col,.hxa *,.hxa-col *{box-sizing:border-box}
.hxa-col{width:100%;height:100%;display:flex;flex-direction:column;background:var(--side);border-right:1px solid var(--line);padding:10px 8px 8px;overflow:hidden}
.hxa-col .head{display:flex;align-items:center;gap:8px;height:44px;padding:0 6px;flex:none}
.hxa-col .logo{width:20px;height:20px;border-radius:5px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;font-weight:600;font-size:11px;flex:none}
.hxa-col .name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa-col .icon-btn{all:unset;margin-left:auto;width:44px;height:44px;display:grid;place-items:center;border-radius:6px;color:var(--text-3);cursor:pointer}
.hxa-col .icon-btn:hover{background:var(--hover);color:var(--text)}
.hxa-col .icon-btn:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.hxa-col .cmd{display:flex;align-items:center;gap:8px;margin:6px 2px 10px;height:30px;padding:0 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-3);flex:none}
.hxa-col .scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -8px;padding:0 8px}
.hxa-col .grp{margin:14px 8px 4px;font-size:11.5px;color:var(--text-3);display:flex;align-items:center;gap:6px}
.hxa-col .row{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 10px;border-radius:8px;color:var(--text-2);cursor:pointer;white-space:nowrap;font-size:15px}
.hxa-col .row:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.hxa-col .row.sub{padding-left:34px;font-size:14.5px}
.hxa-col .row.sub svg{display:none}
.hxa-col .grp-row{color:var(--text)}
.hxa-col .chev{margin-left:auto;display:grid;transition:transform .15s}
.hxa-col .chev.open{transform:rotate(90deg)}
.hxa-col .dot{margin-left:auto;width:9px;height:9px;border-radius:5px;background:var(--wait);flex:none}
.hxa-col .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hxa-col .strip .row.live{color:var(--text);font-size:14px}
.hxa-col .strip .row.live .lbl{white-space:normal;line-height:1.3;padding:6px 0}
@media (prefers-reduced-motion:reduce){.hxa-col .chev{transition:none}}
.hxa-col .row:hover{background:var(--hover);color:var(--text)}
.hxa-col .row[disabled]{opacity:.5;cursor:default}
.hxa-col .row.on{background:var(--active);color:var(--text)}
.hxa-col .row svg{flex:none;color:var(--text-3)}
.hxa-col .row.on svg{color:var(--text)}
.hxa-col .row .lbl{overflow:hidden;text-overflow:ellipsis}
.hxa-col .n{margin-left:auto;font-size:12px;color:var(--text-3)}
.hxa-col .n.wait{color:var(--wait)}
.hxa-col .later{margin-left:auto;font:10.5px var(--mono);color:var(--text-3)}
.hxa-col .new{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:8px;margin:6px 2px 10px;height:30px;padding:0 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2);cursor:pointer;flex:none}
.hxa-col .new:hover{background:var(--hover);color:var(--text)}
.hxa-col .new[disabled]{opacity:.5;cursor:default}
.hxa-col .st{width:7px;height:7px;border-radius:4px;flex:none;background:var(--text-3);opacity:.6}
.hxa-col .st.running{background:var(--accent);opacity:1}
.hxa-col .st.waiting{background:var(--wait);opacity:1}
.hxa-col .st.unread{background:var(--done);opacity:1}
.hxa-col .chat .ago{margin-left:auto;font-size:11.5px;color:var(--text-3)}
.hxa-col .more{all:unset;cursor:pointer;margin:2px 8px;font-size:12px;color:var(--text-3)}
.hxa-col .more:hover{color:var(--text)}
.hxa-col .bottom{flex:none;border-top:1px solid var(--line);margin:8px -8px 0;padding:8px 8px 0}
.hxa-col .foot{padding:6px 8px 0;color:var(--text-3);font-size:11.5px;line-height:1.5}
.hxa-col.rail{padding:10px 6px 8px;align-items:center}
.hxa-col.rail .row{width:40px;height:34px;justify-content:center;padding:0;position:relative}
.hxa-col.rail .dot{position:absolute;top:7px;right:8px;width:6px;height:6px;border-radius:3px;background:var(--wait)}
.hxa-col.rail .head{padding:0;justify-content:center}
.hxa-col kbd,.hxa kbd{margin-left:auto;font:500 10.5px var(--mono);color:var(--text-3);border:1px solid var(--line-2);border-bottom-width:2px;border-radius:4px;padding:0 4px;background:var(--panel)}
.hxa{position:relative;width:100%;height:100%;min-height:0;display:flex;flex-direction:column;background:var(--bg);overflow:hidden}
.hxa .top{height:48px;flex:none;display:flex;align-items:center;gap:12px;padding:0 20px;border-bottom:1px solid var(--line)}
.hxa .top h1{font-size:13.5px;font-weight:600;margin:0}
.hxa .top .sub{color:var(--text-3)}
.hxa .top .at{margin-left:auto;color:var(--text-3);font-size:12px}
.hxa .top .icon-btn{all:unset;width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:var(--text-3);cursor:pointer}
.hxa .top .icon-btn:hover{background:var(--hover);color:var(--text)}
.hxa .list{flex:1;overflow-y:auto;padding:16px 20px 48px}
.hxa .wrap{max-width:820px}
.hxa .sec{display:flex;gap:8px;margin:20px 2px 8px;font-size:12px;color:var(--text-3)}
.hxa .sec:first-child{margin-top:2px}
.hxa .card{background:var(--panel);border:1px solid var(--line);border-radius:8px;margin-bottom:6px;padding:11px 14px}
.hxa .card.wait{border-color:color-mix(in srgb,var(--wait) 38%,transparent)}
.hxa .crow{display:flex;gap:10px;align-items:flex-start}
.hxa .kind{font-size:11.5px;color:var(--text-3);margin-bottom:2px}
.hxa .title{font-weight:600;font-size:13.5px}
.hxa .line{color:var(--text-2);margin-top:3px}
.hxa .when{margin-left:auto;flex:none;font-size:11.5px;padding:1px 8px;border-radius:10px;background:var(--panel-2);color:var(--text-2);white-space:nowrap}
.hxa .card.wait .when{background:var(--wait-soft);color:var(--wait)}
.hxa .rows{margin:6px 0 0;padding:0;list-style:none}
.hxa .rows li{display:flex;gap:10px;padding:5px 0;border-top:1px solid var(--line);font-size:12.5px;color:var(--text-2)}
.hxa .rows li:first-child{border-top:none}
.hxa .rows li b{color:var(--text);font-weight:500}
.hxa .rows li .r{margin-left:auto;color:var(--text-3)}
.hxa .held{display:flex;gap:10px;padding:10px 14px;border:1px dashed var(--line-2);border-radius:8px;color:var(--text-3);font-size:12.5px;margin-top:18px}
.hxa .held b{color:var(--text-2);font-weight:500}
.hxa .ask{all:unset;cursor:pointer;flex:none;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2);opacity:0}
.hxa .card:hover .ask,.hxa .rows li:hover .ask,.hxa .ask:focus-visible{opacity:1}
.hxa .ask:hover{background:var(--hover);color:var(--text)}
.hxa .empty{color:var(--text-3);padding:24px 2px}
.hxa .err{color:var(--err);padding:24px 2px}
`

    const LANE_CSS = `
.hxa .lanes{flex:1;min-height:0;display:flex;gap:10px;padding:14px 16px 16px;overflow-x:auto;outline:none}
.hxa .lane{flex:1 1 0;min-width:240px;display:flex;flex-direction:column;min-height:0;background:var(--panel);border:1px solid var(--line);border-radius:8px;transition:flex-grow .15s}
.hxa .lane.focus{flex-grow:2;min-width:min(420px,60%);border-color:var(--line-2)}
.hxa .lane.wait{border-color:color-mix(in srgb,var(--wait) 45%,transparent)}
.hxa .lane.folded{flex:0 0 220px;min-width:180px}
.hxa .lane .lh{display:flex;gap:8px;align-items:flex-start;padding:10px 12px 8px;border-bottom:1px solid var(--line);cursor:pointer}
.hxa .lane .lh .num{font:500 10.5px var(--mono);color:var(--text-3);margin-top:2px}
.hxa .lane .lh .t{font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.hxa .lane .lh .it{font-size:11.5px;color:var(--text-3);margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .open{all:unset;cursor:pointer;margin-left:auto;flex:none;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2)}
.hxa .lane .open:hover{background:var(--hover);color:var(--text)}
.hxa .lane .now{padding:6px 12px;font:11.5px var(--mono);color:var(--text-2);border-bottom:1px solid var(--line);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .now b{color:var(--accent);font-weight:500}
.hxa .lane .steps{flex:1;min-height:0;overflow-y:auto;padding:6px 6px 10px}
.hxa .lane .step{border-radius:6px}
.hxa .lane .sh{all:unset;box-sizing:border-box;display:flex;gap:8px;align-items:flex-start;width:100%;padding:5px 6px;border-radius:6px;cursor:pointer;color:var(--text-2)}
.hxa .lane .sh:hover{background:var(--hover);color:var(--text)}
.hxa .lane .sh .n{margin-left:auto;font-size:11px;color:var(--text-3);flex:none}
.hxa .lane .mk{width:14px;height:14px;flex:none;margin-top:2px;border-radius:7px;border:1.5px solid var(--text-3)}
.hxa .lane .running .mk{border-color:var(--accent);border-right-color:transparent;animation:hxa-spin 1s linear infinite}
.hxa .lane .done .mk{background:var(--ok);border-color:var(--ok)}
.hxa .lane .waiting .mk{border-color:var(--wait);background:var(--wait-soft)}
.hxa .lane .failed .mk{border-color:var(--err);background:color-mix(in srgb,var(--err) 20%,transparent)}
.hxa .lane .stopped .mk{border-style:dashed}
.hxa .lane .done .sh{color:var(--text-3)}
.hxa .lane .running .sh,.hxa .lane .waiting .sh,.hxa .lane .failed .sh{color:var(--text)}
.hxa .lane .acts{margin:0 0 4px 28px;padding:0;list-style:none;font:11.5px var(--mono);color:var(--text-3)}
.hxa .lane .acts li{padding:1px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa .lane .acts li b{color:var(--text-2);font-weight:500;margin-right:6px}
.hxa .lane .acts li.bad{color:var(--err)}
.hxa .lane .acts li.bad b{color:var(--err)}
.hxa .lane .quiet{padding:10px 12px;color:var(--text-3);font-size:12px}
.hxa .lane .st{width:7px;height:7px;border-radius:4px;flex:none;margin-top:6px;background:var(--text-3);opacity:.6}
.hxa .lane .st.running{background:var(--accent);opacity:1}
.hxa .lane .st.waiting{background:var(--wait);opacity:1}
.hxa .lane .st.failed{background:var(--err);opacity:1}
.hxa .lane .st.done{background:var(--ok);opacity:1}
.hxa .keys{margin-left:12px;color:var(--text-3);font-size:11.5px;display:flex;gap:4px;align-items:center}
.hxa .keys kbd{margin-left:6px}
.hxa .lane .ed{margin-left:auto;display:flex;gap:2px;flex:none;opacity:.45}
.hxa .lane .step:hover .ed,.hxa .lane .ed:focus-within{opacity:1}
.hxa .lane .ed button{all:unset;cursor:pointer;width:20px;height:20px;display:grid;place-items:center;border-radius:4px;color:var(--text-3);font-size:12px}
.hxa .lane .ed button:hover{background:var(--hover);color:var(--text)}
.hxa .lane .ed button[disabled]{opacity:.3;cursor:default}
.hxa .lane .prop{margin:6px 0 0;border:1px dashed var(--line-2);border-radius:6px;padding:4px 0 6px}
.hxa .lane .prop .ph{display:flex;gap:6px;align-items:center;padding:2px 8px 4px;font-size:11.5px;color:var(--text-3)}
.hxa .lane .prop .ph button{all:unset;cursor:pointer;font-size:12px;padding:2px 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-2)}
.hxa .lane .prop .ph button.go{margin-left:auto;background:var(--accent);border-color:var(--accent);color:var(--on-accent)}
.hxa .lane .prop .ph button:hover{filter:brightness(1.15)}
.hxa .lane .prop .ph .sent{margin-left:auto;color:var(--accent)}
.hxa .lane .addst{display:flex;gap:6px;padding:4px 6px 0 28px}
.hxa .lane .addst input{flex:1;min-width:0;background:transparent;border:1px solid var(--line-2);border-radius:6px;padding:3px 8px;color:var(--text);font:inherit;font-size:12.5px;outline:none}
.hxa .lane .addst input:focus{border-color:var(--accent)}
@keyframes hxa-spin{to{transform:rotate(360deg)}}
`

    // 24px line icons, drawn here so no Harness package is loaded as a module (dsh-doc practices, UI).
    const ICONS = {
      waiting: 'M4 13h4l2 3h4l2-3h4M4 13l2-8h12l2 8v6H4z',
      running: 'M5 4h4v16H5zM15 4h4v16h-4z',
      stale: 'M12 4a8 8 0 100 16a8 8 0 100-16M12 8v4l3 2',
      roles: 'M4 8h16v11H4zM9 8V5h6v3',
      people: 'M9 5a3 3 0 100 6a3 3 0 100-6M3 19c1-3 3-5 6-5s5 2 6 5M16 5a3 3 0 010 6M18 14c2 1 3 3 3 5',
      writing: 'M4 20h4L19 9l-4-4L4 16z',
      cvs: 'M6 3h8l4 4v14H6zM14 3v4h4',
      sprint: 'M5 21V4M5 4h11l-2 4 2 4H5',
      replies: 'M10 8l-6 5 6 5M4 13h10a6 6 0 016 6',
      sent: 'M4 12l16-8-6 16-3-7z',
      held: 'M8 5v14M16 5v14',
      chat: 'M4 5h16v11H9l-5 4z',
      system: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
      fold: 'M4 4h16v16H4zM9 4v16',
      refresh: 'M20 11a8 8 0 10-2 6M20 4v7h-7',
      chevron: 'M9 6l6 6-6 6',
      plus: 'M12 5v14M5 12h14',
    }
    function Icon({ name, size = 16 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        h('path', { d: ICONS[name] ?? ICONS.system }))
    }

    // Today (haxjobs/PRODUCT_DESIGN.md draft 3): the agent's consultations, then its report. Short on purpose (owner,
    // 2026-12-01: "less text wall please"): a deadline, a kind, a title, one line of why, the answers.
    const TODAY_CSS = `
.hxa .today{max-width:720px;margin:0 auto;padding:8px 4px 40px}
.hxa .today .hi{font-size:26px;font-weight:700;letter-spacing:-.01em;margin:8px 0 2px}
.hxa .today .lead{font-size:16px;color:var(--text-2);margin:0 0 22px}
.hxa .today .sheet{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow:hidden}
.hxa .today .c{display:grid;grid-template-columns:104px 1fr;gap:16px;padding:16px 20px;border-top:1px solid var(--line)}
.hxa .today .c:first-child{border-top:0}
.hxa .today .c .when{all:unset;display:block;font-size:13px;color:var(--text-3);padding-top:2px;line-height:1.35}
.hxa .today .c .when.soon{color:var(--wait);font-weight:700}
.hxa .today .c .k{font-size:12.5px;font-weight:700;color:var(--text-2)}
.hxa .today .c .k.ready{color:var(--wait)}
.hxa .today .c .t{font-size:16px;font-weight:700;margin:1px 0 3px;line-height:1.3}
.hxa .today .c .w{font-size:14px;color:var(--text-2);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;max-width:38em}
.hxa .today .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.hxa .today .b{all:unset;box-sizing:border-box;cursor:pointer;font-size:14px;font-weight:500;padding:8px 14px;min-height:36px;border-radius:9px}
.hxa .today .b.p{background:var(--accent);color:var(--on-accent)}
.hxa .today .b.s{background:var(--panel-2);color:var(--text)}
.hxa .today .b.q{color:var(--text-3);text-decoration:underline;text-underline-offset:3px;padding:8px 6px}
.hxa .today .b:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa .today .c.done .t,.hxa .today .c.done .w{opacity:.5}
.hxa .today .d{margin-top:8px;font-size:14px;color:var(--ok);font-weight:500}
.hxa .today .c.late .when{color:var(--text-3)}
.hxa .today .fold{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;margin:12px 4px;font-size:14px;font-weight:500;color:var(--text)}
.hxa .today .fold::before{content:'';width:7px;height:7px;border-right:2px solid var(--text-3);border-bottom:2px solid var(--text-3);transform:rotate(-45deg);transition:transform .2s}
.hxa .today .fold[aria-expanded="true"]::before{transform:rotate(45deg)}
.hxa .today .rep{margin:34px 4px 0}
.hxa .today .rep h2{font-size:15px;margin:0 0 10px}
.hxa .today .rep ul{list-style:none;margin:0;padding:0}
.hxa .today .rep li{display:flex;gap:12px;padding:7px 0;border-top:1px solid var(--line);font-size:14px;color:var(--text-2)}
.hxa .today .rep li:first-child{border-top:0}
.hxa .today .rep li b{color:var(--text);min-width:2.2em;font-weight:700}
.hxa .today .stand{margin:22px 4px 0;font-size:13px;color:var(--text-3)}
@media (max-width:640px){.hxa .today .c{grid-template-columns:1fr;gap:4px;padding:16px}}
@media (prefers-reduced-motion:reduce){.hxa .today .fold::before{transition:none}}
`

    // 017g S1: the pins. Urgency is said in words and shown by order, never by colour alone; 44 px targets.
    const PINS_CSS = `
.hxa-pins{${TOKENS}color:var(--text);font-family:var(--font);font-size:15px;line-height:1.45;box-sizing:border-box;width:100%;max-height:max(88px,min(56vh,calc(100vh - 300px)));overflow-y:auto;padding:4px 8px 10px;margin-bottom:6px}
.hxa-pins *{box-sizing:border-box}
.hxa-pins .fl{display:flex;align-items:center;justify-content:space-between;gap:12px}
.hxa-pins .ft{min-width:0}
.hxa-pins.folded{padding-bottom:6px;flex-shrink:0;max-height:none;overflow:visible}
.hxa-pins.folded .hi{font-size:16px;margin:2px 0 0}
.hxa-pins.folded .lead{margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa-pins .fl .b{flex-shrink:0}
.hxa-pins .hi{font-size:22px;font-weight:700;letter-spacing:-.01em;margin:4px 0 0}
.hxa-pins .lead{font-size:15px;color:var(--text-2);margin:2px 0 12px}
.hxa-pins .list{display:flex;flex-direction:column;gap:8px}
.hxa-pins .pin{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 16px;outline:none}
.hxa-pins .pin.now{border-color:var(--wait);border-left-width:4px}
.hxa-pins .pin:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-pins .pk{display:flex;flex-wrap:wrap;gap:10px;font-size:13.5px;color:var(--text-2)}
.hxa-pins .pin.now .pw{color:var(--wait);font-weight:700}
.hxa-pins .kl{font-weight:700}
.hxa-pins .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hxa-pins .pt{font-size:16px;font-weight:700;margin:2px 0;line-height:1.3}
.hxa-pins .py{font-size:14.5px;color:var(--text-2);max-width:42em}
.hxa-pins .pa{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}
.hxa-pins .b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;font-size:15px;font-weight:500;padding:0 16px;min-height:44px;min-width:44px;border-radius:10px;background:var(--panel-2);color:var(--text)}
.hxa-pins .b.p{background:var(--accent);color:var(--on-accent)}
.hxa-pins .b:hover{filter:brightness(1.1)}
.hxa-pins .b:focus-visible,.hxa-pins .fold:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-pins .pin.done .pt,.hxa-pins .pin.done .py{opacity:.6}
.hxa-pins .pd{margin-top:8px;font-size:14.5px;color:var(--ok);font-weight:500}
.hxa-pins .fold{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:8px;min-height:44px;margin:6px 2px 0;font-size:15px;font-weight:500;color:var(--text)}
.hxa-pins .fold::before{content:'';width:7px;height:7px;border-right:2px solid var(--text-3);border-bottom:2px solid var(--text-3);transform:rotate(-45deg);transition:transform .2s}
.hxa-pins .fold[aria-expanded="true"]::before{transform:rotate(45deg)}
@media (prefers-reduced-motion:reduce){.hxa-pins .fold::before{transition:none}}
`

    // 017g S2: the pin's quiet "Look at it", and the canvas beside the chat.
    const CANVAS_CSS = `
.hxa-pins .b.look{background:none;padding:0 4px;margin:6px 0 -4px -4px;color:var(--accent);text-decoration:underline;text-underline-offset:3px}
.hxa-canvas{${TOKENS}color:var(--text);background:var(--bg);font-family:var(--font);font-size:15px;line-height:1.55;box-sizing:border-box;height:100%;overflow-y:auto;padding:16px 20px 32px}
.hxa-canvas *{box-sizing:border-box}
.hxa-canvas .top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;margin-bottom:12px}
.hxa-canvas .ct:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas .ct{font-size:19px;font-weight:700;line-height:1.3;margin:8px 0 0}
.hxa-canvas .acts{display:flex;gap:8px;flex-shrink:0}
.hxa-canvas .b{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;font-size:15px;font-weight:500;padding:0 14px;min-height:44px;min-width:44px;border-radius:10px;background:var(--panel-2);color:var(--text)}
.hxa-canvas .b:hover{filter:brightness(1.1)}
.hxa-canvas .b:focus-visible,.hxa-canvas .sheet:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas .papers{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
.hxa-canvas .papers .b[aria-pressed="true"]{background:var(--accent);color:var(--on-accent);font-weight:700}
.hxa-canvas .sheet{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px 18px;outline:none}
.hxa-canvas .paper{max-width:40em}
.hxa-canvas .paper h3{font-size:17px;margin:14px 0 4px}.hxa-canvas .paper h4,.hxa-canvas .paper h5,.hxa-canvas .paper h6{font-size:15.5px;margin:12px 0 4px}
.hxa-canvas .paper p{margin:0 0 10px}.hxa-canvas .paper ul{margin:0 0 10px;padding-left:20px}.hxa-canvas .paper li{margin:2px 0}
.hxa-canvas .quiet{color:var(--text-2)}
.hxa-canvas code{font-family:var(--mono);font-size:13.5px;background:var(--panel-2);border-radius:4px;padding:0 4px;overflow-wrap:anywhere}
.hxa-canvas .tw{overflow-x:auto;margin:0 0 12px}.hxa-canvas .tw:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.hxa-canvas table{border-collapse:collapse;font-size:14px;min-width:100%}
.hxa-canvas th,.hxa-canvas td{text-align:left;vertical-align:top;padding:6px 10px;border-bottom:1px solid var(--line)}
.hxa-canvas th{color:var(--text-2);font-weight:700}
@media (prefers-reduced-motion:reduce){.hxa-canvas *{transition:none!important;animation:none!important}}
`
    // 017g S3: cards look like pins, without the pins' own scroll box.
    const CARDS_CSS = PINS_CSS.replace(/\.hxa-pins/g, '.hxa-cards') + `
.hxa-cards{max-height:none;overflow:visible;padding:2px 0 6px;margin:6px 0 0;display:flex;flex-direction:column;gap:8px;max-width:44em}
`
    // 017h S1: the composer bar, ours. A quiet box in the panel colour, one accent Send.

    // 017i S1: the Register window, scoped to the rail and the page root. Dark first, light from the store.
    const HX_CSS = `
.hx-theme{--ground:#0e1311;--raised:#141b18;--sunk:#0a0e0c;--ink:#ebe7da;--muted:#a9b1a5;--faint:#8d968b;--line:rgba(235,231,218,.11);--line-2:rgba(235,231,218,.24);--brass:#cdae5c;--on-brass:#15110a;--brass-soft:rgba(205,174,92,.12);--due:#e9a58c;--ok:#9fcca9;--focus:#cfe5d5;--paper:#f6f5f1;--paper-ink:#1b1f1c;--paper-muted:#4f5751;--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;--sans:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",sans-serif;--t-xs:13px;--t-s:14px;--t-b:16px;--t-m:18px;--t-l:22px;--t-xl:28px;--t-2xl:36px;--lh:1.55;--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s7:48px;--s8:64px;--r1:4px;--r2:8px;--dur-s:160ms;--dur:220ms;--dur-l:320ms;--ease-out:cubic-bezier(.2,.7,.2,1);--rail-w:224px;background:var(--ground);color:var(--ink);font-family:var(--sans);font-size:var(--t-b);line-height:var(--lh);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
.hx-theme[data-theme="light"]{--ground:#f1f2ef;--raised:#ffffff;--sunk:#e5e8e3;--ink:#131815;--muted:#46504a;--faint:#535d56;--line:rgba(19,24,21,.12);--line-2:rgba(19,24,21,.28);--brass:#6b5316;--on-brass:#ffffff;--brass-soft:rgba(107,83,22,.09);--due:#9a3a22;--ok:#1f6b3a;--focus:#1d5340;--paper:#ffffff;--paper-ink:#1b1f1c;--paper-muted:#4f5751}
.hx-theme *{box-sizing:border-box}
.hx-theme button,.hx-theme input,.hx-theme textarea,.hx-theme select{font:inherit;color:inherit}
.hx-theme button{cursor:pointer}
.hx-theme h1,.hx-theme h2,.hx-theme h3,.hx-theme h4,.hx-theme p{margin:0}
.hx-theme ul,.hx-theme ol{margin:0;padding:0;list-style:none}
.hx-theme :focus-visible{outline:2px solid var(--focus);outline-offset:3px;border-radius:var(--r1)}
.hx-theme .sr{position:absolute!important;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.hx-theme .hx-label{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600}
.hx-theme .hx-muted{color:var(--muted)}.hx-theme .hx-faint{color:var(--faint)}
.hx-theme .hx-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--s2);min-height:44px;padding:0 var(--s5);border-radius:var(--r1);border:1px solid var(--line-2);background:transparent;color:var(--ink);font-weight:600;font-size:var(--t-b);white-space:nowrap;transition:background var(--dur-s) var(--ease-out),border-color var(--dur-s) var(--ease-out)}
.hx-theme .hx-btn.hx-primary{background:var(--brass);border-color:var(--brass);color:var(--on-brass)}
.hx-theme .hx-btn.hx-quiet{border-color:transparent;color:var(--muted);padding:0 var(--s3)}
.hx-theme .hx-btn[disabled]{opacity:.45;cursor:not-allowed}
.hx-theme .hx-btn:not(.hx-primary):not([disabled]):hover{border-color:var(--ink);background:var(--brass-soft)}
.hx-theme .hx-btn.hx-primary:not([disabled]):hover{filter:brightness(1.08)}
.hx-theme .hx-link{background:none;border:0;padding:0;color:var(--ink);text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:3px;font-weight:500;font-size:inherit}
.hx-theme .hx-link:hover{text-decoration-color:var(--brass)}
.hx-theme .hx-wrong{background:none;border:0;padding:var(--s1) 0;color:var(--faint);font-size:var(--t-s);text-decoration:underline;text-decoration-color:transparent;text-underline-offset:3px;min-height:32px}
.hx-theme .hx-wrong:hover{color:var(--ink);text-decoration-color:var(--line-2)}
/* rail */
.hx-rail{display:flex;flex-direction:column;height:100%;overflow:hidden;border-right:1px solid var(--line);padding:var(--s5) var(--s3);gap:var(--s1)}
.hx-rail .hx-mark{display:flex;align-items:baseline;gap:var(--s2);padding:0 var(--s3) var(--s6)}
.hx-rail .hx-mark b{font-family:var(--serif);font-size:var(--t-l);font-weight:600;letter-spacing:.01em}
.hx-rail .hx-mark span{font-size:var(--t-xs);color:var(--faint)}
.hx-nav{display:flex;align-items:center;gap:var(--s3);width:100%;min-height:44px;padding:0 var(--s3);border:0;border-radius:var(--r1);background:transparent;color:var(--muted);text-align:left;font-weight:500;position:relative;font-size:var(--t-b)}
.hx-nav svg{width:20px;height:20px;flex:none}
.hx-nav[aria-current="page"]{color:var(--ink);background:var(--raised)}
.hx-nav[aria-current="page"]::before{content:"";position:absolute;left:0;top:12px;bottom:12px;width:2px;background:var(--brass);border-radius:2px}
.hx-nav:hover{color:var(--ink)}
.hx-nav-sub{min-height:36px;padding-left:calc(var(--s3) + 28px);font-size:var(--t-s, 13px);font-weight:400}
.hx-nav-sub svg{width:16px;height:16px}
.hx-count{margin-left:auto;font-size:var(--t-xs);color:var(--faint);font-variant-numeric:tabular-nums}
.hx-foot{margin-top:auto;padding:var(--s3);font-size:var(--t-xs);color:var(--faint);line-height:1.5}
.hx-account{margin:0 0 var(--s3) -4px}
.hx-foot b{display:block;color:var(--muted);font-weight:600}
/* page frame */
.hx-root{display:grid;grid-template-rows:auto minmax(0,1fr);height:100%;min-width:0}
.hx-line{display:flex;align-items:center;gap:var(--s3);min-height:56px;padding:0 var(--s6);border-bottom:1px solid var(--line)}
.hx-line-btn{display:flex;align-items:center;gap:var(--s3);min-height:44px;flex:1 1 auto;min-width:0;background:none;border:0;padding:0;text-align:left}
.hx-pulse{width:8px;height:8px;border-radius:50%;background:var(--brass);flex:none;animation:hx-breathe 2.4s ease-in-out infinite}
.hx-who{font-family:var(--serif);font-weight:600;flex:none}
.hx-what{color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-step{color:var(--faint);font-size:var(--t-s);flex:none}
.hx-watch{flex:none;font-size:var(--t-s);color:var(--muted);display:flex;align-items:center;gap:var(--s1)}
.hx-line-btn:hover .hx-watch{color:var(--ink)}
.hx-watch svg{width:18px;height:18px}
@keyframes hx-breathe{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes hx-settle{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
.hx-scroll{overflow-y:auto;overscroll-behavior:contain;min-height:0}
.hx-page{max-width:1180px;padding:var(--s7) var(--s6) var(--s8);margin:0 auto}
.hx-head{display:grid;gap:var(--s2);margin-bottom:var(--s6)}
.hx-date{font-size:var(--t-s);color:var(--faint)}
.hx-title{font-family:var(--serif);font-size:var(--t-2xl);line-height:1.15;font-weight:500;letter-spacing:-.005em}
.hx-sub{color:var(--muted);font-size:var(--t-m);max-width:60ch}
/* today */
.hx-today{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:var(--s7);align-items:start}
.hx-today-main{display:grid;gap:var(--s6);min-width:0}
.hx-consult{display:grid;gap:var(--s5);padding:var(--s6);background:var(--raised);border-radius:var(--r2);border:1px solid var(--line);animation:hx-settle var(--dur) var(--ease-out)}
.hx-c-top{display:flex;align-items:baseline;gap:var(--s4);flex-wrap:wrap}
.hx-kind{font-size:var(--t-s);font-weight:700;letter-spacing:.04em;color:var(--brass)}
.hx-c-due{margin-left:auto;font-size:var(--t-s);color:var(--due);font-weight:600;white-space:nowrap;display:inline-flex;align-items:center;gap:var(--s2)}
.hx-c-due svg{width:16px;height:16px}
.hx-c-head{display:grid;gap:var(--s2)}
.hx-c-title{font-family:var(--serif);font-size:var(--t-xl);line-height:1.2;font-weight:500}
.hx-c-line{font-size:var(--t-m);color:var(--ink)}
.hx-why{display:grid;gap:2px;padding-left:var(--s4);border-left:1px solid var(--line-2)}
.hx-why p:first-child{color:var(--ink)}
.hx-src{font-size:var(--t-s);color:var(--faint)}
.hx-actions{display:flex;flex-wrap:wrap;gap:var(--s3);align-items:center}
.hx-actions .hx-wrong{margin-left:auto}
.hx-foot-row{display:flex;gap:var(--s4);align-items:center;flex-wrap:wrap;border-top:1px solid var(--line);padding-top:var(--s3);font-size:var(--t-s);color:var(--faint)}
.hx-answered{display:grid;gap:var(--s4);animation:hx-settle var(--dur) var(--ease-out)}
.hx-answered-you{display:flex;gap:var(--s3);align-items:baseline;flex-wrap:wrap}
.hx-answered-you .hx-label{color:var(--ok)}
.hx-answered-hax{font-family:var(--serif);font-size:var(--t-m);line-height:1.5}
.hx-filed{display:flex;align-items:center;gap:var(--s3);flex-wrap:wrap;font-size:var(--t-s);color:var(--muted)}
.hx-queue-head{display:flex;align-items:baseline;justify-content:space-between;gap:var(--s4);margin-bottom:var(--s2)}
.hx-queue{border-top:1px solid var(--line)}
.hx-q-item{display:grid;grid-template-columns:120px minmax(0,1fr) auto;gap:var(--s4);align-items:center;width:100%;min-height:56px;padding:var(--s2);border:0;border-bottom:1px solid var(--line);background:none;text-align:left;border-radius:0}
.hx-q-item[aria-current="true"]{background:var(--brass-soft)}
.hx-q-kind{font-size:var(--t-s);color:var(--muted);font-weight:600}
.hx-q-title{min-width:0}
.hx-q-title b{display:block;font-family:var(--serif);font-weight:500;font-size:var(--t-b);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hx-q-title span{display:block;font-size:var(--t-s);color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hx-q-when{font-size:var(--t-s);color:var(--faint);white-space:nowrap}
.hx-aside{display:grid;gap:var(--s6);position:sticky;top:var(--s5)}
.hx-report{display:grid;gap:var(--s2)}
.hx-report-text{font-size:var(--t-m);color:var(--ink)}
.hx-since{font-size:var(--t-s);color:var(--faint)}
.hx-next-list{display:grid;gap:var(--s3);border-top:1px solid var(--line);padding-top:var(--s3)}
.hx-next-list li{display:grid;grid-template-columns:96px minmax(0,1fr);gap:var(--s3);font-size:var(--t-s);color:var(--muted)}
.hx-next-when{color:var(--faint)}
.hx-next-when.now{color:var(--brass);font-weight:600}
/* search */
.hx-tabs{display:flex;gap:var(--s5);border-bottom:1px solid var(--line);margin-bottom:var(--s5)}
.hx-tab{background:none;border:0;border-bottom:2px solid transparent;padding:var(--s3) 0;color:var(--muted);font-weight:600;font-size:var(--t-b)}
.hx-tab[aria-selected="true"]{color:var(--ink);border-bottom-color:var(--brass)}
.hx-stage{margin-bottom:var(--s5)}
.hx-stage-head{display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid var(--line);padding-bottom:var(--s2);margin-bottom:var(--s1)}
.hx-stage-head h2{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600}
.hx-stage-head span{font-size:var(--t-s);color:var(--faint)}
.hx-role{display:grid;grid-template-columns:minmax(0,1fr) 220px 120px;gap:var(--s4);align-items:center;width:100%;min-height:64px;padding:var(--s3) var(--s2);border:0;border-bottom:1px solid var(--line);background:none;text-align:left;border-radius:0}
.hx-role:hover{background:var(--brass-soft)}
.hx-role-name b{display:block;font-family:var(--serif);font-weight:500;font-size:var(--t-m)}
.hx-role-name span{display:block;font-size:var(--t-s);color:var(--faint)}
.hx-role-stands{font-size:var(--t-s);color:var(--muted);min-width:0}
.hx-role-when{font-size:var(--t-s);color:var(--faint);text-align:right;white-space:nowrap}
.hx-book-row{display:grid;grid-template-columns:220px 120px minmax(0,1fr);gap:var(--s4);align-items:baseline;padding:var(--s3) var(--s2);border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-book-row b{font-family:var(--serif);font-weight:500;font-size:var(--t-b)}
.hx-book-row .k{color:var(--faint)}
.hx-book-row .n{color:var(--muted)}
/* you */
.hx-you{display:grid;grid-template-columns:200px minmax(0,1fr);gap:var(--s6);align-items:start}
.hx-toc{display:grid;gap:var(--s1);position:sticky;top:var(--s5)}
.hx-toc button{text-align:left;background:none;border:0;padding:var(--s2);color:var(--muted);border-radius:var(--r1);font-size:var(--t-s)}
.hx-toc button[aria-current="true"]{color:var(--ink);background:var(--raised)}
.hx-sect{padding:var(--s5) 0;border-top:1px solid var(--line)}
.hx-sect:first-child{border-top:0;padding-top:0}
.hx-sect-head h2{font-family:var(--serif);font-size:var(--t-l);font-weight:500}
.hx-sect-head p{color:var(--muted);font-size:var(--t-s);margin-top:var(--s1)}
.hx-facts{display:grid;margin-top:var(--s3)}
.hx-fact{display:grid;grid-template-columns:200px minmax(0,1fr) 220px;gap:var(--s4);align-items:baseline;padding:var(--s3) 0;border-bottom:1px solid var(--line)}
.hx-fact .k{color:var(--muted);font-size:var(--t-s)}
.hx-fact .v{font-size:var(--t-b)}
.hx-fact .s{color:var(--faint);font-size:var(--t-s)}
.hx-guess{display:flex;align-items:flex-start;justify-content:space-between;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-guess .s{color:var(--faint);font-size:var(--t-s);margin-top:2px}
.hx-guess-acts{display:flex;gap:var(--s2);flex:none}
.hx-rule{padding:var(--s3) 0;border-bottom:1px solid var(--line)}
.hx-rule .s{color:var(--faint);font-size:var(--t-s)}
.hx-doc{display:flex;align-items:center;justify-content:space-between;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-doc b{display:block;font-size:var(--t-b)}
.hx-doc span{color:var(--faint);font-size:var(--t-s)}
.hx-seg{display:inline-flex;border:1px solid var(--line-2);border-radius:var(--r1);padding:2px;gap:2px}
.hx-seg label{display:inline-flex;align-items:center;gap:var(--s2);padding:var(--s2) var(--s3);border-radius:2px;cursor:pointer;font-size:var(--t-s)}
.hx-seg label:has(input:checked){background:var(--brass);color:var(--on-brass)}
.hx-seg input{position:absolute;opacity:0;pointer-events:none}
/* plan */
.hx-goal{font-family:var(--serif);font-size:var(--t-xl);line-height:1.35;max-width:48ch;margin-bottom:var(--s2)}
.hx-tracks{display:grid;grid-template-columns:1fr 1fr;gap:var(--s4);margin:var(--s5) 0}
.hx-track{padding:var(--s5);border:1px solid var(--line);border-radius:var(--r2);background:var(--raised)}
.hx-track h3{font-family:var(--serif);font-size:var(--t-l);font-weight:500;margin:var(--s1) 0}
.hx-track p{color:var(--muted);font-size:var(--t-s)}
.hx-week{display:grid;grid-template-columns:160px 1fr 1fr;gap:var(--s4);padding:var(--s4) 0;border-bottom:1px solid var(--line)}
.hx-week.now{background:var(--brass-soft)}
.hx-week .wk{font-family:var(--serif);font-size:var(--t-b)}
.hx-week .tr{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600;margin-bottom:var(--s1)}
.hx-week ul{display:grid;gap:var(--s1);font-size:var(--t-s);color:var(--muted)}
.hx-gaps{display:grid;grid-template-columns:1fr 1fr;gap:var(--s4)}
.hx-gap{padding:var(--s4);border:1px solid var(--line);border-radius:var(--r2)}
.hx-gap b{font-size:var(--t-b)}
.hx-gap p{color:var(--muted);font-size:var(--t-s);margin-top:var(--s1)}
.hx-bar{height:4px;background:var(--line);border-radius:2px;margin-top:var(--s3);overflow:hidden}
.hx-bar i{display:block;height:100%;background:var(--brass);transform-origin:left}
/* sheet */
.hx-sheet{width:min(760px,92vw);max-height:88vh;padding:0;border:1px solid var(--line-2);border-radius:var(--r2);background:var(--raised);color:var(--ink);box-shadow:0 24px 80px rgba(0,0,0,.55);margin:auto}
.hx-sheet.hx-wide{width:min(1080px,96vw)}
.hx-sheet::backdrop{background:rgba(0,0,0,.58)}
.hx-sheet-bar{display:flex;align-items:center;justify-content:space-between;padding:var(--s4) var(--s5);border-bottom:1px solid var(--line)}
.hx-sheet-body{padding:var(--s5) var(--s6) var(--s7);overflow-y:auto;max-height:calc(88vh - 64px)}
.hx-sheet-close{background:none;border:0;padding:var(--s2);color:var(--muted);min-width:44px;min-height:44px}
.hx-dos-title{font-family:var(--serif);font-size:var(--t-xl);font-weight:500;line-height:1.2}
.hx-dos-stands{font-size:var(--t-m);margin:var(--s2) 0 var(--s5)}
.hx-dos-sect{margin-top:var(--s5);padding-top:var(--s4);border-top:1px solid var(--line)}
.hx-dos-sect h3{font-size:var(--t-xs);letter-spacing:.06em;text-transform:uppercase;color:var(--faint);font-weight:600;margin-bottom:var(--s2)}
.hx-fits{display:grid}
.hx-fits li{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:var(--s4);padding:var(--s2) 0;border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-fits .s{color:var(--faint)}
.hx-story{display:grid}
.hx-story li{display:grid;grid-template-columns:110px minmax(0,1fr);gap:var(--s4);padding:var(--s2) 0;border-bottom:1px solid var(--line);font-size:var(--t-s)}
.hx-story .d{color:var(--faint);white-space:nowrap}
.hx-story .s{display:block;color:var(--faint);font-size:var(--t-xs)}
.hx-story li.you .t>span:first-child{color:var(--ink);font-weight:600}
.hx-dos-paper{font-size:var(--t-s);color:var(--ink);line-height:1.6;max-width:44em}
.hx-dos-paper h3,.hx-dos-paper h4,.hx-dos-paper h5,.hx-dos-paper h6{text-transform:none;letter-spacing:0;color:var(--ink);font-weight:600}
.hx-dos-paper h3{font-size:var(--t-b);font-family:var(--serif);margin:var(--s4) 0 var(--s1)}.hx-dos-paper h4,.hx-dos-paper h5,.hx-dos-paper h6{font-size:var(--t-s);margin:var(--s3) 0 var(--s1)}
.hx-dos-paper p{margin:0 0 var(--s2)}.hx-dos-paper ul{margin:0 0 var(--s2);padding-left:20px;list-style:disc}.hx-dos-paper li{margin:2px 0}
.hx-dos-paper table{border-collapse:collapse;font-size:var(--t-xs)}.hx-dos-paper td,.hx-dos-paper th{border:1px solid var(--line);padding:4px 6px;text-align:left;vertical-align:top}
.hx-advert{background:var(--paper);color:var(--paper-ink);padding:var(--s5);border-radius:var(--r1);font-family:var(--serif);font-size:var(--t-b);line-height:1.6;white-space:pre-line}
.hx-paper-block{background:var(--paper);color:var(--paper-ink);padding:var(--s5);border-radius:var(--r1);font-family:var(--serif);font-size:var(--t-b);line-height:1.6;max-height:420px;overflow:auto;white-space:pre-wrap}
.hx-paper-block h4,.hx-paper-block h5{color:var(--paper-ink)}
.hx-paper-block .who{color:var(--paper-muted)}
.hx-cv{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--s4);margin-top:var(--s4)}
.hx-cv .hx-cv-paper{max-height:64vh;overflow:auto;margin:0}
.hx-cv-text{background:var(--paper);color:var(--paper-ink);padding:var(--s6);border-radius:var(--r1);font-family:var(--serif);font-size:15px;line-height:1.55}
.hx-cv-text h3{font-size:22px;margin:0 0 4px}
.hx-cv-text h4{font-size:16px;margin:16px 0 4px;letter-spacing:.02em}
.hx-cv-text h5{font-size:14px;margin:12px 0 2px;color:var(--paper-muted)}
.hx-cv-text p{margin:0 0 7px}
.hx-cv-text p.li{padding-left:10px}
.hx-cv iframe{width:100%;height:64vh;border:1px solid var(--line);border-radius:var(--r1);background:var(--paper)}
.hx-cv-none{padding:var(--s5);border:1px dashed var(--line-2);border-radius:var(--r1);color:var(--muted);font-size:var(--t-s)}
@media (max-width:900px){.hx-cv{grid-template-columns:1fr}}
/* watch */
.hx-tasks{display:grid;gap:var(--s3)}
.hx-task{border:1px solid var(--line);border-radius:var(--r2);background:var(--raised);overflow:hidden}
.hx-task summary{display:flex;align-items:center;gap:var(--s3);padding:var(--s4);cursor:pointer;list-style:none}
.hx-task summary::-webkit-details-marker{display:none}
.hx-task summary b{font-family:var(--serif);font-weight:500;font-size:var(--t-b);flex:1;min-width:0}
.hx-task summary .w{font-size:var(--t-s);color:var(--faint)}
.hx-task summary .w.now{color:var(--brass)}
.hx-task summary svg{width:18px;height:18px;transition:transform var(--dur-s) var(--ease-out)}
.hx-task[open] summary svg{transform:rotate(90deg)}
.hx-steps{padding:0 var(--s4) var(--s4);display:grid}
.hx-step{display:grid;grid-template-columns:20px minmax(0,1fr);gap:var(--s3);padding:var(--s2) 0;border-top:1px solid var(--line);font-size:var(--t-s)}
.hx-step .dot{width:8px;height:8px;border-radius:50%;border:1px solid var(--line-2);margin-top:7px}
.hx-step.done .dot{background:var(--ok);border-color:var(--ok)}
.hx-step.live .dot{background:var(--brass);border-color:var(--brass);animation:hx-breathe 2s ease-in-out infinite}
.hx-step .did{display:block;color:var(--faint);font-size:var(--t-xs)}
.hx-step .hx-step-w{color:var(--faint);font-size:var(--t-xs);display:block;margin-top:2px}
.hx-op{display:grid;gap:var(--s3);animation:hx-settle var(--dur) var(--ease-out)}
.hx-op-head{display:flex;gap:var(--s3);align-items:center;flex-wrap:wrap}
.hx-op-head svg{width:16px;height:16px;flex:none;color:var(--ok)}
.hx-op-head .hx-label{color:var(--ok)}
.hx-op-head.live .hx-label{color:var(--brass)}
.hx-op-head.failed .hx-label{color:var(--bad,#c0392b)}
.hx-op .hx-steps{padding:0;border:1px solid var(--line);border-radius:var(--r,8px);padding:0 var(--s3)}
.hx-op .hx-steps .hx-step:first-child{border-top:0}
.hx-talk-head{display:grid;grid-template-rows:auto auto;background:var(--ground);color:var(--ink)}
.hx-talk-headbar{display:flex;align-items:center;gap:var(--s3);min-height:48px;padding:0 var(--s6);border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.hx-talk-headbar > *{min-width:0}
.hx-system{margin-top:var(--s5);padding-top:var(--s3);border-top:1px solid var(--line);display:grid;gap:var(--s1)}
.hx-system .hx-label{padding:0 var(--s3)}
@media (max-width:1100px){.hx-today{grid-template-columns:1fr}.hx-aside{position:static;grid-template-columns:1fr 1fr}.hx-you{grid-template-columns:1fr}.hx-toc{position:static;display:flex;flex-wrap:wrap}.hx-tracks,.hx-gaps{grid-template-columns:1fr}.hx-role{grid-template-columns:minmax(0,1fr) 140px}.hx-role-stands{display:none}.hx-fact{grid-template-columns:150px minmax(0,1fr)}.hx-fact .s{grid-column:2}}
@media (prefers-reduced-motion:reduce){.hx-theme *{animation:none!important;transition:none!important}}
`

    function Style() { return h('style', null, CSS + LANE_CSS + TODAY_CSS + PINS_CSS + CANVAS_CSS + CARDS_CSS + ONBOARD_CSS) }
    function HxStyle() { return h('style', null, HX_CSS) }

    // ---- the column (the frame's `sidebar` seat) ----

    function ago(ms) {
      if (!ms) return ''
      const m = Math.round((Date.now() - ms) / 60000)
      if (m < 1) return 'now'
      if (m < 60) return `${m}m`
      const h = Math.round(m / 60)
      return h < 24 ? `${h}h` : `${Math.round(h / 24)}d`
    }

    function Chats({ rows, rail, openChat, active }) {
      const [all, setAll] = React.useState(false)
      if (!rows.length) return rail ? null : h('div', { className: 'row sub', style: { cursor: 'default' } }, h('span', { className: 'lbl' }, 'No other chats yet'))
      const shown = all ? rows : rows.slice(0, 10)
      return [
        ...shown.map((r) => h('button', { key: r.id, type: 'button', className: r.current && active === null ? 'row chat sub on' : 'row chat sub', 'aria-current': r.current && active === null ? 'page' : undefined, title: rail ? r.title : undefined, onClick: () => openChat(r.id) },
          h('span', { className: `st ${r.state}`, title: r.state === 'waiting' ? 'waiting for you' : r.state === 'unread' ? 'finished, not read' : r.state }),
          rail ? null : h('span', { className: 'lbl' }, r.title),
          rail ? null : h('span', { className: 'ago' }, ago(r.updatedAt)))),
        !rail && rows.length > 10 ? h('button', { key: 'more', type: 'button', className: 'more', onClick: () => setAll(!all) }, all ? 'Show fewer' : `Show all ${rows.length}`) : null,
      ]
    }

    function Column({ collapsed, drawer, usePanelInfo, useCampaign, useSystem, useSessions, useSessionStatus, useWorkspaces, renderSlot, select, toggle, newTask, openChat, openHome }) {
      const data = useCampaign((s) => s)
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const system = useSystem((s) => s)
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const [systemOpen, setSystemOpen] = React.useState(false)
      const [open, setOpen] = React.useState({ search: false, you: false, chats: false })
      const cfg = config()
      const go = (key) => select(key, { drawer: Boolean(drawer) })
      const rail = Boolean(collapsed) && !drawer
      const chats = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ready = Boolean(appWorkspace(workspaces?.items, cfg.workspace))
      const home = homeId()
      // A blank home chat is not in the chat list, so the main view's session is asked too.
      const atHome = active === null && Boolean(home) && (chats.some((r) => r.id === home && r.current) || navigation?.mainReference?.sessionId === home)
      const needsNow = data.today ? pinsView(data.today).pins.some((p) => p.urgency === 'now') : false
      const strip = liveStrip(chats)
      const flip = (k) => setOpen({ ...open, [k]: !open[k] })

      const row = (key, label, icon, onClick, { on = false, extra = null } = {}) => h('button', {
        key, type: 'button', className: on ? 'row on' : 'row', title: rail ? label : undefined, 'aria-current': on ? 'page' : undefined, onClick,
      }, h(Icon, { name: icon }), rail ? null : h('span', { className: 'lbl' }, label), extra)

      const rows = [row('home', 'Today', 'waiting', () => { if (openHome() && drawer) toggle() }, {
        on: atHome,
        extra: needsNow ? h('span', { className: 'dot', title: 'Something needs you now' }, h('span', { className: 'sr' }, ', needs you now')) : null,
      })]
      for (const v of VIEWS) {
        if (v.hidden) continue
        if (v.group) {
          if (rail) continue
          rows.push(h('button', { key: `g-${v.fold}`, type: 'button', className: 'row grp-row', 'aria-expanded': Boolean(open[v.fold]), onClick: () => flip(v.fold) },
            h(Icon, { name: v.icon }), h('span', { className: 'lbl' }, v.group), h('span', { className: open[v.fold] ? 'chev open' : 'chev' }, h(Icon, { name: 'chevron', size: 12 }))))
          continue
        }
        if (v.in && (rail || !open[v.in])) continue
        const key = KEY(v.id)
        rows.push(h('button', { key, type: 'button', className: `${active === key ? 'row on' : 'row'}${v.in ? ' sub' : ''}`, title: rail ? v.label : undefined, 'aria-current': active === key ? 'page' : undefined, onClick: () => go(key) },
          h(Icon, { name: v.icon }), rail ? null : h('span', { className: 'lbl' }, v.label), rail || !v.later ? null : h('span', { className: 'later' }, v.later)))
      }

      const bottom = []
      if (strip) {
        bottom.push(h('div', { key: 'strip', role: 'status', className: 'strip' },
          h('button', { type: 'button', className: 'row live', title: rail ? strip.text : undefined, onClick: () => go(KEY('running')) },
            h('span', { className: 'st running' }), rail ? null : h('span', { className: 'lbl' }, strip.text))))
      }
      if (system.length) {
        bottom.push(h('button', { key: 'system', type: 'button', className: 'row', title: rail ? 'System' : undefined, 'aria-expanded': systemOpen, onClick: () => setSystemOpen(!systemOpen) },
          h(Icon, { name: 'system' }), rail ? null : h('span', { className: 'lbl' }, 'System')))
        if (systemOpen) for (const e of system) {
          bottom.push(h('button', { key: `sys-${e.id}`, type: 'button', className: active === e.id ? 'row on sub' : 'row sub', title: rail ? e.label : undefined, onClick: () => go(e.id) },
            h(Icon, { name: 'chevron', size: 12 }), rail ? null : h('span', { className: 'lbl' }, e.label)))
        }
      }
      bottom.push(h('div', { key: 'settings' }, renderSlot ? renderSlot('sidebar.settings', { wide: !rail }) : null))

      return h('div', { className: rail ? 'hxa-col rail' : 'hxa-col', 'data-haxjobs': 'column' },
        h(Style),
        h('div', { className: 'head' },
          h('div', { className: 'logo', title: rail ? cfg.appName : undefined }, cfg.appName.charAt(0).toUpperCase()),
          rail ? null : h('span', { className: 'name' }, cfg.appName),
          rail ? null : h('button', { type: 'button', className: 'icon-btn', title: 'Fold the column', 'aria-label': 'Fold the column', onClick: toggle }, h(Icon, { name: 'fold' }))),
        rail ? h('button', { type: 'button', className: 'row', title: 'Open the column', 'aria-label': 'Open the column', onClick: toggle }, h(Icon, { name: 'fold' })) : null,
        h('div', { className: 'scroll' },
          h('nav', { 'aria-label': 'Places' }, rows),
          rail ? null : h('button', { key: 'chats', type: 'button', className: 'row grp-row', 'aria-expanded': open.chats, onClick: () => flip('chats') },
            h(Icon, { name: 'chat' }), h('span', { className: 'lbl' }, 'Chats'), h('span', { className: open.chats ? 'chev open' : 'chev' }, h(Icon, { name: 'chevron', size: 12 }))),
          !rail && open.chats ? [
            h('button', { key: 'new', type: 'button', className: 'row sub', disabled: !ready, title: ready ? 'A new chat with Hax' : 'Waiting for the workspace', onClick: () => newTask() }, h(Icon, { name: 'plus' }), h('span', { className: 'lbl' }, 'New chat')),
            h(Chats, { key: 'list', rows: chats.filter((r) => r.id !== home), rail, openChat, active }),
          ] : null),
        h('div', { className: 'bottom' }, bottom))
    }

    // ---- the pages (the frame's `main` seat, one key per view) ----

    function Ask({ ask, item }) {
      return ask ? h('button', { type: 'button', className: 'ask', title: 'Start a task with Hax on this', onClick: () => ask(item) }, 'Ask Hax') : null
    }

    function Step({ s, wait, ask }) {
      return h('div', { className: wait ? 'card wait' : 'card' },
        h('div', { className: 'crow' },
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 'kind' }, s.state === 'replied' ? 'reply' : s.state === 'to_send' ? 'to send' : s.state),
            h('div', { className: 'title' }, humanise(s.app_id)),
            h('div', { className: 'line' }, s.step)),
          s.due ? h('span', { className: 'when' }, when(s.due)) : null,
          h(Ask, { ask, item: { kind: 'step', s } })))
    }

    function Waiting({ data, cfg, ask }) {
      const w = waiting({ next: data.next, brief: data.brief, held: cfg.held })
      if (!w.groups.length) return h('div', { className: 'empty' }, 'Nothing is waiting for you.')
      const out = []
      for (const g of w.groups) {
        const n = g.id === 'inbox' ? g.items[0].roles.length : g.id === 'mail' ? g.items[0].n : g.items.length
        out.push(h('div', { className: 'sec', key: `s-${g.id}` }, g.title, h('span', null, String(n))))
        if (g.id === 'replies') for (const s of g.items) out.push(h(Step, { key: s.app_id, s, wait: true, ask }))
        if (g.id === 'to_send') for (const s of g.items) out.push(h(Step, { key: s.app_id, s, ask }))
        if (g.id === 'inbox') out.push(h('div', { className: 'card', key: 'inbox' },
          h('div', { className: 'kind' }, 'Watch tower'),
          h('div', { className: 'title' }, `${g.items[0].roles.length} new roles not scored yet`),
          h('ul', { className: 'rows' }, g.items[0].roles.map((r, i) => h('li', { key: i }, h('b', null, r.company), r.role, h('span', { className: 'r' }, r.place), h(Ask, { ask, item: { kind: 'inbox', r } }))))))
        if (g.id === 'mail') out.push(h('div', { className: 'card', key: 'mail' },
          h('div', { className: 'kind' }, 'Mail'),
          h('div', { className: 'title' }, `${g.items[0].n} messages Hax could not place on its own`)))
        if (g.id === 'questions') for (const [i, q] of g.items.entries()) out.push(h('div', { className: 'card', key: `q${i}` },
          h('div', { className: 'crow' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'kind' }, q.app_id === 'handoff' ? 'From the last handoff' : humanise(q.app_id)),
              h('div', { className: 'title' }, q.text)),
            h(Ask, { ask, item: { kind: 'question', q } }))))
      }
      if (w.held.length) out.push(h('div', { className: 'held', key: 'held' },
        h('span', null, h('b', null, `In the bin, ${w.held.length}: `), cfg.held.map((r) => r.why).join('; '), '. Kept out of this list.')))
      return out
    }

    function StepList({ steps, empty, ask }) {
      if (!steps.length) return h('div', { className: 'empty' }, empty)
      return steps.map((s) => h(Step, { key: s.app_id, s, wait: s.state === 'replied', ask }))
    }

    function People({ people, ask }) {
      const list = people?.contacts ?? []
      if (!list.length) return h('div', { className: 'empty' }, 'No people yet.')
      return h('div', { className: 'card' }, h('ul', { className: 'rows' }, list.map((p) =>
        h('li', { key: p.id }, h('b', null, p.name || p.id), `${p.role ?? ''}${p.company ? `, ${p.company}` : ''}`, h('span', { className: 'r' }, p.stage), h(Ask, { ask, item: { kind: 'person', p } })))))
    }

    const SOON = /^(Today|Tomorrow|By midnight)/
    const partOfDay = (d = new Date()) => (d.getHours() < 12 ? 'Morning' : d.getHours() < 18 ? 'Afternoon' : 'Evening')
    const listOf = (names, n = 2) => (names.length ? `: ${names.slice(0, n).join(', ')}${names.length > n ? ` and ${names.length - n} more` : ''}` : '')

    function Consultation({ c, draft, done, setDone }) {
      const answered = done[c.id]
      const reply = (text, after) => { const ok = text ? draft(text) : true; setDone({ ...done, [c.id]: ok === false ? 'Hax is not ready yet; try again in a moment' : after }) }
      const cls = `c${answered ? ' done' : ''}${/^Overdue/.test(c.when ?? '') ? ' late' : ''}`
      return h('article', { className: cls, 'data-kind': c.kind },
        h('div', { className: SOON.test(c.when ?? '') ? 'when soon' : 'when' }, c.when ?? ''),
        h('div', null,
          h('div', { className: c.kind === 'get_ready' ? 'k ready' : 'k' }, c.kind_label),
          h('div', { className: 't' }, c.title),
          c.why ? h('div', { className: 'w', title: c.why }, c.why) : null,
          answered ? h('div', { className: 'd', role: 'status' }, answered)
            : h('div', { className: 'acts' },
              (c.answers ?? []).map((a, i) => h('button', { key: i, type: 'button', className: a.primary ? 'b p' : 'b s',
                onClick: () => reply(a.reply, a.reply ? 'In a chat with Hax, ready for you to send' : 'Back tomorrow') }, a.label)),
              c.kind === 'go_ahead' && c.app_id ? h('button', { type: 'button', className: 'b q', onClick: () => reply(`About ${c.app_id}, that's wrong: `, 'In a chat with Hax: say what is wrong') }, "That's wrong") : null)))
    }

    function Today({ t, draft, name }) {
      const [done, setDone] = React.useState({})
      const [open, setOpen] = React.useState(false)
      if (!t) return h('div', { className: 'empty' }, 'Reading today...')
      const all = t.consultations.length + t.more_total
      const r = t.report
      const replyBits = [r.replies.interviews.length && `${r.replies.interviews.length} interview${r.replies.interviews.length > 1 ? 's' : ''}`,
        r.replies.tasks.length && `${r.replies.tasks.length} task${r.replies.tasks.length > 1 ? 's' : ''}`,
        r.replies.rejections.length && `${r.replies.rejections.length} no`, r.replies.acknowledged.length && `${r.replies.acknowledged.length} received`].filter(Boolean)
      const sheet = (list) => h('section', { className: 'sheet' }, list.map((c) => h(Consultation, { key: c.id, c, draft, done, setDone })))
      return h('div', { className: 'today' },
        h('div', { className: 'hi' }, `${partOfDay()}${name ? `, ${name}` : ''}.`),
        h('p', { className: 'lead' }, all ? `${all} thing${all > 1 ? 's' : ''} need${all > 1 ? '' : 's'} you.` : 'Nothing needs you right now.'),
        t.consultations.length ? sheet(t.consultations) : null,
        t.more.length ? h('button', { type: 'button', className: 'fold', 'aria-expanded': open, onClick: () => setOpen(!open) }, `${t.more_total} more, less urgent`) : null,
        open ? sheet(t.more) : null,
        h('section', { className: 'rep', 'aria-label': 'Since yesterday' },
          h('h2', null, 'Since yesterday'),
          h('ul', null,
            h('li', null, h('b', null, String(r.roles.found)), `new roles, ${r.roles.fit.length} fit${listOf(r.roles.fit)}`),
            h('li', null, h('b', null, String(r.replies.total)), `replies${replyBits.length ? `: ${replyBits.join(', ')}` : ''}`),
            t.next.length ? h('li', null, h('b', null, 'Next'), t.next.join('; ')) : null)),
        h('p', { className: 'stand' }, `${t.standing.waiting} applications out and waiting. ${t.standing.replied} replies to act on.`))
    }

    // ---- 017g S1: the pins, above the composer of the home chat ----

    const URGENCY_WORD = { now: 'needs you now', soon: 'coming up', later: 'when you can' }

    function Pin({ c, send, later, sent, at, focus, show, noLater = false }) {
      const done = sent[c.id]
      const answers = (c.answers ?? []).filter((a) => a.reply || (c.urgency !== 'now' && !noLater))
      const canLater = c.urgency !== 'now' && !noLater
      return h('article', { className: `pin ${c.urgency}${done ? ' done' : ''}`, 'data-pin': at, tabIndex: -1, ref: focus, 'aria-labelledby': `pin-t-${c.id}` },
        h('div', { className: 'pk' },
          c.when ? h('span', { className: 'pw' }, c.when) : null,
          h('span', { className: 'kl' }, c.kind_label),
          URGENCY_WORD[c.urgency] ? h('span', { className: 'sr' }, `, ${URGENCY_WORD[c.urgency]}`) : null),
        h('div', { className: 'pt', id: `pin-t-${c.id}` }, c.title),
        c.why ? h('div', { className: 'py' }, c.why) : null,
        isRoleId(c.app_id) ? h('button', { type: 'button', className: 'b look', 'data-look': '1', 'aria-label': `Look at ${c.title} beside the chat`,
          onClick: () => show({ app_id: c.app_id, title: c.title, kind: c.kind }) }, 'Look at it') : null,
        done ? h('div', { className: 'pd', role: 'status' }, done)
          : answers.length || canLater
            ? h('div', { className: 'pa' },
              answers.map((a, i) => h('button', { key: i, type: 'button', className: a.primary ? 'b p' : 'b', 'data-primary': a.primary ? '1' : undefined,
                onClick: () => (a.reply ? send(c, a.reply) : later(c)) }, a.label)),
              canLater && !answers.some((a) => !a.reply) ? h('button', { type: 'button', className: 'b', onClick: () => later(c) }, 'Later') : null)
            : null)
    }

    /** Focuses a pin and scrolls only the pin list to it, so the conversation above keeps its place. */
    function focusPin(el) {
      if (!el) return
      el.focus({ preventScroll: true })
      const box = el.closest('.hxa-pins')
      if (!box) return
      const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop
      if (top < box.scrollTop) box.scrollTop = top - 8
      else if (top + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = top + el.offsetHeight - box.clientHeight + 8
    }

    function Pins({ sessionId, inputActions, useCampaign, useHome, isHome: home, answer, reload, show }) {
      const data = useCampaign((s) => s)
      if (typeof useHome === 'function') useHome((x) => x)
      const [sent, setSent] = React.useState({})
      const [hidden, setHidden] = React.useState({})
      const [open, setOpen] = React.useState(false)
      // Owner, 2026-12-03: "always fold the pins". They open folded to one line so the thread keeps the room.
      const [expanded, setExpanded] = React.useState(false)
      // After folding, focus goes to "Show them", so a keyboard user does not lose their place.
      const showBtn = React.useRef(null)
      const refold = React.useRef(false)
      React.useEffect(() => { if (refold.current && showBtn.current) { refold.current = false; showBtn.current.focus() } })
      const foldUp = () => { refold.current = true; setExpanded(false) }
      const refs = React.useRef([])
      const mine = home(sessionId)
      React.useEffect(() => {
        if (!mine || typeof document === 'undefined') return undefined
        const onKey = (e) => {
          if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
          const t = e.target
          if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || t?.isContentEditable) return
          const box = document.querySelector('[data-conversation-region] [contenteditable="true"], [data-conversation-region] textarea')
          if (box) { e.preventDefault(); box.focus() }
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [mine])
      if (!mine) return null
      if (data.error && !data.today) {
        return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you' }, h(Style),
          h('p', { className: 'lead' }, 'Could not read your search.'),
          h('button', { type: 'button', className: 'b', onClick: reload }, 'Try again'))
      }
      if (!data.today) return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you', 'aria-busy': 'true' }, h(Style), h('p', { className: 'lead' }, 'Reading your search...'))
      const v = pinsView(data.today)
      const send = (c, text) => { if (answer(inputActions, c.id, text)) setSent({ ...sent, [c.id]: 'Sent to Hax' }) }
      const later = (c) => setHidden({ ...hidden, [c.id]: true })
      const shown = [...v.pins, ...(open ? v.more : [])].filter((c) => !hidden[c.id])
      refs.current = []
      const onKey = (e) => {
        const t = e.target
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || t?.isContentEditable) return
        const at = refs.current.findIndex((el) => el && el.contains(t))
        if (e.key === 'j' || e.key === 'k') {
          const next = Math.max(0, Math.min(refs.current.length - 1, (at < 0 ? -1 : at) + (e.key === 'j' ? 1 : -1)))
          focusPin(refs.current[next]); e.preventDefault()
        } else if (e.key === 'Enter' && at >= 0 && t === refs.current[at]) {
          refs.current[at].querySelector('[data-primary]')?.click(); e.preventDefault()
        } else if (e.key === 'o' && at >= 0 && t === refs.current[at]) {
          refs.current[at].querySelector('[data-look]')?.click(); e.preventDefault()
        }
      }
      const next = pinsFolded(v)
      if (!expanded) {
        return h('section', { className: 'hxa-pins folded', 'aria-label': 'Needs you' },
          h(Style),
          h('div', { className: 'fl' },
            h('div', { className: 'ft' },
              h('h2', { className: 'hi' }, `${v.greeting} ${v.lead}`),
              next ? h('p', { className: 'lead' }, next) : null),
            next ? h('button', { type: 'button', className: 'b', ref: showBtn, 'aria-expanded': false, 'aria-controls': 'hxa-pin-list', onClick: () => setExpanded(true) }, 'Show them') : null))
      }
      const fold = (e) => { if (e.key === 'Escape') { e.preventDefault(); foldUp() } else onKey(e) }
      return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you', onKeyDown: fold },
        h(Style),
        h('div', { className: 'fl' },
          h('div', { className: 'ft' },
            h('h2', { className: 'hi' }, v.greeting),
            h('p', { className: 'lead' }, v.lead)),
          h('button', { type: 'button', className: 'b', 'aria-expanded': true, 'aria-controls': 'hxa-pin-list', onClick: foldUp }, 'Fold')),
        h('div', { className: 'list', id: 'hxa-pin-list' }, shown.map((c, i) => h(Pin, { key: c.id, c, send, later, sent, show: show ?? (() => false), at: i, focus: (el) => { refs.current[i] = el } }))),
        v.more.length ? h('button', { type: 'button', className: 'fold', 'aria-expanded': open, onClick: () => setOpen(!open) },
          open ? 'Show fewer' : `${data.today.more_total} more, less urgent`) : null)
    }

    /** Inline bold only; everything else is plain text. */
    const inline = (text) => String(text).split(/(\*\*.+?\*\*|`[^`]+`)/g).filter(Boolean).map((part, i) => (
      part.startsWith('**') && part.endsWith('**') && part.length > 4 ? h('strong', { key: i }, part.slice(2, -2))
        : part.startsWith('`') && part.endsWith('`') && part.length > 2 ? h('code', { key: i }, part.slice(1, -1)) : part))

    function Paper({ text }) {
      const out = []
      let list = null
      mdBlocks(text).forEach((b, i) => {
        if (b.t === 'li') { if (!list) { list = []; out.push(h('ul', { key: `u${i}` }, list)) } list.push(h('li', { key: i }, inline(b.text))); return }
        list = null
        if (b.t === 'table') {
          const [head, ...rows] = b.rows
          out.push(h('div', { key: i, className: 'tw', tabIndex: 0, role: 'region', 'aria-label': 'Table' }, h('table', null,
            h('thead', null, h('tr', null, head.map((c, j) => h('th', { key: j, scope: 'col' }, inline(c))))),
            h('tbody', null, rows.map((r, k) => h('tr', { key: k }, r.map((c, j) => h('td', { key: j }, inline(c)))))))))
          return
        }
        out.push(b.t === 'h' ? h(`h${Math.min(6, b.level + 2)}`, { key: i }, inline(b.text)) : h('p', { key: i }, inline(b.text)))
      })
      return h('div', { className: 'paper' }, out)
    }

    // 017g S2: the canvas, a tab of DSH's right panel. It reads one role's papers and shows one at a time.
    function Canvas({ useCanvas, useTabInfo, step, returnFocus: giveBack }) {
      const stack = useCanvas((x) => x)
      const tabInfo = typeof useTabInfo === 'function' ? useTabInfo() : null
      const item = stack.at(-1)
      const id = item?.app_id
      const [state, setState] = React.useState({})
      const [pick, setPick] = React.useState(null)
      // After Back, focus goes to the heading of what is now shown, so a keyboard user keeps their place.
      const head = React.useRef(null)
      const refocus = React.useRef(false)
      React.useEffect(() => { if (refocus.current && head.current) { refocus.current = false; head.current.focus() } })
      const load = () => {
        if (!id) return
        setState({ loading: true })
        fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { cache: 'no-store' })
          .then((r) => r.json())
          .then((j) => setState(j.ok ? { data: j.data, id } : { error: j.error ?? 'error', id }))
          .catch((error) => setState({ error: String(error), id }))
      }
      React.useEffect(() => { setPick(null); load() }, [id])
      const closeTab = () => { try { tabInfo?.tab?.actions?.close?.() } catch {} giveBack?.() }
      const back = () => { if (stack.length > 1) { refocus.current = true; step({ back: true }) } else { step({ close: true }); closeTab() } }
      const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back() } }
      if (!item) return h('section', { className: 'hxa-canvas', 'aria-label': 'Beside the chat' }, h(Style), h('p', { className: 'quiet' }, 'Press "Look at it" on a pin in Today to see that role here.'))
      const papers = state.id === id ? paperOrder(item.kind, state.data?.papers ?? []) : []
      const shown = papers.find((p) => p.name === pick) ?? papers[0]
      return h('section', { className: 'hxa-canvas', 'aria-label': `${item.title ?? 'Role'}, beside the chat`, onKeyDown: onKey },
        h(Style),
        h('div', { className: 'top' },
          h('h2', { className: 'ct', tabIndex: -1, ref: head }, item.title ?? humanise(id)),
          h('div', { className: 'acts' },
            stack.length > 1 ? h('button', { type: 'button', className: 'b', onClick: back }, 'Back') : null,
            h('button', { type: 'button', className: 'b', onClick: () => { step({ close: true }); closeTab() } }, 'Close'))),
        state.loading || state.id !== id ? h('p', { className: 'quiet', 'aria-busy': 'true' }, 'Reading the papers...')
          : state.error ? h('div', { role: 'alert' }, h('p', { className: 'quiet' }, 'Could not read this role.'), h('button', { type: 'button', className: 'b', onClick: load }, 'Try again'))
            : !papers.length ? h('p', { className: 'quiet' }, 'Nothing written for this role yet.')
              : h(React.Fragment, null,
                h('div', { className: 'papers', role: 'group', 'aria-label': 'Papers' }, papers.map((p) => h('button', { key: p.name, type: 'button', className: 'b', 'aria-pressed': p === shown, onClick: () => setPick(p.name) }, p.label))),
                h('article', { className: 'sheet', tabIndex: 0, 'aria-label': shown.label }, h(Paper, { text: shown.text }),
                  shown.cut ? h('p', { className: 'quiet' }, 'This paper is long; the rest is in the role folder.') : null)))
    }

    // 017g S3: the roles a reply names, drawn under it from the search's own data.
    const STATE_LABEL = { to_send: 'Ready to go', waiting: 'Sent, waiting', replied: 'They replied', saved: 'Kept for later', held: 'In the bin' }
    function Cards({ turn, useChat, useCampaign, inputActions, answer, show }) {
      let nodes
      try { nodes = typeof useChat === 'function' ? useChat((x) => x?.legacy?.nodes) : undefined } catch { nodes = undefined }
      const data = useCampaign((x) => x)
      const [sent, setSent] = React.useState({})
      const [hidden, setHidden] = React.useState({})
      if (turn?.status !== 'closed' || !Array.isArray(nodes)) return null
      const cards = roleCards(turnText(nodes, turn.turn), data).filter((c) => !hidden[c.id])
      if (!cards.length) return null
      const send = (c, text) => { if (answer(inputActions, c.id, text)) setSent({ ...sent, [c.id]: 'Sent to Hax' }) }
      const later = (c) => setHidden({ ...hidden, [c.id]: true })
      return h('section', { className: 'hxa-cards', 'aria-label': cards.length === 1 ? 'The role this reply names' : 'The roles this reply names' },
        h(Style),
        cards.map((c, i) => {
          const shown = c.answers?.length
            ? { ...c, urgency: urgency(c) }
            : { ...c, urgency: 'later', kind_label: c.kind_label ?? STATE_LABEL[c.state] ?? 'In your search', why: c.why ?? (c.step ? humanStep(c.step) : null) }
          return h(Pin, { key: c.id, c: shown, send, later, sent, show: show ?? (() => false), at: `card-${i}`, focus: () => {}, noLater: !c.answers?.length })
        }))
    }

    function Body({ view, data, cfg, ask, draft }) {
      if (view.id === 'today') return h(Today, { t: data.today, draft: draft ?? (() => false), name: data.today?.person ?? null })
      const steps = data.next?.steps ?? []
      if (view.later) return h('div', { className: 'empty' }, `${view.label} arrives with Plan ${view.later}.`)
      if (view.id === 'waiting') return h(Waiting, { data, cfg, ask })
      if (view.id === 'people') return h(People, { people: data.people, ask })
      if (view.id === 'replies') return h(StepList, { steps: steps.filter((s) => s.state === 'replied'), empty: 'No replies waiting.', ask })
      if (view.id === 'sent') return h(StepList, { steps: steps.filter((s) => s.state === 'waiting'), empty: 'Nothing sent is waiting for a reply.', ask })
      if (view.id === 'held') return h(StepList, { steps: steps.filter((s) => isHeld(s, cfg.held)), empty: 'The bin is empty.', ask })
      if (view.id === 'roles') return h(StepList, { steps: steps.filter((s) => !isHeld(s, cfg.held)), empty: 'No roles in flight.', ask })
      return null
    }

    function Page({ view, useCampaign, reload, ask, draft }) {
      const data = useCampaign((s) => s)
      const cfg = config()
      React.useEffect(() => { if (typeof document !== 'undefined') document.title = `${view.label} · ${cfg.appName}` }, [view.id])
      const c = data.next ? counts({ next: data.next, brief: data.brief, people: data.people, held: cfg.held, today: data.today }) : {}
      const body = data.error && !data.next ? h('div', { className: 'err' }, `Could not read your search: ${data.error}`)
        : !data.next ? h('div', { className: 'empty' }, 'Reading your search...')
          : h(Body, { view, data, cfg, ask, draft })
      const at = data.at ? `Read ${data.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''
      return h('div', { className: 'hxa', 'data-haxjobs': `page-${view.id}` },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, view.label),
          view.id === 'waiting' && c.waiting !== undefined ? h('span', { className: 'sub' }, `${c.waiting} things, most urgent first`) : null,
          h('span', { className: 'at' }, data.loading ? 'Reading...' : at),
          h('button', { type: 'button', className: 'icon-btn', title: 'Read again', 'aria-label': 'Read again', onClick: reload }, h(Icon, { name: 'refresh' }))),
        h('div', { className: 'list' }, h('div', { className: 'wrap' }, body)))
    }

    // ---- 017i: the Register window. The rail, the Hax line, the four pages we own, and the sheet. ----

    const THEME_KEY = 'haxjobs.theme.v1'
    const readTheme = () => { try { return globalThis.localStorage?.getItem(THEME_KEY) === 'light' ? 'light' : 'dark' } catch { return 'dark' } }
    const themeStore = createStore(readTheme())
    try { globalThis.document?.documentElement?.setAttribute('data-hx-theme', readTheme()) } catch {}
    function setTheme(next) {
      if (next !== 'light' && next !== 'dark') return
      themeStore.set(next)
      try { globalThis.localStorage?.setItem(THEME_KEY, next) } catch {}
      try { globalThis.document?.documentElement?.setAttribute('data-hx-theme', next) } catch {}
    }

    const PLACES = [
      { id: 'today', label: 'Today', icon: 'today' },
      { id: 'search', label: 'Your search', icon: 'search' },
      { id: 'you', label: 'You', icon: 'you' },
      { id: 'plan', label: 'Plan', icon: 'plan' },
      { id: 'talk', label: 'Talk to Hax', icon: 'talk' },
    ]

    // One stroke family, 1.5 px, round joins (the mockup's icons).
    const ICON_PATHS = {
      today: [['circle', { cx: 10, cy: 10, r: 6.5 }], ['path', { d: 'M10 6.5V10l2.5 1.5' }]],
      search: [['path', { d: 'M3.5 6.5V15a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1H10L8.5 5h-4a1 1 0 0 0-1 1.5z' }]],
      you: [['circle', { cx: 10, cy: 7, r: 3 }], ['path', { d: 'M4 16.5c.8-3 3.2-4.5 6-4.5s5.2 1.5 6 4.5' }]],
      plan: [['rect', { x: 3.5, y: 4.5, width: 13, height: 12, rx: 1 }], ['path', { d: 'M3.5 8.5h13M7 3v3M13 3v3' }]],
      talk: [['path', { d: 'M4 5.5h12M4 9.5h12M4 13.5h7' }]],
      plus: [['path', { d: 'M10 5v10M5 10h10' }]],
      chev: [['path', { d: 'M7.5 5l5 5-5 5' }]],
      clock: [['circle', { cx: 10, cy: 10, r: 6.5 }], ['path', { d: 'M10 6.5V10l2.5 1.5' }]],
      tick: [['path', { d: 'M4.5 10.5l3.5 3.5 7.5-8' }]],
      close: [['path', { d: 'M5 5l10 10M15 5L5 15' }]],
      doc: [['path', { d: 'M6 3.5h6l3 3V16a.5.5 0 0 1-.5.5h-8.5a.5.5 0 0 1-.5-.5V4a.5.5 0 0 1 .5-.5z' }], ['path', { d: 'M12 3.5V7h3' }]],
    }
    function Icon({ name }) {
      const parts = ICON_PATHS[name] ?? []
      return h('svg', { viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' },
        parts.map(([tag, attrs], i) => h(tag, { key: i, ...attrs })))
    }

    /** Open consultations today, including the ones `hj today` folded into `more`. */
    /** What needs the person: every consultation (more_total counts the ones past the first four, shown or not), less what they answered today. */
    function openCount(today, sent = loadSent()) {
      if (!today) return 0
      const shown = [...(today.consultations ?? []), ...(today.more ?? [])]
      const total = (today.consultations?.length ?? 0) + (today.more_total ?? today.more?.length ?? 0)
      return Math.max(0, total - shown.filter((c) => sent?.[c.id]).length)
    }

    /** A role id as a title: the date dropped, the trailing code or number dropped, the first letter capital. */
    function roleTitle(appId) {
      const words = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-').filter(Boolean)
      while (words.length > 1 && /^[a-z]{0,2}\d{2,}$/i.test(words.at(-1))) words.pop()
      const text = words.join(' ')
      return text ? text[0].toUpperCase() + text.slice(1) : ''
    }

    /** A role's real name from the timeline index, or its id in words. */
    function roleName(id, index) {
      const r = index?.[id]
      if (r?.company && r?.role) return `${r.company}, ${r.role}`
      return roleTitle(id)
    }

    // What each kind of consultation means, in the app's own words. Not data: it explains the kind.
    const KIND_WHY = {
      your_turn: 'Only you can do this. Everything else is ready.',
      get_ready: 'Hax prepared this for your meeting.',
      go_ahead: 'Hax needs your word before this goes out.',
      tell_me: 'Hax needs a fact only you know.',
      news: 'Something came back from an application.',
      is_this_right: 'Hax guessed this and wants your word.',
      thats_wrong: 'A correction Hax kept.',
    }

    // The answers sent from Today, kept for the day so a reload does not ask the same question again.
    const SENT_KEY = 'haxjobs.sent.v1'
    const todayKey = () => new Date().toISOString().slice(0, 10)
    function loadSent() {
      try {
        const raw = JSON.parse(globalThis.localStorage?.getItem(SENT_KEY) ?? '{}')
        const day = todayKey()
        return Object.fromEntries(Object.entries(raw).filter(([, at]) => String(at).startsWith(day)))
      } catch { return {} }
    }
    function markSent(id) {
      const next = { ...loadSent(), [id]: new Date().toISOString() }
      try { globalThis.localStorage?.setItem(SENT_KEY, JSON.stringify(next)) } catch {}
      return next
    }
    function unmarkSent(id) {
      const next = { ...loadSent() }
      delete next[id]
      try { globalThis.localStorage?.setItem(SENT_KEY, JSON.stringify(next)) } catch {}
      return next
    }

    // 017k: what an operation run from a card did, kept for the day like the sent marks: an instant one's words and
    // undo, a task's chat. The operation itself is hj's; this only remembers what the card shows.
    const OPS_KEY = 'haxjobs.ops.v1'
    function loadOps() {
      try {
        const raw = JSON.parse(globalThis.localStorage?.getItem(OPS_KEY) ?? '{}')
        const day = todayKey()
        return Object.fromEntries(Object.entries(raw).filter(([, o]) => String(o?.at ?? '').startsWith(day)))
      } catch { return {} }
    }
    function keepOp(id, value) {
      const next = { ...loadOps() }
      if (value) next[id] = { ...value, at: new Date().toISOString() }
      else delete next[id]
      try { globalThis.localStorage?.setItem(OPS_KEY, JSON.stringify(next)) } catch {}
      return next
    }
    /** POST /haxjobs/op: run an operation ({ op, app_id }) or stop a task ({ stop }). */
    async function callOp(body) {
      const res = await globalThis.fetch('/haxjobs/op', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok || out.ok === false) throw Object.assign(new Error(out.error || `the operation did not run (${res.status})`), { status: res.status })
      return out
    }

    /** The one write: the answer is the client's message to the agent that owns the home chat. */
    async function sendToHax(sessionId, text) {
      const res = await globalThis.fetch('/haxjobs/answer', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ ...(sessionId ? { sessionId } : {}), text }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok || body.ok === false) throw Object.assign(new Error(body.error || `the answer did not send (${res.status})`), { status: res.status })
      return body
    }
    /** Plan 018 slice 4: the empty chat's first message, from the fork's composer, starts the home chat and opens it. */
    function listenStartChat() {
      if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => {}
      const onStart = (e) => {
        const text = String(e?.detail?.text ?? '').trim()
        if (!text || typeof e.detail.respond !== 'function') return
        e.detail.respond(postAnswer(homeId() ?? null, text).then((body) => { if (body?.sessionId) openChat(body.sessionId); return body }))
      }
      window.addEventListener('haxjobs:start-chat', onStart)
      return () => window.removeEventListener('haxjobs:start-chat', onStart)
    }
    async function postAnswer(sessionId, text) {
      const body = await sendToHax(sessionId, text)
      // A session made for this answer becomes the home chat, so Talk opens it next time.
      if (body.sessionId) stash.set(body.sessionId)
      return body
    }

    /** A next step as one short line for the aside: no app id, no ISO time, no parenthetical. */
    function shortStep(step) {
      let t = String(step ?? '').replace(/^[A-Za-z_]+:\s*/, '')
      t = t.replace(/\([^)]*\)/g, ' ')
      t = t.replace(/\b(by|on)\s+\d{4}-\d{2}-\d{2}(T[\d:]+Z?)?/ig, ' ')
      t = t.replace(/\b\d{4}-\d{2}-\d{2}(T[\d:]+Z?)?/g, ' ')
      t = t.split('. ')[0]
      const colon = t.indexOf(': ')
      if (colon > 0 && colon < 70) t = t.slice(0, colon)
      t = t.replace(/\s{2,}/g, ' ').replace(/[\s,;:]+$/, '').trim()
      if (t.length > 92) t = `${t.slice(0, 89).trimEnd()}…`
      return t ? t[0].toUpperCase() + t.slice(1) : ''
    }

    /** The report's sentence, from the real counts. */
    function reportText(report) {
      if (!report) return 'I am still reading your search.'
      const roles = report.roles ?? {}
      const replies = report.replies ?? {}
      const bits = []
      if (roles.found) bits.push(`read ${roles.found} new advert${roles.found === 1 ? '' : 's'}`)
      const scored = (roles.fit?.length ?? 0) + (roles.maybe ?? 0) + (roles.passed ?? 0)
      if (scored) bits.push(`scored ${scored}`)
      if (report.sent?.length) bits.push(`sent ${report.sent.length}`)
      const kinds = []
      if (replies.interviews?.length) kinds.push(`${replies.interviews.length} interview${replies.interviews.length === 1 ? '' : 's'}`)
      if (replies.rejections?.length) kinds.push(`${replies.rejections.length} no${replies.rejections.length === 1 ? '' : 'es'}`)
      if (replies.tasks?.length) kinds.push(`${replies.tasks.length} task${replies.tasks.length === 1 ? '' : 's'}`)
      const replyText = replies.total ? `${replies.total} repl${replies.total === 1 ? 'y' : 'ies'} came in${kinds.length ? ` (${kinds.join(', ')})` : ''}` : ''
      if (!bits.length && !replyText) return 'Nothing new since you last looked. I am still reading.'
      if (!bits.length) return `${replyText[0].toUpperCase()}${replyText.slice(1)}.`
      return `I ${bits.join(', ')}${replyText ? `, and ${replyText}` : ''}.`
    }

    function HxStyleTag() { return h('style', null, HX_CSS) }

    /** The page frame every page we own shares: the Hax line, then the page in a scroll area. */
    function HxPage({ id, useTheme, useSessions, useWorkspaces, useSessionStatus, select, children }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      return h('div', { className: 'hx-theme hx-root', 'data-theme': theme, 'data-page': id },
        h(HxStyleTag),
        h(HaxLine, { useSessions, useWorkspaces, useSessionStatus, onWatch: () => select(KEY('running'), {}) }),
        h('div', { className: 'hx-scroll' }, h('div', { className: 'hx-page' }, children)))
    }

    // 017i S2 on Talk: the chat's header is a single seat; this one keeps the shipped leading label and session header
    // and puts the live Hax line above them, so the line is at the top of every place.
    function TalkHeader({ renderSlot, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      return h('div', { className: 'hx-theme hx-talk-head', 'data-theme': theme },
        h(HxStyleTag),
        h(HaxLine, { useSessions, useWorkspaces, useSessionStatus, onWatch: () => select(KEY('running'), {}) }),
        h('div', { className: 'hx-talk-headbar' },
          renderSlot ? renderSlot('conversation.header.leading', {}) : null,
          renderSlot ? renderSlot('conversation.session.header', {}) : null))
    }

    function HaxLine({ useSessions, useWorkspaces, useSessionStatus, onWatch }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const rows = chatRows({ list, workspaces, statuses, workspace: config().workspace })
      const strip = liveStrip(rows)
      const text = strip ? strip.text.replace(/^Hax is working: /, '') : 'Reading your search'
      return h('div', { className: `hx-line${strip ? ' live' : ''}` },
        h('button', { type: 'button', className: 'hx-line-btn', onClick: onWatch, 'aria-label': 'Watch Hax work' },
          config().brand?.mark
            ? h('span', { className: 'hx-box hx-line-box', 'data-live': strip ? '' : undefined, 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: config().brand.mark } })
            : h('span', { className: 'hx-pulse', 'aria-hidden': 'true' }),
          h('span', { className: 'hx-who' }, 'Hax'),
          h('span', { className: 'hx-what' }, text),
          h('span', { className: 'hx-watch' }, 'Watch ', h(Icon, { name: 'chev' }))))
    }

    const J_CSS = `
.hx-theme{--hax:#1C9CE5;--hax-ink:#6cc3f2;--hax-soft:rgba(28,156,229,.14)}
.hx-theme[data-theme="light"]{--hax:#1C9CE5;--hax-ink:#0f6aa3;--hax-soft:rgba(28,156,229,.1)}
.hx-box svg,.hx-logo svg{display:block;width:100%;height:100%}
.hx-logo svg{height:32px;width:auto}
.hx-line-box{width:22px;height:22px;flex:none;display:inline-block}
.hx-hero-head{display:inline-flex;align-items:center;gap:14px}
.hx-hero-title{font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif;font-size:30px;font-weight:600;letter-spacing:.005em;color:var(--dsw-alias-label-primary,#ebe7da)}
.hx-rail{container-type:inline-size}
.hx-brand-box{display:none;flex:none;width:26px;height:26px}
@container (max-width:150px){.hx-rail .hx-nav{justify-content:center;padding:0;gap:0}.hx-rail .hx-nav > span{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}.hx-rail .hx-account{margin:0 0 var(--s3);display:flex;justify-content:center}.hx-rail .hx-foot{padding:var(--s3) 0}.hx-rail .hx-logo{display:none}.hx-rail .hx-brand-box{display:inline-block}.hx-rail .hx-brand{justify-content:center;padding:0 0 var(--s6);margin:0 calc(-1 * var(--s3))}.hx-rail .hx-foot-text{display:none}}
@media (prefers-reduced-motion:no-preference){
.hx-box[data-live] svg circle[fill="#fff"]{animation:hx-scan 1.8s ease-in-out infinite}
.hj-tool[data-state="running"] .hj-dot{animation:hj-pulse 1s ease-in-out infinite}
}
@keyframes hx-scan{0%,100%{transform:translateX(0)}50%{transform:translateX(86px)}}
@keyframes hj-pulse{0%,100%{opacity:1}50%{opacity:.35}}
.hx-rail .hx-brand{display:flex;align-items:center;gap:var(--s2);padding:0 var(--s3) var(--s6);min-height:28px}
.hx-theme.hj-tool{font-size:13px;line-height:24px;color:var(--muted);margin:0;font-family:var(--dsw-font-family,inherit)}
.hx-theme .hj-tool-row{display:flex;align-items:center;gap:8px;width:100%;min-height:24px;padding:0 6px;font-size:13px;line-height:24px;border:0;border-radius:6px;background:transparent;color:inherit;text-align:left}
.hj-tool-row:hover{background:var(--hax-soft)}
.hj-dot{width:7px;height:7px;border-radius:50%;flex:none;background:var(--line-2)}
.hj-tool[data-write] .hj-dot{background:var(--hax)}
.hj-tool[data-state="error"] .hj-dot{background:var(--due)}
.hj-say{color:var(--ink);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hj-tool:not([data-write]) .hj-say{color:var(--muted)}
.hj-state{margin-left:auto;padding-left:12px;font-size:12px;color:var(--faint);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:50%}
.hj-tool[data-state="error"] .hj-state{color:var(--due)}
.hj-tag{font-size:11px;padding:0 6px;border:1px solid var(--line-2);border-radius:999px;color:var(--faint)}
.hj-detail{margin:2px 0 8px 23px;padding:8px 12px;border-left:2px solid var(--line-2);display:grid;gap:8px;font-size:12px}
.hj-detail dl{display:grid;grid-template-columns:max-content 1fr;gap:2px 12px;margin:0}
.hj-detail dt{color:var(--faint)}.hj-detail dd{margin:0;color:var(--ink);word-break:break-word}
.hj-detail pre{margin:0;white-space:pre-wrap;word-break:break-word;max-height:260px;overflow:auto;font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:var(--muted)}
.hx-theme.hj-receipt{margin:10px 0 2px;font-family:var(--dsw-font-family,inherit);padding:10px 14px;border:1px solid var(--line);border-left:3px solid var(--hax);border-radius:0 8px 8px 0;background:var(--raised);display:grid;gap:6px;font-size:13px;color:var(--ink)}
.hj-receipt ul{display:grid;gap:4px}
.hj-receipt li{display:flex;gap:12px;align-items:baseline}
.hj-receipt li::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--hax);flex:none;transform:translateY(-2px)}
.hj-objects{display:grid;gap:10px;margin:10px 0}
.hx-theme .hj-role{font-family:var(--dsw-font-family,inherit);font-size:14px;border:1px solid var(--line-2);border-radius:10px;background:var(--raised);padding:14px 16px;display:grid;gap:8px;color:var(--ink)}
.hj-role header{display:grid;gap:2px}
.hj-role-title{margin:0;font-family:var(--serif);font-size:18px;font-weight:600;line-height:1.3}
.hj-stands{display:flex;align-items:center;gap:8px;font-size:14px}
.hj-stands-dot{width:8px;height:8px;border-radius:50%;background:var(--brass)}
.hj-stands-dot[data-event="application/submitted"],.hj-stands-dot[data-event="response/received"]{background:var(--ok)}
.hj-stands-dot[data-event="hold/set"],.hj-stands-dot[data-event="outcome/recorded"]{background:var(--faint)}
.hj-next{font-size:14px;color:var(--muted)}
.hj-actions{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.hj-actions .hx-btn{min-height:36px;padding:0 14px;font-size:14px}
.hx-theme.hj-choice{font-family:var(--dsw-font-family,inherit);margin:10px 0;padding:14px 16px;border:1px solid var(--line-2);border-radius:10px;background:var(--raised);display:grid;gap:10px;color:var(--ink)}
.hj-choice-q{font-family:var(--serif);font-size:17px;line-height:1.4}
.hj-err{color:var(--due);font-size:13px}
.hx-theme.hj-obj-wait{margin:10px 0;padding:12px 16px;border:1px dashed var(--line-2);border-radius:10px;color:var(--faint);font-size:13px}
.hj-raw{white-space:pre-wrap}
`
    /** The rail (the frame's `sidebar` seat): five places, the open count, and the privacy foot. */
    /** Plan 029: a page for an area the map names but the app has not built yet. It still offers Ask Hax. */
    function AreaView({ area, select }) {
      const plan = area?.built ?? 'later'
      return h('div', { className: 'hx-theme hx-root', 'data-page': area?.id ?? 'area' },
        h('div', { className: 'hx-scroll' }, h('div', { className: 'hx-page' },
          h('h1', { className: 'hx-title' }, area?.label ?? 'This screen'),
          h('p', { className: 'hx-sub' }, `This screen is not built yet. Plan ${plan} builds it.`),
          h('p', { className: 'hx-muted' }, 'You can still ask Hax to do the job now.'),
          h('button', { type: 'button', className: 'hx-btn', onClick: () => { try { startTask(`Help me with ${area?.label ?? 'this'}: `) } finally { select?.(null) } } }, 'Ask Hax'))))
    }

    function Rail({ useCampaign, useTheme, usePanelInfo, renderSlot, select, openChat }) {
      const data = useCampaign((s) => s)
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const open = openCount(data.today)
      return h('nav', { className: 'hx-theme hx-rail', 'data-theme': theme, 'aria-label': 'Places' },
        h(HxStyleTag),
        (() => {
          const b = config().brand ?? {}
          const logo = theme === 'light' ? b.logo : (b.logoDark ?? b.logo)
          return logo
            ? h('div', { className: 'hx-brand' },
              h(BrandSvg, { svg: logo, className: 'hx-logo', label: config().appName }),
              b.mark ? h(BrandSvg, { svg: b.mark, className: 'hx-box hx-brand-box', label: config().appName }) : null)
            : h('div', { className: 'hx-mark' }, h('b', null, 'Hax'), h('span', null, 'works for you'))
        })(),
        PLACES.flatMap((p) => [h('button', {
          key: p.id, type: 'button', className: 'hx-nav', title: p.label,
          'aria-current': (p.id === 'talk' ? active === null : active === KEY(p.id)) ? 'page' : undefined,
          // Talk opens the home chat, making it in the app's workspace when there is none (never a blank DSH chat).
          onClick: () => { if (p.id === 'talk') { openHome(); select(null) } else select(KEY(p.id)) },
        },
          h(Icon, { name: p.icon }), h('span', null, p.label),
          p.id === 'today' && open ? h('span', { className: 'hx-count', 'aria-label': `${open} need you` }, String(open)) : null),
          // Plan 020 slice 5: a fresh chat, so a quick question does not re-read a long day's conversation.
          p.id === 'talk' ? h('button', { key: 'new-chat', type: 'button', className: 'hx-nav hx-nav-sub', title: 'Start a new chat with Hax', onClick: () => { newHome(); select(null) } },
            h(Icon, { name: 'plus' }), h('span', null, 'New chat')) : null].filter(Boolean)),
        h('div', { className: 'hx-foot' },
          renderSlot ? h('div', { className: 'hx-account' }, renderSlot('sidebar.settings', {})) : null,
          h('div', { className: 'hx-foot-text' },
            h('b', null, 'On this computer only'),
            'Hax keeps your record on your device. It says nothing about you that you haven’t confirmed.')))
    }

    /** Plan 021: a person's first session, in place of Today: the stepper, their material and Hax's questions, and
     *  the model forming beside them. It reads the same payload the tools write, and reads it again while it is open,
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

    /** Today becomes the first session while onboarding is unfinished. */
    function TodayPage(props) {
      const data = props.useCampaign((s) => s)
      return onboardingOpen(data) ? h(OnboardingPane, { ...props, data }) : h(TodayView, props)
    }

    function TodayView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, openChat: openChatProp, select, reload }) {
      const data = useCampaign((s) => s)
      const today = data.today
      const [currentId, setCurrentId] = React.useState(null)
      const [sent, setSent] = React.useState(loadSent())
      const [busy, setBusy] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(null)
      const [ops, setOps] = React.useState(loadOps())
      // 017k: a card an operation took off Today stays for the day, done, so its Undo and its task stay in reach.
      const listed = today ? [...(today.consultations ?? []), ...(today.more ?? [])] : []
      const kept = Object.entries(ops).filter(([id, o]) => o?.card && !listed.some((c) => c.id === id)).map(([, o]) => o.card)
      const all = [...listed, ...kept]
      const open = all.filter((c) => !sent[c.id])
      const needs = openCount(today, sent)
      // 017k: with nothing chosen, a card whose task Hax is running now comes first, so a refresh lands back on it.
      const running = all.find((c) => ops[c.id]?.kind === 'task' && Date.now() - Date.parse(ops[c.id].at ?? '') < 30 * 60000)
      const current = all.find((c) => c.id === currentId) ?? running ?? open[0] ?? all[0] ?? null
      const due = open.filter((c) => c.due).length
      const hour = new Date().getHours()
      const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
      const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
      const nextSteps = (data.next?.steps ?? []).filter((s) => s.state === 'replied' || s.due).slice(0, 4)
      // 017k: an answer that is an operation runs in hj through the route; one that opens a paper opens it.
      const runOp = async (c, name, appId) => {
        setBusy(c.id); setError(null)
        try {
          const out = await callOp({ op: name, app_id: appId })
          const card = { id: c.id, app_id: c.app_id, kind: c.kind, kind_label: c.kind_label, title: c.title, why: c.why ?? null }
          if (out.kind === 'task') setOps(keepOp(c.id, { kind: 'task', op: name, app_id: appId, sessionId: out.sessionId, title: out.title, result: out.result, card }))
          else setOps(keepOp(c.id, { kind: 'instant', op: name, app_id: appId, said: out.said, undo: out.undo, card }))
          setCurrentId(c.id)
          setSent(markSent(c.id))
          reload?.()
        } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) } finally { setBusy(null) }
      }
      const undo = async (c) => {
        const o = ops[c.id]
        if (!o?.undo) return
        setBusy(c.id); setError(null)
        try {
          await callOp({ op: o.undo, app_id: o.app_id })
          setOps(keepOp(c.id, null)); setSent(unmarkSent(c.id)); reload?.()
        } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) } finally { setBusy(null) }
      }
      const stop = async (c) => {
        const o = ops[c.id]
        if (!o?.sessionId) return
        try { await callOp({ stop: o.sessionId }) } catch (err) { setError({ id: c.id, message: String(err.message ?? err) }) }
      }
      const forget = (c) => { setOps(keepOp(c.id, null)); setSent(unmarkSent(c.id)) }
      const nextCard = (c) => { const after = all.find((x) => x.id !== c.id && !sent[x.id]); setCurrentId(after?.id ?? null) }
      const send = async (c, a) => {
        if (a?.open) { setDossier({ id: c.app_id, title: c.title, focus: a.open }); return }
        if (a?.op?.name) return runOp(c, a.op.name, a.op.app_id ?? c.app_id)
        if (!a?.reply) return
        setBusy(c.id); setError(null)
        try {
          await postAnswer(homeId() || undefined, a.reply)
          setSent(markSent(c.id))
          const after = all.find((x) => x.id !== c.id && !sent[x.id])
          setCurrentId(after?.id ?? null)
        } catch (err) {
          if (err.status === 409) {
            // The chat is not live: open a chat with the answer drafted, so one press sends it.
            startTask(a.reply)
            select(null)
            setError({ id: c.id, message: 'The chat was not open. I put the answer in the composer; press Send.' })
          } else setError({ id: c.id, message: String(err.message ?? err) })
        } finally { setBusy(null) }
      }
      const wrong = (c) => { startTask(`That’s wrong about ${c.title}: `); select(null) }
      const talk = () => { const id = homeId(); if (id) openChat(id); select(null) }
      const head = needs
        ? `${needs === 1 ? 'One thing needs you' : `${needs} things need you`}. ${due ? (due === 1 ? 'One has a time on it.' : `${due} have a time on them.`) : 'None has a time on it.'}`
        : 'Nothing else needs you today.'
      return h(HxPage, { id: 'today', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('p', { className: 'hx-date' }, date),
          h('h1', { className: 'hx-title' }, `${hello}.`),
          h('p', { className: 'hx-sub', 'aria-live': 'polite' }, head)),
        h('div', { className: 'hx-today' },
          h('div', { className: 'hx-today-main' },
            current ? h(ConsultCard, { c: current, name: roleName(current.app_id, data.roles?.roles), sent: sent[current.id], busy: busy === current.id,
              op: ops[current.id] ?? null, onUndo: () => undo(current), onStop: () => stop(current), onForget: () => forget(current), onNext: () => nextCard(current),
              onRetry: () => { const o = ops[current.id]; if (o?.op) runOp(current, o.op, o.app_id) },
              onOpenPaper: (file) => setDossier({ id: current.app_id, title: current.title, focus: file }), onOpenChat: (id) => { (openChatProp ?? openChat)(id); select(null) },
              lane: { useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, reload }, error: error?.id === current.id ? error.message : null, onAnswer: (a) => send(current, a), onWrong: () => wrong(current), onTalk: talk, onDossier: () => setDossier({ id: current.app_id, title: current.title }), onLink: () => { const url = current.link; if (url) globalThis.open?.(url, '_blank', 'noopener') }, canDossier: isRoleId(current.app_id) })
              : h('div', { className: 'hx-consult' }, h('p', { className: 'hx-muted' }, data.loading || !today ? 'Reading your search…' : 'Nothing is waiting. I’ll bring you the next thing that needs you.')),
            h('section', { 'aria-labelledby': 'hx-queue' },
              h('div', { className: 'hx-queue-head' },
                h('h2', { className: 'hx-label', id: 'hx-queue' }, 'Today, by time'),
                h('span', { className: 'hx-faint', style: { fontSize: 'var(--t-s)' } }, `${all.length - open.length} of ${all.length} done`)),
              h('div', { className: 'hx-queue' },
                all.map((c) => h('button', {
                  key: c.id, type: 'button', className: 'hx-q-item', 'aria-current': c.id === current?.id ? 'true' : undefined,
                  onClick: () => { setCurrentId(c.id); setError(null) },
                },
                  h('span', { className: 'hx-q-kind' }, c.kind_label ?? c.kind ?? 'Hax'),
                  h('span', { className: 'hx-q-title' }, h('b', null, c.title), h('span', null, c.why ?? '')),
                  h('span', { className: 'hx-q-when' }, sent[c.id] ? 'Done' : (c.when ?? (c.due ? when(c.due) : 'No rush'))))))),
          ),
          h('aside', { className: 'hx-aside', 'aria-label': 'What Hax did and will do' },
            h('section', { className: 'hx-report' },
              h('h2', { className: 'hx-label' }, 'Since you last looked'),
              h('p', { className: 'hx-report-text' }, reportText(today?.report)),
              h('p', { className: 'hx-since' }, today?.report?.since ? `Last looked: ${when(today.report.since)}` : 'Read from your search just now.')),
            h('section', { className: 'hx-report' },
              h('h2', { className: 'hx-label' }, 'What I’ll do next'),
              h('ul', { className: 'hx-next-list' }, nextSteps.length
                ? nextSteps.map((s) => h('li', { key: s.app_id + s.step },
                  h('span', { className: `hx-next-when${s.due ? ' now' : ''}` }, s.due ? when(s.due) : 'Next'),
                  h('span', { className: 'hx-next-what' }, `${roleName(s.app_id, data.roles?.roles)} · ${shortStep(s.step)}`)))
                : h('li', null, h('span', { className: 'hx-next-when' }, 'Now'), h('span', { className: 'hx-next-what' }, 'Keep reading your search.')))))),
        dossier ? h(DossierSheet, { id: dossier.id, title: dossier.title, focus: dossier.focus, onClose: () => setDossier(null) }) : null)
    }

    /** 017k: the card after an instant operation: what hj did, in words, with its undo. */
    function OpDone({ op, busy, onUndo, onNext }) {
      return h('div', { className: 'hx-op', role: 'status' },
        h('div', { className: 'hx-op-head' }, h(Icon, { name: 'tick' }), h('span', { className: 'hx-label' }, 'Done'), h('span', null, op.said ?? 'Done')),
        h('p', { className: 'hx-src' }, 'Written to your search now, by you. No chat was needed.'),
        h('div', { className: 'hx-actions' },
          h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: onNext }, 'Next'),
          op.undo ? h('button', { type: 'button', className: 'hx-btn hx-quiet', disabled: busy, onClick: onUndo }, busy ? 'Undoing…' : 'Undo') : null))
    }

    /**
     * 017k: the card while a task runs: Hax works in a chat of its own, in the background. Its steps show here from the
     * chat's own to-do list (the haxjobs.task projection); Stop ends it, and the chat is one click away as the trace.
     * When it ends, the result file is looked for in the role's papers.
     */
    function OpTask({ op, lane, onStop, onForget, onRetry, onOpenPaper, onOpenChat }) {
      const { useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, reload } = lane ?? {}
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const row = chatRows({ list, workspaces, statuses, workspace: config().workspace }).find((r) => r.id === op.sessionId) ?? null
      const [ref, setRef] = React.useState(null)
      React.useEffect(() => {
        if (!retain || !op.sessionId) return undefined
        let held = null
        try { held = retain(op.sessionId); setRef(held) } catch { setRef(null) }
        return () => { held?.release?.() }
      }, [op.sessionId])
      const seen = React.useRef(false)
      if (row?.state === 'running' || row?.state === 'waiting') seen.current = true
      const age = Date.now() - Date.parse(op.at ?? '')
      const ended = Boolean(row) && row.state !== 'running' && row.state !== 'waiting' && (seen.current || age > 20000)
      const [found, setFound] = React.useState(null)
      const file = String(op.result ?? '').split('/').pop()
      React.useEffect(() => {
        if (!ended || !op.app_id) return undefined
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(op.app_id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json())
          .then((b) => { if (live) setFound(Boolean(b?.data?.papers?.some((p) => p.name === file))) })
          .catch(() => { if (live) setFound(false) })
        reload?.()
        return () => { live = false }
      }, [ended, op.app_id, file])
      const state = !ended ? (row?.state === 'waiting' ? 'waiting' : 'live') : found === null ? 'checking' : found ? 'done' : 'failed'
      const words = {
        live: ['Hax is on it', 'Working in the background. You can leave this page; the steps keep going.'],
        waiting: ['Hax needs you', 'It stopped to ask something in its chat.'],
        checking: ['Finished', 'Looking for the result…'],
        done: ['Ready', `${file} is written, in this role's papers.`],
        failed: ['Not written', `Hax ended without writing ${file}. The chat says why.`],
      }[state]
      return h('div', { className: 'hx-op', role: 'status', 'aria-live': 'polite' },
        h('div', { className: `hx-op-head${state === 'live' || state === 'waiting' ? ' live' : state === 'failed' ? ' failed' : ''}` },
          state === 'done' ? h(Icon, { name: 'tick' }) : null,
          h('span', { className: 'hx-label' }, words[0]), h('span', null, op.title ?? 'Hax task')),
        h('p', { className: 'hx-src' }, words[1]),
        ref && SessionProvider && renderSlot ? h(SessionProvider, { session: ref }, renderSlot('haxjobs.oplane', { row })) : null,
        h('div', { className: 'hx-actions' },
          state === 'done' ? h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: () => onOpenPaper(file) }, 'Open it') : null,
          state === 'live' ? h('button', { type: 'button', className: 'hx-btn', onClick: onStop }, 'Stop') : null,
          h('button', { type: 'button', className: `hx-btn${state === 'waiting' || state === 'failed' ? ' hx-primary' : ' hx-quiet'}`, onClick: () => onOpenChat(op.sessionId) }, 'Open the chat'),
          ended ? h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: state === 'failed' ? onRetry : onForget }, state === 'failed' ? 'Try again' : 'Clear') : null))
    }

    /** 017k: a task's steps on its card, from the chat's own projection (rendered inside that chat's SessionProvider). */
    function OpSteps({ useProjection, row }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const steps = task?.steps ?? []
      const running = row?.state === 'running' || Boolean(task?.running)
      const acts = (list) => (list ?? []).slice(-3).map((a, i) => h('span', { className: 'did', key: i }, `${a.verb} ${a.target}${a.failed ? ' (failed)' : ''}`))
      if (!steps.length) return h('div', { className: 'hx-steps' }, h('div', { className: `hx-step${running ? ' live' : ''}` }, h('span', { className: 'dot' }), h('span', null, running ? 'Reading and planning…' : 'No steps were listed.', acts(task?.before?.actions))))
      return h('div', { className: 'hx-steps' }, steps.map((st, i) => {
        const live = st.status === 'in_progress'
        const cls = st.status === 'completed' ? 'done' : live ? 'live' : st.status === 'failed' ? 'failed' : 'todo'
        return h('div', { className: `hx-step ${cls}`, key: i }, h('span', { className: 'dot' }), h('span', null, h('span', null, st.text), live ? acts(st.actions) : null))
      }))
    }

    function ConsultCard({ c, name, sent, busy, error, onAnswer, onWrong, onTalk, onDossier, onLink, canDossier, op, onUndo, onStop, onForget, onRetry, onNext, onOpenPaper, onOpenChat, lane }) {
      const answers = (c.answers ?? []).filter((a) => a.reply || a.op || a.open || a.primary)
      if (sent && op) {
        return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
          h('div', { className: 'hx-c-top' }, h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax')),
          h('div', { className: 'hx-c-head' }, h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title), c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
          op.kind === 'task'
            ? h(OpTask, { op, lane, onStop, onForget, onRetry, onOpenPaper, onOpenChat })
            : h(OpDone, { op, busy, onUndo, onNext }),
          error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null)
      }
      if (sent) {
        return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
          h('div', { className: 'hx-c-top' }, h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax')),
          h('div', { className: 'hx-c-head' }, h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title), c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
          h('div', { className: 'hx-answered', role: 'status' },
            h('div', { className: 'hx-answered-you' }, h(Icon, { name: 'tick' }), h('span', { className: 'hx-label' }, 'You answered'), h('span', null, 'Sent to Hax')),
            h('p', { className: 'hx-answered-hax' }, 'Hax has your answer. What it does next shows in your search, and it will bring you the next thing that needs you.'),
            h('div', { className: 'hx-actions' },
              h('button', { type: 'button', className: 'hx-btn hx-primary', onClick: onTalk }, 'See what Hax says'),
              h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: onTalk }, 'Change it in Talk'))))
      }
      return h('article', { className: 'hx-consult', 'aria-labelledby': 'hx-c-title' },
        h('div', { className: 'hx-c-top' },
          h('span', { className: 'hx-kind' }, c.kind_label ?? 'Hax'),
          c.due ? h('span', { className: 'hx-c-due' }, h(Icon, { name: 'clock' }), ' ', c.when ?? when(c.due)) : null),
        h('div', { className: 'hx-c-head' },
          h('h2', { className: 'hx-c-title', id: 'hx-c-title' }, c.title),
          c.why ? h('p', { className: 'hx-c-line' }, c.why) : null),
        h('div', { className: 'hx-why' },
          h('p', null, KIND_WHY[c.kind] ?? 'Hax brought this to you because it needs you.'),
          h('p', { className: 'hx-src' }, c.app_id ? `From your search: ${name}` : 'From your search')),
        h('div', { className: 'hx-actions' },
          answers.map((a, i) => h('button', {
            key: i, type: 'button', className: `hx-btn${a.primary || i === 0 ? ' hx-primary' : ''}`,
            disabled: busy || !(a.reply || a.op || a.open), onClick: () => onAnswer(a),
          }, a.label)),
          h('button', { type: 'button', className: 'hx-wrong', onClick: onWrong }, 'That’s wrong')),
        error ? h('p', { className: 'hx-src', role: 'alert' }, error) : null,
        h('div', { className: 'hx-foot-row' },
          canDossier ? h('button', { type: 'button', className: 'hx-link', onClick: onDossier }, 'Open the dossier') : null,
          c.link ? h('button', { type: 'button', className: 'hx-link', onClick: onLink }, 'Open the link') : null,
          h('span', null, busy ? 'Sending…' : 'Nothing else is waiting on this.')))
    }

    const PAPER_LABELS = { 'interview.md': 'Interview notes', 'fit.md': 'Why it fits', 'SEND.md': 'What goes out' }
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

    function YouView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const model = data.model
      const facts = model?.facts ?? []
      const guesses = facts.filter((f) => f.guess)
      const confirmed = facts.filter((f) => !f.guess)
      const gaps = model?.gaps ?? []
      const [cv, setCv] = React.useState(null)
      const documents = data.documents?.items ?? []
      const ask = (text) => { startTask(text); select(null) }
      return h(HxPage, { id: 'you', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'You'),
          h('p', { className: 'hx-sub' }, 'What Hax knows about you, and where each fact came from. It never says anything about you that isn’t here.')),
        h('div', { className: 'hx-you' },
          h('nav', { className: 'hx-toc', 'aria-label': 'On this page' },
            ['record', 'guesses', 'gaps', 'documents', 'theme'].map((id) => h('button', { key: id, type: 'button', onClick: () => { const el = document.getElementById(`hx-sect-${id}`); el?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } },
              id === 'record' ? 'Your record' : id === 'guesses' ? 'Hax’s guesses' : id === 'gaps' ? 'Gaps' : id === 'documents' ? 'Documents' : 'How it looks'))),
          h('div', null,
            h('section', { className: 'hx-sect', id: 'hx-sect-record', 'aria-labelledby': 'hx-h-record' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-record' }, 'Your record'), h('p', null, 'Facts you confirmed. Each one shows where it came from.')),
              facts.length ? h('div', { className: 'hx-facts' }, confirmed.map((f) => h('div', { className: 'hx-fact', key: f.path },
                h('span', { className: 'k' }, f.label), h('span', { className: 'v' }, f.value), h('span', { className: 's' }, f.source))))
                : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your record…' : 'The record could not be read.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-guesses', 'aria-labelledby': 'hx-h-guesses' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-guesses' }, 'Hax’s guesses'), h('p', null, 'Not used anywhere until you say yes.')),
              guesses.length ? guesses.map((f) => h('div', { className: 'hx-guess', key: f.path },
                h('div', null, h('p', null, `${f.label}: ${f.value}`), h('p', { className: 's' }, f.source)),
                h('div', { className: 'hx-guess-acts' },
                  h('button', { type: 'button', className: 'hx-btn', onClick: () => ask(`Yes, that’s right: ${f.label} is ${f.value}.`) }, 'Yes'),
                  h('button', { type: 'button', className: 'hx-btn hx-quiet', onClick: () => ask(`That’s wrong: ${f.label} is not ${f.value}.`) }, 'No'))))
                : h('p', { className: 'hx-muted' }, 'No guesses waiting. Everything Hax says about you is confirmed.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-gaps', 'aria-labelledby': 'hx-h-gaps' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-gaps' }, 'Gaps'), h('p', null, 'What would open more roles, from your record.')),
              gaps.length ? gaps.slice(0, 8).map((g) => h('div', { className: 'hx-rule', key: g.id }, h('p', null, g.what), h('span', { className: 's' }, g.kind.replace(/_/g, ' ')))) : h('p', { className: 'hx-muted' }, 'No gaps recorded.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-documents', 'aria-labelledby': 'hx-h-documents' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-documents' }, 'Documents'), h('p', null, 'Hax writes them from your record. Open one beside the page it prints as.')),
              documents.length ? documents.map((d) => h('div', { className: 'hx-doc', key: d.name },
                h('div', null, h('b', null, d.label), h('span', null, d.pdf ? 'Markdown beside the PDF' : 'Markdown only')),
                h('button', { type: 'button', className: 'hx-btn', onClick: () => setCv(d.name) }, d.pdf ? 'Open beside the PDF' : 'Open the CV')))
                : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your documents…' : 'No CVs found.')),
            h('section', { className: 'hx-sect', id: 'hx-sect-theme', 'aria-labelledby': 'hx-h-theme' },
              h('div', { className: 'hx-sect-head' }, h('h2', { id: 'hx-h-theme' }, 'How it looks'), h('p', null, 'Dark is easier at night. Light is easier outside.')),
              h('div', { className: 'hx-seg', role: 'radiogroup', 'aria-label': 'Appearance' },
                h('label', null, h('input', { type: 'radio', name: 'hx-theme', value: 'dark', checked: theme === 'dark', onChange: () => setTheme('dark') }), 'Dark'),
                h('label', null, h('input', { type: 'radio', name: 'hx-theme', value: 'light', checked: theme === 'light', onChange: () => setTheme('light') }), 'Light'))))),
        cv ? h(CvSheet, { name: cv, onClose: () => setCv(null) }) : null)
    }

    function PlanView({ useCampaign, useTheme, useSessions, useWorkspaces, useSessionStatus, select }) {
      const data = useCampaign((s) => s)
      const steps = (data.next?.steps ?? []).slice(0, 8)
      const roles = data.brief?.roles ?? {}
      const gaps = data.model?.gaps ?? []
      return h(HxPage, { id: 'plan', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'Plan'),
          h('p', { className: 'hx-sub' }, 'What is in front of you, and what Hax is doing about it.')),
        h('div', { className: 'hx-tracks' },
          h('div', { className: 'hx-track' }, h('span', { className: 'hx-label' }, 'In flight'), h('h3', null, `${(roles.replied ?? 0) + (roles.waiting ?? 0)} roles`), h('p', null, `${roles.replied ?? 0} need you, ${roles.waiting ?? 0} out, ${roles.to_send ?? 0} ready to send.`)),
          h('div', { className: 'hx-track' }, h('span', { className: 'hx-label' }, 'Saved for later'), h('h3', null, `${roles.saved ?? 0} saved`), h('p', null, `${roles.held ?? 0} in the bin. Hax keeps them out of Today until you take one out.`))),
        h('section', { className: 'hx-sect' },
          h('div', { className: 'hx-sect-head' }, h('h2', null, 'The next moves'), h('p', null, 'The steps `hj next` puts first, with their dates.')),
          steps.length ? h('div', { className: 'hx-facts' }, steps.map((s) => h('div', { className: 'hx-fact', key: s.app_id + s.step },
            h('span', { className: 'k' }, s.due ? when(s.due) : 'No date'),
            h('span', { className: 'v' }, roleName(s.app_id, data.roles?.roles)),
            h('span', { className: 's' }, shortStep(s.step)))))
            : h('p', { className: 'hx-muted' }, data.loading ? 'Reading your search…' : 'Nothing waiting.')),
        h('section', { className: 'hx-sect' },
          h('div', { className: 'hx-sect-head' }, h('h2', null, 'Gaps being filled'), h('p', null, 'What would open more roles, from your record.')),
          gaps.length ? h('div', { className: 'hx-gaps' }, gaps.slice(0, 6).map((g) => h('div', { className: 'hx-gap', key: g.id }, h('b', null, g.what), h('p', null, g.kind.replace(/_/g, ' ')))))
            : h('p', { className: 'hx-muted' }, 'No gaps recorded.')))
    }

    // ---- 017i slice 5: Watch, the trace design. The lanes keep the session-scoped task projection; the drawing is the
    // mockup's: one task opens to its steps, and each step carries what Hax did under it. ----

    function WatchPage({ useSessions, useSessionStatus, useWorkspaces, SessionProvider, renderSlot, retain, openChat, useTheme, select }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const cfg = config()
      const rows = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ids = laneIds(rows)
      const sig = ids.join(',')
      const refs = React.useRef(new Map())
      const [, setTick] = React.useState(0)
      React.useEffect(() => {
        const m = refs.current
        let changed = false
        for (const id of ids) if (!m.has(id)) { m.set(id, retain(id)); changed = true }
        for (const [id, ref] of [...m]) if (!ids.includes(id)) { ref.release(); m.delete(id); changed = true }
        if (changed) setTick((t) => t + 1)
      }, [sig])
      React.useEffect(() => () => { for (const ref of refs.current.values()) ref.release(); refs.current.clear() }, [])
      const byId = new Map(rows.map((r) => [r.id, r]))
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      const running = rows.filter((r) => r.state === 'running').length
      const tasks = ids.map((id, i) => {
        const ref = refs.current.get(id)
        if (!ref || !SessionProvider) return null
        return h(SessionProvider, { key: id, session: ref },
          renderSlot('haxjobs.lane', { row: byId.get(id), status: get(id), index: i, openChat }))
      })
      return h(HxPage, { id: 'watch', useTheme, useSessions, useWorkspaces, useSessionStatus, select },
        h('header', { className: 'hx-head' },
          h('h1', { className: 'hx-title' }, 'What Hax did'),
          h('p', { className: 'hx-sub' }, ids.length
            ? `${running ? `${running} running, ` : ''}${ids.length} shown. Every task opens to its steps, and each step says what Hax did under it.`
            : 'Nothing is running. A task appears here when Hax starts one.')),
        ids.length ? h('div', { className: 'hx-tasks' }, tasks) : null)
    }

    function WatchTask({ useProjection, row, status, index, openChat }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const steps = task?.steps ?? []
      const running = row?.state === 'running' || Boolean(task?.running)
      const title = task?.title || row?.title || 'Hax task'
      const [open, setOpen] = React.useState(running || index === 0)
      const word = running ? 'Now' : row?.state === 'waiting' ? 'Waiting on you' : row?.state === 'failed' ? 'Failed' : row?.ended ? 'Done' : 'Shown'
      const acts = (list) => (list ?? []).slice(-6).map((a, i) => h('span', { className: 'did', key: i }, `${a.verb} ${a.target}${a.failed ? ' (failed)' : ''}`))
      return h('details', { className: 'hx-task', open, onToggle: (e) => setOpen(e.currentTarget.open) },
        h('summary', null,
          h(Icon, { name: 'chev' }),
          h('b', null, title),
          h('span', { className: `w${running ? ' now' : ''}` }, word)),
        h('div', { className: 'hx-steps' },
          task?.before?.actions?.length ? h('div', { className: 'hx-step done', key: 'before' },
            h('span', { className: 'dot' }),
            h('span', null, h('span', null, 'Before the list'), acts(task.before.actions))) : null,
          steps.length ? steps.map((s, i) => {
            const live = s.status === 'in_progress'
            const state = s.status === 'completed' ? 'done' : live ? 'live' : s.status === 'failed' ? 'failed' : 'todo'
            return h('div', { className: `hx-step ${state}`, key: i },
              h('span', { className: 'dot' }),
              h('span', null,
                h('span', null, s.text),
                acts(s.actions),
                s.more ? h('span', { className: 'hx-step-w' }, `${s.more} earlier`) : null,
                live ? h('span', { className: 'hx-step-w' }, 'In progress') : state === 'todo' ? h('span', { className: 'hx-step-w' }, 'Next') : null))
          }) : h('div', { className: 'hx-step' }, h('span', { className: 'dot' }), h('span', null, running ? 'Hax has not listed its steps yet.' : 'No steps were listed.')),
          h('div', { className: 'hx-step', style: { borderTop: '0' } },
            h('span', null),
            h('button', { type: 'button', className: 'hx-link', onClick: () => openChat(row?.id) }, 'Open the chat'))))
    }

    // ---- 017b S5: Running, one lane per task ----

    const STATE_WORD = { running: 'running', waiting: 'waiting for you', failed: 'failed', done: 'done', stopped: 'stopped', idle: 'idle' }

    /** The projection's view; tolerant of a wrapper, since the hook's return shape is not part of a published contract. */
    function taskOf(raw) {
      if (raw && Array.isArray(raw.steps)) return raw
      const inner = raw?.view ?? raw?.value
      return inner && Array.isArray(inner.steps) ? inner : null
    }

    // A running step shows only its newest actions, so the rows below it do not move while Hax works (S6).
    const LIVE_ACTIONS = 6

    function Actions({ bucket, limit }) {
      const all = bucket?.actions ?? []
      const acts = limit && all.length > limit ? all.slice(-limit) : all
      const earlier = (bucket?.more ?? 0) + (all.length - acts.length)
      if (!acts.length && !earlier) return null
      return h('ul', { className: 'acts' },
        earlier ? h('li', { key: 'more' }, `${earlier} earlier`) : null,
        acts.map((a) => h('li', { key: a.id, className: a.failed ? 'bad' : undefined, title: a.source ? `${a.verb} ${a.target} (model ${a.source})` : `${a.verb} ${a.target}` }, h('b', null, a.verb), a.target)))
    }

    function LaneStep({ step, live, opened, toggle }) {
      const st = stepState(step, live)
      const open = opened ?? st.open
      const n = (step.actions?.length ?? 0) + (step.more ?? 0)
      return h('div', { className: `step ${st.state}` },
        h('button', { type: 'button', className: 'sh', 'aria-expanded': open, onClick: toggle },
          h('span', { className: 'mk', title: st.state }), h('span', null, step.text), n ? h('span', { className: 'n' }, String(n)) : null),
        open ? h(Actions, { bucket: step, limit: st.state === 'running' ? LIVE_ACTIONS : 0 }) : null)
    }

    /** A step not yet run, with remove and move controls (S6). */
    function EditStep({ text, at, last, edit }) {
      return h('div', { className: 'step todo' },
        h('div', { className: 'sh', style: { cursor: 'default' } },
          h('span', { className: 'mk' }), h('span', null, text),
          h('span', { className: 'ed' },
            h('button', { type: 'button', title: 'Move up', 'aria-label': `Move "${text}" up`, disabled: at === 0, onClick: () => edit({ kind: 'move', at, by: -1 }) }, '↑'),
            h('button', { type: 'button', title: 'Move down', 'aria-label': `Move "${text}" down`, disabled: last, onClick: () => edit({ kind: 'move', at, by: 1 }) }, '↓'),
            h('button', { type: 'button', title: 'Remove', 'aria-label': `Remove "${text}"`, onClick: () => edit({ kind: 'remove', at }) }, '×'))))
    }

    function AddStep({ edit }) {
      const [text, setText] = React.useState('')
      const add = () => { if (text.trim()) { edit({ kind: 'add', text }); setText('') } }
      return h('div', { className: 'addst' },
        h('input', { value: text, placeholder: 'Add a step', 'aria-label': 'Add a step', onChange: (e) => setText(e.target.value), onKeyDown: (e) => { e.stopPropagation(); if (e.key === 'Enter') add() } }))
    }

    /** One lane: a task's steps from the haxjobs.task projection, in the session the page put it in. */
    function Lane({ useProjection, useProposals, inputActions, propose: setProposal, sessionId, row, status, focused, folded, index, onFocus, openChat }) {
      const task = taskOf(useProjection ? useProjection('haxjobs.task') : undefined)
      const proposal = useProposals ? useProposals((all) => all[sessionId]) : undefined
      // A proposal clears once Hax's own list matches it (S6).
      React.useEffect(() => {
        if (proposal && task && proposalMatches(task.steps, proposal.list)) setProposal(sessionId, null)
      }, [task?.steps, proposal])
      const [opened, setOpened] = React.useState({})
      const state = taskState(task, status)
      const live = { running: state === 'running', waiting: state === 'waiting', ended: task?.ended ?? null }
      const title = (task?.title || row?.title || 'Untitled').trim()
      const steps = task?.steps ?? []
      const atWork = steps.find((s) => s.status === 'in_progress')
      const last = (atWork ?? (steps.length ? null : task?.before))?.actions?.at?.(-1)
      const cls = ['lane', focused ? 'focus' : '', folded ? 'folded' : '', state === 'waiting' ? 'wait' : ''].filter(Boolean).join(' ')
      const flip = (i, base) => setOpened({ ...opened, [i]: !(opened[i] ?? base) })
      // S6: the focused lane's steps not yet run can be changed, and a proposal stays shown until it clears.
      const editable = Boolean(focused && setProposal && task && (pendingOf(steps).length || proposal))
      const open = proposal ? openPart(steps, proposal.list) : pendingOf(steps)
      const edit = (e) => setProposal(sessionId, editSteps(open, e))
      const send = () => {
        if (!proposal) return
        const text = steerText(steps, open)
        openChat(sessionId)
        // The chat's composer belongs to this session; set the draft now and once more after the chat has mounted.
        const put = () => { try { inputActions?.setDraft(text) } catch (error) { console.warn('haxjobs-shell: could not put the steer in the composer', error) } }
        put()
        setTimeout(put, 400)
        setProposal(sessionId, open, true)
      }
      return h('section', { className: cls, 'data-lane': sessionId, 'aria-label': title, onMouseDown: onFocus },
        h('div', { className: 'lh', onDoubleClick: () => openChat(sessionId) },
          h('span', { className: 'num' }, String(index + 1)),
          h('span', { className: `st ${state}`, title: STATE_WORD[state] }),
          h('div', { style: { minWidth: 0 } },
            h('div', { className: 't' }, title),
            h('div', { className: 'it' }, [task?.item ? humanise(task.item.replace(/^contact:/, '')) : null, STATE_WORD[state]].filter(Boolean).join(' · '))),
          h('button', { type: 'button', className: 'open', title: 'Open the chat (Enter)', onClick: (e) => { e.stopPropagation(); openChat(sessionId) } }, 'Open chat')),
        folded ? null : [
          state === 'running' && last ? h('div', { className: 'now', key: 'now' }, h('b', null, 'now '), `${last.verb} ${last.target}`) : null,
          h('div', { className: 'steps', key: 'steps' },
            !task ? h('div', { className: 'quiet' }, 'Reading the task...')
              : !steps.length
                ? [h('div', { className: 'quiet', key: 'q' }, state === 'running' ? 'Hax has not listed its steps yet.' : 'No steps were listed.'), h(Actions, { key: 'b', bucket: task.before })]
                : [
                  task.before?.actions?.length ? h(LaneStep, { key: 'before', step: { text: 'Before the list', status: 'completed', ...task.before }, live, opened: opened.before, toggle: () => flip('before', false) }) : null,
                  ...steps.map((s, i) => (editable && s.status === 'pending' ? null : h(LaneStep, { key: i, step: s, live, opened: opened[i], toggle: () => flip(i, stepState(s, live).open) }))),
                  editable ? h(Steer, { key: 'steer', list: open, proposal, edit, send, discard: () => setProposal(sessionId, null) }) : null,
                ]),
        ])
    }

    /** The steps not yet run, editable in the focused lane; a change is a proposal, shown dashed until Hax takes it up. */
    function Steer({ list, proposal, edit, send, discard }) {
      const rows = list.map((t, i) => h(EditStep, { key: `${i}:${t}`, text: t, at: i, last: i === list.length - 1, edit }))
      const add = proposal?.sent ? null : h(AddStep, { key: 'add', edit })
      if (!proposal) return [...rows, add]
      return h('div', { className: 'prop' },
        h('div', { className: 'ph' },
          proposal.sent ? 'Your change, sent' : 'Your change, not sent yet',
          proposal.sent
            ? h('span', { className: 'sent' }, 'waiting for Hax to update its list')
            : h('button', { type: 'button', className: 'go', 'aria-label': 'Send to Hax', title: 'Puts the change in the chat as a draft; you press Steer or Send', onClick: send }, 'Send to Hax'),
          h('button', { type: 'button', onClick: discard }, 'Discard')),
        rows, add)
    }

    /** The Running page: retains each lane's session while it is shown, and renders a lane in it. */
    function RunningPage({ useSessions, useSessionStatus, useWorkspaces, SessionProvider, renderSlot, retain, openChat }) {
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const cfg = config()
      const rows = chatRows({ list, workspaces, statuses, workspace: cfg.workspace })
      const ids = laneIds(rows)
      const sig = ids.join(',')
      const refs = React.useRef(new Map())
      const [, setTick] = React.useState(0)
      const [focus, setFocus] = React.useState(0)
      const [folded, setFolded] = React.useState({})
      React.useEffect(() => {
        const m = refs.current
        let changed = false
        for (const id of ids) if (!m.has(id)) { m.set(id, retain(id)); changed = true }
        for (const [id, ref] of [...m]) if (!ids.includes(id)) { ref.release(); m.delete(id); changed = true }
        if (changed) setTick((t) => t + 1)
      }, [sig])
      React.useEffect(() => () => { for (const ref of refs.current.values()) ref.release(); refs.current.clear() }, [])
      React.useEffect(() => { if (typeof document !== 'undefined') document.title = `Running · ${cfg.appName}` }, [])
      const at = Math.min(focus, Math.max(ids.length - 1, 0))
      const byId = new Map(rows.map((r) => [r.id, r]))
      const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
      const onKey = (e) => {
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || e.target?.isContentEditable) return
        if (!ids.length) return
        if (e.key === ']') setFocus((at + 1) % ids.length)
        else if (e.key === '[') setFocus((at - 1 + ids.length) % ids.length)
        else if (/^[1-6]$/.test(e.key) && Number(e.key) <= ids.length) setFocus(Number(e.key) - 1)
        else if (e.key === 'o') setFolded({ ...folded, [ids[at]]: !folded[ids[at]] })
        else if (e.key === 'Enter') openChat(ids[at])
        else return
        e.preventDefault()
      }
      const running = rows.filter((r) => r.state === 'running').length
      const lanes = ids.map((id, i) => {
        const ref = refs.current.get(id)
        if (!ref || !SessionProvider) return null
        return h(SessionProvider, { key: id, session: ref },
          renderSlot('haxjobs.lane', { row: byId.get(id), status: get(id), index: i, focused: i === at, folded: Boolean(folded[id]), onFocus: () => setFocus(i), openChat }))
      })
      return h('div', { className: 'hxa', 'data-haxjobs': 'page-running' },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, 'Running'),
          h('span', { className: 'sub' }, ids.length ? `${running} running, ${ids.length} shown` : ''),
          ids.length ? h('span', { className: 'keys' }, h('kbd', null, '['), h('kbd', null, ']'), ' lane', h('kbd', null, 'o'), ' fold', h('kbd', null, 'Enter'), ' chat') : null),
        ids.length
          ? h('div', { className: 'lanes', tabIndex: 0, onKeyDown: onKey }, lanes)
          : h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Nothing running. Start one with New task, or Ask Hax on any item.')))
    }

    // ---- Plan 017j: the conversation is the app's own ----
    //
    // DSH keeps the plumbing (log, assembly, streaming, approvals); the app draws what the person reads, through DSH's
    // own seats: `tool.call.toolview` (one row per hj tool, by wire name), `conversation.chat.markdown.fence` (a live object
    // per fence language), `conversation.chat.turnTail` (the receipt under a turn), and the empty chat's mark and frame.

    /** The hj tools, in the person's words. read: true when the call changes nothing. say(args) is the line. */
    const role$ = (a) => (a?.app_id ? roleLabel(a.app_id) : '')
    const HJ_WORDS = {
      brief: { read: true, say: () => 'Read the brief' },
      next: { read: true, say: () => 'Checked what is due next' },
      today: { read: true, say: () => 'Gathered what needs you today' },
      timeline_status: { read: true, say: () => 'Read where each role stands' },
      timeline_check: { read: true, say: () => 'Checked the timeline is sound' },
      timeline_add: { say: (a) => joinBits(`Wrote to your timeline: ${eventWords(a?.event, a?.kind)}`, role$(a)) },
      posting_save: { say: (a) => joinBits('Saved the advert', role$(a)) },
      posting_gates: { read: true, say: (a) => joinBits('Checked right to work and residence', role$(a)) },
      profile_gate: { read: true, say: (a) => joinBits('Checked hours, pay and contract', role$(a)) },
      profile_route: { read: true, say: (a) => joinBits('Matched the role to one of your profiles', role$(a)) },
      profile_list: { read: true, say: () => 'Read your employment profiles' },
      source_check: { read: true, say: (a) => joinBits('Checked the agency', a?.host ?? a?.name ?? '') },
      source_posting: { read: true, say: (a) => joinBits('Traced the advert to the employer', role$(a)) },
      agency: { read: true, say: (a) => joinBits('Looked up the agency', a?.name ?? '') },
      answer: { read: true, say: (a) => joinBits('Looked up how to answer', a?.question ?? '') },
      bank_add: { say: () => 'Added an answer to your bank' },
      bank_set: { say: (a) => joinBits('Changed an answer in your bank', a?.id ?? a?.key ?? '') },
      bank_seen: { say: () => 'Noted how a form question was answered' },
      model_get: { read: true, say: (a) => joinBits('Read your record', pathWords(a?.path)) },
      model_find: { read: true, say: (a) => joinBits('Searched your record', a?.query ?? a?.theme ?? '') },
      model_set: { say: (a) => joinBits('Changed your record', pathWords(a?.path)) },
      model_add: { say: (a) => joinBits('Added to your record', pathWords(a?.path)) },
      model_check: { read: true, say: () => 'Checked the model is sound' },
      model_audit: { read: true, say: () => 'Audited the model blocks' },
      model_status: { read: true, say: () => 'Read the model at a glance' },
      model_names: { read: true, say: () => 'Read the model names' },
      model_names_write: { say: () => 'Wrote the model name registry' },
      model_rename: { say: (a) => joinBits('Renamed a model object', a?.to ?? '') },
      model_merge: { say: (a) => joinBits('Merged two model objects', a?.into ?? '') },
      model_migrate: { say: () => 'Brought the model to the current schema' },
      model_lease: { say: (a) => `Model lease ${a?.action ?? 'status'}` },
      modelling_show: { read: true, say: () => 'Read the modelling plan' },
      modelling_set: { say: (a) => joinBits('Wrote the modelling plan', a?.plan?.headline ?? '') },
      modelling_agree: { say: () => 'Recorded your agreement to the modelling plan' },
      modelling_check: { read: true, say: () => 'Checked the modelling plan' },
      modelling_plan: { read: true, say: () => 'Proposed a modelling plan' },
      modelling_merge: { read: true, say: () => 'Merged the voices' },
      modelling_due: { read: true, say: () => 'Checked whether the modelling plan needs work' },
      cv_edit: { say: (a) => joinBits('Edited a CV', a?.name ?? '') },
      pack: { say: (a) => joinBits('Packed the application', role$(a)) },
      lint: { read: true, say: () => 'Checked the wording against your rules' },
      fill_record: { say: (a) => joinBits('Recorded the form as filled', role$(a)) },
      refill_plan: { read: true, say: (a) => joinBits('Planned a refill', role$(a)) },
      hold_set: { say: (a) => joinBits('Binned', role$(a) || a?.contact_id || '') },
      hold_lift: { say: (a) => joinBits('Taken out of the bin', role$(a) || a?.contact_id || '') },
      hold_list: { read: true, say: () => 'Looked in the bin' },
      save_role: { say: (a) => joinBits('Kept for later', role$(a)) },
      unsave_role: { say: (a) => joinBits('Took off the later list', role$(a)) },
      saved_list: { read: true, say: () => 'Listed the roles kept for later' },
      contact_add: { say: (a) => joinBits('Added a person to your book', a?.name ?? a?.contact_id ?? '') },
      contact_stage: { say: (a) => joinBits('Logged a message to', a?.contact_id ?? '') },
      contact_due: { read: true, say: () => 'Checked who is due a follow-up' },
      contact_show: { read: true, say: () => 'Read your people book' },
      contact_route: { read: true, say: () => 'Worked out how to reach someone' },
      mail_live: { read: true, say: () => 'Read the apply inbox' },
      mail_propose: { read: true, say: () => 'Sorted the new mail' },
      mail_review: { read: true, say: () => 'Reviewed the mail decisions' },
      mail_decide: { say: () => 'Decided what a mail means' },
      mail_apply: { say: () => 'Wrote the mail into your search' },
      handoff: { say: () => 'Wrote the handoff for next time' },
      log_entry: { say: (a) => joinBits('Wrote the work log', a?.title ?? '') },
      document_add: { say: (a) => joinBits('Kept the document', a?.what ?? a?.file ?? '') },
      document_text: { read: true, say: (a) => joinBits('Read the document', a?.name ?? '') },
      document_list: { read: true, say: () => 'Listed the documents' },
      onboard_notes: { read: true, say: () => 'Read the notes to ask later' },
      onboard_set: { say: (a) => joinBits('Moved the first session on', a?.state ?? '') },
      onboard_positioning: { say: () => 'Wrote what you are going for' },
      onboard_finish: { say: () => 'Finished the first session' },
      profile_add: { say: (a) => joinBits('Kept a kind of work', a?.id ?? '') },
      profile_cut: { say: (a) => joinBits('Cut a kind of work', a?.id ?? '') },
      profile_gates: { say: () => 'Set the hours and pay line' },
      onboard_ask: { say: (a) => joinBits('Recorded a question', a?.about ?? '') },
      onboard_gaps: { read: true, say: (a) => joinBits('Read the open gaps', a?.theme ?? '') },
      onboard_view: { read: true, say: () => 'Read the first session' },
      onboard_note: { say: (a) => joinBits('Noted something to ask later', a?.kind ?? '') },
      site_find: { read: true, say: (a) => joinBits('Looked up a site', a?.host ?? a?.platform ?? '') },
      site_set: { say: (a) => joinBits('Updated a site record', a?.host ?? a?.site ?? '') },
      review_record: { say: () => 'Recorded a fresh-eyes review' },
      review_check: { read: true, say: () => 'Checked the review is current' },
      surface_check: { read: true, say: (a) => joinBits('Checked a public profile', a?.surface ?? '') },
      surface_due: { read: true, say: () => 'Checked what is due on your profiles' },
      map_where: { read: true, say: () => 'Looked up where something lives' },
      map_check: { read: true, say: () => 'Checked the repo map' },
      scripts: { read: true, say: () => 'Listed the scripts' },
      // 017k: an operation, said the way its button is.
      op_list: { read: true, say: () => 'Looked up what you can ask for' },
      op_run: { say: (a) => joinBits(OP_WORDS[a?.name] ?? (a?.name ? String(a.name).replace(/_/g, ' ') : 'Ran an operation'), role$(a)) },
    }
    const OP_WORDS = { not_for_me: 'Put aside', bring_back: 'Brought back', later: 'Kept for later', not_later: 'Took off the later list', prepare_interview: 'Took up the interview prep' }
    const HJ_TOOLS = Object.keys(HJ_WORDS)

    function joinBits(head, tail) { return tail ? `${head}: ${tail}` : head }
    /** A model path as words: "preference/location" reads "location". */
    function pathWords(path) {
      const p = String(path ?? '')
      if (!p) return ''
      const last = p.split('/').filter(Boolean).at(-1) ?? p
      return last.replace(/\..*$/, '').replace(/[-_]/g, ' ')
    }
    /** An app_id as the role's real name when the search knows it, else its id in words. */
    function roleLabel(appId) {
      const roles = campaign.getSnapshot()?.roles?.roles
      return roleName(appId, roles)
    }
    const RESPONSE_WORDS = { acknowledged: 'they acknowledged it', interview: 'an interview invitation', intro_call: 'an intro call', screen: 'an intro call',
      task: 'a task to do', rejection: 'turned down', offer: 'an offer', no_response: 'no response', reply: 'a reply' }
    /** A timeline event in words. */
    function eventWords(event, kind) {
      switch (event) {
        case 'role/scored': return 'scored'
        case 'role/traced': return "checked on the employer's site"
        case 'application/staged': return 'packed'
        case 'application/submitted': return 'sent'
        case 'response/received': return RESPONSE_WORDS[kind] ?? 'a response'
        case 'interview/scheduled': return 'interview booked'
        case 'outcome/recorded': return kind ? `closed, ${kind}` : 'closed'
        case 'hold/set': return 'put aside'
        case 'hold/lifted': return 'back in play'
        case 'role/saved': return 'kept for later'
        case 'role/unsaved': return 'off the later list'
        case 'strategy/observed': return 'a note'
        case 'outreach/sent': return 'a message sent'
        case 'lead/received': return 'a lead came in'
        case 'contact/found': return 'a person found'
        case 'timeline/corrected': return 'a correction'
        default: return String(event ?? 'an entry').replace(/[/_]/g, ' ')
      }
    }
    /** The line a tool row shows, from the wire name and its arguments. */
    function hjSay(wireName, args) {
      const bare = String(wireName ?? '').split('__').at(-1)
      const w = HJ_WORDS[bare]
      if (!w) return { say: bare.replace(/_/g, ' '), write: false }
      let text = ''
      try { text = w.say(args ?? {}) } catch { text = bare.replace(/_/g, ' ') }
      return { say: text, write: !w.read }
    }
    function parseArgsRaw(raw) {
      if (raw && typeof raw === 'object') return raw
      try { return JSON.parse(String(raw ?? '')) } catch { return {} }
    }
    /** A tool block's result as text: content blocks, a string, or nothing. */
    function blockText(block) {
      const pick = (c) => (typeof c === 'string' ? c : Array.isArray(c) ? c.filter((x) => x?.type === 'text').map((x) => x.text).join('\n') : '')
      return pick(block?.content) || pick(block?.result?.content) || pick(block?.output) || pick(block?.result) || ''
    }
    /** The state of a tool block: running, ok, error or stopped. */
    function blockState(block, phase) {
      if (phase === 'preparing' || !block || !('kind' in block)) return 'running'
      if (block.error?.code === 'interrupted') return 'stopped'
      return block.isError ? 'error' : 'ok'
    }

    function HjToolRow(props) {
      const { phase, block, inspect, useTheme } = props
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const [open, setOpen] = React.useState(false)
      const settled = block && 'kind' in block
      const name = settled ? (block.call?.name ?? block.name) : block?.name
      const args = parseArgsRaw(settled ? block.call?.argsRaw : block?.argsRaw)
      const { say, write } = hjSay(name, args)
      const state = blockState(block, phase)
      const out = settled ? blockText(block) : ''
      const status = state === 'running' ? 'working' : state === 'error' ? `failed: ${out.split('\n').find((l) => l.trim()) ?? 'no reason given'}` : state === 'stopped' ? 'stopped' : ''
      const shown = Object.entries(args).filter(([k, v]) => k !== 'dry_run' && v !== undefined && v !== null && v !== '').slice(0, 8)
      return h('div', { className: 'hx-theme hj-tool', 'data-theme': theme, 'data-state': state, 'data-write': write ? '' : undefined },
        h('button', { type: 'button', className: 'hj-tool-row', 'aria-expanded': open, onClick: () => setOpen(!open) },
          h('span', { className: 'hj-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'hj-say' }, say),
          args.dry_run ? h('span', { className: 'hj-tag' }, 'rehearsal') : null,
          status ? h('span', { className: 'hj-state' }, status) : null),
        open ? h('div', { className: 'hj-detail' },
          shown.length ? h('dl', null, shown.flatMap(([k, v]) => [h('dt', { key: `k${k}` }, k.replace(/_/g, ' ')), h('dd', { key: `v${k}` }, typeof v === 'string' ? v : JSON.stringify(v))])) : null,
          out ? h('pre', null, out.length > 4000 ? `${out.slice(0, 4000)}…` : out) : null,
          typeof inspect === 'function' ? h('button', { type: 'button', className: 'hx-link', onClick: () => inspect() }, 'Open the full trace') : null) : null)
    }

    /** The receipt's lines for one turn, in words, writes that touch the same thing folded into one. */
    function receiptLines(writes) {
      const out = []
      const seen = new Set()
      for (const w of Array.isArray(writes) ? writes : []) {
        const { say } = hjSay(w?.tool, w?.args)
        const key = say
        if (seen.has(key)) continue
        seen.add(key)
        out.push({ say, app_id: typeof w?.args?.app_id === 'string' ? w.args.app_id : null })
      }
      return out
    }

    function Receipt({ turn, useProjection, useTheme }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const view = useProjection ? useProjection('haxjobs.receipt') : undefined
      const [dossier, setDossier] = React.useState(null)
      // The tail's owner passes the turn's location: an object whose `turn` is the number the log's turn/start carries.
      const n = turn && typeof turn === 'object' ? turn.turn : turn
      const lines = receiptLines(view?.turns?.[String(n)])
      if (!lines.length) return null
      return h('div', { className: 'hx-theme hj-receipt', 'data-theme': theme, role: 'note', 'aria-label': 'What Hax changed in your search' },
        h('span', { className: 'hx-label' }, 'Changed in your search'),
        h('ul', null, lines.map((l, i) => h('li', { key: i },
          h('span', null, l.say),
          l.app_id && isRoleId(l.app_id) ? h('button', { type: 'button', className: 'hx-link', onClick: () => setDossier(l.app_id) }, 'Dossier') : null))),
        dossier ? h(DossierSheet, { id: dossier, title: roleLabel(dossier), onClose: () => setDossier(null) }) : null)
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

    /** Where a role stands, from its story: the last event that says something, in words, with its day. */
    function standsLine(story) {
      const list = (Array.isArray(story) ? story : []).filter((e) => e.event !== 'strategy/observed' && e.event !== 'timeline/corrected')
      const last = list.at(-1)
      if (!last) return null
      const day = last.ts ? new Date(last.ts).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''
      let words = eventWords(last.event, last.kind)
      if (last.event === 'role/scored' && last.verdict) words = `scored ${String(last.verdict).toLowerCase()}${last.score != null ? `, ${last.score}` : ''}`
      if (last.event === 'interview/scheduled' && last.date) words = `interview booked for ${new Date(last.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}`
      return { words: words[0].toUpperCase() + words.slice(1), day, event: last.event }
    }

    function RoleObject({ id, useCampaign }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const [info, setInfo] = React.useState(null)
      const [error, setError] = React.useState(null)
      const [dossier, setDossier] = React.useState(false)
      React.useEffect(() => {
        let live = true
        globalThis.fetch(`/haxjobs/read?q=role&app=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } })
          .then((r) => r.json()).then((b) => { if (live) { if (b.ok) setInfo(b.data); else setError(b.error ?? 'could not read the role') } })
          .catch((e) => { if (live) setError(String(e?.message ?? e)) })
        return () => { live = false }
      }, [id])
      const known = data?.roles?.roles?.[id]
      const company = info?.company ?? known?.company ?? null
      const title = info?.role ?? known?.role ?? roleTitle(id)
      const stands = standsLine(info?.story)
      const step = (data?.next?.steps ?? []).find((s) => s.app_id === id)
      const url = info?.url ?? known?.url ?? null
      const papers = info?.papers?.length ?? 0
      return h('article', { className: 'hj-role', 'data-app': id, 'aria-label': company ? `${company}, ${title}` : title },
        h('header', null,
          company ? h('span', { className: 'hx-label' }, company) : null,
          h('h4', { className: 'hj-role-title' }, title)),
        error ? h('p', { className: 'hx-faint' }, `Could not read this role: ${error}`) : null,
        !info && !error ? h('p', { className: 'hx-faint' }, 'Reading where it stands…') : null,
        stands ? h('p', { className: 'hj-stands' }, h('span', { className: 'hj-stands-dot', 'data-event': stands.event }), stands.words, stands.day ? h('span', { className: 'hx-faint' }, ` · ${stands.day}`) : null) : null,
        step ? h('p', { className: 'hj-next' }, h('span', { className: 'hx-label' }, step.due ? 'Next, due' : 'Next'), ' ', humanStep(step.step)) : null,
        h('div', { className: 'hj-actions' },
          h('button', { type: 'button', className: 'hx-btn', onClick: () => setDossier(true), disabled: !info }, papers ? `Open the dossier (${papers})` : 'Open the dossier'),
          url ? h('a', { className: 'hx-link', href: url, target: '_blank', rel: 'noopener noreferrer' }, 'The advert') : null),
        dossier ? h(DossierSheet, { id, title: company ? `${company}, ${title}` : title, onClose: () => setDossier(false) }) : null)
    }

    function RoleFence({ code, streaming, useTheme, useCampaign }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      if (streaming) return h('div', { className: 'hx-theme hj-obj-wait', 'data-theme': theme }, 'Hax is bringing up the role…')
      const ids = parseRoleIds(code)
      if (!ids.length) return h('pre', { className: 'hj-raw' }, String(code ?? ''))
      return h('div', { className: 'hx-theme hj-objects', 'data-theme': theme }, ids.map((id) => h(RoleObject, { key: id, id, useCampaign })))
    }

    const CHOICE_KEY = 'haxjobs.choice.v1'
    function choiceId(sessionId, code) {
      let x = 0
      for (const ch of `${sessionId}\n${code}`) x = (Math.imul(x, 31) + ch.charCodeAt(0)) | 0
      return `${sessionId}:${(x >>> 0).toString(36)}`
    }
    function loadChoices() { try { const v = JSON.parse(globalThis.localStorage?.getItem(CHOICE_KEY) ?? '{}'); return v && typeof v === 'object' ? v : {} } catch { return {} } }
    function saveChoice(id, text) { try { const all = loadChoices(); all[id] = text; globalThis.localStorage?.setItem(CHOICE_KEY, JSON.stringify(all)) } catch {} }

    function ChoiceFence({ code, streaming, sessionId, useTheme }) {
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const id = choiceId(sessionId ?? '', String(code ?? ''))
      const [chosen, setChosen] = React.useState(() => loadChoices()[id] ?? null)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      if (streaming) return h('div', { className: 'hx-theme hj-obj-wait', 'data-theme': theme }, 'Hax is writing the question…')
      const c = parseChoice(code)
      if (!c) return h('pre', { className: 'hj-raw' }, String(code ?? ''))
      const pick = async (text) => {
        if (chosen || busy) return
        setBusy(true); setError(null)
        try {
          await sendToHax(sessionId, text)
          saveChoice(id, text); setChosen(text)
        } catch (e) { setError(String(e?.message ?? e)) } finally { setBusy(false) }
      }
      return h('div', { className: 'hx-theme hj-choice', 'data-theme': theme, role: 'group', 'aria-label': c.question || 'Hax asks' },
        c.question ? h('p', { className: 'hj-choice-q' }, c.question) : null,
        h('div', { className: 'hj-actions' }, c.options.map((o) => h('button', {
          key: o, type: 'button', className: `hx-btn${chosen === o ? ' hx-primary' : ''}`, disabled: Boolean(chosen) || busy, 'aria-pressed': chosen === o, onClick: () => pick(o),
        }, o))),
        chosen ? h('p', { className: 'hx-faint' }, 'Sent to Hax.') : null,
        error ? h('p', { className: 'hj-err', role: 'alert' }, error) : null)
    }

    /** An inline SVG from the repo's brand folder (sent by the host half), or nothing. */
    function BrandSvg({ svg, className, label, style }) {
      if (!svg) return null
      return h('span', { className, style, role: label ? 'img' : undefined, 'aria-label': label, 'aria-hidden': label ? undefined : 'true', dangerouslySetInnerHTML: { __html: svg } })
    }
    function HeroMark({ size = 34, className }) {
      const svg = config().brand?.mark
      if (!svg) return null
      return h('span', { className: 'hx-hero-head' },
        h(BrandSvg, { svg, className: `hx-box ${className ?? ''}`, label: 'Hax', style: { width: size, height: size, display: 'inline-block', flex: 'none' } }),
        h('span', { className: 'hx-hero-title' }, 'What should Hax do next?'))
    }

    /** One stylesheet for the parts the app draws inside DSH's conversation, put in the page once. */
    function ensureConversationStyle() {
      if (typeof document === 'undefined' || document.getElementById('haxjobs-017j')) return
      const el = document.createElement('style')
      el.id = 'haxjobs-017j'
      el.textContent = HX_CSS + J_CSS
      document.head.appendChild(el)
    }
    /** The window's icon: the Hax box. */
    function setFavicon() {
      const svg = config().brand?.mark
      if (!svg || typeof document === 'undefined') return
      let link = document.querySelector('link[rel="icon"]')
      if (!link) { link = document.createElement('link'); link.rel = 'icon'; document.head.appendChild(link) }
      link.type = 'image/svg+xml'
      link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`
    }


    return {
      inject: ['slots', 'layout', 'locale'],
      shape,
      openChat: () => toChat(),
      openCanvas: (item) => openCanvas(item),
      apply(ctx) {
        try {
          toChat = () => ctx.layout.selectPanel(null)
          const select = (key, { drawer = false } = {}) => {
            ctx.layout.selectPanel(key)
            if (drawer) ctx.layout.toggleSidebar()
          }
          const system = createStore([])
          const syncSystem = () => system.set(systemEntries(ctx.slots.entriesOfSlot('sidebar.panellist')))
          ctx.effect(() => ctx.slots.subscribe('sidebar.panellist', syncSystem))
          ctx.effect(() => ctx.locale.subscribe(syncSystem))
          syncSystem()

          ctx.effect(() => ctx.locale.register(NS, { en: { 'column.label': 'Views' } }))

          ctx.effect(() => ctx.slots.inject('sidebar', () => ctx.slots.register({
            name: 'sidebar',
            locale: NS,
            // The only occupant of the frame's sidebar seat (DSH's sidebar is not in the bundle, Plan 018), so no priority.
            children: {
              'sidebar.settings': { kind: 'single', scope: 'root' },
            },
            inject: () => ({ select, toChat, toggle: () => ctx.layout.toggleSidebar(), newTask, openChat, openHome, newHome, hooks: { campaign, system, theme: themeStore } }),
          }, Rail)))

          // 017b S5: Running is its own page, with a session-scoped seat each lane renders in.
          let sessionService = null
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sessions'], (c4) => {
              sessionService = c4.sessions
              sessionList = c4.sessions?.list ?? null
              // 017g S1: once the home chat has had its first turn, it is renamed Today, once (a later rename stands).
              const named = new Set()
              const nameHome = () => {
                const id = homeId()
                const s = id ? sessionList?.getSnapshot()?.byId?.[id] : null
                if (!s || s.blank || named.has(id)) return
                named.add(id)
                if (s.title === 'Today') return
                Promise.resolve(sessionService?.using?.(id, { source: 'haxjobsHome' }, (ref) => ref.binding.session.rename('Today')))
                  .catch((error) => console.warn('haxjobs-shell: could not name the home chat', error))
              }
              const stop = sessionList?.subscribe?.(nameHome)
              nameHome()
              return () => { stop?.(); sessionService = null; sessionList = null }
            })
          }
          const retain = (id) => {
            if (!sessionService) throw new Error('haxjobs-shell: the session service is not ready')
            return sessionService.retain(id, { source: 'haxjobsLane' })
          }
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('running'), locale: NS,
            children: { 'haxjobs.lane': { kind: 'single', scope: 'session' } },
            inject: () => ({ retain, openChat, select, hooks: { campaign, theme: themeStore } }),
          }, WatchPage)))
          ctx.effect(() => ctx.slots.inject('haxjobs.lane', () => ctx.slots.register({
            name: 'haxjobs.lane', locale: NS,
            inject: () => ({ propose, hooks: { proposals } }),
          }, WatchTask)))

          // Plan 018 slice 4: the composer bar lives in HaxJobs' own conversation plugin (haxjobs-conversation). With no
          // chat open, its first message comes here as one haxjobs:start-chat event; the app starts the home chat
          // through /haxjobs/answer (its workspace, its permission, the model) and opens it.
          ctx.effect(() => listenStartChat())

          // 017j: the conversation is the app's own. Styles once, the window's icon, then the seats.
          ensureConversationStyle()
          setFavicon()
          // S3: every hj tool in a chat reads as one line in the person's words (DSH keeps the call tree and Inspect).
          for (const tool of Object.keys(HJ_WORDS)) {
            ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
              name: 'tool.call.toolview', key: `mcp__hj__${tool}`, locale: NS,
              inject: () => ({ hooks: { theme: themeStore } }),
            }, HjToolRow)))
          }
          // S4: the receipt under each turn that changed the search.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxjobs-receipt', order: 50, locale: NS,
            inject: () => ({ hooks: { theme: themeStore } }),
          }, Receipt)))
          // S5: live objects in Hax's reply. A layer with no children replaces the code block for its language.
          ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
            name: 'conversation.chat.markdown.fence', id: 'haxjobs-role', key: 'role', locale: NS,
            inject: () => ({ hooks: { theme: themeStore, campaign } }),
          }, RoleFence)))
          ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
            name: 'conversation.chat.markdown.fence', id: 'haxjobs-choice', key: 'choice', locale: NS,
            inject: (sessionId) => ({ sessionId, hooks: { theme: themeStore } }),
          }, ChoiceFence)))
          // S2: Hax in the empty chat. The fork's hero draws this seat as its whole headline (Plan 018 slice 4).
          ctx.effect(() => ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
            name: 'conversation.hero.brand.mark', locale: NS,
          }, HeroMark)))

          // 017g S2: the canvas, a tab type of DSH's right panel; Files, Browser and the rest stay beside it.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sidebarRightTabs'], (c4) => c4.sidebarRightTabs?.register?.({ id: CANVAS, kind: CANVAS, multiple: false, title: () => 'Papers' }))
            ctx.inject(['sidebarRight'], (c5) => { rightPanel = c5.sidebarRight ?? null; return () => { rightPanel = null } })
          }
          ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab', key: CANVAS, locale: NS,
            inject: () => ({ step: stepCanvas, returnFocus, hooks: { canvas } }),
          }, Canvas)))

          // 017i: the four places the rail opens. Today, Your search, You, Plan.
          for (const [id, ViewPage] of [['today', TodayPage], ['search', SearchView], ['you', YouView], ['plan', PlanView]]) {
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(id), locale: NS,
              // 017k: Today shows a running operation's steps in a session-scoped seat of its own.
              ...(id === 'today' ? { children: { 'haxjobs.oplane': { kind: 'single', scope: 'session' } } } : {}),
              inject: () => ({ select, reload: refresh, openChat, ...(id === 'today' ? { retain } : {}), hooks: { campaign, theme: themeStore } }),
            }, ViewPage)))
          }
          // Plan 029: every area the map names has a page. The built ones are the pages above; the rest say what will
          // be there and still offer Ask Hax.
          for (const area of (config().screens?.areas ?? []).filter((a) => a && a.built !== true)) {
            const Comp = (props) => h(AreaView, { ...props, area })
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(area.id), locale: NS,
              inject: () => ({ select, openChat }),
            }, Comp)))
          }
          ctx.effect(() => ctx.slots.inject('haxjobs.oplane', () => ctx.slots.register({ name: 'haxjobs.oplane', locale: NS }, OpSteps)))

          // The app's workspace (the campaign folder; the sandbox copy in HaxjobsDev), so a chat started here runs in it. Added once, after the
          // workspace list has loaded (an empty list may only mean not loaded yet; after 3 s it is taken as empty).
          const workspacePath = config().workspace
          if (workspacePath && typeof ctx.inject === 'function') {
            ctx.inject(['workspaces'], (c2) => {
              workspaceService = c2.workspaces
              let done = false
              const ensure = (force = false) => {
                if (done) return
                const items = c2.workspaces.list.getSnapshot()?.items ?? []
                if (appWorkspace(items, workspacePath)) { done = true; return }
                if (!items.length && !force) return
                done = true
                Promise.resolve(c2.workspaces.create({ path: workspacePath })).catch((error) => {
                  console.warn('haxjobs-shell: could not add the workspace', error)
                })
              }
              const stop = c2.workspaces.list.subscribe(() => ensure())
              const timer = setTimeout(() => ensure(true), 3000)
              timer?.unref?.()
              ensure()
              return () => { done = true; stop?.(); clearTimeout(timer); workspaceService = null }
            })
          }
          // 017b S3: starting and opening chats goes through the workspace navigation service.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['uiWorkspace'], (c3) => { navigation = c3.uiWorkspace; return () => { navigation = null } })
          }

          refresh()
          // 017g S1: open the home chat once at start, when the services it needs have loaded (up to 10 s); failing
          // that, the plain chat.
          let tries = 100
          const open = () => {
            let ok = false
            try { ok = openHome() } catch (error) { console.warn('haxjobs-shell: could not open the home chat', error) }
            if (ok) { setTimeout(() => { try { ctx.layout.selectPanel(KEY('today')) } catch {} }, 60); return }
            if (--tries > 0) setTimeout(open, 100)
            else {
              const missing = { navigation: !navigation, workspace: !appWorkspaceId(), sessions: !sessionList,
                sessionsPhase: sessionList?.getSnapshot()?.phase, workspacesPhase: workspaceService?.list?.getSnapshot()?.phase }
              console.warn('haxjobs-shell: the home chat was not ready; showing the chat ' + JSON.stringify(missing))
              try { ctx.layout.selectPanel(null) } catch {}
            }
          }
          setTimeout(open, 0)
        } catch (error) {
          console.error('haxjobs-shell: apply failed', error)
          throw error
        }
      },
    }
  },
})
