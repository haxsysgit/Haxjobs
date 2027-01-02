---
name: pack
description: "Build the send-ready pack for one role: the CV selected from the base CVs and rewritten for this employer, fitted to one page, with SEND.md and application/staged written by code. Never submits."
argument-hint: <app_id>
---

# pack

Input: $ARGUMENTS, the role's `app_id`. The rules in `AGENTS.md` apply throughout. The assess chain and the draft commit must be current.

1. **CV plan.** `hj pack cv <app_id> --model <id>` selects and orders the base CVs and writes `cv.md` and `pack/cv-plan.json`.
2. **Tailor.** This is required. `hj pack tailor <app_id> --file <cv.md> --model <id>` takes the whole CV rewritten for this employer: profile, summary, bullets, order, wording. The wording and structure may change freely. Code checks only the hard facts: a number, technology or proper noun must already be in the model, the base CVs or the posting. Claim tags are optional on the tailored CV. A CV identical to the base is refused.
3. **Further lines.** `hj pack reword <app_id> --file <rewords.json> --model <id>` changes a kept line within checked limits: the same claims or a subset, no new number, technology or proper noun, at most 40% longer, and at least one posting term added.
4. **Commit.** `hj pack commit <app_id> --model <id>` fits the CV to one page, writes SEND.md, and writes `application/staged` with `draft_sha`, `pack_sha` and the claim states used. Nothing is sent.
5. **Send loop.** Get the role ready with `job_get_ready`; the owner triggers `job_apply` on the exact job (host approval and freeze rules apply) or presses Submit themselves and `job_sent` records it. `job_unsent` voids a send by mistake. The old `prepare_role`, `walk_application` and `mark_sent` names are aliases of these, not a second path.

## When a check refuses

The refusal names the line or file. If `pack tailor` refuses a number, technology or name, either it is not in the model and must come out, or the model is missing a true fact and the owner must confirm it. Do not edit `cv.md` by hand after the tailor record; `pack commit` refuses any line that is not in the plan, the tailor or an approved reword. Do not write SEND.md or the staged line by hand.

## What it writes

`cv.md`, `pack/cv-plan.json`, `pack/tailor.json`, `pack/rewords.json`, the `send/` files, `SEND.md`, and `application/staged`.
