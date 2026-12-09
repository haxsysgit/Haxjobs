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

