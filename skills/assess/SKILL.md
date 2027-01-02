---
name: assess
description: "Decide one role with the assess chain: read the advert into checked facts, use a blind second reading when it is ambiguous, check legitimacy, class, gates and evidence, score it, and commit the verdict. Use when a role is saved and unscored, or the owner asks whether a role is worth applying to."
argument-hint: <app_id>
---

# assess

Input: $ARGUMENTS, the role's `app_id`. The rules in `AGENTS.md` apply throughout, including the stop rule.

Use the `hj` tools (MCP names such as `assess_status` and `assess_facts`, or `node hj/bin/hj.mjs assess ...`). Every step writes a record; the next step refuses if one is missing, stale or unlogged.

## The chain

1. **Status.** `hj assess status <app_id>` (MCP `assess_status`) says which step is next. Read the role's `posting.md` and `timeline_status` with the `app_id` first; read the model by the advert's themes with `model_find`.
2. **Form and sources.** `hj assess form <app_id> --url <form URL>` saves `assess/form.md`. `hj assess source` saves a pay listing, review page or the employer's own page under `assess/sources/`. If a form cannot be read, use the browser's page text and `--file`.
3. **Facts.** The agent reads the advert into fields: employer, title, duties, requirements, entry bar, pay, hours, shifts, contract, place, travel, process, reviews, needs_second. `hj assess facts <app_id> --file <input.json> --model deepseek-flash`. Every quote must be in the posting or a saved source; pay and hours need units.
4. **Second reading.** Only when the facts ask for it: give a fresh-context subagent the blind brief from `hj assess second <app_id>` without the first reading; record its answer with `--file` and `--reader`.
5. **Legitimacy, class, gates.** `hj assess legitimacy`, `class` and `gates`. A legitimacy fail or a gate fail is a SKIP. A gate flag needs a resolution: read the sentence and pass the decision, or the gates step refuses. The class is career, operator, hands-on, gig, scam or uncertain.
6. **Evidence.** The agent maps every requirement and duty to model paths: `hj assess evidence <app_id> --file <input.json>`. Met, partial or missing, with cites for met and partial. The profile is chosen by coverage, not by preference.
7. **Score, against, review.** `hj assess score` computes the verdict from the records and the person's weights. `hj assess against` records three reasons against. If the score asks for a fresh review, give the reviewer the brief and record agree or disagree; disagree turns a high APPLY into MAYBE.
8. **Commit.** `hj assess commit <app_id> --found-via <feed:ashby|owner|traverse:site> --model <id>`. It writes `assess.md` and the `role/scored` line with the chain hash. There is no other way to write that line after the cutover.

**Ask before you score.** At most one or two questions about the gaps this posting needs most, tied to the role and quoting it. Never ask more than two for one role. Each answer fills the model path its gap names in `about`, so writing the answer closes the gap.

## When scoring is not set up

A new person has no scoring setup until `assess_setup` writes one. If a scoring step refuses because the assess key is not set up, call `assess_setup` with the target titles the person is going for and their `why`. Give `pay` only when the person has said what pay they want; left out, it stays null (unknown), and nothing pretends pay was checked.

A paper made along the way, such as a first CV, profile or interview examples, is saved with `paper_save`; name its `ref` in `strategy_prove` when a plan step needs it. Never put a paper in the work log, and never name the app's own logs as proof.

## When a check refuses

Read the refusal. It names the record and the reason. Fix that record and run the same step again. Never hand-write a record, never edit the timeline, and never type a `role/scored` line yourself. The person can override with their own line; that is their decision, not a failure of the chain.

## What it writes

`assess.md`, `assess/form.md`, `assess/sources/`, `assess/facts.json`, `second.json`, `legitimacy.json`, `class.json`, `gates.json`, `evidence.json`, `fit.json` (legacy shape), `score.json`, `against.json`, `review.json`, `assess/ledger.jsonl`, and the timeline line.

`fit.md` and `fit.json` are the old fit output. Do not write `fit.md` by hand; read the new records.
