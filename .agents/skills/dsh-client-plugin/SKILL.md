---
name: dsh-client-plugin
description: Author, debug, or review a DeepSeek Harness client (browser) plugin or a bundle that adds one. Use when a Web UI page or panel fails with "Failed to load plugins", when wiring slots/locale/remote services, or when packaging a client plugin into a bundle.
---

# DSH client plugin

The browser half of a Harness plugin is a hand-written ModuleLoader bundle plus a
`dsh.client` manifest. Most failures are contract mistakes, and they are silent:
the host logs nothing, and the UI only says "Failed to load plugins".

## Non-negotiables

1. **Package manifest**: every package reached by the loader needs `name` and a
   non-empty `version`; the host plugin-package inventory reads them on every
   model request and throws REQUEST_EXTENSION when either is missing.
2. **`dsh.client.inject` names the packages**, not the services. If the plugin
   injects `remote.workspaceFiles`, list `@deepseek-ai/dsh-api-workspace-files`.
   If it injects `slots`, list `@deepseek-ai/dsh-client-ui-slots`. A missing
   package leaves the service absent and the fiber never activates.
3. **`ctx.locale.register(ns, { en: dictionary })`** takes a map of locale ids to
   dictionaries. Passing a flat dictionary makes every message key look like a
   locale id and throws `locale id "x" is not a BCP 47-style tag`.
4. **Wrap `apply` in try/catch that logs and rethrows.** Cordis records FAILED
   without printing the exception; the wrapper is the only cheap way to see it.
5. **Slot descriptors** need `name`, `id`, `order`, and often `locale`; register
   inside `ctx.effect(() => ctx.slots.inject(...))`.

## Verify before claiming done

For the HaxJobs bundle (the `haxjobs-build` skill has the rest):

    node --test "harness/dsh/haxjobs/test/*.test.mjs"
    node harness/dsh/haxjobs/hj-shell/build.mjs --check

Then open the profile in a browser (HaxjobsDev: launch entry `haxjobs-dev`, port 3182) and read the console. The
contract tests load the client in a VM; only a real page proves there is no "Failed to load plugins" banner. Never
report a client plugin as working from the host log alone.

## Diagnosing a failed entry

1. Open the page and read the banner text and the console.
2. For the exception, re-run the same page and capture the browser console. The
   ad-hoc recipe is in the repo history: headless Chrome with
   `--remote-debugging-port`, connect over WebSocket, enable `Runtime`, reload,
   read `Runtime.consoleAPICalled`.
3. Read the exact API shape from an installed package rather than guessing. HaxJobs runs on its own DSH copy;
   `node harness/dsh/bin/dsh-app.mjs` says which one. The packages are inside that copy's `node_modules/@deepseek-ai/`,
   read with Electron's Node (`ELECTRON_RUN_AS_NODE=1 .../dsh-desktop-next script.cjs`). Shipped bundles are the
   contract examples.
