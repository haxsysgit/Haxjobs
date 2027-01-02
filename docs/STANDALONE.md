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

```bash
chmod +x HaxJobs-0.2.0-x86_64.AppImage
./HaxJobs-0.2.0-x86_64.AppImage
```

On first run the AppImage copies itself into `$XDG_DATA_HOME/haxjobs/standalone/versions/<version>`, links `current`,
starts the browser helper for Chrome, Edge and Brave, adds a desktop entry and icon, and starts HaxJobs. Later runs start
the installed version. The helper is registered again when a new version starts.

A person folder is needed under `~/.haxjobs`. The current first-run setup inside the window and clean-slate onboarding
are still being built; create a person with `node hj/bin/hj.mjs init "Your Name"` from a checkout, or use an existing
`~/.haxjobs`, before starting the standalone app. This limits the standalone app to people with an existing person
folder for now.

The native helper needs the unpacked extension in each browser: open the extension folder printed by the installer, or
unzip `haxjobs-extension-<version>.zip`, then use Developer mode and Load unpacked.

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
  bundle. It can be public; it only verifies signatures.
- The feed lists the release version, release notes line, and the archive URL, size and SHA-256. The signature proves
  the feed came from the holder of the private key. The archive hash proves the archive is the one the feed named.
- A missing signature, wrong key, tampered feed or wrong archive hash is refused before anything is installed.
- To rotate the key, generate a new pair with `node scripts/update-feed.mjs setup` after moving the old public key aside,
  ship the new public key in a new app version, and update the GitHub secret. Old installed versions keep trusting the
  old public key.
- Back up the private key file in your password manager. If it is lost, make a new pair and ship its public key in a new
  version.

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
update archive, signs the feed with `HAXJOBS_UPDATE_SIGNING_KEY`, verifies the signature, writes `SHA256SUMS`, and
attaches all assets to the GitHub release.

The 2 January 2027 proof built `0.2.0` AppImage and `0.2.1` update archive from these scripts, installed `0.2.0` in a
temporary home, ran `--check-updates` against a local signed feed, updated to `0.2.1`, started `0.2.1` with the helper
refreshed to `0.2.1`, rolled back to `0.2.0`, started it with the helper refreshed back, and confirmed the status and
history. The real signing key and the shipped public key were used.

## Limits

- Linux x64 only. macOS and Windows installers, `.deb`, and code signing or notarisation of the AppImage itself are not
  built.
- The in-window update button and clean-slate first-run setup are not built. Updates use the launcher commands above.
- The AppImage is the first-install file; updates use the `.tar.gz` archive and the version-folder layout.
