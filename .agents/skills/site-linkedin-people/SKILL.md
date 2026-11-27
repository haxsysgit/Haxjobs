---
name: site-linkedin-people
description: Find the people worth reaching on LinkedIn (the owner's own connections who recruit, hire or lead, then strangers on company People tabs and post authors), read-only, in the owner's signed-in Chrome in human mode, and record each with hj contact. Use for Plan 013 S2 and S3, or when the owner asks who to reach at a company.
metadata:
  site: www.linkedin.com
  platform: linkedin
  kind: job_board
  process: people
  bot_sensitivity: high
  browser: HaxJobs extension in human mode (Plan 012.5)
  version: 1
  proven:
    - date: 2026-11-22
      run: the owner's 1st-degree connections read by search (recruiter pages 1 to 3, engineering manager, CTO, hiring, head of), five profiles opened by click; 28 page views, 6 profiles, 7 searches, no check; 11 recorded, 13 second tier (campaign/network/reads/2026-11-22-connections.md)
---

# LinkedIn: find the people to reach

Read-only. Nothing here sends, connects, follows or messages; that is `site-linkedin-connect` and the owner's press.
Human mode governs the pace (`site-linkedin-browse`); `node harness/browser/bin/human.mjs status` shows the counts.

## The owner's connections (start here)

The Connections page (`/mynetwork/invite-connect/connections/`) lists every connection with a headline, 20 at a time;
with 1,006 connections a full scroll is about 50 loads, mostly students and peers. Search instead, which human mode
allows by URL:

`https://www.linkedin.com/search/results/people/?network=%5B%22F%22%5D&geoUrn=%5B%22101165590%22%5D&keywords=<word>`

- `network=["F"]` is 1st degree only; `geoUrn 101165590` is the United Kingdom. Add `&page=N` for later pages; pages
  of one search count as one search.
- Words that found people on 2026-11-22: `recruiter` (best, 5 UK pages), `CTO`, `hiring`, `head of`. `engineering
  manager` matched loosely (construction engineers, account managers): prefer narrower words. Still to try:
  `founder`, `senior engineer`, `tech lead`, `data`.
- Read each page with `page_text`: name, headline, place, and often "Current: <role> at <company>".
- Searches are capped per clock hour (UK) and per day, drawn from ranges each day (6 and 7 an hour on 2026-11-23);
  plan a read around it. A company search and a people search are one search each.

Keep: recruiters for tech, data or AI in the UK; people who hire or lead engineers; founders and senior engineers
whose work speaks to the owner's (agents, AI products, health and operations systems). Pass over: students, job
seekers, recruiters for other countries or trades (rec2rec, bench sales, offshore desks).

## Reading a profile

Profiles are reached only by clicking. From the search page, `find` the person's name and click the short link
(`link "<Name> Verified"` or `link "<Name>"`); the long card link sometimes has no box ("click failed ... no box"),
then take the other. Wait for `Contact info`. `page_text` returns nothing on a profile: use `find` for the company or a
word you expect (it searches the whole tree, About and Featured included), or `take_snapshot` with `max_lines` 60 to
75 for the top card. The About loads late and is sometimes absent. Five profiles is a session's drill; the cap is 40 a
day.

## Strangers at a company (S3)

Keyword search (`<company> AI engineer`, UK, no network filter) works when staff put the company in their headline
(Cleo, 2026-11-22) and is noisy when they do not (Accurx). Then click from a company search to the company page:
its "Search more employees" link carries the company id, and with it the people search URL opens directly with a
keyword, `?currentCompany=%5B%22<id>%22%5D&keywords=<team word>` (Accurx 12892742). Keep the id in the employer's
site record, `hj site set "<employer>" linkedin_company_id=<id>` (Plan 013.5 I): `hj next` then gives the search URL
itself. Prefer someone on the team the outreach draft names, UK-based, over a lead.

## When human mode says Chrome is covered but it is not

LinkedIn sometimes opens a Jobs tab by itself inside the day's group (2026-11-17 and 2026-11-23). If that tab is the
window's front tab, the working tab is hidden and every click is refused as "covered". `list_pages`, then
`select_page` the working tab with `bringToFront`, and `close_page` the stray tab.

## Record

- The read: `campaign/network/reads/<date>-<what>.md` with the method, the counts from `human.mjs status`, the
  ranked people kept with why, the second tier, and what was not read.
- Each person kept: `hj contact add --found-via my_connection --connected --name ... --role ... --company ... --kind
  ... --reason "<why this person>" [--profile <url>] --url <the read file> --model <id>` (`people_search` or
  `company_people` for strangers). A reason names what about them speaks to the owner's work, never a claim about
  him.
- A record for a team or agency with no person is closed once a named person is found there (`hj contact stage <id>
  closed --reason "a named person found: <id>"`).

## Stop signs

Any check, warning, restriction or limit notice: human mode stops LinkedIn for the day; tell the owner in one line.
