
    // Plan 016 S2: setup and onboarding with Hax. One card in the middle of the window, Hax's mark above it, the next
    // card sliding in from the right and Back sliding it out. The progress line runs across the top.
    //
    // The questions, the seven paths, the lines of work and every piece of copy come from hj/lib/onboard-paths.json
    // through GET /haxjobs/read?q=onboarding (hj onboard view --json), so this file holds no question text of its own.
    // Each answer is one instant op on POST /haxjobs/op, the same op Hax calls, and then the view is re-read, so a
    // reload lands on the same card. Nothing here applies for anything.
    const ONBOARD_CSS = `
.ob-flow{position:relative;display:flex;flex-direction:column;height:100%;min-height:0;background:var(--ground);color:var(--ink);overflow:hidden}
.ob-flow .ob-bar{height:3px;background:var(--line);flex:none}
.ob-flow .ob-bar span{display:block;height:100%;background:var(--brass)}
.ob-flow .ob-top{display:flex;align-items:center;gap:4px;padding:10px 16px 0;flex:none}
.ob-flow .ob-icon{width:34px;height:34px;border:0;background:none;color:var(--muted);font-size:19px;line-height:1;border-radius:8px;display:grid;place-items:center}
.ob-flow .ob-icon:hover{background:var(--raised);color:var(--ink)}
.ob-flow .ob-spacer{width:34px;flex:none}
.ob-flow .ob-skip{margin-left:auto;border:0;background:none;color:var(--faint);font-size:13.5px;padding:7px 4px}
.ob-flow .ob-skip:hover{color:var(--ink)}
.ob-flow .ob-stage{flex:1;min-height:0;overflow-y:auto;overflow-x:hidden;display:flex;flex-direction:column;align-items:center;padding:0 20px 56px}
.ob-flow .ob-mark{margin:6px 0 16px;flex:none}
.ob-flow .ob-card{width:100%;max-width:560px;display:flex;flex-direction:column;gap:14px}
.ob-flow .ob-card h1{font-family:var(--serif);font-size:29px;font-weight:600;letter-spacing:-.015em;line-height:1.22;margin:0}
.ob-flow .ob-lead{color:var(--muted);font-size:16px;margin:0;line-height:1.5}
.ob-flow .ob-why{color:var(--faint);font-size:14px;margin:-4px 0 0}
.ob-flow .ob-kicker{color:var(--brass);font-size:13px;margin:0}
.ob-flow .ob-q{margin:4px 0 -4px;font-size:15px}
.ob-flow .ob-cards{display:flex;flex-direction:column;gap:8px}
.ob-flow .ob-pick{display:flex;flex-direction:column;gap:2px;text-align:left;border:1px solid var(--line);background:var(--raised);border-radius:14px;padding:14px 16px;color:var(--ink);font-size:15.5px;transition:border-color .15s}
.ob-flow .ob-pick small{color:var(--faint);font-size:13px}
.ob-flow .ob-pick:hover{border-color:var(--faint)}
.ob-flow .ob-pick.on{border-color:var(--brass);box-shadow:0 0 0 1px var(--brass)}
.ob-flow .ob-chips{display:flex;gap:8px;flex-wrap:wrap}
.ob-flow .ob-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);background:var(--raised);border-radius:999px;padding:9px 16px;font-size:14.5px;color:var(--muted);min-height:40px}
.ob-flow .ob-chip:hover{border-color:var(--faint);color:var(--ink)}
.ob-flow .ob-chip.on{background:var(--brass);border-color:var(--brass);color:var(--on-brass);font-weight:600}
.ob-flow .ob-chip.ghost{border-style:dashed;color:var(--faint);background:none}
.ob-flow .ob-input{width:100%;border:1px solid var(--line);background:var(--raised);color:var(--ink);border-radius:12px;padding:13px 16px;font:inherit;font-size:16px;outline:none;transition:border-color .15s}
.ob-flow .ob-input:focus{border-color:var(--brass)}
.ob-flow .ob-input::placeholder{color:var(--faint)}
.ob-flow .ob-next{border:0;background:var(--ink);color:var(--ground);border-radius:12px;padding:12px 22px;font-size:15px;font-weight:600;min-height:44px;align-self:flex-start;margin-top:4px}
.ob-flow .ob-next[disabled]{background:var(--line);color:var(--faint);cursor:default}
.ob-flow .ob-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ob-flow .ob-link{border:0;background:none;padding:0;color:var(--muted);font-size:14px;text-decoration:underline;text-underline-offset:3px;text-decoration-color:var(--line-2);min-height:32px;align-self:flex-start}
.ob-flow .ob-link:hover{color:var(--ink);text-decoration-color:var(--brass)}
.ob-flow .ob-rows{display:flex;flex-direction:column}
.ob-flow .ob-row{display:flex;align-items:center;gap:12px;padding:13px 0;border-bottom:1px solid var(--line);font-size:15px}
.ob-flow .ob-row .grow{flex:1;min-width:0}
.ob-flow .ob-row .tick{color:var(--brass);flex:none}
.ob-flow .ob-row .note{color:var(--faint)}
.ob-flow .ob-read{display:flex;align-items:center;gap:8px;color:var(--muted);margin:0}
.ob-flow .ob-read .tick{color:var(--brass)}
.ob-flow .ob-error{margin:0;color:var(--due);font-size:14px;border:1px solid var(--due);border-radius:10px;padding:10px 12px}
.ob-flow .ob-files{display:flex;flex-direction:column;gap:6px;font-size:14px;color:var(--muted)}
.ob-flow .ob-upload{position:relative;display:inline-flex;align-items:center;justify-content:center;border:1px dashed var(--line-2);border-radius:12px;padding:11px 16px;color:var(--ink);cursor:pointer;min-height:44px}
.ob-flow .ob-upload input{position:absolute;inset:0;opacity:0;cursor:pointer}
.ob-flow .ob-upload:hover{border-color:var(--faint)}
@media (max-width:520px){.ob-flow .ob-card h1{font-size:25px}.ob-flow .ob-stage{padding:0 14px 40px}}
`

    /** The cards of the flow for this person, from the pack's answers and the one table. */
    function onboardingScreens(view) {
      const flow = view && view.flow
      if (!flow || !Array.isArray(flow.paths)) return []
      const chosen = flow.paths.find((p) => p.id === view.path) || null
      const copy = flow.copy || {}
      const out = [
        { id: 'hello', kind: 'hello', copy: copy.hello || {} },
        { id: 'path', kind: 'path', copy: copy.path || {} },
        { id: 'name', kind: 'name', copy: copy.name || {} },
        { id: 'where', kind: 'where', copy: copy.where || {} },
        { id: 'rtw', kind: 'rtw', copy: copy.rtw || {} },
      ]
      for (const q of chosen && chosen.questions ? chosen.questions : []) {
        if (q.when && !(q.when.equals || []).includes(view.answers ? view.answers[q.when.key] : undefined)) continue
        out.push({ id: q.key, kind: 'ask', q, copy: {}, path: chosen })
      }
      for (const id of ['done', 'want', 'when', 'doors', 'understood', 'may', 'deck']) out.push({ id, kind: id, copy: copy[id] || {} })
      return out
    }

    /** Where the person is: the card the pack says is next, else the first one. */
    function onboardingAt(view) {
      const screens = onboardingScreens(view)
      if (!screens.length) return 0
      const at = view && view.next ? screens.findIndex((s) => s.id === view.next) : -1
      return at >= 0 ? at : 0
    }

    /** The question with this key, from the table (a shared one or the chosen path's). */
    function onboardingQuestion(view, key) {
      const flow = (view && view.flow) || {}
      const all = [...(flow.questions || []), ...((flow.paths || []).flatMap((p) => p.questions || []))]
      return all.find((q) => q.key === key) || null
    }

    /** A question's option as the person reads it. */
    function onboardingOption(view, key, value) {
      const q = onboardingQuestion(view, key)
      const list = key === 'doors' ? ((view.flow || {}).doors || []) : (q && q.options) || []
      const o = list.find((x) => (typeof x === 'string' ? x : x.id) === value)
      return o ? (typeof o === 'string' ? o : o.name) : value
    }

    /** The sentences of "Here is what I understood", each with the card an Edit goes back to. */
    function onboardingSummary(view) {
      const a = (view && view.answers) || {}
      const flow = (view && view.flow) || {}
      const chosen = (flow.paths || []).find((p) => p.id === view.path)
      const rows = []
      if (chosen) rows.push({ id: 'path', text: chosen.title })
      if (a.place) rows.push({ id: 'where', text: 'In ' + a.place + (a.travel ? ', ' + String(onboardingOption(view, 'travel', a.travel)).toLowerCase() + ' away' : '') })
      if (a.rtw) rows.push({ id: 'rtw', text: onboardingOption(view, 'rtw', a.rtw) })
      if (a.want && a.want.length) {
        const names = a.want.map((id) => ((flow.lines || []).find((l) => l.id === id) || {}).name || id)
        rows.push({ id: 'want', text: 'Looking for ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' and ' + (names.length - 3) + ' more' : '') })
      }
      if (a.when) rows.push({ id: 'when', text: String(onboardingOption(view, 'when', a.when)) + (a.start ? ', starting ' + String(onboardingOption(view, 'start', a.start)).toLowerCase() : '') })
      if (a.doors && a.doors.length) rows.push({ id: 'doors', text: 'Doors open: ' + a.doors.map((id) => onboardingOption(view, 'doors', id)).join(', ') })
      return rows
    }
    shape.onboardingScreens = onboardingScreens
    shape.onboardingAt = onboardingAt
    shape.onboardingSummary = onboardingSummary
    shape.onboardingQuestion = onboardingQuestion


    /** One card's body, drawn from the table's copy and the person's answers. */
    function OnboardingCard({ view, screen, busy, reading, fileError, onSave, onSaveMany, onJump, onPickFile }) {
      const copy = screen.copy || {}
      const a = view.answers || {}
      const flow = view.flow || {}
      const q = (key) => onboardingQuestion(view, key) || {}
      const [text, setText] = React.useState({})
      const [open, setOpen] = React.useState(null)
      const value = (key) => (text[key] !== undefined ? text[key] : a[key] !== undefined ? a[key] : '')
      const set = (key, v) => setText((t) => ({ ...t, [key]: v }))
      const opt = (key) => (q(key).options || [])
      if (screen.kind === 'hello') {
        return h(React.Fragment, null,
          h('h1', null, copy.title || "Hi, I'm Hax."),
          h('p', { className: 'ob-lead' }, copy.lead),
          h('button', { type: 'button', className: 'ob-next', onClick: () => onJump(1) }, copy.cta || "Let's start"),
          h('button', { type: 'button', className: 'ob-link', onClick: () => onJump(onboardingScreens(view).findIndex((s) => s.id === 'done')) }, copy.cv_link || 'I have a CV'))
      }
      if (screen.kind === 'path') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-cards' }, (flow.paths || []).map((p) => h('button', {
            key: p.id, type: 'button', className: 'ob-pick' + (view.path === p.id ? ' on' : ''), disabled: busy,
            onClick: () => onSave('path', p.id),
          }, h('span', null, p.title), p.note ? h('small', null, p.note) : null))))
      }
      if (screen.kind === 'name') {
        return h(React.Fragment, null,
          h('h1', null, copy.title || q('name').question),
          h('input', { className: 'ob-input', placeholder: q('name').placeholder || 'First name', value: value('name'), autoFocus: true, onChange: (e) => set('name', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(value('name')).trim()) onSaveMany([['name', value('name')], ['email', value('email')]]) } }),
          h('input', { className: 'ob-input', placeholder: q('email').placeholder || 'Email', value: value('email'), onChange: (e) => set('email', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(value('name')).trim()) onSaveMany([['name', value('name')], ['email', value('email')]]) } }),
          copy.email_note ? h('p', { className: 'ob-why' }, copy.email_note) : null,
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('name')).trim(), onClick: () => onSaveMany([['name', value('name')], ['email', value('email')]]) }, 'Next'))
      }
      if (screen.kind === 'where') {
        const place = value('place')
        return h(React.Fragment, null,
          h('h1', null, (copy.title || 'Where are you') + (a.name ? ', ' + String(a.name).split(' ')[0] : '') + '?'),
          h('input', { className: 'ob-input', placeholder: q('place').placeholder || 'Town or postcode area', value: place, autoFocus: true, onChange: (e) => set('place', e.target.value), onKeyDown: (e) => { if (e.key === 'Enter' && String(place).trim()) onSaveMany([['place', place], ['travel', value('travel')]]) } }),
          h('p', { className: 'ob-q' }, copy.travel || q('travel').question),
          h('div', { className: 'ob-chips' }, opt('travel').map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-chip' + (value('travel') === o.id ? ' on' : ''), disabled: busy, onClick: () => set('travel', o.id),
          }, o.name))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(place).trim(), onClick: () => onSaveMany([['place', place], ['travel', value('travel') || '1-hour']]) }, 'Next'))
      }
      if (screen.kind === 'rtw') {
        return h(React.Fragment, null,
          h('h1', null, q('rtw').question),
          q('rtw').why ? h('p', { className: 'ob-why' }, q('rtw').why) : null,
          h('div', { className: 'ob-cards' }, opt('rtw').map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-pick' + (a.rtw === o.id ? ' on' : ''), disabled: busy,
            onClick: () => onSave('rtw', o.id),
          }, h('span', null, o.name), o.note ? h('small', null, o.note) : null))))
      }
      if (screen.kind === 'ask') {
        const qu = screen.q
        if (qu.kind === 'date') {
          return h(React.Fragment, null,
            h('p', { className: 'ob-kicker' }, screen.path.title),
            h('h1', null, qu.question),
            h('input', { className: 'ob-input', type: 'date', value: value(qu.key), autoFocus: true, onChange: (e) => set(qu.key, e.target.value) }),
            qu.optional_note ? h('p', { className: 'ob-why' }, qu.optional_note) : null,
            h('div', { className: 'ob-actions' },
              h('button', { type: 'button', className: 'ob-next', disabled: busy || !value(qu.key), onClick: () => onSave(qu.key, value(qu.key)) }, 'Next'),
              qu.optional ? h('button', { type: 'button', className: 'ob-link', disabled: busy, onClick: () => onJump(999) }, 'Skip') : null))
        }
        return h(React.Fragment, null,
          h('p', { className: 'ob-kicker' }, screen.path.title),
          h('h1', null, qu.question),
          h('div', { className: 'ob-chips' }, (qu.options || []).map((o) => h('button', {
            key: o.id, type: 'button', className: 'ob-chip' + (a[qu.key] === o.id ? ' on' : ''), disabled: busy, onClick: () => onSave(qu.key, o.id),
          }, o.name))))
      }
      if (screen.kind === 'done') {
        const has = a.cv || a.linkedin || a.last_role
        const showThree = open === 'none' || a.last_role
        return h(React.Fragment, null,
          showThree ? h('h1', null, copy.three_title || 'No problem. Three quick ones.') : h('h1', null, copy.title),
          !showThree && copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          !showThree ? h('div', { className: 'ob-cards' },
            h('label', { className: 'ob-upload' }, copy.upload || 'Upload my CV', h('input', { type: 'file', accept: '.pdf,.doc,.docx,.txt,.md,.rtf', disabled: busy, onChange: (e) => { const f = e.target.files && e.target.files[0]; if (f) onPickFile(f); e.target.value = '' } })),
            h('button', { type: 'button', className: 'ob-pick', disabled: busy, onClick: () => setOpen('linkedin') }, h('span', null, copy.linkedin || 'Use my LinkedIn'), h('small', null, copy.linkedin_note || 'Paste the link')),
            h('button', { type: 'button', className: 'ob-pick', disabled: busy, onClick: () => setOpen('none') }, h('span', null, copy.none || "I don't have one"), h('small', null, copy.none_note || 'Three quick questions instead'))) : null,
          open === 'linkedin' && !a.linkedin ? h(React.Fragment, null,
            h('input', { className: 'ob-input', placeholder: 'https://www.linkedin.com/in/...', value: value('linkedin'), autoFocus: true, onChange: (e) => set('linkedin', e.target.value) }),
            h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('linkedin')).trim(), onClick: () => onSave('linkedin', value('linkedin')) }, 'Next')) : null,
          showThree ? h(React.Fragment, null,
            h('input', { className: 'ob-input', placeholder: q('last_role').placeholder || 'Your last job, school or project', value: value('last_role'), autoFocus: true, onChange: (e) => set('last_role', e.target.value) }),
            h('input', { className: 'ob-input', placeholder: q('did_what').placeholder || 'What did you do there?', value: value('did_what'), onChange: (e) => set('did_what', e.target.value) }),
            h('input', { className: 'ob-input', placeholder: q('proud_of').question || 'Anything you are proud of?', value: value('proud_of'), onChange: (e) => set('proud_of', e.target.value) }),
            h('button', { type: 'button', className: 'ob-next', disabled: busy || !String(value('last_role')).trim(), onClick: () => onSaveMany([['last_role', value('last_role')], ['did_what', value('did_what')], ['proud_of', value('proud_of')]]) }, 'Next')) : null,
          has || reading || fileError ? h('div', { className: 'ob-files' },
            a.cv ? h('p', { className: 'ob-read' }, h('span', { className: 'tick' }, String.fromCharCode(10003)), (copy.read || 'Got it.'), ' ', a.cv) : null,
            reading ? h('p', { className: 'ob-read' }, copy.reading || 'Reading your CV...') : null,
            fileError ? h('p', { className: 'ob-error' }, fileError) : null) : null,
          a.cv && !showThree ? h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onJump(999) }, 'Next') : null)
      }
      if (screen.kind === 'want') {
        // Plan 016 section 1: the path's own lines come preselected, and "Help me decide" puts them back.
        const chosenPath = (flow.paths || []).find((p) => p.id === view.path) || {}
        const picked = text.want !== undefined ? text.want : a.want || chosenPath.first || []
        const toggle = (id) => set('want', picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          h('div', { className: 'ob-chips' }, (flow.lines || []).map((l) => h('button', {
            key: l.id, type: 'button', className: 'ob-chip' + (picked.includes(l.id) ? ' on' : ''), title: l.note, disabled: busy, onClick: () => toggle(l.id),
          }, l.name))),
          h('div', { className: 'ob-actions' },
            h('button', { type: 'button', className: 'ob-chip ghost', disabled: busy, onClick: () => set('want', chosenPath.first || []) }, copy.help || 'Help me decide')),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !picked.length, onClick: () => onSave('want', picked) }, 'Next'))
      }
      if (screen.kind === 'when') {
        const when = text.when !== undefined ? text.when : a.when
        const start = text.start !== undefined ? text.start : a.start
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-chips' }, opt('when').map((o) => h('button', { key: o.id, type: 'button', className: 'ob-chip' + (when === o.id ? ' on' : ''), disabled: busy, onClick: () => set('when', o.id) }, o.name))),
          h('p', { className: 'ob-q' }, copy.start || q('start').question),
          h('div', { className: 'ob-chips' }, opt('start').map((o) => h('button', { key: o.id, type: 'button', className: 'ob-chip' + (start === o.id ? ' on' : ''), disabled: busy, onClick: () => set('start', o.id) }, o.name))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy || !when, onClick: () => onSaveMany([['when', when], ['start', start]]) }, 'Next'))
      }
      if (screen.kind === 'doors') {
        const picked = text.doors !== undefined ? text.doors : a.doors || []
        const toggle = (id) => set('doors', picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
        const callToAction = picked.length || String(value('never')).trim() ? 'Next' : 'Skip'
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          copy.why ? h('p', { className: 'ob-why' }, copy.why) : null,
          h('div', { className: 'ob-chips' }, (flow.doors || []).map((d) => h('button', { key: d.id, type: 'button', className: 'ob-chip' + (picked.includes(d.id) ? ' on' : ''), disabled: busy, onClick: () => toggle(d.id) }, d.name))),
          h('p', { className: 'ob-q' }, copy.never),
          h('input', { className: 'ob-input', placeholder: 'For example night shifts, or sales', value: value('never'), onChange: (e) => set('never', e.target.value) }),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSaveMany([['doors', picked], ['never', value('never')]]) }, callToAction))
      }
      if (screen.kind === 'understood') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('div', { className: 'ob-rows' }, onboardingSummary(view).map((r) => h('div', { key: r.id, className: 'ob-row' },
            h('span', { className: 'tick' }, String.fromCharCode(10003)),
            h('span', { className: 'grow' }, r.text),
            h('button', { type: 'button', className: 'ob-link', disabled: busy, onClick: () => onJump(onboardingScreens(view).findIndex((s) => s.id === r.id), -1) }, 'Edit')))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSave('understood', true) }, copy.cta || "That's right"))
      }
      if (screen.kind === 'may') {
        return h(React.Fragment, null,
          h('h1', null, copy.title),
          h('p', { className: 'ob-lead' }, copy.lead),
          h('div', { className: 'ob-rows' }, (copy.rows || []).map((t) => h('div', { key: t, className: 'ob-row' },
            h('span', { className: 'grow' }, t), h('span', { className: 'note' }, copy.note || 'Ask me first')))),
          h('button', { type: 'button', className: 'ob-next', disabled: busy, onClick: () => onSave('may', true) }, copy.cta || 'Next'))
      }
      if (screen.kind === 'deck') {
        return h(React.Fragment, null,
          h('h1', null, copy.done || "That's me set up."),
          h('p', { className: 'ob-lead' }, copy.done_lead),
          h('button', { type: 'button', className: 'ob-next', onClick: () => onJump(-1) }, 'Go to Today'))
      }
      return null
    }


    // Plan 016 S2: the page. Every answer is one op, then the view is re-read; a reload lands on the same card.
    function OnboardingPage({ useCampaign, reload, select, hooks }) {
      const data = useCampaign ? useCampaign((s) => s) : campaign.getSnapshot()
      const motionPref = hooks && hooks.motion ? hooks.motion((m) => m) : 'Full'
      const { motion, AnimatePresence } = motionLib()
      const view = data && data.onboarding
      const screens = React.useMemo(() => onboardingScreens(view), [view && view.path, view && view.next, view && view.flow, view && view.answers])
      const [idx, setIdx] = React.useState(null)
      const [dir, setDir] = React.useState(1)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState(null)
      const [reading, setReading] = React.useState(false)
      const [fileError, setFileError] = React.useState(null)
      React.useEffect(() => { if (idx === null && screens.length) setIdx(onboardingAt(view)) }, [screens.length, view && view.next])
      const at = Math.min(idx === null ? 0 : idx, Math.max(0, screens.length - 1))
      const screen = screens[at]
      const reloadNow = async () => { try { if (reload) await reload() } catch {} }
      const advance = () => { setDir(1); setIdx((i) => Math.min(screens.length - 1, (i === null ? at : i) + 1)) }
      const post = async (key, value) => {
        setBusy(true); setError(null)
        try {
          await callOp(key === 'path' ? { op: 'onboard_path', path: value } : { op: 'onboard_answer', key, value })
          return true
        } catch (e) { setError(String(e && e.message ? e.message : e)); return false } finally { setBusy(false) }
      }
      const onSave = async (key, value) => { if (await post(key, value)) { advance(); await reloadNow() } }
      const onSaveMany = async (pairs) => {
        for (const pair of pairs) { if (pair[1] === undefined || pair[1] === null || pair[1] === '') continue; if (!(await post(pair[0], pair[1]))) return }
        advance(); await reloadNow()
      }
      const onJump = (to, forward = true) => {
        if (to === 999) { advance(); return }
        if (to < 0) { if (select) select(null); return }
        if (to < 0 || to >= screens.length) return
        setDir(forward ? 1 : -1); setIdx(to)
      }
      const go = (d) => { setDir(d > 0 ? 1 : -1); setIdx(Math.max(0, Math.min(screens.length - 1, at + d))) }
      const onPickFile = (file) => {
        setFileError(null); setReading(true)
        const reader = new FileReader()
        reader.onerror = () => { setReading(false); setFileError('That file could not be read.') }
        reader.onload = async () => {
          try {
            const base64 = String(reader.result).split(',')[1] || ''
            const res = await fetch('/haxjobs/document', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, base64 }) })
            const out = await res.json().catch(() => ({}))
            if (!res.ok || !out.ok) throw new Error(out.error || 'The file was not kept (' + res.status + ')')
            const stored = out.document && out.document.stored ? out.document.stored : file.name
            if (await post('cv', stored)) { advance(); await reloadNow() }
          } catch (e) { setFileError(String(e && e.message ? e.message : e)) } finally { setReading(false) }
        }
        reader.readAsDataURL(file)
      }
      if (!view || !screens.length) {
        return h(MotionRoot, { pref: motionPref },
          h('div', { className: 'hx-theme ob-flow', 'data-page': 'onboarding' },
            h(HxStyleTag), h('style', null, ONBOARD_CSS),
            h('div', { className: 'ob-stage' },
              h('div', { className: 'ob-mark' }, h(HaxMark, { size: 52, state: 'working' })),
              h('p', { className: 'ob-lead' }, data && data.loading ? 'Getting your setup ready...' : 'Hax has no setup to read for this person yet.'))))
      }
      const pct = screens.length > 1 ? Math.round((at / (screens.length - 1)) * 100) : 0
      const markState = busy || reading ? 'working' : screen.id === 'deck' ? 'needs' : 'idle'
      return h(MotionRoot, { pref: motionPref },
        h('div', { className: 'hx-theme ob-flow', 'data-page': 'onboarding' },
          h(HxStyleTag), h('style', null, ONBOARD_CSS),
          h('div', { className: 'ob-bar' }, h(motion.span, { initial: { width: 0 }, animate: { width: pct + '%' }, transition: MOTION.fast })),
          h('header', { className: 'ob-top' },
            at > 0 && screen.id !== 'deck'
              ? h('button', { type: 'button', className: 'ob-icon', onClick: () => go(-1), 'aria-label': 'Back' }, String.fromCharCode(8592))
              : h('span', { className: 'ob-spacer' }),
            h('button', { type: 'button', className: 'ob-skip', onClick: () => { if (select) select(null) } }, 'Finish later')),
          h('div', { className: 'ob-stage' },
            h('div', { className: 'ob-mark' }, h(HaxMark, { size: screen.id === 'hello' ? 72 : 44, state: markState })),
            h(AnimatePresence, { mode: 'wait', custom: dir },
              h(motion.div, {
                key: screen.id, className: 'ob-card', custom: dir,
                initial: { opacity: 0, x: 40 * dir }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -40 * dir }, transition: MOTION.enter,
              },
                error ? h('p', { className: 'ob-error', role: 'alert' }, error) : null,
                h(OnboardingCard, { view, screen, busy, reading, fileError, onSave, onSaveMany, onJump, onPickFile }))))))
    }
