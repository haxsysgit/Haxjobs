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
      el.textContent = THEME_CSS + HX_CSS + J_CSS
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

