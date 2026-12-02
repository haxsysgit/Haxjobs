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

## Two profiles: HaxApp and HaxAppDev

Owner, 2026-12-02 ("Yes, set it up"): the app is built in a copy, so the one he uses stays stable.

| Profile | Port | Launch entry | For |
|---|---|---|---|
| `HaxApp` | 3181 | `haxapp` | The owner's app. Restarted only when a slice is finished. |
| `HaxAppDev` | 3182 | `haxapp-dev` | Building and design: restart it as often as needed, check phone and desktop widths here. Creator mode on the fly here too, then `snapshot.mjs`. |

Both load this bundle and `harness/dsh/hax` from the repo by link, so a change is in the repo once; which app shows it
depends only on which one was restarted. Both share `~/.dsh` (sessions, workspaces, the DeepSeek sign-in) and the one
sandbox copy, `~/.dsh/haxapp-sandbox/ws`. HaxAppDev's chat header says "Dev, sandbox copy".

HaxAppDev was made with DSH's own command, then its bundle list set to HaxApp's order and its patch layer written:

    dsh plugin --profile HaxAppDev add @local/dsh-hax@link:<repo>/harness/dsh/hax
    dsh plugin --profile HaxAppDev add @local/dsh-haxapp@link:<repo>/harness/dsh/haxapp @changfenhuang/dsh-annotation@1.4.11 dsh-mask@0.2.29

`package.json` bundles: dsh-base, dsh-web-app, @local/dsh-hax, @local/dsh-haxapp, dsh-annotation, dsh-mask.
`cordis.patch.yml`: HaxApp's settings rows (welcome notice, onboarding done, compact chat) and the `hax-label` row.
`dsh --profile HaxAppDev --dump-config` should differ from HaxApp's only in that label and HaxApp's two rows that never
load (`dshmarket`, `@agents-anywhere/dsh-bridge-next`).
