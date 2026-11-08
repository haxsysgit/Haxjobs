// Less restriction on autonomous work (owner, 2026-11-07: "allow less restriction on the
// autonomous actions of hax"). Three changes, each one tested for what it still refuses:
// a document that merely names an address or a secret is text, not a request; a page dialog may
// be dismissed (accepting one can confirm a submit); a page script may read (not change) the page.
// Written before the code. Run from the repo root: node --test harness/dsh/hj-policy/test/*.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createPolicy, loadPolicy } from '../index.js'

const POLICY = loadPolicy(join(import.meta.dirname, '..', 'policy.json'))
const here = (body) => `@'\n${body}\n'@`

function withPolicy(fn) {
  return () => {
    const base = mkdtempSync(join(tmpdir(), 'hj-policy-autonomy-'))
    try {
      const ws = join(base, 'ws')
      mkdirSync(join(ws, 'campaign'), { recursive: true })
      mkdirSync(join(ws, 'worklog'), { recursive: true })
      writeFileSync(join(ws, 'hax.person.json'), JSON.stringify({ paths: { ledger: 'campaign/ledger.jsonl' } }))
      const p = createPolicy(POLICY, { workspace: ws, tempDir: join(base, 'temp') })
      fn((command) => p.decide('pwsh', { command }), p)
    } finally {
      rmSync(base, { recursive: true, force: true })
    }
  }
}

test('text: a work-log entry may name the app address without a request', withPolicy((decide) => {
  // The 2026-11-07 refusal: the entry quoted the app's own address inside a here-string and was
  // read as a network request. Writing documentation must not need the address removed.
  const entry = 'The app answered on http://127.0.0.1:54585 when the harness browser opened it.'
  assert.equal(decide(`$t = ${here(entry)}\n[System.IO.File]::AppendAllText('worklog/2026-11-07.md', $t, $enc)`).kind, 'allow')
  assert.equal(decide(`$t = ${here(entry)}\nAdd-Content -Path worklog/x.md -Value $t`).kind, 'allow')
  assert.equal(decide(`Set-Content -Path notes.md -Value ${here('see http://localhost:3000')}`).kind, 'allow')
  assert.equal(decide("Select-String -Path logs/desktop-next.log -Pattern '127.0.0.1:54585'").kind, 'allow')
  // The refusal as it actually happened: prose with apostrophes inside a here-string. Each
  // apostrophe used to end the quoted span early, so the rest of the body was read as a command.
  const prose = "The app's own address was the one refused, and the owner's session's log had it too: http://127.0.0.1:54585."
  assert.equal(decide(`$t = ${here(prose)}\n[System.IO.File]::AppendAllText('worklog/2026-11-07.md', $t, $enc)`).kind, 'allow')
  assert.equal(decide(`$t = ${here("the owner's note: npm install -g x was refused")}\nAdd-Content -Path worklog/x.md -Value $t`).kind, 'allow')
}))

test('text: a request that reaches a local address is still refused', withPolicy((decide) => {
  const refused = (command) => {
    const d = decide(command)
    assert.equal(d.kind, 'deny', command)
    assert.equal(d.rule, 'local-network', command)
  }
  refused('curl http://127.0.0.1:3081/json/version')
  refused('Invoke-WebRequest "http://localhost:9222/json"')
  refused('Invoke-WebRequest 10.0.0.5:8080')
  // The address inside a here-string, fetched by a request verb: still a request.
  refused(`$u = ${here('http://127.0.0.1:9222/json')}\ncurl $u`)
  // Reading a secret by a read verb is still refused, quoted or not.
  const d = decide('Get-Content "C:/Users/x/.ssh/id_rsa"')
  assert.equal(d.kind, 'deny')
  assert.equal(d.rule, 'secrets')
}))

test('dialogs: dismissing is allowed, accepting is not', () => {
  const p = createPolicy(POLICY, { workspace: process.cwd() })
  assert.equal(p.decide('mcp__browser__handle_dialog', { action: 'dismiss' }).kind, 'allow')
  const accept = p.decide('mcp__browser__handle_dialog', { action: 'accept' })
  assert.equal(accept.kind, 'deny')
  assert.equal(accept.rule, 'browser-dialog')
  // No action to judge: fail closed.
  assert.equal(p.decide('mcp__browser__handle_dialog', {}).kind, 'deny')
})

test('scripts: a read-only script is allowed, a page-changing one is not', () => {
  const p = createPolicy(POLICY, { workspace: process.cwd() })
  const allowed = (fn) => {
    const d = p.decide('mcp__browser__evaluate_script', { function: fn })
    assert.equal(d.kind, 'allow', fn)
  }
  const refused = (fn) => {
    const d = p.decide('mcp__browser__evaluate_script', { function: fn })
    assert.equal(d.kind, 'deny', fn)
    assert.equal(d.rule, 'browser-script-write', fn)
  }
  allowed("() => Array.from(document.querySelectorAll('input')).map((i) => i.value)")
  allowed("() => document.querySelector('h1')?.textContent")
  allowed('() => document.body.innerText.slice(0, 500)')
  refused("() => document.querySelector('button[type=submit]').click()")
  refused("() => document.querySelector('form').requestSubmit()")
  refused("() => fetch('https://example.test/collect')")
  refused('() => { localStorage.clear() }')
  refused("() => { location.href = 'https://example.test' }")
  refused('() => new Function("return 1")()')
  // No script text to judge: fail closed, as the recorded calls of 2026-11-02 expect.
  assert.equal(p.decide('mcp__browser__evaluate_script', {}).kind, 'deny')
})
