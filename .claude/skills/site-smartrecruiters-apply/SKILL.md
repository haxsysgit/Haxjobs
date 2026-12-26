---
name: site-smartrecruiters-apply
description: Apply on SmartRecruiters where site_fill fills the one-click form; the judgement.
platform: smartrecruiters
bot_sensitivity: low
mode: fast
sign_in: none
adapter: hj/sites/smartrecruiters.mjs
---

# SmartRecruiters: what the adapter leaves to you

Call `site_fill` with `app_id` and answers. `Easy apply` then `Preliminary questions` (`/screening`); an employer's own host can redirect to a `oneclick-ui/company/<id>/publication/<id>` page with many fields. Adapter follows Next, fills, ticks privacy, reads back.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `no_page` (`unknown tool "mcp__browser__list_pages"`): bridge broken; browser tools, read back, stop at Submit, record fill, tell owner.
- `question`: model, pack, bank; `bank_add`. Government-entity relatives: ask owner.
- `declaration`: credit/fraud, eligibility/licence, contract, fee, or unlisted-references consent (required dropdown): stop, ask; don't reuse a prior yes.
- `unknown_page`: shadow roots or changed page; use rules, tell owner.
- `mismatch`: City is autocomplete (type, wait, click); lists lag. Read back; fix/ask; never submit through it.
- `upload`: fix CV path or ask; never send without it. `Resume *` is the second file button.
- `owner_presses`: site reserves Submit; a named role may submit after read-back.

## What this site never allows

- No password, CAPTCHA/security check worked around; no Indeed/LinkedIn Easy Apply (AGENTS.md, Sending: signed-in sites).
- No unnamed role; no marketing or third-party box.
- Monitoring: "prefer not to say" first, then pack truth (rules 9); required cannot be blank (`preference/equality-answers`).
- Salary: text gets `preference/pay.on_forms`; required number without band: ask; never state a number.
- Sponsorship now/future: Yes if time-limited leave needs it; "full right to work in the UK and do not need sponsorship now"; no dates (campaign/person-rules.md, Right to work).

## What a strange page means

- Success: `/success` + "Application submitted!"; mail may send a feedback survey and confirmation; validation is not.
- Posting gone/changed: keep saved, flag, tell owner.
