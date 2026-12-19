## Performance run, 2026-12-19 (fa6a80f0 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0.256 | 53,104 / 300,000 | 0.231 |
| the-auction-at-bag-end-medium | medium | 76 / 300 | 0.256 | 100,423 / 500,000 | 0.231 |
| the-auction-at-bag-end-high | high | 76 / 400 | 0.256 | 100,423 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.31 s | 1.73 s | 1.74 s |
| the-auction-at-bag-end-medium | 0.32 s | 1.71 s | 1.71 s |
| the-auction-at-bag-end-high | 0.30 s | 2.03 s | 2.03 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |
| the-auction-at-bag-end-medium | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |
| the-auction-at-bag-end-high | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2.3 | 400 ms | 750 ms | 21 |
| the-auction-at-bag-end-medium | 1.6 | 625 ms | 883 ms | 16 |
| the-auction-at-bag-end-high | 1.6 | 517 ms | 1283 ms | 15 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0 | 52,964 / 300,000 | 0 |
| the-auction-at-bag-end-medium | medium | 76 / 300 | 0 | 100,283 / 500,000 | 0 |
| the-auction-at-bag-end-high | high | 76 / 400 | 0 | 100,283 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.89 s (≤ 1 s) | 8.30 s | 8.31 s (≤ 15 s) |
| the-auction-at-bag-end-medium | 0.90 s (≤ 1 s) | 8.44 s | 8.45 s (≤ 15 s) |
| the-auction-at-bag-end-high | 0.93 s (≤ 1 s) | 8.59 s | 8.60 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |
| the-auction-at-bag-end-medium | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |
| the-auction-at-bag-end-high | 2 kB | 279 kB | 15 kB | 191 kB | 585 kB | 87 kB | 1,159 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 3.0 | 292 ms | 567 ms | 27 |
| the-auction-at-bag-end-medium | 1.1 | 1008 ms | 1617 ms | 12 |
| the-auction-at-bag-end-high | 0.7 | 1625 ms | 1700 ms | 8 |

### Console errors

None.

### Failures

None.
