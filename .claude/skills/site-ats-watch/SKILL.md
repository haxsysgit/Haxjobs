---
name: site-ats-watch
description: Watch employers' careers systems for new roles through their public feeds. Saved boards read Ashby, Greenhouse, Lever, Workable, Pinpoint, Recruitee, SmartRecruiters, BambooHR, Teamtailor and Eploy. Use when adding a board, looking at how the saved ones do, or checking one employer's open roles.
metadata:
  process: watch
  bot_sensitivity: low
  version: 3
  proven:
    - date: 2026-11-05
      run: every feed below returned jobs for a real employer; watch tower at 119 boards
    - date: 2026-11-05
      run: watch tower extended to ten systems, 186/186 boards checked in about 7 seconds, 12 hidden AI roles found after the title filter fix
---

# Watch careers systems

## When to use

- The person asks what is new, or wants an employer watched.
- An employer's platform is known (the site registry, `hj site find <host>`; `campaign/sites/employers.json`).

## Procedure

1. **What is read now:** `boards_list` shows the saved boards, what each keeps and how its last look went. The app reads
   them on its own schedule; Look now on Watch reads them at once.
2. **Add a board:** confirm it first (`site-classify` step 3), then `boards_try` with its feed address until what is kept
   is what the person wants, then `boards_save`. Board formats:

| ats | slug | Feed (public, no sign-in) |
|---|---|---|
| ashby | board | `https://api.ashbyhq.com/posting-api/job-board/<b>` |
| greenhouse | board | `https://boards-api.greenhouse.io/v1/boards/<b>/jobs` |
| lever | board | `https://api.lever.co/v0/postings/<b>?mode=json`, then the `api.eu.lever.co` host |
| workable | account | `https://apply.workable.com/api/v1/widget/accounts/<b>` |
| pinpoint | subdomain | `https://<b>.pinpointhq.com/postings.json` (no dates; city only) |
| recruitee | subdomain | `https://<b>.recruitee.com/api/offers/` |
| smartrecruiters | company id | `https://api.smartrecruiters.com/v1/companies/<b>/postings?limit=100` |
| bamboohr | subdomain | `https://<b>.bamboohr.com/careers/list` (no dates) |
| teamtailor | subdomain or careers host | `https://<b>.teamtailor.com/jobs.rss`, or `https://<host>/jobs.rss` |
| workday | `<host>/<tenant>/<site>` | `POST https://<host>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/jobs`, body `{"appliedFacets":{},"limit":20,"offset":0,"searchText":""}`, paged by 20 |

3. **One employer by hand:** the same feeds with `curl` or `fetch`. Personio (`<b>.jobs.personio.de/xml`),
   Breezy (`<b>.breezy.hr/json`) and Rippling (`ats.rippling.com/api/v2/board/<b>/jobs`) are not read by
   saved boards: no relevant employer used them on 2026-11-05.
4. **No feed** (HiBob answered 401, JazzHR redirected, employers' own pages): read the careers page in
   the browser at normal pace.
5. **One posting's full text and form questions, for assess** (proven 2026-11-05 on 19 roles, no browser):
   - Greenhouse: `boards-api.greenhouse.io/v1/boards/<b>/jobs/<id>?questions=true` (`content` is
     HTML-escaped HTML; `questions` lists the form, sponsorship questions included).
   - Ashby: the board feed with `?includeCompensation=true` gives `descriptionPlain` and pay; the form comes
     from the public GraphQL `ApiJobPosting`, which shows knock-outs such as Sierra's
     "What University do you currently attend?".
   - Lever: `api.lever.co/v0/postings/<b>/<id>` (or the EU host): `descriptionPlain`, `lists`,
     `additionalPlain`, `workplaceType`. The form: plain GET of `https://jobs.lever.co/<b>/<id>/apply`
     (the EU host answered 404 for Healx even though its feed is EU); labels sit in
     `<div class="application-label">` and custom questions in `<div class="text">` next to `cards[...]` inputs.
   - Workday: `GET https://<host>.myworkdayjobs.com/wday/cxs/<tenant>/<site>/job/<location>/<slug>`
     (`jobPostingInfo.jobDescription`); the form needs the owner's sign-in.
   - Recruitee: the offer in `/api/offers/` (`description`, `requirements`, `open_questions`).
   - Jibe (`*.jibeapply.com`) returned HTML, not JSON: read it in the browser.

## Filters

- Put job words in a rule on `title`, not in the keywords: keywords also look at the employer, the place and the advert.
- `unless` keeps a title although it holds a left-out word ("associate product manager" when "manager" is out).
- `remote_except` lets remote jobs in, unless that part of the place names somewhere the person cannot work from.

## Pitfalls

- **Workday refuses saved boards** (429, 2026-12-24). Read those employers in the browser; do not disguise the request.
- Remote roles often name their country only in the place, not the remote flag (SmartRecruiters
  ServiceNow "New York ... / Remote"). The readers write "Remote - <country>" when the feed gives one.
  Pinpoint gives no country, so a Pinpoint "Boston, MA / Remote" still passes.
- Workday: the tenant in the feed address is written as the careers page has it (`tenant: "osv_chegg"`
  in the HTML, with an underscore, while the host is `osv-chegg.wd5`). The site is case-sensitive.
  422 means either is wrong.
- Teamtailor: an employer's own careers host may not answer for the RSS (careers.finova.tech failed;
  finova.teamtailor.com worked). Try the subdomain.
- A Workable board with 0 jobs often means the employer moved to another system; it is not added.
- A board that fails one run ("unreachable: spotify", 2026-11-05) is usually transient. Two failures in a
  row: check the feed by hand and record it.

## Safety

- Public feeds only, once per look; do not loop it.

## Verification

- `boards_try` reads the place and keeps the jobs the person wants; `boards_list` shows the last look.

## Eploy (added 2026-11-20)

An Eploy careers site (jobs.ocs.com is one) has no feed. Saved boards read its results page, which shows only the newest
dozen, so look often.
