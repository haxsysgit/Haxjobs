# HaxJobs standalone shell

The HaxJobs-owned thin Electron shell for the Linux standalone app (Plan 044). It starts the pinned DSH kernel from the
bundle, shows the HaxJobs page in its own Electron window, writes the open marker the updater reads, and stops the kernel
when the window closes. No DSH Next desktop app is needed.

- `app/`: the Electron main process. It passes `HAXJOBS_UPDATE_FEED`, `HAXJOBS_UPDATE_PUBLIC_KEY` and
  `HAXJOBS_STANDALONE_DATA` to the kernel and checks that the public key is present before starting.
- `haxjobs`: the launcher. Starts the app, or with `--check-updates`, `--update`, `--rollback` or `--update-status` runs
  the bundled `standalone-update.mjs` with the bundled public key and data folder.
- `install.sh`: registers the Chrome, Edge and Brave helper against the running version folder.
- `appimage/`: `AppRun`, desktop entry and 512 px icon for the self-installing AppImage. On first run it copies the
  bundle to `$XDG_DATA_HOME/haxjobs/standalone/versions/<version>`, links `current`, registers the helper and desktop
  entry, and starts HaxJobs.

Build with `node scripts/build-standalone.mjs --version <version> --out dist/standalone`. The builder makes the
portable bundle, the `haxjobs-linux-x64-<version>.tar.gz` update archive and `HaxJobs-<version>-x86_64.AppImage`, and
copies the public key from `harness/dsh/update-public.pub`.
