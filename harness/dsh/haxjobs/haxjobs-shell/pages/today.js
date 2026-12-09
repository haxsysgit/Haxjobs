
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
