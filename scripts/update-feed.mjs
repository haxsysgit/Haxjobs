#!/usr/bin/env node
// scripts/update-feed.mjs: one-command update signing key and release feed setup for Plan 044.
//
//   node scripts/update-feed.mjs setup [--key-dir <dir>] [--public-out <path>] [--no-secret]
//                                      [--repo haxsysgit/Haxjobs] [--secret-name HAXJOBS_UPDATE_SIGNING_KEY]
//       Makes an Ed25519 key pair if there is none (private key outside the repository, mode 600), copies the public
//       key into the app (harness/dsh/update-public.pub) and stores the private key as the GitHub Actions secret.
//       It never prints the private key and never overwrites an existing different public key.
//
//   node scripts/update-feed.mjs sign --version <version> --archive <tar.gz> --says "<what is new>" [--says ...]
//                                      [--released YYYY-MM-DD] [--url <archive url>] [--key-file <pem>]
//                                      [--public-key <pem>] [--out-dir <dir>]
//       Writes haxjobs-update-feed.json and its Ed25519 signature haxjobs-update-feed.json.sig for one release archive.
//       The private key comes from --key-file, the HAXJOBS_UPDATE_SIGNING_KEY environment variable, or the default
//       key folder. The feed bytes are signed exactly as written.
//
//   node scripts/update-feed.mjs verify --feed <json> [--signature <sig>] [--public-key <pem>]
//       Checks a feed signature with the public key; the signature defaults to <feed>.sig and the key to
//       harness/dsh/update-public.pub.
//
//   node scripts/update-feed.mjs sign-file --file <path> [--out <path>] [--key-file <pem>]
//   node scripts/update-feed.mjs verify-file --file <path> [--signature <path>] [--public-key <pem>]
//       Signs or checks any release file (for example SHA256SUMS) with the same Ed25519 key and public key. The
//       signature defaults to <file>.sig and is base64 text.
//
// Run from anywhere in the product checkout. The private key is owned by the release owner and stays out of Git,
// releases and chat.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_KEY_DIR = join(homedir(), '.config', 'haxjobs', 'release')
const PRIVATE_NAME = 'haxjobs-update-signing.pem'
const PUBLIC_NAME = 'haxjobs-update-public.pub'
const DEFAULT_PUBLIC_OUT = join(REPO, 'harness', 'dsh', 'update-public.pub')
const SECRET_NAME = 'HAXJOBS_UPDATE_SIGNING_KEY'
const DEFAULT_REPO = 'haxsysgit/Haxjobs'
const VERSION = /^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/

const argv = process.argv.slice(2)
const command = argv[0] ?? 'help'
const has = (name) => argv.includes(name)
const flag = (name, fallback = null) => {
  const at = argv.indexOf(name)
  return at >= 0 && argv[at + 1] && !argv[at + 1].startsWith('--') ? argv[at + 1] : fallback
}
const flags = (name) => argv.flatMap((value, i) => (value === name && argv[i + 1] && !argv[i + 1].startsWith('--') ? [argv[i + 1]] : []))
const sameKey = (privatePem, publicPem) => createPublicKey(createPrivateKey(privatePem)).export({ type: 'spki', format: 'der' }).equals(createPublicKey(publicPem).export({ type: 'spki', format: 'der' }))
const fingerprint = (publicPem) => createHash('sha256').update(createPublicKey(publicPem).export({ type: 'spki', format: 'der' })).digest('hex').slice(0, 16)
const fail = (message) => { console.error(`update-feed: ${message}`); process.exit(1) }

function setup() {
  const keyDir = resolve(flag('--key-dir') ?? process.env.HAXJOBS_RELEASE_KEY_DIR ?? DEFAULT_KEY_DIR)
  const publicOut = resolve(flag('--public-out') ?? DEFAULT_PUBLIC_OUT)
  const repo = flag('--repo', DEFAULT_REPO)
  const secretName = flag('--secret-name', SECRET_NAME)
  const privatePath = join(keyDir, PRIVATE_NAME)
  const publicPath = join(keyDir, PUBLIC_NAME)
  mkdirSync(keyDir, { recursive: true, mode: 0o700 })
  try { chmodSync(keyDir, 0o700) } catch { /* best effort */ }
  let made = false
  if (!existsSync(privatePath)) {
    const pair = generateKeyPairSync('ed25519')
    writeFileSync(privatePath, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 })
    writeFileSync(publicPath, pair.publicKey.export({ type: 'spki', format: 'pem' }), { mode: 0o644 })
    made = true
  }
  try { chmodSync(privatePath, 0o600) } catch { /* best effort */ }
  const privatePem = readFileSync(privatePath, 'utf8')
  const privateKey = createPrivateKey(privatePem)
  const publicPem = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  if (!existsSync(publicPath)) writeFileSync(publicPath, publicPem, { mode: 0o644 })
  else if (!sameKey(privatePem, readFileSync(publicPath, 'utf8'))) fail(`the public key at ${publicPath} does not match the private key at ${privatePath}; move the old public key aside before rotating`)
  if (existsSync(publicOut)) {
    if (!sameKey(privatePem, readFileSync(publicOut, 'utf8'))) fail(`the public key at ${publicOut} does not match the private key; move it aside before rotating`)
  } else {
    mkdirSync(dirname(publicOut), { recursive: true })
    writeFileSync(publicOut, publicPem, { mode: 0o644 })
  }
  let secret = 'skipped'
  if (!has('--no-secret')) {
    if (process.env.GITHUB_ACTIONS) fail('do not run setup inside GitHub Actions; run it on the release owner machine')
    const set = spawnSync('gh', ['secret', 'set', secretName, '-R', repo], { input: privatePem, encoding: 'utf8' })
    if (set.error) fail(`could not run gh to set the secret: ${set.error.message}`)
    if (set.status !== 0) fail(`gh could not set ${secretName}: ${(set.stderr || set.stdout || 'no reason given').trim().slice(0, 300)}`)
    secret = `set as ${secretName} in ${repo}`
  }
  console.log(`${made ? 'Made' : 'Using existing'} update signing key at ${privatePath} (private, keep it backed up).`)
  console.log(`Public key: ${publicPath} and ${publicOut} (fingerprint ${fingerprint(publicPem)}).`)
  console.log(`GitHub Actions secret: ${secret}.`)
  console.log('Next: sign a feed with: node scripts/update-feed.mjs sign --version <version> --archive <tar.gz> --says "<what is new>"')
}

function signFeed() {
  const version = flag('--version')
  const archive = flag('--archive')
  if (!version || !VERSION.test(version)) fail('use --version <version>, for example 0.2.1')
  if (!archive) fail('use --archive <release archive.tar.gz>')
  const says = flags('--says').map((line) => line.trim()).filter(Boolean)
  if (!says.length) fail('use at least one --says "<what is new>"')
  const released = flag('--released', new Date().toISOString().slice(0, 10))
  if (!DATE.test(released)) fail('--released must be YYYY-MM-DD')
  const archivePath = resolve(archive)
  if (!existsSync(archivePath)) fail(`the archive does not exist: ${archivePath}`)
  const bytes = readFileSync(archivePath)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const url = flag('--url') ?? `https://github.com/${DEFAULT_REPO}/releases/download/v${version}/haxjobs-linux-x64-${version}.tar.gz`
  const keyFile = flag('--key-file') ?? join(flag('--key-dir') ?? process.env.HAXJOBS_RELEASE_KEY_DIR ?? DEFAULT_KEY_DIR, PRIVATE_NAME)
  let privatePem
  if (process.env.HAXJOBS_UPDATE_SIGNING_KEY?.trim()) privatePem = process.env.HAXJOBS_UPDATE_SIGNING_KEY
  else {
    if (!existsSync(keyFile)) fail(`no signing key at ${keyFile}; run setup or pass --key-file or HAXJOBS_UPDATE_SIGNING_KEY`)
    privatePem = readFileSync(keyFile, 'utf8')
  }
  let privateKey
  try { privateKey = createPrivateKey(privatePem) } catch (error) { fail(`the signing key could not be read: ${error.message}`) }
  const derivedPublic = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  const publicKeyFile = flag('--public-key')
  const shippedKey = existsSync(DEFAULT_PUBLIC_OUT) ? readFileSync(DEFAULT_PUBLIC_OUT, 'utf8') : null
  const checkKey = publicKeyFile ? readFileSync(resolve(publicKeyFile), 'utf8') : shippedKey
  if (checkKey && !sameKey(privatePem, checkKey)) fail('the signing key does not match the shipped public key; a feed signed with it would be refused')
  const feed = { schema: 'haxjobs.update/1', version, released, says, artifacts: { 'linux-x64': { url, sha256, size: bytes.length } } }
  const feedText = `${JSON.stringify(feed, null, 2)}\n`
  const feedBytes = Buffer.from(feedText, 'utf8')
  const signature = `${sign(null, feedBytes, privateKey).toString('base64')}\n`
  if (!verify(null, feedBytes, createPublicKey(derivedPublic), Buffer.from(signature.trim(), 'base64'))) fail('the signature did not verify after signing')
  const outDir = resolve(flag('--out-dir') ?? process.cwd())
  mkdirSync(outDir, { recursive: true })
  const feedPath = join(outDir, 'haxjobs-update-feed.json')
  const sigPath = join(outDir, 'haxjobs-update-feed.json.sig')
  writeFileSync(feedPath, feedBytes)
  writeFileSync(sigPath, signature)
  console.log(`Wrote ${feedPath} and ${sigPath}.`)
  console.log(`HaxJobs ${version}: archive ${bytes.length} bytes, sha256 ${sha256}.`)
  console.log(`Artifact URL: ${url}`)
  console.log(`Signature verified with public key fingerprint ${fingerprint(derivedPublic)}.`)
}

function signFile() {
  const file = flag('--file')
  if (!file) fail('use --file <path>')
  const source = resolve(file)
  if (!existsSync(source)) fail(`the file does not exist: ${source}`)
  const keyFile = flag('--key-file') ?? join(flag('--key-dir') ?? process.env.HAXJOBS_RELEASE_KEY_DIR ?? DEFAULT_KEY_DIR, PRIVATE_NAME)
  let privatePem
  if (process.env.HAXJOBS_UPDATE_SIGNING_KEY?.trim()) privatePem = process.env.HAXJOBS_UPDATE_SIGNING_KEY
  else {
    if (!existsSync(keyFile)) fail(`no signing key at ${keyFile}; run setup or pass --key-file or HAXJOBS_UPDATE_SIGNING_KEY`)
    privatePem = readFileSync(keyFile, 'utf8')
  }
  let privateKey
  try { privateKey = createPrivateKey(privatePem) } catch (error) { fail(`the signing key could not be read: ${error.message}`) }
  const shippedKey = existsSync(DEFAULT_PUBLIC_OUT) ? readFileSync(DEFAULT_PUBLIC_OUT, 'utf8') : null
  const publicKeyFile = flag('--public-key')
  const checkKey = publicKeyFile ? readFileSync(resolve(publicKeyFile), 'utf8') : shippedKey
  if (checkKey && !sameKey(privatePem, checkKey)) fail('the signing key does not match the shipped public key; the signature would be refused')
  const bytes = readFileSync(source)
  const signature = `${sign(null, bytes, privateKey).toString('base64')}\n`
  const derivedPublic = createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  if (!verify(null, bytes, createPublicKey(derivedPublic), Buffer.from(signature.trim(), 'base64'))) fail('the signature did not verify after signing')
  const out = resolve(flag('--out') ?? `${source}.sig`)
  writeFileSync(out, signature)
  console.log(`Signed ${source} with public key fingerprint ${fingerprint(derivedPublic)}; wrote ${out}.`)
}

function verifyFile() {
  const file = flag('--file')
  if (!file) fail('use --file <path>')
  const source = resolve(file)
  const sigPath = resolve(flag('--signature') ?? `${source}.sig`)
  const publicPath = resolve(flag('--public-key') ?? DEFAULT_PUBLIC_OUT)
  if (!existsSync(source)) fail(`the file does not exist: ${source}`)
  if (!existsSync(sigPath)) fail(`the signature does not exist: ${sigPath}`)
  if (!existsSync(publicPath)) fail(`the public key does not exist: ${publicPath}`)
  let ok = false
  try { ok = verify(null, readFileSync(source), createPublicKey(readFileSync(publicPath, 'utf8')), Buffer.from(readFileSync(sigPath, 'utf8').trim(), 'base64')) } catch { ok = false }
  if (!ok) fail(`the signature is not valid for the public key at ${publicPath}`)
  console.log(`signature ok: ${source} (public key ${fingerprint(readFileSync(publicPath, 'utf8'))})`)
}

function verifyFeed() {
  const feed = flag('--feed')
  if (!feed) fail('use --feed <haxjobs-update-feed.json>')
  const feedPath = resolve(feed)
  const sigPath = resolve(flag('--signature') ?? `${feedPath}.sig`)
  const publicPath = resolve(flag('--public-key') ?? DEFAULT_PUBLIC_OUT)
  if (!existsSync(feedPath)) fail(`the feed does not exist: ${feedPath}`)
  if (!existsSync(sigPath)) fail(`the signature does not exist: ${sigPath}`)
  if (!existsSync(publicPath)) fail(`the public key does not exist: ${publicPath}`)
  const bytes = readFileSync(feedPath)
  let ok = false
  try { ok = verify(null, bytes, createPublicKey(readFileSync(publicPath, 'utf8')), Buffer.from(readFileSync(sigPath, 'utf8').trim(), 'base64')) } catch { ok = false }
  if (!ok) fail(`the signature is not valid for the public key at ${publicPath}`)
  let parsed
  try { parsed = JSON.parse(bytes.toString('utf8')) } catch { fail('the feed is not valid JSON') }
  if (parsed.schema !== 'haxjobs.update/1' || !VERSION.test(String(parsed.version ?? '')) || !parsed.artifacts?.['linux-x64']?.url || !/^[a-f0-9]{64}$/i.test(parsed.artifacts['linux-x64'].sha256 ?? '')) fail('the feed is not a valid haxjobs.update/1 feed')
  console.log(`signature ok: ${parsed.version}, ${parsed.artifacts['linux-x64'].url} (public key ${fingerprint(readFileSync(publicPath, 'utf8'))})`)
}

try {
  if (command === 'setup') setup()
  else if (command === 'sign') signFeed()
  else if (command === 'verify') verifyFeed()
  else if (command === 'sign-file') signFile()
  else if (command === 'verify-file') verifyFile()
  else console.log('update-feed: use setup, sign, verify, sign-file or verify-file (see the comments at the top of scripts/update-feed.mjs)')
} catch (error) {
  fail(error.message)
}
