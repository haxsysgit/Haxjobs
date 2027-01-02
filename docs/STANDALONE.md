# Standalone Linux app (AppImage and signed updates)

HaxJobs has its own thin Electron shell for Linux, with no DSH Next desktop app needed. It starts the pinned DSH kernel
from npm, opens the HaxJobs page in its own window and updates through a signed release feed. This page covers the
download, the shell, and the build and release steps for maintainers.

## Download and first run

Release tags carry these assets:

| Asset | Use |
|---|---|
| `HaxJobs-<version>-x86_64.AppImage` | First install. Self-installing; no root needed. |
| `haxjobs-linux-x64-<version>.tar.gz` | Update archive used by the app's updater. |
| `haxjobs-update-feed.json` | Release feed the app reads. |
| `haxjobs-update-feed.json.sig` | Ed25519 signature of the feed. |
| `haxjobs-extension-<version>.zip` | Direct browser extension for Chrome, Edge and Brave. |
| `SHA256SUMS` | Hashes of the release files. |
| `SHA256SUMS.sig` | Ed25519 signature of `SHA256SUMS`, using the same update key. |

```bash
chmod +x HaxJobs-0.2.0-x86_64.AppImage
./HaxJobs-0.2.0-x86_64.AppImage
```

On first run the AppImage copies itself into `$XDG_DATA_HOME/haxjobs/standalone/versions/<version>`, links `current`,
starts the browser helper for Chrome, Edge and Brave, adds a desktop entry and icon, and starts HaxJobs. Later runs start
the installed version. The helper is registered again when a new version starts.

The installer creates the data folders and `~/.haxjobs`. On the first run the window opens the HaxJobs setup page
("Let's get Hax running"), where the person connects DeepSeek or enters an API key; the person folder is made after the
model is ready. Hax's job-search tools report one part limited until that folder exists. The browser helper is
registered once a person folder exists, on the next start.

The native helper needs the unpacked extension in each browser: open the extension folder printed by the installer, or
unzip `haxjobs-extension-<version>.zip`, then use Developer mode and Load unpacked. If the first start had no person yet,
the helper is registered on the next start after setup.

## Updates and rollback

Close HaxJobs, then run the launcher in the installed folder:

```bash
# installed at $XDG_DATA_HOME/haxjobs/standalone/current/haxjobs
"$XDG_DATA_HOME/haxjobs/standalone/current/haxjobs" --check-updates
"$XDG_DATA_HOME/haxjobs/standalone/current/haxjobs" --update
"$XDG_DATA_HOME/haxjobs/standalone/current/haxjobs" --rollback
"$XDG_DATA_HOME/haxjobs/standalone/current/haxjobs" --update-status
```

The app must be closed. While it is open the shell writes `$HOME/.dsh/haxjobs-open/Haxjobs.url`; the updater refuses to
update or roll back until that marker is gone. `--update` downloads and checks the signed feed, checks the archive's
size and SHA-256, unpacks it into a new version folder, switches `current`, and keeps the previous version for
`--rollback`. The helper registration is refreshed the next time the new version starts. An in-window update button is
not built yet; these commands are what the shell provides for now.

The default feed is
`https://github.com/haxsysgit/Haxjobs/releases/latest/download/haxjobs-update-feed.json`. The signature is read from the
same URL plus `.sig`. `HAXJOBS_UPDATE_FEED` overrides the feed URL for a rehearsal. The bundle contains the public key at
`resources/update-public.pub`; the launcher passes it to the updater, and the app refuses to start if it is missing.

## How signing works

- The **private key** signs the exact bytes of `haxjobs-update-feed.json`. It is stored outside the repository at
  `~/.config/haxjobs/release/haxjobs-update-signing.pem` (mode 600) and in the GitHub Actions secret
  `HAXJOBS_UPDATE_SIGNING_KEY`. It never enters the repository, an app package or a release asset.
- The **public key** is `harness/dsh/update-public.pub` (fingerprint `77cb4ef03cf97668`) and is shipped inside every
  bundle. It can be public; it only verifies signatures. The same key signs `SHA256SUMS` for the first install.
- The feed lists the release version, release notes line, and the archive URL, size and SHA-256. The signature proves
  the feed came from the holder of the private key. The archive hash proves the archive is the one the feed named.
- A missing signature, wrong key, tampered feed or wrong archive hash is refused before anything is installed.
- To rotate the key, generate a new pair with `node scripts/update-feed.mjs setup` after moving the old public key aside,
  ship the new public key in a new app version, and update the GitHub secret. Old installed versions keep trusting the
  old public key.
- Back up the private key file in your password manager. If it is lost, make a new pair and ship its public key in a new
  version.
- **First-install trust on Linux:** the AppImage itself is not code-signed or notarised by an operating-system
  authority. Linux has no notarisation step like macOS and no standard enforced code-signing check like Windows for a
  downloaded AppImage. Instead, the release publishes `SHA256SUMS` and `SHA256SUMS.sig`; verify that signature with the
  public key and then check the hashes before running a first install:

  ```bash
  curl -fsSLO https://github.com/haxsysgit/Haxjobs/releases/latest/download/SHA256SUMS
  curl -fsSLO https://github.com/haxsysgit/Haxjobs/releases/latest/download/SHA256SUMS.sig
  curl -fsSLO https://github.com/haxsysgit/Haxjobs/releases/latest/download/HaxJobs-<version>-x86_64.AppImage
  # with harness/dsh/update-public.pub from the repository:
  node scripts/update-feed.mjs verify-file --file SHA256SUMS --public-key harness/dsh/update-public.pub
  sha256sum -c SHA256SUMS --ignore-missing
  ```

  This checks the files came from the HaxJobs release key. Trust in that public key still comes from this repository and
  its fingerprint `77cb4ef03cf97668`. Code signing and notarisation become required when Windows and macOS installers
  are added; they are not a substitute for the signed update feed on Linux.

## Build and release

From the product checkout:

```bash
node scripts/build-standalone.mjs --version 0.2.1 --out dist/standalone
node scripts/update-feed.mjs sign --version 0.2.1 \
  --archive dist/standalone/haxjobs-linux-x64-0.2.1.tar.gz \
  --says "HaxJobs 0.2.1: Linux standalone app and signed update." \
  --url https://github.com/haxsysgit/Haxjobs/releases/download/v0.2.1/haxjobs-linux-x64-0.2.1.tar.gz \
  --out-dir dist/standalone
node scripts/update-feed.mjs verify --feed dist/standalone/haxjobs-update-feed.json
```

`build-standalone.mjs` downloads Electron 44.11.5, fetches the pinned DSH kernel packages from npm, installs the profile
packages from this checkout, copies the shell, extension and public key, and builds the portable bundle, the update
archive and the AppImage. Inputs are cached in `~/.cache/haxjobs/standalone-build`; `--skip-appimage` makes only the
bundle and update archive; `--electron-zip` and `--appimagetool` take local copies.

Pushing a `v<version>` tag runs the release workflow: it runs checks, builds the extension zip, builds the AppImage and
update archive, signs the feed and `SHA256SUMS` with `HAXJOBS_UPDATE_SIGNING_KEY`, verifies both signatures, and attaches
all assets to the GitHub release. For the repeatable one-command release and proof, see [RELEASING.md](RELEASING.md).

The 2 January 2027 proof built `0.2.0` AppImage and `0.2.1` update archive from these scripts, installed `0.2.0` in a
temporary home, ran `--check-updates` against a local signed feed, updated to `0.2.1`, started `0.2.1` with the helper
refreshed to `0.2.1`, rolled back to `0.2.0`, started it with the helper refreshed back, and confirmed the status and
history. The real signing key and the shipped public key were used.

## Limits

- Linux x64 only. macOS and Windows installers and `.deb` are not built. Code signing and notarisation are not built
  for the AppImage itself; first-install integrity uses signed `SHA256SUMS`, and updates use the signed feed.
- The in-window update button is not built. Updates use the launcher commands above.
- The AppImage is the first-install file; updates use the `.tar.gz` archive and the version-folder layout.
