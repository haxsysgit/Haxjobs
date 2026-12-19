// Plan 013.5 L: the page that plays a recording back from its frames, opened from the recording's folder on the owner's
// machine. It reads frames.js beside it (rewritten as frames arrive), so a recording is playable even when the run ended
// without a stop. No script or style from anywhere else.
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

export const RECORDING_PLAYER = ({ title, url }) => `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>
body { margin: 0; font: 14px system-ui, sans-serif; background: #0b1220; color: #e5e7eb; }
header, footer { padding: 10px 16px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
header h1 { font-size: 15px; margin: 0; font-weight: 600; }
header span { color: #94a3b8; }
main { display: flex; justify-content: center; padding: 0 16px; }
img { max-width: 100%; max-height: calc(100vh - 120px); border: 1px solid #1e293b; background: #fff; }
input[type=range] { flex: 1; min-width: 160px; }
button, select { font: inherit; padding: 4px 10px; border-radius: 6px; border: 1px solid #334155; background: #111827; color: inherit; }
</style></head><body>
<header><h1>${esc(title)}</h1><span>${esc(url)}</span></header>
<main><img id="frame" alt="The recorded page"></main>
<footer>
<button id="play">Play</button>
<input id="seek" type="range" min="0" value="0">
<span id="clock">0:00</span>
<select id="speed"><option value="1">1x</option><option value="2">2x</option><option value="4">4x</option><option value="8">8x</option></select>
</footer>
<script src="frames.js"></script>
<script>
const F = window.FRAMES || [], img = document.getElementById('frame'), seek = document.getElementById('seek')
const clock = document.getElementById('clock'), btn = document.getElementById('play'), speed = document.getElementById('speed')
let i = 0, timer = null
const fmt = (ms) => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') }
const show = (k) => { if (!F.length) { clock.textContent = 'No frames yet'; return } i = Math.max(0, Math.min(F.length - 1, k)); img.src = F[i][0]; seek.value = i; clock.textContent = fmt(F[i][1]) + ' / ' + fmt(F[F.length - 1][1]) }
const stop = () => { clearTimeout(timer); timer = null; btn.textContent = 'Play' }
const step = () => { if (i >= F.length - 1) return stop(); const wait = (F[i + 1][1] - F[i][1]) / Number(speed.value); show(i + 1); timer = setTimeout(step, Math.min(wait, 5000)) }
btn.onclick = () => { if (timer) return stop(); if (i >= F.length - 1) show(0); btn.textContent = 'Pause'; step() }
seek.max = Math.max(0, F.length - 1); seek.oninput = () => { stop(); show(Number(seek.value)) }
show(0)
</script></body></html>
`
