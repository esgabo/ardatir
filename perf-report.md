## Performance run, 2026-12-10 (4708ac0)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### Smoke checks

| Profile | Browser | Front door | Played to | Captions | Console errors | Result |
| --- | --- | --- | --- | --- | --- | --- |
| laptop | chromium 153.0.8010.12 | drawn | t=1 | – | none | ✓ |
| android-mid | chromium 153.0.8010.12 | drawn | t=1 | 3 inside | none | ✓ |
| laptop-firefox | firefox 155.0 | drawn | t=1 | – | none | ✓ |
| laptop-webkit | webkit 26.6 | drawn | t=1 | – | none | ✓ |
| iphone | webkit 26.6 | drawn | t=1 | 3 inside | none | ✓ |

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| front-door | medium | 10 / 300 | 0.846 | 11,564 / 500,000 | 0.846 |
| unexpected-party-low | low | 109 / 150 | 0.487 | 66,306 / 300,000 | 0.487 |
| unexpected-party-medium | medium | 199 / 300 | 0.487 | 128,865 / 500,000 | 0.487 |
| unexpected-party-high | high | 200 / 400 | 0.487 | 128,865 / 750,000 | 0.487 |
| roast-mutton | medium | 212 / 300 | 0.564 | 121,236 / 500,000 | 0.564 |
| battle-of-five-armies | medium | 269 / 300 | 0.718 | 92,434 / 500,000 | 0.718 |
| world-erebor | medium | 21 / 300 | 0 | 43,446 / 500,000 | 0 |
| quest-of-erebor | medium | 38 / 300 | 0.821 | 43,766 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.24 s | 0.33 s | 0.33 s |
| unexpected-party-low | 0.23 s | 0.65 s | 0.65 s |
| unexpected-party-medium | 0.26 s | 1.59 s | 1.59 s |
| unexpected-party-high | 0.30 s | 0.77 s | 0.77 s |
| roast-mutton | 0.23 s | 0.51 s | 0.51 s |
| battle-of-five-armies | 0.23 s | 0.55 s | 0.55 s |
| world-erebor | 0.27 s | 0.65 s | 0.65 s |
| quest-of-erebor | 0.23 s | 0.41 s | 0.41 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 223 kB | 15 kB | 186 kB | – | 87 kB | 514 kB |
| unexpected-party-low | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| unexpected-party-medium | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| unexpected-party-high | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| roast-mutton | 2 kB | 256 kB | 15 kB | 188 kB | 921 kB | 87 kB | 1,469 kB |
| battle-of-five-armies | 2 kB | 253 kB | 15 kB | 190 kB | 597 kB | 87 kB | 1,145 kB |
| world-erebor | 2 kB | 233 kB | 15 kB | 186 kB | – | 87 kB | 523 kB |
| quest-of-erebor | 2 kB | 233 kB | 15 kB | 192 kB | – | 87 kB | 529 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 40.5 | 17 ms | 50 ms | 14 |
| unexpected-party-low | 4.0 | 217 ms | 450 ms | 40 |
| unexpected-party-medium | 2.8 | 250 ms | 900 ms | 22 |
| unexpected-party-high | 2.4 | 492 ms | 533 ms | 22 |
| roast-mutton | 5.0 | 183 ms | 383 ms | 40 |
| battle-of-five-armies | 13.4 | 67 ms | 133 ms | 113 |
| world-erebor | 30.4 | 33 ms | 50 ms | 3 |
| quest-of-erebor | 29.3 | 33 ms | 50 ms | 16 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| front-door | medium | 10 / 300 | 0.846 | 11,564 / 500,000 | 0.846 |
| unexpected-party-low | low | 110 / 150 | 0.59 | 66,258 / 300,000 | 0.615 |
| unexpected-party-medium | medium | 201 / 300 | 0.615 | 128,837 / 500,000 | 0.615 |
| unexpected-party-high | high | 204 / 400 | 0.615 | 128,897 / 750,000 | 0.615 |
| roast-mutton | medium | 212 / 300 | 0.564 | 121,236 / 500,000 | 0.564 |
| battle-of-five-armies | medium | 217 / 300 | 0.744 | 73,060 / 500,000 | 0.462 |
| world-erebor | medium | 21 / 300 | 0 | 43,446 / 500,000 | 0 |
| quest-of-erebor | medium | 38 / 300 | 0.821 | 43,766 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.74 s (≤ 1 s) | 3.95 s (≤ 5 s) | 3.95 s |
| unexpected-party-low | 0.73 s (≤ 1 s) | 8.51 s | 8.52 s (≤ 15 s) |
| unexpected-party-medium | 0.73 s (≤ 1 s) | 8.54 s | 8.55 s (≤ 15 s) |
| unexpected-party-high | 0.83 s (≤ 1 s) | 8.54 s | 8.55 s (≤ 15 s) |
| roast-mutton | 1.01 s ⚠ (≤ 1 s) | 9.12 s | 9.12 s (≤ 15 s) |
| battle-of-five-armies | 0.75 s (≤ 1 s) | 7.60 s | 7.61 s (≤ 15 s) |
| world-erebor | 0.74 s (≤ 1 s) | 4.28 s | 4.28 s |
| quest-of-erebor | 0.73 s (≤ 1 s) | 4.37 s | 4.38 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 223 kB | 15 kB | 186 kB | – | 87 kB | 514 kB |
| unexpected-party-low | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| unexpected-party-medium | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| unexpected-party-high | 2 kB | 256 kB | 15 kB | 189 kB | 763 kB | 87 kB | 1,312 kB |
| roast-mutton | 2 kB | 256 kB | 15 kB | 188 kB | 921 kB | 87 kB | 1,469 kB |
| battle-of-five-armies | 2 kB | 253 kB | 15 kB | 190 kB | 597 kB | 87 kB | 1,145 kB |
| world-erebor | 2 kB | 233 kB | 15 kB | 186 kB | – | 87 kB | 523 kB |
| quest-of-erebor | 2 kB | 233 kB | 15 kB | 192 kB | – | 87 kB | 529 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 57.6 | 17 ms | 17 ms | 1 |
| unexpected-party-low | 8.8 | 83 ms | 250 ms | 76 |
| unexpected-party-medium | 6.3 | 150 ms | 300 ms | 55 |
| unexpected-party-high | 4.0 | 217 ms | 450 ms | 37 |
| roast-mutton | 8.3 | 117 ms | 233 ms | 76 |
| battle-of-five-armies | 13.2 | 67 ms | 167 ms | 83 |
| world-erebor | 24.5 | 33 ms | 83 ms | 45 |
| quest-of-erebor | 26.1 | 33 ms | 83 ms | 45 |

### Console errors

None.

### Failures

None.
