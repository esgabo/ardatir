## Performance run, 2026-12-07 (a50c5d6)

Chromium on swiftshader. Render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| front-door | medium | 10 / 300 | 0.846 | 11,564 / 500,000 | 0.846 |
| unexpected-party-low | low | **263** / 150 ✗ | 0.538 | 66,306 / 300,000 | 0.538 |
| unexpected-party-medium | medium | **509** / 300 ✗ | 0.538 | 132,782 / 500,000 | 0.538 |
| unexpected-party-high | high | **510** / 400 ✗ | 0.538 | 132,782 / 750,000 | 0.538 |
| roast-mutton | medium | **516** / 300 ✗ | 0.615 | 124,512 / 500,000 | 0.615 |
| battle-of-five-armies | medium | **495** / 300 ✗ | 0.718 | 92,434 / 500,000 | 0.718 |
| world-erebor | medium | 20 / 300 | 0 | 38,946 / 500,000 | 0 |
| quest-of-erebor | medium | 37 / 300 | 0.821 | 39,018 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.20 s | 0.52 s | 0.53 s |
| unexpected-party-low | 0.10 s | 0.31 s | 0.93 s |
| unexpected-party-medium | 0.08 s | 0.42 s | 2.63 s |
| unexpected-party-high | 0.11 s | 0.32 s | 1.63 s |
| roast-mutton | 0.11 s | 0.32 s | 1.06 s |
| battle-of-five-armies | 0.08 s | 0.59 s | 1.02 s |
| world-erebor | 0.13 s | 0.52 s | 0.52 s |
| quest-of-erebor | 0.14 s | 0.46 s | 0.46 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 215 kB | 14 kB | 186 kB | – | 87 kB | 504 kB |
| unexpected-party-low | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| unexpected-party-medium | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| unexpected-party-high | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| roast-mutton | 2 kB | 246 kB | 14 kB | 188 kB | 2,137 kB | 87 kB | 2,673 kB |
| battle-of-five-armies | 2 kB | 243 kB | 14 kB | 190 kB | 1,509 kB | 87 kB | 2,045 kB |
| world-erebor | 2 kB | 221 kB | 14 kB | 186 kB | – | 87 kB | 510 kB |
| quest-of-erebor | 2 kB | 221 kB | 14 kB | 192 kB | – | 87 kB | 515 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 22.5 | 33 ms | 83 ms | 54 |
| unexpected-party-low | 1.2 | 925 ms | 1550 ms | 12 |
| unexpected-party-medium | 0.6 | 1583 ms | 2650 ms | 8 |
| unexpected-party-high | 0.5 | 2083 ms | 2117 ms | 5 |
| roast-mutton | 2.0 | 417 ms | 983 ms | 19 |
| battle-of-five-armies | 3.1 | 283 ms | 567 ms | 30 |
| world-erebor | 13.1 | 83 ms | 100 ms | 118 |
| quest-of-erebor | 11.6 | 83 ms | 150 ms | 96 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| front-door | medium | 10 / 300 | 0.846 | 11,564 / 500,000 | 0.846 |
| unexpected-party-low | low | **261** / 150 ✗ | 0.641 | 66,040 / 300,000 | 0.641 |
| unexpected-party-medium | medium | **509** / 300 ✗ | 0.641 | 132,556 / 500,000 | 0.641 |
| unexpected-party-high | high | **512** / 400 ✗ | 0.641 | 132,616 / 750,000 | 0.641 |
| roast-mutton | medium | **516** / 300 ✗ | 0.615 | 124,512 / 500,000 | 0.615 |
| battle-of-five-armies | medium | **377** / 300 ✗ | 0.744 | 72,360 / 500,000 | 0.462 |
| world-erebor | medium | 20 / 300 | 0 | 38,946 / 500,000 | 0 |
| quest-of-erebor | medium | 37 / 300 | 0.821 | 39,018 / 500,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| front-door | 0.70 s (≤ 1 s) | 4.17 s (≤ 5 s) | 4.19 s |
| unexpected-party-low | 0.62 s (≤ 1 s) | 4.07 s | 14.09 s (≤ 15 s) |
| unexpected-party-medium | 0.66 s (≤ 1 s) | 4.10 s | 14.02 s (≤ 15 s) |
| unexpected-party-high | 0.64 s (≤ 1 s) | 4.23 s | 14.08 s (≤ 15 s) |
| roast-mutton | 0.61 s (≤ 1 s) | 3.86 s | 14.95 s (≤ 15 s) |
| battle-of-five-armies | 0.60 s (≤ 1 s) | 4.33 s | 12.37 s (≤ 15 s) |
| world-erebor | 0.56 s (≤ 1 s) | 4.06 s | 4.06 s |
| quest-of-erebor | 0.58 s (≤ 1 s) | 4.17 s | 4.17 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| front-door | 2 kB | 215 kB | 14 kB | 186 kB | – | 87 kB | 505 kB |
| unexpected-party-low | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| unexpected-party-medium | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| unexpected-party-high | 2 kB | 246 kB | 14 kB | 190 kB | 1,906 kB | 87 kB | 2,444 kB |
| roast-mutton | 2 kB | 246 kB | 14 kB | 188 kB | 2,137 kB | 87 kB | 2,673 kB |
| battle-of-five-armies | 2 kB | 243 kB | 14 kB | 190 kB | 1,509 kB | 87 kB | 2,046 kB |
| world-erebor | 2 kB | 221 kB | 14 kB | 186 kB | – | 87 kB | 510 kB |
| quest-of-erebor | 2 kB | 221 kB | 14 kB | 192 kB | – | 87 kB | 515 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| front-door | 20.8 | 50 ms | 83 ms | 59 |
| unexpected-party-low | 2.8 | 317 ms | 650 ms | 27 |
| unexpected-party-medium | 1.8 | 517 ms | 1067 ms | 16 |
| unexpected-party-high | 1.3 | 933 ms | 1200 ms | 12 |
| roast-mutton | 3.6 | 233 ms | 567 ms | 32 |
| battle-of-five-armies | 8.5 | 117 ms | 250 ms | 72 |
| world-erebor | 17.8 | 50 ms | 83 ms | 85 |
| quest-of-erebor | 12.7 | 83 ms | 150 ms | 98 |

### Console errors

None.

### Failures

- laptop · unexpected-party-low: 263 draw calls at t=0.538, over the low budget of 150
- laptop · unexpected-party-medium: 509 draw calls at t=0.538, over the medium budget of 300
- laptop · unexpected-party-high: 510 draw calls at t=0.538, over the high budget of 400
- laptop · roast-mutton: 516 draw calls at t=0.615, over the medium budget of 300
- laptop · battle-of-five-armies: 495 draw calls at t=0.718, over the medium budget of 300
- android-mid · unexpected-party-low: 261 draw calls at t=0.641, over the low budget of 150
- android-mid · unexpected-party-medium: 509 draw calls at t=0.641, over the medium budget of 300
- android-mid · unexpected-party-high: 512 draw calls at t=0.641, over the high budget of 400
- android-mid · roast-mutton: 516 draw calls at t=0.615, over the medium budget of 300
- android-mid · battle-of-five-armies: 377 draw calls at t=0.744, over the medium budget of 300
