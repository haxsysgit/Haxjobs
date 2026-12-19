# Developer install (source checkout)

HaxJobs is not yet shipped as a signed desktop app or one-click installer. This page covers the current source-linked
developer install: a DSH profile that links the bundles in this checkout. It is for trying the product and working on
it, not for a non-technical user's first run yet.

## Prerequisites

- **Node 24** or later, with **pnpm** on `PATH`.
- **DeepSeek Harness (DSH) Next desktop** installed locally. `DSH_APP` defaults to `/opt/DSH NEXT`; set it if yours is
  somewhere else.
- **Chrome** for the HaxJobs browser extension (optional for the app shell and tests).
- A DeepSeek account signed in through DSH for model runs.

The pinned DSH version is in `harness/dsh/proven-dsh.json`. The upgrade loop and compatibility notes are in
`harness/dsh/README.md` and `deliverables` is not part of the public repository; the public summary is in
[ROADMAP.md](ROADMAP.md).

## Install the profile

From the repository root:

```bash
pnpm install --dir hj
node scripts/install-profile.mjs --profile HaxJobs
node scripts/doctor.mjs --profile HaxJobs
```

`install-profile.mjs` writes `$DSH_HOME/profiles/HaxJobs/package.json` with links to this checkout's local bundles
(`hax`, `haxjobs`, `haxjobs-web`, `hj-conversation`, `hj-sidebar`), copies the profile's own patch layer, and runs
`pnpm install` in the profile folder. It never installs globally and refuses to replace a different existing profile
unless `--force` is passed.

Useful flags:

```bash
node scripts/install-profile.mjs --profile HaxJobs --home /path/to/dsh-home --dry-run
node scripts/install-profile.mjs --profile HaxJobs --no-install   # write files only
```

`HaxjobsDev` is the development profile name the maintainer uses for the sandbox (`~/.haxjobs-dev`); `HaxJobs` is the
default for a fresh developer install.

## Create a person folder

The repository contains no real person's data. A small synthetic demo person lives at `lab/fixtures/demo` for tests and
local walkthroughs (`cd lab/fixtures/demo && node ../../../hj/bin/hj.mjs brief`). Create your own person folder under
`~/.haxjobs` for real work:

```bash
node hj/bin/hj.mjs init "Your Name"
```

The app starts in Setup when onboarding is not finished. Clean-slate onboarding is still in development; for now a new
person folder can be inspected through the CLI and the app shell, and synthetic fixtures under `lab/fixtures/` show the
shape of a populated folder.

## Run the app

```bash
node harness/dsh/bin/serve.mjs --profile HaxJobs --host 127.0.0.1 --port 3181
```

Open the printed sign-in URL in Chrome (or use the `haxjobs` launcher if you have one installed). The URL is a process
credential: do not share it. `serve.mjs` also writes the current URL to `~/.dsh/haxjobs-open/<profile>.url` with owner-only
permissions; stop the server with Ctrl-C.

The profile's patch rows resolve the checkout, the active workspace and the tools folder from the environment:

| Variable | Purpose | Default |
|---|---|---|
| `DSH_APP` | DSH Next install folder | `/opt/DSH NEXT` |
| `DSH_HOME` | DSH home and profiles | `~/.dsh` |
| `HAXJOBS_HOME` | person folders, mail, secrets and backups | `~/.haxjobs` |
| `HAXJOBS_WORKSPACE` / `HJ_WORKSPACE` | the person folder a session runs in | set by `serve.mjs` |
| `HJ_CODE` / `HAXJOBS_ROOT` | checkout root for the MCP server and browser helper | `process.cwd()` |
| `HAXJOBS_TOOLS` | folder holding `node_modules/chrome-devtools-mcp` | `$HOME/hax-tools` |
| `HAXJOBS_LINKEDIN_PROFILE` | your own LinkedIn profile slug, so its views do not count as profile views | unset |

## Browser extension and helper

The HaxJobs browser extension and native helper are in `harness/browser/`. They are loaded manually in Chrome for now;
the extension is not packaged or in a store. See `harness/browser/README.md`. Signed-in, high-sensitivity sites run in
human mode and stop on security checks.

## Not yet done

- A signed desktop app, one-click installer and automatic updates.
- A finished fresh-account onboarding path in the app.
- A published extension and a supported DSH version matrix.
- A hosted or multi-user service.

These are tracked in [ROADMAP.md](ROADMAP.md).
