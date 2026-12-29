// Plan 057: abilities name the connection they need, and a clean person is not assumed to have one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, chmodSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { abilities } from '../lib/ladder.mjs'
import { abilityNeeds, browserConnection, connectionStatus, connectionsForAbilities, missingConnections } from '../lib/connections.mjs'

const tmp = () => mkdtempSync(join(tmpdir(), 'hj-connections-'))

test('057: browser and mail abilities declare their connection', () => {
  assert.deepEqual(abilityNeeds(abilities().find((a) => a.id === 'apply')), ['browser'])
  assert.deepEqual(abilityNeeds(abilities().find((a) => a.id === 'mail-read')), ['mail'])
  assert.deepEqual(connectionsForAbilities([{ needs: ['browser'] }, { needs: ['mail'] }, { needs: ['browser'] }]), ['browser', 'mail'])
})

test('057: a clean person has no browser or mail connection assumed', () => {
  const root = tmp()
  try {
    const status = connectionStatus(root, { browserPath: join(root, 'missing.sock'), browserToken: '' })
    assert.equal(status.browser.connected, false)
    assert.equal(status.mail.connected, false)
    assert.deepEqual(missingConnections(status).map((c) => c.id), ['browser', 'mail'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('057: the development app does not claim the owner Chrome connection', () => {
  const status = connectionStatus('/tmp/no-person-check', { env: { HAXJOBS_PROFILE: 'HaxjobsDev' } })
  assert.equal(status.browser.connected, false)
  assert.match(status.browser.help, /development app uses a temporary browser/)
  assert.equal(status.browser.profile, 'HaxjobsDev')
})

test('057: a real helper socket and token count as connected; a token without the socket does not', () => {
  const root = tmp()
  try {
    const sock = join(root, 'browser.sock')
    writeFileSync(sock, '')
    assert.equal(browserConnection({ path: sock, token: 'secret' }).connected, true)
    assert.equal(browserConnection({ path: join(root, 'gone.sock'), token: 'secret' }).connected, false)
    assert.equal(browserConnection({ path: sock, token: '' }).connected, false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
