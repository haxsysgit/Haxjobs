# Checks and releases

HaxJobs runs its checks on GitHub Actions. CI (continuous integration) is the automatic check on every change. CD
(continuous delivery) is the automatic release when a version tag is pushed. The workflow files are in
`.github/workflows/`.

## What runs on pull requests and on `main`

The `ci` workflow runs one job named `public`. It runs for every pull request, every push to `main`, and when started by
hand from the Actions tab. The `main` branch requires the `public` check before a pull request can merge.

The job runs on an Ubuntu runner with Node 24:

1. It checks out the full history, because the boundary scan checks every commit, not only the latest files.
2. It installs the `hj` and UI shell packages from their lockfiles. npm's cache is reused between runs.
3. It runs `node scripts/boundary-scan.mjs --history`. This checks the current files and every commit for private
   paths, real campaign material, secrets, machine paths and AI attribution.
4. It runs `node harness/dsh/haxjobs/hj-shell/build.mjs --check`. This confirms the generated UI file `client.js`
   matches its source.
5. It runs `node campaign/bin/sync-skills.mjs --check`. This confirms Hax skills live only in `skills/`, developer skills
   only in `.agents/skills/`, `.claude/skills/` mirrors them, and every site skill is shipped.
6. It installs `poppler-utils`, which the public tests use to read PDF text.
7. It runs `node scripts/run-public-tests.mjs`, the public test suite.

A newer push to the same pull request cancels the older run. A failed job blocks the pull request; the log is on the
run's page under the Actions tab.

## `main` is protected

Every change to `main` lands through a pull request. The branch rules:

- the `public` check must pass on the latest `main`;
- history must be linear;
- force pushes and deletion are blocked;
- conversations must be resolved;
- the rules also apply to administrators.

A maintainer merges an approved pull request. Direct pushes to `main` are refused.

## Releases

Pushing a version tag that starts with `v`, for example `v0.2.0`, starts the `release` workflow.

1. The `verify` job calls the same `ci` workflow at the tagged commit. If any check fails, no release is made.
2. The `release` job checks that the tag looks like `vX.Y.Z` or a pre-release such as `vX.Y.Z-rc.1`.
3. It creates a GitHub release with generated notes and a short note, builds the direct browser extension zip from
   `harness/browser/extension`, builds the Linux standalone AppImage and update archive with
   `scripts/build-standalone.mjs`, signs the update feed with the `HAXJOBS_UPDATE_SIGNING_KEY` secret, verifies the
   signature, writes `SHA256SUMS`, signs it as `SHA256SUMS.sig`, and attaches the zip, AppImage, archive, feed,
   signatures and checksums to the release. Tags with a hyphen are marked as pre-releases.
4. If a release for that tag already exists, the job leaves it as it is and still adds or replaces the assets.

For the repeatable release and proof command, see [RELEASING.md](RELEASING.md). To cut a release by hand, a maintainer runs:

```bash
git switch main
git pull
git tag -a v0.2.0 -m "HaxJobs v0.2.0"
git push origin v0.2.0
```

Releases carry the source snapshot, the direct browser extension zip, the Linux standalone AppImage and update archive,
the signed update feed and signed checksums. See [STANDALONE.md](STANDALONE.md) for the download, updates and signing. The DSH Next
developer install in [INSTALL.md](INSTALL.md) still works. The ten npm packages are published separately through trusted
publishing (`.github/workflows/publish.yml`). The tags `v0.1.0` and `v0.1.1` are older tags from before this workflow
and have no GitHub release.

## Security

- Secret scanning and push protection are enabled. Push protection refuses a push that contains a recognised provider
  secret.
- Dependabot is turned off. There are no automatic dependency update pull requests or automatic security update pull
  requests. Dependency updates are reviewed by hand.
- The CI token can only read the repository. Only the release job may write, and only to create the release.

## Running the checks locally

Requires Node 24 or later.

```bash
npm ci --prefix hj
npm ci --prefix harness/dsh/haxjobs/hj-shell
node scripts/boundary-scan.mjs --history
node harness/dsh/haxjobs/hj-shell/build.mjs --check
node campaign/bin/sync-skills.mjs --check
node scripts/run-public-tests.mjs
```

The checks use synthetic fixtures, recorded public pages and temporary folders. They never need a real search. Tests
that need an installed DSH profile or a local Chrome skip when those are not available.

## Current limits

- The checks run only on Ubuntu with Node 24. Other operating systems and Node versions are not in the matrix yet.
- The release job builds and signs the Linux standalone assets and update feed, but does not publish npm packages or
  deploy a service. The npm packages are published separately by `publish.yml`.
- Tags can be pushed by anyone with write access to the repository. There is no separate tag approval yet.
