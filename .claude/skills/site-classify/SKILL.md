---
name: site-classify
description: Decide what kind of site a careers or job URL is (a careers system such as Workday or Ashby, an employer's own careers page, a job board, an agency, a job list, a graduate portal), how to watch it and how applications go in, then record it. Use when a new site or employer comes up, before watching it or opening a form there.
metadata:
  process: classify
  version: 1
---

# Classify a site

The kind decides everything after it: a public careers system is watched through its feed and filled at normal pace; a
job board needs the owner's sign-in and a human pace; an agency means treatment T4. `hj site find <host>` first: if the
host is there, load the skills it names and stop.

## Procedure

1. **Host first.** Match the host against the registry's `hosts`: Ashby, Greenhouse, Lever, Workday, Workable, Pinpoint,
   BambooHR, Recruitee, Personio, Breezy, Rippling, Teamtailor, HiBob, ApplyToJob, Tal.net (Oleeo), then Indeed,
   LinkedIn, Glassdoor and Totaljobs as job boards.
2. **An employer's own site.** Fetch the homepage, search its HTML for those addresses, and follow up to three links
   whose address or text says careers, jobs, join us, work with us or vacancies. The first match names the system and
   usually the board id.
3. **Confirm through the public feed** before trusting a board id. Scraped ids are often noise (`embed`, `www`, `j`):
   try the id, the domain stem, then the company name squashed and hyphenated. A Greenhouse board embedded in the page
   can hide its id: leave it unconfirmed rather than guess. Check the board is this employer's: Greenhouse and Workable
   return the company name; for Ashby and Lever the company or domain appears in the descriptions. Same-name boards are
   common (`greenhouse:peak` is a Texas firm, not Peak AI).
4. **Count UK roles** (London, United Kingdom, UK, England, cities) and count "Remote" separately (many are Remote - US).
5. **Decide the kind:** `ats` for a shared system; `company_careers` with `platform: own_page` for the employer's own
   page (often JavaScript: read it in the browser); `agency` for recruitment (industry staffing & recruiting);
   `job_list` for lists like GitHub READMEs; `job_board` for Indeed-like sites; `unknown` when a plain request is
   refused and nothing else is known.
6. **Record it.** `hj site set --platform` with hosts, access, bot sensitivity, sign_in, watch, apply, skills, evidence, and the
   fields code reads (Plan 023): `match` (`{host, path?}` globs, a star one label or one segment), `default_action`, and
   `actions` (browse, apply, watch, connect, people, message, profile), each with its `skills` and URL path prefixes.
   Every listed skill must be in an action. `node campaign/bin/sources.mjs` refuses a bad registry (`no match`,
   `match ... is not a host glob`, `skill ... is in skills but in no action`, `default_action ... has no entry`), so
   finish with "no problems". An employer gets an `employers.json` line (`employer`, `agency`, or `job_board` as a
   warning). An agency, or an employer known only through someone else, is checked first:
   `source check "<name>" --website <url> --write` reads the company number, Companies House then the sponsor register;
   fail when dissolved or in liquidation, warn when not found, an agency under a year old, not SIC 78, or no company on
   its site. For a watch-tower platform (Ashby, Greenhouse, Lever, Workable, Pinpoint, Recruitee, SmartRecruiters,
   BambooHR, Teamtailor, Workday; formats in `site-ats-watch`) with UK roles that fit targeting §4, add it to
   `campaign/watch/sources.json` with the confirmed platform, not `--probe`, then `--seed`.

## Pitfalls

- Scraped lists can pair a company with another firm's website and description; check the site is the employer's.
- Web search has a shared per-turn limit: resolve what a script can first, then at most two agents of about 30 companies.
- Big employers' careers pages are JavaScript shells: open them in the browser, or leave them `own_page`.
- 403 or 429 on a plain request is bot protection, not a dead site; do not retry hard.
- One company can sit on two systems (an old empty Workable board and a live Ashby one): take the live one.
- The "Visa Sponsor" column is not targeting evidence and never goes into outgoing text.

## Safety

Public pages and feeds only; no sign-in, no forms, no personal data in requests; a plain or normal browser user agent,
never the owner's email; a dozen requests at a time at most, each with a timeout.

## Verification

The feed returns jobs for the recorded board id, and `node campaign/bin/watch.mjs` shows no "unreachable" for the new
sources.

## Site skill metadata (Plan 038)

Every platform-specific skill carries `platform`, `bot_sensitivity` (`low`/`medium`/`high`), `mode` (`fast`/`medium`/
`human`; derived low/medium/high) and `sign_in` (`none`/`google`/`account`), matching the registry. Low activates fast
scripts, medium paces actions, high activates human mode; `sign_in` makes the next run smooth (Google sign-in clicked,
account stops for the owner, none opens the form). Full specification and contradiction rules:
`harness/browser/site-skills.md`. Run `node --test hj/sites/test/guidance.test.mjs` after editing a skill.
