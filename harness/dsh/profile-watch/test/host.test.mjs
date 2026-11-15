// profile-watch, Host half. The plugin's job is to notice a save, reconcile the profile and say
// what is left to do, so the tests cover four things: the verdict for each reconciliation outcome,
// which files count, which files are registered with HMR's own watcher, and whole runs against a
// throwaway profile whose bundle lives in a real folder. Those runs save real files, so the
// detection path is exercised, and call the registered refresh the way HMR does (inside a
// transaction), so the reconcile path is exercised under the same rule the real service enforces.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  apply,
  classify,
  createContentGuard,
  isConfigFile,
  isWatchedFile,
  listWatchedFiles,
  localBundles,
  readSettings,
  settingsFileFor,
  writeSettings,
} from '../index.js'

test('a save that only replaced plugin code needs nothing', () => {
  assert.deepEqual(classify({ pending: [], newWarnings: [], fileKind: 'module' }), { kind: 'applied', detail: 'code' })
})

test('a patch change needs a window reload', () => {
  assert.deepEqual(classify({ pending: [], fileKind: 'config' }), { kind: 'reload', detail: 'profile' })
})

test('a restart reason beats everything else', () => {
  const verdict = classify({ restart: 'package-moved', pending: [{ reason: 'host-module' }], fileKind: 'config' })
  assert.equal(verdict.kind, 'restart')
  assert.equal(verdict.detail, 'package-moved')
})

test('a pending module needs a restart even without a reason', () => {
  const verdict = classify({ pending: [{ reason: 'module-comparison' }], fileKind: 'module' })
  assert.deepEqual(verdict, { kind: 'restart', detail: 'module-comparison' })
})

test('a new warning is an error, and a preset change is a new session', () => {
  assert.equal(classify({ newWarnings: ['row ui-chat is inactive'] }).kind, 'error')
  assert.deepEqual(classify({ presetChanged: true, fileKind: 'config' }), { kind: 'session', detail: 'preset' })
})

test('only source and configuration files count, and nothing installed or generated', () => {
  for (const file of ['C:/w/hax/cordis.patch.yml', 'C:/w/hax/index.js', 'C:/w/hax/client.mjs', 'C:/w/hax/locale/en.json']) {
    assert.equal(isWatchedFile(file), true, file)
  }
  for (const file of ['C:/w/hax/node_modules/x/index.js', 'C:/w/hax/logs/hax/2026-11-05.jsonl', 'C:/w/hax/.git/index', 'C:/w/hax/index.js~', 'C:/w/hax/a.map', 'C:/w/hax/README.md']) {
    assert.equal(isWatchedFile(file), false, file)
  }
  assert.equal(isConfigFile('C:/w/hax/cordis.patch.yml'), true)
  assert.equal(isConfigFile('C:/w/hax/profile/package.json'), true)
  assert.equal(isConfigFile('C:/w/hax/index.js'), false)
})

test('settings fall back to the row config and survive a round trip', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pw-settings-'))
  try {
    const file = settingsFileFor(dir)
    assert.equal(file, join(dir, '.profile-watch', 'settings.json'))
    // The automatic reload is off unless the row config turns it on.
    assert.deepEqual(readSettings(file, {}), { autoReload: false, delaySeconds: 5 })
    assert.deepEqual(readSettings(file, { autoReload: true, delaySeconds: 3 }), { autoReload: true, delaySeconds: 3 })
    assert.equal(writeSettings(file, { autoReload: true, delaySeconds: 2 }), true)
    assert.deepEqual(readSettings(file, {}), { autoReload: true, delaySeconds: 2 })
    writeFileSync(file, 'not json', 'utf8')
    assert.deepEqual(readSettings(file, {}), { autoReload: false, delaySeconds: 5 }, 'a broken file falls back')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

/** Build a throwaway profile whose bundle is linked from a folder, as a real install does. */
function fakeProfile() {
  const root = mkdtempSync(join(tmpdir(), 'pw-profile-'))
  const profileDir = join(root, 'profiles', 'Test')
  const bundleDir = join(root, 'bundles', 'fake-bundle')
  mkdirSync(join(profileDir, 'node_modules', '@local'), { recursive: true })
  mkdirSync(join(bundleDir, 'locale'), { recursive: true })
  mkdirSync(join(bundleDir, 'test'), { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ name: 'dsh-profile-Test', dsh: { profile: { bundles: ['@local/fake-bundle'] } } }), 'utf8')
  writeFileSync(join(profileDir, 'cordis.patch.yml'), '# profile layer\n- insert: []\n', 'utf8')
  writeFileSync(join(bundleDir, 'package.json'), JSON.stringify({ name: '@local/fake-bundle', version: '1.0.0', dsh: { bundle: { patch: './cordis.patch.yml' } } }), 'utf8')
  writeFileSync(join(bundleDir, 'cordis.patch.yml'), '# bundle layer\n- insert: []\n', 'utf8')
  writeFileSync(join(bundleDir, 'index.js'), 'export function apply() {}\n', 'utf8')
  writeFileSync(join(bundleDir, 'locale', 'en.json'), '{}\n', 'utf8')
  writeFileSync(join(bundleDir, 'test', 'host.test.mjs'), '// not a bundle file\n', 'utf8')
  symlinkSync(bundleDir, join(profileDir, 'node_modules', '@local', 'fake-bundle'), 'junction')
  return {
    root,
    profileDir,
    bundleDir,
    profile: {
      dir: profileDir,
      patchPath: join(profileDir, 'cordis.patch.yml'),
      home: join(root, 'home'),
      startedBundles: ['@local/fake-bundle'],
    },
  }
}

/** A Host context that records effects, routes and logs instead of running them. */
function fakeContext(profile) {
  const registrations = []
  const effects = []
  const logs = []
  const routes = []
  const disposers = []
  const outcome = { current: { warnings: [], pending: [] } }
  const hmr = {
    reconciles: 0,
    inTransaction: false,
    get executing() {
      const self = this
      return {
        getStore: () => (self.inTransaction ? true : undefined),
        exit(operation) {
          const previous = self.inTransaction
          self.inTransaction = false
          try {
            return operation()
          } finally {
            self.inTransaction = previous
          }
        },
      }
    },
    async watchConfig(file, refresh) {
      // HMR registers an exact path and refuses one already registered; the profile's own patch and
      // manifest are already in that table, which is why the plugin must not ask for them.
      assert.equal(hmr.inTransaction, false, 'a watch is registered outside any transaction')
      registrations.push({ file, refresh })
      return async () => {}
    },
    async runExclusive(operation) {
      if (hmr.executing.getStore()) throw new Error('HMR transactions cannot be nested')
      hmr.inTransaction = true
      try {
        return await operation()
      } finally {
        hmr.inTransaction = false
      }
    },
    /** What HMR's own watcher does with a refresh: run it inside a transaction. */
    runReload(refresh) {
      return hmr.runExclusive(() => refresh())
    },
    async reconcileProfile() {
      if (hmr.executing.getStore() !== true) throw new Error('HMR profile reconciliation must run inside runExclusive')
      hmr.reconciles += 1
      return outcome.current
    },
  }
  const webServer = {
    register(route) {
      routes.push(route)
      return () => {}
    },
  }
  const ctx = {
    get(name) {
      if (name === 'hmr') return hmr
      if (name === 'profileContext') return profile
      if (name === 'agentPresets') return { compositionInventory: async () => [] }
      return undefined
    },
    effect(factory, label) {
      effects.push({ label })
      const dispose = factory()
      if (typeof dispose === 'function') disposers.push(dispose)
      return dispose
    },
    inject(names, callback) {
      // The real context waits until every named service is provided, then hands back a context
      // where those are properties. The cold-start bug this guards against was reading them once
      // with `get`; a callback that only runs with the services is what the plugin relies on.
      const known = { hmr, profileContext: profile, webServer }
      for (const name of names) assert.ok(known[name] !== undefined, `unknown service ${name}`)
      callback({
        effect: ctx.effect,
        get: ctx.get,
        inject: ctx.inject,
        logger: ctx.logger,
        ...known,
      })
    },
    logger: {
      // Methods with a real `this`, like the harness logger: detaching one must fail here too,
      // which is how a logger call written as `const log = ctx.logger.info; log(...)` is caught.
      info(...args) {
        this.calls.push(['info', ...args])
      },
      warn(...args) {
        this.calls.push(['warn', ...args])
      },
      calls: logs,
    },
  }
  return { ctx, registrations, effects, logs, routes, webServer, outcome, disposers, hmr }
}

/**
 * Run one case against a fresh throwaway profile and shut every watcher before the next test.
 * @param run - the case, given the fixture and the fakes.
 */
async function withProfile(run) {
  const fixture = fakeProfile()
  const fakes = fakeContext(fixture.profile)
  try {
    await apply(fakes.ctx, {})
    await run({ fixture, ...fakes })
  } finally {
    for (const dispose of fakes.disposers) await dispose()
    rmSync(fixture.root, { recursive: true, force: true })
  }
}

/** Call a registered route the way the browser does. */
async function call(routes, method, url, body) {
  const route = routes.find((entry) => url.startsWith(entry.path))
  assert.ok(route !== undefined, `no route for ${url}`)
  const response = {
    status: undefined,
    headers: undefined,
    body: undefined,
    writeHead(status, headers) {
      response.status = status
      response.headers = headers
    },
    end(payload) {
      response.body = payload
    },
  }
  const request = {
    method,
    url,
    async *[Symbol.asyncIterator]() {
      if (body !== undefined) yield Buffer.from(JSON.stringify(body), 'utf8')
    },
  }
  await route.handler(request, response)
  return { status: response.status, headers: response.headers, body: response.body === undefined ? undefined : JSON.parse(response.body) }
}

/** Poll the state route until the notice says what the test expects. */
async function waitForState(routes, predicate, label) {
  const deadline = Date.now() + 5000
  let last
  while (Date.now() < deadline) {
    last = (await call(routes, 'GET', '/profile-watch/state')).body
    if (predicate(last)) return last
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  throw new Error(`timed out waiting for ${label}; last state was ${JSON.stringify(last)}`)
}

/** Save a file the way an editor does, with new content. */
function save(file, text) {
  writeFileSync(file, text, 'utf8')
}

/**
 * Touch a watched file: new content, and a modification time that is certainly later than the one
 * recorded when the watch was registered. HMR's watcher reports a file once just for existing, so
 * the plugin acts only on a moved timestamp; two quick saves can land in the same clock tick, which
 * is why the time is set explicitly.
 * @param file - the file to save.
 */
let touchCount = 0
function touch(file) {
  touchCount += 1
  writeFileSync(file, `${readFileSync(file, 'utf8')}# touch ${touchCount}\n`, 'utf8')
  const later = new Date(Date.now() + touchCount * 1000)
  utimesSync(file, later, later)
}

test('the walk collects a bundle source and config files, and skips tests and noise', () => {
  const fixture = fakeProfile()
  try {
    const files = listWatchedFiles(fixture.bundleDir)
      .map((file) => file.replace(fixture.bundleDir, '').replaceAll('\\', '/'))
    assert.deepEqual(files, ['/cordis.patch.yml', '/index.js', '/locale/en.json', '/package.json'])
    assert.equal(listWatchedFiles(fixture.bundleDir, 2).length, 2, 'the limit is honoured')
  } finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('every bundle file is registered with HMR, and the profile patch is not', async () => {
  await withProfile(async ({ fixture, registrations }) => {
    const files = registrations.map((entry) => entry.file)
    assert.ok(files.includes(join(fixture.bundleDir, 'cordis.patch.yml')), 'bundle patch')
    assert.ok(files.includes(join(fixture.bundleDir, 'index.js')), 'bundle source')
    assert.equal(files.includes(fixture.profile.patchPath), false, 'HMR already owns the profile patch')
    assert.equal(files.includes(join(fixture.profileDir, 'package.json')), false, 'HMR already owns the manifest')
    assert.ok(files.every((file) => !file.includes(join(fixture.bundleDir, 'test'))), 'tests are not watched')
  })
})

test('a bundle patch save publishes a reload, and the route answers and clears it', async () => {
  await withProfile(async ({ fixture, registrations, routes, hmr }) => {
    const registration = registrations.find((entry) => entry.file === join(fixture.bundleDir, 'cordis.patch.yml'))
    touch(registration.file)
    await hmr.runReload(registration.refresh)

    const state = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(state.status, 200)
    assert.equal(state.body.kind, 'reload')
    assert.equal(state.body.file, join(fixture.bundleDir, 'cordis.patch.yml'))
    assert.equal(state.body.autoReload, false, 'the automatic reload is off by default')
    assert.equal(state.body.delaySeconds, 5)
    assert.equal(hmr.reconciles, 1, 'one save, one reconcile')

    const consumed = await call(routes, 'POST', '/profile-watch/consumed', { seq: state.body.seq })
    assert.equal(consumed.body.consumed, true)
    assert.equal((await call(routes, 'GET', '/profile-watch/state')).body.kind, 'idle')
  })
})

test('a refresh with no save is ignored, so a start is quiet', async () => {
  await withProfile(async ({ registrations, routes, hmr }) => {
    const registration = registrations.find((entry) => entry.file.endsWith('cordis.patch.yml'))
    // HMR reports every registered file once as it starts watching; nothing was saved.
    await hmr.runReload(registration.refresh)
    assert.equal(hmr.reconciles, 0, 'no reconcile for a file nobody touched')
    assert.equal((await call(routes, 'GET', '/profile-watch/state')).body.kind, 'idle')
  })
})

test('a plugin source save needs nothing when the reconciler replaced it', async () => {
  await withProfile(async ({ fixture, registrations, routes, hmr }) => {
    const registration = registrations.find((entry) => entry.file === join(fixture.bundleDir, 'index.js'))
    touch(registration.file)
    await hmr.runReload(registration.refresh)
    const state = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(state.body.kind, 'applied')
    assert.equal(state.body.file, join(fixture.bundleDir, 'index.js'))
  })
})

test('a change it cannot place outside a transaction still reconciles', async () => {
  await withProfile(async ({ fixture, registrations, routes, hmr }) => {
    // A future HMR that stops wrapping the refresh: the plugin opens its own transaction rather
    // than reporting an error.
    const registration = registrations.find((entry) => entry.file === join(fixture.bundleDir, 'cordis.patch.yml'))
    touch(registration.file)
    await registration.refresh()
    assert.equal((await call(routes, 'GET', '/profile-watch/state')).body.kind, 'reload')
    assert.equal(hmr.reconciles, 1)
  })
})

test('the profile layer is noticed without a second reconcile', async () => {
  await withProfile(async ({ fixture, routes, hmr }) => {
    save(join(fixture.profileDir, 'cordis.patch.yml'), '# profile layer\n- insert: []\n# edited\n')
    const state = await waitForState(routes, (value) => value.kind === 'reload', 'a reload')
    assert.equal(state.file, join(fixture.profileDir, 'cordis.patch.yml'))
    assert.equal(hmr.reconciles, 0, 'HMR reconciles the profile patch itself')
  })
})

test('a restart reason and a first warning reach the notice', async () => {
  await withProfile(async ({ fixture, registrations, routes, outcome, hmr }) => {
    const registration = registrations.find((entry) => entry.file === join(fixture.bundleDir, 'cordis.patch.yml'))

    outcome.current = { warnings: ['row ui-chat is inactive'], pending: [] }
    touch(registration.file)
    await hmr.runReload(registration.refresh)
    assert.equal((await call(routes, 'GET', '/profile-watch/state')).body.kind, 'error')

    outcome.current = { warnings: ['row ui-chat is inactive'], pending: [] }
    touch(registration.file)
    await hmr.runReload(registration.refresh)
    assert.equal((await call(routes, 'GET', '/profile-watch/state')).body.kind, 'reload', 'the same warning is not news twice')

    outcome.current = { warnings: [], pending: [], restartReason: 'module-comparison' }
    touch(registration.file)
    await hmr.runReload(registration.refresh)
    const restart = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(restart.body.kind, 'restart')
    assert.equal(restart.body.detail, 'module-comparison')
  })
})

test('a preset change is a new session, read from the registry', async () => {
  const fixture = fakeProfile()
  const fakes = fakeContext(fixture.profile)
  let rows = [{ entryId: 'persona', moduleName: '@deepseek-ai/dsh-persona', enabled: true }]
  const presets = { compositionInventory: async () => [{ id: 'hax', name: 'Hax', rows }] }
  fakes.ctx.get = ((original) => (name) => (name === 'agentPresets' ? presets : original.call(fakes.ctx, name)))(fakes.ctx.get)
  try {
    await apply(fakes.ctx, {})
    rows = [...rows, { entryId: 'tool-web', moduleName: '@deepseek-ai/dsh-tool-web', enabled: true }]
    const registration = fakes.registrations.find((entry) => entry.file === join(fixture.bundleDir, 'cordis.patch.yml'))
    touch(registration.file)
    await fakes.hmr.runReload(registration.refresh)
    const state = await call(fakes.routes, 'GET', '/profile-watch/state')
    assert.equal(state.body.kind, 'session')
    assert.equal(state.body.detail, 'preset')
  } finally {
    for (const dispose of fakes.disposers) await dispose()
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('a patch that fails to compose is an error, not an applied change', async () => {
  await withProfile(async ({ fixture, registrations, routes, hmr }) => {
    hmr.reconcileProfile = async () => {
      throw new Error('yaml: line 4: did not find expected key')
    }
    const registration = registrations.find((entry) => entry.file === join(fixture.bundleDir, 'cordis.patch.yml'))
    touch(registration.file)
    await hmr.runReload(registration.refresh)
    const state = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(state.body.kind, 'error')
    assert.match(state.body.detail, /did not find expected key/)
  })
})

test('the browser half can report what it did, and an error reaches the log', async () => {
  await withProfile(async ({ routes, logs }) => {
    const loaded = await call(routes, 'POST', '/profile-watch/client', { event: 'loaded' })
    assert.equal(loaded.status, 200)
    assert.equal(loaded.body.ok, true)
    assert.ok(
      logs.some(([level, format, ...args]) => level === 'info' && String(format).includes('browser half') && args.includes('loaded')),
      'the load is logged',
    )

    const failed = await call(routes, 'POST', '/profile-watch/client', { event: 'error', where: 'register', message: 'slot "shell.overlay" is not declared' })
    assert.equal(failed.status, 200)
    const warned = logs.find(([level, message]) => level === 'warn' && String(message).includes('browser half failed'))
    assert.ok(warned !== undefined, 'the failure is logged as a warning')
    assert.match(String(warned[3]), /not declared/)

    const state = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(state.body.client[0].event, 'error', 'the last report is in the state document')
    assert.equal(state.body.client.length, 2)
  })
})

test('it says when the browser half never reported, because a reload is the known fix', async () => {
  const fixture = fakeProfile()
  const fakes = fakeContext(fixture.profile)
  try {
    await apply(fakes.ctx, { clientTimeoutSeconds: 0.05 })
    await new Promise((resolve) => setTimeout(resolve, 150))
    assert.ok(
      fakes.logs.some(([level, format]) => level === 'warn' && String(format).includes('browser half has not reported')),
      'the missing browser half is named',
    )
  } finally {
    for (const dispose of fakes.disposers) await dispose()
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('a browser half that reported is not complained about', async () => {
  const fixture = fakeProfile()
  const fakes = fakeContext(fixture.profile)
  try {
    await apply(fakes.ctx, { clientTimeoutSeconds: 0.15 })
    await call(fakes.routes, 'POST', '/profile-watch/client', { event: 'loaded' })
    await new Promise((resolve) => setTimeout(resolve, 250))
    assert.equal(
      fakes.logs.some(([level, format]) => level === 'warn' && String(format).includes('browser half has not reported')),
      false,
    )
  } finally {
    for (const dispose of fakes.disposers) await dispose()
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('the auto-reload toggle is saved beside the profile', async () => {
  await withProfile(async ({ fixture, routes }) => {
    const saved = await call(routes, 'POST', '/profile-watch/settings', { autoReload: true })
    assert.equal(saved.status, 200)
    assert.equal(saved.body.saved, true)
    const file = settingsFileFor(fixture.profileDir)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { autoReload: true, delaySeconds: 5 })
    const off = await call(routes, 'POST', '/profile-watch/settings', { autoReload: false })
    assert.equal(off.body.saved, true)
    const bad = await call(routes, 'POST', '/profile-watch/settings', { autoReload: 'yes' })
    assert.equal(bad.status, 400)
    // Even with a saved true, the published state says false: the browser half must never reload by
    // itself, so a cached older half cannot act on it either.
    const state = await call(routes, 'GET', '/profile-watch/state')
    assert.equal(state.body.autoReload, false)
  })
})

test('local bundles are the linked ones, not the shipped ones', () => {
  const fixture = fakeProfile()
  try {
    const found = localBundles(['@local/fake-bundle', '@deepseek-ai/not-installed-here'], fixture.profileDir)
    assert.equal(found.length, 1)
    assert.equal(found[0].packageName, '@local/fake-bundle')
    assert.deepEqual(found[0].patchFiles, [join(fixture.bundleDir, 'cordis.patch.yml')])
    assert.equal(localBundles(['@deepseek-ai/dsh-base'], fixture.profileDir).length, 0)
  } finally {
    rmSync(fixture.root, { recursive: true, force: true })
  }
})

test('a touch that changes no bytes raises nothing', () => {
  const files = new Map([['a.yml', 'one'], ['b.json', 'two']])
  const digest = (file) => (files.has(file) ? files.get(file) : null)
  const guard = createContentGuard(digest)

  assert.equal(guard('a.yml'), false, 'the first look is a baseline')
  assert.equal(guard('a.yml'), false, 'an unchanged reread is not a change')
  files.set('a.yml', 'one')
  assert.equal(guard('a.yml'), false, 'rewritten with identical bytes is not a change')
  files.set('a.yml', 'one changed')
  assert.equal(guard('a.yml'), true, 'different bytes are a change')
  assert.equal(guard('a.yml'), false, 'and only once')

  assert.equal(guard('b.json'), false, 'each file has its own baseline')
  assert.equal(guard('missing'), false, 'an unreadable file is not a change')
})