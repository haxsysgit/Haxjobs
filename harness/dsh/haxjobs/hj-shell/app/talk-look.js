// The page class every chat style hangs from (html.hax-conversation). Hax's own chat and a side chat can change places in
// one step, so it stays while either is on screen.
let holds = 0
export function holdTalkLook(root = document.documentElement) {
  holds += 1
  root.classList.add('hax-conversation')
  let held = true
  return () => {
    if (!held) return
    held = false; holds -= 1
    if (!holds) root.classList.remove('hax-conversation')
  }
}
