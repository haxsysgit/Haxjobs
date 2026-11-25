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
    const VIEWS = [
      { id: 'waiting', label: 'Waiting for you', count: 'waiting', wait: true, icon: 'waiting' },
      { id: 'running', label: 'Running', count: 'running', icon: 'running' },
      { id: 'stale', label: 'Stale', later: '017e', icon: 'stale' },
      { group: 'Campaign' },
      { id: 'roles', label: 'Roles', count: 'roles', icon: 'roles' },
      { id: 'people', label: 'People', count: 'people', icon: 'people' },
      { id: 'writing', label: 'Writing', later: '017c', icon: 'writing' },
      { id: 'cvs', label: 'CVs', later: '017d', icon: 'cvs' },
      { id: 'sprint', label: 'Sprint', later: '014', icon: 'sprint' },
      { group: 'Views' },
      { id: 'replies', label: 'Replies and interviews', count: 'replies', icon: 'replies' },
      { id: 'sent', label: 'Sent, no reply', count: 'sent_no_reply', icon: 'sent' },
      { id: 'held', label: 'On hold', count: 'on_hold', icon: 'held' },
    ]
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

    const shape = { humanise, inboxRole, isHeld, waiting, counts, when, config, viewKeys, systemEntries, sandboxWorkspace, chatRows, taskPrompt, laneIds, stepState, taskState, pendingOf, editSteps, openPart, steerText, proposalMatches }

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
        const [brief, next, people] = await Promise.all([read('brief'), read('next'), read('people')])
        campaign.set({ brief, next, people, at: new Date() })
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

    // ---- look ----

    const TOKENS = `--bg:var(--dsw-alias-bg-base,#151517);--side:color-mix(in srgb,var(--dsw-alias-bg-base,#151517) 82%,var(--dsw-alias-label-primary-foreground,#0f1115));--panel:var(--dsw-alias-card-fill,#212123);--panel-2:var(--dsw-alias-bg-layer-2,#2c2c2e);--hover:var(--dsw-alias-interactive-bg-hover,#ffffff14);--active:var(--dsw-alias-interactive-bg-active,#ffffff24);--line:var(--dsw-alias-border-l1,#ffffff0f);--line-2:var(--dsw-alias-border-l2,#ffffff1f);--text:var(--dsw-alias-label-primary,#f9fafb);--text-2:var(--dsw-alias-label-tertiary,#adb2b8);--text-3:var(--dsw-alias-label-caption,#81858c);--accent:var(--dsw-alias-brand-primary-new-colorprimary-new-color,#5686fe);--on-accent:var(--dsw-alias-label-on-color,#fff);--wait:var(--dsw-alias-state-warn-primary,#f59e0b);--wait-soft:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 14%,transparent);--done:var(--dsw-alias-state-done-primary,#a78bfa);--ok:var(--dsw-alias-state-success-primary,#22c55e);--err:var(--dsw-alias-state-error-primary,#f25a5a);--mono:ui-monospace,SFMono-Regular,Menlo,monospace;`

    const CSS = `
.hxa,.hxa-col{${TOKENS}color:var(--text);font-size:13px;line-height:1.45;-webkit-font-smoothing:antialiased}
.hxa,.hxa-col,.hxa *,.hxa-col *{box-sizing:border-box}
.hxa-col{width:100%;height:100%;display:flex;flex-direction:column;background:var(--side);border-right:1px solid var(--line);padding:10px 8px 8px;overflow:hidden}
.hxa-col .head{display:flex;align-items:center;gap:8px;height:32px;padding:0 6px;flex:none}
.hxa-col .logo{width:20px;height:20px;border-radius:5px;background:var(--accent);color:var(--on-accent);display:grid;place-items:center;font-weight:600;font-size:11px;flex:none}
.hxa-col .name{font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hxa-col .icon-btn{all:unset;margin-left:auto;width:26px;height:26px;display:grid;place-items:center;border-radius:6px;color:var(--text-3);cursor:pointer}
.hxa-col .icon-btn:hover{background:var(--hover);color:var(--text)}
.hxa-col .cmd{display:flex;align-items:center;gap:8px;margin:6px 2px 10px;height:30px;padding:0 8px;border:1px solid var(--line-2);border-radius:6px;color:var(--text-3);flex:none}
.hxa-col .scroll{flex:1;min-height:0;overflow-y:auto;margin:0 -8px;padding:0 8px}
.hxa-col .grp{margin:14px 8px 4px;font-size:11.5px;color:var(--text-3);display:flex;align-items:center;gap:6px}
.hxa-col .row{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:9px;width:100%;height:30px;padding:0 8px;border-radius:6px;color:var(--text-2);cursor:pointer;white-space:nowrap}
.hxa-col .row:hover{background:var(--hover);color:var(--text)}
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

    function Style() { return h('style', null, CSS + LANE_CSS) }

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
      if (!rows.length) return rail ? null : h('div', { className: 'grp' }, 'Chats with Hax', h('span', { className: 'n' }, 'none yet'))
      const shown = all ? rows : rows.slice(0, 10)
      return [
        rail ? null : h('div', { className: 'grp', key: 'g' }, 'Chats with Hax'),
        ...shown.map((r) => h('button', { key: r.id, type: 'button', className: r.current && active === null ? 'row chat on' : 'row chat', title: rail ? r.title : undefined, onClick: () => openChat(r.id) },
          h('span', { className: `st ${r.state}`, title: r.state === 'waiting' ? 'waiting for you' : r.state === 'unread' ? 'finished, not read' : r.state }),
          rail ? null : h('span', { className: 'lbl' }, r.title),
          rail ? null : h('span', { className: 'ago' }, ago(r.updatedAt)))),
        !rail && rows.length > 10 ? h('button', { key: 'more', type: 'button', className: 'more', onClick: () => setAll(!all) }, all ? 'Show fewer' : `Show all ${rows.length}`) : null,
      ]
    }

    function Column({ collapsed, drawer, usePanelInfo, useCampaign, useSystem, useSessions, useSessionStatus, useWorkspaces, renderSlot, select, toggle, newTask, openChat }) {
      const data = useCampaign((s) => s)
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const system = useSystem((s) => s)
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const [systemOpen, setSystemOpen] = React.useState(false)
      const cfg = config()
      const c = data.next ? counts({ next: data.next, brief: data.brief, people: data.people, held: cfg.held }) : {}
      const go = (key) => select(key, { drawer: Boolean(drawer) })
      const rail = Boolean(collapsed) && !drawer
      const chats = chatRows({ list, workspaces, statuses, sandbox: cfg.sandbox })
      const ready = Boolean(sandboxWorkspace(workspaces?.items, cfg.sandbox))
      c.running = chats.filter((r) => r.state === 'running').length

      const rows = []
      for (const v of VIEWS) {
        if (v.group) { if (!rail) rows.push(h('div', { className: 'grp', key: `g-${v.group}` }, v.group)); continue }
        const key = KEY(v.id)
        const n = v.count ? c[v.count] : undefined
        rows.push(h('button', { key, type: 'button', className: active === key ? 'row on' : 'row', title: rail ? v.label : undefined, onClick: () => go(key) },
          h(Icon, { name: v.icon }),
          rail ? (v.wait && n > 0 ? h('span', { className: 'dot' }) : null) : h('span', { className: 'lbl' }, v.label),
          rail ? null : v.later ? h('span', { className: 'later' }, v.later) : n !== undefined ? h('span', { className: v.wait && n > 0 ? 'n wait' : 'n' }, String(n)) : null))
      }

      const bottom = [
        h('button', { key: 'chat', type: 'button', className: active === null ? 'row on' : 'row', title: rail ? 'Chat' : undefined, onClick: () => go(null) },
          h(Icon, { name: 'chat' }), rail ? null : h('span', { className: 'lbl' }, 'Chat')),
      ]
      if (system.length) {
        bottom.push(h('button', { key: 'system', type: 'button', className: 'row', title: rail ? 'System' : undefined, 'aria-expanded': systemOpen, onClick: () => setSystemOpen(!systemOpen) },
          h(Icon, { name: 'system' }), rail ? null : h('span', { className: 'lbl' }, 'System'), rail ? null : h('span', { className: 'n' }, systemOpen ? 'hide' : String(system.length))))
        if (systemOpen) for (const e of system) {
          bottom.push(h('button', { key: `sys-${e.id}`, type: 'button', className: active === e.id ? 'row on' : 'row', title: rail ? e.label : undefined, onClick: () => go(e.id) },
            h(Icon, { name: 'chevron', size: 12 }), rail ? null : h('span', { className: 'lbl' }, e.label)))
        }
      }
      bottom.push(h('div', { key: 'settings' }, renderSlot ? renderSlot('sidebar.settings', { wide: !rail }) : null))

      const at = data.at ? data.at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
      return h('div', { className: rail ? 'hxa-col rail' : 'hxa-col', 'data-haxapp': 'column' },
        h(Style),
        h('div', { className: 'head' },
          h('div', { className: 'logo', title: rail ? cfg.appName : undefined }, cfg.appName.charAt(0).toUpperCase()),
          rail ? null : h('span', { className: 'name' }, cfg.appName),
          rail ? null : h('button', { type: 'button', className: 'icon-btn', title: 'Fold the column', 'aria-label': 'Fold the column', onClick: toggle }, h(Icon, { name: 'fold' }))),
        rail ? h('button', { type: 'button', className: 'row', title: 'Open the column', onClick: toggle }, h(Icon, { name: 'fold' })) : null,
        rail
          ? h('button', { type: 'button', className: 'row', title: 'New task for Hax', disabled: !ready, onClick: () => newTask() }, h(Icon, { name: 'plus' }))
          : h('button', { type: 'button', className: 'new', disabled: !ready, title: ready ? 'A new chat with Hax, in the sandbox copy' : 'Waiting for the sandbox workspace', onClick: () => newTask() },
            h(Icon, { name: 'plus' }), 'New task', h('kbd', null, cfg.callKey ?? 'key not set')),
        h('div', { className: 'scroll' }, h('nav', { 'aria-label': 'Views' }, rows), h(Chats, { rows: chats, rail, openChat, active })),
        h('div', { className: 'bottom' }, bottom,
          rail || !data.brief ? null : h('div', { className: 'foot' }, `Read ${at} · model revision ${data.brief.model_revision} · read only`)))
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

    function Body({ view, data, cfg, ask }) {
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

    function Page({ view, useCampaign, reload, ask }) {
      const data = useCampaign((s) => s)
      const cfg = config()
      React.useEffect(() => { if (typeof document !== 'undefined') document.title = `${view.label} · ${cfg.appName}` }, [view.id])
      const c = data.next ? counts({ next: data.next, brief: data.brief, people: data.people, held: cfg.held }) : {}
      const body = data.error && !data.next ? h('div', { className: 'err' }, `Could not read the campaign: ${data.error}`)
        : !data.next ? h('div', { className: 'empty' }, 'Reading the campaign...')
          : h(Body, { view, data, cfg, ask })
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
            inject: () => ({ select, toChat, toggle: () => ctx.layout.toggleSidebar(), newTask, openChat, hooks: { campaign, system } }),
          }, Column)))

          // 017b S5: Running is its own page, with a session-scoped seat each lane renders in.
          let sessionService = null
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sessions'], (c4) => { sessionService = c4.sessions; return () => { sessionService = null } })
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

          for (const view of VIEWS) {
            if (!view.id || view.id === 'running') continue
            const ViewPage = (props) => h(Page, { ...props, view })
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(view.id), locale: NS,
              inject: () => ({ reload: refresh, ask, hooks: { campaign } }),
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
          // Open Waiting for you once at start. selectPanel throws until `main` holds the key, so try for a few seconds.
          let tries = 50
          const open = () => {
            try { ctx.layout.selectPanel(KEY('waiting')) } catch (error) { if (--tries > 0) setTimeout(open, 100); else console.warn('haxapp-shell: could not open the first page', error) }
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
