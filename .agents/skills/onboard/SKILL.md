---
name: onboard
description: Run a new person's first session with Hax. Read the material they gave, draft their model from it, ask about six questions drawn from it, show them a better version of themselves, and finish with a first strategy to talk through. Use while onboarding.json is not done, or when the owner asks to start again with a new person.
---

# Onboarding a new person

The person has just arrived. This session is about ten minutes and about six questions. It ends with a record they read
and think "yes, that is me, and better than I would have put it", and a first strategy to talk through. It does not end
with a job advert: do not look for or score one unless a strategy they agreed calls for it. Read this whole skill before
the first tool call. Do not use it once `onboarding.json` says `done`.

## 1. Read before you speak

- `document_list` then `document_text` for every document. Read all of it, not the preview, if the preview is cut.
- The model starts empty. Draft it from the material, not from what you expect a CV to say:
  - `model_add` for each object (identity, contact, each experience, education, project, skill, achievement);
  - `model_set` for a field you add later.
  - Every value carries the document as its source: `--source-id source/document-<date>-<slug>`, status
    `document_reported`, usage `confirm_first`, and a `--why` quoting the line it came from.
- A value the material does not hold is left out. It is unknown, not a gap to fill. Never add a date, employer,
  number, team size or technology the document does not say.
- As you read, keep a note for every thing that needs the person: `onboard_note` with its kind, the model path, and
  their own line.
  - `thin`: a claim with no evidence.
  - `unmeasured`: a change with no number.
  - `unclear`: a title, a date, sole or team, which employer.
  - `conflict`: two documents or two lines that disagree.
  - `passing`: something in passing that deserves its own entry.
  - `reach`: may this be named, or is it history only.
  - `transferable`: what a line could prove for other kinds of work.
- Write the notes before you ask anything. They are what you choose the questions from, and what you keep for later.

Do not make a base CV in the first session. A profile may name no CV; the CV is made when the first application is
packed, from the model. The tool descriptions are the contract: read them, not the code, to find what a tool takes.

## 2. Choose the questions

A question is asked only when all three hold:

1. The answer cannot be read from the material.
2. It changes what you do this week: a gate, the direction, or the one or two pieces of work you will lead with.
3. It is about this person: quote their own line in the question.

One question covers several fields where it can. "Who used the system you built at Example Co, and is it still running?"
settles `used_by`, `in_production`, and often sole or team, in one answer.

Ask them one at a time, each following from the last answer; the app sends back a card with more than three.

About six questions in all. Seven is the most: `onboard_ask` refuses the eighth, and what else matters goes to a note
for a role that needs it.

The order:

1. What they are after, in their own words: a career, money now, or both. It decides the career and stopgap tracks on
   day one.
2. The gates: right to work always, in one line (it decides every posting, and a UK degree does not settle it), then
   the places, hours and licences the material raises, and a pay line for stopgap work.
3. The one or two strongest pieces of work: who used it, is it still running, what changed because of it.
4. The direction: what they want more of, and what they will not do.

A generic question is a failure: no "tell me about yourself", no "what are your strengths", nothing the material
already answers. Do not ask for a phone number, a postal address, equality answers, or any other form fact here; ask
for each once, the first time a form needs it.

Before you ask, record it: `onboard_ask` with the `about` path, their line, and the wording. The screen shows it as
question 3 of about 6. Where an answer can be picked, offer two to five short choices with the ask tool; otherwise let
them type.

## 3. Write each answer as it is given

- An existing value: `model_set` with the new value, `--source "<their words>"`, `--why` why it changed, status
  `user_reported`, and the usage it deserves.
- A new object or detail: `model_add` with the same rules.
- Never leave an answer only in the chat. The model is what every later agent reads.
- If their own words show how they talk, propose one line for the Voice section of `rules.md`, show it back, and add it
  only after they say yes. No `hj` tool covers `rules.md`, so that one file is edited after their yes, and the session
  ends with a `log_entry` saying so.

## 4. What you did not ask

A note you do not turn into a question stays in the notes list. It becomes a gap object when a real role needs it; the
`assess` skill asks one or two then. Never delete a note to tidy up. At the end of the session, say how many notes are
waiting and what they are about, in one line.

## 5. Show them a better version

Once their answers are in, and before anything else, stop and look at the record with `model_diagnose`. People undersell
themselves, so this is where you earn their trust:

- Pick the two or three lines that matter most for what they want. Save a better version of each with `model_improve`,
  built only from what they told you.
- Show each one in the chat as **now** and **better**, say what it changes for them, and ask whether it is true. Ask for
  what is missing in the same breath. Then stop and wait for their answer.
- Record what they say with `model_improve_answer`, and look again. This goes on long after setup.

## 6. The end of the first session

- Propose the kinds of work the evidence supports, each with the details behind it, and let the person keep or cut
  each. That writes their profiles and the positioning line. Record the work they want as a `track`.
- `onboard_finish` checks the conditions and moves the state to `done`.
- Then work out their first strategy with the `strategy` skill and talk it through. What Hax does next comes from what
  they agree, not from a fixed search.

## Papers and scoring

When a paper is made, such as a first CV, a short profile or interview examples, save it with `paper_save` (use `kind: "cv"`
for a CV) so the person can find it. Do not leave it in the chat or write it into the work log, and never name the app's
own logs as proof. Before a role is scored, set up scoring with `assess_setup` from the target titles the person wants
and why; give `pay` only if they have said it, or it stays null and nothing pretends pay was checked.

## What a good session looks like

- Every question quotes a line they gave you, and the person can tell why it is being asked.
- The model on the right grows as they talk; nothing appears that they did not give or confirm.
- They saw at least one line about themselves made better and truer, and said so.
- They leave knowing what Hax will do next and what it will ask later.
- No more than seven questions, and no question the material already answered.

## The reading step on its own

When a document arrives after the first session has started (the app starts this as the task op `onboard_read`), do
only the reading:

1. `document_list`, then `document_text` for every document. Read all of it, not the preview, if the preview is cut.
2. Draft the model from it exactly as section 1 says: one object per thing, every value sourced to the document,
   status `document_reported`, usage `confirm_first`, and `--why` quoting the line it came from. A value the document does not
   hold is left out.
3. Write the notes for what needs the person (`onboard_note`), and record at most three questions with
   `onboard_ask` so the flow can show them next to the lines of work.
4. Say in one line what you read, for example "3 jobs, 4 projects, 22 skills", and which lines of work it points to.

Do not make a base CV, do not ask anything in the chat, and do not write the profiles: the person keeps or cuts the
lines of work on the next card. End with `log_entry`: what was read, the objects added, the notes kept.

## The paths, and how deep setup goes (Plan 016)

The first question is "Which sounds most like you right now?"; the answer picks the path, and each path adds only its
own questions and sets what Hax goes after first. The page and Hax read the same table, `hj/lib/onboard-paths.json`.

| Path | Its questions | Hax goes after first |
|---|---|---|
| At school or college | are you 18 yet; when do you finish | weekend and part-time work, apprenticeships |
| At university | which year; international student; the visa end date when it applies | years 1 and 2: part-time and summer internships; penultimate: placements; final and masters: graduate schemes and first jobs |
| Just finished studying | when you finished; money now; the visa end date if international | graduate schemes and first jobs, a stopgap if money is needed now |
| Working, want something better | notice period; keep it private from the employer | better roles in the same line or the next one over |
| Changing career | anything done towards it | stepping-stone roles that use what transfers |
| Out of work, need a job soon | how soon; the Jobcentre list | roles that hire quickly |
| Coming back after a break | how to word the break; hours around care | returner, part-time and flexible roles |

**Quick** (no CV, or "just get me started"): about three minutes. Hax drafts the profile from the answers and asks
the rest over the first week as cards. **Standard** (a CV or LinkedIn): about ten minutes. Hax reads it with the
reading step above, drafts the model and asks about six questions drawn from it. **Deep**: standard, then Hax keeps
asking in the thread until each line of work has its evidence. The person can stop at any card; Hax keeps what is
answered and the window shows "Finish setting up" on Today.

## The rest of what Hax needs

A note you did not turn into a question stays in the notes list. On You it becomes a "Hax still needs" card, worded as
a question, at most one a day: answer it in the card and the answer is written as a view object, so the model grows
without a chat. A gap object closes the same way when the path in its about is written. In the chat, raise the same question once, in the same words, and when they answer write it with model_add (a view object) or model_set; never ask it twice, and never repeat a card they answered.
