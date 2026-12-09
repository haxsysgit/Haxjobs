---
name: site-classify
description: Decide what kind of site a careers or job URL is (a careers system such as Workday or Ashby, an employer's own careers page, a job board, an agency, a job list, a graduate portal), how to watch it and how applications go in, then record it. Use when a new site or employer comes up, before watching it or opening a form there.
metadata:
  process: classify
  version: 1
  proven:
    - date: 2026-11-05
      run: 775 employers and board slugs from the old HaxJobs lists (campaign/sites/employers.json)
    - date: 2026-11-05
      run: audit; 307 relevant, 468 excluded; two wrong-company boards found in the watch list
---

# Classify a site

The kind of site decides everything after it: a public careers system is watched through its feed and
filled at normal pace; a job board needs the owner's sign-in and a human pace; an agency means
treatment T4. Run `hj site find <host>` first (the `site_find` tool): if the host is there, load the skills it names
and stop.

## Procedure

1. **Host first.** Match the URL's host against the registry entry's `hosts`. Common ones:
   `jobs.ashbyhq.com` Ashby; `boards.greenhouse.io`, `job-boards(.eu).greenhouse.io` Greenhouse;
   `jobs(.eu).lever.co` Lever; `*.wdN.myworkdayjobs.com` Workday; `apply.workable.com` Workable;
   `*.pinpointhq.com`, `*.bamboohr.com`, `*.recruitee.com`, `*.jobs.personio.de`, `*.breezy.hr`,
   `ats.rippling.com`, `*.teamtailor.com`, `*.careers.hibob.com`, `*.applytojob.com`, `*.tal.net`
   (Oleeo, common for UK graduate schemes); `uk.indeed.com`, `linkedin.com/jobs`, `glassdoor`,
   `totaljobs` job boards.
2. **An employer's own site.** Fetch the homepage (plain GET, a normal browser user agent). Search the
   HTML for the careers-system addresses above. If none, follow up to three links whose address or text
   says careers, jobs, join us, work with us or vacancies, and search those. The first match names the
   system and usually the board id (`jobs.ashbyhq.com/<board>`).
3. **Confirm through the public feed** before trusting a board id (registry `watch`). Scraped ids are
   often noise (`embed`, `www`, `j`): try the id, then the website's domain stem, then the company
   name squashed and hyphenated. A Greenhouse board embedded in the employer's page can hide its id:
   leave it unconfirmed rather than guess. Check the board belongs to this employer: Greenhouse
   `boards-api.greenhouse.io/v1/boards/<board>` and Workable return the company name; for Ashby and Lever
   the company name or domain should appear in the job descriptions. Same-name boards are common:
   `greenhouse:peak` is a Texas firm, not Peak AI; `greenhouse:cleo` is Cleo Communications, not Cleo AI.
4. **Count UK roles** in the feed (London, United Kingdom, UK, England and city names). Count "Remote"
   separately: many feeds say "Remote - US".
5. **Decide the kind:** `ats` when a shared careers system serves it; `company_careers` with
   `platform: own_page` when the careers page is the employer's own (often JavaScript; read it in the
   browser); `agency` when the business is recruitment (industry "staffing & recruiting"); `job_list`
   for lists like GitHub READMEs; `job_board` for Indeed-like sites; `unknown` when the site does not
   answer a plain request (403, 429, timeout) and nothing else is known.
6. **Record it.** A new platform gets a registry entry (`hj site set --platform`) (hosts, access, bot sensitivity, watch,
   apply, skills, evidence) and the fields code reads (Plan 023): `match`, a list of `{ host, path? }` globs (a star is
   one label or one path segment), `default_action`, and `actions` (browse, apply, watch, connect, people, message,
   profile), each with its `skills` and the URL path prefixes that mean it. Every skill the site lists must be in one of
   its actions. `node campaign/bin/sources.mjs` refuses a registry without them (`no match`, `match ... is not a host
   glob`, `skill ... is in skills but in no action`, `default_action ... has no entry in actions`). An employer gets a line in `employers.json` with its `kind` (`employer`,
   `agency`, or `job_board` for a job site kept there as a warning). Then run
   `node campaign/bin/sources.mjs`: it must say "no problems" (Plan 012). An agency, or an employer known
   only through someone else, is checked before anything is sent to it:
   `node hj/bin/hj.mjs source check "<name>" --website <url> --write` (MCP `source_check`; `--add agency`
   for a new one). It reads the website's own company number first, then Companies House, then the sponsor
   register, and writes the `verified` block: fail when the company is dissolved or in liquidation; warn
   when it is not found, or for an agency formed in the last year, not registered as recruitment (SIC 78),
   or whose website names no company. If the platform is one the
   watch tower reads (Ashby, Greenhouse, Lever, Workable, Pinpoint, Recruitee, SmartRecruiters,
   BambooHR, Teamtailor, Workday; board formats in `site-ats-watch`) and the employer has UK roles and
   fits targeting §4, add it to `campaign/watch/sources.json` with its confirmed platform, not through
   `--probe` (which tries Ashby first and can attach a same-named company), then run `--seed`.

## Pitfalls

- Lists bought or scraped from elsewhere can pair a company with another firm's website and
  description (the old CSV: AMR International pointed at Stax in Orlando). Check the website is the
  employer's before trusting anything found there.
- Web search has a shared limit per turn: eight research agents at once ran it dry after about 200
  searches (2026-11-05). For bulk research, resolve what a script can first (feeds, site scans,
  name-checked board guesses), then send at most two agents, about 30 companies each.

- Big employers' careers pages are often JavaScript shells (Revolut, Klarna, Canva): no address in the
  HTML. Open them in the browser to see the system, or leave them `own_page`.
- 403 or 429 on a plain request is the site's bot protection, not a dead site. Do not retry hard.
- One company can sit on two systems (an old Workable board with 0 jobs and a live Ashby one). Take
  the one with live jobs.
- The CSV's "Visa Sponsor" column is not targeting evidence and never goes into outgoing text.

## Safety

- Public pages and public feeds only. No sign-in, no forms, no personal data in requests.
- A plain user agent name or a normal browser one; never the owner's email.
- Polite rate: a dozen requests at a time at most, each with a timeout.

## Verification

- The feed returns jobs for the recorded board id.
- `node campaign/bin/watch.mjs` checks every source without an "unreachable" for the new ones.
