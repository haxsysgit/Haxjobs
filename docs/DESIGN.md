# The HaxJobs design

HaxJobs is a quiet, opinionated desk for one person's job search, led by Hax. It is not a job board, a tracker, a dashboard or a chat assistant with a sidebar. The conversation is where the person thinks with Hax; the other places are the rooms where the work sits. Every screen answers one question: what can this person do next, and what evidence do they have for it?

## The visual world

Warm paper, dark ink, one clear action colour. Archivo carries headings and Public Sans carries reading; type does the work before decoration does. Rules and space group facts. Real counts appear only when they are counts of real things. A card is a place where the person can act or a fact they can check, not a decorative container.

- Use the HaxJobs tokens in `v3/themes.js` and `v3.css` inside the `.hj3` page root. Use the DSH conversation tokens inside DSH's conversation chrome. Never put `.hj3` on a small card: it is a page root and clips content.
- One page has one main job, one lead line and one main action. Sections are short and ordered by what the person needs to decide now. Do not write paragraphs that explain the interface; a heading, one short line and a control is the default. No uppercase eyebrows, hero metrics, gradient text, glass panels, or a row of equal-weight tiles.
- Empty states say what will appear and give one real next action. Errors say what failed and how to recover. No fake progress, fake counts or placeholder cards.
- Hide native file inputs. Every control has a visible label, a keyboard focus style and a 44px touch target where it is a touch surface.
- Motion is short and answers an action. Respect reduced motion.

## The rooms

| Place | The job | The first thing on the screen |
|---|---|---|
| For you | The next real thing and a live summary of Hax's work. | One next action, then only the work that has changed or needs the person. |
| Hax | The conversation. | The start card before the first message; otherwise the conversation itself. The learning sheet opens from For you, not as a permanent top-bar button. |
| Workshop | What Hax is making, checking or waiting on. | The bench, in its real state. An empty bench says what it is for and offers to ask Hax. |
| Team | The tracks and agents working for the person. | The active tracks, or the way to start one. |
| Jobs | Roles being watched, checked or applied to. | The next role that needs a decision. |
| Network | People who can help, with the source of each connection. | The people already known, or the way to add one. |
| You | The person's record and what Hax can do with it. | The few facts that drive the current work, each with its change and undo path. |
| Needs you | Only the owner decisions. | The decision, evidence and consequence. General activity stays in Notifications. |
| Notifications | The activity feed. | What changed, with a way into it. |
| Setup | First run only. | A full-screen, no-background layout that gets Hax connected and starts a private folder. |

## Facts, actions and receipts

A fact that can change needs a visible way to change it where it is shown. A change that can be undone needs Undo where the change is shown; when it cannot be undone, the screen says why rather than showing a dead card. A receipt (what changed, what Hax did) is a way into the thing that changed, not a permanent cosmetic card. Hax's work is never presented as a fake profile or score.

The start card is only for the first message. Hide it when an elicitation record, goal, strategy, question or hypothesis exists. In the first conversation, the person can upload a CV, paste a profile or just talk; Hax asks the follow-up.

The learning sheet is a review surface, not a progress meter. It shows a goal, facts Hax is working out, what is still open and the first strategy. It is a full-height side sheet with a close action and a calm empty state. It is not a top-bar fixture.

## Setup and empty states

Setup is a full-screen gate: the app behind it must not show errors or another person's workspace. It offers DeepSeek account sign-in and a write-only API key, checks the model before opening Hax, then asks for the person's name and makes their private folder. The account and key paths share the same state and recovery. A clean install must always show Setup, never a previous person.

Each place has a real empty state. For you says what Hax will do first. Workshop says the bench is clear and how to ask for work. Jobs says what roles will appear. You starts from the record with actions. The empty state is not a smaller version of the full page and never invents activity.

## The whole flow

A new person connects a model, names their folder, and lands in Hax. They give Hax a CV, some pasted text or a sentence. Hax records the goal and only the questions that change the next move. Hax's first strategy appears in the learning sheet and is linked into the search. For you becomes the next real action. The person can correct or undo facts in You. Hax makes work in Workshop only when it is real, and only an owner decision goes to Needs you. The app follows the person, not a fixed pipeline.

## Check the render

Use the running app, not only tests. Check 1440 and 1280 wide, light and dark, no failed-plugin banner and no console error. Check 390px mobile, focus, hover, disabled, loading, error and empty states. Use the clean-person flow and a fresh Setup profile. Never use the live search as a fixture.

The authoritative UI skills for building the app live in the developer set: `.agents/skills/frontend-design` (Anthropic, Apache 2.0) applied through `.agents/skills/haxjobs-ui`. They are not shipped to Hax; shipped Hax skills live in `skills/`. The current tokens live in `harness/dsh/haxjobs/hj-shell/app/v3/v3.css` and `themes.js`.
