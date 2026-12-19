---
name: site-ats-watch
description: Watch employers' careers systems for new roles through their public feeds. The watch tower reads Ashby, Greenhouse, Lever, Workable, Pinpoint, Recruitee, SmartRecruiters, BambooHR, Teamtailor, Workday and Eploy (OCS). Use when running the watch tower, adding a board, or checking one employer's open roles.
metadata:
  process: watch
  bot_sensitivity: low
  version: 2
  proven:
    - date: 2026-11-05
      run: every feed below returned jobs for a real employer; watch tower at 119 boards
    - date: 2026-11-05
      run: watch tower extended to ten systems, 186/186 boards checked in about 7 seconds, 12 hidden AI roles found after the title filter fix
---

# Watch careers systems

## When to use

- The scheduled watch tower run, or the owner asks what is new.
- An employer's platform is known (the site registry, `hj site find <host>`; `campaign/sites/employers.json`).

## Procedure

1. **Run the watch tower:** `node campaign/bin/watch.mjs`. It reads `campaign/watch/sources.json`, fetches
   12 boards at a time through `campaign/bin/lib/feeds.mjs`, filters titles and locations, appends new
   roles to `campaign/watch/inbox/<date>.md` and, for Ashby, flags knock-out form questions.
2. **Add a board:** confirm it first (`site-classify` step 3), then add
   `{ "name", "ats", "slug", "added", "origin" }` to `sources.json` `companies`, and run once with `--seed`
   so the new board's old roles are marked seen and only roles under 72 hours are reported. Board formats:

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
   Breezy (`<b>.breezy.hr/json`) and Rippling (`ats.rippling.com/api/v2/board/<b>/jobs`) are not in the
   watch tower: no relevant employer used them on 2026-11-05.
4. **No feed** (HiBob answered 401, JazzHR redirected, employers' own pages): read the careers page in
   the browser at normal pace.
5. **One posting's full text and form questions, for assess** (proven 2026-11-05 on 19 roles, no browser):
   - Greenhouse: `boards-api.greenhouse.io/v1/boards/<b>/jobs/<id>?questions=true` (`content` is
     HTML-escaped HTML; `questions` lists the form, sponsorship questions included).
   - Ashby: the board feed with `?includeCompensation=true` gives `descriptionPlain` and pay; the form comes
     from the public GraphQL `ApiJobPosting` (as in `watch.mjs`), which shows knock-outs such as Sierra's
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

`sources.json` `filters`, applied by `matcher` in `feeds.mjs`:
- Title: `title_include` and not `title_exclude`.
- Location: split on `/` and `;`; one part must name a UK place (`location_include`) or be remote
  (`remote`) without naming another country or US state (`remote_not_uk`). `|` is not a split:
  Grafana writes "Central US | Remote".
- `campaign/test/feeds.test.mjs` checks the real filters against titles and locations seen in the feeds.
  Add the case to the test when a wrong role reaches the inbox, then fix the filter.

## Pitfalls

- **Write regex in JSON with a double backslash** (`"\\bAI\\b"`). From 2026-11-02 to 2026-11-05 the title
  filters held `"\bAI\b"`, which JSON reads as a backspace character: "AI Engineer" never matched and
  "Sr." and "Lead" were never dropped. 12 roles were hidden, Juro and Isembard among them. The test now
  refuses control characters.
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

- Public feeds only. 12 boards at a time, once per run; do not loop it.

## Verification

- `node --test campaign/test/feeds.test.mjs` passes.
- The run line: `<checked>/<total> boards checked, <n> new matching roles` with no unexpected unreachable.

## Eploy (added 2026-11-20)

OCS Group's careers site (jobs.ocs.com) has no feed. `ATS.eploy("jobs.ocs.com", { known })` reads the results page
(12 cards, newest first) and pages by ASP.NET postback with the page's hidden fields and session cookie, 1.5 s apart,
stopping at the first page whose roles are all in `seen.json`. The first read is every page (about 113). A source can
carry its own `filters` in `sources.json` (merged over the shared ones): OCS takes cleaning and kitchen porter titles in
London, `min_hours` 20 and `drop_driving_licence`. Run one source alone with `--only <slug>`. Inbox lines show hours a
week and pay.
