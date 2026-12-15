---
name: site-pinpoint-apply
description: Apply on a Pinpoint form where you fill it at the site's pace; this is the judgement around the form. Use when a role's apply page is Pinpoint.
---

# Pinpoint: apply

Pinpoint is a careers system (no account) with one form per role at `<board>.pinpointhq.com`. Fill it with the browser
tools at the site's pace, read every field back, and stop at the Submit button. This is for the moments it stops.

## When the run stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- A CAPTCHA, security check or warning: stop for the day and tell the owner (AGENTS.md, Sending: signed-in sites).
- An upload the browser refuses: fix the path or ask; never send the form without the CV.
- A page that is not a Pinpoint form: classify it with `site-classify`; do not type into an unknown page.

## What this site never allows

- A password (there is no account), a check solved, or a page script beyond what the browser permits.
- A role the person has not named for sending; a marketing or third-party box ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9); a declaration that binds
  them.

## What a strange page means

- The posting and the form can share a page; read the heading and the fields, not the prose above them.
- The Submit button may say "Submit application"; success is the confirmation page or the acknowledgement email, not a
  validation message.
- A board that has gone or changed: keep the role saved, flag it, and tell the owner.
