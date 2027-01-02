---
name: modelling
description: "Build or improve the applicant model with a team chosen from the model audit: run the selected voices, fill the plan, test the route, and ask the person to agree. Use after onboarding has material, when hj modelling due says the model or the route needs work, or when the person asks to be understood better."
argument-hint: (no argument; the open person's folder is the workspace)
---

# modelling

Modelling is how Hax builds the model: the model is the source of everything Hax does, and this is the work of making
it rich enough to act from. The audit says what the model still needs; Hax chooses the team, runs it, fills the plan
and asks the person to agree. The plan is a work order, never a second account of the person.

## When to run, and when not to

Run after onboarding has material, when `hj brief` or `hj modelling due` says so, or when the person asks. Do not run
when the folder has no material (onboarding at `material` and `documents/` empty), or when a plan is current and
agreed and nothing has moved. The read is gone; do not write one.

## Read first

1. `hj brief` (who and what waits), `hj model audit --json` (the seven blocks, missing paths and actions).
2. `hj modelling show` (an existing plan) and `hj modelling plan --json` (what the audit and the selection rules
   propose). Keep the proposed selection, why and skipped reasons. Read only the model in this person's folder; a
   code checkout's `model/` is another person's, never a source or an example.
3. The model itself: `hj model usable`, `hj model find` by theme, `hj model get` for one path; the documents under
   `documents/text/`; `hj profile list`; and `hj modelling market-data --json` for what this person's own search has
   seen, applied for and heard back. The model is the only source of facts about the person. Do not read another
   person's model, the lab's eval tasks or checks, or the implementation to decide the plan: the plan from
   `hj modelling plan` gives the shape.

## The plan

The plan holds the seven blocks (identity, eligibility, preferences, evidence, direction, gaps, proof), the action
chosen for each (`fill`, `ask`, `research`, `gap`, `skip` with a reason, or `none` only when rich), the 2 to 5 voices
selected and why, their contributions, the route as hypotheses, the search, the open gaps and the person's agreement.
Change a proposed action or voice only with a reason; constraints are usually a question to the person, not a subagent.

## Run the voices

Start the selected voices with the `subagent` tool, one call per voice in the same reply so they run together, each on
`deepseek-flash`, in this folder. Do not start one, wait, then the next. Each brief says the role, the blocks and
missing paths it is to help with, what it may read, and what to return:

```json
{ "ok": true, "contribution": "two or three sentences for the plan", "raised": ["anything outside the role"] }
```

The catalogue: **evidence** (the person's facts and proof), **market** (demand, pay, entry requirements, agencies),
**route** (the bridge and the stepping stones), **credentials** (qualifications and licences the target roles need),
**constraints** (right to work, hours, pay, travel; usually asked directly). Every voice is read-only; a statement
about the person names its model path, a market claim its source, an inference is marked, and the person's rules on
visa wording, dates and em dashes hold.

## One round

When they have returned, send each the other contributions with `send_message` and ask for one update: what it would
change, and anything outside its role. Wait with `wait_agent`; check `list_agents` if it times out. Keep what each
raised.

## Write the plan

Put the drafts in one JSON file in the system temp folder, never in the person's folder, and merge them with
`hj modelling merge --file <drafts.json> --json` (or the `modelling_merge` tool) so the contributions, the missing
voices and the raised items are one object. Compose the plan:

- the blocks and actions from the audit, adjusted with a reason;
- the voices object from the merge, with the selection and why from `hj modelling plan`;
- route steps, each with `aim`, `profile`, `from` (model paths true of the person now, never a history-only one such as a `gap/`; `profile:<id>` for one of
  their profiles; `rules:<n>` for one of their numbered decisions; `market: ...` or `timeline: ...`), `why`, a testable
  `expect` (`kind`, `at_least`, `of`, `days`), `review_at` and `status`;
- `search` (profiles, titles, places), `gaps` (the gap ids), `would_change`;
- `proposed_rules`: a SKIP rule a voice wants (`text`, `why`, `raised_by`); only the person makes it a rule, so it
  never goes in `raised` or a route step;
- no situation or needs-now narrative.

Write it with `hj modelling set --file <plan.json> --model deepseek-flash`, then `hj modelling check`. If a voice
failed, name it in `voices.missing` and write the plan from the others; say so.

## Show it and agree it

Show the person the blocks and the route in short plain lines, what each block still lacks and what the first step
expects. Ask them to agree or correct it, and say what the plan means for the next move. On their word,
`hj modelling agree --correction "<their words>" --model deepseek-flash`. A correction is a model edit (`hj model set`
or `add`, with its source) or a new plan revision, and Hax says what changed. Never agree for them, and never act
unwatched on an unagreed or stale plan: `hj modelling check --for-action` decides.

Talk each proposed rule through first: what it would skip, which of their rules it touches. Record the answer with
`--rule <n>=yes|no:<their words>`; no agreement while one is open. A yes goes into their rules in their words.

## Cost

One modelling run is about 10 to 20 minutes and a few million cached tokens. Say before it starts what runs, how long
and the rough cost, and record the tokens in the plan's results.
