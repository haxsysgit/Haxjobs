// Plan 053b slice 5: a numbered copy of Hax in its own folder and its own process, on a private copy of the open
// person's folder and chats. The live version, live person folder, live DSH profile and app/history.jsonl are the same
// before and after make, start and remove, byte for byte.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { dshApp } from '../../bin/dsh-app.mjs'
import { dshFolderName } from '../../bin/chat-store.mjs'
import { copyCode, listCopies, makeCreatorCopy, removeCopy, startCopy, startPlan, unlockTree, CODE } from '../../bin/creator-copy.mjs'
import { readChats } from '../../../../hj/lib/dsh-chats.mjs'
import { runsOf } from '../../../../hj/lib/runs.mjs'
import { digestTree, makeLive, OTHER_ID, PERSON_ID, tempHome, writeChat } from './creator-fixture.mjs'

function liveDigest(live) {
  return {
    version: digestTree(live.versionPath),
    profile: digestTree(join(live.liveDshHome, 'profiles', 'Haxjobs')),
    person: digestTree(live.person),
    appHome: digestTree(live.appHome),
    history: readFileSync(join(live.runtime, 'app', 'history.jsonl'), 'utf8'),
  }
}

const testEnv = () => ({ PATH: process.env.PATH ?? '/usr/bin:/bin' })

function waitFor(child, pattern, timeoutMs = 15000) {
  return new Promise((done, fail) => {
    let text = ''
    const timer = setTimeout(() => fail(new Error(`timed out waiting for ${pattern}:\n${text}`)), timeoutMs)
    const onData = (chunk) => { text += String(chunk); if (pattern.test(text)) { clearTimeout(timer); done(text) } }
    child.stdout?.on('data', onData)
    child.stderr?.on('data', onData)
    child.once('exit', (code) => { if (!pattern.test(text)) { clearTimeout(timer); fail(new Error(`the copy process exited (${code}) before it was ready:\n${text}`)) } })
  })
}

function waitExit(child, timeoutMs = 15000) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve()
  return new Promise((done) => {
    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL') } catch { try { child.kill('SIGKILL') } catch { /* gone */ } } }, timeoutMs)
    child.once('exit', () => { clearTimeout(timer); done() })
  })
}

test('a numbered copy has its own folder, number, profile and home, and holds the record and chats without mail, secrets, credentials, approvals, permissions, browser, watching or other people', () => {
  const root = tempHome('haxjobs-copy-')
  try {
    const live = makeLive(root)
    // The live app home holds one created guide and one shipped skill; only the created guide belongs in the copy.
    const liveGuide = join(live.appHome, '.agents', 'skills', 'my-guide')
    mkdirSync(join(liveGuide, 'notes'), { recursive: true })
    writeFileSync(join(liveGuide, 'SKILL.md'), '---\nname: my-guide\ndescription: Made-up guide.\n---\n\nA made-up guide.\n')
    writeFileSync(join(liveGuide, 'notes', 'one.md'), 'Guide note\n')
    mkdirSync(join(live.appHome, '.agents', 'skills', 'assess'), { recursive: true })
    writeFileSync(join(live.appHome, '.agents', 'skills', 'assess', 'SKILL.md'), 'shipped copy\n')
    writeFileSync(join(live.appHome, '.agents', 'shipped-skills.json'), `${JSON.stringify({ schema: 'haxjobs.shipped-skills/1', version: 'test', updated_at: '2027-01-02T00:00:00.000Z', skills: ['assess'] }, null, 2)}\n`)
    mkdirSync(join(live.person, '.claude', 'skills', 'old-claude'), { recursive: true })
    writeFileSync(join(live.person, '.claude', 'skills', 'old-claude', 'SKILL.md'), '# An old Claude note\n')
    const before = liveDigest(live)
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    assert.equal(copy.dir, join(live.runtime, 'creator', '1'))
    assert.equal(copy.dir.startsWith(join(live.runtime, 'app')), false, 'the copy is never under app/')
    assert.equal(copy.number, 1)
    assert.equal(copy.port, 3301)
    assert.equal(copy.profile, 'HaxjobsCreator1')
    assert.equal(copy.person, PERSON_ID)
    for (const at of ['code', 'home', 'dsh-home', 'os-home']) assert.equal(existsSync(join(copy.dir, at)), true, `${at} exists`)
    assert.equal(existsSync(join(copy.dir, 'code', 'harness', 'dsh', 'bin', 'serve.mjs')), true)
    assert.equal(existsSync(join(copy.dir, 'code', 'haxjobs-version.json')), false, 'the copy is working code, not a locked version')
    assert.equal(existsSync(join(live.runtime, 'app', '2')), false, 'no copy is made under app/')
    assert.deepEqual(listCopies({ runtime: live.runtime, env: {} }).map((c) => c.number), [1])

    const marker = JSON.parse(readFileSync(join(copy.dir, 'creator-copy.json'), 'utf8'))
    assert.equal(marker.schema, 'haxjobs.creator-copy/1')
    assert.equal(marker.number, 1)
    assert.equal(marker.person, PERSON_ID)
    assert.equal(marker.profile, copy.profile)
    assert.equal(marker.port, 3301)
    assert.deepEqual(marker.channels, { browser: false, mail: false, sending: false, watching: false })
    assert.ok(marker.stripped.includes('campaign/mail'))
    assert.ok(marker.stripped.includes('.agents/skills'))
    assert.ok(marker.stripped.includes('.claude/skills'))

    // The copy's own profile points at the copy's own code and loads the real HaxJobs and Hax bundles.
    const profileDir = join(copy.dir, 'dsh-home', 'profiles', copy.profile)
    const pkg = JSON.parse(readFileSync(join(profileDir, 'package.json'), 'utf8'))
    assert.equal(pkg.name, `dsh-profile-${copy.profile}`)
    assert.ok(pkg.dsh.profile.bundles.includes('@haxsys/dsh-haxjobs'))
    assert.ok(pkg.dsh.profile.bundles.includes('@haxsys/dsh-hax'))
    assert.equal(Object.values(pkg.dependencies).every((v) => v.startsWith(`link:${join(copy.dir, 'code')}`)), true, 'profile links point at the copy code')
    const linked = join(profileDir, 'node_modules', '@haxsys', 'dsh-haxjobs')
    assert.equal(lstatSync(linked).isSymbolicLink(), true)
    assert.equal(realpathSync(linked), join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs'))
    const livePkg = JSON.parse(readFileSync(join(live.liveDshHome, 'profiles', 'Haxjobs', 'package.json'), 'utf8'))
    assert.equal(Object.values(livePkg.dependencies)[0].startsWith(`link:${live.versionPath}`), true, 'the live profile is unchanged')

    // The copy's own patch: no browser, no site_fill, no watch, a read-only sandbox and the copy gate.
    const patch = readFileSync(join(copy.dir, 'copy.patch.yml'), 'utf8')
    assert.match(patch, /- id: mcp-browser\n\s+name: '@deepseek-ai\/dsh-mcp-client'\n\s+disabled: true/)
    assert.match(patch, /- id: mcp-browser-owner\n\s+name: '@deepseek-ai\/dsh-mcp-client'\n\s+disabled: true/)
    assert.match(patch, /- id: hj-sites\n\s+disabled: true/)
    assert.match(patch, /watchSchedule: false/)
    assert.match(patch, /permissionPreset: read-only/)
    assert.match(patch, /sandbox: read-only/)
    assert.match(patch, /id: copy-label/)
    assert.match(patch, /id: creator-guard/)

    // The private home holds the open person alone, with the record, notes, plugins and chats.
    const home = copy.home
    const settings = JSON.parse(readFileSync(join(home, 'haxjobs.json'), 'utf8'))
    assert.deepEqual(settings.people.map((p) => p.id), [PERSON_ID])
    assert.equal(settings.open, PERSON_ID)
    assert.deepEqual(readdirSync(join(home, 'people')).sort(), [PERSON_ID])
    assert.deepEqual(readdirSync(join(home, 'sessions')).sort(), [PERSON_ID])
    assert.equal(existsSync(join(home, 'people', OTHER_ID)), false, 'another person is never copied')
    for (const at of ['authority', 'backups', 'secrets', 'credentials.json']) assert.equal(existsSync(join(home, at)), false, `${at} is not copied`)
    const person = join(home, 'people', PERSON_ID)
    assert.equal(readFileSync(join(person, 'campaign', 'timeline.jsonl'), 'utf8'), readFileSync(join(live.person, 'campaign', 'timeline.jsonl'), 'utf8'))
    assert.equal(readFileSync(join(person, 'model', 'build.json'), 'utf8'), readFileSync(join(live.person, 'model', 'build.json'), 'utf8'))
    assert.equal(existsSync(join(person, '.agents', 'skills', 'my-note')), false, 'old person-folder skill copies are stripped')
    assert.equal(existsSync(join(person, '.claude', 'skills', 'old-claude')), false, 'old .claude skill copies are stripped')
    assert.equal(existsSync(join(person, 'plugins', 'my-tool', 'plugin.json')), true)
    // The copy's home keeps the live app home's created guide, and not the shipped skill the copy code installs itself.
    assert.equal(readFileSync(join(home, '.agents', 'skills', 'my-guide', 'SKILL.md'), 'utf8'), '---\nname: my-guide\ndescription: Made-up guide.\n---\n\nA made-up guide.\n')
    assert.equal(readFileSync(join(home, '.agents', 'skills', 'my-guide', 'notes', 'one.md'), 'utf8'), 'Guide note\n')
    assert.equal(existsSync(join(home, '.agents', 'skills', 'assess')), false)
    for (const at of ['campaign/mail', 'campaign/secrets', 'campaign/watch', '.env', 'campaign/actions/approvals.jsonl', 'campaign/actions/signin-rules.json', 'campaign/actions/credential-prompts.jsonl', 'campaign/permissions.json', 'campaign/settings.json', 'campaign/network/network.json', 'campaign/mail/tool-permissions.json']) {
      assert.equal(existsSync(join(person, at)), false, `${at} is stripped from the copy`)
    }
    const liveChats = readChats(live.person)
    const copyChats = readChats(person)
    assert.equal(liveChats.chats.length, 1)
    assert.equal(copyChats.chats.length, 1, 'the copied chat is readable under the copy home')
    assert.equal(copyChats.chats[0].header.cwd, realpathSync(person))
    assert.equal(liveChats.chats[0].header.cwd, realpathSync(live.person))
    assert.equal(existsSync(join(home, 'sessions', PERSON_ID, dshFolderName(realpathSync(person)), 'session-live-1')), true)

    // Never code files are locked read-only in the copy; candidate code stays writable.
    assert.equal(statSync(join(copy.dir, 'code', 'hj', 'lib', 'runs.mjs')).mode & 0o222, 0, 'a never file is locked')
    assert.notEqual(statSync(join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs', 'hj-shell', 'index.js')).mode & 0o200, 0, 'a candidate file stays writable')

    // The live app is the same before and after make.
    assert.deepEqual(liveDigest(live), before)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a copy refuses to overwrite an existing copy, and remove deletes only one this command made', () => {
  const root = tempHome('haxjobs-copy-own-')
  try {
    const live = makeLive(root)
    const opts = { home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome }
    const before = liveDigest(live)
    const copy = makeCreatorCopy(opts)
    const markerBefore = readFileSync(join(copy.dir, 'creator-copy.json'), 'utf8')
    assert.throws(() => makeCreatorCopy({ ...opts, number: 1 }), /already exists.*refusing to overwrite/)
    assert.equal(readFileSync(join(copy.dir, 'creator-copy.json'), 'utf8'), markerBefore)
    assert.throws(() => makeCreatorCopy({ ...opts, number: 3, port: 3184 }), /belongs to the app/)
    assert.throws(() => makeCreatorCopy({ ...opts, number: 3, port: 3301 }), /already belongs to copy 1/)
    const copy2 = makeCreatorCopy(opts)
    assert.equal(copy2.number, 2)
    assert.equal(copy2.port, 3302)
    assert.deepEqual(listCopies({ runtime: live.runtime, env: {} }).map((c) => c.number), [1, 2])

    // A folder that was not made by this command is refused by make and by remove.
    mkdirSync(join(live.runtime, 'creator', '9'), { recursive: true })
    writeFileSync(join(live.runtime, 'creator', '9', 'notes.txt'), 'keep me\n')
    assert.throws(() => makeCreatorCopy({ ...opts, number: 9 }), /already exists/)
    assert.throws(() => removeCopy({ copyDir: join(live.runtime, 'creator', '9'), env: {}, runtime: live.runtime }), /no creator-copy.json|not made/)
    assert.equal(readFileSync(join(live.runtime, 'creator', '9', 'notes.txt'), 'utf8'), 'keep me\n')
    assert.throws(() => removeCopy({ copyDir: join(live.runtime, 'app', '1'), env: {}, runtime: live.runtime }), /not a copy folder|no creator-copy.json/)

    assert.equal(removeCopy({ copyDir: copy2.dir, env: {}, runtime: live.runtime }), true)
    assert.equal(existsSync(copy2.dir), false)
    assert.equal(removeCopy({ copyDir: copy2.dir, env: {}, runtime: live.runtime }), false)
    assert.equal(existsSync(copy.dir), true, 'removing copy 2 leaves copy 1')
    assert.equal(removeCopy({ copyDir: copy.dir, env: {}, runtime: live.runtime }), true)
    assert.deepEqual(liveDigest(live), before, 'the live app is the same after make and remove')
    assert.equal(existsSync(join(live.runtime, 'app', '2')), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the start plan runs the copy on its own code, profile, home and port, with no live path and no browser or watch', () => {
  const root = tempHome('haxjobs-copy-plan-')
  try {
    const live = makeLive(root)
    const before = liveDigest(live)
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    const plan = startPlan({ copyDir: copy.dir, env: testEnv(), runtime: live.runtime })
    assert.equal(plan.copyDir, copy.dir)
    assert.equal(plan.profile, copy.profile)
    assert.equal(plan.port, 3301)
    assert.equal(plan.codeDir, join(copy.dir, 'code'))
    assert.equal(plan.home, join(copy.dir, 'home'))
    assert.equal(plan.dshHome, join(copy.dir, 'dsh-home'))
    assert.equal(plan.workspace, join(copy.dir, 'home', 'people', PERSON_ID))
    assert.equal(plan.args[0], join(copy.dir, 'code', 'harness', 'dsh', 'bin', 'serve.mjs'))
    assert.equal(plan.args.includes('--no-open'), true)
    assert.equal(plan.args[plan.args.indexOf('--profile') + 1], copy.profile)
    assert.equal(plan.args[plan.args.indexOf('--patch') + 1], join(copy.dir, 'copy.patch.yml'))
    assert.equal(plan.args[plan.args.indexOf('--port') + 1], '3301')
    assert.equal(plan.cwd, join(copy.dir, 'code'))
    assert.equal(plan.env.HOME, join(copy.dir, 'os-home'))
    assert.equal(plan.env.HAXJOBS_HOME, join(copy.dir, 'home'))
    assert.equal(plan.env.DSH_HOME, join(copy.dir, 'dsh-home'))
    assert.equal(plan.env.HJ_CODE, join(copy.dir, 'code'))
    assert.equal(plan.env.HAXJOBS_CREATOR_COPY, copy.dir)
    assert.equal(plan.env.HJ_NO_SHELL, '1')
    assert.equal(plan.env.HAXJOBS_WORKSPACE, plan.workspace)
    // The plan names no live version, live profile or live home (the runtime itself is shared for the DSH copy).
    const values = [plan.args, Object.entries(plan.env).filter(([k]) => k !== 'HAXJOBS_RUNTIME')].flat(2).filter((v) => typeof v === 'string')
    for (const value of values) {
      assert.equal(value.includes(live.versionPath), false, `the plan must not name the live version: ${value}`)
      assert.equal(value.includes(join(live.runtime, 'dsh-home')), false, `the plan must not name the live DSH home: ${value}`)
      assert.equal(value.includes(live.appHome), false, `the plan must not name the live app home: ${value}`)
    }
    assert.throws(() => startPlan({ copyDir: join(live.runtime, 'creator', '99'), env: testEnv(), runtime: live.runtime }), /no copy/)
    assert.equal(existsSync(join(live.runtime, 'creator', '2')), false)
    assert.deepEqual(liveDigest(live), before)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a copy of a locked version is working code in the copy and leaves the version as it was', () => {
  const root = tempHome('haxjobs-copy-locked-')
  try {
    const live = makeLive(root)
    const lock = (path) => {
      const st = lstatSync(path)
      if (st.isSymbolicLink()) return
      if (st.isDirectory()) { for (const name of readdirSync(path)) lock(join(path, name)); chmodSync(path, st.mode & ~0o222) }
      else if (st.isFile()) chmodSync(path, st.mode & ~0o222)
    }
    lock(live.versionPath)
    const before = liveDigest(live)
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    assert.equal(copy.codeFrom.how, 'version')
    assert.equal(statSync(join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs', 'hj-shell', 'index.js')).mode & 0o200, 0o200, 'candidate code is writable in the copy')
    assert.equal(statSync(join(copy.dir, 'code', 'hj', 'lib', 'runs.mjs')).mode & 0o222, 0, 'never code is locked in the copy')
    assert.deepEqual(liveDigest(live), before, 'the locked version is unchanged')
    assert.equal(removeCopy({ copyDir: copy.dir, env: {}, runtime: live.runtime }), true)
    unlockTree(live.versionPath)
  } finally { unlockTree(root); rmSync(root, { recursive: true, force: true }) }
})

test('starting and removing a copy in its own process leaves the live app the same, byte for byte', async () => {
  const root = tempHome('haxjobs-copy-run-')
  try {
    const live = makeLive(root)
    const before = liveDigest(live)
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    const { child, plan } = startCopy({ copyDir: copy.dir, env: testEnv(), runtime: live.runtime, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    try {
      await waitFor(child, /hj-guard: ready[\s\S]*dsh web: http:\/\/127\.0\.0\.1:\d+\/\?token=/)
      assert.notEqual(child.pid, process.pid, 'the copy runs in its own process')
      assert.equal(plan.port, 3301)
      const running = JSON.parse(readFileSync(join(copy.dir, 'running.json'), 'utf8'))
      assert.equal(running.pid, child.pid)
      assert.equal(running.port, plan.port)
      const answer = await globalThis.fetch(`http://127.0.0.1:${plan.port}/`).then((r) => r.json())
      assert.equal(answer.ok, true)
      assert.equal(answer.data.profile, copy.profile)
      assert.equal(answer.data.code, join(copy.dir, 'code'))
      assert.equal(answer.data.workspace, plan.workspace)
      assert.equal(answer.data.home, join(copy.dir, 'home'))
      assert.equal(answer.data.dshHome, join(copy.dir, 'dsh-home'))
      assert.equal(answer.data.osHome, join(copy.dir, 'os-home'))
      assert.deepEqual(liveDigest(live), before, 'the live app is the same while the copy runs')
      assert.throws(() => removeCopy({ copyDir: copy.dir, env: {}, runtime: live.runtime }), /still running/)
      assert.equal(existsSync(copy.dir), true)
    } finally {
      try { process.kill(-child.pid, 'SIGTERM') } catch { try { child.kill('SIGTERM') } catch { /* gone */ } }
      await waitExit(child)
    }
    for (let i = 0; i < 40 && existsSync(join(copy.dir, 'running.json')); i++) await new Promise((r) => setTimeout(r, 25))
    assert.equal(existsSync(join(copy.dir, 'running.json')), false, 'the running note is cleared')
    assert.equal(removeCopy({ copyDir: copy.dir, env: {}, runtime: live.runtime }), true)
    assert.equal(existsSync(copy.dir), false)
    assert.deepEqual(liveDigest(live), before, 'the live app is the same after start and remove')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('copy chats do not appear as the live person\'s runs', () => {
  const root = tempHome('haxjobs-copy-runs-')
  try {
    const live = makeLive(root)
    const liveRunsBefore = runsOf(live.person)
    assert.equal(liveRunsBefore.runs.length, 1, 'one run for the one chat in the live store')
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    assert.deepEqual(runsOf(live.person), liveRunsBefore, 'making a copy adds no live run')
    const copyPerson = join(copy.home, 'people', PERSON_ID)
    const copyRuns = runsOf(copyPerson)
    assert.equal(copyRuns.runs.length, liveRunsBefore.runs.length, 'the copy has its own runs')
    // A new chat written in the copy's own home is a run there and never in the live record.
    writeChat({ home: copy.home, workspace: copyPerson, chatId: 'session-copy-2', at: 1_800_000_100_000, tool: 'mcp__hj__mail_search', failed: true })
    assert.deepEqual(runsOf(live.person), liveRunsBefore, 'a copy chat never appears as a live run')
    assert.equal(runsOf(copyPerson).runs.length, liveRunsBefore.runs.length + 1)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the real HaxJobs app starts on the copy, with its guard, and the live app stays the same byte for byte', async (t) => {
  // The public check has no installed DSH; the local check runs this when DSH and the hj packages are present.
  const probeRoot = tempHome('haxjobs-copy-real-probe-')
  let dsh = null
  try {
    // A trial of an npm DSH uses DSH_APP for its own run but has no runtime copy for a creator copy; skip this real-copy check there.
    dsh = dshApp({ env: { ...process.env, DSH_APP: '', HAXJOBS_RUNTIME: join(probeRoot, 'no-runtime') }, home: probeRoot })
  } catch { dsh = null }
  const havePackages = existsSync(join(CODE, 'hj', 'node_modules'))
  rmSync(probeRoot, { recursive: true, force: true })
  if (!dsh || !havePackages) return t.skip('an installed DSH and the hj packages are needed to start the real HaxJobs app here')

  const root = tempHome('haxjobs-copy-real-')
  try {
    // Build a live runtime whose version 1 is the real HaxJobs code.
    mkdirSync(join(root, 'runtime', 'app'), { recursive: true })
    copyCode({ from: CODE, to: join(root, 'runtime', 'app', '1') })
    const { makeLive: buildLive } = await import('./creator-fixture.mjs')
    // makeLive builds the person, chats and profile; the code is already in place, so it uses the real tree.
    const live = buildLive(root, { code: 'real', version: 1 })
    const before = liveDigest(live)
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome })
    assert.deepEqual(liveDigest(live), before, 'make leaves the live app the same')
    const { child, plan } = startCopy({ copyDir: copy.dir, env: testEnv(), runtime: live.runtime, detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    let output = ''
    try {
      output = await waitFor(child, /hj-guard: ready[\s\S]*dsh web: http:\/\/127\.0\.0\.1:\d+\/\?token=/, 60000)
      const link = new URL(/dsh web: (http:\/\/[^\s]+)/.exec(output)[1])
      assert.equal(Number(link.port), plan.port)
      const login = await globalThis.fetch(link, { redirect: 'manual' })
      const cookie = login.headers.get('set-cookie')?.split(';')[0] ?? ''
      assert.ok(cookie.startsWith('dsh-auth-'), 'the copy signs in to its own window')
      let parts = null
      for (let i = 0; i < 100; i++) {
        const answer = await globalThis.fetch(`http://127.0.0.1:${plan.port}/haxjobs/parts`, { headers: { cookie } }).then((r) => r.json()).catch(() => null)
        if (answer?.ok) { parts = answer.data; break }
        await new Promise((r) => setTimeout(r, 200))
      }
      assert.ok(parts, `the guard route did not answer:\n${output}`)
      assert.deepEqual(parts.limited, [], 'every safety part is working on the copy')
      const opened = await globalThis.fetch(`http://127.0.0.1:${plan.port}/haxjobs/creator`, {
        method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'open' }),
      }).then((r) => r.json())
      assert.equal(opened.ok, true, `the app could not open Creator Hax: ${opened.error ?? ''}`)
      assert.equal(opened.agentPreset, 'creator-hax')
      assert.match(opened.sessionId, /^(?:session|haxjobs)-/)
      const byId = Object.fromEntries(parts.parts.map((p) => [p.id, p]))
      assert.equal(byId['hj-guard']?.state, 'working')
      assert.equal(byId['hj-policy']?.state, 'working')
      assert.equal(byId['hj-data']?.state, 'working')
      assert.equal(byId['hj-shell']?.state, 'working')
      assert.equal(byId['hj-sites']?.state, 'off', 'site_fill is switched off in the copy')
      assert.equal(child.exitCode, null, 'the copy is still running')
      assert.deepEqual(liveDigest(live), before, 'the live app is the same while the real copy runs')
      const files = readdirSync(join(copy.dir, 'dsh-home', 'profiles', copy.profile, 'node_modules', '@haxsys'))
      assert.ok(files.includes('dsh-haxjobs'), 'the real profile links the HaxJobs bundle')
      assert.equal(readlinkSync(join(copy.dir, 'dsh-home', 'profiles', copy.profile, 'node_modules', '@haxsys', 'dsh-haxjobs')), join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs'))
    } finally {
      try { process.kill(-child.pid, 'SIGTERM') } catch { try { child.kill('SIGTERM') } catch { /* gone */ } }
      await waitExit(child, 20000)
    }
    for (let i = 0; i < 80 && existsSync(join(copy.dir, 'running.json')); i++) await new Promise((r) => setTimeout(r, 25))
    assert.equal(removeCopy({ copyDir: copy.dir, env: {}, runtime: live.runtime }), true)
    assert.deepEqual(liveDigest(live), before, 'the live app is the same after the real copy started and was removed')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
