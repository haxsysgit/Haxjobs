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
  The plugin list is built in layers: our forks of dsh-base and dsh-web-app (`harness/dsh/haxjobs-base`, `haxjobs-web`,
  Plan 018), `@haxjobs/dsh-hax`, `@haxjobs/dsh-haxjobs`, the profile's
  patch, then `--patch`. A patch row switches a row off (`disabled: true`), replaces its whole `config`, or `insert`s
  rows. `dsh --profile Haxjobs --dump-config` prints the result, with which layer changed each row.
- **Slots**: the window is a tree of seats. `single`: the lowest `priority` wins, so `priority: -1` replaces DSH's
  occupant; since Plan 018 a part the app does not want is cut from our bundles or changed in a fork
  (`harness/dsh/haxjobs-*`, built by `harness/dsh/bin/fork-build.mjs`), never outranked or hidden. `keyed`: one entry per key, and an occupied key is a replacement point. `list`: additive, by `id` and
  `order`. `hoc`: layers by `id` and optional `key`; a layer that renders no `children` replaces the content. `chain`: the
  first `select` that matches draws. `ctx.slots.inject(name, () => ctx.slots.register({...}, Component))` waits for the
  seat's owner.

## Where each part of the app goes

| You want | Seat or service | Notes |
|---|---|---|
| The left column | `sidebar` (single), the rail as its only occupant; `ui-sidebar` is not in `haxjobs-web` | declare `sidebar.settings` so Settings stays |
| The theme of DSH's chrome | `harness/dsh/haxjobs-conversation/src/client/haxjobs-theme.css` | the Register palette on DSH's colour aliases, dark and light |
| The window title | `harness/dsh/haxjobs-layout` (fork of `dsh-client-ui-layout`), built with `DSH_CLIENT_TITLE` | |
| A page | `main`, keyed `haxjobs-<place>`; `ctx.layout.selectPanel(key)` | `selectPanel(null)` is the chat |
| The input bar | the fork's own `HaxComposer` (`harness/dsh/haxjobs-conversation/src/client/skeleton/`), registered by the fork in `conversation.composer.bar` | Plan 018 slice 4: no override from the shell; the empty chat's first message goes out as a `haxjobs:start-chat` window event that `haxjobs-shell` answers |
| A message kind drawn your way | `conversation.chat.node`, keyed by node kind (`user`, `assistant-step`, `tool-call`, `turn-tail`...) | replacing `assistant-step` loses streaming, reasoning folding, images and file mentions; prefer the seats below |
| An hj call as a line in words | `tool.call.toolview`, keyed by wire name `mcp__hj__<tool>` | props `phase`, `block` (`'kind' in block` means settled; `call.argsRaw`, `isError`), `inspect` |
| A live object in Hax's reply | a row in `VIEW_TABLE` (`haxjobs-shell/pages/views.js`), which registers it on `conversation.chat.markdown.fence` keyed by the fence language | owner props `lang`, `code`, `streaming`, `meta`; never register a fence by hand outside the table; taken by DSH: `diff`, `math`, `patch` |
| Something under a turn | `conversation.chat.turnTail` (list) | owner `turn` is a location object: its number is `turn.turn` |
| Empty chat | `conversation.hero.brand.mark` (single) | the fork's hero draws only the mark and Hax's question; DSH's whale frame left with `ui-brand-official`, cut from the web bundle (Plan 018 slice 4) |
| Above the input | `conversation.input.dock` (list, session) | the to-do dock and queue live there |
| A right-hand tab | `sidebarRightTabs.register` plus `sidebar.right.pane.tab` keyed | |
| State from the chat log | a session projection, read with `useProjection(key)` | pure fold over events (`turn/start` has `data.turn`; `tool/call` and `tool/ptc-dispatch-start` carry `name` and `arguments`; hj tools are `mcp__hj__<tool>`) |
| The campaign's data | `haxjobs-data` reads behind `GET /haxjobs/read` | run `hj --json` from the workspace root |
| A button that does something | an operation in `hj/lib/ops.mjs`, run through `POST /haxjobs/op` | instant: a checked hj write with an undo; task: Hax in a background chat, its steps in the card's `haxjobs.oplane` seat. Never a sentence typed into a chat |
| A full-window flow (onboarding, a wizard) | a `main` page keyed `haxjobs-<place>` with its own source file in `haxjobs-shell/pages/` | the window shows it by `ctx.layout.selectPanel`; `pages/onboarding.js` is the first-session page |
| A chat the app starts | `makeCreator` in `haxjobs-data` | pass `agentOptions` from `agentDefaultModel`, as DSH's session controller does, or the first turn fails with no model |

## The window's code (since Plan 029, 11 December)

- **Source and build.** `haxjobs-shell` is written as one file per page (`parts.js`, then `pages/*.js`, in the order of
  `FILES` in `haxjobs-shell/build.mjs`) and built into `client.js` with the forks' pinned esbuild:
  `node harness/dsh/haxjobs/haxjobs-shell/build.mjs`. Never edit `client.js` by hand; `build.mjs --check` (a test runs
  it) fails when it is stale. A new page file goes into `FILES`. The files are the body of one `__ModuleLoader__` factory:
  they share scope, so names must not clash, and `pages/apply.js` closes the plugin object.
- **Modules.** DSH's page gives `react`, `react/jsx-runtime`, `react-dom`, `zod` and
  `@deepseek-ai/dsh-client-ui-primitives` (`TextShimmer`, `DisclosureRow`, `AnimatedRows`, `HoverCard`, `StateDot`,
  `Toast`) through `require`. DSH ships no motion library: `framer-motion@11.18.2` is bundled into `client.js` and
  reached through `motionLib()` in `parts.js`; never add a second React.
- **Motion.** One vocabulary in `parts.js`: `MOTION` (durations, springs, stagger), `riseIn(i)`, and `MotionRoot`,
  which every root the app draws sits under so the Motion setting (Full or Off) and the computer's reduce-motion switch
  both apply. Animate transform and opacity; keep height animations short. The prototype
  (`deliverables/029-the-app/prototype-react`, launch entry `haxjobs-layouts`, port 5179) is the reference for how each
  thing moves.
- **Themes.** `SKINS` in `parts.js` and the theme sheet map each theme onto DSH's `--dsw-alias-*` tokens; Hax is the
  default. Use the tokens (`--paper`, `--ink`, `--ink2`, `--ink3`, `--line`, `--accent`, `--sunk`), never a colour.
- **Views in the chat.** A row in `VIEW_TABLE` gives a fence language its parser (junk returns null, which shows the
  plain code block) and its view. The shared wrapper already gives the placeholder while `streaming`, the fallback when
  the view throws, and one enter animation. Hax names things by id; the view reads the rest from `/haxjobs/read`, so it
  cannot show something Hax made up. Teach Hax the fence in its persona (`harness/dsh/hax/persona.md`) in the same change.
- **Remounts.** The chat unmounts and remounts views at any time and folds finished turns. Nothing a person did may live
  only in component state: truth comes from reads, and a local choice (a card put Later, an answer given) goes in the
  views store `haxjobs.views.v1`, keyed by item id.
- **Scrolling.** The chat owns the scroll and follows the tail. A sideways drag (the deck) uses `drag="x"` and
  `touch-action: pan-y`, so vertical scrolling stays the chat's.
- **The deck** (`pages/deck.js`) is the one swipe component: right is the yes, left is later, buttons and arrow keys do
  the same. Reuse it for any stack of decisions rather than writing another.

## Hax's side of a change

- **Tools.** Every `hj` MCP tool reaches Hax through the `mcp-hj` row in `harness/dsh/hax/cordis.patch.yml`, so a new
  tool in `hj/bin/hj-mcp.mjs` needs no DSH change; it needs its words in `HJ_WORDS` (`pages/running.js`) in the same
  commit, and it is seen in a new chat only.
- **Behaviour.** Hax's standing instructions are `harness/dsh/hax/persona.md`, and its skills are `.agents/skills/`
  (copied by `node campaign/bin/sync-skills.mjs`). A change to the bundle is live in a new session only.
- **Ops.** A button's action is a row in `OPS` (`hj/lib/ops.mjs`): `instant` (a checked hj write with an undo) or `task`
  (Hax in a background chat). Hax calls the same op through `op_run`, so both callers share one path.
- **Reads.** A new read is a row in `READS` (`haxjobs-data/index.js`) naming the `hj ... --json` command it runs.

## Building a slice, in order

1. The `hj` command and MCP tool, with tests (`node --test hj/test/`), on fixtures (the Ada person,
   `hj/test/fixtures/person-ada`) or a temporary folder.
2. The read or op that exposes it to the window, with a test.
3. The page or view, its pure parts tested in the VM loader (`harness/dsh/haxjobs/test/`), then `build.mjs`.
4. The persona and skill lines that teach Hax to use it.
5. HaxjobsDev: reload for client changes, restart for host changes; used by click at 1440 and 1280 wide, light and
   dark, no banner, no console error.

The full seat tree is in DSH's `docs/subsystems/slots.md`, inside `/opt/DSH NEXT/resources/app.asar`. Read it with
`ELECTRON_RUN_AS_NODE=1 "/opt/DSH NEXT/dsh-desktop-next" -e '...fs.readFileSync(...)'`; the archive is the authority, and
the online guides are older.

## Rules that bite

1. **The data rule.** The owner's `Haxjobs` writes the real search only through `hj` tools, which check every write;
   no browser rows, so nothing sends or submits. `HaxjobsDev` runs on the sandbox copy through `dev.patch.yml`. A new
   write goes into `hj` first, as a command and a tool, and the app calls that. Never write campaign files from the app.
2. **One operation, two callers.** A button and Hax's tool call the same `hj` operation. A button that types a sentence
   into a chat is the shape the owner rejected on 2026-12-07.
3. **Names.** Nothing permanent is called HaxApp. Packages `@haxjobs/dsh-haxjobs*`, plugin ids `haxjobs-*`, routes
   `/haxjobs/*`, keys `haxjobs-*`, projections `haxjobs.*`. The visible name is `appName` in the patch.
4. **Styles inside DSH's chat** go into the page once and use a class pair (`.hx-theme.hj-...`), because a later copy of
   the Register sheet wins a tie. Match DSH's row metrics (13px, 24px lines) when sitting beside its rows.
5. **Words.** Every hj tool has a line in `HJ_WORDS` (the test checks it against `hj-mcp.mjs`). A new hj tool needs its
   words in the same change. Unknown tools keep their own name; never invent words for them.
6. **One working copy** (owner, 2026-12-09). Code is written and committed in the checkout root (branch
   `main`), tried in HaxjobsDev on its sandbox, and reaches the owner's app only in a numbered version
   (`AGENTS.md`, "The live app runs a numbered version"). Never
   prove on the owner's real search what HaxjobsDev can prove.
7. **The DSH NEXT desktop app** opens only profiles whose bundles name `@deepseek-ai/dsh-base` and
   `@deepseek-ai/dsh-web-app`; Haxjobs and HaxjobsDev, on our forks (Plan 018), open in the browser only. Renaming or removing a
   profile while the desktop app is open leaves its menu stale, and choosing the old name sends it to Recovery Mode:
   restart the desktop app after any profile rename.
8. **Client contract** (the `dsh-client-plugin` skill): name and version in every package, `dsh.client.inject` lists
   packages, `ctx.locale.register(ns, { en: {...} })`, `apply` wrapped in try/catch that logs and rethrows.

## How to work

1. Tests first: `node --test "harness/dsh/haxjobs/test/*.test.mjs"`. Pure functions go in the client's `shape` and are
   tested in the VM loader; `apply` is tested against a recording ctx.
2. Build in HaxjobsDev: the `haxjobs-dev` launch entry; open the sign-in link it prints; reload the page for client
   changes, and restart the server for host changes and patches.
3. Prove it live: no "Failed to load plugins" banner, no console error from a `haxjobs-*` plugin, the feature used by
   click at 1440 and 1280 wide. A rehearsal that runs Hax is said first (what, how long, `deepseek-flash`, the cost)
   and runs on the sandbox.
4. Then `node harness/dsh/haxjobs/snapshot.mjs` if the profile changed, `hj map --write`, the work log, and cut a
   version when the slice is finished.
