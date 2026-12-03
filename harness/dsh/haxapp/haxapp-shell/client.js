// haxapp-shell, Client half: HaxApp's window.
//
// A classic module for window.__ModuleLoader__, like harness/dsh/hax/hax-label/client.js.
//
// Plan 017a S5 made the front door: a page in the window's `main` seat. Plan 017b S1 makes the app own the window: the
// shipped sidebar (`ui-sidebar`) is switched off in the bundle's patch, and this module registers the left column itself
// in the frame's `sidebar` seat (a `single` seat: the lowest `priority` shows, so -1 also wins if the shipped one is ever
// mounted). The column declares two of the seats the shipped sidebar declared, so the plugins that fill them still do:
// - `sidebar.settings`: ui-settings-general draws its Settings row there;
// - `sidebar.panellist`: the Plugins page and Automation tasks register their entries; the column lists them, folded,
//   under System.
// `sidebar.workspaces` (the folder-and-sessions list) is not declared, so it is not drawn (owner, 2026-11-24: "is that
// Workspaces section needed? then thats 2 sidebar").
//
// Each view is its own page in `main` (key `haxapp-<view>`), chosen with `layout.selectPanel(key)`; the column marks the
// one `usePanelInfo` says is shown. Chat hands `main` back to the conversation (`selectPanel(null)`).
//
// Data: only GET /haxapp/read?q=brief|next|people (haxapp-data, 017a S3), kept in one store the column and the pages
// share. Nothing here writes, sends or submits. The held list, the call key and the app's visible name come from the
// host half's page global `__HAXAPP_CONFIG__`: no code below spells the name (owner, 2026-11-24, the rename).
//
// The look: DSH's theme tokens (`--dsw-alias-*`, read from the running page 2026-11-25), so light and dark follow the
// host, with the reference mockup's density (plans/017-running-view-mockup.html): 32px rows, 13px type, one accent.
window.__ModuleLoader__.load({
  id: '@local/dsh-haxapp-shell',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'haxapp'
    const KEY = (id) => `haxapp-${id}`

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
      const c = globalThis.__HAXAPP_CONFIG__
      return {
        held: Array.isArray(c?.held) ? c.held : [],
        callKey: c?.callKey ?? null,
        appName: typeof c?.appName === 'string' && c.appName !== '' ? c.appName : 'App',
        sandbox: typeof c?.sandbox === 'string' && c.sandbox !== '' ? c.sandbox : null,
      }
    }

    /** The workspace whose folder is the sandbox copy, or null. */
    function sandboxWorkspace(items, path) {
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
      { id: 'held', label: 'On hold', in: 'search', icon: 'held' },
      { group: 'You', fold: 'you', icon: 'writing' },
      { id: 'record', label: 'Your record', later: '017f', in: 'you', icon: 'writing' },
      { id: 'cvs', label: 'CVs', later: '017d', in: 'you', icon: 'cvs' },
      { id: 'plan', label: 'Plan', later: '017f', icon: 'sprint' },
    ]
    /** The places in the column, in order. */
    const places = () => ['Today', ...VIEWS.filter((v) => v.group || (v.id && !v.hidden && !v.in)).map((v) => v.group ?? v.label)]
    const viewKeys = () => VIEWS.filter((v) => v.id).map((v) => KEY(v.id))

    /** The panel list's entries (Plugins, Automation tasks ...) as { id, label }, by order. */
    function systemEntries(entries) {
      return (entries ?? [])
        .map(({ options }) => ({ id: options?.id, order: options?.order ?? 0, label: typeof options?.label === 'function' ? options.label() : options?.label }))
        .filter((e) => typeof e.id === 'string' && e.id !== '')
        .sort((a, b) => a.order - b.order)
        .map(({ id, label }) => ({ id, label: typeof label === 'string' && label !== '' ? label : id }))
    }

    /** The chats with Hax: the sandbox workspace's sessions, newest first, without blank or archived ones (017b S3). */
    function chatRows({ list, workspaces, statuses, sandbox }) {
      const ws = sandboxWorkspace(workspaces?.items, sandbox)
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

    const HOME_KEY = 'haxapp.home.v1'

    /** The home chat: the stored session while it is in the sandbox and not archived; otherwise a new one is made. */
    function homeSession({ list, workspaces, sandbox, stored }) {
      const ws = sandboxWorkspace(workspaces?.items, sandbox)
      const archived = new Set(workspaces?.archivedSessionIds ?? [])
      const ok = stored && ws && (ws.sessionIds ?? []).includes(stored) && !archived.has(stored) && list?.byId?.[stored]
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
        if (h) { flush(); out.push({ t: 'h', level: h[1].length, text: h[2].trim() }) }
        else if (li) { flush(); out.push({ t: 'li', text: li[1].trim() }) }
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

    const shape = { humanStep, turnText, roleCards, mdBlocks, canvasStack, paperOrder, humanise, inboxRole, isHeld, waiting, counts, when, config, viewKeys, systemEntries, sandboxWorkspace, chatRows, taskPrompt, laneIds, stepState, taskState, pendingOf, editSteps, openPart, steerText, proposalMatches, homeSession, urgency, pinsView, liveStrip, places }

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
    const CANVAS = 'haxapp-canvas'
    // Kept in this browser's storage, as DSH keeps the tab open across a reload; lost storage only means an empty canvas.
    const CANVAS_KEY = 'haxapp.canvas.v1'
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
        if (!warnedNoPanel) { warnedNoPanel = true; console.warn('haxapp-shell: the right panel is not ready, so the canvas cannot open') }
        return false
      }
      opener = typeof document === 'undefined' ? null : document.activeElement
      stepCanvas({ open: item })
      try { rightPanel.openTab(CANVAS, { revealIfOpened: true }) } catch (error) { console.warn('haxapp-shell: could not open the canvas', error); return false }
      return true
    }
    function propose(sessionId, list, sent = false) {
      const next = { ...proposals.getSnapshot() }
      if (list === null) delete next[sessionId]
      else next[sessionId] = { list, sent }
      proposals.set(next)
    }

    async function read(q) {
      const res = await globalThis.fetch(`/haxapp/read?q=${encodeURIComponent(q)}`, { headers: { accept: 'application/json' } })
      const body = await res.json()
      if (!body.ok) throw new Error(body.error || `read ${q} failed`)
      return body.data
    }

    async function refresh() {
      if (typeof globalThis.fetch !== 'function') return
      const before = campaign.getSnapshot()
      campaign.set({ ...before, loading: true })
      try {
        const [brief, next, people, today] = await Promise.all([read('brief'), read('next'), read('people'), read('today').catch(() => null)])
        campaign.set({ brief, next, people, today, at: new Date() })
      } catch (error) {
        campaign.set({ ...before, loading: false, error: String(error?.message || error) })
      }
    }

    // Set in apply.
    let toChat = () => {}
    // The workspace and navigation services, once they exist (017b S2, S3).
    let workspaceService = null
    let navigation = null
    const sandboxId = () => sandboxWorkspace(workspaceService?.list?.getSnapshot()?.items, config().sandbox)?.workspaceId ?? null
    /** A new chat in the sandbox, in Hax mode; with a prompt, the prompt is put in the composer as a draft. */
    function startTask(prompt) {
      const id = sandboxId()
      if (!navigation || !id) { console.warn('haxapp-shell: the sandbox workspace is not ready yet'); return false }
      navigation.startSession(id, prompt ? { prompt, whenDraftExists: 'replace', agentPreset: 'hax' } : { agentPreset: 'hax' })
      return true
    }
    const newTask = () => startTask(null)
    const ask = (item) => startTask(taskPrompt(item))
    const openChat = (sessionId) => navigation?.openSession(sessionId)

    // 017g S1: the home chat's id lives in this browser's storage; lost storage only means a new home chat.
    const stash = {
      get: () => { try { return globalThis.localStorage?.getItem(HOME_KEY) ?? null } catch { return null } },
      set: (id) => { try { globalThis.localStorage?.setItem(HOME_KEY, id) } catch {} },
    }
    let sessionList = null
    const homeId = () => stash.get()
    /** Whether the services the home needs have loaded. */
    // Both lists must be 'ready': on a reload the session list is 'pending' with nothing in it, and reading it then
    // would lose the home.
    const homeReady = () => Boolean(navigation && sandboxId() && sessionList?.getSnapshot()?.phase === 'ready'
      && workspaceService?.list?.getSnapshot()?.phase === 'ready')
    /** Opens the home chat, making it when there is none. False when the services are not ready yet. */
    function openHome() {
      if (!homeReady()) return false
      const r = homeSession({ list: sessionList.getSnapshot(), workspaces: workspaceService.list.getSnapshot(), sandbox: config().sandbox, stored: stash.get() })
      if (!r.make) { navigation.openSession(r.id); return true }
      const before = navigation.mainReference?.sessionId
      navigation.startSession(sandboxId(), { agentPreset: 'hax' })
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
    const TOKENS = `--bg:#0C131A;--side:#0F1821;--panel:#121C25;--panel-2:#1B2836;--hover:#ffffff0d;--active:#1B2836;--line:#223040;--line-2:#2E3E50;--text:#E6ECF2;--text-2:#A3B0BD;--text-3:#7E8B98;--accent:#9CC0EA;--on-accent:#0C131A;--wait:#E3B25A;--wait-soft:#2C2414;--done:#B9A6F2;--ok:#7CC39C;--err:#F28B82;--mono:ui-monospace,SFMono-Regular,Menlo,monospace;--font:'Atkinson Hyperlegible Next',system-ui,-apple-system,'Segoe UI',sans-serif;`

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
    function Style() { return h('style', null, CSS + LANE_CSS + TODAY_CSS + PINS_CSS + CANVAS_CSS + CARDS_CSS) }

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
      const chats = chatRows({ list, workspaces, statuses, sandbox: cfg.sandbox })
      const ready = Boolean(sandboxWorkspace(workspaces?.items, cfg.sandbox))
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

      return h('div', { className: rail ? 'hxa-col rail' : 'hxa-col', 'data-haxapp': 'column' },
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
            h('button', { key: 'new', type: 'button', className: 'row sub', disabled: !ready, title: ready ? 'A new chat with Hax' : 'Waiting for the sandbox workspace', onClick: () => newTask() }, h(Icon, { name: 'plus' }), h('span', { className: 'lbl' }, 'New chat')),
            h(Chats, { key: 'list', rows: chats.filter((r) => r.id !== home), rail, openChat, active }),
          ] : null),
        h('div', { className: 'bottom' }, bottom))
    }

    // ---- the pages (the frame's `main` seat, one key per view) ----

    function Ask({ ask, item }) {
      return ask ? h('button', { type: 'button', className: 'ask', title: 'Start a task with Hax on this, in the sandbox', onClick: () => ask(item) }, 'Ask Hax') : null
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
        h('span', null, h('b', null, `On hold, ${w.held.length}: `), cfg.held.map((r) => r.why).join('; '), '. Kept out of this list.')))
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

    function Pins({ sessionId, inputActions, useCampaign, isHome: home, answer, reload, show }) {
      const data = useCampaign((s) => s)
      const [sent, setSent] = React.useState({})
      const [hidden, setHidden] = React.useState({})
      const [open, setOpen] = React.useState(false)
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
      return h('section', { className: 'hxa-pins', 'aria-label': 'Needs you', onKeyDown: onKey },
        h(Style),
        h('h2', { className: 'hi' }, v.greeting),
        h('p', { className: 'lead' }, v.lead),
        h('div', { className: 'list' }, shown.map((c, i) => h(Pin, { key: c.id, c, send, later, sent, show: show ?? (() => false), at: i, focus: (el) => { refs.current[i] = el } }))),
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
        fetch(`/haxapp/read?q=role&app=${encodeURIComponent(id)}`, { cache: 'no-store' })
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
    const STATE_LABEL = { to_send: 'Ready to go', waiting: 'Sent, waiting', replied: 'They replied', saved: 'Kept for later', held: 'On hold' }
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
      if (view.id === 'held') return h(StepList, { steps: steps.filter((s) => isHeld(s, cfg.held)), empty: 'Nothing is on hold.', ask })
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
      return h('div', { className: 'hxa', 'data-haxapp': `page-${view.id}` },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, view.label),
          view.id === 'waiting' && c.waiting !== undefined ? h('span', { className: 'sub' }, `${c.waiting} things, most urgent first`) : null,
          h('span', { className: 'at' }, data.loading ? 'Reading...' : at),
          h('button', { type: 'button', className: 'icon-btn', title: 'Read again', 'aria-label': 'Read again', onClick: reload }, h(Icon, { name: 'refresh' }))),
        h('div', { className: 'list' }, h('div', { className: 'wrap' }, body)))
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

    /** One lane: a task's steps from the haxapp.task projection, in the session the page put it in. */
    function Lane({ useProjection, useProposals, inputActions, propose: setProposal, sessionId, row, status, focused, folded, index, onFocus, openChat }) {
      const task = taskOf(useProjection ? useProjection('haxapp.task') : undefined)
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
        const put = () => { try { inputActions?.setDraft(text) } catch (error) { console.warn('haxapp-shell: could not put the steer in the composer', error) } }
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
      const rows = chatRows({ list, workspaces, statuses, sandbox: cfg.sandbox })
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
          renderSlot('haxapp.lane', { row: byId.get(id), status: get(id), index: i, focused: i === at, folded: Boolean(folded[id]), onFocus: () => setFocus(i), openChat }))
      })
      return h('div', { className: 'hxa', 'data-haxapp': 'page-running' },
        h(Style),
        h('div', { className: 'top' },
          h('h1', null, 'Running'),
          h('span', { className: 'sub' }, ids.length ? `${running} running, ${ids.length} shown` : ''),
          ids.length ? h('span', { className: 'keys' }, h('kbd', null, '['), h('kbd', null, ']'), ' lane', h('kbd', null, 'o'), ' fold', h('kbd', null, 'Enter'), ' chat') : null),
        ids.length
          ? h('div', { className: 'lanes', tabIndex: 0, onKeyDown: onKey }, lanes)
          : h('div', { className: 'list' }, h('div', { className: 'empty' }, 'Nothing running. Start one with New task, or Ask Hax on any item.')))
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
            priority: -1,
            locale: NS,
            children: {
              'sidebar.settings': { kind: 'single', scope: 'root' },
              'sidebar.panellist': { kind: 'list', scope: 'root' },
            },
            inject: () => ({ select, toChat, toggle: () => ctx.layout.toggleSidebar(), newTask, openChat, openHome, hooks: { campaign, system } }),
          }, Column)))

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
                Promise.resolve(sessionService?.using?.(id, { source: 'haxappHome' }, (ref) => ref.binding.session.rename('Today')))
                  .catch((error) => console.warn('haxapp-shell: could not name the home chat', error))
              }
              const stop = sessionList?.subscribe?.(nameHome)
              nameHome()
              return () => { stop?.(); sessionService = null; sessionList = null }
            })
          }
          const retain = (id) => {
            if (!sessionService) throw new Error('haxapp-shell: the session service is not ready')
            return sessionService.retain(id, { source: 'haxappLane' })
          }
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('running'), locale: NS,
            children: { 'haxapp.lane': { kind: 'single', scope: 'session' } },
            inject: () => ({ retain, openChat, hooks: { campaign } }),
          }, RunningPage)))
          ctx.effect(() => ctx.slots.inject('haxapp.lane', () => ctx.slots.register({
            name: 'haxapp.lane', locale: NS,
            inject: () => ({ propose, hooks: { proposals } }),
          }, Lane)))

          // 017g S1: the pins, in the home chat only, right above its input, blank or not (lab/dsh-how-it-works.md §7b).
          ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
            name: 'conversation.input.dock', id: 'haxapp-pins', order: -10, locale: NS,
            inject: () => ({ isHome, answer: answerPin, reload: refresh, show: openCanvas, hooks: { campaign } }),
          }, Pins)))

          // 017g S3: cards for the roles a reply names, at the end of each turn.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxapp-cards', locale: NS,
            inject: () => ({ answer: answerPin, show: openCanvas, hooks: { campaign } }),
          }, Cards)))

          // 017g S2: the canvas, a tab type of DSH's right panel; Files, Browser and the rest stay beside it.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sidebarRightTabs'], (c4) => c4.sidebarRightTabs?.register?.({ id: CANVAS, kind: CANVAS, multiple: false, title: () => 'Papers' }))
            ctx.inject(['sidebarRight'], (c5) => { rightPanel = c5.sidebarRight ?? null; return () => { rightPanel = null } })
          }
          ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab', key: CANVAS, locale: NS,
            inject: () => ({ step: stepCanvas, returnFocus, hooks: { canvas } }),
          }, Canvas)))

          for (const view of VIEWS) {
            if (!view.id || view.id === 'running') continue
            const ViewPage = (props) => h(Page, { ...props, view })
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(view.id), locale: NS,
              inject: () => ({ reload: refresh, ask, draft: startTask, hooks: { campaign } }),
            }, ViewPage)))
          }

          // 017b S2: the sandbox copy is HaxApp's workspace, so a chat started here runs in it. Added once, after the
          // workspace list has loaded (an empty list may only mean not loaded yet; after 3 s it is taken as empty).
          const sandboxPath = config().sandbox
          if (sandboxPath && typeof ctx.inject === 'function') {
            ctx.inject(['workspaces'], (c2) => {
              workspaceService = c2.workspaces
              let done = false
              const ensure = (force = false) => {
                if (done) return
                const items = c2.workspaces.list.getSnapshot()?.items ?? []
                if (sandboxWorkspace(items, sandboxPath)) { done = true; return }
                if (!items.length && !force) return
                done = true
                Promise.resolve(c2.workspaces.create({ path: sandboxPath })).catch((error) => {
                  console.warn('haxapp-shell: could not add the sandbox workspace', error)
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
            try { ok = openHome() } catch (error) { console.warn('haxapp-shell: could not open the home chat', error) }
            if (ok) return
            if (--tries > 0) setTimeout(open, 100)
            else {
              const missing = { navigation: !navigation, sandbox: !sandboxId(), sessions: !sessionList,
                sessionsPhase: sessionList?.getSnapshot()?.phase, workspacesPhase: workspaceService?.list?.getSnapshot()?.phase }
              console.warn('haxapp-shell: the home chat was not ready; showing the chat ' + JSON.stringify(missing))
              try { ctx.layout.selectPanel(null) } catch {}
            }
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
