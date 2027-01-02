# Research notes: artifacts, sessions and agent control

Read on 2 January 2027. These are external products and papers, summarised. The decisions for HaxJobs are in
[`../SKILL.md`](../SKILL.md); this file keeps the evidence.

## 1. Artifacts are persistent objects with their own home and history

- **Claude artifacts** open in a panel beside the conversation. They are edited by talking to Claude or directly,
  saved to an Artifacts library, can be shared, and can be opened again from any conversation. Claude creates an
  artifact when the content is significant and self-contained, likely to be edited, iterated or reused, and stands
  alone without the chat. [Claude Help Center](https://support.claude.com/en/articles/17153992-what-are-artifacts-and-how-do-i-use-them)
- **Claude Science** artifacts are files saved into a project. They persist until deleted, open in a tab beside the
  chat, and appear in a Files sidebar with Pin, Hide, Open, Provenance, Rename, Download and Delete. When Claude saves
  the same filename again, the artifact gets a new version. A version stepper and diff toggle sit on the open
  artifact; older versions are read-only; links can point to a specific version; deleting a session keeps its
  artifacts and provenance. [Claude Science artifacts](https://claude.com/docs/claude-science/artifacts)
- **Claude Cowork live artifacts** are the older artifact kind. They stay in the Artifacts view and can be opened and
  shared, but cannot be edited in place; the person republishes one as a new artifact. Newer Cowork artifacts work like
  other Claude artifacts. [Claude Help Center](https://support.claude.com/en/articles/14729249-use-live-artifacts-in-claude-cowork)
- **Claude Code artifacts** are live pages published from a session. They update in place as the session continues,
  have a stable link, appear under `/artifacts` and as a pill for the current session, can be updated from a different
  session, and can receive comments that reach a session. [Claude Code artifacts](https://code.claude.com/docs/en/artifacts)
- **ChatGPT Canvas** opens a separate side-by-side workspace for writing and coding, where a person edits and iterates
  with ChatGPT. [OpenAI: introducing canvas](https://openai.com/index/introducing-canvas/)

**Lesson.** A persistent artifact is not a chat message. It has a stable identity, its own home, a current state and
history, and can be addressed across turns or sessions. The transcript references it; it does not own it. The clean
card in the turn is the presentation HaxJobs chose for it; the app keeps the object, versions and history.

## 2. Sessions and turns have state: working, waiting, done

- **Claude Code agent view** shows all sessions on one screen: working, needs input, idle, completed, failed, stopped.
  A blocked session means Claude is waiting for something only the person can provide: an answer, a permission
  decision, a sandbox prompt or an MCP input request. A session that finished its turn and is waiting for the next
  instruction reads `done`, not `blocked`. Background sessions keep running without a terminal; replies typed while a
  session is working join its queue; when a session waits on a question, the peek panel shows the question and lets
  you answer; permission prompts need the session attached. [Claude Code agent view](https://code.claude.com/docs/en/agent-view)
- **Claude Code sessions** are saved conversations with IDs, names, transcript files and resume, branch and archive
  controls. Session state survives restarts; sessions can be inspected by other programs through
  `claude agents --json` (`state`, `status`, `waitingFor`). [Claude Code sessions](https://code.claude.com/docs/en/sessions)
- **Local inspection (`~/.claude/sessions`).** The local session registry has one metadata file per live session with
  the session ID, working directory, start and update times, state and status, a messaging socket and peer features
  including `artifact_yield` (handing artifact comment replies between sessions). Session transcripts live under
  `~/.claude/projects/<project>/<session-id>.jsonl`. The session, not an individual message, is the durable unit.
- **AskUserQuestion** stays open until answered by default. The person picks an option or types through Other. There is
  an optional auto-continue timeout (60s, 5m or 10m); in background sessions, screen reader mode or Remote Control it
  waits until answered. A question can be cancelled with Esc twice in vim mode. [Claude Code tools reference](https://code.claude.com/docs/en/tools-reference)
- **Permission prompts** are decisions, not questions: Esc declines the action. Cross-session messages cannot approve
  anything; a message from another session never counts as a person's consent. [Claude Code cross-session messaging](https://code.claude.com/docs/en/cross-session-messaging)
- **Interactive controls** separate interrupts from queues: Esc stops the current response or tool call; messages typed
  while Claude works join a queue; `/btw` runs a side question without interrupting the main turn. [Claude Code interactive mode](https://code.claude.com/docs/en/interactive-mode)
- **Checkpoints and rewind** save restore points with the conversation; `/rewind` restores code, conversation or both,
  or summarizes; rewound messages stay in the transcript. [Claude Code checkpointing](https://code.claude.com/docs/en/checkpointing)

**Lesson.** A blocking ask does not have to freeze the whole product. Agent tools keep sessions alive, let the person
leave and answer later, and distinguish a completed turn from a session that needs input. The useful distinction for
HaxJobs is:

- a **question** is a turn-based persisted card; Hax asks and ends the turn, and the answer arrives as the next message;
- an **approval** is a binding permission for an action and blocks that action, not the chat;
- an **interrupt/stop** is a control over running work, not a decision or consent;
- a finished turn with nothing pending is `done`; a turn with an open question is waiting for the person, and the
  question card stays in the turn.

A 2026 agency-aware interface paper makes the same separation: approval steps, interrupts, stop buttons and human
takeover are different agency mechanisms and should not be merged into one confirmation. [ACM: Emerging
Agency-Aware Interface Patterns](https://dlnext.acm.org/doi/pdf/10.1145/3776591.3832499)

## 3. ChatGPT agent: ask before consequential actions, and allow interruption

ChatGPT agent asks before consequential actions and can be interrupted, stopped or taken over by the person while it
runs. [OpenAI: introducing ChatGPT agent](https://openai.com/index/introducing-chatgpt-agent/) and
[ChatGPT capabilities overview](https://help.openai.com/en/articles/9260256-chatgpt-capabilities-overview)

**Lesson.** Binding actions get an explicit permission stop. Non-binding work should not be forced through the same
gate. The person needs a stop/takeover control for ongoing work, and the stop is not the same as an approval.

## 4. Questions in the turn, persisted

- **Cursor** keeps each answered question and the chosen option or typed text where the questions were asked; a skipped
  question reads "Skipped". A sticking question panel above the reply drew complaints, so the panel is not the home.
  [Cursor forum](https://forum.cursor.com/t/questions-are-not-kept-in-view-after-they-are-answered/173818) and
  [the minimise request](https://forum.cursor.com/t/please-add-a-minimize-button-to-the-questions-panel-in-the-chat-response-area/162517)
- **v0** attaches a pending question to the latest assistant message and resolves it by question ID; a stale resolve
  returns 409. [v0 agent interactions](https://v0.app/docs/api/v2/guides/handling-agent-interactions)
- **Devin** records answered questions as history steps, and a pending question survives the agent process ending.
  [Devin changelog](https://docs.devin.ai/cli/changelog/stable)
- **Claude Code** supports one to four questions, two to four options, an "Other" free-text answer and a review step
  before sending; its auto-continue timeout is off by default. [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/user-input)
  and [Claude agent view](https://code.claude.com/docs/en/agent-view)
- **ChatGPT Intelligent UI** puts forms and buttons in the conversation, with state tied to the thread.
  [ChatGPT Intelligent UI](https://help.openai.com/en/articles/20001598-intelligent-ui-in-chatgpt)
- **OpenAI inline card guidance** says inline in the flow, edits persisted, no tabs, no nested scrolling, at most two
  actions. [OpenAI inline card guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines)

**Lesson.** A question and its answer belong where the question was asked. The answer, skip or cancel becomes a
persisted receipt in that turn, the composer stays free, and the next message carries the answer to Hax.

## 5. What this means for HaxJobs

No single product has HaxJobs's exact job-search shape. The closest proven parts are Claude's artifact home and version
history, Claude Code's session and waiting/done state, AskUserQuestion's question flow, and ChatGPT Canvas's
side-by-side workspace. HaxJobs composes them into a fresh, adapted model:

- HaxJobs artifacts are app-owned persistent objects shown as clean cards in the turn where Hax presents them, in the
  conversation flow, with the full page behind an Open link. There is no artifact shelf, no detail sheet and no widget
  area fixed to the composer. The rail stays adjustable and the thread stays clean; there is no permanent third column.
- Waiting means the person has an open question, not a blocked tool or composer. A question is a turn-based persisted
  card; Hax asks, ends the turn and the answer arrives as the next message, and the card stays in the turn as a receipt.
  An approval or plan review blocks its action or plan while the chat stays usable. The question card and its tool are
  HaxJobs-owned and redesigned for HaxJobs; AskUserQuestion is evidence for how questions can be asked, not a component
  to reuse.
- Non-binding artifacts can be cancelled and restored from app history; approvals and binding decisions resolve only by
  real action and are never restored from a cancel.
- The app keeps the version history; the visible artifact is the latest version; older versions are read-only. History
  lives on the plan page and in the draft card's quiet More menu, with a short read-only diff and restore; no card shows
  a visible History row or version chrome. Restore creates a new version rather than rewriting the past.

The remaining choices are implementation choices, not product questions: timeout for an unanswered question (default:
none) and the exact clean card layout. Variants are optional: one version is the normal email and Hax decides when two
or three approaches help.
Copy and Send via Gmail use the connected Gmail account and the Claude card's quiet buttons.
