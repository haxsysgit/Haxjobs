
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
            locale: NS,
            // The only occupant of the frame's sidebar seat (DSH's sidebar is not in the bundle, Plan 018), so no priority.
            children: {
              'sidebar.settings': { kind: 'single', scope: 'root' },
            },
            inject: () => ({ select, toChat, toggle: () => ctx.layout.toggleSidebar(), newTask, openChat, openHome, newHome, hooks: { campaign, system, theme: themeStore, motion: motionStore, skin: skinStore } }),
          }, Rail)))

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
                Promise.resolve(sessionService?.using?.(id, { source: 'haxjobsHome' }, (ref) => ref.binding.session.rename('Today')))
                  .catch((error) => console.warn('haxjobs-shell: could not name the home chat', error))
              }
              const stop = sessionList?.subscribe?.(nameHome)
              nameHome()
              return () => { stop?.(); sessionService = null; sessionList = null }
            })
          }
          const retain = (id) => {
            if (!sessionService) throw new Error('haxjobs-shell: the session service is not ready')
            return sessionService.retain(id, { source: 'haxjobsLane' })
          }
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('running'), locale: NS,
            children: { 'haxjobs.lane': { kind: 'single', scope: 'session' } },
            inject: () => ({ retain, openChat, select, hooks: { campaign, theme: themeStore } }),
          }, WatchPage)))
          ctx.effect(() => ctx.slots.inject('haxjobs.lane', () => ctx.slots.register({
            name: 'haxjobs.lane', locale: NS,
            inject: () => ({ propose, hooks: { proposals } }),
          }, WatchTask)))

          // Plan 018 slice 4: the composer bar lives in HaxJobs' own conversation plugin (haxjobs-conversation). With no
          // chat open, its first message comes here as one haxjobs:start-chat event; the app starts the home chat
          // through /haxjobs/answer (its workspace, its permission, the model) and opens it.
          ctx.effect(() => listenStartChat())

          // 017j: the conversation is the app's own. Styles once, the window's icon, then the seats.
          ensureConversationStyle()
          setFavicon()
          // B5: the live strip in the composer dock, and the checklist where the todo_write call is (inside the turn's
          // process group, so a reader who opens it sees the steps next to the work).
          ctx.effect(() => ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
            name: 'conversation.composer.dock', id: 'haxjobs-task', order: 20, locale: NS,
          }, TaskDock)))
          ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
            name: 'tool.call.toolview', key: 'todo_write', locale: NS,
          }, TodoToolRow)))
          // S3: every hj tool in a chat reads as one line in the person's words (DSH keeps the call tree and Inspect).
          for (const tool of Object.keys(HJ_WORDS)) {
            ctx.effect(() => ctx.slots.inject('tool.call.toolview', () => ctx.slots.register({
              name: 'tool.call.toolview', key: `mcp__hj__${tool}`, locale: NS,
              inject: () => ({ hooks: { theme: themeStore } }),
            }, HjToolRow)))
          }
          // B5: Hax's to-do list as a live checklist under the turn it belongs to, and folding when it ends.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxjobs-task', order: 40, locale: NS,
          }, TaskChecklist)))
          // S4: the receipt under each turn that changed the search.
          ctx.effect(() => ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({
            name: 'conversation.chat.turnTail', id: 'haxjobs-receipt', order: 50, locale: NS,
            inject: () => ({ hooks: { theme: themeStore } }),
          }, Receipt)))
          // B2: live objects in Hax's reply, one loop over the view table. A layer that draws its own node replaces
          // the code block for its language; one that parses nothing (or throws) returns the code block unchanged.
          for (const lang of Object.keys(VIEW_TABLE)) {
            ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
              name: 'conversation.chat.markdown.fence', id: `haxjobs-view-${lang}`, key: lang, locale: NS,
              inject: (sessionId) => ({ sessionId, hooks: { theme: themeStore, campaign, motion: motionStore, views: viewChoices } }),
            }, ViewLayer)))
          }
          // S2: Hax in the empty chat. The fork's hero draws this seat as its whole headline (Plan 018 slice 4).
          ctx.effect(() => ctx.slots.inject('conversation.hero.brand.mark', () => ctx.slots.register({
            name: 'conversation.hero.brand.mark', locale: NS,
            inject: () => ({ hooks: { campaign } }),
          }, HeroMark)))

          // 017g S2: the canvas, a tab type of DSH's right panel; Files, Browser and the rest stay beside it.
          if (typeof ctx.inject === 'function') {
            ctx.inject(['sidebarRightTabs'], (c4) => c4.sidebarRightTabs?.register?.({ id: CANVAS, kind: CANVAS, multiple: false, title: () => 'Papers' }))
            ctx.inject(['sidebarRight'], (c5) => { rightPanel = c5.sidebarRight ?? null; return () => { rightPanel = null } })
          }
          ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
            name: 'sidebar.right.pane.tab', key: CANVAS, locale: NS,
            inject: () => ({ step: stepCanvas, returnFocus, hooks: { canvas } }),
          }, Canvas)))

          // Plan 029 C1: Roles and People from the new sidebar (their pages fill in C2).
          for (const [id, View] of [['roles', RolesPage], ['people', PeoplePage]]) {
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(id), locale: NS,
              inject: () => ({ select, hooks: { campaign, theme: themeStore } }),
            }, View)))
          }
          // Plan 016 S2: setup and onboarding, a page of its own while onboarding.json is not done. It is the first thing
          // a new person sees, and the only thing they need: each answer is an op, and the page re-reads the same view.
          ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
            name: 'main', key: KEY('onboarding'), locale: NS,
            inject: () => ({ select, reload: refresh, openChat, openHome, hooks: { campaign, theme: themeStore, motion: motionStore } }),
          }, OnboardingPage)))
          // 017i: the four places the rail opens. Today, Your search, You, Plan.
          for (const [id, ViewPage] of [['today', TodayPage], ['search', SearchView], ['you', YouProfilePage], ['plan', PlanView]]) {
            ctx.effect(() => ctx.slots.inject('main', () => ctx.slots.register({
              name: 'main', key: KEY(id), locale: NS,
              // 017k: Today shows a running operation's steps in a session-scoped seat of its own.
              ...(id === 'today' ? { children: { 'haxjobs.oplane': { kind: 'single', scope: 'session' } } } : {}),
              inject: () => ({ select, reload: refresh, openChat, ...(id === 'today' ? { retain } : {}), hooks: { campaign, theme: themeStore, motion: motionStore, skin: skinStore } }),
            }, ViewPage)))
          }
          ctx.effect(() => ctx.slots.inject('haxjobs.oplane', () => ctx.slots.register({ name: 'haxjobs.oplane', locale: NS }, OpSteps)))

          // The app's workspace (the campaign folder; the sandbox copy in HaxjobsDev), so a chat started here runs in it. Added once, after the
          // workspace list has loaded (an empty list may only mean not loaded yet; after 3 s it is taken as empty).
          const workspacePath = config().workspace
          if (workspacePath && typeof ctx.inject === 'function') {
            ctx.inject(['workspaces'], (c2) => {
              workspaceService = c2.workspaces
              let done = false
              const ensure = (force = false) => {
                if (done) return
                const items = c2.workspaces.list.getSnapshot()?.items ?? []
                if (appWorkspace(items, workspacePath)) { done = true; return }
                if (!items.length && !force) return
                done = true
                Promise.resolve(c2.workspaces.create({ path: workspacePath })).catch((error) => {
                  console.warn('haxjobs-shell: could not add the workspace', error)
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

          // Plan 016: a person whose setup is not done opens on the setup page, not in a chat. The read is what decides,
          // so it comes before either; everything else opens the day's chat as before (Plan 029 C1).
          const start = async () => {
            try { await refresh() } catch {}
            const view = campaign.getSnapshot()?.onboarding
            if (view && view.state && view.state !== 'done') {
              try { ctx.layout.selectPanel(KEY('onboarding')) } catch (error) { console.warn('haxjobs-shell: could not open setup', error) }
              return
            }
            open()
          }
          // Plan 029 C1: open the day's chat at start (the old Today page is gone, and the home chat with it).
          let tries = 100
          const open = () => {
            let ok = false
            try { ok = openHome() } catch (error) { console.warn('haxjobs-shell: could not open the home chat', error) }
            if (ok) { setTimeout(() => { try { ctx.layout.selectPanel(null) } catch {} }, 60); return }
            if (--tries > 0) setTimeout(open, 100)
            else {
              const missing = { navigation: !navigation, workspace: !appWorkspaceId(), sessions: !sessionList,
                sessionsPhase: sessionList?.getSnapshot()?.phase, workspacesPhase: workspaceService?.list?.getSnapshot()?.phase }
              console.warn('haxjobs-shell: the home chat was not ready; showing the chat ' + JSON.stringify(missing))
              try { ctx.layout.selectPanel(null) } catch {}
            }
          }
          setTimeout(start, 0)
        } catch (error) {
          console.error('haxjobs-shell: apply failed', error)
          throw error
        }
      },
    }
