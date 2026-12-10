# #239: seeks in a playing recording, before and after

Emulated mid-range phone: Chromium 153, Playwright's Pixel 7, 4x CPU throttle, Slow 4G, play pressed
once. Script: `telling.mjs` beside this file (`SITE=<built checkout> node telling.mjs #/event/<id>`).
"Before" is a build of `origin/main` at 5d7eee9; "after" is the fix. `--paint` paints in software
(long frames, as on a busy phone); `--block` adds three 600 ms main-thread tasks in the first 5 s.

## Every `seeking` event while the telling plays (each is a break in the sound)

| Scene | Before | After |
|---|---|---|
| Roast Mutton, whole telling | 7: forward, at 0.6, 0.9, 1.2, 1.4, 1.7, 1.9, 2.2 s | **0** |
| Roast Mutton `--block` | 7 | **0** |
| Roast Mutton `--paint` | 23 (6 in the first 2.1 s, then back after long frames; at the end the recording restarts from 0) | **0** |
| Front door intro (`#/start`, Next), Ainulindalë | 8 in the first 4.3 s, and a restart from 0 at the end | 1: the one that places the voice when the file arrives |
| Roast Mutton, play pressed on the loading card | 0 | 0 |

## The first two seconds, unfixed build (Roast Mutton)

The page's own writes to `currentTime`, as `[ms after press, from, to]`:

    [633, 0.043, 0.300] [899, 0.300, 0.567] [1166, 0.567, 0.833] [1417, 0.833, 1.084]
    [1682, 1.084, 1.350] [1935, 1.350, 1.602] [2216, 1.625, 1.883]

Each followed by `waiting`, `seeked`, `playing`: the position never moves by itself between them. The
recording had said `playing`, its output was still starting, the scene ran on, and 0.25 s later the
player sought it forward, which restarted the output.

## After the fix: scene against voice, and position lag

Scene against voice is |second the scene shows - recording's position|, sampled every frame while
words are being read. Lag is how far a position fell behind the wall clock, leaving out the first 3 s
(this machine's headless audio output takes about 2 s to get going, before and after alike).

| Run | Seeks | Scene to voice, median / p99 / max (s) | Voice lag (ms) | Synth lag (ms) | Synth underruns |
|---|---|---|---|---|---|
| Unexpected Party (no recording on the site: synthesized sound only), 78 s | 0 | - | - | 15 | 0 |
| Unexpected Party `--block` | 0 | - | - | 24 | 0 |
| Roast Mutton | 0 | 0.054 / 0.069 / 0.078 | 21 | 22 | 0 |
| Ainulindalë | 0 | 0.062 / 0.075 / 0.083 | 21 | 16 | 0 |
| Intro `#/start`, Next | 1 (placing) | 0.060 / 0.099 / 0.099 | 21 | 26 | 0 |
| Roast Mutton, pressed on the card | 0 | 0.057 / 0.071 / 0.080 | 23 | 21 | 0 |

No single frame lost more than 50 ms of audio position (`--when`, Roast Mutton).

Synth underruns are Chromium's `AudioContext.playbackStats`. Across all runs the unfixed and fixed
builds showed 0 to 3, with the browser held to one core as well: no underrun could be blamed on the
scene. Headless audio goes to a fake device, so **what a phone's speaker does is only checkable on a
phone**.

<!-- factory: {"role": "worker", "model": "claude-sonnet-5-5", "advisor": "claude-opus-5-5"} -->
