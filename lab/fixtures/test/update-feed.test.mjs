// Plan 044: the update signing helper makes a key pair, signs a release feed and verifies it.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

const script = join(import.meta.dirname, '..', '..', '..', 'scripts', 'update-feed.mjs')
const run = (args, env = process.env) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', env })

test('the signing helper makes a key pair, signs a feed and refuses a tampered feed', () => {
  const root = mkdtempSync(join(tmpdir(), 'haxjobs-update-feed-'))
  try {
    const keys = join(root, 'keys')
    const publicKey = join(root, 'update-public.pem')
    const setup = run(['setup', '--no-secret', '--key-dir', keys, '--public-out', publicKey])
    assert.equal(setup.status, 0, setup.stderr)
    const privateKey = join(keys, 'haxjobs-update-signing.pem')
    assert.equal(existsSync(privateKey), true)
    assert.equal(existsSync(publicKey), true)
    assert.equal(statSync(privateKey).mode & 0o777, 0o600, 'the private key is readable only by its owner')
    assert.equal(setup.stdout.includes('BEGIN PRIVATE KEY'), false, 'the private key is never printed')
    assert.match(setup.stdout, /fingerprint [0-9a-f]{16}/)
    const first = readFileSync(privateKey, 'utf8')
    const again = run(['setup', '--no-secret', '--key-dir', keys, '--public-out', publicKey])
    assert.equal(again.status, 0, again.stderr)
    assert.equal(readFileSync(privateKey, 'utf8'), first, 'an existing key is kept, not replaced')
    assert.match(again.stdout, /Using existing update signing key/)

    const archive = join(root, 'haxjobs-linux-x64-0.2.1.tar.gz')
    writeFileSync(archive, 'synthetic release archive\n')
    const out = join(root, 'out')
    const signed = run(['sign', '--version', '0.2.1', '--archive', archive, '--says', 'A signed update.', '--released', '2027-01-02', '--key-file', privateKey, '--public-key', publicKey, '--out-dir', out, '--url', 'https://example.test/haxjobs-linux-x64-0.2.1.tar.gz'])
    assert.equal(signed.status, 0, signed.stderr)
    assert.match(signed.stdout, /Signature verified/)
    const feedPath = join(out, 'haxjobs-update-feed.json')
    const sigPath = join(out, 'haxjobs-update-feed.json.sig')
    const feed = JSON.parse(readFileSync(feedPath, 'utf8'))
    assert.equal(feed.schema, 'haxjobs.update/1')
    assert.equal(feed.version, '0.2.1')
    assert.equal(feed.released, '2027-01-02')
    assert.deepEqual(feed.says, ['A signed update.'])
    assert.equal(feed.artifacts['linux-x64'].url, 'https://example.test/haxjobs-linux-x64-0.2.1.tar.gz')
    assert.equal(feed.artifacts['linux-x64'].sha256, createHash('sha256').update(readFileSync(archive)).digest('hex'))
    assert.equal(feed.artifacts['linux-x64'].size, statSync(archive).size)

    const verified = run(['verify', '--feed', feedPath, '--public-key', publicKey])
    assert.equal(verified.status, 0, verified.stderr)
    assert.match(verified.stdout, /signature ok: 0\.2\.1/)

    writeFileSync(feedPath, readFileSync(feedPath, 'utf8').replace('A signed update.', 'A changed update.'))
    const tampered = run(['verify', '--feed', feedPath, '--public-key', publicKey])
    assert.notEqual(tampered.status, 0)
    assert.match(tampered.stderr, /signature is not valid/)
    assert.match(readFileSync(sigPath, 'utf8'), /^[A-Za-z0-9+/]+=*\n?$/, 'the signature file is base64 text')

    const sums = join(root, 'SHA256SUMS')
    writeFileSync(sums, `${feed.artifacts['linux-x64'].sha256}  haxjobs-linux-x64-0.2.1.tar.gz\n`)
    const signedSums = run(['sign-file', '--file', sums, '--key-file', privateKey, '--public-key', publicKey])
    assert.equal(signedSums.status, 0, signedSums.stderr)
    assert.equal(run(['verify-file', '--file', sums, '--public-key', publicKey]).status, 0)
    writeFileSync(sums, `${'0'.repeat(64)}  haxjobs-linux-x64-0.2.1.tar.gz\n`)
    const badSums = run(['verify-file', '--file', sums, '--public-key', publicKey])
    assert.notEqual(badSums.status, 0)
    assert.match(badSums.stderr, /signature is not valid/)
  } finally {
    try { chmodSync(root, 0o700) } catch { /* best effort */ }
    rmSync(root, { recursive: true, force: true })
  }
})
