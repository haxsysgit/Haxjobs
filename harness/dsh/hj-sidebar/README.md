# hj-sidebar (fork)

HaxJobs' fork of `@deepseek-ai/dsh-client-ui-sidebar` 0.3.0-rc.1 (Plan 033), the left column shell.

- `src/` is DSH's shipped source (MIT), copied unchanged except the HaxJobs edits listed below.
- `lib/client.js` is built from it by `node build.mjs` (esbuild + `harness/dsh/bin/fork-build.mjs`).

## HaxJobs edits in this fork

- **New session row (`src/client/SidebarRoot.tsx`)**: the "+ New Session" row above the places is not drawn.
- **Brand row (`SidebarRoot.tsx`)**: the brand mark and name are a plain span, never a New session button.
- **Window-chrome controls (`HeaderLeadingControls.tsx`)**: only the sidebar opener is drawn; the Desktop New session
  button is gone.

HaxJobs shows one Hax and rolls its underlying DSH session over by itself; there is no New session control anywhere
the person can reach. Task runs and Track team sessions are not the person's chat and stay untouched.

## Mount

`harness/dsh/bin/web-bundle.mjs` replaces the generated `ui-sidebar` row with row id `hj-sidebar` and the file URL
`file://$HOME/Haxjobs/harness/dsh/hj-sidebar/lib/index.js`.
