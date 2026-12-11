    // Plan 029 C1: the window is a sidebar of places and conversations, shaped like Claude's. It holds no roles and
    // no lines of work (owner, 11 December). The frame's sidebar seat; folded to a narrow rail, it keeps the icons.

    const PINS_KEY = 'haxjobs.pins.v1'

    /** The pinned session ids this browser keeps, newest first, at most twelve. */
    function loadPins() {
      try { const v = JSON.parse(globalThis.localStorage?.getItem(PINS_KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, 12) : [] } catch { return [] }
    }
    function savePins(next) {
      try { globalThis.localStorage?.setItem(PINS_KEY, JSON.stringify(next)) } catch {}
    }
    /** Pinning adds or removes one session id; the newest pin is first. */
    function togglePinList(pins, id) {
      return pins.includes(id) ? pins.filter((x) => x !== id) : [id, ...pins].slice(0, 12)
    }
    /** The sidebar's two groups: the pinned chats in pin order, then the rest newest first. */
    function sidebarChats(rows, pins = [], limit = 12) {
      const by = new Map((rows ?? []).map((r) => [r.id, r]))
      const pinned = (pins ?? []).map((id) => by.get(id)).filter(Boolean)
      const recents = (rows ?? []).filter((r) => !pins.includes(r.id)).slice(0, limit)
      return { pinned, recents }
    }
    shape.sidebarChats = sidebarChats
    shape.togglePin = togglePinList

    /** A page the window names before its slice fills it. */
    function Coming({ title, line }) {
      return h('div', { className: 'hx-theme hx-page', 'data-page': title },
        h(HxStyleTag),
        h('div', { className: 'hx-head' }, h('h1', { className: 'hx-title' }, title)),
        h('p', { className: 'hx-sub' }, line))
    }
    function RolesPage() { return h(Coming, { title: 'Roles', line: 'The roles you can act on, by the kind of work.' }) }
    function PeoplePage() { return h(Coming, { title: 'People', line: 'The people worth knowing at the companies you applied to.' }) }

    /** The rail (the frame's `sidebar` seat): places and conversations, and the person at the foot. */
    function Rail({ collapsed, drawer, useCampaign, useTheme, useMotion, useSkin, usePanelInfo, useSessions, useSessionStatus, useWorkspaces, renderSlot, select, toggle, openChat, openHome, newHome }) {
      const data = useCampaign((s) => s)
      const theme = useTheme ? useTheme((t) => t) : 'dark'
      const motionPref = useMotion ? useMotion((m) => m) : 'Full'
      const skin = useSkin ? useSkin((k) => k) : 'hax'
      const { motion } = motionLib()
      const list = useSessions ? useSessions((s) => s) : null
      const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
      const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
      const active = usePanelInfo ? usePanelInfo((info) => info.activePanelId) : null
      const [pins, setPins] = React.useState(loadPins)
      const [menu, setMenu] = React.useState(false)
      const rows = chatRows({ list, workspaces, statuses, workspace: config().workspace })
      const { pinned, recents } = sidebarChats(rows, pins)
      const open = openCount(data.today)
      const running = rows.some((r) => r.state === 'running' || r.state === 'waiting')
      const mark = open > 0 ? 'needs' : running ? 'working' : 'idle'
      const me = String(data?.brief?.person?.full_name ?? '').trim().split(/\s+/)[0] || 'You'
      const at = (key) => active === key
      const go = (key) => { select(key); if (drawer) toggle() }
      const talk = () => { openHome(); select(null); if (drawer) toggle() }
      const ask = () => { newHome(); select(null); if (drawer) toggle() }
      const person = () => go(KEY('you'))
      const pin = (id) => { const next = togglePinList(pins, id); setPins(next); savePins(next) }
      const stateDot = (r) => r.state === 'running' || r.state === 'waiting' ? h('span', { className: 'hx-side-state', 'aria-hidden': 'true' }) : null
      const chatRow = (r) => h('div', { className: `hx-side-chat${r.current ? ' is-current' : ''}${r.state === 'running' || r.state === 'waiting' ? ' is-live' : ''}`, key: r.id },
        h('button', { type: 'button', className: 'hx-side-chat-main', onClick: () => { openChat(r.id); select(null); if (drawer) toggle() } },
          stateDot(r), h('span', { className: 'ellipsis' }, r.title)),
        h('button', { type: 'button', className: 'hx-side-pin', title: pins.includes(r.id) ? 'Unpin' : 'Pin', 'aria-label': pins.includes(r.id) ? `Unpin ${r.title}` : `Pin ${r.title}`, 'aria-pressed': pins.includes(r.id), onClick: () => pin(r.id) }, 'Pin'))
      const wordmark = h('span', { className: 'hx-side-word' }, 'Hax', h('b', null, 'Jobs'))
      const brand = h('div', { className: 'hx-side-brand' },
        h(HaxMark, { size: 24, state: mark }),
        wordmark,
        h('button', { type: 'button', className: 'hx-side-fold', 'aria-label': 'Hide the sidebar', title: 'Hide the sidebar', onClick: toggle }, '‹'))

      if (collapsed && !drawer) {
        return h(MotionRoot, { pref: motionPref },
          h('nav', { className: 'hx-theme hx-side is-rail', 'data-theme': theme, 'data-skin': skin, 'aria-label': 'Places' },
            h(HxStyleTag),
            h(motion.button, { type: 'button', className: 'hx-side-rail-brand', 'aria-label': 'Show the sidebar', onClick: toggle, initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: MOTION.enter }, h(HaxMark, { size: 24, state: mark })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Ask Hax', 'aria-label': 'Ask Hax', onClick: ask }, h(Icon, { name: 'plus' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Today', 'aria-label': `Today${open ? `, ${open} need you` : ''}`, onClick: talk }, h(Icon, { name: 'today' }), open ? h('span', { className: 'hx-side-badge' }, String(open)) : null),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'Roles', 'aria-label': 'Roles', onClick: () => go(KEY('roles')) }, h(Icon, { name: 'doc' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn', title: 'People', 'aria-label': 'People', onClick: () => go(KEY('people')) }, h(Icon, { name: 'you' })),
            h('button', { type: 'button', className: 'hx-side-rail-btn hx-side-rail-me', title: 'You', 'aria-label': 'You', onClick: person }, h('span', { className: 'hx-side-avatar' }, me.slice(0, 1).toUpperCase()))))
      }

      return h(MotionRoot, { pref: motionPref },
        h('nav', { className: 'hx-theme hx-side', 'data-theme': theme, 'data-skin': skin, 'aria-label': 'Places and conversations' },
          h(HxStyleTag),
          h(motion.div, { initial: { opacity: 0, y: MOTION.rise }, animate: { opacity: 1, y: 0 }, transition: MOTION.enter }, brand),
          h('div', { className: 'hx-side-places' },
            h('button', { type: 'button', className: 'hx-side-item hx-side-ask', onClick: ask }, h(Icon, { name: 'plus' }), h('span', null, 'Ask Hax')),
            h('button', { type: 'button', className: `hx-side-item${at(null) ? ' is-on' : ''}`, 'aria-current': at(null) ? 'page' : undefined, onClick: talk },
              h(Icon, { name: 'today' }), h('span', null, 'Today'), open ? h('span', { className: 'hx-side-badge', 'aria-label': `${open} need you` }, String(open)) : null),
            h('button', { type: 'button', className: `hx-side-item${at(KEY('roles')) ? ' is-on' : ''}`, 'aria-current': at(KEY('roles')) ? 'page' : undefined, onClick: () => go(KEY('roles')) }, h(Icon, { name: 'doc' }), h('span', null, 'Roles')),
            h('button', { type: 'button', className: `hx-side-item${at(KEY('people')) ? ' is-on' : ''}`, 'aria-current': at(KEY('people')) ? 'page' : undefined, onClick: () => go(KEY('people')) }, h(Icon, { name: 'you' }), h('span', null, 'People'))),
          h('div', { className: 'hx-side-scroll' },
            pinned.length ? h('div', { key: 'pinned', className: 'hx-side-group' },
              h('div', { className: 'hx-side-label' }, 'Pinned'),
              pinned.map(chatRow)) : null,
            h('div', { key: 'recents', className: 'hx-side-group' },
              h('div', { className: 'hx-side-label' }, 'Recents'),
              recents.length ? recents.map(chatRow) : h('p', { className: 'hx-side-empty' }, 'No conversations yet.'))),
          h('div', { className: 'hx-side-foot' },
            menu ? h('div', { className: 'hx-side-menu', role: 'menu' },
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMenu(false); person() } }, 'You'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMenu(false); go(KEY('you')) } }, 'Appearance'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setTheme(theme === 'dark' ? 'light' : 'dark'); setMenu(false) } }, theme === 'dark' ? 'Light' : 'Dark'),
              h('button', { type: 'button', role: 'menuitem', onClick: () => { setMotion(motionPref === 'Full' ? 'Off' : 'Full'); setMenu(false) } }, motionPref === 'Full' ? 'Motion: full' : 'Motion: off'),
              renderSlot ? h('div', { className: 'hx-side-menu-settings' }, renderSlot('sidebar.settings', {})) : null) : null,
            h('button', { type: 'button', className: 'hx-side-me', 'aria-expanded': menu, onClick: () => setMenu(!menu) },
              h('span', { className: 'hx-side-avatar' }, me.slice(0, 1).toUpperCase()),
              h('span', { className: 'grow' }, me),
              h('span', { className: 'hx-side-me-more', 'aria-hidden': 'true' }, '⋯')))))
    }
