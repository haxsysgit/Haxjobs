// Plan 033: no New session keyboard shortcut reaches the person. DSH's ui-workspace registers session.new with
// Cmd/Ctrl+N on desktop and Cmd/Ctrl+Alt+N on web; a fixed-input listener consumes that gesture before the shortcut
// dispatcher runs. Task runs and Track team sessions keep their own chats; this only blocks the New session gesture.
export function consumesNewSession(gesture) {
  if (!gesture || gesture.code !== 'KeyN') return false
  if (!gesture.control && !gesture.meta) return false
  return gesture.shift !== true
}
