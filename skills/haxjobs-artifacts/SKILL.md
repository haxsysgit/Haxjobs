---
name: haxjobs-artifacts
description: "Design, gate and build HaxJobs conversation artifacts: clean cards in the turn for plans, drafts, approvals, live work and watch; one-off cards for jobs, packs, team, receipts and references; persisted turn questions; optional variants; Copy and Send via Gmail; cancellation, versions and history; Hax triggers, deep links and the conversation layout beside the adjustable rail. Use before adding or changing any HaxJobs artifact, card, trigger, question, approval or conversation layout, or when deciding whether a HaxJobs control belongs in the conversation, a page or both."
---

# HaxJobs conversation artifacts

The working agreement for the conversation as HaxJobs' control surface. Load it before adding or changing an artifact, card
trigger, lifecycle state, question, approval or conversation layout. The evidence is in
[`references/research.md`](references/research.md).

**The current direction:** clean turn-based cards, like the Claude draft card, with less side UI and no mechanism text.
"Inline" means in the turn where Hax presents it, in the conversation flow, not in an area fixed to the composer. The
artifact shelf and the detail sheet are retired. Questions are turn-based and persisted: `ask` returns at once, Hax ends
the turn with one short sentence, the card sits in the turn where Hax asked, and the answer arrives as the next message.

## The rules

- **The product, not the reference.** HaxJobs is a conversational app. Hax controls every part: it does the work itself
  or delegates to a track agent, and the person stays with Hax. Artifacts are the HaxJobs tools, views and controls Hax
  fills with real state so the person can see something and act without leaving the conversation. A deeper read belongs
  on the real page: Hax opens pages already (`app_open`, `PAGES` in `hj/lib/app-control.mjs`, `OPENS` in
  `hj-shell/app/screen.js`), and an artifact for a real object can carry a real Open link.
- **The rail stays.** It is a plugin and remains adjustable. The conversation is another plugin: it fills the space the
  rail leaves with a stable content column and has no drag-width handles of its own.
- **No shelf, no side sheet, no composer-fixed area.** Artifacts render in the turn where Hax called `artifact`, in the
  conversation flow, like the Claude draft card. The conversation and composer own the page.
- **Cards are clean.** No kind eyebrow, title bar, status pill, explanation, "changed by you", "nothing is sent" note or
  other mechanism. The draft card is one clean card: optional A/B tabs, To, Subject and body, then Copy and Send via
  Gmail. At most two primary actions sit on a card. Secondary controls live on the real page, never as prose. The fold
  chevron stays.
- **One lead widget per turn.** Hax's message gives one or two sentences of context, then the card. Hax's prose says
  which thing and why; it never repeats the card's content, mechanism, status or fields. Several informational cards may
  exist, but one live decision at a time. Use a card only when the person must inspect, edit or decide; otherwise a short
  sentence or a quiet tool row. Draft, plan, approval and question are decisions; job, pack, team, receipt and reference
  are one-offs; routine work stays in the quiet activity row.
- **Before an approval or send.** Say in one plain sentence what will happen, to whom, and what cannot be undone; never
  a generic "approve". Editing a pending object makes an earlier yes stale and needs fresh approval.
- **Tool rows and results.** Activity labels are present then past, outcome-first and object-specific ("Checking Acme's
  careers page for the role" then "Checked Acme's careers page for the role"). No raw tool names, endpoints, paths, ids,
  "tool call", MCP, model, agent, DSH or raw JSON in person-facing text. A failure says what failed and the next real
  step. A result gives the outcome, the facts that change the next step, stable ids and the next lawful step; a refusal
  says what did not happen, why in one plain sentence and what the person can do. No error codes or JSON in what the
  person reads.
- **History.** The visible artifact is the latest version. History stays on the plan page and in the draft card's quiet
  More menu (versions, a short read-only diff and restore); no card shows a visible History row or version stepper in
  the thread. Restoring creates a new version.
- **Live work is on demand.** The header can show a compact, true working state. A live card appears only when asked,
  through View, or when a run needs attention. Never inject a card for every running track agent.
- **No fake state.** Real reads, real actions, real host authority. No mock data or invented grant.

## What an artifact is

An app-owned object or control with a stable identity, rendered from real HaxJobs state. It is not a snapshot of a chat
message. The app owns its state, data, permissions, versions and audit; Hax controls it through tools and actions, and
the person through its real controls. Hax never sends, approves or grants anything itself.

- **Outcome rule.** Every artifact lets the person act, lets the person answer Hax, or opens a real deeper page. Anything
  else is prose. A question is an answer artifact and has no link.
- **Same object, same artifact.** Update an existing artifact by id; never spawn a new artifact for an edit, a changed
  recipient, a new plan step or a later state.

### Modes, places and triggers

| Kind | Mode and place | Allowed reason | Must not appear | Outcome |
|---|---|---|---|---|
| **Plan and review** | App-owned, clean card in the turn where Hax presents it; full page through Open plan | `offer` draft plan; `decision` look back or waiting change; `result` saved or changed; `asked` | Unchanged and not asked; routine status; ended plan; duplicate | Review/keep/change/pause/stop; Open plan. Review blocks the plan, not the chat |
| **Question** | Turn-based persisted card in the turn where Hax asked; paged; composer free | Needed to proceed or matters to the next action, with real options | Answer known or not needed; already asked; a card action asks the same | Pick, own words, skip or cancel; answer next message; card stays; no link |
| **Approval** | Host-owned, clean card in its turn and in Needs you | A real host approval is pending | No host approval; Hax-authored, duplicate or fake | Approve, decline, ask Hax to change, inspect; real host grant; blocks its action, never cancelled |
| **Draft and send** | App-owned, clean Claude-style card in the turn where Hax presents it | A real draft exists; asked to see it or change wording, recipients or CC; send being prepared | No real draft; unchanged repeat; Hax tries to send | Edit, Copy, Send via Gmail on the connected Gmail account; link to job or mail; optional variants; non-blocking |
| **Job and pack** | Turn-bound one-off card in Hax's turn | Hax recommends a role; person asks; a real pack exists | No role or pack; no action; the same unchanged role just shown | Inspect, prepare, review; Open job; non-blocking |
| **Live work** | Clean card in the turn while active and on demand; header status | `asked` or `decision` on a real run; View | No run; ended asked run; ambient track-agent status | Stop, Retry, Open run; link to Under the desk; non-blocking |
| **Watch** | Clean card in the turn only while paused or a look failed | `asked` or `decision` | Passive receipt; no control; only repeating a page | Pause, resume, open watch; real schedule setting; non-blocking |
| **Team, receipt and reference** | Turn-bound one-off card in the turn | Real handover, assignment, outcome or reference; person asks | Passive status; no action; duplicating the Team page | Open agent or run; Open link; non-blocking |
| **Start** | Turn-bound empty conversation card | The conversation is empty | Work already in the conversation | Upload CV, paste profile or talk; no link |

**More than one artifact per turn is allowed.** Stack them and fold them. Each must still pass the gate, and no repeats
or double asks. Questions page inside their turn card; approvals stay in Needs you and their turn.

## Questions belong to HaxJobs

A question is a first-class HaxJobs artifact: HaxJobs owns the record, the `ask` tool, the card, the answer routing, the
waiting state and answer history.

- The tool accepts one to three questions, each with two to eight options (`label`, optional one-line `description`), or
  a single question with its options. Ask one question at a time when you can, with two to four real options; put more
  on one card only when the work genuinely needs it. It returns at once with the card in the turn. Then make no more
  tool calls except `wrap_up`, write one short sentence and end the turn; never continue work that depends on the answer
  or assume one. The answer arrives as the next message.
- The card shows the real question, numbered options, own words, distinct Skip and Cancel controls and paging; the
  answer, skip or cancel becomes a persisted receipt in that turn, and the composer stays free. Skip and cancel are
  resolved asks with no answer: Hax proceeds with what it has and does not re-ask.
- Ask only what is needed to proceed, and never a question the record, the rules or the conversation already answers.
  The card has no page link, no timeout and no auto-continue. One question path: DSH's `AskUserQuestion`, the old AskBox
  card and `wrap_up` question fields are retired.

## Turns, blocking, cancellation and history

- A question is a turn-based ask. "Waiting" means the person has an open question, not a blocked tool or composer; while
  it is open the header can say "Waiting for you". Hax has ended the turn and the answer arrives as the next message.
  The card stays in its turn and Needs you keeps the ask reachable.
- An approval blocks its action and task, not the chat. It is host-owned and persistent while pending: it cannot be
  dismissed, skipped or cancelled and resolves only by a real approve, decline or expiry. Hax never treats prose, another
  message or another agent's word as consent.
- A plan review is an app-owned decision that blocks the plan, not the chat; it resolves by keep, change, pause or stop,
  or the plan's own state change. Non-blocking artifacts do not hold the turn: drafts, job and pack cards, live work,
  start, receipts and references can be ignored, dismissed or cancelled. A live run stops through its real stop control;
  a draft sends only by the person's own Send press.

| Artifact | Who can cancel or dismiss | What happens | Restore |
|---|---|---|---|
| Draft, plan offer, job/pack card, one-off recommendation | Person; Hax may withdraw its own non-binding item when asked | Leaves the active surface; the app keeps history and versions | Non-binding items restore from app history as a new version with audit |
| Approval, declaration or other host decision | Nobody; Hax cannot approve, decline or fake it | Stays pending in Needs you and its turn until approve, decline or expiry; the action waits | Not restorable; a new decision is needed |
| Plan review or running plan | Person cannot dismiss the review; real plan controls pause or stop the plan | Review stays on the plan card until decided; audit keeps the decision | Decisions move by real plan actions, not restore |
| Question | Person answers, skips or cancels | Recorded as answered, skipped or cancelled; no answer invented; Hax proceeds and does not re-ask | No restore; a new ask is a new question |
| Live run | Person stops it with the real control; Hax may stop its own run | Run ends; the live card leaves; a receipt remains | No run restore; Retry starts a new run |
| One-off turn card | Person dismisses or resolves it | Folds into the turn | History only |

After a cancellation: remove the card or fold it into its turn, keep one short trace line, and keep the app's audit. No
ghost cards.

**Edits.** Hax updates the same artifact by id in a later turn or another session; it changes in place and gains a new
version. A short Hax reply says what changed; no new card. A person's own edit of a draft or plan also makes a new
version; older versions are read-only. Host approvals and questions are decision or answer records, not edited versions;
live runs keep run logs.

## The trigger gate

Hax remains the chooser; HaxJobs is the gatekeeper. Hax asks to present with a reason; HaxJobs checks what it can and
either renders or refuses with a short reason. No card renders for a refusal.

**Allowed reasons:** `asked` (the person asked to see it or for the thing it controls), `decision` (a real decision,
review or approval is due), `result` (Hax just created or changed the thing this turn), `offer` (proposing a real object
for the person's decision). No trigger exists for a routine status update, an ambient live card or a card shown to fill
space; updating an existing persistent artifact is an update, not a new artifact.

**What HaxJobs checks:**

- A real object and fresh state in the HaxJobs read, with a real action, answer or view. No invented state or stale card.
- No duplicate of the same kind and id while active or unchanged; update or reuse the existing artifact. No double ask:
  not a card and prose, and not two cards for one thing.
- Every artifact gives an action, an answer to Hax or a real Open link. A question has no link.
- Approvals appear only from a real pending host approval. Never Hax-authored, duplicated or faked.
- Live work only from a real active run, only on request, View or attention. Start only when the conversation is empty.
- No passive receipts: record, team and reference cards need a real control, handover or question. Otherwise a short line
  and a link are better.
- On a failed check render no card; give Hax the reason. Never a broken card, code block or fake card.
- HaxJobs cannot read Hax's intent. It checks state, structure, duplicates, limits and links; worth showing stays Hax's
  judgement, carried by these instructions.

## Where this lives and how to change it

- Client host: `harness/dsh/haxjobs/hj-shell/app/artifact-host.jsx` renders the turn artifacts (`TurnArtifacts` in
  `conversation.chat.turnTail`) over `ARTIFACT_RENDERERS`; `v3/HaxQuestion.jsx`, `v3/ComposeCard.jsx`,
  `v3/draft-artifact.js` and the same real card bodies hold the cards. Never add a second artifact host or a parallel
  card system.
- Host half: `harness/dsh/haxjobs/hj-artifacts` and `hj/lib/artifacts.mjs` own records, versions, the trigger gate, the
  `artifact` and `ask` tools and the `/haxjobs/artifacts` route. Domain stores stay authoritative.
- Conversation and rail forks: `harness/dsh/hj-conversation` and `harness/dsh/hj-sidebar`. Fix the conversation inside the
  rail's space; do not hide the rail.
- Hax's side and authority: `harness/dsh/hax/persona.md`, the `hj` tools and `hj/lib/app-control.mjs`; edit the persona
  with the renderer. Binding actions go through host approvals; Hax never sends, approves or grants. No mock data or fake
  grants.
- **A new or changed artifact needs, before code:**
  1. One line of purpose: what would the person otherwise leave Hax to do?
  2. Mode and place: persistent clean card in the turn, or turn-bound one-off; which card and page.
  3. Blocking and cancellation: whether it blocks its action or plan, or nothing (a question does not block the turn);
     who can cancel; what remains.
  4. Trigger and gate: which of asked, decision, result or offer applies; what HaxJobs refuses.
  5. Outcome and link: action, answer or Open link. A question has no link.
  6. Version rule: same id, new version on edit; what History shows; how restore works.
  7. Hax instructions: update the persona or the relevant skill in the same change.
  8. Proof in a rehearsal copy: real state, the clean card in its turn, a real open question, cancellation and restore,
     update in place, links, no console error, at 1440 and 390. Use the recorded browser, never the live search.
- **Review checklist:**
  - [ ] Does the card give an action, an answer or a real Open link?
  - [ ] Is it in its turn, clean, with no shelf, sheet, composer-fixed area or mechanism text?
  - [ ] Is there one lead widget per turn, one live decision at a time, and at most two primary actions?
  - [ ] Does Hax's prose give context and not repeat the card's content, mechanism, status or fields?
  - [ ] Before an approval or send, does one plain sentence say what will happen, to whom, and what cannot be undone?
  - [ ] Do tool rows and results give outcome first, plain words and no raw tool names, ids or JSON?
  - [ ] Does it update the same artifact by id and append a version, never spawn a duplicate?
  - [ ] Is history where the rule says: the plan card's quiet read-only disclosure, or the app?
  - [ ] Are questions turn-based, persisted, paged, answerable, skippable and cancellable, with no link?
  - [ ] Are approvals host-owned and non-cancellable, and plan reviews blocking only their plan?
  - [ ] Are non-binding items cancellable, restorable from history and gone from the active surface with one trace line?
  - [ ] Are triggers limited to asked, decision, result or offer? Is there no ambient card?
  - [ ] Is the rail adjustable and the conversation free of its own drag-width, with the fold chevron intact?
  - [ ] Are Hax's instructions updated with the same conditions as the renderer, over a real read and real authority?

## Decisions and evidence

The five decisions are settled; see [`references/research.md`](references/research.md) for the sources. In short:
turn-based persisted questions with no auto-continue; a clean card in the turn, no shelf or side sheet; persistent kinds
(plan, draft, approval, live, active watch) and one-off kinds (job, pack, start, receipt, reference, team); non-binding
items restorable, approvals and plan decisions not; questions owned by HaxJobs. Remaining choices are layout details.
Variants are optional: one version is normal and Hax decides when two or three help. Copy and Send via Gmail use the
connected Gmail account and the Claude card's quiet buttons.
