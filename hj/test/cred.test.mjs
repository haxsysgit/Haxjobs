// Plan 013.6 slice 2: the HaxJobs credentials bank and the owner's `hj cred` commands, written before the code.
// The bank holds a password Hax never sees; a mask is resolved only by the helper for one host; every result is
// scrubbed; the repo path is refused; an agent's shell cannot set, show or remove a password.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { CODE_ROOT } from '../lib/code.mjs'
import {
  BANK_SCHEMA, MASK_RE, maskOf, parseMask, looksLikeMask, isValidName, normalizeHost, hostMatches,
  isDeniedHost, defaultBankPath, readBank, writeBank, setCredential, removeCredential,
  credentialList, credentialAgentList, credentialOwnerList, markCredentialUsed, checkEntry, scrubText, scrubDeep, resolveMask, assertBankPath,
} from '../lib/cred.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
const temp = (prefix = 'hj-cred-') => { const d = mkdtempSync(join(tmpdir(), prefix)); made.push(d); return d }
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const PASSWORD = 's3cret-pass!'

const entry = (over = {}) => ({
  name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: 'owner@example.com', value: PASSWORD,
  made: 'owner_set', created_at: '2026-12-16T10:00:00Z', last_used_at: null, ...over,
})
const bankWith = (...entries) => ({ schema: BANK_SCHEMA, entries: Object.fromEntries(entries.map((e) => [e.name, e])) })
const cli = (args, { home, input } = {}) => spawnSync(process.execPath, [HJ, ...args], {
  cwd: home ?? CODE_ROOT, input, encoding: 'utf8',
  env: { ...process.env, HAXJOBS_HOME: home ?? join(tmpdir(), 'hj-cred-no-home'), HJ_ROOT: '', HJ_CREDENTIALS: '' },
})
const walk = (value, fn) => {
  if (typeof value === 'string') fn(value)
  else if (Array.isArray(value)) value.forEach((v) => walk(v, fn))
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => walk(v, fn))
}

test('mask syntax and names: {{cred:name}} only, lower-case letters, digits and hyphens', () => {
  assert.equal(parseMask('{{cred:exampleco8}}'), 'exampleco8')
  assert.equal(parseMask('{{cred:example-co-apply}}'), 'example-co-apply')
  assert.match(maskOf('example-co'), MASK_RE)
  for (const bad of ['exampleco8', '{{cred:Exampleco8}}', '{{cred:exampleco8}} ', 'x {{cred:exampleco8}}', '{{cred:}}', '{{cred:a--b}}', null, 42]) assert.equal(parseMask(bad), null, String(bad))
  assert.equal(looksLikeMask('{{cred:Exampleco8}}'), true)
  assert.equal(looksLikeMask('{{ cred:exampleco8}}'), true)
  assert.equal(looksLikeMask('a normal password'), false)
  assert.equal(isValidName('exampleco8'), true)
  assert.equal(isValidName('example-co-2'), true)
  assert.equal(isValidName('Exampleco8'), false)
  assert.equal(isValidName('a'.repeat(65)), false)
})

test('hosts normalise from a host or a URL and match subdomains', () => {
  assert.equal(normalizeHost('https://www.example-site-5.test/apply?x=1'), 'example-site-5.test')
  assert.equal(normalizeHost('careers.example-site-3.test'), 'careers.example-site-3.test')
  assert.equal(normalizeHost('careers.example-site-3.test:443'), 'careers.example-site-3.test')
  assert.equal(normalizeHost('https://www.example-site-5.test./'), 'example-site-5.test')
  for (const bad of ['', 'https://', 'not a host', 'ftp://x.com', 'javascript:alert(1)']) assert.equal(normalizeHost(bad), null, String(bad))
  assert.equal(hostMatches('apply.careers.example-site-3.test', ['careers.example-site-3.test']), true)
  assert.equal(hostMatches('www.careers.example-site-3.test', ['careers.example-site-3.test']), true)
  assert.equal(hostMatches('example-site-3.test.evil.test', ['careers.example-site-3.test']), false)
  assert.equal(hostMatches('otherocs.com', ['example-site-5.test']), false)
})

test('accounts that matter are denied by code, and high-sensitivity sites by the shared registry', () => {
  for (const h of ['www.linkedin.com', 'uk.indeed.com', 'www.glassdoor.co.uk', 'www.totaljobs.com', 'mail.google.com', 'gmail.com', 'login.microsoftonline.com', 'github.com', 'www.paypal.com', 'gov.uk']) {
    assert.equal(isDeniedHost(h), true, h)
  }
  for (const h of ['careers.example-site-3.test', 'www.example-site-5.test', 'jobs.ashbyhq.com', 'jobs.example.org']) assert.equal(isDeniedHost(h), false, h)
  const registry = { sites: [{ platform: 'x', bot_sensitivity: 'high', match: [{ host: 'high.example.com' }] }, { platform: 'y', bot_sensitivity: 'low', match: [{ host: 'low.example.com' }] }] }
  assert.equal(isDeniedHost('apply.high.example.com', { registry }), true)
  assert.equal(isDeniedHost('low.example.com', { registry }), false)
})

test('a bank round-trips in its own folder with mode 600 and refuses the repository path', () => {
  const home = temp()
  const file = join(home, 'credentials.json')
  assert.deepEqual(readBank(file), { schema: BANK_SCHEMA, entries: {} })
  const bank = bankWith(entry())
  writeBank(bank, file)
  assert.deepEqual(readBank(file), bank)
  if (process.platform !== 'win32') {
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.equal(statSync(home).mode & 0o777, 0o700)
  }
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).entries.exampleco8.value, PASSWORD)
  assert.throws(() => writeBank(bank, join(CODE_ROOT, 'campaign', 'credentials.json')), /inside the repository/)
  assert.throws(() => readBank(join(CODE_ROOT, 'credentials.json')), /inside the repository/)
  assert.throws(() => assertBankPath(join(CODE_ROOT, 'hj', 'cred.json')), /inside the repository/)
})

test('set, update, remove and list: never a value in the list, and a new value clears last_used_at', () => {
  const now = new Date('2026-12-16T10:00:00Z')
  const bank = { schema: BANK_SCHEMA, entries: {} }
  const first = setCredential(bank, { name: 'exampleco8', hosts: ['https://www.careers.example-site-3.test/apply'], login: 'owner@example.com', value: PASSWORD, made: 'owner_set', now })
  assert.deepEqual(first.hosts, ['careers.example-site-3.test'])
  assert.equal(first.created_at, '2026-12-16T10:00:00Z')
  assert.equal(first.last_used_at, null)
  const later = new Date('2026-12-17T09:00:00Z')
  setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test', 'exampleco8.example'], login: null, value: 'another-pass-2', made: 'generated', now: later })
  assert.equal(bank.entries.exampleco8.created_at, '2026-12-16T10:00:00Z')
  assert.equal(bank.entries.exampleco8.value, 'another-pass-2')
  assert.equal(bank.entries.exampleco8.made, 'generated')
  assert.equal(bank.entries.exampleco8.last_used_at, null)
  bank.entries.exampleco8.last_used_at = '2026-12-16T11:00:00Z'
  setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: 'owner@example.com', value: 'another-pass-2', made: 'generated', now: later })
  assert.equal(bank.entries.exampleco8.last_used_at, '2026-12-16T11:00:00Z')
  const list = credentialList(bank)
  assert.equal(list.length, 1)
  assert.equal(list[0].value, undefined)
  assert.equal(list[0].name, 'exampleco8')
  assert.equal(JSON.stringify(list).includes('another-pass-2'), false)
  // UI-4: the owner's manager gets the note and mask too, still never the value; the agent list stays without notes.
  setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: 'owner@example.com', value: 'another-pass-2', made: 'generated', note: 'Use the careers login', now: later })
  assert.equal(credentialList(bank)[0].note, undefined)
  const owner = credentialOwnerList(bank)
  assert.equal(owner[0].note, 'Use the careers login')
  assert.equal(owner[0].mask, '{{cred:exampleco8}}')
  assert.equal(JSON.stringify(owner).includes('another-pass-2'), false)
  setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: 'owner@example.com', value: 'another-pass-2', made: 'generated', now: later })
  assert.equal(bank.entries.exampleco8.note, 'Use the careers login', 'an update with no note keeps it')
  setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: null, value: 'another-pass-2', made: 'generated', note: '', now: later })
  assert.equal(bank.entries.exampleco8.note, null, 'an empty note clears it')
  assert.throws(() => setCredential(bank, { name: 'exampleco8', hosts: ['careers.example-site-3.test'], value: 'x', note: 'n'.repeat(301) }), /at most 300/)
  assert.equal(removeCredential(bank, 'exampleco8'), true)
  assert.equal(removeCredential(bank, 'exampleco8'), false)
  assert.throws(() => setCredential(bank, { name: 'Bad', hosts: ['x.com'], value: 'x' }), /lower-case/)
  assert.throws(() => setCredential(bank, { name: 'example-co', hosts: [], value: 'x' }), /host/)
  assert.throws(() => setCredential(bank, { name: 'example-co', hosts: ['not a host'], value: 'x' }), /host/)
  assert.throws(() => setCredential(bank, { name: 'example-co', hosts: ['example-site-5.test'], value: '' }), /password/)
  assert.match(checkEntry(entry({ hosts: [] })).join(), /hosts/)
  assert.match(checkEntry(entry({ value: '' })).join(), /value/)
})

test('a bank file with a bad entry is refused without echoing its value', () => {
  const home = temp()
  const file = join(home, 'credentials.json')
  writeFileSync(file, JSON.stringify({ schema: BANK_SCHEMA, entries: { exampleco8: { ...entry(), made: 'magic' } } }))
  assert.throws(() => readBank(file), (err) => /made must be/.test(err.message) && !err.message.includes(PASSWORD))
  writeFileSync(file, '{"schema":"other","entries":{}}')
  assert.throws(() => readBank(file), /schema/)
  writeFileSync(file, 'not json')
  assert.throws(() => readBank(file), /not valid JSON/)
})

test('markCredentialUsed updates last_used_at through updateBank', () => {
  const home = temp()
  const file = join(home, 'credentials.json')
  writeBank(bankWith(entry()), file)
  const out = markCredentialUsed(file, 'exampleco8', new Date('2026-12-16T12:34:56Z'))
  assert.equal(out.found, true)
  assert.equal(readBank(file).entries.exampleco8.last_used_at, '2026-12-16T12:34:56Z')
  assert.equal(readBank(file).entries.exampleco8.value, PASSWORD)
  assert.equal(markCredentialUsed(file, 'nobody').found, false)
})

test('resolveMask: one host, not denied, a value of 8+ characters; a wrong host or missing entry is refused', () => {
  const bank = bankWith(entry(), entry({ name: 'example-co', hosts: ['example-site-5.test'], value: 'example-co-password-1', login: 'owner@example.com' }))
  const ok = resolveMask(bank, '{{cred:exampleco8}}', 'https://careers.example-site-3.test/login')
  assert.equal(ok.value, PASSWORD)
  assert.equal(ok.mask, '{{cred:exampleco8}}')
  assert.equal(ok.length, PASSWORD.length)
  assert.equal(resolveMask(bank, '{{cred:example-co}}', 'apply.example-site-5.test').name, 'example-co')
  assert.throws(() => resolveMask(bank, '{{cred:exampleco8}}', 'evil.example'), /only for careers\.example-site-3\.test/)
  assert.throws(() => resolveMask(bank, '{{cred:nope}}', 'careers.example-site-3.test'), /no credential is saved/)
  assert.throws(() => resolveMask(bank, 'plain', 'careers.example-site-3.test'), /not a credential mask/)
  assert.throws(() => resolveMask(bank, '{{cred:exampleco8}}', 'www.linkedin.com'), /never signs in or signs up/)
  assert.throws(() => resolveMask(bank, 'x {{cred:exampleco8}}', 'careers.example-site-3.test'), /not a credential mask/)
  assert.throws(() => resolveMask(bank, '{{cred:exampleco8}}', ''), /no host/)
  const deniedBank = bankWith(entry({ name: 'bad', hosts: ['www.linkedin.com'] }))
  assert.throws(() => resolveMask(deniedBank, '{{cred:bad}}', 'www.linkedin.com'), /never signs in or signs up/)
})

test('scrubber: bank values of 4+ characters come back as their mask in text and deep results; very short values stay', () => {
  const bank = bankWith(
    entry({ value: 's3cret-pass!' }),
    entry({ name: 'example-co', hosts: ['example-site-5.test'], value: 'short' }),
    entry({ name: 'odd', hosts: ['odd.example'], value: 'a+b(c)[d]?' }),
  )
  assert.equal(scrubText('got s3cret-pass! and a+b(c)[d]? here', bank), 'got {{cred:exampleco8}} and {{cred:odd}} here')
  assert.equal(scrubText('short is not scrubbed', bank), '{{cred:example-co}} is not scrubbed', 'a short bank password is scrubbed too')
  const tiny = bankWith(entry({ name: 'pin', hosts: ['pin.example'], value: '123' }))
  assert.equal(scrubText('123 is not scrubbed', tiny), '123 is not scrubbed', 'values under four characters are left alone')
  assert.equal(scrubText('s3cret-pass!s3cret-pass!', bank), '{{cred:exampleco8}}{{cred:exampleco8}}')
  assert.equal(scrubText('no match', bank), 'no match')
  const deep = scrubDeep({ text: 'my password is s3cret-pass!', list: ['x', 'a+b(c)[d]?'], nested: { error: 'bad s3cret-pass!' }, n: 4 }, bank)
  assert.equal(deep.text, 'my password is {{cred:exampleco8}}')
  assert.equal(deep.list[1], '{{cred:odd}}')
  assert.equal(deep.nested.error, 'bad {{cred:exampleco8}}')
  assert.equal(deep.n, 4)
  const none = { schema: BANK_SCHEMA, entries: {} }
  assert.equal(scrubText('s3cret-pass!', none), 's3cret-pass!')
})

test('hj cred list shows names, hosts and logins, never a value; --json is safe too', () => {
  const home = temp()
  writeBank(bankWith(entry()), join(home, 'credentials.json'))
  const r = cli(['cred', 'list'], { home })
  assert.equal(r.status, 0, r.stderr)
  assert.match(r.stdout, /\{\{cred:exampleco8\}\}/)
  assert.match(r.stdout, /careers\.example-site-3\.test/)
  assert.match(r.stdout, /owner@example\.com/)
  assert.equal(r.stdout.includes(PASSWORD), false)
  const j = cli(['cred', 'list', '--json'], { home })
  assert.equal(j.status, 0, j.stderr)
  const parsed = JSON.parse(j.stdout)
  assert.equal(parsed.entries[0].name, 'exampleco8')
  assert.equal(parsed.entries[0].value, undefined)
  assert.equal(j.stdout.includes(PASSWORD), false)
  const empty = cli(['cred', 'list'], { home: temp() })
  assert.equal(empty.status, 0)
  assert.match(empty.stdout, /No credentials saved yet/)
})

test('hj cred set, show and remove refuse an agent shell without a terminal, and write nothing', () => {
  const home = temp()
  const file = join(home, 'credentials.json')
  writeBank(bankWith(entry()), file)
  const before = readFileSync(file, 'utf8')
  const set = cli(['cred', 'set', 'example-co', '--host', 'example-site-5.test'], { home, input: 'secret-password!\n' })
  assert.equal(set.status, 1)
  assert.match(set.stderr, /needs a terminal|terminal/)
  assert.equal(set.stdout.includes('secret-password!'), false)
  assert.equal(readFileSync(file, 'utf8'), before)
  const show = cli(['cred', 'show', 'exampleco8'], { home })
  assert.equal(show.status, 1)
  assert.match(show.stderr, /terminal/)
  assert.equal(show.stdout.includes(PASSWORD), false)
  assert.equal(show.stderr.includes(PASSWORD), false)
  const remove = cli(['cred', 'remove', 'exampleco8'], { home })
  assert.equal(remove.status, 1)
  assert.match(remove.stderr, /terminal/)
  assert.equal(readFileSync(file, 'utf8'), before)
})

test('hj cred list reads the dev bank when HAXJOBS_HOME points there, and nothing is created for an unknown name', () => {
  const home = temp('hj-cred-derived-')
  const file = join(home, 'credentials.json')
  writeBank(bankWith(entry({ name: 'example-co', hosts: ['example-site-5.test'] })), file)
  assert.equal(defaultBankPath({ home, platform: 'linux' }), join(home, 'credentials.json'))
  const r = cli(['cred', 'list'], { home })
  assert.match(r.stdout, /\{\{cred:example-co\}\}/)
  assert.equal(r.stdout.includes(PASSWORD), false)
})


test('Plan 042 S7: the model-facing saved-login list masks the login and never holds a password', () => {
  const bank = bankWith(entry())
  const list = credentialAgentList(bank)
  assert.equal(list.length, 1)
  assert.equal(list[0].login_masked, true)
  assert.match(list[0].login, /^o\*\*\*r@e\*\*\*e\.com$/)
  assert.equal(JSON.stringify(list).includes('owner@example.com'), false)
  assert.equal(JSON.stringify(list).includes(PASSWORD), false)
  assert.equal(credentialOwnerList(bank)[0].login, 'owner@example.com', 'the owner screen still sees the real login')
})
