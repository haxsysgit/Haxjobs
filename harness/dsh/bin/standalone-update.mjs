#!/usr/bin/env node
// Standalone updater for a packaged HaxJobs install (Plan 044). It works on a data folder that holds version
// folders and a current link, using a haxjobs.update/1 release feed and a digest-checked release archive.
//
//   node standalone-update.mjs check --feed <url> --data <folder> [--allow-local] [--public-key <file>] [--json]
//   node standalone-update.mjs apply --feed <url> --data <folder> [--allow-local] [--public-key <file>] [--force] [--json]
//   node standalone-update.mjs rollback --data <folder> [--force] [--json]
//   node standalone-update.mjs status --data <folder> [--json]
//
// Layout: <data>/current links to versions/<version>; <data>/previous names the last version; each version folder
// has a VERSION file and a haxjobs launcher. A running app leaves <data>/open.json (or HAXJOBS_OPEN_MARKER); apply
// and rollback refuse while it exists, unless --force. Feeds and archives must use https; plain http is allowed only
// for 127.0.0.1 or localhost with --allow-local, for tests and local rehearsals.
//
// With --public-key <pem file> the updater also requires a valid Ed25519 signature of the exact feed response bytes at
// <feed-url>.sig (base64). Without the option the feed is trusted over HTTPS alone, which is useful only for a local
// trial; a production feed should ship with a public key.
import { createHash, createPublicKey, verify } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync, chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, renameSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const PLATFORM = 'linux-x64'
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i

const argv = process.argv.slice(2)
const command = argv[0] || 'help'
const has = (name) => argv.includes(name)
const flag = (name, fallback = null) => {
  const at = argv.indexOf(name)
  return at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--') ? argv[at + 1] : fallback
}
const asJson = has('--json')
const allowLocal = has('--allow-local')
const force = has('--force')
const rawData = flag('--data')
const data = rawData ? resolve(rawData) : ''
const publicKeyFile = flag('--public-key')
const versionsDir = data ? join(data, 'versions') : ''
const currentLink = data ? join(data, 'current') : ''
const previousFile = data ? join(data, 'previous') : ''
const historyFile = data ? join(data, 'history.jsonl') : ''
const marker = data ? (process.env.HAXJOBS_OPEN_MARKER || join(data, 'open.json')) : ''

function fail(message) {
  console.error(`standalone-update: ${message}`)
  process.exit(1)
}
function say(message) {
  if (!asJson) console.log(message)
}
function needData() {
  if (!data) fail('use --data <folder>')
}
function compareVersions(a, b) {
  const parse = (value) => String(value).replace(/^v/, '').split('-')[0].split('.').map(Number)
  const pa = parse(a)
  const pb = parse(b)
  for (let i = 0; i < 3; i += 1) {
    const difference = (pa[i] || 0) - (pb[i] || 0)
    if (difference) return difference
  }
  return String(a).localeCompare(String(b))
}
function readCurrent() {
  try { return readlinkSync(currentLink).replace(/^versions\//, '') } catch { return null }
}
function readPrevious() {
  try { return readFileSync(previousFile, 'utf8').trim() || null } catch { return null }
}
function installedVersions() {
  try {
    return readdirSync(versionsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && VERSION.test(entry.name))
      .map((entry) => entry.name)
      .sort(compareVersions)
  } catch { return [] }
}
function localUrl(url, what) {
  const host = url.hostname
  const local = host === '127.0.0.1' || host === 'localhost'
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local && allowLocal)) {
    throw new Error(`the ${what} must use https unless --allow-local is given for 127.0.0.1 or localhost`)
  }
}
function switchCurrent(version) {
  const folder = join(versionsDir, version)
  if (!existsSync(join(folder, 'VERSION')) || !existsSync(join(folder, 'haxjobs'))) {
    throw new Error(`version ${version} is not a usable HaxJobs release`)
  }
  const next = join(data, `.current-${process.pid}`)
  rmSync(next, { force: true })
  symlinkSync(`versions/${version}`, next)
  renameSync(next, currentLink)
}
function safeToChange() {
  if (existsSync(marker) && !force) {
    throw new Error(`HaxJobs is open (${marker} exists); close it or use --force`)
  }
}
async function fetchFeed(feedUrl, { publicKey = null } = {}) {
  let url
  try { url = new URL(feedUrl) } catch { throw new Error(`the feed URL is not valid: ${feedUrl}`) }
  localUrl(url, 'feed')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`the feed returned HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (publicKey) {
    const signatureUrl = new URL(url.href)
    signatureUrl.pathname += '.sig'
    localUrl(signatureUrl, 'signature')
    const signatureResponse = await fetch(signatureUrl)
    if (!signatureResponse.ok) throw new Error(`the feed signature is missing (HTTP ${signatureResponse.status})`)
    const encoded = (await signatureResponse.text()).trim()
    let signature
    try { signature = Buffer.from(encoded, 'base64') } catch { throw new Error('the feed signature is not valid base64') }
    let valid = false
    try { valid = verify(null, bytes, publicKey, signature) } catch { valid = false }
    if (!valid) throw new Error('the feed signature is invalid for the public key')
  }
  let feed
  try { feed = JSON.parse(bytes.toString('utf8')) } catch { throw new Error('the feed is not valid JSON') }
  if (feed.schema !== 'haxjobs.update/1' || typeof feed.version !== 'string' || !VERSION.test(feed.version) || !feed.artifacts?.[PLATFORM]) {
    throw new Error('the feed is not a haxjobs.update/1 feed with a linux-x64 artifact')
  }
  return { feed, feedUrl: url }
}
async function download(artifact, feedUrl) {
  let url
  try { url = new URL(artifact.url, feedUrl) } catch { throw new Error(`the artifact URL is not valid: ${artifact.url}`) }
  localUrl(url, 'artifact')
  if (!/^[a-f0-9]{64}$/i.test(artifact.sha256 ?? '')) throw new Error('the feed has no valid sha256 for the artifact')
  const response = await fetch(url)
  if (!response.ok) throw new Error(`the artifact returned HTTP ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (artifact.size && bytes.length !== artifact.size) throw new Error(`size mismatch: got ${bytes.length}, expected ${artifact.size}`)
  const digest = createHash('sha256').update(bytes).digest('hex')
  if (digest !== artifact.sha256.toLowerCase()) throw new Error(`sha256 mismatch: got ${digest}, expected ${artifact.sha256}`)
  return bytes
}

async function main() {
  if (command === 'status') {
    needData()
    const current = readCurrent()
    const previous = readPrevious()
    const out = { current, previous, versions: installedVersions() }
    if (asJson) console.log(JSON.stringify(out))
    else console.log(`current: ${current ?? 'none'}\nprevious: ${previous ?? 'none'}\nversions: ${out.versions.join(', ') || 'none'}`)
    return
  }
  if (command === 'check' || command === 'apply') {
    needData()
    const feedUrl = flag('--feed')
    if (!feedUrl) fail('use --feed <url>')
    let publicKey = null
    if (publicKeyFile) {
      try {
        publicKey = createPublicKey(readFileSync(resolve(publicKeyFile), 'utf8'))
      } catch (error) {
        fail(`the public key could not be read: ${error.message}`)
      }
    }
    const { feed, feedUrl: resolved } = await fetchFeed(feedUrl, { publicKey })
    const current = readCurrent()
    const update = !current || compareVersions(feed.version, current) > 0
    if (command === 'check') {
      const out = { current, latest: feed.version, update, says: feed.says || [], artifact: feed.artifacts[PLATFORM] }
      if (asJson) console.log(JSON.stringify(out))
      else console.log(update ? `update available: ${current ?? 'none'} -> ${feed.version}` : `up to date: ${current}`)
      return
    }
    if (!update) {
      if (asJson) console.log(JSON.stringify({ status: 'up-to-date', current }))
      else console.log(`up to date: ${current}`)
      return
    }
    safeToChange()
    const artifact = feed.artifacts[PLATFORM]
    say(`downloading ${feed.version}...`)
    const bytes = await download(artifact, resolved)
    const staging = mkdtempSync(join(tmpdir(), 'haxjobs-update-'))
    try {
      const archive = join(staging, 'release.tar.gz')
      writeFileSync(archive, bytes)
      const unpacked = join(staging, 'unpacked')
      mkdirSync(unpacked, { recursive: true })
      const tar = spawnSync('tar', ['-xzf', archive, '-C', unpacked], { encoding: 'utf8' })
      if (tar.status !== 0) throw new Error(`could not unpack the release: ${(tar.stderr || '').trim()}`)
      const versionFile = join(unpacked, 'VERSION')
      if (!existsSync(versionFile)) throw new Error('the release has no VERSION file')
      const version = readFileSync(versionFile, 'utf8').trim()
      if (version !== feed.version) throw new Error(`release VERSION is ${version}, feed says ${feed.version}`)
      if (!existsSync(join(unpacked, 'haxjobs'))) throw new Error('the release has no haxjobs launcher')
      const target = join(versionsDir, feed.version)
      if (existsSync(target)) throw new Error(`version ${feed.version} is already installed`)
      mkdirSync(versionsDir, { recursive: true })
      renameSync(unpacked, target)
      chmodSync(join(target, 'haxjobs'), 0o755)
      const previous = readCurrent()
      if (previous) writeFileSync(previousFile, `${previous}\n`)
      switchCurrent(feed.version)
      appendFileSync(historyFile, JSON.stringify({ at: new Date().toISOString(), how: 'update', from: previous, to: feed.version }) + '\n')
      if (asJson) console.log(JSON.stringify({ status: 'updated', from: previous, to: feed.version }))
      else console.log(`updated: ${previous ?? 'none'} -> ${feed.version}; previous kept: ${previous ?? 'none'}`)
    } finally {
      rmSync(staging, { recursive: true, force: true })
    }
    return
  }
  if (command === 'rollback') {
    needData()
    safeToChange()
    const current = readCurrent()
    const previous = readPrevious()
    if (!previous) fail('there is no previous version to roll back to')
    if (!existsSync(join(versionsDir, previous, 'VERSION'))) fail(`previous version ${previous} is missing`)
    switchCurrent(previous)
    writeFileSync(previousFile, `${current ?? ''}\n`)
    appendFileSync(historyFile, JSON.stringify({ at: new Date().toISOString(), how: 'rollback', from: current, to: previous }) + '\n')
    if (asJson) console.log(JSON.stringify({ status: 'rolled-back', from: current, to: previous }))
    else console.log(`rolled back: ${current} -> ${previous}`)
    return
  }
  fail('use check, apply, rollback or status')
}

main().catch((error) => fail(error.message))
