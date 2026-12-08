## Performance run, 2026-12-07 (25a2550 with changes)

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
| unexpected-party-low | low | 108 / 150 | 0.538 | 66,306 / 300,000 | 0.538 |
| unexpected-party-medium | medium | 199 / 300 | 0.538 | 132,782 / 500,000 | 0.538 |
| unexpected-party-high | high | 200 / 400 | 0.538 | 132,782 / 750,000 | 0.538 |
| roast-mutton | medium | 212 / 300 | 0.615 | 124,512 / 500,000 | 0.615 |
| battle-of-five-armies | medium | 269 / 300 | 0.718 | 92,434 / 500,000 | 0.718 |
| world-erebor | medium | 21 / 300 | 0 | 43,446 / 500,000 | 0 |
| quest-of-erebor | medium | 38 / 300 | 0.821 | 43,518 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.24 s | 0.42 s | 0.42 s |
| unexpected-party-low | 0.26 s | 0.68 s | 0.68 s |
| unexpected-party-medium | 0.26 s | 0.75 s | 0.75 s |
| unexpected-party-high | 0.28 s | 0.81 s | 0.81 s |
| roast-mutton | 0.25 s | 0.65 s | 0.65 s |
| battle-of-five-armies | 0.26 s | 0.61 s | 0.61 s |
| world-erebor | 0.24 s | 0.44 s | 0.44 s |
| quest-of-erebor | 0.36 s | 0.67 s | 0.67 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 222 kB | 15 kB | 186 kB | – | 87 kB | 513 kB |
| unexpected-party-low | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 87 kB | 2,454 kB |
| unexpected-party-medium | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 87 kB | 2,454 kB |
| unexpected-party-high | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 87 kB | 2,454 kB |
| roast-mutton | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| battle-of-five-armies | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| world-erebor | 2 kB | 231 kB | 15 kB | 186 kB | – | 87 kB | 521 kB |
| quest-of-erebor | 2 kB | 231 kB | 15 kB | 192 kB | – | 87 kB | 526 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 40.0 | 17 ms | 50 ms | 7 |
| unexpected-party-low | 3.0 | 283 ms | 583 ms | 28 |
| unexpected-party-medium | 3.2 | 317 ms | 650 ms | 23 |
| unexpected-party-high | 2.5 | 342 ms | 700 ms | 22 |
| roast-mutton | 4.0 | 233 ms | 483 ms | 35 |
| battle-of-five-armies | 12.0 | 83 ms | 167 ms | 95 |
| world-erebor | 29.8 | 33 ms | 50 ms | 10 |
| quest-of-erebor | 21.7 | 50 ms | 83 ms | 52 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| front-door | medium | 10 / 300 | 0.846 | 11,564 / 500,000 | 0.846 |
| unexpected-party-low | low | 108 / 150 | 0.641 | 66,160 / 300,000 | 0.641 |
| unexpected-party-medium | medium | 201 / 300 | 0.641 | 132,676 / 500,000 | 0.641 |
| unexpected-party-high | high | 204 / 400 | 0.641 | 132,736 / 750,000 | 0.641 |
| roast-mutton | medium | 212 / 300 | 0.615 | 124,512 / 500,000 | 0.615 |
| battle-of-five-armies | medium | 217 / 300 | 0.744 | 73,060 / 500,000 | 0.462 |
| world-erebor | medium | 21 / 300 | 0 | 43,446 / 500,000 | 0 |
| quest-of-erebor | medium | 38 / 300 | 0.821 | 43,518 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.80 s (≤ 1 s) | 3.72 s (≤ 5 s) | 3.73 s |
| unexpected-party-low | 0.77 s (≤ 1 s) | 14.24 s | 14.24 s (≤ 15 s) |
| unexpected-party-medium | 0.76 s (≤ 1 s) | 14.20 s | 14.20 s (≤ 15 s) |
| unexpected-party-high | 0.77 s (≤ 1 s) | 14.38 s | 14.38 s (≤ 15 s) |
| roast-mutton | 0.76 s (≤ 1 s) | 15.31 s | 15.31 s ⚠ (≤ 15 s) |
| battle-of-five-armies | 0.75 s (≤ 1 s) | 12.35 s | 12.36 s (≤ 15 s) |
| world-erebor | 0.76 s (≤ 1 s) | 4.34 s | 4.36 s |
| quest-of-erebor | 0.85 s (≤ 1 s) | 4.38 s | 4.39 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 222 kB | 15 kB | 186 kB | – | 87 kB | 513 kB |
| unexpected-party-low | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 74 kB | 2,441 kB |
| unexpected-party-medium | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 87 kB | 2,454 kB |
| unexpected-party-high | 2 kB | 254 kB | 15 kB | 190 kB | 1,906 kB | 87 kB | 2,454 kB |
| roast-mutton | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| battle-of-five-armies | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| world-erebor | 2 kB | 231 kB | 15 kB | 186 kB | – | 87 kB | 521 kB |
| quest-of-erebor | 2 kB | 231 kB | 15 kB | 192 kB | – | 87 kB | 527 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 46.9 | 17 ms | 33 ms | 2 |
| unexpected-party-low | 8.6 | 100 ms | 250 ms | 71 |
| unexpected-party-medium | 5.1 | 183 ms | 383 ms | 44 |
| unexpected-party-high | 3.2 | 283 ms | 567 ms | 29 |
| roast-mutton | 6.6 | 133 ms | 283 ms | 58 |
| battle-of-five-armies | 12.7 | 83 ms | 150 ms | 100 |
| world-erebor | 21.7 | 50 ms | 67 ms | 33 |
| quest-of-erebor | 24.6 | 33 ms | 67 ms | 42 |

### Console errors

None.

### Failures

None.
