---
name: site-mitie-apply
description: Apply on Mitie's own careers site where site_fill fills the form; this is the judgement around the adapter. Use when a role is on Mitie's site.
adapter: hj/sites/mitie.mjs
---

# Mitie: what the adapter leaves to you

Call `site_fill` with the role's `app_id` and your answers. It signs in with Google where offered, fills the quick-apply or corporate form (following Next), ticks the terms,
privacy and right-to-work boxes and reads back. This is for when it stops.

## When the adapter stops

- `sign_in`: a password-only page; the person signs in, then call `site_fill` again. Never type a password.
- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- `declaration`: a scheme or licence eligibility, a credit or fraud check, a contract or a fee. Stop and ask.
- `unknown_page`: read it, use the person's rules, keep going, and tell the owner.
- `owner_presses`: Submit is the person's press. Never click it.
- `mismatch`: the page shows something other than what was typed; read both, fix or ask; never submit through it.
- `upload`: the CV path was refused; fix it or ask; never send without the CV.

## What this site never allows

- A password, a CAPTCHA or a security check worked around (AGENTS.md, Sending: signed-in sites).
- A marketing or "other vacancies" box ticked; a role the person has not named; a scheme or licence eligibility ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9).

## What a strange page means

- The Apply Now modal stuck on Loading: reload the advert and try again (2026-11-27).
- "Access Denied" while the owner works somewhere: stop for that role.
- The submit page's "This application has ..." line means it is in; do not send it twice. If a form is still there
  after Submit, stop and tell the owner.
