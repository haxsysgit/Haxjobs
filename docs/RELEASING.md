# Releasing the standalone Linux app

The release process is deterministic and repeatable. The owner decides the version; one command does the same steps
each time, with no manual building, signing or proving.

## One command

From a clean `main` checkout, aligned with `origin/main`, with `gh` signed in and the repository secret
`HAXJOBS_UPDATE_SIGNING_KEY` set:

```bash
node scripts/release.mjs 0.2.1
```

It runs these steps:

1. Checks that the tree is clean, on `main`, aligned with `origin/main`, that the version is newer than the current
   package version, and that the signing secret and public key are present.
2. Bumps the ten packages, internal pins, lockfiles and extension version with `scripts/bump-version.mjs`, commits on
   `release/v<version>`, opens a PR, waits for its checks, rebase-merges it, and waits for main CI.
3. Starts the publish workflow for the version, waits for it, and waits until all ten packages show the new version.
4. Creates and pushes the annotated tag `v<version>`, waits for the release workflow, and checks the release has the
   AppImage, update archive, feed, feed signature, extension zip, `SHA256SUMS` and `SHA256SUMS.sig`.
5. Runs `scripts/prove-release.mjs` against the published GitHub release: verifies `SHA256SUMS` with
   `SHA256SUMS.sig`, verifies the feed signature and archive hash, installs the previous AppImage in a temporary home
   with a copy of the synthetic development home, updates through the signed feed, starts the new version, rolls back,
   starts the old version and checks status.

The proof JSON is written to `dist/release-proof-<version>.json` (ignored by Git).

## First standalone release

The first release that carries a standalone AppImage has no previous release AppImage to install. In that case the
script builds the previous version locally with `scripts/build-standalone.mjs` for the install half of the proof, then
updates it through the published GitHub feed. Later releases download the previous AppImage from its GitHub release.

Pass `--from-appimage <path>` to use a specific previous AppImage, or `--from-version <version>` to take the prior
release from GitHub.

## Options

```bash
node scripts/release.mjs 0.2.1 --dry-run       # check preconditions and show the plan; changes nothing
node scripts/release.mjs 0.2.1 --skip-publish  # do not run the npm publish workflow
node scripts/release.mjs 0.2.1 --skip-proof    # stop after the release assets are checked
node scripts/release.mjs 0.2.1 --proof-out dist/proof.json
```

If a step fails, the script stops and says where. A later release uses a new version; tags and releases already made are
not moved.

## Proof on its own

```bash
node scripts/prove-release.mjs --version 0.2.1 --from-version 0.2.0
node scripts/prove-release.mjs --version 0.2.1 --from-appimage /path/to/HaxJobs-0.2.0-x86_64.AppImage
```

`prove-release.mjs` needs `xvfb-run` and a synthetic app home. It uses `~/.haxjobs-dev` by default, copied without
`secrets` into a temporary folder; pass `--home-source <dir>` for another made-up home. It never uses the live app or
the real search. `--base-url` and `--allow-local` let it test a local signed feed.

## Why this is deterministic

- The same command has the same fixed order and checks every time; there are no judgement calls after the version is
  chosen.
- The release workflow builds and signs the assets from the tag; the proof reads only the published release, checks the
  signatures and hashes, and exercises the real AppImage and updater.
- The signing key is fixed in the bundle and the GitHub secret; rotation is a deliberate separate step.
- A failed check stops the pass instead of half-publishing. The next pass uses a new version.
