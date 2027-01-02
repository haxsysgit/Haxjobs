---
name: draft
description: Draft the answers, cover note or message for one assessed role, check every sentence against the model and the voice rules, get a fresh reader, and commit the draft. Use after the assess chain says APPLY or MAYBE.
argument-hint: <app_id>
---

# draft

Input: $ARGUMENTS, the role's `app_id`. The rules in `AGENTS.md` apply throughout.

The assess chain must be complete and the verdict APPLY or MAYBE. `hj assess status <app_id>` says so.

1. **Plan.** `hj draft plan <app_id> --cover` builds `draft/plan.json`: one route per piece, its requirements, the evidence it may use, its lead, limits, and whether it needs a company fact. `lead_choices` is the work that could open the letter, side by side. Decide what this reader worries about most, pick the one that answers it best, and plan again with `lead` and `lead_why`.
2. **Company.** `hj draft company <app_id> --file <facts.json>`: facts quoted from the employer's own pages, on its own domain, not copied from the advert. At least one must be about the product or the work.
3. **Write.** The agent writes the answers, cover or message; `hj draft write <app_id> --piece answers|cover|outreach --file <draft.md>`. Each sentence carries its claim paths. The text must cover the plan's requirements in the posting's terms, lead with the plan's lead, use the company fact where the plan asks, and pass the voice rules. A fixed answer is written by code; an owner-only question is listed under `## Questions for owner`. A cover letter must also answer what the advert asks the writer ("tell us why"): pass `--asks asks.json`, a list of `{advert, answer}` in the advert's own words and yours. A number, name, qualification, grade or technology they do not have on record is refused; a habit or an ordinary duty never is.
4. **Read-back.** `hj draft read <app_id>` gives a fresh-context reader the posting and the outgoing text with the tags removed. Record what it saw with `--file <reading.json> --reader "<model>, fresh context"`. A generic answer or a missing posting sentence is refused.
5. **Commit.** `hj draft commit <app_id> --model <id>` records `draft/commit.json` and the bank proposals. No timeline line is written here.

## When a check refuses

Read the named sentence and section. Fix the text, or fix the plan if the plan is wrong, and run the same step again. Do not remove the claim tag to get past the check. Do not hand-write `answers.md`, `cover.md` or `outreach.md` outside `draft write`.

## What it writes

`draft/plan.json`, `draft/company.json`, `answers.md`, `cover.md` or `outreach.md`, `draft/read.json`, `draft/commit.json`, `draft/bank-proposals.json`.
