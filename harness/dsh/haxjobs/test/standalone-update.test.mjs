// The standalone updater: a local feed, digest-checked release archives, an open marker, update, rollback and bad
// digest refusal. It runs entirely in a temporary folder and touches no real install.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { spawn } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const UPDATE = join(HERE, '..', '..', 'bin', 'standalone-update.mjs')
const skip = process.platform !== 'linux' ? 'standalone-update is Linux first' : false

function runProcess(command, args, options = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { ...options })
    let stdout = '', stderr = ''
    child.stdout.on('data', (chunk) => { stdout += chunk })
    child.stderr.on('data', (chunk) => { stderr += chunk })
    child.on('error', (error) => resolve({ status: 1, stdout, stderr: `${stderr}${error.message}` }))
    child.on('close', (status) => resolve({ status, stdout, stderr }))
  })
}

test('standalone updater checks, verifies, updates, keeps the previous version and rolls back', { skip }, async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-standalone-update-'))
  const fixture = join(root, 'fixture')
  const serverDir = join(root, 'server')
  mkdirSync(serverDir, { recursive: true })
  let server = null
  try {
    const makeRelease = async (version) => {
      const dir = join(fixture, version)
      mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'VERSION'), version + '\n')
      writeFileSync(join(dir, 'haxjobs'), '#!/bin/sh\necho "HaxJobs $(cat "$(dirname "$0")/VERSION")"\n')
      chmodSync(join(dir, 'haxjobs'), 0o755)
      const archive = join(serverDir, `haxjobs-linux-x64-${version}.tar.gz`)
      const tar = spawn('tar', ['-czf', archive, '-C', dir, '.'])
      await new Promise((done, fail) => {
        tar.on('close', (code) => code === 0 ? done() : fail(new Error(`tar failed: ${code}`)))
        tar.on('error', fail)
      })
      const bytes = readFileSync(archive)
      return { archive, sha256: createHash('sha256').update(bytes).digest('hex'), size: bytes.length }
    }
    const r210 = await makeRelease('0.2.0')
    const r211 = await makeRelease('0.2.1')
    const feed = (version, artifact, says) => JSON.stringify({
      schema: 'haxjobs.update/1', version, released: '2027-01-01', says,
      artifacts: { 'linux-x64': { url: artifact.archive.replace(serverDir + '/', ''), sha256: artifact.sha256, size: artifact.size } },
    })
    const keys = generateKeyPairSync('ed25519')
    const otherKeys = generateKeyPairSync('ed25519')
    const publicKeyPath = join(root, 'update-public.pem')
    const otherKeyPath = join(root, 'other-public.pem')
    writeFileSync(publicKeyPath, keys.publicKey.export({ type: 'spki', format: 'pem' }))
    writeFileSync(otherKeyPath, otherKeys.publicKey.export({ type: 'spki', format: 'pem' }))
    const signing = (text) => sign(null, Buffer.from(text), keys.privateKey).toString('base64') + '\n'
    const goodFeed = feed('0.2.1', r211, ['A calmer update', 'A second line'])
    const badFeed = feed('0.2.1', { ...r211, sha256: '0'.repeat(64) }, ['Broken digest'])
    const tamperedFeed = feed('0.2.1', r211, ['Tampered words'])
    const pages = {
      '/feed-0.2.1.json': goodFeed,
      '/feed-0.2.1.json.sig': signing(goodFeed),
      '/feed-nosig.json': goodFeed,
      '/feed-bad.json': badFeed,
      '/feed-bad.json.sig': signing(badFeed),
      '/feed-tampered.json': tamperedFeed,
      '/feed-tampered.json.sig': signing(goodFeed),
      '/haxjobs-linux-x64-0.2.1.tar.gz': readFileSync(r211.archive),
    }
    server = createServer((req, res) => {
      const body = pages[req.url]
      if (!body) { res.writeHead(404); res.end('not found'); return }
      res.writeHead(200, { 'content-type': req.url.endsWith('.json') ? 'application/json' : 'application/gzip' })
      res.end(body)
    })
    await new Promise((done) => server.listen(0, '127.0.0.1', done))
    const base = `http://127.0.0.1:${server.address().port}`

    const data = join(root, 'data')
    const versions = join(data, 'versions')
    mkdirSync(join(versions, '0.2.0'), { recursive: true })
    for (const file of ['VERSION', 'haxjobs']) copyFileSync(join(fixture, '0.2.0', file), join(versions, '0.2.0', file))
    chmodSync(join(versions, '0.2.0', 'haxjobs'), 0o755)
    symlinkSync('versions/0.2.0', join(data, 'current'))
    const marker = join(data, 'open.json')
    const run = async (command, ...extra) => {
      const result = await runProcess(process.execPath, [UPDATE, command, '--data', data, ...extra], { encoding: 'utf8' })
      let body = null
      try { body = JSON.parse(result.stdout) } catch { /* human output */ }
      return { ...result, body }
    }
    const current = () => readlinkSync(join(data, 'current'))
    const launcher = async () => (await runProcess(join(data, 'current', 'haxjobs'), [], { encoding: 'utf8' })).stdout.trim()
    const signed = ['--allow-local', '--public-key', publicKeyPath]

    const status = await run('status', '--json')
    assert.equal(status.status, 0, status.stderr)
    assert.equal(status.body.current, '0.2.0')
    assert.deepEqual(status.body.versions, ['0.2.0'])
    assert.equal(await launcher(), 'HaxJobs 0.2.0')

    const check = await run('check', '--feed', `${base}/feed-0.2.1.json`, ...signed, '--json')
    assert.equal(check.status, 0, check.stderr)
    assert.equal(check.body.update, true)
      assert.equal(check.body.latest, '0.2.1')
      assert.deepEqual(check.body.says, ['A calmer update', 'A second line'])

    const tampered = await run('check', '--feed', `${base}/feed-tampered.json`, ...signed, '--json')
    assert.notEqual(tampered.status, 0)
    assert.match(tampered.stderr, /feed signature is invalid/)
    const wrongKey = await run('check', '--feed', `${base}/feed-0.2.1.json`, '--allow-local', '--public-key', otherKeyPath, '--json')
    assert.notEqual(wrongKey.status, 0)
    assert.match(wrongKey.stderr, /feed signature is invalid/)
    const missingSig = await run('check', '--feed', `${base}/feed-nosig.json`, ...signed, '--json')
    assert.notEqual(missingSig.status, 0)
    assert.match(missingSig.stderr, /feed signature is missing/)

    writeFileSync(marker, 'running\n')
    const blocked = await run('apply', '--feed', `${base}/feed-0.2.1.json`, ...signed, '--json')
    assert.notEqual(blocked.status, 0)
    assert.match(blocked.stderr, /is open/)
    assert.equal(current(), 'versions/0.2.0')

    rmSync(marker)
    const applied = await run('apply', '--feed', `${base}/feed-0.2.1.json`, ...signed, '--json')
    assert.equal(applied.status, 0, applied.stderr)
    assert.deepEqual(applied.body, { status: 'updated', from: '0.2.0', to: '0.2.1' })
    assert.equal(current(), 'versions/0.2.1')
    assert.equal(await launcher(), 'HaxJobs 0.2.1')
    const after = (await run('status', '--json')).body
    assert.equal(after.previous, '0.2.0')
    assert.deepEqual(after.versions, ['0.2.0', '0.2.1'])
    const history = readFileSync(join(data, 'history.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line))
    assert.deepEqual(history.map((entry) => [entry.how, entry.from, entry.to]), [['update', '0.2.0', '0.2.1']])

    const upToDate = await run('check', '--feed', `${base}/feed-0.2.1.json`, ...signed, '--json')
    assert.equal(upToDate.body.update, false)
    const again = await run('apply', '--feed', `${base}/feed-0.2.1.json`, ...signed, '--json')
    assert.equal(again.status, 0, again.stderr)
    assert.deepEqual(again.body, { status: 'up-to-date', current: '0.2.1' })

    const rolled = await run('rollback', '--json')
    assert.equal(rolled.status, 0, rolled.stderr)
    assert.deepEqual(rolled.body, { status: 'rolled-back', from: '0.2.1', to: '0.2.0' })
    assert.equal(current(), 'versions/0.2.0')
    assert.equal(await launcher(), 'HaxJobs 0.2.0')
    assert.equal((await run('status', '--json')).body.previous, '0.2.1')

    const bad = await run('apply', '--feed', `${base}/feed-bad.json`, ...signed, '--json')
    assert.notEqual(bad.status, 0)
    assert.match(bad.stderr, /sha256 mismatch/)
    assert.equal(current(), 'versions/0.2.0')
    assert.equal(readFileSync(join(data, 'current', 'VERSION'), 'utf8').trim(), '0.2.0')

    writeFileSync(marker, 'running\n')
    const blockedBack = await run('rollback', '--json')
    assert.notEqual(blockedBack.status, 0)
    assert.match(blockedBack.stderr, /is open/)
    rmSync(marker)

    const plain = await run('check', '--feed', 'http://example.invalid/feed.json', '--json')
    assert.notEqual(plain.status, 0)
    assert.match(plain.stderr, /https/)
  } finally {
    server?.closeAllConnections?.()
    server?.close()
    rmSync(root, { recursive: true, force: true })
  }
})
