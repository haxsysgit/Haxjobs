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
