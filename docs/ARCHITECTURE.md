# Architecture

HaxJobs is a DSH application. DeepSeek Harness (DSH) provides the agent runtime, sessions, models, tools, transport and
profile bundles. HaxJobs provides the domain engine, interface, browser helper, skills, data model, evaluation and
safety rules.

## Code layout

| Path | Role |
|---|---|
| `hj/` | Domain engine: CLI and MCP tools, applicant model, profiles and gates, assess, case, draft, pack, mail, watch, state, data audit. |
| `harness/` | DSH bundles and the app: the HaxJobs bundle, the Hax lead bundle, the interface shell, the browser extension and its native helper. |
| `campaign/bin/` | Product tooling that operates on a person's campaign folder: watch, lint, sources, discovery, skills sync. Code, not campaign data. |
| `lab/` | Synthetic fixtures, recorded public pages and test helpers. |
| `skills/` | Shipped Hax skills, installed into the app home's `.agents/skills`, where Hax loads them. |
| `.agents/skills/` | Developer and build skills, never shipped to Hax; `.claude/skills/` is a synced copy. |
| `scripts/` | Developer install, doctor, boundary scan and public test runner. |
| `docs/` | Product story, architecture and roadmap. |

## The data boundary

One person's world lives in a person folder, by default under `~/.haxjobs/people/<id>`, separate from the code checkout:

- `hax.person.json`: the manifest naming every file of the person's pack;
- the applicant model (`model/` source and built JSON), answer bank and rules;
- applications and their prepared material;
- the append-only timeline and canonical state;
- mail, documents, contacts, watch state and playbooks.

Secrets and mail credentials live in the app home outside the person folder. The public repository carries no real
person's search: no campaign data, mail, CVs, documents, run logs or secrets. Tests and fixtures use synthetic examples
and recorded public job-site pages; a developer can run the app against their own private folder without copying it
into the repo.

The campaign folder is not a database shared by all users. It is one person's durable record, inspectable and
exportable, with an audit trail. The state layer rebuilds projections from the timeline, model and files; checks detect
drift.

## Agent and tool model

- Hax is the lead agent: strategy, brief, owner decisions and reporting.
- Track agents each cover one active track.
- Runs are bounded sessions for watch, check, preparation, follow-up or outreach.
- `hj` exposes the domain operations to agents through a CLI and an MCP server. The same engine serves the app and headless
  work.
- A site adapter or playbook describes how a site is navigated; the HaxJobs browser extension and helper perform browser
  actions. Signed-in, high-sensitivity sites run in human mode at the site's pace.

## Safety boundary

Safety is enforced in code, not only in prompts:

- **Owner approvals.** Submit, declarations, credential reveal and mail approvals require an approval grant issued from
  the owner's own action, bound to the action, role, site, payload and expiry, and single-use.
- **Prepare before click.** The submit path verifies the staged pack, evidence, naming and site policy before clicking.
  A click never records `submitted: false`; a recording failure returns an explicit pending state and is retried
  idempotently.
- **Fail closed.** Missing or foreign settings, workspaces, policy or permissions fail closed; the agent's workspace is
  restricted to one person folder or an empty setup folder, never the whole app home.
- **Mail is data.** Messages are parsed, not followed. The product never marks read, spams or deletes.
- **Secrets stay out.** No secret is committed, logged or returned to the model; legacy secret locations are refused or
  warned and migrated.
- **Append-only timeline.** Corrections are new events; readers use one effective view; protected fields cannot be
  overridden by callers.
- **Guard.** The app's parts are listed in `harness/dsh/surfaces.json`. While a safety part is missing, `hj-guard`
  limits Hax to reading, talking, planning and retrying the part; the app does not open without the guard. A newly
  chosen version falls back to the one before if a core or safety part fails to start.

## Packaging status

HaxJobs is currently a source-linked DSH profile, not a packaged installer. The public repository carries no
hard-coded checkout paths: bundle patch rows resolve local packages, plugins by relative path, and the MCP server,
browser helper, skill folder and workspaces from environment variables. `scripts/install-profile.mjs` writes a
profile that links this checkout, and `scripts/doctor.mjs` checks a developer install. A signed installer, supported
DSH versions, a standalone desktop shell and automatic updates are still ahead. See [INSTALL.md](INSTALL.md) and
[ROADMAP.md](ROADMAP.md).

The app runs on the DSH version pinned in `harness/dsh/proven-dsh.json`. `harness/dsh/bin/dsh-app.mjs` can keep a locked
copy of that DSH in HaxJobs' own home, so an update of the desktop app cannot change the app. `harness/dsh/bin/release.mjs`
keeps numbered, locked app versions with a way back. Both are developer tools in this repository today.
