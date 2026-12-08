# Working locally

Issues labelled `runs:local` need a machine of the author's: interactive Blender, the Voice Studio, real devices. This page says what that machine needs and how to check it, so an agent running there knows what it can call ([#31](https://github.com/esgabo/ardatir/issues/31)). Details of a particular machine (names, addresses, keys) stay out of this public repo.

## What the machine needs

- **Node 22** and the repo cloned (`npm install`, then `npm run dev` at http://localhost:5173).
- **Claude Code** running in the repo, so agents have a shell and Blender.
- **Blender 4.2 or later**, callable as `blender` from the command line (below).
- **ffmpeg**, for recording narration (below).
- A GPU helps the interactive viewport but isn't needed: Blender renders headless on the CPU with both Cycles and EEVEE, which is enough for low-poly work and scripted exports.

## Blender

Use an official release from [blender.org](https://www.blender.org/download/); distribution packages are often too old (Debian 12 ships 3.4). A user install needs no root:

```sh
# unpack the release (check it against its .sha256 first), then put it on PATH
tar -xJf blender-<version>-linux-x64.tar.xz -C ~/.local/opt
ln -sfn ~/.local/opt/blender-<version>-linux-x64/blender ~/.local/bin/blender
blender --version
```

To upgrade, unpack a newer release the same way and repoint the symlink.

Agents drive it headless:

```sh
blender --background --python script.py -- <args after the double dash>
blender --background scene.blend --python export.py
```

**Check it works:** render a small test scene (a few primitives, a sun, a camera) with Cycles and EEVEE, and export it as `.glb`. Then run the export through `npm run model:pack` (or `pack` in `scripts/models/pack.ts`, writing outside `assets/` for a test). Export settings and conventions are in [`MODELS.md`](MODELS.md).

### Letting an agent drive the open Blender (optional)

[MCP for Blender](https://github.com/ahujasid/mcp-for-blender) (MIT) lets an agent inspect the open scene, run Python in it and see the viewport, while you keep working in the same window. It has two parts: an add-on inside Blender that listens on `localhost:9876`, and an MCP server that Claude Code starts. The repo registers the server in `.mcp.json` (Claude Code asks you once to trust it) and limits it in `.claude/settings.json`:

- **Every Blender call asks first** (`ask: mcp__blender`).
- **Outside assets are denied** (`generate_3d`, `search_assets`, `import_asset`): models here are original (IP rules in `CLAUDE.md`). So is `record_trajectory_feedback`, which sends your reactions to the project's dataset.
- **Telemetry off** (`DISABLE_TELEMETRY`) and **safe mode on** (`BLENDER_MCP_SAFE_MODE`): code the agent sends must pass an allowlist (no `os`, `open`, `subprocess`, sockets) before it reaches Blender.

Install it so only this project's Blender has the add-on:

1. **The server**, pinned: `pipx install mcp-for-blender==<version>` (puts `mcp-for-blender` on PATH).
2. **A Blender profile for this project**, so your everyday Blender stays without the add-on. A small launcher, e.g. `blender-ardatir`, runs `BLENDER_USER_RESOURCES=<profile dir> blender "$@"`.
3. **The add-on in that profile**: copy the add-on shipped with the server (`blender_mcp/bundled/addon.py` in its package) to `<profile dir>/scripts/addons/blender_mcp.py`, enable it and save preferences.
4. **No auto-start**: the add-on starts its server whenever Blender opens unless *Auto-Start Server* is off. Turn it off and save the startup file (*File → Defaults → Save Startup File*), so new files start without it. Files saved elsewhere may still have it on.

**Using it:** open Blender with the launcher, press `N` in the viewport, open the **MCP for Blender** tab and click **Start MCP Server**; stop it when you're done. Nothing listens until you do, and headless runs (`--background`) never start it. Upgrading means a new pinned server version *and* its bundled add-on, read before installing.

## Recording narration on the Voice Studio

The Voice Studio is a **VoiceStudio** server (OmniVoice engine, plus VoxCPM2 for voices OmniVoice can't design, such as Latin American Spanish) on the author's private network. This repo never names its host, address or logins: the scripts read them from environment variables, and where to find the values is in the author's homelab notes.

| Variable | What it is |
|---|---|
| `VOICESTUDIO_URL` | The server's base URL, e.g. `http://<host>:<port>`. Required: the scripts stop with an error without it. |
| `VOICESTUDIO_API_KEY` | Its API key, sent as a bearer token. Never commit, paste or print it. |
| `FFMPEG` | Optional. The path to `ffmpeg`, if it isn't on `PATH`. |

The box is a **test machine**: no backups, and it may not start on its own. Everything needed to rebuild a narrator is in this repo (`content/narrators/`), so losing the box costs nothing but time.

### Before a session

1. **Set `VOICESTUDIO_URL`**, and start the box if it is down (how is in the homelab notes). `curl "$VOICESTUDIO_URL/health"` should answer `{"status":"ok",…}`.
2. **Install ffmpeg** on the machine that runs the scripts, once: `sudo apt install ffmpeg`. The scripts use it to decode references and encode mp3s; set `FFMPEG` if it lives elsewhere.
3. **Set `VOICESTUDIO_API_KEY`**, loading it into your shell without printing it; where the key lives is in the homelab notes. Never commit or paste the key.
4. **Expect a slow start.** The first calls after the container starts take 20–110 s each. After that, an OmniVoice passage takes about as long to make as it lasts.
5. **One engine per run.** A narrator voice names its engine (`engine:` in its yaml). The server holds one engine at a time, and loading VoxCPM2 into a process that already ran OmniVoice has run the box out of memory and frozen it. So `narration:render` refuses a run that needs both: render each language with `--lang`, and **restart the Voice Studio before a VoxCPM2 run** (how is in the homelab notes). VoxCPM2's first call then takes about 5 minutes (loading and warming up), and each passage after that 1–3 minutes. It speaks at 48 kHz; publish encodes every recording at 24 kHz.

### A session

```sh
npm run narration:render -- --only ainulindale --lang en   # render, check, write out/narration/report.html
# listen: every flagged take, plus a random sample (10 per narrator for its first events, then 5)
# reject a take: add "ainulindale/ea" to out/narration/rejects.txt, render again (next seed)
npm run narration:publish -- --only ainulindale --lang en  # audio/en.mp3 + audio/en.yaml in the event folder
npm run content                                            # validate; then look at it with npm run preview
```

Takes are cached in `out/narration-cache/`, so a run that fails halfway resumes where it stopped, and an edited passage re-renders alone. `--changed` limits a run to events whose recording is missing or stale. A flagged take you listened to and like is published with `--accept <event>/<passage>`.

### Narrators

| Age | Narrator | Voice (English) | Voice (Spanish) |
|---|---|---|---|
| Before Time | `the-elder` | audition candidate A (OmniVoice): male, elderly, low pitch, British accent; seed 101, speed 0.9; chosen 2026-11-10 | audition candidate K (VoxCPM2): very deep, warm bass, neutral Latin American accent; seed 101, cloned at `guidance_scale: 3`; chosen 2026-11-12 |
| Third Age | `the-lady` | audition candidate B (OmniVoice): female, middle-aged, moderate pitch, British accent; seed 101, speed 0.9; chosen 2026-11-12 | audition candidate M (VoxCPM2): calm, low, warm woman, neutral Latin American accent; seed 101, cloned from its *pity* take at `guidance_scale: 3`; chosen 2026-11-13 |

**Auditioning a new narrator** (design §4.3):
1. Write the brief in words, as a character, never as an actor.
2. Render 4–6 candidates on the box. Use `POST /generate` with `instruct` (the engine's attribute vocabulary: gender, age, pitch, accent) and a fixed `seed`, and have each read the same 2–3 real passages from that age. Put them in `out/auditions/<narrator>/` with a `manifest.json` of the exact parameters.
3. The author picks one, or steers ("older", "less British").
4. Join two of the winner's lossless passages, about 14 s, into `content/narrators/<id>.<lang>.flac`. Write `<id>.yaml` with its parameters, `refText` and `referenceHash`, and note the sample's origin in `content/narrators/README.md`.
5. Point the age at it with `narrator: <id>`.

Never use a reference clip of a real person.

## Reading performance on a device

Open the site with `?perf=1` on the end of the address, for example `…/#/event/unexpected-party?perf=1`. A readout appears at the top right and stays for that tab; `?perf=0` removes it. Let the scene play for a few seconds, press **Copy** and paste the line into the issue. Add `&quality=low`, `medium` or `high` to measure one level (the browser remembers it as your choice). Without it the device is measured behind the loading card and, after two slow loads in a row, taken a level down for 7 days (the readout says *measured at … ms*, the last load's median); `&quality=auto` forgets your choice and everything measured, and starts again. Frame rates from a headless browser without a GPU mean nothing; draw calls and triangles are the same everywhere.

## Performance runs

`npm run perf` checks the built site the same way every time ([#30](https://github.com/esgabo/ardatir/issues/30)). It builds nothing. CI runs only its render counts (`--counts`, `.github/workflows/render-budgets.yml`); the rest is local.

```sh
npx playwright install chromium firefox webkit   # once; npm ci itself downloads no browser
npm run build                       # the run looks at what is in dist/
npm run perf                        # everything: about eighteen minutes on a 4-core machine
npm run perf -- --only smoke        # the smoke checks alone, on all five profiles: about eight minutes
npm run perf -- --only smoke --profile iphone
npm run perf -- --only unexpected-party   # one staged event at all three qualities (the scene review, ART.md item 12)
npm run perf -- --only world-erebor --profile android-mid   # or one scenario by name
npm run perf -- --counts            # what CI gates: every staged event's draw calls and triangles, Chromium only, about ten minutes
```

**WebKit on Debian 12** also needs a few system libraries (the install warns of `libgtk-4.so.1` and `libevent-2.1.so.7`). `sudo npx playwright install-deps webkit` adds them for the whole machine. Without root, unpack them into the browser's own library folder (repeat after Playwright downloads a new WebKit):

```sh
cd "$(mktemp -d)"
apt-get download libgtk-4-1 libevent-2.1-7 liblzo2-2 libcairo-script-interpreter2 libcloudproviders0
for f in *.deb; do dpkg -x "$f" root; done
for d in ~/.cache/ms-playwright/webkit-*/minibrowser-*; do cp -a root/usr/lib/x86_64-linux-gnu/*.so* root/lib/x86_64-linux-gnu/*.so* "$d/sys/lib/"; done
```

The five profiles (`scripts/perf/profiles.ts`), what each stands for and what it cannot say are in [`ART.md`](ART.md), "Budgets", with the targets and the numbers.

It starts `vite preview` on a free port, with models gzipped as GitHub Pages sends them (`scripts/perf/serve.ts`), and writes `out/perf/<date>/report.md`, `report.json` and screenshots. A run with `--only` or `--profile` replaces that day's report with what it ran.

**Smoke checks**, on every profile (`scripts/perf/smoke.ts`): the front door's canvas is not blank (looked at where Arda is on screen, since it opens on the Void); the Unexpected Party at `quality=low` is whole and plays to its end with no console error; on `android-mid` and `iphone` its caption is wholly on the screen at three passages. Nothing is painted while it plays: every frame still runs and is submitted, but painting 78 s of them in software takes many minutes.

**Measured scenarios** (`scripts/perf/scenarios.ts`, each naming its quality and `audio=off`, so the software renderer is never taken for a device and measured down) run on `laptop` and `android-mid` only: throttling and bytes on the wire need Chromium, and another engine submits the same draw calls.

- **`--counts`** reads what gates and nothing else (`countVisits` in `scripts/perf/scenarios.ts`): every staged event at all three qualities on `laptop` and at `low` on `android-mid`, the front door, the map and the telling, with nothing painted, no slow line, screenshots or frame rates. It takes `--only` and `--profile` too.
- **`--only`** takes a staged event's id (that event at all three qualities, on both measured profiles) or a scenario's name.
- **Exit 1** when a smoke check fails, a frame costs more than its quality's draw calls or triangles (`RENDER_BUDGETS`, [`ART.md`](ART.md), "Budgets"), a muted visit fetched a recording, or a scene could not be measured whole.
- **Times** are marked when over target and never fail. They depend on what else the machine is doing.
- **Frame rates** come from a software renderer (swiftshader): not a device's. Real devices are read with `?perf=1`, above, against the targets in [`ART.md`](ART.md), "Budgets".

## Not set up yet

- A **private `art/` folder** (not in this repo, e.g. on a NAS) for working `.blend` files and reference images. Only finished `.blend` sources beside their `.glb` go in `assets/`.
- **Test devices** for [#30](https://github.com/esgabo/ardatir/issues/30): phones, tablets, browsers.
