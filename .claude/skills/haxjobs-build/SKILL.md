---
name: haxjobs-build
description: Build or change the HaxJobs app (the Haxjobs and HaxjobsDev DSH profiles, bundle `harness/dsh/haxjobs`) the DSH way, by filling DSH's own seats with the app's plugins. Use before adding a page, a button, a renderer, a projection, a route or a profile row to the app, or when a piece of the window still looks or acts like DSH's coding chat.
---

# Building HaxJobs on DSH

HaxJobs is a user interface over `hj` and the applicant model. DSH is the runtime under it: everything in DSH is a
plugin, and the app replaces or adds plugins. It does not ask the user to go into a DSH chat to see its work. Read
`harness/dsh/haxjobs/README.md` first, then `lab/dsh-how-it-works.md` for the background.

## The pieces

- **Cordis plugin**: a module with `name`, `inject` and `apply(ctx, config)`. It starts only when every injected service
  exists, and everything it registers goes away when it unloads (`ctx.effect`).
- **Host half** (Node, in the dsh process): files, processes, `hj`, routes (`ctx.webServer.register`), agents
  (`ctx.agents.create` with a preset mount, as `haxjobs-data`'s `makeCreator` does), session projections
  (`ctx.sessionProjections.register`). **Client half** (the browser): React through `window.__ModuleLoader__`, slots only.
- **Profile**: `~/.dsh/profiles/<name>/` with `package.json` (`dsh.profile.bundles`, in order) and `cordis.patch.yml`.
  The plugin list is built in layers: dsh-base, dsh-web-app, `@local/dsh-hax`, `@local/dsh-haxjobs`, the profile's
  patch, then `--patch`. A patch row switches a row off (`disabled: true`), replaces its whole `config`, or `insert`s
  rows. `dsh --profile Haxjobs --dump-config` prints the result, with which layer changed each row.
- **Slots**: the window is a tree of seats. `single`: the lowest `priority` wins, so `priority: -1` replaces DSH's
  occupant. `keyed`: one entry per key, and an occupied key is a replacement point. `list`: additive, by `id` and
  `order`. `hoc`: layers by `id` and optional `key`; a layer that renders no `children` replaces the content. `chain`: the
  first `select` that matches draws. `ctx.slots.inject(name, () => ctx.slots.register({...}, Component))` waits for the
  seat's owner.

## Where each part of the app goes

| You want | Seat or service | Notes |
|---|---|---|
| The left column | `sidebar` (single) with `ui-sidebar` off | declare `sidebar.settings` so Settings stays |
| A page | `main`, keyed `haxjobs-<place>`; `ctx.layout.selectPanel(key)` | `selectPanel(null)` is the chat |
| The input bar | `conversation.composer.bar` (single, priority -1) | |
| A message kind drawn your way | `conversation.chat.node`, keyed by node kind (`user`, `assistant-step`, `tool-call`, `turn-tail`...) | replacing `assistant-step` loses streaming, reasoning folding, images and file mentions; prefer the seats below |
| An hj call as a line in words | `tool.call.toolview`, keyed by wire name `mcp__hj__<tool>` | props `phase`, `block` (`'kind' in block` means settled; `call.argsRaw`, `isError`), `inspect` |
| A live object in Hax's reply | `conversation.chat.markdown.fence`, hoc keyed by fence language | owner props `lang`, `code`, `streaming`, `meta`; the session-scoped `inject(sessionId)` gives the chat |
| Something under a turn | `conversation.chat.turnTail` (list) | owner `turn` is a location object: its number is `turn.turn` |
| Empty chat | `conversation.hero.brand.mark` (single), `conversation.hero.frame` (hoc; shadow `pixel-whale`) | |
| Above the input | `conversation.input.dock` (list, session) | the to-do dock and queue live there |
| A right-hand tab | `sidebarRightTabs.register` plus `sidebar.right.pane.tab` keyed | |
| State from the chat log | a session projection, read with `useProjection(key)` | pure fold over events (`turn/start` has `data.turn`; `tool/call` and `tool/ptc-dispatch-start` carry `name` and `arguments`; hj tools are `mcp__hj__<tool>`) |
| The campaign's data | `haxjobs-data` reads behind `GET /haxjobs/read` | run `hj --json` from the workspace root |

The full seat tree is in DSH's `docs/subsystems/slots.md`, inside `/opt/DSH NEXT/resources/app.asar`. Read it with
`ELECTRON_RUN_AS_NODE=1 "/opt/DSH NEXT/dsh-desktop-next" -e '...fs.readFileSync(...)'`; the archive is the authority, and
the online guides are older.

## Rules that bite

1. **The data rule.** The owner's `Haxjobs` writes the real search only through `hj` tools, which check every write;
   no browser rows, so nothing sends or submits. `HaxjobsDev` runs on the sandbox copy through `dev.patch.yml`. A new
   write goes into `hj` first, as a command and a tool, and the app calls that. Never write campaign files from the app.
2. **One operation, two callers.** A button and Hax's tool call the same `hj` operation. A button that types a sentence
   into a chat is the shape the owner rejected on 2026-12-07.
3. **Names.** Nothing permanent is called HaxApp. Packages `@local/dsh-haxjobs*`, plugin ids `haxjobs-*`, routes
   `/haxjobs/*`, keys `haxjobs-*`, projections `haxjobs.*`. The visible name is `appName` in the patch.
4. **Styles inside DSH's chat** go into the page once and use a class pair (`.hx-theme.hj-...`), because a later copy of
   the Register sheet wins a tie. Match DSH's row metrics (13px, 24px lines) when sitting beside its rows.
5. **Words.** Every hj tool has a line in `HJ_WORDS` (the test checks it against `hj-mcp.mjs`). A new hj tool needs its
   words in the same change. Unknown tools keep their own name; never invent words for them.
6. **Client contract** (the `dsh-client-plugin` skill): name and version in every package, `dsh.client.inject` lists
   packages, `ctx.locale.register(ns, { en: {...} })`, `apply` wrapped in try/catch that logs and rethrows.

## How to work

1. Tests first: `node --test "harness/dsh/haxjobs/test/*.test.mjs"`. Pure functions go in the client's `shape` and are
   tested in the VM loader; `apply` is tested against a recording ctx.
2. Build in HaxjobsDev: the `haxjobs-dev` launch entry; open the sign-in link it prints; reload the page for client
   changes, and restart the server for host changes and patches.
3. Prove it live: no "Failed to load plugins" banner, no console error from a `haxjobs-*` plugin, the feature used by
   click at 1440 and 1280 wide. A rehearsal that runs Hax is said first (what, how long, `deepseek-flash`, the cost)
   and runs on the sandbox.
4. Then `node harness/dsh/haxjobs/snapshot.mjs` if the profile changed, `hj map --write`, the work log, and restart
   `haxjobs` only when the slice is finished.
