---
name: haxjobs-build
description: Build or change the HaxJobs app (the Haxjobs and HaxjobsDev DSH profiles, bundle `harness/dsh/haxjobs`) the DSH way, by filling DSH's own seats with the app's plugins. Use before adding a page, a button, a renderer, a projection, a route or a profile row to the app, or when a piece of the window still looks or acts like DSH's coding chat.
---

# Building HaxJobs on DSH

HaxJobs is a job-search app over `hj` and the applicant model. DSH is the runtime under it: everything in DSH is a
plugin, and the app fills DSH's seats with its own plugins, pages and two forks. The person never goes into a DSH coding
chat to see the work: Hax is the conversation, and the places are HaxJobs' own.

The product code lives in the Haxjobs checkout at its repository root: this checkout, not a private records copy. A
change to a bundle is live in a new session only. Read these first:

1. `harness/dsh/haxjobs/README.md` (this bundle), `harness/dsh/hax/README.md` (the Hax layer) and
   `harness/browser/README.md` (the browser path).
2. `AGENTS.md`, `CLAUDE.md` and `docs/ARCHITECTURE.md`, `docs/DESIGN.md` for the current rules and design.
3. `harness/dsh/surfaces.json`: the 37 parts HaxJobs ships on, their kinds and what each is for.

Current places, profiles, versions and homes are shown in the app and described in `harness/dsh/haxjobs/README.md`; do not
copy dated profile or place facts into this skill.

## The pieces

- **Cordis plugin**: a module with `name`, `inject` and `apply(ctx, config)`. It starts only when every injected service
  exists, and everything it registers goes away when it unloads (`ctx.effect`).
- **Host half** (Node, in the DSH process): files, processes, `hj`, routes (`ctx.webServer.register`), agents
  (`ctx.agents.create` with a preset mount, as `hj-data`'s `makeCreator` does), session projections
  (`ctx.sessionProjections.register`). **Client half** (the browser): React through `window.__ModuleLoader__`, slots only.
- **Bundle order** in the app profiles: `@deepseek-ai/dsh-base`, `@haxsys/dsh-haxjobs-web`, `@haxsys/dsh-hax`,
  `@haxsys/dsh-haxjobs`, then the profile's own patch and `--patch`. Later patches win per row. A patch row switches a row
  off (`disabled: true`), replaces its whole `config`, or inserts rows.
- **Profiles**: `Haxjobs` (3184, live) and `HaxjobsDev` (3182, development). `HaxjobsCopy` is not a permanent profile:
  `live-copy.mjs make` makes a named rehearsal copy and a temporary profile on demand, and `remove` deletes it. Profiles
  and the DSH data they need live in HaxJobs' own DSH home, `~/.local/share/haxjobs/dsh-home/profiles`; the old `~/.dsh`
  copies are left as they were. `node harness/dsh/bin/dsh-home.mjs status` shows the homes.
- **Slots**: the window is a tree of seats. `single`: the lowest `priority` wins. `keyed`: one entry per key. `list`:
  additive, by `id` and `order`. `hoc`: layers by `id` and optional `key`; a layer that renders no `children` replaces
  the content. `chain`: the first `select` that matches draws. `ctx.slots.inject(name, () => ctx.slots.register({...},
  Component))` waits for the seat's owner. A part the app does not want is cut from the web bundle or changed in a fork,
  never outranked or hidden.

## Where each part of the app goes

The registered seats are in `harness/dsh/haxjobs/hj-shell/app/entry.jsx`. `surfaces.json` carries the rows, services and
slots the upgrade loop watches; add a row there when a new seat or part must be watched.

| You want | Seat or service | Notes |
|---|---|---|
| The left column | `sidebar.workspaces` (rail), plus `sidebar.brand.mark`, `sidebar.brand.name`, `sidebar.settings` | `harness/dsh/hj-sidebar` is the fork; it has no New session control. `V3Rail` fills the rows. |
| A place | `main`, keyed by the place key (`hj-hub`, `hj-jobs`, `hj-team`, `hj-people`, `hj-you`, `hj-job`, `hj-desk`) | Defined in `app/places.js`, registered in `entry.jsx`. Hax opens DSH's conversation panel (`null`), not a HaxJobs page. `A job` sits under Jobs and `Under the desk` under Team. |
| Hax's header | `conversation.header.frame`, `conversation.header.leading`, `conversation.session.header.actions` | `HaxHeaderLayer`, the For you and profile label, and the run header. |
| A chat message drawn your way | `conversation.chat.node`, keyed by node kind | Used for `turn-process`, `turn-trigger` and the dormant morning row. Replacing `assistant-step` loses streaming, reasoning folding and file mentions; prefer the seats below. |
| A tool row in words | `tool.call.toolview`, keyed by wire name `mcp__hj__<tool>` | Words live in `hj-shell/app/run.js` (`HJ_WORDS`; the test checks it covers every offered `hj` tool). |
| Something under a turn | `conversation.chat.turnTail` (list) | The receipt reads `useProjection('haxjobs.receipt')`, and `TurnArtifacts` renders the turn's artifacts there (`artifact-host.jsx`). |
| Conversation artifacts | `conversation.chat.turnTail` for turn cards; `v3/*Artifact.jsx` and `v3/HaxQuestion.jsx` | Clean cards in the turn, no shelf, no side sheet and no composer-fixed area. Read the `haxjobs-artifacts` skill before changing one. |
| The composer and its dock | `conversation.composer`, `conversation.input.dock` (list, session), `conversation.input.permission`, `conversation.input.placeholder`, `conversation.hero.brand.mark` | `harness/dsh/hj-conversation` is the fork. The dock carries the working list, live line, start card and quote reply. |
| A full-window flow (onboarding, Setup) | a `main` page or the first-run `SetupGate` | `v3/SetupGate.jsx` and `v3/StartCard.jsx`; `v3/ElicitationPanel.jsx` is the learning sheet. |
| A screen action Hax requests | `PAGES` in `hj/lib/app-control.mjs` and `OPENS` in `hj-shell/app/screen.js` | They must match; `haxjobs-screen.test.mjs` checks parity. The projection is `haxjobs.screen`. |
| Ask Hax beside a page | `shell.overlay` (`hj-side`) and `hj-side.chat` | `v3/SideChat.jsx`, host in `hj-data/side-chat.mjs`. |
| A right-hand tab | `sidebarRightTabs.register` plus `sidebar.right.pane.tab` keyed | Check DSH's slot docs before using; HaxJobs does not use it today. |
| State from the chat log | a session projection, read with `useProjection(key)` | Current projections: `haxjobs.task`, `haxjobs.receipt` in `hj-tasks`; `haxjobs.plan`, `haxjobs.screen` in `hj-turn`. Pure folds over events; `turn/start` has `data.turn`, and `tool/call` / `tool/ptc-dispatch-start` carry `name` and `arguments`. |
| The person's data | `hj-data` reads behind `GET /haxjobs/read` | A fixed table of 25 read-only `hj --json` commands; the person's own screen is not scrubbed. |
| A button that does something | an operation in `hj/lib/ops.mjs`, run through `POST /haxjobs/op` | Instant: a checked `hj` write with an undo. Task: Hax or the job's track agent in a chat of its own, shown through `haxjobs.plan` and `haxjobs.task`. Never a sentence typed into a chat. |
| An owner-only action | a dedicated host route in `hj-data/index.js` | `makeApproval`, `makeSettings`, `makeYou`, `makeTeam`, `makePlan`, `makeApp`; same-origin and local-host guard. Never expose it as a Hax tool. |
| A chat the app starts | `makeCreator` in `hj-data` | Pass `agentOptions` from `agentDefaultModel`, as DSH's session controller does, or the first turn fails with no model. |

## The window's code

- **Source and build.** React lives under `harness/dsh/haxjobs/hj-shell/app/`; `entry.jsx` registers the seats and
  `v3/` holds the current place pages and helpers. `app/proto/` holds prototype-derived pieces. The client is bundled
  into the generated `client.js` by `node harness/dsh/haxjobs/hj-shell/build.mjs` (esbuild, with framer-motion and the
  CSS inlined as text). Never edit `client.js` by hand; `build.mjs --check` fails when it is stale.
- **Shared modules.** React and React DOM come from DSH's page. Framer Motion is bundled once inside the factory and
  reached through `motionLib()`. Never add a second React.
- **Themes.** `v3/themes.js` is the one place a colour is chosen. `v3/tokens/check-palettes.mjs --write` writes the CSS
  theme blocks; `v3.css`, `settings.css` and `chat.css` use them. Use the tokens (`--paper`, `--card`, `--ink`, `--ink-2`,
  `--ink-3`, `--rule`, `--blue`, `--action`, and their light and dark values), never a colour in a component. Hax is the
  default theme.
- **Motion.** Motion shows hierarchy and life. Keep it short and respect `prefers-reduced-motion: reduce`. Do not add a
  second animation library; framer-motion is already in the bundle.
- **Views in the chat.** Fences and custom reply pieces register through `entry.jsx` and `fences.jsx` (for example
  `hjQuoteRule` and `hjCarryRule`). Teach Hax any new fence in its persona and a skill in the same change.
- **Remounts.** The chat unmounts and remounts views and folds finished turns. Nothing a person did may live only in
  component state: truth comes from reads and projections, and a local choice goes in the appropriate persisted store or
  the host.
- **Reading state.** Reload the right keys after an action (`reloadV3([...])` or `appStore`); use `showUndo` where the
  action is reversible; use `refAttrs` so Ask Hax can quote the item.

## Hax's side of a change

- **Persona and skills.** Hax's standing instructions are the `hax` preset in `harness/dsh/hax/cordis.patch.yml` and
  `harness/dsh/hax/persona.md`; the test keeps them equal. Shipped Hax skills live in `skills/` and are installed into
  the app home's `.agents/skills` (`~/.haxjobs` live, `~/.haxjobs-dev` in Dev); Hax loads that folder, then the person's
  own `.agents/skills`. Build and design skills live in `.agents/skills/` and are never shipped or loaded by Hax. Edit
  Hax skills only in `skills/` and developer skills only in `.agents/skills/`; `.claude/skills/` is a synced copy of
  `.agents/skills`, made by `node campaign/bin/sync-skills.mjs`. A change to the Hax bundle is live in a new session only.
- **Tools.** Every `hj` MCP tool reaches Hax through the `mcp-hj` row. A new tool in `hj/bin/hj-mcp.mjs` needs its words
  in `hj-shell/app/run.js` (`HJ_WORDS`) and a role kind in `hj/lib/roles.mjs`; a new native tool needs registration in its
  plugin. Tools are seen in a new chat only.
- **Ops.** A button's action is a row in `OPS` (`hj/lib/ops.mjs`): `instant` (a checked `hj` write with an undo) or
  `task` (Hax or a track agent in a background chat). Hax calls the same op through `op_run`, so both callers share one
  path. Every op needs a role rule.
- **Reads.** A new read is a row in `READS` (`hj-data/index.js`) naming the `hj ... --json` command it runs, plus the
  client key in `v3/store.js`.

## Building a slice, in order

1. The `hj` command and MCP tool, with tests (`node --test "hj/test/*.test.mjs"`), on fixtures (such as the Ada person,
   `hj/test/fixtures/person-ada`) or a temporary folder.
2. The read or op that exposes it to the window, with a test (`haxjobs-data`, `haxjobs-v3-reads`, `ops`, `roles`).
3. The page, view or projection, its pure parts tested in the VM loader (`harness/dsh/haxjobs/test/`), then run
   `node harness/dsh/haxjobs/hj-shell/build.mjs`.
4. The persona and skill lines that teach Hax to use it, and the words in `HJ_WORDS` if it is a tool.
5. HaxjobsDev: restart for host changes and patches, reload for client changes after the build; use it by click at 1440
   and 1280 wide, light and dark, with no failed-plugin banner and no console error.
6. Run `node scripts/boundary-scan.mjs`, `node scripts/run-public-tests.mjs` and the focused tests, then the work log.
   Cut a version when the slice is finished and the owner agrees.

The full seat tree is in DSH's own docs inside the DSH copy HaxJobs runs on. Read the installed version rather than an
old online guide. HaxJobs runs on its own copy of DSH (Plan 054) under `~/.local/share/haxjobs/dsh/`;
`node harness/dsh/bin/dsh-app.mjs` says which copy.

## Rules that bite

1. **Data and browsers.** In `Haxjobs`, Hax writes the real search only through `hj` tools, which check every write, and
   fills forms through the owner's Chrome with the HaxJobs extension. `HaxjobsDev` uses made-up synthetic data, test
   services and its own throwaway browser, switched on in `dev.patch.yml`; reset it with
   `node harness/dsh/bin/dev-env.mjs reset`. No test, dev run or rehearsal may use the real search, real mail or a
   signed-in site as a fixture. Never write campaign files from the app.
2. **One operation, two callers.** A button and Hax's tool call the same `hj` operation. A button that types a sentence
   into a chat is the shape the owner rejected on 2026-12-07.
3. **Names.** Nothing permanent is called HaxApp. Packages `@haxsys/dsh-haxjobs*`, plugin ids `haxjobs-*` and `hj-*`,
   routes `/haxjobs/*`, projections `haxjobs.*`. The visible name is `appName` in the patch.
4. **Generated files.** `hj-shell/client.js`, `haxjobs-web/cordis.patch.yml` and fork `lib/client.js` are generated.
   Change sources and rebuild; never hand-edit them.
5. **Words.** Every offered `hj` tool has a line in `HJ_WORDS`; the test checks it against `hj-mcp.mjs`. A new tool needs
   its words in the same change. Unknown tools keep their own name; never invent words for them.
6. **One working copy and versions.** Code is built, tested and committed in the Haxjobs checkout on `main`, tried in
   HaxjobsDev, and reaches the owner's app only in a numbered version (`~/.local/share/haxjobs/app/<number>`), cut with
   `node harness/dsh/bin/release.mjs cut` and chosen in Settings, Desktop and app, or with `release.mjs use`. Never edit
   a version folder or switch version during a run or while the owner is mid-application.
7. **Seats and surfaces.** A new part needs a row in `surfaces.json` (`guard.test.mjs` fails without it) and a row in
   `harness/dsh/creator-authority.json`. A part can report `health(config)` instead of throwing from an async `apply`; DSH
   stops the whole app on an async throw.
8. **Docs stay current.** Update the public docs when behaviour, labels or setup change. Do not copy dated profile or
   place facts into guides; `harness/dsh/haxjobs/README.md` and the app are the current description.
9. **Client contract** (`dsh-client-plugin` skill): name and version in every package, `dsh.client.inject` lists packages,
   `ctx.locale.register(ns, { en: {...} })`, `apply` wrapped in try/catch that logs and rethrows.

## How to work

1. Tests first: `node --test "harness/dsh/haxjobs/test/*.test.mjs"` for the app; engine tests for `hj` (`node --test
   "hj/test/*.test.mjs"`). Pure functions go in a shape module or helper and are tested in the VM loader; `apply` is
   tested against a recording ctx.
2. Build in HaxjobsDev: the `haxjobs-dev` launch entry; open the sign-in link it prints; reload the page for client
   changes after `build.mjs`, and restart the server for host changes and patches.
3. Prove it: no "Failed to load plugins" banner, no console error from a `haxjobs-*` plugin, the feature used by click at
   1440 and 1280 wide, light and dark. A run that uses Hax is said first (what, how long, `deepseek-flash`, the cost).
4. Then `node harness/dsh/haxjobs/snapshot.mjs` if the profile changed, the work log, the public checks, and cut a version
   when the slice is finished.
