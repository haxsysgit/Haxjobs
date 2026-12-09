---
name: site-eploy-apply
description: Apply on an Eploy employer careers site where site_fill fills the form; this is the judgement around the adapter. Use when a role's apply page is an Eploy site.
adapter: hj/sites/eploy.mjs
---

# Eploy: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers: it handles the registration page (Google, rule 18), the
pages and the read-back. This is for the moments it stops.

## When the adapter stops

- `sign_in`: a password-only page; the person signs in, then call `site_fill` again. Never type a password.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `unknown_page`: read it, use the person's rules, keep going, and tell the owner the adapter needs a fix.
- `declaration`: a credit or fraud check, an eligibility or licence declaration, a contract or a fee. Stop and ask.
- `owner_presses`: Submit is the person's press. Never click it.
- `mismatch`: the page shows something other than what was typed. Read both, fix or ask; never submit through it.
- `upload`: the CV path was refused. Fix it or ask; never send the form without the CV.

## What this site never allows

- A password, a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites), or a marketing or
  third-party box ticked.
- A role the person has not named, or a declaration that binds them.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9).

## What a strange page means

- A registration page with only a password is the person's turn; the adapter returns `sign_in`.
- A Next control is another page: the adapter continues; if it loops, stop and record it.
- A success page ends it: `site_fill` writes the line and the fill record. If a form is still there after Submit, stop
  and tell the owner.
