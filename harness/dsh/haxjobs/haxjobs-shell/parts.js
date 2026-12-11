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
    const React = require('react')
    const h = React.createElement
    const NS = 'haxjobs'
    const KEY = (id) => `haxjobs-${id}`

    // ---- Plan 029 Part D: motion, and the themes' names ----
    //
    // One motion vocabulary for everything the app draws (B.2's list from the prototype), and the five themes from the
    // prototype's themes.css. The colours live in THEME_CSS below as --hj-* tokens; SKINS is what Appearance shows.
    const MOTION_KEY = 'haxjobs.motion.v1'
    const SKIN_KEY = 'haxjobs.skin.v1'
    const pref = (key, allowed, fallback) => {
      try { const v = globalThis.localStorage?.getItem(key); return allowed.includes(v) ? v : fallback } catch { return fallback }
    }
    const MOTION = Object.freeze({
      ease: [0.2, 0.7, 0.2, 1],
      enter: { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] },
      fast: { duration: 0.15, ease: [0.2, 0.7, 0.2, 1] },
      spring: { type: 'spring', stiffness: 500, damping: 40 },
      springSoft: { type: 'spring', stiffness: 500, damping: 32 },
      press: { scale: 0.96 },
      rise: 8,
      stagger: 0.03,
    })
    /** The props of an item rising 8 px and fading in, staggered by its place in a list. */
    const riseIn = (i = 0) => ({ initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: { ...MOTION.enter, delay: Math.min(i, 12) * MOTION.stagger } })
    const motionStore = createStore(pref(MOTION_KEY, ['Full', 'Off'], 'Full'))
    function setMotion(next) {
      if (next !== 'Full' && next !== 'Off') return
      motionStore.set(next)
      try { globalThis.localStorage?.setItem(MOTION_KEY, next) } catch {}
    }
    const SKINS = Object.freeze([
      { id: 'hax', name: 'Hax', note: 'The default', dark: { bg: '#111111', paper: '#1b1b1b', ink: '#edebe5', accent: '#1c9ce5' }, light: { bg: '#f6f5f1', paper: '#ffffff', ink: '#111111', accent: '#1c9ce5' } },
      { id: 'paper', name: 'Paper', note: 'Warm and editorial', dark: { bg: '#1a1714', paper: '#221e1a', ink: '#efe7da', accent: '#e07a50' }, light: { bg: '#f4efe6', paper: '#fbf8f2', ink: '#1f1b16', accent: '#c2603a' } },
      { id: 'slate', name: 'Slate', note: 'Cool and precise', dark: { bg: '#0f1115', paper: '#161920', ink: '#e6e8ee', accent: '#7c7cf0' }, light: { bg: '#f3f4f7', paper: '#ffffff', ink: '#14161c', accent: '#5b5bd6' } },
      { id: 'moss', name: 'Moss', note: 'Soft and quiet', dark: { bg: '#121411', paper: '#191c18', ink: '#e5e9e1', accent: '#74b383' }, light: { bg: '#f2f3ef', paper: '#fbfbf8', ink: '#171a16', accent: '#4f8a5b' } },
      { id: 'contrast', name: 'Contrast', note: 'Easiest to read', dark: { bg: '#000000', paper: '#0a0a0a', ink: '#ffffff', accent: '#4da3ff' }, light: { bg: '#ffffff', paper: '#ffffff', ink: '#000000', accent: '#0057d9' } },
    ])
    const skinIds = SKINS.map((s) => s.id)
    const skinStore = createStore(pref(SKIN_KEY, skinIds, 'hax'))
    function setSkin(next) {
      if (!skinIds.includes(next)) return
      skinStore.set(next)
      try { globalThis.localStorage?.setItem(SKIN_KEY, next) } catch {}
      try { globalThis.document?.documentElement?.setAttribute('data-hj-skin', next) } catch {}
    }
    try { globalThis.document?.documentElement?.setAttribute('data-hj-skin', pref(SKIN_KEY, skinIds, 'hax')) } catch {}
    // ---- Plan 029 Part D: Hax's signature, the box with a visor and one eye. The eye is the only part that moves,
    // because Hax's work is reading: it rests at the left, sweeps while Hax works, hops when done, and a ring pulses
    // when something needs the person. Colours come from the theme.
    const SCAN = { duration: 1.6, ease: [0.45, 0, 0.55, 1] }
    function HaxMark({ size = 26, state = 'idle' }) {
      const { motion, useReducedMotion } = motionLib()
      const still = useReducedMotion()
      const eye = {
        idle: { cx: 59, cy: 107 },
        working: still ? { cx: 109, cy: 107 } : { cx: [59, 159, 59], cy: 107 },
        done: still ? { cx: 59, cy: 107 } : { cx: 59, cy: [107, 92, 107] },
        needs: { cx: 59, cy: 107 },
      }[state] ?? { cx: 59, cy: 107 }
      const eyeT = state === 'working' && !still ? { ...SCAN, repeat: Infinity } : { duration: 0.35, ease: MOTION.ease }
      return h('svg', { width: size, height: size, viewBox: '0 0 242 242', className: `hax-mark is-${state}`, 'aria-hidden': 'true' },
        h('g', { transform: 'translate(10,10)' },
          h('rect', { x: 12, y: 12, width: 210, height: 210, rx: 34, fill: 'var(--hj-accent, #1c9ce5)' }),
          h('rect', { x: 3, y: 3, width: 204, height: 204, rx: 31, fill: 'var(--hj-mark, #1b1b1b)', stroke: 'var(--hj-mark-edge, #000)', strokeWidth: 6 }),
          h('rect', { x: 42, y: 90, width: 134, height: 34, rx: 17, fill: 'var(--hj-accent, #1c9ce5)' }),
          state === 'needs' && !still
            ? h(motion.circle, { cx: 59, cy: 107, r: 14, fill: 'var(--hj-accent, #1c9ce5)', initial: { r: 14, opacity: 0.6 }, animate: { r: [14, 30], opacity: [0.6, 0] }, transition: { duration: 1.6, repeat: Infinity, ease: 'easeOut' } })
            : null,
          h(motion.circle, { r: 14, fill: '#fff', initial: { cx: 59, cy: 107 }, animate: eye, transition: eyeT }),
          [71, 111, 151].map((cx, i) => h(motion.circle, {
            key: cx, cx, cy: 159, r: 9, fill: 'var(--hj-mark-dots, #3a3a3a)',
            animate: state === 'working' && !still ? { opacity: [0.35, 1, 0.35] } : state === 'done' ? { fill: 'var(--hj-accent, #1c9ce5)' } : { opacity: 1 },
            transition: state === 'working' ? { duration: 1.2, repeat: Infinity, delay: i * 0.2 } : { duration: 0.3, delay: i * 0.08 },
          }))))
    }

    /**
     * Plan 029 B1: every motion component the app draws sits under DSH's page, so each of the app's roots wraps its
     * content in this. `reducedMotion` is the person's Motion setting; "user" keeps the computer's own setting honoured.
     */
    function MotionRoot({ pref: mode = 'Full', children }) {
      const { MotionConfig } = motionLib()
      return h(MotionConfig, { reducedMotion: mode === 'Off' ? 'always' : 'user' }, children)
    }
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
      { id: 'held', label: 'Bin', in: 'search', icon: 'held' },
      { group: 'You', fold: 'you', icon: 'writing' },
      { id: 'record', label: 'Your record', later: '017f', in: 'you', icon: 'writing' },
      { id: 'cvs', label: 'CVs', later: '017d', in: 'you', icon: 'cvs' },
      { id: 'plan', label: 'Plan', later: '017f', icon: 'sprint' },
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

    const shape = { onboardingOpen, onboardingScreen, onboardingPane: () => OnboardingPane, pinsFolded, humanStep, turnText, roleCards, mdBlocks, canvasStack, paperOrder, humanise, inboxRole, isHeld, waiting, counts, when, config, viewKeys, systemEntries, appWorkspace, chatRows, taskPrompt, laneIds, stepState, taskState, pendingOf, editSteps, openPart, steerText, proposalMatches, homeSession, urgency, pinsView, liveStrip, places, openCount, roleName, reportText, shortStep, hjSay, eventWords, receiptLines, parseRoleIds, parseChoice, standsLine, pathWords, hjTools: () => Object.keys(HJ_WORDS) }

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
        const [brief, next, people, today, model, roles, documents, profiles, saves, holds, profileView, bank, accounts, modelling] = await Promise.all([
          read('brief'), read('next'), read('people'), read('today').catch(() => null), read('model').catch(() => null),
          read('roles').catch(() => null), read('documents').catch(() => null),
          read('profiles').catch(() => null), read('saves').catch(() => null), read('holds').catch(() => null), read('profile').catch(() => null), read('bank').catch(() => null), read('accounts').catch(() => null), read('modelling').catch(() => null),
        ])
        // Plan 029 C3: only a person still being onboarded needs the first-session read; asking for it when it is done
        // is a 500 on the sandbox and a red line in the console for nothing.
        const onboarding = brief?.onboarding && brief.onboarding.state !== 'done' ? await read('onboarding').catch(() => null) : null
        campaign.set({ brief, next, people, today, model, roles, documents, onboarding, profiles, saves, holds, profileView, bank, accounts, modelling, at: new Date() })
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
    const TOKENS = `--bg:var(--hj-bg);--side:var(--hj-sunk);--panel:var(--hj-paper);--panel-2:var(--hj-sunk);--hover:var(--hj-accent-soft);--active:var(--hj-paper);--line:var(--hj-line);--line-2:var(--hj-line2);--text:var(--hj-ink);--text-2:var(--hj-ink2);--text-3:var(--hj-ink3);--accent:var(--hj-accent);--on-accent:var(--hj-on-accent);--wait:var(--hj-due);--wait-soft:var(--hj-accent-soft);--done:var(--hj-ok);--ok:var(--hj-ok);--err:var(--hj-err);--mono:ui-monospace,SFMono-Regular,Menlo,monospace;--font:'Segoe UI',system-ui,-apple-system,sans-serif;--serif:'Iowan Old Style','Palatino Linotype',Palatino,'Book Antiqua',Georgia,serif;--paper:var(--hj-paper-solid);--paper-ink:var(--hj-ink);--paper-muted:var(--hj-ink2);--brass-soft:var(--hj-accent-soft);--focus:var(--hj-focus);`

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


    // Plan 029 Part D: the five themes, from the prototype's themes.css, as --hj-* tokens for both light and dark, and
    // the same values mapped onto DSH's --dsw-alias-* tokens so the chat, composer and menus follow the theme too.
    const THEME_CSS = `
:root{--hj-bg:#111111;--hj-paper:#1b1b1b;--hj-sunk:#161616;--hj-ink:#edebe5;--hj-ink2:#c4c1b9;--hj-ink3:#8a8780;--hj-line:#2c2c2c;--hj-line2:#3a3a3a;--hj-accent:#1c9ce5;--hj-accent-text:#6cc0f0;--hj-on-accent:#08131a;--hj-accent-soft:rgba(28,156,229,.14);--hj-focus:#6cc0f0;--hj-due:#e9a58c;--hj-ok:#9fcca9;--hj-err:#f28b82;--hj-paper-solid:#1b1b1b;--hj-mark:#1b1b1b;--hj-mark-edge:#000;--hj-mark-dots:#3a3a3a;--hj-shadow:0 1px 2px rgba(0,0,0,.4),0 8px 24px rgba(0,0,0,.35)}
:root[data-hx-theme='light']{--hj-bg:#f6f5f1;--hj-paper:#ffffff;--hj-sunk:#efede8;--hj-ink:#111111;--hj-ink2:#3a3a3a;--hj-ink3:#74726d;--hj-line:#e4e2dc;--hj-line2:#d2d0ca;--hj-accent:#1c9ce5;--hj-accent-text:#0b6ea8;--hj-on-accent:#0b0b0b;--hj-accent-soft:rgba(28,156,229,.12);--hj-focus:#0b6ea8;--hj-due:#9a3a22;--hj-ok:#1f6b3a;--hj-err:#b3261e;--hj-paper-solid:#ffffff;--hj-mark:#1b1b1b;--hj-mark-edge:#000;--hj-mark-dots:#3a3a3a;--hj-shadow:0 1px 2px rgba(17,17,17,.04),0 8px 24px rgba(17,17,17,.06)}
:root[data-hj-skin='paper']{--hj-bg:#1a1714;--hj-paper:#221e1a;--hj-sunk:#1d1a16;--hj-ink:#efe7da;--hj-ink2:#cbbfae;--hj-ink3:#8f8475;--hj-line:#332d27;--hj-line2:#443c34;--hj-accent:#e07a50;--hj-accent-text:#f0a07e;--hj-on-accent:#1a0e08;--hj-accent-soft:rgba(224,122,80,.14);--hj-focus:#f0a07e;--hj-mark:#2a241d;--hj-mark-dots:#6b6156}
:root[data-hj-skin='paper'][data-hx-theme='light']{--hj-bg:#f4efe6;--hj-paper:#fbf8f2;--hj-sunk:#ece5d8;--hj-ink:#1f1b16;--hj-ink2:#4a433a;--hj-ink3:#8a8073;--hj-line:#e4dccd;--hj-line2:#d6cbb8;--hj-accent:#c2603a;--hj-accent-text:#9c4524;--hj-on-accent:#fff8f2;--hj-accent-soft:rgba(194,96,58,.12);--hj-focus:#9c4524;--hj-mark:#2a241d;--hj-mark-dots:#6b6156}
:root[data-hj-skin='slate']{--hj-bg:#0f1115;--hj-paper:#161920;--hj-sunk:#12141a;--hj-ink:#e6e8ee;--hj-ink2:#b4b9c6;--hj-ink3:#7c8293;--hj-line:#242833;--hj-line2:#333949;--hj-accent:#7c7cf0;--hj-accent-text:#a5a5f7;--hj-on-accent:#0b0b16;--hj-accent-soft:rgba(124,124,240,.14);--hj-focus:#a5a5f7;--hj-mark:#1a1c24;--hj-mark-dots:#444a5c}
:root[data-hj-skin='slate'][data-hx-theme='light']{--hj-bg:#f3f4f7;--hj-paper:#ffffff;--hj-sunk:#eceef3;--hj-ink:#14161c;--hj-ink2:#3b4150;--hj-ink3:#737a8c;--hj-line:#e1e4ea;--hj-line2:#d2d7e0;--hj-accent:#5b5bd6;--hj-accent-text:#4343b8;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(91,91,214,.12);--hj-focus:#4343b8;--hj-mark:#1a1c24;--hj-mark-dots:#444a5c}
:root[data-hj-skin='moss']{--hj-bg:#121411;--hj-paper:#191c18;--hj-sunk:#151714;--hj-ink:#e5e9e1;--hj-ink2:#b7beb0;--hj-ink3:#7f8878;--hj-line:#272b25;--hj-line2:#353b32;--hj-accent:#74b383;--hj-accent-text:#9ccfa8;--hj-on-accent:#0b120d;--hj-accent-soft:rgba(116,179,131,.14);--hj-focus:#9ccfa8;--hj-mark:#1c201b;--hj-mark-dots:#4a5346}
:root[data-hj-skin='moss'][data-hx-theme='light']{--hj-bg:#f2f3ef;--hj-paper:#fbfbf8;--hj-sunk:#e9ebe4;--hj-ink:#171a16;--hj-ink2:#3d4439;--hj-ink3:#7b8475;--hj-line:#e0e3da;--hj-line2:#d2d6ca;--hj-accent:#4f8a5b;--hj-accent-text:#376b42;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(79,138,91,.12);--hj-focus:#376b42;--hj-mark:#1c201b;--hj-mark-dots:#4a5346}
:root[data-hj-skin='contrast']{--hj-bg:#000;--hj-paper:#0a0a0a;--hj-sunk:#000;--hj-ink:#fff;--hj-ink2:#ededed;--hj-ink3:#bdbdbd;--hj-line:#6b6b6b;--hj-line2:#8a8a8a;--hj-accent:#4da3ff;--hj-accent-text:#8cc4ff;--hj-on-accent:#00121f;--hj-accent-soft:rgba(77,163,255,.16);--hj-focus:#8cc4ff;--hj-mark:#000;--hj-mark-edge:#fff;--hj-mark-dots:#bdbdbd}
:root[data-hj-skin='contrast'][data-hx-theme='light']{--hj-bg:#fff;--hj-paper:#fff;--hj-sunk:#f0f0f0;--hj-ink:#000;--hj-ink2:#1a1a1a;--hj-ink3:#4a4a4a;--hj-line:#8a8a8a;--hj-line2:#6b6b6b;--hj-accent:#0057d9;--hj-accent-text:#0047b3;--hj-on-accent:#ffffff;--hj-accent-soft:rgba(0,87,217,.12);--hj-focus:#0047b3;--hj-mark:#000;--hj-mark-edge:#000;--hj-mark-dots:#4a4a4a}
/* DSH's own chrome follows the same theme (the chat, composer, menus and tool rows). */
html body{--dsw-alias-bg-base:var(--hj-bg)!important;--dsw-alias-bg-layer-1:var(--hj-paper)!important;--dsw-alias-bg-layer-2:var(--hj-paper)!important;--dsw-alias-bg-layer-3:var(--hj-paper)!important;--dsw-alias-bg-layer-4:var(--hj-paper)!important;--dsw-alias-bg-module-platform:var(--hj-sunk)!important;--dsw-alias-bg-overlay:var(--hj-paper)!important;--dsw-alias-card-fill:var(--hj-paper)!important;--dsw-alias-card-fill-hover:var(--hj-sunk)!important;--dsw-alias-label-primary:var(--hj-ink)!important;--dsw-alias-label-secondary:var(--hj-ink2)!important;--dsw-alias-label-tertiary:var(--hj-ink3)!important;--dsw-alias-label-caption:var(--hj-ink3)!important;--dsw-alias-label-dimmed:var(--hj-ink3)!important;--dsw-alias-label-on-color:var(--hj-on-accent)!important;--dsw-alias-border-l1:var(--hj-line)!important;--dsw-alias-border-l2:var(--hj-line)!important;--dsw-alias-border-l3:var(--hj-line2)!important;--dsw-alias-border-l4:var(--hj-line2)!important;--dsw-alias-border-selected:var(--hj-accent)!important;--dsw-alias-brand-primary:var(--hj-accent)!important;--dsw-alias-link:var(--hj-accent-text)!important;--dsw-alias-button-primary-fill:var(--hj-accent)!important;--dsw-alias-button-primary-hover:var(--hj-accent-text)!important;--dsw-alias-button-floating-fill:var(--hj-paper)!important;--dsw-alias-button-floating-hover:var(--hj-sunk)!important;--dsw-alias-interactive-bg-hover:var(--hj-accent-soft)!important;--dsw-alias-interactive-bg-active:var(--hj-accent-soft)!important;--dsw-alias-markdown-code-block:var(--hj-sunk)!important;--dsw-alias-markdown-code-block-banner:var(--hj-sunk)!important;--dsw-alias-markdown-inline-code:var(--hj-sunk)!important;--dsw-alias-state-business-primary:var(--hj-accent)!important;--dsw-alias-hovercard-bg:var(--hj-paper)!important}
`

    // 017i S1: the Register window, scoped to the rail and the page root. Dark first, light from the store.
    const HX_CSS = `
.hx-theme{--ground:var(--hj-bg);--raised:var(--hj-paper);--sunk:var(--hj-sunk);--ink:var(--hj-ink);--muted:var(--hj-ink2);--faint:var(--hj-ink3);--line:var(--hj-line);--line-2:var(--hj-line2);--brass:var(--hj-accent);--on-brass:var(--hj-on-accent);--brass-soft:var(--hj-accent-soft);--due:var(--hj-due);--ok:var(--hj-ok);--focus:var(--hj-focus);--paper:var(--hj-paper-solid);--paper-ink:var(--hj-ink);--paper-muted:var(--hj-ink2);--serif:"Iowan Old Style","Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif;--sans:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",sans-serif;--t-xs:13px;--t-s:14px;--t-b:16px;--t-m:18px;--t-l:22px;--t-xl:28px;--t-2xl:36px;--lh:1.55;--s1:4px;--s2:8px;--s3:12px;--s4:16px;--s5:24px;--s6:32px;--s7:48px;--s8:64px;--r1:4px;--r2:8px;--dur-s:160ms;--dur:220ms;--dur-l:320ms;--ease-out:cubic-bezier(.2,.7,.2,1);--rail-w:224px;background:var(--ground);color:var(--ink);font-family:var(--sans);font-size:var(--t-b);line-height:var(--lh);-webkit-font-smoothing:antialiased;text-rendering:optimizeLegibility}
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
/* C1: the sidebar of places and conversations */
.hx-side{box-sizing:border-box;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--ground);border-right:1px solid var(--line);padding:12px 10px 18px;gap:2px;overflow:hidden;font-family:var(--sans);height:100vh;max-height:100vh}
.hx-side-brand{display:flex;align-items:center;gap:9px;padding:3px 8px 13px;flex:none}
.hx-side-word{font-weight:700;font-size:15.5px;letter-spacing:-.01em;color:var(--ink)}
.hx-side-word b{color:var(--brass);font-weight:700}
.hx-side-fold{margin-left:auto;border:0;background:none;color:var(--faint);width:26px;height:26px;border-radius:7px;font-size:17px;line-height:1;display:grid;place-items:center}
.hx-side-fold:hover{background:var(--raised);color:var(--ink)}
.hx-side-places{display:flex;flex-direction:column;gap:1px;padding-bottom:6px;flex:none}
.hx-side-item{display:flex;align-items:center;gap:10px;width:100%;min-height:34px;border:0;background:none;color:var(--muted);padding:0 10px;border-radius:8px;font-size:14px;text-align:left}
.hx-side-item svg{width:17px;height:17px;color:var(--faint);flex:none}
.hx-side-item:hover{background:var(--raised);color:var(--ink)}
.hx-side-item.is-on{background:var(--raised);color:var(--ink)}
.hx-side-ask{color:var(--ink);font-weight:500}
.hx-side-badge{margin-left:auto;background:var(--brass);color:var(--on-brass);font-size:11.5px;font-weight:600;min-width:20px;height:20px;border-radius:10px;display:grid;place-items:center;padding:0 6px;font-variant-numeric:tabular-nums}
.hx-side-scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -4px;padding:0 4px;overscroll-behavior:contain}
.hx-side-label{font-size:11px;letter-spacing:.07em;text-transform:uppercase;color:var(--faint);font-weight:600;padding:13px 8px 5px}
.hx-side-chat{display:flex;align-items:center;border-radius:8px;min-width:0}
.hx-side-chat:hover,.hx-side-chat.is-current{background:var(--raised)}
.hx-side-chat-main{flex:1;min-width:0;display:flex;align-items:center;gap:8px;border:0;background:none;padding:7px 8px;text-align:left;color:var(--muted);font-size:13.5px}
.hx-side-chat-main .ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-side-chat.is-current .hx-side-chat-main{color:var(--ink)}
.hx-side-state{width:6px;height:6px;border-radius:50%;background:var(--brass);flex:none;animation:hx-breathe 1.6s ease-in-out infinite}
.hx-side-pin{width:34px;height:22px;flex:none;border:0;background:none;border-radius:6px;color:var(--faint);opacity:0;font-size:10.5px;line-height:1;display:grid;place-items:center}
.hx-side-chat:hover .hx-side-pin,.hx-side-pin:focus,.hx-side-pin[aria-pressed=true]{opacity:1}
.hx-side-pin[aria-pressed=true]{color:var(--brass)}
.hx-side-pin:hover{background:var(--line);color:var(--ink)}
.hx-side-empty{color:var(--faint);font-size:12.5px;padding:4px 8px}
.hx-side-foot{margin-top:6px;padding-top:6px;position:relative;flex:none}
.hx-side-me{display:flex;align-items:center;gap:9px;width:100%;border:0;background:none;padding:6px 8px;border-radius:8px;color:var(--ink);text-align:left;font-size:13.5px;min-width:0}
.hx-side-me:hover{background:var(--raised)}
.hx-side-avatar{width:24px;height:24px;border-radius:50%;background:var(--brass);color:var(--on-brass);display:grid;place-items:center;font-size:12px;font-weight:600;flex:none}
.hx-side-me-more{margin-left:auto;color:var(--faint);font-size:15px;line-height:1}
.hx-side-menu{position:absolute;bottom:calc(100% + 6px);left:0;right:0;background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:5px;display:flex;flex-direction:column;gap:1px;box-shadow:var(--shadow);z-index:20}
.hx-side-menu>button{border:0;background:none;text-align:left;padding:7px 9px;border-radius:6px;color:var(--ink);font-size:13px}
.hx-side-menu>button:hover{background:var(--line)}
.hx-side-menu-settings{border-top:1px solid var(--line);margin-top:4px;padding-top:4px}
.hx-side.is-rail{align-items:center;padding:12px 6px;gap:5px}
.hx-side-rail-brand{border:0;background:none;padding:2px 0 12px;display:grid;place-items:center}
.hx-side-rail-btn{width:40px;height:36px;border:0;background:none;border-radius:8px;display:grid;place-items:center;color:var(--muted);position:relative}
.hx-side-rail-btn svg{width:18px;height:18px}
.hx-side-rail-btn:hover{background:var(--raised);color:var(--ink)}
.hx-side-rail-me{margin-top:auto}
.hx-side.is-rail .hx-side-badge{position:absolute;top:2px;right:1px;min-width:15px;height:15px;font-size:9.5px;padding:0 4px;margin:0}
.hx-side.is-rail .hx-side-avatar{width:24px;height:24px}
.st-seg{display:inline-flex;gap:2px;background:var(--sunk);border:1px solid var(--line);padding:3px;border-radius:9px}
.st-seg button{border:0;background:none;padding:5px 11px;border-radius:6px;font-size:12.5px;color:var(--faint);white-space:nowrap}
.st-seg button.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
/* C3: You, shaped like a settings window */
.hx-theme.st-frame{display:grid;grid-template-columns:250px minmax(0,1fr);height:calc(100% - 32px);width:calc(100% - 32px);max-width:1040px;margin:16px auto;border:1px solid var(--line);border-radius:14px;background:var(--raised);overflow:hidden;color:var(--ink)}
.st-nav{display:flex;flex-direction:column;padding:12px;border-right:1px solid var(--line);overflow-y:auto;background:var(--sunk);min-height:0}
.st-search{display:flex;align-items:center;gap:8px;padding:7px 10px;border-radius:9px;background:var(--raised);border:1px solid var(--line);color:var(--faint);margin-bottom:8px}
.st-search input{flex:1;border:0;background:none;outline:none;color:var(--ink);font:inherit;font-size:13px;min-width:0}
.st-search:focus-within{border-color:var(--brass)}
.st-group{display:flex;flex-direction:column;gap:1px;padding:7px 0;border-bottom:1px solid var(--line)}
.st-group:last-of-type{border-bottom:0}
.st-item{display:block;width:100%;padding:7px 9px;border:0;border-radius:8px;background:none;color:var(--muted);text-align:left;font-size:13.5px}
.st-item:hover{color:var(--ink)}
.st-item.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
.st-item-in{display:flex;align-items:center;gap:10px}
.st-body{display:flex;flex-direction:column;min-height:0;min-width:0}
.st-head{display:flex;align-items:center;justify-content:space-between;padding:12px 20px 0 28px;font-size:12px;color:var(--faint);text-transform:uppercase;letter-spacing:.06em}
.st-content{flex:1;overflow-y:auto;padding:4px 28px 40px;min-height:0}
.st-head-who{display:inline-flex;align-items:center;gap:7px}
.st-h{font-size:15.5px;font-weight:600;margin:24px 0 6px}
.st-content > .st-h:first-child,.st-content > div:first-child > .st-h{margin-top:8px}
.st-intro{color:var(--faint);font-size:13.5px;margin:8px 0}
.st-read{font-family:var(--serif);font-size:20px;line-height:1.45;margin:10px 0 6px;color:var(--ink)}
.st-row{display:flex;align-items:center;gap:20px;padding:14px 0;border-bottom:1px solid var(--line);flex-wrap:wrap;row-gap:8px}
.st-row-text{flex:1;min-width:220px;text-align:left}
.st-row-title{font-size:14.5px;color:var(--ink)}
.st-row-note{font-size:13px;color:var(--faint);margin-top:2px}
.st-row-ctl{display:flex;align-items:center;gap:8px;flex:none;margin-left:auto;flex-wrap:wrap;justify-content:flex-end}
.st-value{font-size:13.5px;color:var(--muted);max-width:320px;text-align:right}
.st-ask{border:0;background:none;font-size:12.5px;color:var(--brass);opacity:0;transition:opacity .15s}
.st-row:hover .st-ask,.st-ask:focus{opacity:1}
.st-note{flex-basis:100%;font-size:12.5px;color:var(--err);margin:2px 0 0}
.st-btn{border:1px solid var(--line);background:var(--sunk);color:var(--ink);border-radius:8px;padding:5px 12px;font-size:13px;text-decoration:none}
.st-btn:hover{border-color:var(--muted)}
.st-btn.primary{background:var(--brass);border-color:var(--brass);color:var(--on-brass);font-weight:600}
.st-btn.quiet{background:none;border-color:transparent;color:var(--faint)}
.st-tick{color:var(--brass);display:inline-flex;align-items:center;font-size:13px}
.st-edit{display:flex;gap:6px;align-items:flex-start;flex-wrap:wrap;flex-basis:100%;justify-content:flex-end}
.st-edit textarea{width:min(420px,100%);min-height:32px;border:1px solid var(--brass);background:var(--ground);color:var(--ink);border-radius:8px;padding:6px 9px;font:inherit;font-size:13.5px;outline:none;resize:vertical}
.st-open{border-bottom:1px solid var(--line)}
.st-open-head{width:100%;display:flex;align-items:center;gap:14px;border:0;background:none;padding:14px 0;color:inherit;text-align:left}
.st-open-head:hover .st-row-title{color:var(--brass)}
.st-open-body{padding:0 0 16px}
.st-para{margin:0 0 10px;font-size:13.5px;color:var(--muted);line-height:1.55;max-width:620px}
.st-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:10px;margin:6px 0 4px}
.st-card{border:1px solid var(--line);border-radius:10px;padding:12px;background:var(--sunk)}
.st-q-answer{display:flex;flex-direction:column;align-items:stretch;gap:6px;margin-top:8px;flex-basis:auto;margin-left:0}
.st-q-answer textarea{width:100%;min-height:42px;border:1px solid var(--line);background:var(--ground);color:var(--ink);border-radius:8px;padding:6px 8px;font:inherit;font-size:13px;outline:none;resize:vertical}
.st-q-answer textarea:focus{border-color:var(--brass)}
.st-q-answer .st-btn{align-self:flex-end}
.st-proposal-actions{display:flex;gap:6px;justify-content:flex-end}
.st-chips{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 4px}
.st-chip{border:1px solid var(--line);background:var(--sunk);border-radius:999px;padding:4px 11px;font-size:13px;color:var(--muted)}
.st-chip.add{background:none;border-style:dashed;color:var(--faint)}
/* C4: Appearance */
.sk-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:10px;margin:10px 0 4px}
.sk-card{position:relative;border:1px solid var(--line);border-radius:12px;padding:0;background:none;text-align:left;overflow:hidden;color:inherit}
.sk-card.on{border-color:var(--brass);box-shadow:0 0 0 1px var(--brass)}
.sk-prev{height:76px;display:flex;gap:8px;padding:10px;align-items:flex-start}
.sk-prev .lines{flex:1;display:flex;flex-direction:column;gap:5px;padding-top:3px}
.sk-prev .lines i{display:block;height:6px;border-radius:3px}
.sk-name{padding:8px 10px;font-size:13px;border-top:1px solid var(--line);display:flex;justify-content:space-between;gap:6px}
.sk-name small{color:var(--faint);font-size:11.5px;text-align:right}
.sig-row{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin:12px 0}
.sig-row figure{margin:0;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:var(--faint);padding:8px 10px;border:1px solid var(--line);border-radius:10px;background:var(--ground)}
/* C2: Roles and People */
.hx-tabs{display:flex;flex-wrap:wrap;gap:4px;margin:14px 0 10px}
.hx-tab{display:inline-flex;align-items:center;gap:6px;border:0;background:none;padding:6px 12px;border-radius:999px;color:var(--muted);font-size:13px}
.hx-tab:hover{color:var(--ink)}
.hx-tab.on{color:var(--ink);background:var(--raised);box-shadow:inset 0 0 0 1px var(--line)}
.hx-tab-n{font-size:11.5px;color:var(--faint);font-variant-numeric:tabular-nums}
.hx-roles,.hx-people{display:flex;flex-direction:column;gap:1px;margin-top:4px}
.hx-role-row{display:flex;align-items:center;gap:6px;border-radius:10px;min-width:0}
.hx-role-row:hover{background:var(--raised)}
.hx-role-main{flex:1;min-width:0;display:flex;align-items:center;gap:12px;border:0;background:none;padding:9px 8px;text-align:left;color:var(--ink)}
.hx-role-tile{width:28px;height:28px;flex:none;border-radius:7px;border:1px solid var(--line-2);background:var(--raised);display:grid;place-items:center;font-size:12.5px;font-weight:600;color:var(--muted)}
.hx-role-text{display:flex;flex-direction:column;gap:1px;min-width:0}
.hx-role-text b{font-weight:500;font-size:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-role-text span{font-size:12.5px;color:var(--faint);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hx-role-date{flex:none;font-size:12px;color:var(--faint);font-variant-numeric:tabular-nums;padding:0 4px}
.hx-role-act{flex:none;min-height:28px;padding:0 10px;font-size:12.5px;margin-right:8px;opacity:0}
.hx-role-row:hover .hx-role-act,.hx-role-act:focus{opacity:1}
.hx-role-receipt{display:flex;align-items:center;gap:10px;padding:8px 12px;margin:8px 0;border:1px solid var(--line);border-radius:9px;background:var(--raised);font-size:13px;color:var(--muted)}
.hx-role-receipt .hx-link{margin-left:auto}
.hx-empty{color:var(--faint);font-size:13.5px;padding:16px 4px}
.hx-person-group{display:flex;align-items:center;gap:12px;width:100%;border:0;background:none;padding:9px 8px;border-radius:10px;text-align:left;color:var(--ink)}
.hx-person-group:hover{background:var(--raised)}
.hx-person-group .hx-role-date{margin-left:auto;color:var(--faint)}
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
      if (!res.ok || out.ok === false) throw Object.assign(new Error(out.error || `the operation did not run (${res.status})`), { status: res.status, ...out })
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
