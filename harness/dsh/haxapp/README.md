# HaxApp bundle

The HaxJobs app profile (Plan 017 root, Plan 017a). Name chosen by the owner on 2026-11-24; not final.

- Built from the `HaxJobs` profile's Creator mode; never installed into `HaxJobs`.
- Runs as its own DSH process on a local port (017a S1 gate (c)), opened in the app's browser pane or in Chrome.
- Reads the campaign through four `hj` read commands (S3) and writes nothing.

| Path | What |
|---|---|
| `cordis.patch.yml` | The bundle's rows: `haxapp-data` (S3), `haxapp-shell` (S5, with the held list) |
| `haxapp-shell/` | The front door: the page in `main`, its sidebar entry, the views; host half publishes the held list |
| `haxapp-data/` | Host half: `GET /haxapp/read?q=brief\|next\|status\|people`, four read-only `hj --json` commands |
| `snapshot.mjs` | Copies `~/.dsh/profiles/HaxApp` settings into `profile/`; refuses any other profile |
| `profile/` | The last snapshot of the HaxApp profile's own settings |
| `test/` | `node --test "harness/dsh/haxapp/test/*.test.mjs"` |
