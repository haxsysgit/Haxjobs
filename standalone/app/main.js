// HaxJobs standalone Electron shell (Plan 044). Starts the pinned DSH kernel from the bundle, opens the HaxJobs page in
// its own window, writes the open marker the updater reads, and stops the kernel when the window closes.
const { app, BrowserWindow } = require('electron')
const { spawn } = require('node:child_process')
const { createServer } = require('node:net')
const { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } = require('node:fs')
const { homedir } = require('node:os')
const { dirname, join, resolve } = require('node:path')
const { pathToFileURL } = require('node:url')

const root = resolve(__dirname, '..', '..')
const kernelDir = join(root, 'resources', 'dsh-kernel', 'app')
const kernelBin = join(kernelDir, 'resources', 'app.asar', 'node_modules', '@deepseek-ai', 'dsh', 'lib', 'bin.js')
const updateKey = join(root, 'resources', 'update-public.pub')
const updateFeed = process.env.HAXJOBS_UPDATE_FEED || 'https://github.com/haxsysgit/Haxjobs/releases/latest/download/haxjobs-update-feed.json'
const appHome = process.env.HAXJOBS_HOME || join(homedir(), '.haxjobs')
mkdirSync(appHome, { recursive: true })
let workspace = process.env.HAXJOBS_WORKSPACE
if (!workspace) {
  try {
    const open = JSON.parse(readFileSync(join(appHome, 'haxjobs.json'), 'utf8')).open
    if (open) workspace = join(appHome, 'people', open)
  } catch { /* no opening yet */ }
}
workspace = workspace || join(appHome, 'people', 'owner')

if (process.env.HAXJOBS_NO_SANDBOX === '1') app.commandLine.appendSwitch('no-sandbox')
if (process.env.HAXJOBS_NO_GPU === '1') app.commandLine.appendSwitch('disable-gpu')
if (process.env.HAXJOBS_DISABLE_SHM === '1') app.commandLine.appendSwitch('disable-dev-shm-usage')

const freePort = () => new Promise((done, fail) => {
  const server = createServer()
  server.once('error', fail)
  server.listen(0, '127.0.0.1', () => { const port = server.address().port; server.close(() => done(port)) })
})

const openMarker = process.env.HAXJOBS_OPEN_MARKER || join(homedir(), '.dsh', 'haxjobs-open', 'Haxjobs.url')
const removeOpenMarker = () => {
  try { unlinkSync(openMarker) } catch { /* not there */ }
}

const childDshHome = () => process.env.DSH_HOME || join(homedir(), '.local', 'share', 'haxjobs', 'standalone', 'dsh-home')
let kernel = null
let quitting = false
const stopKernel = () => {
  removeOpenMarker()
  if (!kernel || kernel.exitCode !== null) return
  kernel.kill('SIGTERM')
  setTimeout(() => { try { kernel.kill('SIGKILL') } catch { /* gone */ } }, 3000).unref()
}

app.whenReady().then(async () => {
  if (!existsSync(updateKey)) {
    console.error(`HAXJOBS_SHELL_ERROR the update public key is missing: ${updateKey}`)
    app.exit(1)
    return
  }
  // The shipped Hax skills live in the app home, where Hax loads them. The standalone profile carries the
  // @haxsys/skills package; install its folders beside the kernel's HAXJOBS_HOME before DSH starts, then move any old
  // person-folder skills into the app home too.
  try {
    const profileDir = process.env.HAXJOBS_PROFILE_DIR || join(childDshHome(), 'profiles', process.env.HAXJOBS_PROFILE || 'HaxjobsSolo')
    const installer = join(profileDir, 'node_modules', '@haxsys', 'hj', 'lib', 'skill-install.mjs')
    const source = join(profileDir, 'node_modules', '@haxsys', 'skills')
    const { installShippedSkills, migratePersonSkills } = await import(pathToFileURL(installer).href)
    const done = installShippedSkills({ home: appHome, source })
    if (done.changed) console.error(`HAXJOBS_SKILLS ${done.dir} (${done.installed.length} new, ${done.updated.length} updated, ${done.removed.length} removed)`)
    try {
      const migrated = migratePersonSkills({ home: appHome, source })
      if (migrated.changed) {
        const saved = migrated.backedUp.filter((x) => !x.reused).length
        const commits = migrated.git.filter((x) => x.committed).length
        console.error(`HAXJOBS_SKILLS_MIGRATED ${saved} backed up, ${migrated.copied.length} guide(s) copied, ${migrated.removed.length} old copies removed${commits ? `, ${commits} commit(s)` : ''}`)
      }
      for (const g of migrated.git.filter((x) => x.error)) console.error(`HAXJOBS_SKILLS_GIT_ERROR ${g.person}: ${g.error}`)
    } catch (error) {
      console.error('HAXJOBS_SKILLS_MIGRATE_ERROR ' + (error && error.message ? error.message : String(error)))
    }
  } catch (error) {
    console.error('HAXJOBS_SKILLS_ERROR ' + (error && error.message ? error.message : String(error)))
  }
  const port = await freePort()
  const childEnv = {
    ...process.env,
    ELECTRON_RUN_AS_NODE: '1',
    DSH_APP: kernelDir,
    DSH_HOME: childDshHome(),
    HAXJOBS_HOME: appHome,
    HAXJOBS_WORKSPACE: workspace,
    HJ_WORKSPACE: workspace,
    HAXJOBS_UPDATE_FEED: updateFeed,
    HAXJOBS_UPDATE_PUBLIC_KEY: updateKey,
    HAXJOBS_STANDALONE_DATA: process.env.HAXJOBS_STANDALONE_DATA || join(homedir(), '.local', 'share', 'haxjobs', 'standalone'),
  }
  kernel = spawn(process.execPath, [kernelBin, '--profile', process.env.HAXJOBS_PROFILE || 'HaxjobsSolo', '--host', '127.0.0.1', '--port', String(port), '--no-open'], {
    env: childEnv, stdio: ['ignore', 'pipe', 'pipe'], cwd: root,
  })
  let log = ''
  const ready = await new Promise((done) => {
    const timer = setTimeout(() => done({ error: 'the kernel did not become ready in 60 seconds' }), 60000)
    const check = () => {
      const failed = /^\s*hj-guard \((?:file:|\.|\/)[^\n]*?\): (\S.*)$/m.exec(log)
      if (failed) { clearTimeout(timer); done({ error: `hj-guard did not load: ${failed[1]}` }); return }
      const match = /dsh web: (http:\/\/\S+)/.exec(log)
      // Like serve.mjs: the window opens once the guard is in place, even when a part is limited during first-run setup.
      if (match && /^hj-guard: ready$/m.test(log)) { clearTimeout(timer); done({ url: match[1] }) }
    }
    kernel.stdout.on('data', (chunk) => { log += chunk; check() })
    kernel.stderr.on('data', (chunk) => { log += chunk; check() })
    kernel.once('exit', (code) => { clearTimeout(timer); done({ error: `the kernel exited with code ${code}` }) })
    check()
  })
  if (ready.error) {
    console.error('HAXJOBS_SHELL_ERROR ' + ready.error + '\n' + log.slice(-2000))
    app.exit(1)
    return
  }
  kernel.stdout.on('data', (chunk) => process.stdout.write(chunk))
  kernel.stderr.on('data', (chunk) => process.stderr.write(chunk))
  mkdirSync(dirname(openMarker), { recursive: true })
  writeFileSync(openMarker, ready.url + '\n')
  const window = new BrowserWindow({ width: 1440, height: 900, show: true, title: 'HaxJobs', backgroundColor: '#f7f5ef' })
  window.on('closed', () => { if (!quitting) { quitting = true; stopKernel() } })
  await window.loadURL(ready.url)
  if (process.env.HAXJOBS_AUTOQUIT_MS) {
    setTimeout(() => { if (!quitting) { quitting = true; stopKernel(); app.quit() } }, Math.max(1000, Number(process.env.HAXJOBS_AUTOQUIT_MS) || 0))
  }
  if (process.env.HAXJOBS_SHOT) {
    let text = ''
    for (let attempt = 0; attempt < 24; attempt += 1) {
      await new Promise((done) => setTimeout(done, 500))
      text = await window.webContents.executeJavaScript('document.body.innerText || ""')
      if (text.trim() && !/Loading plugins/i.test(text)) break
    }
    await new Promise((done) => setTimeout(done, 800))
    const image = await window.webContents.capturePage()
    writeFileSync(process.env.HAXJOBS_SHOT, image.toPNG())
    console.log('HAXJOBS_SHELL_RESULT ' + JSON.stringify({ title: await window.webContents.executeJavaScript('document.title'), text: text.replace(/\\s+/g, ' ').slice(0, 200), size: image.getSize() }))
    quitting = true
    stopKernel()
    app.quit()
  }
}).catch((error) => {
  removeOpenMarker()
  console.error('HAXJOBS_SHELL_ERROR ' + (error && error.stack ? error.stack : String(error)))
  app.exit(1)
})

app.on('before-quit', () => { if (!quitting) { quitting = true; stopKernel() } })
app.on('window-all-closed', () => { if (!quitting) { quitting = true; stopKernel() } app.quit() })
