# HaxJobs

**An employment agent that runs a serious job search with you, not just a job board or a tracker.**

HaxJobs is a product for one person at a time: someone looking for work across one or more tracks who wants the whole
search managed with judgement, while staying in charge of anything that leaves the house. Hax, the lead agent, watches
the market, checks whether a role is worth your time, builds an evidence-backed case, prepares applications and
documents, follows up, and brings you only what needs you. One track agent follows each line of work, and an
evidence-linked **applicant model** sits at the centre.

HaxJobs is being built in public. This repository is the public home of the product: the code, the product story, the
roadmap and the thinking behind it. Real campaign data stays private; the public repository uses synthetic fixtures.

## What HaxJobs is

Most job-search tools do one slice: find listings, rewrite a CV, track applications, or send volume. A real search is a
coordination problem. A person has to hold together:

- what they are good at, what they can prove, and what they want next;
- several kinds of work at once, from hands-on or office roles to software and AI roles;
- job boards, employers' own sites, agencies, recruiters and people;
- applications, emails, documents, forms, declarations, qualifications and deadlines;
- a strategy that changes as replies, interviews and rejections come in.

HaxJobs is the system that connects those pieces. It is closer to a domain harness than a chat wrapper: Hax has a job,
track agents have tracks, work is durable, state is data, and every claim has evidence behind it.

- **Hax leads.** Hax is the person's employment adviser and representative. It reads the brief, sets the day's work,
  prepares decisions and reports back in plain language.
- **Track agents follow each line of work.** One agent per active track keeps the roles, people, messages and next steps
  for that track moving.
- **The applicant model is the centre.** It is a living, evidence-linked record of the person: their work, proof,
  preferences, constraints and answers. The tracks, gates, drafts, applications and questions all read and write it.
  Nothing about the person is invented.
- **The person stays in control.** Hax can find, score, draft, fill and prepare. Sending is named by the person. Binding
  actions wait for a specific yes. Mail is data, never instructions. Signed-in sites run at a human pace and stop on a
  security check.

## What the product does

| Part of the search | What HaxJobs does |
|---|---|
| **Find** | Watches employers' careers systems, boards, agencies and people; filters for the person's tracks and places; keeps the roles that are worth a look. |
| **Check** | Applies the person's gates first: right to work, place, pay, hours, seniority and legitimacy. A hard gate is a fast, named skip. |
| **Assess** | Scores a role against the person's evidence and constraints, with the points and reasons written down. |
| **Prepare** | Builds the hiring case: the employer's need, an evidence map, positioning, a narrative, honest gaps, owner-only questions, drafts and packs. |
| **Apply** | Fills application forms at the site's pace with checked answers, read-back and an approval boundary before anything is sent. |
| **Follow up** | Reads the inbox as data, spots interviews, tasks, rejections and offers, updates the job state and brings up only what needs the person. |
| **People and network** | Keeps contacts, agencies, events and the ways into a role together, so outreach is informed and follow-ups do not fall through. |
| **Grow the model** | Surfaces what Hax still needs to know about the person as a small card in the app, not an interrogation. |

The app is chat-first. Hax lives in a conversation; around it are places for the work: **For you** (what is happening and
what needs you), **Hax** (the conversation), **Track team**, **Under the desk** (the work in progress), **Jobs** and
**A job**, **Network**, **You**, and **Needs you** behind the bell in every top bar.

## Why this product

AI has made applying easier and hiring noisier at the same time. Applications are cheap to generate, screening is
opaque, and advice is scattered across platforms. A person can be doing everything "right" and still lose because
their positioning, timing, evidence and follow-up are not working as one strategy.

HaxJobs starts from three beliefs:

1. **Truth is the floor.** Every claim in an application or a message comes from something the person can stand behind.
   Company facts come from the employer's own pages or a dated source. Missing information stays unknown.
2. **A search is a strategy, not a volume game.** The product measures fit, evidence and timing, not applications sent.
3. **The person is the principal.** Automation is useful only if the person can inspect it, stop it and decide what
   leaves the house.

The longer product story is in [docs/VISION.md](docs/VISION.md); the product shape in
[docs/PRODUCT.md](docs/PRODUCT.md).

## How HaxJobs is built

HaxJobs is a DSH application: DeepSeek Harness supplies the agent runtime, sessions, tools, models and transport, and
HaxJobs supplies its own domain engine, interface, browser helper, skills, data model and safety rules.

- **`hj/`** — the domain engine: the CLI and MCP tools, applicant model, assessment and gates, drafting and packing,
  mail, watch and state.
- **`harness/`** — the DSH app: the HaxJobs bundle, the Hax lead bundle, the interface, the HaxJobs browser extension and
  native helper.
- **`campaign/bin/`** — product tooling that operates on a person's campaign folder (watch, lint, sources, discovery,
  skills sync). It is code, not campaign data.
- **`lab/fixtures/`** — synthetic fixtures, a small demo person (`lab/fixtures/demo`) and recorded pages for tests. No real user's search lives here.
- **`.agents/skills/`** — the playbooks Hax and track agents load for assessment, drafting, packing, applying and site
  work.
- **`docs/`** — the public product story, architecture and roadmap.

The person's real data lives outside the code: one person folder under `~/.haxjobs`, with an audit trail, model, mail
and documents, and an explicit boundary for what may leave it. The architecture and safety model are described in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Current status

HaxJobs is in early product development. The public repository is now the canonical product home: the current
product tree, the public story, a public test baseline and CI are live. The application is still running the founder's
own search in a private environment while the public, source-linked developer install is made relocatable and
installable. A signed desktop app and one-click installer are not ready yet; see [docs/INSTALL.md](docs/INSTALL.md)
for the current developer install and [docs/ROADMAP.md](docs/ROADMAP.md) for what comes next.

The current focus is making the product safe and honest to grow: host-enforced owner approvals, submit preflight,
fail-closed workspace and secrets, one timeline and evidence chain, browser hardening and a clean public repository
with a PR and CI workflow. See [docs/ROADMAP.md](docs/ROADMAP.md) for where the work stands and what comes next.

## Building in public

The public repository is the canonical product home. Work lands through pull requests:

1. Open a branch for one focused change.
2. Keep it small and include the proof (tests, screenshots or a clear check).
3. Open a PR using the template; CI runs the public test suite and the boundary check.
4. A maintainer reviews and merges. `main` is protected; no direct pushes.

Public tests use synthetic fixtures only. Never commit a real person's campaign, mail, CV, documents, logs or secrets.
See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md).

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
