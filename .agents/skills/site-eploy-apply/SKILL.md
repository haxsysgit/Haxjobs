---
name: site-eploy-apply
description: Apply on an Eploy employer careers site where site_fill fills the form; the judgement around the adapter. Use when a role's apply page is an Eploy site.
platform: eploy
bot_sensitivity: low
mode: fast
sign_in: google
adapter: hj/sites/eploy.mjs
---

# Eploy: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and answers: it handles registration (Google, rule 18), pages and read-back. For when it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: Google. Click the Google sign-in/registration control in the owner's Chrome (rule 18); never type a password; if no Google control is shown, the owner signs in. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the adapter stops

- `no_page` (`unknown tool "mcp__browser__list_pages"`): bridge broken; browser tools, read back, stop at Submit, record fill, tell owner.
- `sign_in`: Google first (rule 18), otherwise the owner signs in; never type a password; call again after.
- `question`: model, pack, bank; `bank_add`. Facts only the person holds or binding declarations go to them.
- `unknown_page`: read it, use rules, keep going, tell owner.
- `declaration`: credit/fraud, eligibility/licence, contract, fee, or a binding consent: stop, ask. Tick the form's own truth declaration after read-back (rule 19).
- `mismatch`: read both, fix or ask; never submit through it.
- `upload`: fix path or ask; never send without the CV. If refused, a profile CV may be listed (Anabas); record which.
- `owner_presses`: stop if site reserves Submit; a named role may submit after read-back.

## What this site never allows

- No password, CAPTCHA/security check worked around, or marketing/third-party box (AGENTS.md, Sending: signed-in sites).
- An unnamed role; a declaration that binds them (beyond rule 19).
- Monitoring: "prefer not to say" first, then pack truth (rules 9); required fields (Anabas marked all) can't be blank; use `preference/equality-answers`. Qualifications: N/A if none apply.

## What a strange page means

- Next is another page; pages vary: Anabas was Your Application, Equality, Diversity and Inclusion, Qualifications, Submit your Application. If it loops, stop and record.
- Success is `application-complete.aspx` "Application Complete"; `site_fill` records it; a form still there: stop, tell owner.
