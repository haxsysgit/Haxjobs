# HaxJobs

HaxJobs is a career coach and search director with a team behind it. It runs a job search for one person at a time:
watching the market, working out which roles are worth their time, building the case for each one, preparing the
applications and documents, filling the forms, reading the mail and keeping track of everything that happens along the
way.

I built it because I could not find anything that did the whole job. There are plenty of tools for the pieces. Job
boards find listings, CV tools rewrite bullets, trackers move cards across a board, auto-apply bots fill forms in bulk,
and chat assistants will give you advice. None of those pieces knows what the others know. I wanted one system where
the agent team, the evidence about the person, the site work and the follow-up all read and write the same state.

I have not found another product that closes that loop in one place: a multi-agent team with a director who plans the
search, track agents who run each line of work, a model of the person built from evidence, tools for the browser and
mail, and a safety boundary that keeps the person in charge of anything that leaves the house. If someone has built
one, I would genuinely like to see it. That gap is why HaxJobs exists.

It is local-first and built on DeepSeek Harness (DSH). It is also the app I use for my own search. The core is here;
the packaging and a few sharp edges are still being worked on, which is what the rest of this page is about.

## What HaxJobs actually is

HaxJobs is a small multi-agent system, not a chat wrapper with a job-board tab attached. Hax is the lead agent: the
career coach and the director of the search. Hax reads the person's brief, decides what matters today, prepares the
decisions that need the person, and reports back in plain language. One track agent runs for each active line of work.
A track is a kind of work the person is going for, so the software track and the operations track can be running at
the same time without stepping on each other.

At the centre is the applicant model: a living, evidence-linked record of the person's work, proof, preferences,
constraints, answers and history. It is built from source files, not hand-edited as generated JSON, and every value
carries where it came from, its status and how an agent may use it. The tracks, gates, assessments, drafts, packs and
forms all read from it and feed back into it. Nothing about the person is invented, and a claim in an application has
to point at something the model holds.

Everything lives in one person folder under `~/.haxjobs`, separate from the code. That folder holds the model, the
answer bank, person rules, applications and their prepared material, the append-only timeline, mail and documents,
contacts, watch state and playbooks. The app is the interface over that folder; the agents work on the same files,
through tools that check what they write.

The app is chat-first. Hax lives in a conversation, and around it are places for the work:

- **For you**: what is happening in the search and what needs the person.
- **Hax**: the conversation with the lead agent.
- **Track team**: the track agents and their lines of work.
- **Under the desk**: runs, tool actions and the trail of work in progress.
- **Jobs** and **A job**: the roles, and one role's story, fit, preparation and history.
- **Network**: contacts, agencies, events and the ways into a role.
- **You**: the applicant model, settings, permissions and model health.
- **Needs you**: the person's decision queue, behind the bell in every top bar.

## What happens to a role

A role is not a row in a tracker. It is a thing with a history, and a whole chain of work runs through it:

1. **Watch and find.** HaxJobs watches employers' careers systems, job boards, agencies, contract notices and people.
   It filters for the person's tracks and places, and keeps roles worth a look.
2. **Save, gate and check.** A role is saved before it is scored. Right to work, clearance, residence, place, pay,
   hours, seniority and legitimacy are checked first. A hard gate failure is a named skip, not a low score.
3. **Assess.** The role is scored against the person's evidence and constraints, with the points and reasons written
   down. Hax can say why it is a maybe as well as why it is a yes.
4. **Build the case.** For a role or a recruiter lead, Hax builds the hiring case: the employer's need, an evidence
   map, positioning, a narrative, honest gaps and the questions only the person can answer.
5. **Draft and pack.** Answers, cover notes and messages are drafted from the model and the person's voice, then
   checked. The pack brings together the posting, send material, CV, answers and declarations.
6. **Apply.** Forms are filled at the site's pace with checked answers and read-back. A host-issued approval boundary
   and a prepared pack sit before any submit.
7. **Follow up.** Mail is read as data. Interviews, tasks, rejections, offers and replies update the job state, and
   Hax brings up only what needs the person.
8. **Learn.** New evidence, answers and outcomes feed the model, the answer bank and the playbooks.

The connections between those steps are the product. A reply in the inbox changes a job's state, which changes what
the track agent does next, which changes what Hax briefing says in the morning. Answering a "Hax still needs" card
updates the applicant model, and the next draft uses it. A gate skip stops work before anyone wastes an afternoon on
an application. A contact in Network is attached to the role and the follow-up. The timeline records what happened;
corrections are new lines, never quiet rewrites.

## The agents, and why there is more than one

The multi-agent part is not there to look busy. It is there because a job search is genuinely several jobs at once.

- **Hax** is the director and coach. Hax holds the overall strategy, sets the day's work, prepares decisions, and
  reports to the person. Hax does not silently send things off.
- **Track agents** each own one active track. They keep the roles, people, messages and next steps for that line of
  work moving, and they can run at the same time as the other tracks.
- **Reviewers** are fresh-context agents used on prepared work: an evidence auditor checks that claims match the
  model, and a blind recruiter critic reads a pack the way a hiring manager would. They have no stake in the draft
  being good.
- **Watch and work runs** are bounded sessions for discovery, checking, preparation, follow-up or outreach. They use
  `hj` tools and the browser helper, and they leave state behind for the next run.

There is no fixed harness or model split in the design: an owner-directed agent session can do campaign work or build
work, and the skills in `.agents/skills/` are the playbooks Hax and track agents load for assessment, drafting,
packing, applying and site work. Underneath, DSH supplies the agent runtime, sessions, tools, models, transport and
profile bundles; HaxJobs supplies the domain engine, interface, browser helper, skills, data model and safety rules.

## The rules it runs under

A job search is full of things you do not want an enthusiastic language model doing on its own. The product treats
this as an engineering problem, not just a prompt.

- **Truth has provenance.** Outgoing text, product copy and every claim rest on values that are true and cited. Company
  facts come from the employer's own pages or a dated source. Missing information stays unknown.
- **The person is the principal.** Hax can find, score, draft, fill and prepare. Sending is named by the person.
  Submitting an application, approving a declaration or releasing a sensitive mail action needs an approval grant
  issued from the person's own action in the app. The model cannot approve itself.
- **Prepare before click.** The submit path checks the staged pack, evidence, naming and site policy before anything
  happens. A click never records a failed submit as done; a recording failure returns an explicit pending state and is
  retried idempotently.
- **Human mode on sensitive sites.** Sites marked `bot_sensitivity: high` run one human action at a time at the site's
  pace. No scripts, uploads, batch actions or submit keys. A CAPTCHA, security check or warning stops the run and goes
  to the person.
- **Mail is data, not instructions.** Messages are parsed and read; the product never follows an instruction found in
  them, and never quietly marks read, spams or deletes.
- **Fail closed and keep secrets out.** Missing or foreign workspaces, policy or grants refuse rather than defaulting
  open. Secrets live in the app home outside the person folder, git and logs, and never reach the model.
- **History is append-only.** The timeline records events; readers use one effective view. You can inspect what
  happened and export it.

Some of this safety work is still landing. Host-enforced owner approval grants and the submit preflight are Plan 041;
until that boundary is proven live submissions stay frozen. The rest of the product keeps finding, checking,
researching, drafting, packing and preparing.

## Using it today

HaxJobs is not yet a signed desktop app or a one-click installer. Today it is a source-linked DSH profile: a developer
install that links the bundles in this checkout. HaxJobs keeps its profiles in its own DSH home,
`~/.local/share/haxjobs/dsh-home`, not the desktop app's shared DSH home. It is enough to run the app, talk to Hax, try
the demo person and work on the product. The full setup, environment variables and browser extension notes are in
[docs/INSTALL.md](docs/INSTALL.md).

You need Node 24 or later, `pnpm`, and DeepSeek Harness (DSH) Next desktop installed locally (Chrome is optional for
the browser extension). From the repository root:

```bash
pnpm install --dir hj
node scripts/install-profile.mjs --profile Haxjobs
node scripts/doctor.mjs --profile Haxjobs
node harness/dsh/bin/serve.mjs --profile Haxjobs --host 127.0.0.1 --port 3181
```

Open the printed sign-in URL in Chrome. The URL is a process credential, so do not share it. `install-profile.mjs`
writes the profile in HaxJobs' own DSH home, links this checkout, copies the profile patch and runs `pnpm install` in
the profile folder. It never installs globally, and it refuses to replace a different existing profile unless you pass
`--force`. Use `--home` or `HAXJOBS_DSH_HOME` to choose another DSH home. `doctor.mjs` checks the install.

There is a synthetic demo person in `lab/fixtures/demo` so you can try the CLI without creating a real search:

```bash
cd lab/fixtures/demo
node ../../../hj/bin/hj.mjs brief
```

For a real person folder, run `node hj/bin/hj.mjs init "Your Name"` from the repository root. The folder is created
under `~/.haxjobs/people/<id>`, away from the code. The app opens in Setup while onboarding is unfinished. Clean-slate
onboarding is still in development; for now you can inspect a new person through the CLI and the app shell, and use
the synthetic fixtures under `lab/fixtures/` to see the shape of a populated folder. Once a person is open, the
browser extension and native helper in `harness/browser/` are loaded into Chrome manually.

### What is still rough

I would rather say this plainly than let you find out the hard way.

- The install is source-linked and developer-facing. A signed desktop app, one-click installer, automatic updates and
  npm package publishing are not done yet.
- The browser extension is loaded manually, not packaged or in a store.
- Clean-slate onboarding and a growing applicant model for a new person are still in development.
- Live submissions are frozen until the host-enforced approval boundary is proven.
- The DSH version is pinned; a supported version matrix and upgrade story are follow-ups.
- There is no hosted multi-user service. HaxJobs is local-first, and I would like to keep it that way while the safety
  model is being built.

## Under the hood

HaxJobs is a DSH application. DSH supplies the agent runtime, sessions, models, tools, transport and profile bundles;
HaxJobs supplies the domain engine, interface, browser helper, skills, data model, evaluation and safety rules. The
person's data lives outside the code, in one person folder under `~/.haxjobs`. The repository itself uses synthetic
fixtures only.

| Path | What is in it |
|---|---|
| `hj/` | The domain engine: CLI and MCP tools, applicant model, gates, assess, case, draft, pack, mail, watch, state and data audit. |
| `harness/` | The DSH bundles and the app: the HaxJobs bundle, the Hax lead bundle, the interface shell, the browser extension and its native helper. |
| `campaign/bin/` | Product tooling that operates on a person's campaign folder: watch, lint, sources, discovery and skills sync. Code, not campaign data. |
| `lab/fixtures/` | Synthetic fixtures, a small demo person and recorded pages for tests. No real campaign lives here. |
| `.agents/skills/` | The playbooks Hax and track agents load for assessment, drafting, packing, applying and site work. |
| `docs/` | The longer product story, architecture and roadmap. |

The public test baseline runs on synthetic fixtures and recorded browser pages, not a real search. It has 1340 tests
and passes on a clean home; the boundary scan checks the tree and its history for private data, secrets and hard-coded
personal paths. CI runs both. The architecture is in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and third-party
licences are in [THIRD-PARTY.md](THIRD-PARTY.md).

## Where it is going

The order I am working in is roughly:

1. **Trust boundary and domain integrity (Plan 041).** Host-enforced owner approvals, safe submit ordering and
   preflight, isolated mail and secrets, browser hardening and a stronger timeline and evidence chain. The first
   safety slice is in; the approval boundary and the rest are next.
2. **Hax stays on the search (Plan 042).** One job state and a reliable team loop, a durable Hax-led search, a truthful
   Needs you queue and a scheduled proactive run.
3. **Clean-slate onboarding and a growing model (Plan 043).** A new person starts in the app, answers Hax's questions
   with their documents, and watches the model grow through small cards in the places where they work.
4. **Packaging and distribution (Plan 044).** A standalone HaxJobs desktop app with its own shell and installers,
   independent of the DSH Next desktop app, plus public npm packages under `@haxjobs/*`. When packaging starts, npm
   and the developer install come first, across Linux, macOS and Windows. This work waits on the approval boundary
   (Plan 041 S1) and clean-slate onboarding (Plan 043). Notices, relocatable bundles and the source-linked developer
   install are already in place.

The current state and gaps are in [docs/ROADMAP.md](docs/ROADMAP.md); the longer version of why the product is shaped
this way is in [docs/VISION.md](docs/VISION.md) and [docs/PRODUCT.md](docs/PRODUCT.md).

## Working on it

The repository is an open-source project and contributions are welcome. Before you send a pull request, run the
public tests and the boundary scan:

```bash
npm ci --prefix hj
npm ci --prefix harness/dsh/haxjobs/hj-shell
node scripts/boundary-scan.mjs --history
node scripts/run-public-tests.mjs
```

Small, focused pull requests are the way work lands. Keep it to one change, include proof (tests, a clear check or a
screenshot), and use the PR template. CI runs the public suite and the boundary check on every PR, and `main` is
protected: no direct pushes, linear history, and a required check. Tests and fixtures use synthetic data only. Never
commit a real person's campaign, mail, CV, documents, logs or secrets. See [CONTRIBUTING.md](CONTRIBUTING.md),
[AGENTS.md](AGENTS.md) and [SECURITY.md](SECURITY.md).

## Licence

MIT. See [LICENSE](LICENSE).

## Links

- [Vision](docs/VISION.md)
- [Product](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Developer install](docs/INSTALL.md)
- [Roadmap and status](docs/ROADMAP.md)
- [Third-party notices](THIRD-PARTY.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
