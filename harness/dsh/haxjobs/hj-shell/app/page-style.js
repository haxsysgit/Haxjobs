// One copy of a sheet in the page head. The app's code can be swapped in a page that stays open, so a sheet already there
// is brought up to date rather than left as it was.
export function pageStyle(id, css) {
  if (typeof document === 'undefined') return
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('style')
    el.id = id
    document.head.appendChild(el)
  }
  if (el.textContent !== css) el.textContent = css
}
