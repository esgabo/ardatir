## Performance run, 2026-12-18 (6e4adf25 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 37 / 150 | 0 | 38,776 / 300,000 | 0 |
| the-auction-at-bag-end-medium | medium | 63 / 300 | 0 | 71,671 / 500,000 | 0 |
| the-auction-at-bag-end-high | high | 66 / 400 | 0 | 71,731 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.28 s | 0.53 s | 0.53 s |
| the-auction-at-bag-end-medium | 0.22 s | 0.50 s | 0.50 s |
| the-auction-at-bag-end-high | 0.27 s | 0.77 s | 0.77 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |
| the-auction-at-bag-end-medium | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |
| the-auction-at-bag-end-high | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 6.6 | 133 ms | 300 ms | 59 |
| the-auction-at-bag-end-medium | 4.3 | 200 ms | 450 ms | 38 |
| the-auction-at-bag-end-high | 2.1 | 383 ms | 750 ms | 21 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 35 / 150 | 0 | 38,576 / 300,000 | 0 |
| the-auction-at-bag-end-medium | medium | 61 / 300 | 0 | 71,471 / 500,000 | 0 |
| the-auction-at-bag-end-high | high | 64 / 400 | 0 | 71,531 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.89 s (≤ 1 s) | 6.54 s | 6.56 s (≤ 15 s) |
| the-auction-at-bag-end-medium | 0.77 s (≤ 1 s) | 6.80 s | 6.81 s (≤ 15 s) |
| the-auction-at-bag-end-high | 0.90 s (≤ 1 s) | 6.73 s | 6.74 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |
| the-auction-at-bag-end-medium | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |
| the-auction-at-bag-end-high | 2 kB | 265 kB | 15 kB | 189 kB | 265 kB | 87 kB | 823 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 3.4 | 267 ms | 517 ms | 29 |
| the-auction-at-bag-end-medium | 1.2 | 833 ms | 1500 ms | 13 |
| the-auction-at-bag-end-high | 0.7 | 1558 ms | 1617 ms | 7 |

### Console errors

None.

### Failures

None.
