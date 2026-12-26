# Contributing to HaxJobs

HaxJobs is an open-source project. Small, focused pull requests are the way work lands.

## Ground rules

- **No real personal data.** Never commit a real person's campaign, mail, CV, documents, contacts, logs, credentials or
  secrets. Use the synthetic fixtures under `lab/fixtures/` or create new synthetic ones. The boundary check in CI fails
  on private paths and obvious secrets.
- **Truth first.** Do not invent claims, metrics, employers or evidence in product copy, tests or fixtures.
- **Build for any jobseeker.** Employers, places, limits, profiles and skills belong in each person's data and policy
  pack, not in fixed assumptions in code.
- **Keep the boundary.** Owner-only actions stay owner-named and host-approved; mail stays data; signed-in sites run at
  human pace; fail closed on missing or foreign configuration.
- **British English, plain words.** No em dashes and no emoji in repository docs, UI copy and commit messages.
- **No AI credit.** Do not add a Co-Authored-By trailer or any AI attribution to commits. The boundary scan refuses
  AI author or committer identities and AI attribution trailers in history.

## Branches and pull requests

1. Open a branch from `main` for one change: `feat/...`, `fix/...`, `docs/...` or `chore/...`.
2. Keep the change small and reviewable.
3. Add or update tests for behaviour changes.
4. Run the public checks locally (below).
5. Open a pull request using the template: what changed, why, and the proof. Link an issue if there is one.
6. CI runs the boundary scan, generated-file and skills checks, and the public test suite. A maintainer reviews and
   merges. `main` is protected: no direct pushes or force pushes; every change lands through a PR.

Releases are cut by a maintainer with a version tag; see [docs/CI.md](docs/CI.md).

## Running the public checks

Requires Node 24 or later.

```bash
npm ci --prefix hj
npm ci --prefix harness/dsh/haxjobs/hj-shell
node scripts/boundary-scan.mjs --history
node harness/dsh/haxjobs/hj-shell/build.mjs --check
node campaign/bin/sync-skills.mjs --check
node scripts/run-public-tests.mjs
```

`scripts/boundary-scan.mjs --history` checks the current tree, every commit's paths and content, and commit messages
and attribution. It also refuses AI attribution in commit identities and trailers.
`scripts/run-public-tests.mjs` runs the public test baseline. It uses synthetic fixtures and recorded public pages and
does not need a real campaign. Tests that need an installed DSH profile or a local Chrome skip when those are not
available; integration tests against a real browser profile are local only.

## What is not in the public repository

- Real campaign data, mail, CVs, documents, model build output, run logs, browser comparison records, site proof
  histories and private plans.
- Secrets and `.env` files.
- The founder's operating environment (live search, browser profile, private planning workspace).

## Security

Do not open a public issue for a vulnerability or a data exposure. Follow [SECURITY.md](SECURITY.md).

## Licence

By contributing, you agree your contribution is licensed under the repository's MIT licence.
