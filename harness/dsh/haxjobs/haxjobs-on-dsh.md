# HaxJobs on DSH 0.3: the morning event, the home session and the composer (Plan 032 S3)

Written 14 December 2026 against the installed DSH desktop 2.0.27-next, kernel 0.3.0-rc.1. The installed DSH is the
authority; the source reads below are from
`/opt/DSH NEXT/resources/app.asar/node_modules/@deepseek-ai/`.

## Status in S3: gated off by default (owner decision, 14 December)

Because of the restore limitation proved below, the live append is **gated off by default**. `haxjobs-data` creates
the morning keeper with `enabled: config.morningEvent === true`; neither `harness/dsh/haxjobs/cordis.patch.yml` nor
`dev.patch.yml` sets `morningEvent`, so no listener, retry timer, home-note schedule or append can touch a real home
session. The append code, its keeper tests and the temporary-profile proof are kept dormant for the day DSH has a
restore-safe seam (`morningEvent: true` is only for a throwaway temp profile). The client's `haxjobs/morning` event
definition and `conversation.chat.node` row are registered but cannot receive an event by default; the in-conversation
morning row is recorded as blocked on this upstream DSH gap. What is live in S3: `hj morning build` / `hj morning
--json`, `GET /haxjobs/read?q=morning&id=<day>`, the 08:00 watch-tower step, and the composer finding below.

## HaxJobs' one session event type

`haxjobs/morning` is HaxJobs' one session event type, added through DSH's declared log-only seam. It carries **only**
`{ id }`, the morning's day as `YYYY-MM-DD` (for example `{ "id": "2026-12-14" }`): no session id, no state, no read
payload. It is not a plugin record (`appendPluginRecord` and `plugin:` names are DSH's experimental packages' alone,
and S0 says they are not ours).

- Client definition: `haxjobs-shell/app/morning.js` registers kind `haxjobs-morning`, target `chat`, matching only
  `haxjobs/morning` with a non-empty string `id`, and builds one chat node whose data is `{ id }`. `entry.jsx` calls
  `ctx.uiConversation.events.register(morningDefinition)` and registers the view in the keyed
  `conversation.chat.node` slot under `haxjobs-morning`.
- Client view: `haxjobs-shell/app/Morning.jsx` takes only the id from the event (`node.data.id`) and draws everything
  from `GET /haxjobs/read?q=morning&id=<id>` (`live.js` `loadMorning`). It refreshes on mount, on focus and every
  15 s; a failed refresh replaces the data with the error and never leaves stale data on screen. The pure shape is
  `shapeMorning(read)`, exposed through `entry.jsx` `shape` for the VM-loader tests.
- Host read: `READS.morning` runs `hj morning --json --id <id>` through `readMorning`; `GET /haxjobs/read?q=morning`
  refuses a missing or invalid day with 400 `{ ok: false, q, error }`, a missing morning file with 404 carrying hj's
  clear words, and any other failed read with 500 in the same resource error pattern. The app's read never writes.

## How the append works

The host half is in `haxjobs-data/index.js`:

- **Morning file check:** `morningFileExists(root, id)` checks read-only that
  `campaign/mornings/<YYYY-MM-DD>.json` exists for the current day in Europe/London (`morningIdFor`). The plugin never
  writes a campaign file; the watch tower builds it (`node hj/bin/hj.mjs morning build`, step 9 of the 08:00 run).
- **Home session rule (deterministic):**
  1. the lead talk noted in memory by the client through the small `POST /haxjobs/home` route (`{ sessionId }`; the
     client's `Column` sends it on load and whenever the lead talk changes, including New Session and reopening Hax;
     inspecting a run from At work does not change it), or noted by the answer route when it creates a chat with no
     explicit task title, or when a plain answer replies to an already-open chat;
  2. else a live root Hax session in the app workspace (`config.workspace`) titled `config.title` (`Today`), newest
     first;
  3. else the only live root Hax session in the app workspace;
  4. else no session yet: the next chance (session created, client lead note, morning read, gentle 60 s retry timer)
     appends it. The note route carries no session event and never adds a second event type.
- **Idempotent:** before appending, the host reads the session's committed events (`session.readEvents()`) and does
  nothing when a `haxjobs/morning` with the same id is already present; a successful append is cached per session and
  day. There are never two events with the same morning id in one session.
- **Gate (default off):** the keeper is created with `enabled: config.morningEvent === true` (`apply` in
  `haxjobs-data/index.js`). With the default, `check()` and `schedule()` return `{ appended: false, reason:
  'disabled' }`, `attachMorningHost` attaches no lifecycle listener and no retry timer, and `POST /haxjobs/home` only
  remembers the lead talk id in memory (it never writes a session event). The read route may still call
  `keeper.schedule('morning-read')`, which is a no-op while disabled. The append path is exercised only by tests and
  by a temporary-profile proof that enables the keeper explicitly.
- **Between turns:** the host checks `ctx.agents.turnBoundaryOf(session).openTurnStartSeq === null` (with a committed
  `turn/start`/`turn/end` scan fallback). If a turn is open, it skips and retries after `turn/end`; it never appends
  into an open turn. The turn-boundary projection is authoritative; the open turn is not disturbed.
- **Triggers (only when the keeper is enabled):** plugin start; `session/created`; `session/event` when `turn/end`
  arrives; the client's lead note (`POST /haxjobs/home`); a morning read; and a gentle 60 s retry timer.
  `session/created` and `turn/end` are deferred with `setTimeout(0)` outside the event dispatch (a synchronous append
  from a dispatch would reenter `Session.append` and fail). All listeners, timers and the keeper are disposed through
  `ctx.effect` on unload.
- **Append call:** `session.append('haxjobs/morning', { id })` on the live home session, followed by
  `ctx.sessions.flush(session)` (errors from flush are logged and do not undo the append).

## Restore limitation (important)

**DSH 0.3.0-rc.1 refuses to reopen a session log that contains `haxjobs/morning`.** The live append succeeds and the
event is log-only, but every stored-session read goes through `validateStoredEvents` in
`@deepseek-ai/dsh-session-persistence` (used by the JSONL and SQLite backends), which throws
`SessionFormatUnsupportedError` when an event type is not in the generated `KNOWN_SESSION_EVENT_TYPES` unless the
event envelope carries `ignorable: true`. `Session.append()` cannot set `ignorable` (its snapshot only carries
`type`, `data` and optional `surfaceOp`/`sourceEventSeqs`), and `appendPluginRecord()` is reserved for DSH's
experimental packages and `plugin:` names, which S0 says are not ours. DSH's own `docs/practices.md` says: "Do not
append session events with a new `type` ... live `Session.append()` cannot set that marker, so the Session would
refuse to reopen." No sanctioned seam was found that makes an out-of-repo, non-`plugin:` event restore-safe: the
known-type set is generated at build time and event-name registration was rejected by DSH; there is no external
registration API, and the `ignorable` marker is not reachable from a public append.

### Empirical proof (real temporary profile and session)

A temporary profile `SeamProof` (bundle `@deepseek-ai/dsh-base`, session persistence JSONL at a temp root with
`compression: none`) was booted twice under a temporary `DSH_HOME` scratch folder (removed after the proof) with a
real `ctx.sessionData`/`ctx.sessions`/`ctx.agents` composition. Its host plugin imported the repository's actual
`createMorningKeeper` and `MORNING_EVENT` from `harness/dsh/haxjobs/haxjobs-data/index.js` and created a real session
with `ctx.sessionData.create(id, { cwd })`, `ctx.sessions.prepare(data, { mode: 'create' })`, `data.flush()`,
`ctx.sessions.enter(session)` and `ctx.sessions.announce(session)`; it enabled the keeper explicitly
(`enabled: true`), as a throwaway proof must. Exact observed results:

1. **Open turn is not disturbed:** after `session.append('turn/start', { turn: 1 })`,
   `ctx.agents.turnBoundaryOf(session).openTurnStartSeq === 0`; `keeper.check('during-turn')` returned
   `{ appended: false, reason: 'turn-open', id: '2026-12-14', sessionId: 'seam-morning-session' }`; the session stayed
   at seq 1 with types `['turn/start']`, derived messages 0, surface nodes 0. No `haxjobs/morning` was appended.
2. **After the boundary:** after `session.append('turn/end', { turn: 1, reason: { kind: 'completed' } })`,
   `openTurnStartSeq` was `null`; `keeper.check('boundary')` returned
   `{ appended: true, id: '2026-12-14', sessionId: 'seam-morning-session', reason: 'appended' }`. The committed event
   at seq 2 was `{"type":"haxjobs/morning","seq":2,"time":...,"data":{"id":"2026-12-14"}}`; keys were exactly
   `['type', 'seq', 'time', 'data']`, `ignorable: null`, `surfaceOp: null`. `session.deriveMessages().length` stayed
   `0`, `session.surface.nodes.length` stayed `0`, and `session.deriveEventMessage(morning)` was `null`: no surface
   message and no derived model message.
3. **Idempotent:** a second `keeper.check('idempotence')` returned `{ appended: false, reason: 'already' }`; the log
   held exactly one `haxjobs/morning` for `2026-12-14`.
4. **Persisted and unreadable back:** with `compression: none` the JSONL log contained the header, `turn/start`,
   `turn/end` and the line
   `{"type":"haxjobs/morning","seq":2,"time":1797267192341,"data":{"id":"2026-12-14"}}`.
   `ctx.sessionData.open(id, { mode: 'read' })` failed both while the session was live and after detach/close, with:
   `SessionFormatUnsupportedError: session "seam-morning-session" contains event type "haxjobs/morning" (seq 2)
   unknown to this harness and not marked ignorable; refusing to interpret the log — it was likely written by a newer
   harness`. `ctx.sessionData.open(id, { mode: 'write' })` failed with the same error.
5. **Restart reopen:** a second boot of the same temporary profile fired `ctx.sessionData.open('seam-morning-session',
   { mode: 'read' })` and `{ mode: 'write' }`; both failed with the same `SessionFormatUnsupportedError` at seq 2.

Consequence: the live session in the same process still shows the morning row (the log feed reaches the conversation
assembly), and the afternoon/next-day session is fine until that session is persisted and reopened; but once a home
session has `haxjobs/morning`, DSH cannot reopen it, so its whole history becomes unopenable after a DSH restart or
resume. Until DSH provides a sanctioned restore-safe seam (for example a public append that marks `ignorable`, or a
supported downstream event registration), the morning event must not be appended to a real home session in the dev
or live profile. A safe design would instead have DSH accept an ignorable external log-only event, or draw the morning
from the read without a new session event type. This is an upstream DSH gap for the plan, not an implementation
shortcut. After reviewing this proof the owner chose (14 December) to gate the live append off by default and record
the conversation row as blocked until DSH provides a restore-safe seam; the append path and this proof stay in the
repository, dormant. Dev and live home sessions were checked and contain no `haxjobs/morning` event.

## Composer finding (Plan 032 S3 line 94)

DSH's installed conversation composer is `dsh-client-ui-conversation/src/client/skeleton/InputBar.tsx` (and
`InputBar.module.css`); H1 unshadowed DSH's conversation, so HaxJobs' old composer bar is not mounted and no second
composer is added.

- **Enter/return sends:** yes. Plain Enter submits through the configured delivery mode (Queue or Steer while a turn
  is busy), Shift+Enter inserts a newline, Ctrl+Enter / Cmd+Enter uses the complement.
- **Send button shown only while there is text:** no. The primary `.primary` button is always rendered; when the draft
  is empty it is `disabled` and styled `opacity: 0.4` (`primaryDisabled` includes `empty`). While a turn is running
  and the draft is empty the same seat is Stop.
- **Hax blue:** no. The send button uses `--dsw-alias-button-info-fill`, which resolves to
  `--dsw-static-deepseek-500` in light and `--dsw-static-deepseek-400` in dark, DSH's business blue, not HaxJobs'
  `#1c9ce5` (`--blue` in the app's own styles). The composer caret uses `--dsw-alias-state-business-primary`, the same
  DeepSeek blue family.

Gap: the return-key send behaviour is met; "shown only while there is text" and "Hax blue" are not. Rebuilding or
forking DSH's composer was out of scope (do not fork or add a second composer); changing either needs an upstream DSH
composer change or a decision to restyle via tokens.

## Surfaces

`harness/dsh/surfaces.json` keeps `haxjobs-data` (now also the morning read, home note and append), `conversation.chat.node`
(keyed `haxjobs-morning`) and the `uiConversation` service (now also `uiConversation.events.register` for the event
definition). No new row, service or slot is needed: `haxjobs-data` is already an app row and `ui-conversation` already
provides `uiConversation`. The event definition and the chat-node row are registered in S3 but dormant while the append
is gated off; `surfaces.json` matches the registered rows, services and slots.
