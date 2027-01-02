# HaxJobs bundle

The HaxJobs app: the bundle behind the HaxJobs profile (3184) and HaxjobsDev (3182). It began with Plan 017 (017a to
017j) and was named HaxApp until 2026-12-07, when the owner settled the name: "the true profile will be ... Haxjobs".
HaxJobs v3 (Plan 033, admitted 2026-12-15) is the current build: the interface is HaxJobs' own over DSH's sessions,
presets, tools, permissions, schedule, files and models.

- Built on DSH: a bundle of plugins that fill DSH's own seats. DSH keeps the plumbing (session log, conversation assembly,
  streaming, input actions, approvals); the app draws what the person sees.
- Hax works on the real search through the `hj` tools and their checks, with no browser (owner, 2026-12-07: "yes, write
  the real search through hj"). The sandbox copy is for rehearsals in HaxjobsDev only.
- The app runs on HaxJobs' own copy of DSH (Plan 054), in `~/.local/share/haxjobs/dsh/`, not on the DSH desktop app, so an update of
  that app changes nothing here. `node harness/dsh/bin/dsh-app.mjs` says which copy is used; `take` makes it and `check` reads it all.
- The proven version is DSH 0.3.0-rc.3 with desktop 2.0.29-next (promoted 29 December 2026; `harness/dsh/proven-dsh.json` and
  `node harness/dsh/bin/port-verdict.mjs` check the surfaces).

| Path | What |
|---|---|
| `cordis.patch.yml` | The bundle's rows: DSH's sidebar off, no browser, the permission preset, and the plugins below |
| `dev.patch.yml` | HaxjobsDev's overrides: every tool, log, read and chat on the sandbox copy |
| `hj-shell/` | The window of 017j: the rail, one page per place, our composer bar and the conversation seats. Plan 033 rewrites it for v3's places; kept running for the live app until then |
| `hj-data/` | Host half: `GET /haxjobs/read` (read-only `hj --json` commands, a role's papers and story), `POST /haxjobs/answer`, `POST /haxjobs/op` (an `hj` operation, or Hax started on one), the CV PDFs. Plan 033 S1 extends the reads: full `readModel`, `readBank` and a new `readRules`, with the server-side privacy scrub and no raw contact email |
| `hj-artifacts/` | Host half of conversation artifacts (Plan 059 slice 3): per-person artifact records, versions and answer history, the trigger gate, Hax's `artifact` and `ask` tools and the `/haxjobs/artifacts` read and action route. Domain stores stay authoritative (plans, approvals, the outbox draft, runs, watch and the timeline) |
| `hj-tasks/` | Session projections: `haxjobs.task` (a chat as steps) and `haxjobs.receipt` (each turn's hj writes). Plan 033 S3 ports it as the basis for Under the desk's run view |
| `hj-context/` | Gives Hax the site guidance for the action in hand, by URL |
| `hj-sites/` | `site_fill` and the site workflows |
| `brand/` | The Hax box and the HaxJobs logo, from the summit video's end card; sent to the page inline. Kept for v3 |
| `contract/` | Plugin contract tests (fills, navigate, context, human sites); engine tests, not UI. Kept |
| `sandbox.mjs` | Makes and refreshes the sandbox copy, `~/.dsh/haxjobs-sandbox/ws` |
| `snapshot.mjs` | Copies `~/.local/share/haxjobs/dsh-home/profiles/Haxjobs` settings into `profile/`; refuses any other profile |
| `profile/` | The last snapshot of the Haxjobs profile's own settings |
| `test/` | `node --test "harness/dsh/haxjobs/test/*.test.mjs"` |

The 017i Register mockup that the window was built from moved to `archive/2026-12/dsh-design-017i/` on 2026-12-15.

## Opening it

- **From the app list:** HaxJobs opens the live app on 3184; HaxJobs Dev opens HaxjobsDev on 3182. Both entries
  (`~/.local/share/applications/haxjobs-app.desktop` and `haxjobs-dev.desktop`) call `harness/dsh/bin/haxjobs-open`,
  which must be executable. The live entry, the `haxjobs` command, the background worker, the browser helper
  (`~/.local/share/haxjobs/browser-host/`) and the person folder's `.mcp.json` all go through `app/current`, so they change version together.
- **From a terminal:** `haxjobs` opens the live app; `haxjobs dev` opens HaxjobsDev; `haxjobs --help` lists both.
  `~/.local/bin/haxjobs` is a symlink to `harness/dsh/bin/haxjobs-open`.
- The server must be running (its launch entry); `serve.mjs` keeps the current sign-in link in
  `~/.dsh/haxjobs-open/<profile>.url` and removes it on stop.
- Each person's chats are in their own store, `<app home>/sessions/<person>` (`harness/dsh/bin/chat-store.mjs`), so one
  person's server cannot open another's. The first start copies that person's earlier chats out of the HaxJobs DSH home's
  sessions and leaves the old copies there. Files added to a chat, and DSH's summaries of chats, are kept in
  `~/.local/share/haxjobs/dsh-home`.
- Hax cannot open another person's folder, chats, chat summaries or backups, or look through everyone's added files
  (`harness/dsh/hj-policy/other-person.mjs`). With one person on the computer this never acts.

## HaxJobs v3 (Plan 033)

The design source is `haxjobs-design` (`PRODUCT.md`, `interface/prototype-v3/`, its `DESIGN.md`); copies of
the handoff and design docs are in `plans/discussion/haxjobs-v3/`. The plan is `plans/033-haxjobs-v3.md`.

- **Places:** For you (the hub and front page), Hax (the conversation), Workshop (the bench of things Hax has asked for or
  put in use), Team (Hax and its team of agents, with Under the desk below it for runs), Jobs and A job, Network (people,
  mail, events, agencies and communities), You (About you, Your rules, Form answers, Documents, and shortcuts to
  Permissions, Connectors, Passwords and Settings). Needs you is the owner's decision queue beside Notifications in every
  top bar. No Plan place.
- **Roles (Plan 047):** `hj-roles` refuses work outside an agent's role before the tool runs, stamps the agent's name on its
  shell commands and gives it the instructions saved on the Team page. The rules are in `hj/lib/roles.mjs`; a new tool or
  command needs a kind there.
- **Team messages (Plan 047):** `team_message`, `team_handover`, `team_take` and, for Hax only, `team_note` (`hj-roles/talk.mjs`, rules in
  `hj/lib/teamtalk.mjs`) write to the shared record; `hj-data/team-mail.mjs` wakes the agent each one is for, in that
  agent's chat for the day, and keeps the chat ids in `~/.dsh/haxjobs-team/`.
- **Agent chats** (Plan 047): each agent has one ongoing chat, session id `agent-<agent>-<uuid>`, made by `team-mail.mjs`
  for a teammate's message or by `POST /haxjobs/agent-chat` when the person opens it. `hj-shell/app/agent-chats.js` reads the
  agent from the id; `home.js` never takes one for Hax's chat. The list is in `v3/Rail.jsx` and `TalkPicker.jsx`.
- **Who makes agents** (Plan 047): only Hax. It suggests one with the `team_propose` tool and the person says yes or
  no on Team, to the whole suggestion or one agent at a time. There is no add button, form, route or command. The person
  can still edit, pause or remove an agent they have.
- **An agent's life** (Plan 047): `hj/lib/team-life.mjs` holds the rules for suggesting, changing and removing an agent and
  moves the jobs each time. `team_review` shows Hax the team and those rules. `HAX_IN_APP` on the `mcp-hj` row is what
  lets Hax, and no other program, suggest one.
- **Short names and faces** (Plan 047): an agent's `id` and `name` are what the team uses inside; `team_name` is the
  short plain alias the person sees, which Hax chooses from the role when it suggests the agent (required then, and
  never made up by the app). An agent with none is shown by what it looks after. The list under Hax stays folded until
  unfolded.
- **Agent colours** (Plan 047): a colour is how you tell agents apart. It and the face are given when the agent is
  suggested, saved on it, and only read after that. Seven colours, none shared by two agents; blue is Hax's. The person
  can pick another free colour in the agent's edit form. Hax is told each agent's colour. The colours are listed in
  `hj/lib/agent-looks.mjs`; `hj-shell/app/bots.js` draws the bot. `whoHas`
  (`agent-chats.js`) finds the agent that has a job; `Who` and `whoRow` (`Bot.jsx`) mark it on any page.
- **Ask Hax beside the page** (Plan 047 S4): `POST /haxjobs/side` (`hj-data/side-chat.mjs`) sends a question to the side chat about
  that thing for the day, `side-<uuid>`; `v3/SideChat.jsx` draws it in `shell.overlay` with the embedded conversation. Anything
  that lists chats must leave out `isSideSession` (`hj-shell/app/sessions.js`).
- **Team page** (Plan 047): `hj-data/team-day.mjs` reads the jobs, who has each and thirty days of what happened
  (`q=team_day`); it writes nothing. `v3/TeamDesk.jsx` holds the page and its actions, `TeamLanes.jsx` one line per
  team member (past, messages, what is happening now), `TeamBoard.jsx` the job columns and Hax's suggestions,
  `TeamDetails.jsx` the right-hand column, and `team-page.js` the words and layout, tested without a browser. Model and
  tokens (`q=team_usage`) are read only when Settings, Appearance, "Technical details on the Team page" is on.
- **Conversation artifacts** (Plan 059 slice 3): one host plugin, `hj-artifacts`, owns records, versions, answer history
  and the trigger gate in the person's `artifacts/` folder; one artifact host in `hj-shell` renders the widgets a turn
  produced in that turn, in the conversation flow, through one renderer map. There is no shelf of stacked cards, no
  artifact side sheet and no widget area fixed to the composer. A draft email is one clean Claude-style card: optional
  A/B variant tabs, To, Subject, body, Copy and Send via Gmail on the connected Gmail account, with no mechanism text;
  plans, approvals, live work and an active watch use their real body as a clean card in the turn. A HaxJobs question
  appears as a clean card in the turn where Hax asked, stays there persisted after it is answered, skipped or cancelled,
  and leaves the composer free; an open question reads as waiting for the person, the ask tool returns at once, Hax ends
  the turn with one short sentence and the answer arrives as the next message. Job and pack
  cards, team handover, receipts and references stay one-off cards in the turn. History stays in the app and pages: the
  plan page keeps its versions, the draft card's quiet More menu opens draft History and restore, and no card shows a
  visible History row or version chrome. The old AskBox, the inline approval dock, DSH's
  `ui-user-questions` card, the timed `tool-ask-user` row, the `wrap_up` question fields and the old job-card fences are
  retired; old plan and job blocks keep only a quiet line with a real Open link. Host approvals, sends, permissions and
  credentials stay host-owned.
- **Reads are kept** (Plan 047): `hj-data/read-cache.mjs` answers a repeated read from memory until a file in the person's
  folder changes, so opening and switching places do not start the same programs again.
- **Presets:** `hax` (the default), `hax-track-<id>` (one per tracked or Team agent) and `creator-hax` (for extensions).
  Old `hax-lead` and `hax-run-*` names are not registered. A proposed track starts no agent until the person agrees;
  `track_remove` stops an added track's agent.
- **Lanes:** `hj` (`hj/`, `hj/test/`), data (`hj-data/`), app (this bundle's UI and `harness/dsh/hax/`); the read
  lands first in every slice.
- **Kept from the 017 bundle:** `brand/`, `contract/`, `hj-context/`, `hj-sites/`, `hj-data/` (extended),
  `hj-tasks/` (ported), `hax/` (persona checked against `PRODUCT.md` and the person rules' Voice), `hj-policy/`,
  `profile-watch/` and `haxjobs-web/`.

## Two profiles: Haxjobs and HaxjobsDev

| Profile | Port | Launch entry | For |
|---|---|---|---|
| `Haxjobs` | 3184 | `haxjobs` | The owner's app: a numbered, locked version of the code, on the real search. |
| `HaxjobsDev` | 3182 | `haxjobs-dev` | Building: this checkout's code on the sandbox copy (`--patch dev.patch.yml`). Restart it as often as needed. |

`HaxjobsCopy` is no longer a permanent profile or launch entry (Plan 055). `live-copy.mjs make` makes a named
rehearsal copy and its temporary profile on demand, and `live-copy.mjs remove` deletes the copy after the check.

### The two profiles (one working copy since 2026-12-09)

The profiles live in HaxJobs' own DSH home, `~/.local/share/haxjobs/dsh-home/profiles`, on every start. The old copies in
`~/.dsh/profiles` are left as they were. `node harness/dsh/bin/dsh-home.mjs status` shows both, and `take` made the copy.

| | Code | Data | Browser | Mail |
|---|---|---|---|---|
| Haxjobs (live) | the version in use, `~/.local/share/haxjobs/app/current` (since Plan 054) | the real search | the owner's Chrome | his inbox |
| HaxjobsDev | the checkout root (one working copy since 2026-12-09) | a person folder under `~/.haxjobs-dev`, never the real search | none | none |

- One working copy (owner, 2026-12-09): code is built, tested and committed in the checkout root. Tests use
  fixtures and temporary folders; HaxjobsDev tries the app on the sandbox under `~/.haxjobs-dev`. A change reaches the
  owner's app when a version is cut from it and chosen (`AGENTS.md`, "The live app runs a numbered version").
- `node harness/dsh/haxjobs/sandbox.mjs refresh --discard` gives HaxjobsDev a fresh sandbox copy.
- Build and try on HaxjobsDev (3182) and the sandbox; never touch the live app on 3184 or its data before Plan 033 S6
  and the owner's word.

`HaxJobs` (capital J) is a different profile: the workbench the DSH desktop app runs the campaign in. The app is never
installed there.

Each profile loads HaxJobs' packages by link. `serve.mjs` points the links at the folder it was started from (`harness/dsh/bin/profile-links.mjs`,
Plan 054), so the same profile can run the code from any folder, one folder at a time. On start it also moves a profile's old `@local`
package names to the public `@haxsys` names. `harness/dsh/bin/release.mjs` makes numbered, locked versions in
`~/.local/share/haxjobs/app`; Settings, Desktop and app, changes between them. No file names a folder of its own. The profiles were
renamed from `HaxApp` and `HaxAppDev` by moving the folders and re-linking.

Bundle order: dsh-base, @haxsys/dsh-haxjobs-web, @haxsys/dsh-hax, @haxsys/dsh-haxjobs. The third-party
annotation plugin (`@changfenhuang/dsh-annotation`) does not ship with HaxJobs; `dshmarket`, `dsh-bridge-next` and `dsh-mask`
are not used and not bundled. The dev server's sign-in link is printed in its log
(`dsh web: http://127.0.0.1:3182/?token=...`).

## What HaxJobs is made of (Plan 054, the core)

HaxJobs is about 37 parts (Cordis plugins) that lean on each other. `harness/dsh/surfaces.json` is the one list of them: each has a kind, a
name in plain words and what the person loses without it. What a part needs in order to start is not written there, because Cordis knows it.

| Kind | What it is | When one fails |
|---|---|---|
| Core | Chats, Hax's turns, its tools, your record, the window's frame | HaxJobs opens as far as it can and says so. A version that was just chosen gives way to the one before |
| Safety | `hj-guard`, `hj-policy`, `hj-roles` | HaxJobs opens and Hax is limited. Without `hj-guard` itself, HaxJobs does not open |
| Machinery | One kind of work, such as filling in forms | That work stops, the rest goes on |
| Window | Something you see | That piece is missing or plain |
| Background | Works out of sight | Nothing stops |
| Made for you | A tool Hax made for one person (Plan 053b, not built yet) | It is switched off. Nothing else notices |

**`hj-guard`** is the smallest part that can hold Hax back. It uses nothing of ours, so a fault in the engine cannot take it down too. On every
tool call it looks at the safety parts as they are at that moment. While one is down, Hax can read the record and the code, talk, plan, write
in the work log and try the part again. Everything else is refused, in every chat mode, nothing Hax runs can change a file, and Hax says so at the
top of each reply. It frees Hax by itself once the part is well.

**Saying "I am not well".** A part can run and still not do its work. It exports `health(config)`, which returns the reason or null, and counts
as failed while there is one. `hj-policy` does this when the permissions file cannot be read.

**Where it shows:** a notice in the left column, Settings, Parts of HaxJobs (with Try it again), the tool `haxjobs_parts`, and the read-only tool `haxjobs_self` (what each part is, which file or package holds it, and its row in the what-Hax-may-change table). Use `cordis_inspect` for what DSH loaded for a part.

**A new part** needs a row in `surfaces.json` and a row for it in `harness/dsh/creator-authority.json` (`test/creator-self.test.mjs` fails without them), must not throw from an async `apply` (DSH then stops the
whole app; throw at once, or use `health`), and may lean on core and safety parts, never on a window part.

**What Hax may change:** `harness/dsh/creator-authority.json` is the one home for the rows. Hax may keep its own guides in the app home's `.agents/skills` folder, beside the shipped skills; wording and tools for one person need that person's yes; app code, including the core and safety parts, goes through a candidate that the owner accepts and promotes; the loaded baseline and judge, the safety parts in place, approvals, permissions, sending, spending, truth rules, one person's data from another's, and the plugin manager stay never Hax-editable in place. `haxjobs_self` lists the row each part falls under.

### Tools Hax makes for one person

Somebody's strategy may need a tool HaxJobs does not ship. Hax may make it (Plan 053b), inside this frame, so that an update of HaxJobs or DSH
cannot break it and it cannot break them:

- It lives in the person's own folder, never in a version of HaxJobs. An update has nothing to overwrite.
- It is a small program of its own, in its own closed box, and speaks to HaxJobs over MCP, as our `hj` tools do. It never loads into the app, so it
  cannot reach the core or the guard, and it does not use DSH's own insides, which change often.
- It gets only what the frame offers, and the frame has a number (`haxjobs.tool/1`). Within that number we may add things and never take
  one away. A new number keeps the old one working for a while.
- Each call goes through the same permissions as any other tool, and through the guard.
- It comes with a test. A new version of HaxJobs runs that test before it uses the tool. If it fails, the tool is switched off, the person is told,
  and Hax may offer to mend it.

DSH's creator mode was read for this (25 December). We take its guide to writing tools, its read-only look at the running app
(`cordis_inspect`) and its idea of declaring which versions a tool fits. We do not use its way of adding plugins (`plugin_manager`): those run inside the app
with full reach, so one could switch off the guard, and a new DSH can break them.

## The conversation's seats (017j; DSH 0.3.0-rc.3 since Plan 031)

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
