// Plan 033 UI-4: the owner's credential prompt. It asks for or makes a password in the extension's own window, never on
// the site and never in the chat, then sends it once to the extension background, which hands it to the native helper
// that stores it in the owner's bank. No value is put in the URL, storage, console or a log; the window closes on save.
import { makePassword, markOf, promptWords } from './prompt-core.js'

const params = new URLSearchParams(location.search)
const requestId = params.get('requestId') || ''
const name = params.get('name') || ''
const host = params.get('host') || ''
const existingLogin = params.get('login') || ''
const exists = params.get('exists') === '1'
const $ = (id) => document.getElementById(id)
let generated = false
let busy = false

const words = promptWords({ exists, host, name })
document.title = words.title
$('title').textContent = words.title
$('lead').textContent = words.lead
$('host').textContent = host
$('mask').textContent = `{{cred:${name}}}`
$('mark').textContent = markOf(name, host)
$('login').value = existingLogin
$('save').textContent = words.button

const error = (text) => { const el = $('error'); el.textContent = text || ''; el.hidden = !text }
const showValue = (on) => { const input = $('value'); input.type = on ? 'text' : 'password'; $('show').textContent = on ? 'Hide' : 'Show'; $('show').setAttribute('aria-pressed', on ? 'true' : 'false') }
const setGenerated = (on) => { generated = on; $('made').hidden = !on }

$('show').addEventListener('click', () => showValue($('value').type === 'password'))
$('value').addEventListener('input', () => { setGenerated(false); error('') })
$('make').addEventListener('click', () => {
  if (busy) return
  error('')
  $('value').value = makePassword({ length: 20, symbols: $('symbols').checked })
  setGenerated(true)
  showValue(true)
})
$('symbols').addEventListener('change', () => {
  if (generated && !busy) $('value').value = makePassword({ length: 20, symbols: $('symbols').checked })
})

function send(payload) {
  return new Promise((resolve, reject) => {
    if (!globalThis.chrome?.runtime?.sendMessage) { reject(new Error('Open this window from HaxJobs, not as a plain page.')); return }
    try {
      globalThis.chrome.runtime.sendMessage(payload, (response) => {
        const err = globalThis.chrome.runtime.lastError
        if (err) { reject(new Error(err.message || 'The HaxJobs extension did not answer.')); return }
        if (response && response.ok === false) { reject(new Error(response.error || 'The extension did not accept the password.')); return }
        resolve(response)
      })
    } catch (e) { reject(e) }
  })
}

async function finish(action) {
  if (busy) return
  busy = true
  $('save').disabled = true; $('cancel').disabled = true; $('make').disabled = true
  try {
    const payload = { type: 'credential_prompt_result', requestId, action, ...(action === 'cancel' ? {} : { value: $('value').value, login: $('login').value.trim() }) }
    await send(payload)
    window.close()
  } catch (e) {
    busy = false
    $('save').disabled = false; $('cancel').disabled = false; $('make').disabled = false
    error(String(e?.message ?? e))
  }
}

$('form').addEventListener('submit', (event) => {
  event.preventDefault()
  if (busy) return
  if (!$('value').value) { error('Type a password or press “Make one for me”.'); $('value').focus(); return }
  error('')
  finish(generated ? 'generated' : 'set')
})
$('cancel').addEventListener('click', () => {
  if (busy) return
  if (!$('value').value && !exists) { send({ type: 'credential_prompt_result', requestId, action: 'cancel' }).finally(() => window.close()); return }
  finish('cancel')
})

// Start in the field the owner most likely needs: login when it is empty, otherwise the password.
if (!existingLogin) $('login').focus(); else $('value').focus()
