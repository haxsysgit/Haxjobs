---
name: site-indeed-browse
description: Find and read jobs on Indeed UK in the owner's signed-in Chrome the safest way, as a person would. Use when searching Indeed for roles, reading an Indeed posting, or checking an employer found on Indeed. Read-only; never applies, saves or messages.
metadata:
  site: uk.indeed.com
  platform: indeed
  kind: job_board
  process: browse
  bot_sensitivity: high
  version: 1
  proven:
    - date: 2026-11-04
      run: supervised DeepSeek read (Plan 006, test6a3) in the owner's Chrome, 5 postings and page 2, 0 checks, 69 s
    - date: 2026-11-01
      run: Cloudflare "Verify you are human" on a second posting tab; stopped for the owner
---

# Indeed: browse like a person

Indeed is bot-sensitive (Cloudflare checks). The aim is the safest route, not the fastest. The owner
allowed read-only discovery in their signed-in Chrome at a normal human pace (AGENTS.md, Sending).

## When to use

- A search for roles on Indeed, or a posting link (`uk.indeed.com/viewjob?jk=...`, `to.indeed.com/...`).
- In a cloud session the Indeed connector (`search_jobs`, `get_job_details`) is the safer reader: use it
  when it is there.

## Procedure

1. Claude in Chrome (the owner's Chrome; the built-in browser blocks Indeed's sign-in pop-up). One new
   tab. Never a second Indeed tab at the same time: the 2026-11-01 check came on a second tab.
2. Search by URL, never by typing personal data: `https://uk.indeed.com/jobs?q=AI+Engineer&l=London`.
   Search terms from targeting §3 (AI Engineer, Junior AI Engineer, Graduate AI Engineer, Python
   Developer). Filters go in the URL; `&fromage=3` (last three days) and `&sort=date` are standard Indeed parameters not yet tried here.
3. Read the results with `get_page_text` or `read_page`, not page scripts.
4. Open postings by clicking the job title or card, one at a time, as a person would. Wait a few
   seconds (about 5) between clicks; read each posting in full before the next.
5. Note for each: title, company, location, pay if shown, key requirements, any right-to-work wording,
   whether it is the employer's own listing or an agency's (agency = treatment T4).
6. Next page: click "Next" or the page number. Ten to twenty postings a session is plenty.
7. Close the tab.

## Stop signs

- A CAPTCHA, "Just a moment...", "Verify you are human" or any check: touch nothing. In a supervised run
  say in one line what is on screen and wait; carry on once the owner clears it. Never solve it.
- A sign-in or password prompt: stop; the owner signs in.

## Pitfalls

- `to.indeed.com` short links redirect to the posting; let them.
- Sponsored ("Promoted") results repeat; skip duplicates.
- Many London "AI Engineer" listings are agencies hiding the client; record them as agency roles.

## Safety

- Read only: never click Apply, Save, Message, Follow or job alerts; never type into the page.
- One tab, human pace, a modest number of postings per session.
