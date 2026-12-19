## Performance run, 2026-12-19 (6dc94ab2)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | low | 77 / 150 | 0.667 | 90,464 / 300,000 | 0.897 |
| the-parley-at-the-gate-medium | medium | 128 / 300 | 0.667 | 176,468 / 500,000 | 0.897 |
| the-parley-at-the-gate-high | high | 128 / 400 | 0.667 | 176,468 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-parley-at-the-gate-low | 0.34 s | 1.73 s | 1.75 s |
| the-parley-at-the-gate-medium | 0.28 s | 1.66 s | 1.66 s |
| the-parley-at-the-gate-high | 0.31 s | 2.15 s | 2.15 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |
| the-parley-at-the-gate-medium | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |
| the-parley-at-the-gate-high | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | 2.5 | 350 ms | 667 ms | 23 |
| the-parley-at-the-gate-medium | 2.0 | 433 ms | 917 ms | 17 |
| the-parley-at-the-gate-high | 1.6 | 625 ms | 1467 ms | 15 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | low | 76 / 150 | 0.667 | 88,708 / 300,000 | 0.667 |
| the-parley-at-the-gate-medium | medium | 127 / 300 | 0.667 | 172,670 / 500,000 | 0.667 |
| the-parley-at-the-gate-high | high | 127 / 400 | 0.667 | 172,670 / 750,000 | 0.667 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-parley-at-the-gate-low | 0.92 s (≤ 1 s) | 10.09 s | 10.10 s (≤ 15 s) |
| the-parley-at-the-gate-medium | 0.94 s (≤ 1 s) | 10.62 s | 10.64 s (≤ 15 s) |
| the-parley-at-the-gate-high | 0.87 s (≤ 1 s) | 10.41 s | 10.42 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |
| the-parley-at-the-gate-medium | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |
| the-parley-at-the-gate-high | 2 kB | 279 kB | 15 kB | 192 kB | 962 kB | 87 kB | 1,537 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-parley-at-the-gate-low | 6.5 | 150 ms | 267 ms | 56 |
| the-parley-at-the-gate-medium | 3.0 | 300 ms | 550 ms | 28 |
| the-parley-at-the-gate-high | 2.6 | 333 ms | 733 ms | 25 |

### Console errors

None.

### Failures

None.
