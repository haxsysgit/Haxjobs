# Developer install (source checkout)

For Linux, release tags now carry a self-installing AppImage, an update archive and a signed update feed; see
[STANDALONE.md](STANDALONE.md). Clean-slate first-run setup inside the standalone window is still being built, so a
person folder under `~/.haxjobs` is needed first. This page covers the source-linked developer install: a DSH profile
that links the bundles in this checkout. It is for trying the product and working on it.

## Prerequisites

- **Node 24** or later, with **pnpm** on `PATH`.
- **DeepSeek Harness (DSH) Next desktop** installed locally. `DSH_APP` defaults to `/opt/DSH NEXT`; set it if yours is
  somewhere else.
- **Chrome** for the HaxJobs browser extension (optional for the app shell and tests).
- A DeepSeek account signed in through DSH for model runs.

The pinned DSH version is in `harness/dsh/proven-dsh.json`. The scripts for trying a candidate DSH release and checking
the app's surfaces are in `harness/dsh/bin/`; the current status is in [ROADMAP.md](ROADMAP.md).

On first run HaxJobs uses the installed DSH when it matches the pinned version. To give HaxJobs a locked copy of its own,
so an update of the desktop app cannot change what HaxJobs runs on:

```bash
node harness/dsh/bin/dsh-app.mjs take
node harness/dsh/bin/dsh-app.mjs status
```

## Install the profile

From the repository root:

```bash
pnpm install --dir hj
node scripts/install-profile.mjs --profile Haxjobs
node scripts/doctor.mjs --profile Haxjobs
```

`install-profile.mjs` writes `$HAXJOBS_DSH_HOME/profiles/Haxjobs/package.json` with links to this checkout's local
bundles (`hax`, `haxjobs`, `haxjobs-web`, `hj-conversation`, `hj-sidebar`, `hj-policy`), copies the profile's own patch layer, and
runs `pnpm install` in the profile folder. HaxJobs' own DSH home is `~/.local/share/haxjobs/dsh-home` by default; the
desktop app's `DSH_HOME` is not used. It never installs globally and refuses to replace a different existing profile
unless `--force` is passed.

Useful flags:

```bash
node scripts/install-profile.mjs --profile Haxjobs --home /path/to/haxjobs-dsh-home --dry-run
node scripts/install-profile.mjs --profile Haxjobs --no-install   # write files only
```

`Haxjobs` is the default for a fresh developer install. A development profile such as `HaxjobsDev` can be installed
with a throwaway person folder; never point a development profile at a real search.

## Create a person folder

The repository contains no real person's data. A small synthetic demo person lives at `lab/fixtures/demo` for tests and
local walkthroughs (`cd lab/fixtures/demo && node ../../../hj/bin/hj.mjs brief`). Create your own person folder under
`~/.haxjobs` for real work:

```bash
node hj/bin/hj.mjs init "Your Name"
```

Clean-slate onboarding is still being built. For now, a new person folder can be inspected through the CLI and the app
shell, and synthetic fixtures under `lab/fixtures/` show the shape of a populated folder.

## Run the app

```bash
node harness/dsh/bin/serve.mjs --profile Haxjobs --host 127.0.0.1 --port 3181
```

Open the printed sign-in URL in Chrome (or use the `haxjobs` launcher if you have one installed). The URL is a process
credential: do not share it. `serve.mjs` also writes the current URL to `~/.dsh/haxjobs-open/<profile>.url` with owner-only
permissions; stop the server with Ctrl-C.

The profile's patch rows resolve the checkout, the active workspace and the tools folder from the environment:

| Variable | Purpose | Default |
|---|---|---|
| `DSH_APP` | DSH Next install folder | `/opt/DSH NEXT` |
| `HAXJOBS_DSH_HOME` | HaxJobs' own DSH home and profiles (the desktop app's `DSH_HOME` is not used) | `~/.local/share/haxjobs/dsh-home` |
| `HAXJOBS_HOME` | person folders, mail, secrets and backups | `~/.haxjobs` |
| `HAXJOBS_WORKSPACE` / `HJ_WORKSPACE` | the person folder a session runs in | set by `serve.mjs` |
| `HJ_CODE` / `HAXJOBS_ROOT` | checkout root for the MCP server and browser helper | `process.cwd()` |
| `HAXJOBS_TOOLS` | folder holding `node_modules/chrome-devtools-mcp` | `$HOME/hax-tools` |

## Browser extension and helper

The HaxJobs browser extension and native helper are in `harness/browser/`. The extension is loaded unpacked from
`harness/browser/extension` (there is no Chrome Web Store listing yet; the direct zip is built for releases). Register
the native helper once with `node harness/browser/host/register.mjs` (Linux and Windows; `--browser all` covers Chrome,
Edge and Brave); see `harness/browser/README.md`. Signed-in, high-sensitivity sites run in human mode and stop on
security checks.

## Keep the checkout and app updated automatically

The public `main` branch is the one source of app code. On a computer with user systemd services, install the local
auto-updater once from the repository root:

```bash
node harness/dsh/bin/auto-update.mjs install
```

It runs every 10 minutes and does the update in the background:

- it fetches `origin/main` and moves this checkout forward only when it is on `main` with no uncommitted changes. If a
  work branch is using the checkout or it has uncommitted changes, it waits and does nothing;
- it installs the `hj` or UI shell packages again if their lockfile changed;
- when app code changed since the newest version, it waits until the live app is closed, the background worker is not
  running a job, and the change has been on `main` for 10 minutes, so a work lane can cut its own version first. If no
  version exists by then, it runs the version tests and cuts one. If a version appears or `main` moves while the tests
  run, it makes nothing and tries again later. Commits that only change docs or workflows do not make a version;
- it switches the live app to the newest version as soon as the background worker is not running a job. If the app
  is open, it keeps running the version it started with; the next start uses the new version. It waits rather than
  interrupt a background job;
- it sends a desktop notification once when a new version is ready but waiting for a quiet moment, and once when the
  switch has happened. The same version is not announced twice.

If a test or dependency install fails, the version in use is left alone. The reason is written to the log:

```bash
journalctl --user -u haxjobs-auto-update.service
```

Check or remove the timer with:

```bash
node harness/dsh/bin/auto-update.mjs status
node harness/dsh/bin/auto-update.mjs uninstall
```

When the timer switches versions while HaxJobs is open, the running app keeps its old copy. Close and reopen it to
use the new version, or pick the version in Settings to move at once. This automates updates from this source checkout
only. It does not change the DSH copy, build an installer or update a packaged desktop app; those belong to packaging
work.

## Not yet done

- A signed desktop app, one-click installer and automatic updates for packaged installs.
- A finished fresh-account onboarding path in the app.
- A published extension and a supported DSH version matrix.
- A hosted or multi-user service.

These are tracked in [ROADMAP.md](ROADMAP.md).
