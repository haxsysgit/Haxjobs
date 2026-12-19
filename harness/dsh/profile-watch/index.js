// profile-watch: re-apply profile and bundle changes as they are saved, and tell the window what
// each change still needs (a reload, a restart, or a new session).
//
// Why this exists: a profile is composed once, at start. DSH's own `hmr` plugin watches the
// profile's patch file and manifest and reconciles them live, but nothing watches an installed
// bundle's own folder (the patch kept in git, the plugin sources beside it), and the harness only
// writes "restart required" into its log. This plugin closes both gaps:
//
// - every watched file of a folder-installed bundle is registered with `hmr.watchConfig`, whose
//   refresh HMR runs inside its own transaction, so the plugin can call `hmr.reconcileProfile()`
//   there and the change applies live without a restart whenever the reconciler can replace it;
// - the result is classified and published as one small state document. The browser half shows it
//   as a floating notice: reload the window, restart the app, start a new session, or nothing.
//
// The profile's own patch, manifest and home patch are already registered by HMR itself, so they
// are only *detected* here (a reload notice, never a second reconcile).
//
// It is deliberately profile-agnostic: every path comes from `profileContext` and the profile's
// own installed bundles, and nothing here names a particular profile or preset. Automatic
// actions are the owner's choice, stored in `<profile>/.profile-watch/settings.json`;
// restarting the app is always a button in the notice, never automatic.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, watch, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'profile-watch'

/** Route prefix the browser half polls. */
export const ROUTE = '/profile-watch'

/** Files a change to which is worth acting on. */
const WATCHED_EXTENSION = /\.(?:js|mjs|cjs|yml|yaml|json)$/i

/** Paths that never matter: installed packages, git, logs, editor droppings. */
const NOISE = /(?:^|[\\/])(?:node_modules|\.git|\.pnpm|logs|state)(?:[\\/]|$)|~$|\.tmp$|\.swp$|\.map$|\.log$/i

/** A patch or a manifest: a change there costs a window reload. */
const CONFIG_NAME = /(?:^|[\\/])(?:cordis\.patch\.ya?ml|package\.json)$/i

/** Directories a walk never enters, whatever else they contain. */
const SKIP_DIRECTORY = /^(?:node_modules|\.git|\.pnpm|logs|state|test|\.plugin-manager)$/i

/** Seconds the notice waits before reloading the window by itself. */
export const DEFAULT_DELAY_SECONDS = 5

/** Most files the walk collects from one bundle folder. */
export const MAX_WATCHED_FILES = 200

/**
 * Whether a changed path is worth acting on.
 * @param file - absolute path of the changed file.
 * @returns whether the plugin watches it.
 */
export function isWatchedFile(file) {
  return WATCHED_EXTENSION.test(file) && !NOISE.test(file)
}

/**
 * A guard that answers "did this file's bytes change?" rather than "was there an event?".
 *
 * Watchers report touches that change nothing: an editor's atomic replace, a tool rewriting a file
 * with identical content, another program opening it. Publishing a reload notice for those is noise,
 * and the first call for a file only records a baseline.
 * @param digestOf - reads a file and returns a stable digest, or null when it cannot be read.
 * @returns a function that is true only when the content differs from the last time it was asked.
 */
export function createContentGuard(digestOf) {
  const seen = new Map()
  return (file) => {
    const next = digestOf(file)
    if (next === null || next === undefined) return false
    const previous = seen.get(file)
    seen.set(file, next)
    if (previous === undefined) return false
    return previous !== next
  }
}

/**
 * Whether a file is configuration (a patch or a manifest) rather than plugin source.
 * @param file - absolute path.
 * @returns whether a change there costs a window reload.
 */
export function isConfigFile(file) {
  return CONFIG_NAME.test(file)
}

/**
 * Every file of one bundle folder worth watching, found once at start.
 *
 * HMR registers one exact path at a time, so the set has to be enumerated rather than watched as
 * a directory. A file created later is picked up when the patch that mounts it is saved, or at the
 * next start.
 * @param dir - absolute bundle folder.
 * @param limit - most files to collect.
 * @returns the absolute file paths, sorted.
 */
export function listWatchedFiles(dir, limit = MAX_WATCHED_FILES) {
  const found = []
  const walk = (current) => {
    if (found.length >= limit) return
    let entries
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      if (found.length >= limit) return
      const full = join(current, entry.name)
      if (entry.isDirectory()) {
        if (SKIP_DIRECTORY.test(entry.name)) continue
        walk(full)
      } else if (entry.isFile() && isWatchedFile(full)) found.push(full)
    }
  }
  walk(dir)
  return found.sort()
}

/**
 * Decide what a reconciled change still needs.
 *
 * The order is the point: a restart covers everything (it re-reads the profile from disk), an
 * error means nothing was applied, a preset change is per session, and a patch change costs a
 * window reload because the page's boot HTML (bundle entries, injected globals) is composed at
 * serve time. A plugin source change the reconciler replaced needs nothing at all.
 * @param outcome - what `hmr.reconcileProfile` reported, plus what else was observed.
 * @returns the notice kind and one line of detail.
 */
export function classify(outcome) {
  const { restart, pending = [], newWarnings = [], presetChanged = false, fileKind = 'module' } = outcome
  if (restart !== undefined) return { kind: 'restart', detail: String(restart) }
  if (pending.length > 0) return { kind: 'restart', detail: String(pending[0]?.reason ?? 'module') }
  if (newWarnings.length > 0) return { kind: 'error', detail: String(newWarnings[0]) }
  if (presetChanged) return { kind: 'session', detail: 'preset' }
  if (fileKind === 'config') return { kind: 'reload', detail: 'profile' }
  return { kind: 'applied', detail: 'code' }
}

/**
 * Where this plugin keeps its own settings for one profile.
 * @param profileDir - absolute profile directory.
 * @returns the settings file path.
 */
export function settingsFileFor(profileDir) {
  return join(profileDir, '.profile-watch', 'settings.json')
}

/**
 * Read the saved settings, falling back to the row's config.
 * @param file - settings file path.
 * @param defaults - values the row's config supplies.
 * @returns the effective settings.
 */
export function readSettings(file, defaults = {}) {
  // The notice is meant to be read, not to take the window away: the automatic reload is off
  // unless the row's config or the owner's tick turns it on.
  const fallback = {
    autoReload: defaults.autoReload === true,
    delaySeconds: Number.isFinite(defaults.delaySeconds) ? defaults.delaySeconds : DEFAULT_DELAY_SECONDS,
  }
  try {
    const saved = JSON.parse(readFileSync(file, 'utf8'))
    return {
      autoReload: typeof saved.autoReload === 'boolean' ? saved.autoReload : fallback.autoReload,
      delaySeconds: Number.isFinite(saved.delaySeconds) ? saved.delaySeconds : fallback.delaySeconds,
    }
  } catch {
    return fallback
  }
}

/**
 * Write the settings, creating the folder on first use.
 * @param file - settings file path.
 * @param settings - the values to persist.
 * @returns whether the write succeeded.
 */
export function writeSettings(file, settings) {
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify({
      autoReload: settings.autoReload === true,
      delaySeconds: Number.isFinite(settings.delaySeconds) ? settings.delaySeconds : DEFAULT_DELAY_SECONDS,
    }, null, 2)}\n`, 'utf8')
    return true
  } catch {
    return false
  }
}

/**
 * Resolve one installed bundle's patch files from its manifest.
 * @param packageDir - absolute package directory.
 * @returns the patch file paths that exist.
 */
function patchFilesOf(packageDir) {
  try {
    const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
    const declared = manifest.dsh?.bundle?.patch
    const list = Array.isArray(declared) ? declared : declared === undefined ? [] : [declared]
    return list.map((entry) => join(packageDir, entry)).filter((file) => existsSync(file))
  } catch {
    return []
  }
}

/**
 * The profile's own installed bundles, so their folders can be watched.
 *
 * A bundle installed from a folder appears under the profile's `node_modules` as a link to that
 * folder; one shipped with DSH resolves inside a `node_modules` tree and never changes. Only the
 * first kind is returned, which is the folder a developer edits.
 * @param names - `profileContext.startedBundles`.
 * @param profileDir - absolute profile directory.
 * @returns package directories outside `node_modules`, with their patch files.
 */
export function localBundles(names, profileDir) {
  const found = []
  for (const packageName of names) {
    const candidate = join(profileDir, 'node_modules', ...packageName.split('/'))
    if (!existsSync(candidate)) continue
    let packageDir
    try {
      packageDir = realpathSync(candidate)
    } catch {
      continue
    }
    if (packageDir.split(sep).includes('node_modules')) continue
    if (found.some((entry) => entry.packageDir === packageDir)) continue
    found.push({ packageName, packageDir, patchFiles: patchFilesOf(packageDir) })
  }
  return found
}

/**
 * A stable signature of the declared presets, so a preset edit can be told apart from the rest.
 * @param registry - the `agentPresets` service, when present.
 * @returns the signature, or '' when the service is unavailable.
 */
async function presetSignature(registry) {
  if (registry === undefined || typeof registry.compositionInventory !== 'function') return ''
  try {
    const inventory = await registry.compositionInventory()
    return JSON.stringify(inventory.map((preset) => ({
      id: preset.id,
      name: preset.name,
      rows: preset.rows.map((row) => [row.entryId, row.moduleName, String(row.enabled)]),
    })))
  } catch {
    return ''
  }
}

/**
 * Read a small JSON request body.
 * @param req - the incoming request.
 * @returns the parsed body, empty for an empty request.
 */
async function readJson(req) {
  let raw = ''
  for await (const chunk of req) {
    raw += chunk
    if (raw.length > 8192) throw new Error('request body too large')
  }
  if (raw.trim() === '') return {}
  return JSON.parse(raw)
}

/**
 * Answer with JSON.
 * @param res - the response.
 * @param status - HTTP status.
 * @param body - JSON-serialisable body.
 */
function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(`${JSON.stringify(body)}\n`)
}

/**
 * Wait for the services this plugin needs, then watch and reconcile.
 *
 * A cold start mounts the profile's rows before every service has been provided, so reading them
 * once with `ctx.get` finds nothing; `ctx.inject` activates this row when both arrive. Returns the
 * setup promise when the callback ran synchronously (the tests await it); the runtime ignores it.
 * @param ctx - Host context.
 * @param config - the row's config: `autoReload` and `delaySeconds` defaults.
 * @returns the setup promise, or undefined.
 */
export function apply(ctx, config = {}) {
  let started
  ctx.inject(['hmr', 'profileContext'], (host) => {
    started = start(host, config).catch((error) => {
      host.logger?.warn?.('profile-watch: setup failed: %s', String(error?.message ?? error))
    })
  })
  return started
}

/**
 * Watch the profile, reconcile on every save, and publish what is left to do.
 * @param ctx - Host context carrying `hmr` and `profileContext`.
 * @param config - the row's config: `autoReload` and `delaySeconds` defaults.
 */
async function start(ctx, config) {
  const hmr = ctx.hmr
  const profile = ctx.profileContext
  const profileDir = profile?.dir ?? (profile?.patchPath === undefined ? undefined : dirname(profile.patchPath))
  if (typeof hmr?.reconcileProfile !== 'function' || profileDir === undefined) {
    ctx.logger?.warn?.('profile-watch: the profile has no reconciler or no folder; change detection is off')
    return
  }

  const settingsFile = settingsFileFor(profileDir)
  const ownDir = realpathSync(dirname(fileURLToPath(import.meta.url)))
  const bundles = localBundles(profile?.startedBundles ?? [], profileDir)

  let settings = readSettings(settingsFile, config)
  let warned = new Set()
  let presets = await presetSignature(ctx.get('agentPresets'))
  /** Last modification time seen per watched file, so only real saves are acted on. */
  const mtimes = new Map()
  /** Last content digest per watched file: a touch that changes nothing is not a change. */
  const contentChanged = createContentGuard((target) => {
    try {
      return createHash('sha256').update(readFileSync(target)).digest('hex')
    } catch {
      return null
    }
  })
  /** Files whose unchanged touches were already reported, so the log says it once. */
  const ignoredTouches = new Set()
  const noteIgnoredTouch = (target) => {
    if (ignoredTouches.has(target)) return
    ignoredTouches.add(target)
    ctx.logger?.info?.('profile-watch: ignored a touch of %s (its content did not change)', target)
  }
  let sequence = 0
  const history = []
  /** What the browser half last reported: `loaded`, `registered`, `shown`, `hidden` or an error. */
  const clientEvents = []
  /** Whether the browser half has ever reported, and the timer that complains if it never does. */
  let browserHalfHeard = false
  let browserHalfTimer
  let state = { kind: 'idle', file: '', detail: '', at: new Date().toISOString() }

  const publish = (kind, file, detail) => {
    sequence += 1
    state = { kind, file, detail, at: new Date().toISOString() }
    history.unshift({ seq: sequence, ...state })
    if (history.length > 20) history.length = 20
    // Called through the property: the harness logger is a bound proxy, so a detached method
    // throws `this is not a function` instead of logging.
    if (kind === 'error') ctx.logger?.warn?.('profile-watch: %s (%s) %s', kind, file, detail)
    else ctx.logger?.info?.('profile-watch: %s (%s) %s', kind, file, detail)
  }

  const snapshot = () => ({
    seq: sequence,
    kind: state.kind,
    file: state.file,
    detail: state.detail,
    at: state.at,
    // Always false: the browser half never reloads by itself, because the seat it renders in cannot
    // see the composer and a reload could throw away a half-written message. Published anyway so a
    // cached older browser half cannot act on a saved true.
    autoReload: false,
    delaySeconds: settings.delaySeconds,
    history: history.slice(0, 10),
    client: clientEvents.slice(0, 5),
  })

  /** Compare the presets with the last signature, so a preset edit reads as a new session. */
  const tookPresetChange = async () => {
    const next = await presetSignature(ctx.get('agentPresets'))
    const changed = presets !== next
    presets = next
    return changed
  }

  /**
   * Whether a file was saved since this plugin last looked at it.
   *
   * HMR's watcher fires its refresh once for a file that is already there when the watch is
   * registered, so without this every start would publish a notice for files nobody touched.
   * @param file - the file HMR says changed.
   * @returns whether its modification time moved.
   */
  const savedSinceLastLook = (file) => {
    let stamp
    try {
      stamp = statSync(file).mtimeMs
    } catch {
      stamp = 0
    }
    if (mtimes.get(file) === stamp) return false
    mtimes.set(file, stamp)
    return true
  }

  /**
   * A bundle file changed. HMR calls this inside its own transaction (`watchConfig`), so the
   * reconciler runs directly; calling `runExclusive` here would be refused as nested.
   * @param file - the changed file.
   */
  const reconcileChange = async (file) => {
    if (!savedSinceLastLook(file)) return
    if (!contentChanged(file)) {
      noteIgnoredTouch(file)
      return
    }
    let outcome
    try {
      outcome = await hmr.reconcileProfile()
    } catch (error) {
      if (error?.message !== 'HMR profile reconciliation must run inside runExclusive') {
        publish('error', file, String(error?.message ?? error).split('\n')[0])
        return
      }
      // The callback ran outside a transaction, which a future HMR may do; open one rather than
      // give up, and report it if that is refused too.
      try {
        outcome = await hmr.runExclusive(() => hmr.reconcileProfile())
      } catch (nested) {
        publish('error', file, String(nested?.message ?? nested).split('\n')[0])
        return
      }
    }
    const presetChanged = await tookPresetChange()
    const warnings = Array.isArray(outcome?.warnings) ? outcome.warnings : []
    const newWarnings = warnings.filter((warning) => !warned.has(warning))
    warned = new Set(warnings)
    const verdict = classify({
      restart: outcome?.restartReason,
      pending: outcome?.pending ?? [],
      newWarnings,
      presetChanged,
      fileKind: isConfigFile(file) ? 'config' : 'module',
    })
    publish(verdict.kind, file, verdict.detail)
  }

  /**
   * The profile's own patch or manifest changed. HMR already reconciles it, so this only says what
   * the window has to do; reconciling again here would be a second, competing transaction.
   * @param file - the changed file.
   */
  const noticeProfileChange = async (file) => {
    const presetChanged = await tookPresetChange()
    publish(presetChanged ? 'session' : 'reload', file, presetChanged ? 'preset' : 'profile')
  }

  // Every file of every folder-installed bundle goes through HMR's own configuration watcher:
  // `hmr.watchConfig` runs its refresh inside the transaction that `reconcileProfile` requires,
  // serialised with every other reload path. This plugin's own folder is skipped, so saving it
  // cannot restart it mid-operation.
  const watched = []
  for (const bundle of bundles) {
    if (bundle.packageDir === ownDir) continue
    for (const file of listWatchedFiles(bundle.packageDir)) watched.push(file)
  }
  let registered = 0
  for (const file of watched) {
    try {
      // Seed the timestamp before HMR registers the path: its watcher reports the file once just
      // for being there, and that is not a save.
      try {
        mtimes.set(file, statSync(file).mtimeMs)
      } catch {
        mtimes.set(file, 0)
      }
      contentChanged(file)
      const dispose = await hmr.watchConfig(file, () => reconcileChange(file))
      ctx.effect(() => dispose, `profile-watch: watch ${file}`)
      registered += 1
    } catch (error) {
      ctx.logger?.warn?.('profile-watch: cannot watch %s: %s', file, String(error?.message ?? error))
    }
  }

  // The profile's own configuration is already registered by HMR. Watch its folder only to know a
  // save happened: a watcher bound to the file dies when an editor replaces it by rename.
  const homePatch = join(profile?.home ?? join(profileDir, '..', '..'), 'cordis.patch.yml')
  const detectionOnly = [profile?.patchPath, join(profileDir, 'package.json'), homePatch]
    .filter((file) => typeof file === 'string' && existsSync(file))
  let detected = 0
  for (const file of detectionOnly) {
    const dir = dirname(file)
    contentChanged(file)
    try {
      const watcher = watch(dir, (_event, name) => {
        if (typeof name !== 'string' || join(dir, name) !== file) return
        if (!contentChanged(file)) {
          noteIgnoredTouch(file)
          return
        }
        noticeProfileChange(file).catch((error) => {
          publish('error', file, String(error?.message ?? error).split('\n')[0])
        })
      })
      ctx.effect(() => () => watcher.close(), `profile-watch: detect ${file}`)
      detected += 1
    } catch (error) {
      ctx.logger?.warn?.('profile-watch: cannot watch %s: %s', file, String(error?.message ?? error))
    }
  }

  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'prefix',
      path: ROUTE,
      handler: async (req, res) => {
        const path = new URL(req.url ?? '/', 'http://localhost').pathname
        try {
          if (req.method === 'GET' && path === `${ROUTE}/state`) return json(res, 200, snapshot())
          if (req.method === 'POST' && path === `${ROUTE}/client`) {
            // The browser half reports here, so "the card never appeared" is answerable from the
            // host log instead of only from a browser console.
            const body = await readJson(req)
            clientEvents.unshift({ at: new Date().toISOString(), ...body })
            if (clientEvents.length > 20) clientEvents.length = 20
            if (!browserHalfHeard) {
              browserHalfHeard = true
              if (browserHalfTimer !== undefined) clearTimeout(browserHalfTimer)
            }
            if (body.event === 'error') {
              ctx.logger?.warn?.('profile-watch: browser half failed (%s): %s', body.where ?? '?', body.message ?? '')
            } else {
              ctx.logger?.info?.('profile-watch: browser half %s', String(body.event ?? 'unknown'))
            }
            return json(res, 200, { ok: true })
          }
          if (req.method === 'POST' && path === `${ROUTE}/settings`) {
            const body = await readJson(req)
            if (typeof body.autoReload !== 'boolean') return json(res, 400, { error: 'autoReload must be a boolean' })
            settings = { ...settings, autoReload: body.autoReload }
            const saved = writeSettings(settingsFile, settings)
            return json(res, saved ? 200 : 500, { ...snapshot(), saved })
          }
          if (req.method === 'POST' && path === `${ROUTE}/consumed`) {
            const body = await readJson(req)
            const consumed = body.seq === undefined || body.seq === sequence
            if (consumed) state = { kind: 'idle', file: '', detail: '', at: new Date().toISOString() }
            return json(res, 200, { ...snapshot(), consumed })
          }
          return json(res, 404, { error: 'not found' })
        } catch (error) {
          return json(res, 400, { error: String(error?.message ?? error) })
        }
      },
    }), 'profile-watch: state route')
  })

  ctx.logger?.info?.(
    'profile-watch: %s bundle(s), %s file(s) reconciled, %s profile file(s) detected',
    bundles.length,
    registered,
    detected,
  )

  // The browser half only exists in a window that booted after this plugin was mounted. Saying so
  // in the log turns "the card never appeared" into a known cause with a known fix.
  const clientTimeout = config.clientTimeoutSeconds === undefined ? 20 : Number(config.clientTimeoutSeconds)
  if (Number.isFinite(clientTimeout) && clientTimeout > 0) {
    browserHalfTimer = setTimeout(() => {
      browserHalfTimer = undefined
      if (browserHalfHeard) return
      ctx.logger?.warn?.('profile-watch: its browser half has not reported; reload the window (Ctrl+R) to load it')
    }, clientTimeout * 1000)
    browserHalfTimer.unref?.()
  }
}
