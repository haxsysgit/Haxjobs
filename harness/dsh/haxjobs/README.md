# HaxJobs bundle

The HaxJobs app (Plan 017 root; 017a to 017j). Named HaxApp until 2026-12-07, when the owner settled the name: "the true
profile will be ... Haxjobs".

- Built on DSH: a bundle of plugins that fill DSH's own seats. DSH keeps the plumbing (session log, conversation assembly,
  streaming, input actions, approvals); the app draws what the person sees.
- Hax works on the real search through the `hj` tools and their checks, with no browser (owner, 2026-12-07: "yes, write
  the real search through hj"). The sandbox copy is for rehearsals in HaxjobsDev only.

| Path | What |
|---|---|
| `cordis.patch.yml` | The bundle's rows: DSH's sidebar off, no browser, the permission preset, the three plugins below |
| `dev.patch.yml` | HaxjobsDev's overrides: every tool, log, read and chat on the sandbox copy |
| `haxjobs-shell/` | The window: the rail, one page per place, our composer bar, and the conversation seats (017j) |
| `haxjobs-data/` | Host half: `GET /haxjobs/read` (read-only `hj --json` commands, a role's papers and story), `POST /haxjobs/answer`, `POST /haxjobs/op` (017k: an `hj` operation, or Hax started on one), the CV PDFs |
| `haxjobs-tasks/` | Session projections: `haxjobs.task` (a chat as steps) and `haxjobs.receipt` (each turn's hj writes) |
| `brand/` | The Hax box and the HaxJobs logo, from the summit video's end card; sent to the page inline |
| `sandbox.mjs` | Makes and refreshes the sandbox copy, `~/.dsh/haxjobs-sandbox/ws` |
| `snapshot.mjs` | Copies `~/.dsh/profiles/Haxjobs` settings into `profile/`; refuses any other profile |
| `profile/` | The last snapshot of the Haxjobs profile's own settings |
| `design/` | The Register mockup the window was built from (017i) |
| `test/` | `node --test "harness/dsh/haxjobs/test/*.test.mjs"` |

## Two profiles: Haxjobs and HaxjobsDev

| Profile | Port | Launch entry | For |
|---|---|---|---|
| `Haxjobs` | 3181 | `haxjobs` | The owner's app, on the real search. Restarted only when a slice is finished. |
| `HaxjobsDev` | 3182 | `haxjobs-dev` | Building, on the sandbox copy (`--patch dev.patch.yml`). Restart it as often as needed. |

`HaxJobs` (capital J) is a different profile: the workbench the DSH desktop app runs the campaign in. The app is never
installed there.

Both app profiles load this bundle and `harness/dsh/hax` from the repo by link, so a change is in the repo once. They
were renamed from `HaxApp` and `HaxAppDev` by moving the folders and re-linking:

    dsh plugin --profile Haxjobs remove @local/dsh-haxapp
    dsh plugin --profile Haxjobs add @local/dsh-haxjobs@link:<repo>/harness/dsh/haxjobs

Bundle order: dsh-base, dsh-web-app, @local/dsh-hax, @local/dsh-haxjobs, then dsh-annotation and dsh-mask
(`dshmarket` and `dsh-bridge-next` are listed and never load). The dev server's sign-in link is printed in its log
(`dsh web: http://127.0.0.1:3182/?token=...`).

## The conversation's seats (017j, DSH 0.2.2-rc.5)

| What | Seat | How |
|---|---|---|
| An hj call as a line in words | `tool.call.toolview`, keyed by wire name | one key per tool, `mcp__hj__<tool>`; DSH keeps the call tree, pairing and Inspect |
| A live object in Hax's reply | `conversation.chat.markdown.fence`, hoc keyed by language | layers `role` and `choice` with no children, so the object replaces the code block |
| The receipt under a turn | `conversation.chat.turnTail`, list | reads `useProjection('haxjobs.receipt')`; the owner's `turn` is a location object, its number is `turn.turn` |
| Hax in the empty chat | `conversation.hero.brand.mark` (single, priority -1) and `conversation.hero.frame` (the `pixel-whale` layer shadowed) | |
| The composer bar | `conversation.composer.bar`, single, priority -1 | 017h |

## Operations (017k)

A button on a card runs an `hj` operation (`hj/lib/ops.mjs`), the same one Hax's `op_run` tool runs. `POST /haxjobs/op`
reads `hj op plan`: an instant operation then runs as `hj op run`, written as the owner with the app as caller and logged
in the day's work log; a task operation starts Hax in a chat of its own (`makeCreator`, with the model DSH gives its own
chats from `agentDefaultModel`), and the card shows that chat's steps through the session-scoped seat `haxjobs.oplane`.
`{ stop: sessionId }` cancels a task the app started.

Styles for the parts drawn inside DSH's chat go into the page once (`#haxjobs-017j`) with a class pair
(`.hx-theme.hj-…`), because the rail's own copy of the Register sheet loads later and would win a tie.
