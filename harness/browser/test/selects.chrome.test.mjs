// Plan 038 S4: robust select/combobox choosing in a real headless Chrome: native select, delayed/searchable ARIA
// combobox with a portaled listbox, and a non-editable combobox button. Each returns a verified selected label.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore } from '../extension/core.js'
import { createBrowserServer } from '../lib/server.mjs'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-selects-'))
const PAGE = pathToFileURL(join(work, 'selects.html')).href
writeFileSync(join(work, 'selects.html'), `<!doctype html><html><head><title>Select fixture</title></head><body>
<h1>Select fixture</h1>
<label for=native>Country</label>
<select id=native aria-label="Country"><option value="">Pick one</option><option value="uk">United Kingdom</option><option value="fr">France</option></select>
<label for=city>City</label>
<input id=city role=combobox aria-label="City" aria-controls=city-list aria-expanded=false autocomplete=off>
<ul id=city-list role=listbox hidden></ul>
<button type=button id=role role=combobox aria-label="Role" aria-expanded=false>Choose role</button>
<script>
const cities = ['London, England, United Kingdom','Manchester, England, United Kingdom','Londonderry, Northern Ireland','Leeds, England, United Kingdom','Birmingham, England, United Kingdom'];
const city = document.getElementById('city'), list = document.getElementById('city-list')
let timer
city.addEventListener('input', () => {
  clearTimeout(timer)
  timer = setTimeout(() => {
    list.innerHTML = ''
    const q = city.value.toLowerCase()
    const hits = cities.filter((c) => c.toLowerCase().includes(q)).slice(0, 6)
    if (!hits.length) { list.hidden = true; city.setAttribute('aria-expanded', 'false'); return }
    for (const c of hits) { const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = c; li.addEventListener('click', () => { city.value = c; list.hidden = true; city.setAttribute('aria-expanded', 'false') }); list.appendChild(li) }
    list.hidden = false; city.setAttribute('aria-expanded', 'true')
  }, 180)
})
const roleBtn = document.getElementById('role')
roleBtn.addEventListener('click', () => {
  if (roleBtn.getAttribute('aria-expanded') === 'true') return
  setTimeout(() => {
    const ul = document.createElement('ul'); ul.setAttribute('role', 'listbox'); ul.id = 'role-list'
    for (const r of ['Software Engineer','Senior Data Engineer','Product Analyst']) { const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = r; li.addEventListener('click', () => { roleBtn.textContent = r; roleBtn.dataset.value = r; roleBtn.setAttribute('aria-expanded', 'false'); ul.remove() }); ul.appendChild(li) }
    document.body.appendChild(ul); roleBtn.setAttribute('aria-expanded', 'true')
  }, 220)
})
</script></body></html>`)

let chrome, core, server, pageId
const call = async (name, args = {}) => {
  const r = await server.call(name, args)
  return { ...r, text: (r.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
}
const uidOf = (text, label, role = 'combobox') => text.split('\n').find((l) => l.includes(` ${role} "${label}"`))?.match(/uid=(\S+)/)?.[1] ?? null

before(async () => {
  if (!CHROME) return
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser, onStopped: () => {} })
  chrome.setOnEvent((tabId, method, params, sessionId) => core.onEvent(tabId, method, params, sessionId))
  server = createBrowserServer({ backend: core, roots: [], human: null, tempDir: join(work, 'tmp'), driver: 'test' })
})
after(async () => { if (chrome) await chrome.close(); rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
const needsChrome = (t) => { if (!CHROME) { t.skip('Chrome is not installed'); return true } return false }

test('038 S4: native select, searchable ARIA combobox and button combobox choose and verify', async (t) => {
  if (needsChrome(t)) return
  const opened = await call('new_page', { url: PAGE })
  pageId = Number(opened.text.match(/^(\d+):/m)?.[1])
  const snap = await call('take_snapshot', { pageId })
  assert.equal(snap.isError, false, snap.text)
  const country = uidOf(snap.text, 'Country')
  const city = uidOf(snap.text, 'City')
  const role = uidOf(snap.text, 'Role')
  assert.ok(country && city && role, snap.text)

  const c = await call('select_option', { pageId, uid: country, value: 'United Kingdom' })
  assert.equal(c.isError, false, c.text)
  const cj = JSON.parse(c.text)
  assert.equal(cj.selected, 'United Kingdom'); assert.equal(cj.verified, true); assert.equal(cj.kind, 'select')

  const cityRes = await call('select_option', { pageId, uid: city, value: 'London, England, United Kingdom' })
  assert.equal(cityRes.isError, false, cityRes.text)
  const cityJ = JSON.parse(cityRes.text)
  assert.equal(cityJ.selected, 'London, England, United Kingdom'); assert.equal(cityJ.verified, true)
  assert.match(cityJ.optionsSeen.join(' | '), /London, England, United Kingdom/)

  const roleRes = await call('select_option', { pageId, uid: role, value: 'Senior Data Engineer' })
  assert.equal(roleRes.isError, false, roleRes.text)
  const roleJ = JSON.parse(roleRes.text)
  assert.equal(roleJ.selected, 'Senior Data Engineer'); assert.equal(roleJ.verified, true)

  const after = await call('take_snapshot', { pageId })
  assert.match(after.text, /London, England, United Kingdom/)
  assert.match(after.text, /Senior Data Engineer/)
})
