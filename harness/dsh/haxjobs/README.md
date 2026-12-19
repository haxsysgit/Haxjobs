# HaxJobs bundle

The HaxJobs app: the bundle behind the HaxJobs profile (3181) and HaxjobsDev (3182). It began with Plan 017 (017a to
017j) and was named HaxApp until 2026-12-07, when the owner settled the name: "the true profile will be ... Haxjobs".
HaxJobs v3 (Plan 033, admitted 2026-12-15) is the current build: the interface is HaxJobs' own over DSH's sessions,
presets, tools, permissions, schedule, files and models.

- Built on DSH: a bundle of plugins that fill DSH's own seats. DSH keeps the plumbing (session log, conversation assembly,
  streaming, input actions, approvals); the app draws what the person sees.
- Hax works on the real search through the `hj` tools and their checks, with no browser (owner, 2026-12-07: "yes, write
  the real search through hj"). The sandbox copy is for rehearsals in HaxjobsDev only.
- The app runs on DSH 0.3.0-rc.1 with desktop 2.0.27-next (Plan 031, built 13 December; `harness/dsh/proven-dsh.json` and
  `node harness/dsh/bin/port-verdict.mjs` check the surfaces).

| Path | What |
|---|---|
| `cordis.patch.yml` | The bundle's rows: DSH's sidebar off, no browser, the permission preset, and the plugins below |
| `dev.patch.yml` | HaxjobsDev's overrides: every tool, log, read and chat on the sandbox copy |
| `hj-shell/` | The window of 017j: the rail, one page per place, our composer bar and the conversation seats. Plan 033 rewrites it for v3's places; kept running for the live app until then |
| `hj-data/` | Host half: `GET /haxjobs/read` (read-only `hj --json` commands, a role's papers and story), `POST /haxjobs/answer`, `POST /haxjobs/op` (an `hj` operation, or Hax started on one), the CV PDFs. Plan 033 S1 extends the reads: full `readModel`, `readBank` and a new `readRules`, with the server-side privacy scrub and no raw contact email |
| `hj-tasks/` | Session projections: `haxjobs.task` (a chat as steps) and `haxjobs.receipt` (each turn's hj writes). Plan 033 S3 ports it as the basis for Under the desk's run view |
| `hj-context/` | Gives Hax the site guidance for the action in hand, by URL |
| `hj-sites/` | `site_fill` and the site workflows |
| `brand/` | The Hax box and the HaxJobs logo, from the summit video's end card; sent to the page inline. Kept for v3 |
| `contract/` | Plugin contract tests (fills, navigate, context, human sites); engine tests, not UI. Kept |
| `sandbox.mjs` | Makes and refreshes the sandbox copy, `~/.dsh/haxjobs-sandbox/ws` |
| `snapshot.mjs` | Copies `~/.dsh/profiles/Haxjobs` settings into `profile/`; refuses any other profile |
| `profile/` | The last snapshot of the Haxjobs profile's own settings |
| `test/` | `node --test "harness/dsh/haxjobs/test/*.test.mjs"` |

The 017i Register mockup that the window was built from moved to `archive/2026-12/dsh-design-017i/` on 2026-12-15.

## Opening it

- **From the app list:** HaxJobs opens the live app on 3181; HaxJobs Dev opens HaxjobsDev on 3182. Both entries
  (`~/.local/share/applications/haxjobs-app.desktop` and `haxjobs-dev.desktop`) call `harness/dsh/bin/haxjobs-open`,
  which must be executable.
- **From a terminal:** `haxjobs` opens the live app; `haxjobs dev` opens HaxjobsDev; `haxjobs --help` lists both.
  `~/.local/bin/haxjobs` is a symlink to `harness/dsh/bin/haxjobs-open`.
- The server must be running (its launch entry); `serve.mjs` keeps the current sign-in link in
  `~/.dsh/haxjobs-open/<profile>.url` and removes it on stop.

## HaxJobs v3 (Plan 033)

The design source is `haxjobs-design` (`PRODUCT.md`, `interface/prototype-v3/`, its `DESIGN.md`); copies of
the handoff and design docs are in `plans/discussion/haxjobs-v3/`. The plan is `plans/033-haxjobs-v3.md`.

- **Places:** Today (the lead session `hax-lead`: chat, morning, one ask, opportunity cards, composer), For you (a sheet
  of needs and updates), Track team (the roster: Hax and one track agent per active track), Under the desk (runs by day,
  then one session; raw trail behind the power switch), Jobs and A job, People, You (Applicant model, Person rules,
  Answer bank, Documents, Permissions, Settings). No Plan place.
- **Presets:** `hax-lead`; `hax-track-<track>` one per active track; run presets `hax-run-watch`, `hax-run-check`,
  `hax-run-pack`, `hax-run-followup`, `hax-run-mail`. A proposed track starts no agent until the person agrees;
  `track_remove` stops an added track's agent.
- **Lanes:** `hj` (`hj/`, `hj/test/`), data (`hj-data/`), app (this bundle's UI and `harness/dsh/hax/`); the read
  lands first in every slice.
- **Kept from the 017 bundle:** `brand/`, `contract/`, `hj-context/`, `hj-sites/`, `hj-data/` (extended),
  `hj-tasks/` (ported), `hax/` (persona checked against `PRODUCT.md` and the person rules' Voice), `hj-policy/`,
  `profile-watch/` and `haxjobs-web/`.

## Two profiles: Haxjobs and HaxjobsDev

| Profile | Port | Launch entry | For |
|---|---|---|---|
| `Haxjobs` | 3181 | `haxjobs` | The owner's app: the live checkout's code on the real search. Restarted automatically after a promotion. |
| `HaxjobsDev` | 3182 | `haxjobs-dev` | Building: this checkout's code on the sandbox copy (`--patch dev.patch.yml`). Restart it as often as needed. |

### The two profiles (one working copy since 2026-12-09)

| | Code | Data | Browser | Mail |
|---|---|---|---|---|
| Haxjobs (live) | `$HAXJOBS_ROOT`, branch `main` | the real search | the owner's Chrome | his inbox |
| HaxjobsDev | `$HAXJOBS_ROOT` (one working copy since 2026-12-09) | a person folder under `~/.haxjobs-dev`, never the real search | none | none |

- One working copy (owner, 2026-12-09): code is built, tested and committed in `$HAXJOBS_ROOT`. Tests use
  fixtures and temporary folders; HaxjobsDev tries the app on the sandbox under `~/.haxjobs-dev`. A change reaches the
  owner's app when the `haxjobs` launch entry is restarted; restart it automatically after a promotion (owner,
  2026-12-09), and start it if it is not running. `promote.mjs` and the dev worktree are retired.
- `node harness/dsh/haxjobs/sandbox.mjs refresh --discard` gives HaxjobsDev a fresh sandbox copy.
- Build and try on HaxjobsDev (3182) and the sandbox; never touch the live app on 3181 or its data before Plan 033 S6
  and the owner's word.

`HaxJobs` (capital J) is a different profile: the workbench the DSH desktop app runs the campaign in. The app is never
installed there.

Each profile loads this bundle and `harness/dsh/hax` by link from its own checkout (Haxjobs from live, HaxjobsDev from the dev worktree). They
were renamed from `HaxApp` and `HaxAppDev` by moving the folders and re-linking:

    dsh plugin --profile Haxjobs remove @local/dsh-haxapp
    dsh plugin --profile Haxjobs add @local/dsh-haxjobs@link:<repo>/harness/dsh/haxjobs

Bundle order: dsh-base, dsh-web-app, @local/dsh-hax, @local/dsh-haxjobs, then dsh-annotation and dsh-mask
(`dshmarket` and `dsh-bridge-next` are listed and never load). The dev server's sign-in link is printed in its log
(`dsh web: http://127.0.0.1:3182/?token=...`).

## The conversation's seats (017j; DSH 0.3.0-rc.1 since Plan 031)

| What | Seat | How |
|---|---|---|
| An hj call as a line in words | `tool.call.toolview`, keyed by wire name | one key per tool, `mcp__hj__<tool>`; DSH keeps the call tree, pairing and Inspect |
| A live object in Hax's reply | `conversation.chat.markdown.fence`, hoc keyed by language | layers `role` and `choice` with no children, so the object replaces the code block |
| The receipt under a turn | `conversation.chat.turnTail`, list | reads `useProjection('haxjobs.receipt')`; the owner's `turn` is a location object, its number is `turn.turn` |
| Hax in the empty chat | `conversation.hero.brand.mark` (single, priority -1) and `conversation.hero.frame` (the `pixel-whale` layer shadowed) | |
| The composer bar | `conversation.composer.bar`, single, priority -1 | 017h |
| The morning's row | `conversation.chat.node`, keyed `haxjobs-morning` (Plan 032 S3) | a declared log-only event; kept for Plan 033 |

## Operations (017k)

A button on a card runs an `hj` operation (`hj/lib/ops.mjs`), the same one Hax's `op_run` tool runs. `POST /haxjobs/op`
reads `hj op plan`: an instant operation then runs as `hj op run`, written as the owner with the app as caller and logged
in the day's work log; a task operation starts Hax in a chat of its own (`makeCreator`, with the model DSH gives its own
chats from `agentDefaultModel`), and the card shows that chat's steps through the session-scoped seat `haxjobs.oplane`.
`{ stop: sessionId }` cancels a task the app started.

Styles for the parts drawn inside DSH's chat go into the page once (`#haxjobs-017j`) with a class pair
(`.hx-theme.hj-…`), because the rail's own copy of the Register sheet loads later and would win a tie.
