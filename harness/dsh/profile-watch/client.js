// profile-watch, Client half: a status pill in the conversation header, and a menu that opens
// from it.
//
// The Host half reconciles on every save and publishes one small state document. This half polls it
// and shows a pill in the header's own utilities seat, the list beside the session title in the same
// header block as the Chat and Trajectory tabs: the harness's pill shape (24px, radius 999, layer-2
// fill) with a status dot and a short label. The pill opens a menu below it with the actions:
// reload the window, restart the app, leave it. Nothing is drawn while nothing pends.
//
// The look is not invented: the pill, the dot and the menu surface copy the values the shipped
// client packages use (`Pill.module.css`, `StateDot.module.css`, `MenuSurface.module.css`,
// `Menu.module.css`, `ui-sidebar`'s footer), so it reads as part of the UI. The menu closes on a
// click anywhere outside it and on Escape, like every other menu here.
//
// One registration, one component: it polls the Host, owns the state, measures the pill and renders
// both parts. Restarting the app is never automatic, and the automatic reload is off unless the
// owner ticks it: the pill is meant to be read, not to take the window away.
window.__ModuleLoader__.load({
  id: '@local/dsh-profile-watch',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'profile-watch'
    const STATE_URL = '/profile-watch/state'
    const CONSUMED_URL = '/profile-watch/consumed'
    const RESTART_URL = '/api/desktop/restart'
    const CLIENT_URL = '/profile-watch/client'
    const POLL_MS = 1500

    const EN = {
      'pill.reload': 'Reload',
      'pill.restart': 'Restart',
      'pill.session': 'New session',
      'pill.error': 'Not applied',
      'pill.idle': 'Watching for changes',
      'panel.reload.title': 'Reload to see it',
      'panel.restart.title': 'Restart to load it',
      'panel.session.title': 'Start a new session',
      'panel.error.title': 'The change was not applied',
      'action.reload': 'Reload now',
      'action.restart': 'Restart DSH',
      'action.dismiss': 'Dismiss',
      'file.unknown': 'the profile',
    }

    // Values taken from the shipped client packages: the pill from `Pill.module.css`, the collapsed
    // rail control from `ui-sidebar`'s `.iconButton`, the dot from `StateDot.module.css` (a 10px slot
    // painting a 6px currentColor core), the menu card from `MenuSurface.module.css` plus
    // `Menu.module.css` (fill, backdrop filter, radius-lg, prominent elevation, 4px inset).
    const CSS = [
      '.pw-anchor{position:relative;display:inline-flex;align-items:center;flex:none;min-width:0}',
      '.pw-pill{display:inline-flex;align-items:center;gap:6px;height:24px;padding:0 9px;border:0;border-radius:999px;corner-shape:round;font-size:12px;line-height:18px;color:var(--dsw-alias-label-primary);background:color-mix(in srgb, var(--pw-tone) 14%, var(--dsw-alias-bg-layer-2));box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--pw-tone) 30%, transparent);cursor:pointer;font-family:inherit;max-width:100%;min-width:0}',
      '.pw-pill:hover{background:color-mix(in srgb, var(--pw-tone) 22%, var(--dsw-alias-bg-layer-2))}',
      '.pw-pill:focus-visible{outline:1px solid var(--pw-tone);outline-offset:1px}',
      '.pw-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.pw-dot{position:relative;display:inline-block;flex:none;width:10px;height:10px}',
      ".pw-dot::after{content:'';position:absolute;inset:20%;border-radius:50%;corner-shape:round;background:currentColor}",
      '.pw-menu{position:absolute;top:calc(100% + 6px);right:0;box-sizing:border-box;width:320px;max-width:min(320px, calc(100vw - 32px));padding:4px;display:flex;flex-direction:column;border:0;border-radius:var(--dsw-radius-lg);background:var(--dsw-menu-surface-fill);backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);font-size:12px;z-index:1100;animation:pw-in 140ms ease-out}',
      '@keyframes pw-in{from{opacity:0;transform:translateY(2px)}to{opacity:1;transform:none}}',
      '.pw-head{display:flex;align-items:center;gap:6px;padding:6px 8px 4px}',
      '.pw-title{font-weight:600;font-size:12px;flex:1;min-width:0}',
      '.pw-meta{padding:0 8px 8px;font-size:11px;line-height:15px;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.pw-actions{display:flex;flex-direction:column;padding:2px 4px 4px}',
      '.pw-item{display:flex;align-items:center;gap:8px;width:100%;box-sizing:border-box;border:0;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;padding:6px 8px;cursor:pointer;text-align:left;font-family:inherit}',
      '.pw-item:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.pw-item:focus-visible{outline:1px solid var(--dsw-alias-brand-primary);outline-offset:-1px}',
      '.pw-item[data-quiet=true]{color:var(--dsw-alias-label-secondary)}',
      '.pw-sep{height:.5px;background:var(--dsw-alias-border-l1);margin:4px 8px}',
      '@media (prefers-reduced-motion: reduce){.pw-menu{animation:none}}',
    ].join('')

    /** Kinds worth a pill; idle is quiet and applied says nothing. */
    const VISIBLE = new Set(['reload', 'restart', 'session', 'error'])

    /** Dot colour from the theme's state steps, plus the brand accent for information. */
    const TONE = {
      reload: 'var(--dsw-alias-state-warn-primary)',
      session: 'var(--dsw-alias-brand-primary)',
      restart: 'var(--dsw-alias-state-error-primary)',
      error: 'var(--dsw-alias-state-error-primary)',
      idle: 'var(--dsw-alias-state-success-primary)',
    }

    /**
     * Tell the Host what this half did, so a failure is visible in its log instead of only in a
     * browser console nobody is reading. Never throws, never blocks.
     * @param event - `loaded`, `registered`, `shown`, `hidden`, `panel` or `error`.
     * @param extra - extra JSON fields, such as the kind.
     */
    function report(event, extra) {
      if (typeof fetch !== 'function') return
      try {
        fetch(CLIENT_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ event, at: new Date().toISOString(), ...extra }),
        }).catch(() => {})
      } catch {
        // A failure to report is not worth a failure to start.
      }
    }

    /**
     * Trim a path for display: the file name plus its parent folder.
     * @param file - absolute path, possibly ''.
     * @returns the short label.
     */
    function shortFile(file) {
      if (typeof file !== 'string' || file === '') return ''
      return file.split(/[\\/]/).filter(Boolean).slice(-2).join('/')
    }

    /**
     * The hour and minute of an ISO timestamp, in the reader's own time.
     * @param at - ISO timestamp, possibly absent.
     * @returns `HH:MM`, or '' when there is nothing to show.
     */
    function clock(at) {
      const date = new Date(String(at ?? ''))
      if (Number.isNaN(date.getTime())) return ''
      // Built by hand: toLocaleTimeString adds AM and PM in some locales, and the card wants 14:35.
      const hours = String(date.getHours()).padStart(2, '0')
      const minutes = String(date.getMinutes()).padStart(2, '0')
      return `${hours}:${minutes}`
    }

    /**
     * Whether a state is worth a pill.
     * @param state - the Host state document, or null.
     * @returns whether something is pending.
     */
    function isPending(state) {
      return state !== null && state !== undefined && VISIBLE.has(state.kind)
    }

    /**
     * The words and tone for one state. Pure, so the tests can check every kind without a browser.
     * @param state - the Host state document.
     * @param t - locale lookup.
     * @returns the pill label, the panel title and body, the reason line, the dot colour and file.
     */
    function describe(state, t) {
      if (!isPending(state)) {
        return { kind: 'idle', pill: t('pill.idle'), title: '', body: '', reason: '', tone: TONE.idle, file: '' }
      }
      const kind = state.kind
      const file = shortFile(state.file) || t('file.unknown')
      const detail = String(state.detail ?? '').trim()
      // One grey line: the file, then either what went wrong (an error) or when it was noticed.
      const meta = kind === 'error' && detail !== '' ? `${file} · ${detail}` : `${file} · ${clock(state.at)}`
      return {
        kind,
        pill: t(`pill.${kind}`),
        title: t(`panel.${kind}.title`),
        meta,
        tone: TONE[kind],
      }
    }

    /**
     * The pill: the harness's pill shape with a dot and a short label, hidden while nothing pends.
     * @param state - the Host state document.
     * @param options - `t`, the pill ref and the open handler.
     * @returns the button element, or null.
     */
    function pillView(state, options) {
      const { t, buttonRef, onOpen } = options
      // Nothing at all while nothing pends: the header stays exactly as it is today.
      if (!isPending(state)) return null
      const words = describe(state, t)
      return h('button', {
        ref: buttonRef,
        className: 'pw-pill',
        type: 'button',
        title: words.pill,
        'aria-label': words.pill,
        'data-profile-watch-pill': words.kind,
        style: { '--pw-tone': words.tone },
        onClick: onOpen,
      },
      h('span', { className: 'pw-dot', style: { color: words.tone }, 'aria-hidden': 'true' }),
      h('span', { className: 'pw-label' }, words.pill))
    }

    /**
     * The menu, as a pure element tree, so its rows can be tested without React.
     * @param state - the Host state document.
     * @param options - `t`, whether it is open, and the handlers.
     * @returns the menu, or null.
     */
    function panelView(state, options) {
      const { t, open, menuRef, onReload, onRestart, onDismiss } = options
      if (!open || !isPending(state)) return null
      const words = describe(state, t)
      return h('div', {
        ref: menuRef,
        className: 'pw-menu',
        role: 'dialog',
        'aria-label': words.title,
        'data-profile-watch-menu': words.kind,
      },
      h('div', { className: 'pw-head' },
        h('span', { className: 'pw-dot', style: { color: words.tone }, 'aria-hidden': 'true' }),
        h('span', { className: 'pw-title' }, words.title)),
      h('div', { className: 'pw-meta', title: state.file }, words.meta),
      h('div', { className: 'pw-sep' }),
      h('div', { className: 'pw-actions' },
        words.kind === 'reload' ? h('button', { className: 'pw-item', type: 'button', onClick: onReload }, t('action.reload')) : null,
        words.kind === 'reload' || words.kind === 'restart'
          ? h('button', { className: 'pw-item', type: 'button', onClick: onRestart }, t('action.restart'))
          : null,
        h('button', { className: 'pw-item', type: 'button', 'data-quiet': 'true', onClick: onDismiss }, t('action.dismiss'))))
    }

    /**
     * The pill and its menu: polls the Host, owns the state, places the menu and closes it on an
     * outside click or Escape, like every other menu here.
     * @param props - slot props; this half uses only `t`.
     * @returns the style, the pill and the menu.
     */
    function ProfileWatch({ t }) {
      const [state, setState] = React.useState(null)
      const [open, setOpen] = React.useState(false)
      const pillRef = React.useRef(null)
      const menuRef = React.useRef(null)
      const pending = isPending(state)

      React.useEffect(() => {
        let alive = true
        const read = async () => {
          try {
            const response = await fetch(STATE_URL, { cache: 'no-store' })
            if (!response.ok) return
            const next = await response.json()
            if (alive) setState(next)
          } catch {
            // The Host is restarting or the route is gone; the next poll tries again.
          }
        }
        read()
        const timer = setInterval(read, POLL_MS)
        return () => {
          alive = false
          clearInterval(timer)
        }
      }, [])

      // Report the edges only, so the Host log stays readable.
      React.useEffect(() => {
        report(pending ? 'shown' : 'hidden', pending ? { kind: state.kind, seq: state.seq } : {})
      }, [pending, state?.seq])
      React.useEffect(() => {
        if (open) report('panel', { kind: state?.kind ?? null })
      }, [open])

      React.useEffect(() => {
        if (!open) return
        const onPointerDown = (event) => {
          const menu = menuRef.current
          const pill = pillRef.current
          const target = event.target
          if (menu !== null && menu !== undefined && menu.contains(target)) return
          if (pill !== null && pill !== undefined && pill.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      // Nothing reloads by itself. The notice waits for the owner: the seat this half renders in
      // cannot see the composer, so an automatic reload could throw away a half-written message.
      const consumed = async (seq) => {
        try {
          await fetch(CONSUMED_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ seq }),
          })
        } catch {
          // A reload with a stale notice is harmless; the Host clears it on the next change.
        }
      }
      const reload = () => {
        if (state !== null) consumed(state.seq).finally(() => window.location.reload())
      }
      const restart = async () => {
        try {
          await fetch(RESTART_URL, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: '{}',
          })
        } catch {
          // Leave the menu in place: the app did not take the request.
        }
      }

      return h(React.Fragment, null,
        h('style', { key: 'pw-style' }, CSS),
        pending
          ? h('span', { className: 'pw-anchor' },
            pillView(state, {
              t,
              buttonRef: pillRef,
              onOpen: () => setOpen((current) => !current),
            }),
            panelView(state, {
              t,
              open,
              menuRef,
              onReload: reload,
              onRestart: restart,
              onDismiss: () => { if (state !== null) consumed(state.seq); setOpen(false) },
            }))
          : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        report('loaded')
        try {
          ctx.effect(() => ctx.locale.register(NS, { en: EN }), 'profile-watch: dictionary')
          // The conversation header's own utilities seat: the list beside the session title, in the
          // same header block as the Chat and Trajectory tabs. The tab row itself is rendered by the
          // conversation package from its registered views and is not an extension point.
          ctx.slots.inject('conversation.session.header.utilities', () => {
            try {
              const dispose = ctx.slots.register({
                name: 'conversation.session.header.utilities',
                id: 'profile-watch',
                order: 100,
                locale: NS,
              }, ProfileWatch)
              report('registered')
              return dispose
            } catch (error) {
              report('error', { where: 'register', message: String(error?.message ?? error) })
              throw error
            }
          })
        } catch (error) {
          report('error', { where: 'apply', message: String(error?.message ?? error) })
          throw error
        }
      },
      // Pure helpers, exported for the bundle test; the runtime only reads inject and apply.
      describe,
      pillView,
      panelView,
      isPending,
      shortFile,
      clock,
      report,
    }
  },
})
