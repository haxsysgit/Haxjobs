// The HaxJobs overlay (Plan 009 slice 4): the blue glow round the page, the "HaxJobs is working" pill
// with Stop, and the cursor that glides to each element before the agent acts. Written fresh for
// HaxJobs; nothing is copied from Claude in Chrome.
//
// It runs in a private script world the core creates through the debugger ("haxjobs"), so the page's
// own scripts cannot see or call it. The host element sits in the browser's top layer (a manual
// popover), above any z-index a page can set, with its styles inline and !important, and everything
// visible inside a closed shadow root that page CSS cannot reach. Only the pill takes clicks.
// Stop calls `__hjStop`, a binding the core adds to this world only; the page has no such function.

export const SKY = '#0EA5E9' // owner, 2026-11-12: "Use option 4, Sky"
export const NAVY = '#082F49' // text on Sky: white on Sky is 2.8:1 and fails, navy is 4.8:1

export function overlayMain(SKY, NAVY) {
  if (globalThis.__hj) return
  let host = null, root = null, els = null, hideTimer = null, idleTimer = null
  const cursor = { x: null, y: null, shown: false }
  const arrivals = [] // where and when the cursor finished each glide, for the tests

  const HOST_STYLE = [
    'all:initial', 'display:block', 'position:fixed', 'inset:0', 'width:100vw', 'height:100vh', 'max-width:none', 'max-height:none',
    'margin:0', 'padding:0', 'border:0', 'background:transparent', 'overflow:visible', 'pointer-events:none', 'z-index:2147483647',
    'visibility:visible', 'opacity:1', 'transform:none', 'filter:none', 'clip-path:none', 'contain:none',
  ].map((d) => `${d}!important`).join(';')

  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    .glow { position: fixed; inset: 0; pointer-events: none; opacity: 0; transition: opacity 200ms ease-out; }
    .glow.on { opacity: 1; }
    /* The thin edge line stays steady in Sky so it reads at a glance; only the soft glow inside pulses. */
    .glow { box-shadow: inset 0 0 0 2px ${SKY}; }
    .glow i { position: absolute; inset: 0; border-radius: 0;
      box-shadow: inset 0 0 24px 10px rgba(14,165,233,.55);
      animation: pulse 2.4s ease-in-out infinite; }
    @keyframes pulse { 0%, 100% { opacity: 1 } 50% { opacity: .55 } }
    .pill { position: fixed; left: 50%; bottom: 18px; transform: translate(-50%, 8px); pointer-events: auto;
      display: flex; align-items: center; gap: 12px; padding: 7px 7px 7px 14px; border-radius: 999px;
      background: ${SKY}; color: ${NAVY}; font: 600 13px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      box-shadow: 0 6px 18px rgba(8,47,73,.28); opacity: 0; transition: opacity 200ms ease-out, transform 200ms ease-out;
      white-space: nowrap; user-select: none; }
    .pill.on { opacity: 1; transform: translate(-50%, 0); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: ${NAVY}; animation: pulse 1.2s ease-in-out infinite; flex: none; }
    .text { display: flex; flex-direction: column; }
    .text small { font-weight: 500; font-size: 11px; opacity: .85; }
    button { all: unset; cursor: pointer; background: ${NAVY}; color: #fff; padding: 6px 16px; border-radius: 999px;
      font: 600 13px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
    button:hover { background: #0C4A6E; }
    button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
    .pill.stopping button { opacity: .6; cursor: default; }
    .cursor { position: fixed; left: 0; top: 0; width: 24px; height: 24px; pointer-events: none; opacity: 0;
      transition: transform 180ms ease-out, opacity 150ms ease-out; will-change: transform; }
    .cursor.on { opacity: 1; }
    .cursor svg { display: block; transition: transform 120ms ease-out; transform-origin: 3px 3px; }
    .cursor.press svg { transform: scale(.8); }
  `
  const ARROW = `<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M3 3 L3 20 L7.6 15.6 L11 22 L14 20.6 L10.7 14.4 L17 14.4 Z" fill="${SKY}" stroke="${NAVY}" stroke-width="1.6" stroke-linejoin="round"/></svg>`

  function build() {
    // One overlay per page: a copy left by an earlier world of ours goes first.
    for (const old of document.querySelectorAll('haxjobs-overlay')) old.remove()
    host = document.createElement('haxjobs-overlay')
    host.setAttribute('popover', 'manual')
    host.setAttribute('style', HOST_STYLE)
    root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = `<style>${CSS}</style><div class="glow"><i></i></div><div class="cursor">${ARROW}</div>
      <div class="pill" role="status" aria-live="polite"><span class="dot"></span>
      <span class="text"><span>HaxJobs is working</span><small></small><small class="wait" hidden></small></span><button type="button">Stop</button></div>`
    els = { glow: root.querySelector('.glow'), cursor: root.querySelector('.cursor'), pill: root.querySelector('.pill'), label: root.querySelector('small'), wait: root.querySelector('small.wait'), stop: root.querySelector('button') }
    // The page never sees a click, press or key on the pill.
    for (const type of ['click', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'keydown']) {
      els.pill.addEventListener(type, (e) => e.stopPropagation())
    }
    els.stop.addEventListener('click', () => {
      els.pill.classList.add('stopping')
      try { globalThis.__hjStop('owner') } catch { /* the binding is gone: the debugger has already let go */ }
    })
  }
  // Into the top layer again on every call, so a page dialog opened later does not sit above it.
  function mount() {
    if (!host) build()
    if (!host.isConnected) document.documentElement.appendChild(host)
    try { if (host.matches(':popover-open')) host.hidePopover(); host.showPopover() } catch { /* no popover support: z-index still applies */ }
  }

  globalThis.__hj = {
    show(label, waiting = '') {
      clearTimeout(hideTimer)
      mount()
      els.label.textContent = label ? `for ${label}` : ''
      globalThis.__hj.wait(waiting)
      els.glow.classList.add('on')
      els.pill.classList.add('on')
      els.pill.classList.remove('stopping')
      return true
    },
    // Fades out in 200 ms on a tab the owner can see. A background tab's timers are slowed by Chrome,
    // so there it goes at once: nobody is looking, and nothing must be left behind after Stop.
    hide(fade = true) {
      return new Promise((resolve) => {
        if (!host || !host.isConnected) return resolve(false)
        const gone = () => { try { host.hidePopover() } catch {} host.remove(); resolve(true) }
        els.glow.classList.remove('on'); els.pill.classList.remove('on'); els.cursor.classList.remove('on')
        cursor.shown = false
        clearTimeout(hideTimer)
        if (!fade || document.hidden) return gone()
        hideTimer = setTimeout(gone, 210)
      })
    },
    cursorTo(x, y) {
      mount()
      clearTimeout(idleTimer)
      const c = els.cursor
      if (!cursor.shown) {
        // First appearance: start from the pill, so the owner sees where it came from.
        const start = { x: innerWidth / 2, y: innerHeight - 60 }
        c.style.transition = 'none'
        c.style.transform = `translate(${start.x - 3}px, ${start.y - 3}px)`
        void c.offsetWidth
        c.style.transition = ''
        c.classList.add('on')
        cursor.shown = true
      }
      c.style.transform = `translate(${x - 3}px, ${y - 3}px)`
      cursor.x = x; cursor.y = y
      // On a tab nobody can see, the glide is skipped: Chrome slows its timers to a second or more.
      const glide = document.hidden ? 0 : 190
      return new Promise((resolve) => setTimeout(() => {
        const a = { x, y, at: performance.now() }
        arrivals.push(a); if (arrivals.length > 50) arrivals.shift()
        // Hidden again when the agent pauses.
        idleTimer = setTimeout(() => { c.classList.remove('on'); cursor.shown = false }, 3000)
        resolve(a)
      }, glide))
    },
    // The second line: another agent waiting for the browser. Empty hides it.
    wait(text = '') {
      if (!els) return false
      els.wait.textContent = text
      els.wait.hidden = !text
      return true
    },
    press() {
      if (!els) return false
      els.cursor.classList.add('press')
      setTimeout(() => els.cursor.classList.remove('press'), 140)
      return true
    },
    state() {
      const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }
      return {
        mounted: !!host && host.isConnected,
        open: !!host && host.matches(':popover-open'),
        label: els?.label.textContent ?? '',
        waiting: els?.wait.textContent ?? '',
        glow: els ? `${getComputedStyle(els.glow).boxShadow} | ${getComputedStyle(els.glow.firstChild).boxShadow}` : '',
        glowOn: !!els && els.glow.classList.contains('on'),
        pill: els ? box(els.pill) : null,
        stop: els ? box(els.stop) : null,
        cursor: { ...cursor },
        arrivals: arrivals.slice(),
      }
    },
  }
}

export const OVERLAY_SOURCE = `(${overlayMain.toString()})(${JSON.stringify(SKY)}, ${JSON.stringify(NAVY)})`
