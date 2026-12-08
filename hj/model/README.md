# The applicant model

Everything an agent needs to know about the person to look for work as them: who they are, what they have done,
what they can show for it, what they will and will not accept, and what they think. Every agent job (fit, drafting,
CVs, forms, decisions, checking, taking in new facts) reads it; none needs anything else about the person.
Designed from how it is used (Plan 010, `deliverables/010-person-data-cleanup/design.md`, accepted 2026-11-15).

Three rules:

1. **Typed objects with fixed fields.** A new fact goes into a field that already exists. If no field fits, the
   schema changes on purpose (`hj/model/schema/types.mjs`), for every person.
2. **Every id says what it is.** `experience/vigilis`, `achievement/weaver-evaluation`, `skill/fastapi`. No numbers.
3. **Every value carries where it came from, how sure it is, and where it may go.**

## The files

Since Plan 021 the code is with the code and the person's data is in their folder (`~/.haxjobs/people/<id>/model/`).

| Path | Holds |
|---|---|
| `hj/model/schema/types.mjs` | the types, their fields, which fields are form-only and which are private |
| `hj/model/schema/themes.json` | the kinds of work a posting asks for, built from 205 real requirements |
| `hj/model/schema/technologies.json` | technology names lint looks for in a cited sentence |
| `hj/model/lib/objects.mjs`, `lib/bank.mjs`, `lib/cites.mjs`, `lib/cited.mjs` | the checks and readers every tool uses |
| `hj/model/build.mjs` | checks everything and writes the built file; run it as `hj model build [--check] [--force] [--usable]` |
| `<type>/<slug>.json` | one object each (types below), in the person's `model/` |
| `model/model.json` | the header: model id, person, `revision`, `as_of` |
| `model/CHANGES.jsonl` | one line per change: revision, date, action, paths, source, why |
| `model/renames.json` | the old ids, kept for good: `claims` (`v04` to `vigilis.04`), `claims_to_paths` (`vigilis.04` to its paths), `bank` (`f01` to `form.pay.01`), `bank_to_questions` (`form.pay.01` to `question/salary-expectations`). The oldest ids take two steps; lint and `hj bank seen` follow both |

The built file (named by `hax.person.json`, `paths.applicant_model`) is generated: never edit it by hand.

## The types

| Type | Id | Fields (*form*: form-only by default) |
|---|---|---|
| `person/identity` | fixed | full_name, given_name, family_name, preferred_name, middle_name *form*, legal_name *form*, prefix *form*, pronouns *form*, nationality *form*, date_of_birth *form*, age *form* |
| `person/contact` | fixed | email, city, country, links {linkedin, github, website}, phone {number, country_code, type} *form*, postal_address {line1, line2, city, postcode, country} *form* |
| `person/right-to-work` | fixed | public_wording, valid_until, sponsorship_now, sponsorship_later, route *form*, granted_on *form*, uk_residence *form*, uk_resident_since *form* |
| `person/availability` | fixed | employment_status {current_employer, form_answer, since}, notice, earliest_start, planned_absences, interview_times |
| `person/equality` | fixed | gender, ethnic_origin, disability, religion, sexual_orientation (all *form*; null where the owner answers) |
| `person/background` | fixed | dbs, languages, commitments_to_other_employers, declarations *form*, further_qualifications *form* |
| `preference/<topic>` | pay, location, contract, equality-answers | pay {currency *form*, floor *form*, target_min *form*, target_max *form*, on_forms, basis *form*}; location {home, places, commute_ok, office_days_ok, geographic_flexibility, training_locations}; contract {type, on_forms *form*, tie_ins}; equality-answers {set: per question, only what the owner set} |
| `experience/<employer>` | `experience/vigilis` | employer, nameable, aliases, title, start, end (`present` for a current job), location, arrangement *form*, employment_type, summary |
| `education/<institution>` | `education/middlesex` | institution, qualification, subject, grade *form*, start, end, status, location, on_forms *form*, covered |
| `project/<name>` | `project/weaver` | name, nameable, purpose, outcome_line, links {repository, demo, package, docs}, state, start, end, aliases, related |
| `achievement/<of>-<what>` | `achievement/weaver-evaluation` | of (an experience or project), title, summary, outcome, details [{key, text, skills, themes, numbers, used_by, in_production, measured}] |
| `skill/<name>` | `skill/fastapi` | name, kind (language, framework, library, database, platform, tool, practice, domain), aliases, themes, since, summary |
| `view/<topic>` | `view/ai-errors` | topic, words (the person's own), said_on |
| `gap/<topic>` | `gap/tracing` | what, kind (capability_to_develop, information_missing, presentation_gap, role_mismatch), themes, seen_in (app ids) |
| `source/<what>-<date>` | `source/owner-2026-11-07-commute` | kind (owner_said, document, repository, form, agent_check), date, where, summary |

An **achievement** is one piece of work the person can point to; its **details** are the separate true things about
it, each small enough to include or leave out on its own. A detail names its skills and themes, the numbers its text
states, and the three things a hiring reader looks for first: `used_by` (business, staff, public, clients,
the_person, nobody_yet), `in_production`, `measured` (metric, baseline, result). That is how positioning works (person rules
12): fit maps a posting's requirements to themes, `hj model find` returns the details, and the draft picks the ones
the recruiter cares about. OCR stays out of an applied AI CV because nothing in that posting asks for
`document-processing`.

## Paths

A citation, a bank answer and a lint message all name a **path**:

- an object: `experience/vigilis`
- a field, with dots for nested keys: `person/contact.email`, `person/contact.phone.country_code`
- a detail of an achievement: `achievement/vigilis-operations-system#embedded-agent`

Ids are lower case words joined by hyphens, taken from the thing's own name, and never change; a renamed thing keeps
its id and lists the old name in `aliases`.

## Meta: where a value came from and where it may go

```json
"meta": {
  "default": { "source": "source/owner-2026-11-06-makers", "status": "user_reported", "usage": "usable" },
  "details.what-to-digitise": { "source": "source/owner-2026-11-15-vigilis-details", "usage": "confirm_first" },
  "details.expiry": { "status": "derived", "usage": "qualify_if_used", "basis": ["achievement/vigilis-operations-system#before", "...#whole-system"] }
}
```

- `default` covers every value; a field (or `details.<key>`) overrides any part of it. A *form* field is
  `form_only` unless its meta says otherwise, and an object's `default` can make the rest form-only too
  (`person/right-to-work` does; only `public_wording` is usable). `hj model get <path>` shows the usage in force.
- Usage says where a value may go, not whether it is relevant. The OCR detail is usable, and still stays out of an
  applied AI CV: choosing by relevance is the draft's job (person rules 12).
- `status`: `user_reported` (the owner said it), `document_reported` (a CV, README or document says it),
  `derived` (an inference the owner approved; `basis` lists the paths it rests on), `unresolved` (not to be used),
  `unknown` (the value is null: nobody knows it yet; never guessed).
- `usage`: `usable`, `qualify_if_used` (with the qualifier in `usage_note`), `form_only` (a form field that asks;
  never prose), `confirm_first` (the owner confirms before it goes out), `history_only` (never goes out).

## Corrections and history

A correction replaces the value and moves the old one into the object's `history`
(`{on, field, was, now, source, why}`), so the current value is the value and the past is beside it. There is no
superseded status and no second fact for the same thing.

## What goes where

| Place | Holds | The test |
|---|---|---|
| The model (`model/`) | every fact about the person, with its source and reach | Would it still be true if no form ever asked? |
| The answer bank | how forms ask a question and where its answer lives (`answer_from`, a path), how to give it (`render`), who may answer (autonomy), where it was seen. No value of the person's | Is it about the question or the form, not the person? |
| Person rules (`campaign/person-rules.md`) | how the agent behaves for this person | Is it a permission or a way of working? |
| Positioning (`campaign/positioning/positioning.json`) | how the campaign sells the person: the core line, what is not automatic, and the old track list as history | Is it chosen per campaign? |
| Employment profiles (`campaign/profiles.json`, Plan 013.5) | the kinds of work the person goes for, the titles each covers, the evidence and CV it leads with, the hands-on gates | Is it a way of grouping jobs, or a gate the person set? |
| A role's folder | a choice made for one application (the salary figure picked for one form) | Does it apply to one role only? |

A bank answer never holds a value: `build.mjs` refuses a bank, or a skill in `.agents/skills/`, that holds one of
the person's private values (phone, address, legal name, nationality, ethnic origin, residence).

## The owner said ... : where it goes

| The owner says | Object and field |
|---|---|
| "my phone is ...", "my address is ..." | `person/contact.phone`, `person/contact.postal_address` |
| "my middle name is ...", "I'm Nigerian", "I'm 20" | `person/identity.middle_name` / `nationality` / `age` |
| "I have full right to work until ...", "I'll need sponsorship from ..." | `person/right-to-work` |
| "I can start immediately", "I have no current employer", "I'm away in March" | `person/availability` |
| "my gender is ...", "answer Prefer not to say first" | `person/equality.<field>`, and the rule in `preference/equality-answers.set` |
| "lower my floor to ...", "write Open to discussion" | `preference/pay.floor`, `preference/pay.on_forms` |
| "I can commute to Reading 3 days a week" | `preference/location.commute_ok` |
| "I prefer permanent", "I accepted a 24-month tie-in" | `preference/contract.type`, `preference/contract.tie_ins` |
| "I worked at X as Y from ... to ..." | a new `experience/<employer>` |
| "at Vigilis I decided what to digitise by what raised net sales" | a new detail on `achievement/vigilis-operations-system` |
| "I built X", "it has a public repo" | `project/<name>` and an `achievement/<name>-<what>` with details |
| "I use Claude Code and Codex together", "the harness matters more than the model" | `view/<topic>.words`, in their own words |
| "I don't have Kubernetes" (found in fit) | `gap/kubernetes`, the role added to `seen_in` |
| "I've moved to Manchester" | `person/contact.city`, `person/contact.postal_address` (unknown until given), `preference/location.home`; ask about `places` and `commute_ok` |
| "that's wrong, it's Black / African" | set the field; the old value into `history`; a `corrected` line in `CHANGES.jsonl` |

Each new statement also gets a `source/owner-<date>-<topic>` object with the owner's words.

## Edit a fact

1. Change or add the object(s); a correction moves the old value into `history`. Add a `source/` if new.
2. Raise `revision` (and `as_of`) in `model.json`.
3. Add one line to `CHANGES.jsonl` with the same revision, the paths, the source and why. The action:
   `added` (a new object, field or detail), `corrected` (a current value or its source changed, whether it was wrong
   or the world moved on, such as a new city; say which in `why`), `moved_to_history` (a value no longer current
   and not replaced), `usage_changed` (only where it may go), `schema_changed` (a type or field).
4. `hj model build`. For a `corrected` line it lists every draft and fill record that cites the path now,
   marking those already sent (`hj model cited-by <path>` does the same at any time). It finds citations, not
   values: an application sent before the value had a path (RELX, 2026-11-06, with the old ethnic origin) is named
   in the object's `history`, not by cited-by.

`build.mjs` refuses: a field the type does not have, a wrong kind, an id or file out of place, a reference to
nothing, a meta outside the fixed values, a derived value without basis, a null without `unknown`, a detail whose
skills or themes do not exist or whose text states a number it does not list, a change log out of step with
`model.json`, an answer bank that breaks its rules, a skill that holds a private value, and a built file edited by
hand. `--check` verifies without writing; `--usable` prints only the values outgoing text may use.

## Reading it

- `hj model usable` (MCP `model_usable`): every value that may go out, with its path and usage.
- `hj model get <path>` (MCP `model_get`): one object, field or detail with its meta.
- `hj model find --theme <theme> --skill <skill>` (MCP `model_find`): the details that match, strongest first.
- `hj model cited-by <path>`: files that cite it.
- `hj answer "<question>"`: the bank entry, and the value from the model.

## Lint

Lint (`campaign/bin/lint.mjs`) checks every `<!-- claims: path ... -->`: the path exists, may go out, and is not
form-only in prose (a role's `answers.md` holds form answers, where form-only values are allowed); every number is
in a usable value; and every technology the sentence names is a skill of a path it cites, so a CV cannot list a
technology no detail backs. An old claim id is refused with the path it became. Lint does not check what a
sentence says was done ("deployed it", "led the team"): that the cited detail says the same is the writer's check.
