## Performance run, 2026-12-19 (b57f7a0a with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0.256 | 52,996 / 300,000 | 0.231 |
| the-auction-at-bag-end-medium | medium | 76 / 300 | 0.256 | 100,207 / 500,000 | 0.231 |
| the-auction-at-bag-end-high | high | 76 / 400 | 0.256 | 100,207 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.37 s | 1.75 s | 1.75 s |
| the-auction-at-bag-end-medium | 0.26 s | 1.74 s | 1.75 s |
| the-auction-at-bag-end-high | 0.28 s | 2.13 s | 2.13 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |
| the-auction-at-bag-end-medium | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |
| the-auction-at-bag-end-high | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 1.7 | 533 ms | 967 ms | 15 |
| the-auction-at-bag-end-medium | 1.7 | 500 ms | 1033 ms | 16 |
| the-auction-at-bag-end-high | 1.1 | 950 ms | 1067 ms | 11 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0 | 52,856 / 300,000 | 0 |
| the-auction-at-bag-end-medium | medium | 76 / 300 | 0 | 100,067 / 500,000 | 0 |
| the-auction-at-bag-end-high | high | 76 / 400 | 0 | 100,067 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.96 s (≤ 1 s) | 8.02 s | 8.02 s (≤ 15 s) |
| the-auction-at-bag-end-medium | 0.91 s (≤ 1 s) | 8.42 s | 8.43 s (≤ 15 s) |
| the-auction-at-bag-end-high | 0.90 s (≤ 1 s) | 7.79 s | 7.80 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |
| the-auction-at-bag-end-medium | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |
| the-auction-at-bag-end-high | 2 kB | 278 kB | 15 kB | 191 kB | 479 kB | 87 kB | 1,052 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | 2.5 | 333 ms | 683 ms | 22 |
| the-auction-at-bag-end-medium | 1.8 | 475 ms | 883 ms | 17 |
| the-auction-at-bag-end-high | 0.8 | 1450 ms | 1667 ms | 9 |

### Console errors

None.

### Failures

None.
