# Site skills: formal structure, modes and sign-in metadata (Plan 038)

Every site a HaxJobs agent works on has one shared registry record (`hj/data/sites/registry.json`) and one or more
`site-*` skills in `skills/` (shipped for Hax; the app installs them into the app home). The registry is the machine
source; the skill is the judgement around it. They
must agree. `hj/sites/test/guidance.test.mjs` enforces the fields and contradictions below.

## 1. Frontmatter metadata (required on every platform-specific skill)

```yaml
---
name: site-<platform>-<action>
description: ...
adapter: hj/sites/<platform>.mjs   # apply skills that site_fill runs through an adapter
platform: <registry platform>      # e.g. smartrecruiters, eploy, workable, linkedin
bot_sensitivity: low | medium | high
mode: fast | medium | human        # derived: low->fast, medium->medium, high->human
sign_in: none | google | account
---
```

`site-ats-watch`, `site-classify` and watch-only helpers cover many platforms and carry no `platform` metadata.
The skill's `bot_sensitivity`, `mode` and `sign_in` must equal its registry site's values; the skill must be listed
under that site's `skills`. A new site is classified with `site-classify`, recorded with `hj site set` (including
`bot_sensitivity` and `sign_in`), and its skill written with these fields before it is used.

## 2. What the metadata triggers (mechanical, not agent memory)

| bot_sensitivity | mode | What the browser does | What the agent may do |
|---|---|---|---|
| `low` | `fast` | No artificial pacing; full speed | `fill_form`, `batch`, scripts, fast typing, uploads, submit once for a role the owner named after clean read-back |
| `medium` | `medium` | Browser paces page-changing actions (plain sleep 450-1350 ms) | Same scripts, fills, batch and uploads as fast; one step at a time; stop on checks; submit once for a named role after read-back |
| `high` | `human` | Human mode activates automatically: pace block, caps, breaks, owner presses, no upload/script/batch/fast typing, checks stop the site for the day | Read at the site's pace; the owner signs in and presses Send/Submit, except LinkedIn connection notes and messages allowed by person rule 20 within the network caps (owner-watched or paused while Plan 041's browser safety fixes are in progress); no workaround for checks |

- Opening, navigating or selecting a page returns a `Site:` line with `platform`, `bot sensitivity`, `mode`, `sign-in`
  and the action's `skill` name (`new_page`, `navigate_page`, `select_page`). `hj site find` prints the same fields.
  The agent loads that skill from the page load onward, not from memory.
- `site_fill` fills selectable fields through `select_option` (native selects, searchable/ARIA comboboxes, lazy or portaled option lists, with label verification and read-back); a plain type-in box still takes the typed answer. High-sensitivity sites leave option choice to click/type at the site's pace (`select_option` is refused in human mode).
- `site_fill` reads the same registry record. On a registration/sign-in page: `google` clicks the Google control
  (rule 18) or stops for the owner; `account` stops with `stopped: "sign_in"` for the owner; `none` means a form should
  open directly. A sign-in-looking page with a non-`none` sign-in stops with `sign_in`; an unknown page with `none` is
  `unknown_page`. The site's action skill says what to expect next.

### sign_in values

| sign_in | Meaning | Triggered behaviour |
|---|---|---|
| `none` | No account; the form opens directly | `site_fill` proceeds; if a registration page appears, stop `unknown_page` and tell the owner |
| `google` | Google sign-in/registration is offered | `site_fill` clicks the Google control (rule 18); never types a password; if no Google control, stops for the owner |
| `account` | The site needs the owner's account; on high sites the owner is already signed in | `site_fill` stops `sign_in`; the owner signs in in their Chrome, then calls `site_fill` again; never type a password |

## 3. Required content

Apply skills (with `adapter`) carry, in order:

1. `## How this site is worked` — one paragraph: mode, sign-in, submit rule, pay rule.
2. `## When the adapter stops` — each stop (`question`, `sign_in`, `declaration`, `mismatch`, `upload`, `submit`,
   `unknown_page`, `no_page`, site-specific stops) and what Hax does next.
3. `## What this site never allows`
4. `## What a strange page means`

Human/browse/profile skills carry `## How this site is worked`, `## When the run stops` (or adapter equivalent),
`## What this site never allows`, `## What a strange page means`. Skills are at most **2,900 characters**, declare
no `proven:` history in the skill itself, and use British English, first person, no em dashes, no emoji. Site
behaviour is proved by the tests and recorded pages in the public repository.

## 4. Resolved contradictions (the rules the content must keep)

- **Submit:** high/human mode with `pace.owner_presses` is the owner's press. On low/medium sites the owner names the
  role for sending; after a host-issued submit grant, a clean read-back and any host-approved declaration the agent
  clicks Submit once. Never submit an unnamed role or self-approve. The old blanket "Submit is the person's press;
  never click it" line was wrong for owner-named runs and is removed from low/medium skills. Connection notes and messages may go without asking only where the person's rules and the `Send connection notes`
  permission row allow, within their caps; public posts, comments and applications are never covered by it.
- **Pay:** an optional free-text salary field uses `preference/pay.on_forms` (for example `Open to discussion`); a
  required number with no band asks the owner. Never invent a number. (The old "a salary with no band is the person's"
  rule applied to mandatory numbers, not optional text boxes.)
- **Declarations:** a named low/medium application may tick the site's own truth/accuracy/privacy declaration after a
  host-issued declaration approval and clean read-back (person rules 19 and the Plan 041 approval boundary). Credit/fraud,
  eligibility/licence, contract/fee and binding consent (for example
  a site's unlisted-references consent) stop for the owner; never reuse a prior yes on another employer. Human mode
  keeps the owner in control of every press.
- **Easy Apply:** LinkedIn and Indeed Easy Apply are human-mode flows. A SmartRecruiters one-click page whose heading
  happens to say "Easy apply" is an ordinary low-sensitivity ATS form; do not confuse the two.
- **Eploy / Google:** Eploy offers Google registration (rule 18); the fallback is the owner's account. Pages vary by
  employer (one had four: Your Application, EDI, Qualifications, Submit); the CV upload may fall back to a profile
  CV listed on the page, and the selected file is recorded. The form's own truth declaration is rule 19.
- **Mode content:** low pages say fast/scripts/batch; medium pages say paced one-step-at-a-time; high pages say human
  mode automatic/no scripts or uploads/owner presses. No skill may describe a different mode from its metadata.

## 5. Declarations and untrusted page content (Plan 038 S6)

- `boxes()` separates checkbox declarations into `auto` (factual confirmations the pack holds: right to work,
  eligible to work, minimum age), `review` (privacy, terms, conditions, consent, truth/accuracy, declaration) and
  `person` (credit/fraud, licence/scheme eligibility, contract, fee, guarantee). `tick` remains auto + review for the
  legacy auto path.
- With `review_declarations: true`, `site_fill` fills the form and ticks only `auto` boxes, then stops with
  `stopped: "declaration_review"` and the exact declaration labels. No token or model flag can tick them; the review
  boxes stay unticked until the host owner grant flow authorises the exact labels. A missing,
  wrong or stale token stops at review again. Person boxes always stop. The fill record carries
  `declarations: {staged, auto, review, approved: false, approved_at: null}` as provenance.
- Browser tool results are fenced at the stdio/MCP boundary by `harness/browser/lib/fence.mjs`: a fresh nonce per result,
  an explicit data-not-instructions header, neutralised fence markers and nonce in the body, and redaction of
  credential-shaped secrets. Internal callers (site_fill's control bridge, adapters, tests) keep raw results. The fence
  grants no permissions: uploads stay in allowed roots, only today's tab group is touched, and human mode still refuses
  scripts/uploads/`select_option` on high-sensitivity sites.
