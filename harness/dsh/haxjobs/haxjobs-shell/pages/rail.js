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
