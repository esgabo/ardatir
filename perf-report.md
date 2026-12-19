## Performance run, 2026-12-19 (b845efd0 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0.256 | 53,034 / 300,000 | 0.231 |
| the-auction-at-bag-end-medium | medium | 77 / 300 | 0.256 | 100,327 / 500,000 | 0.231 |
| the-auction-at-bag-end-high | high | 77 / 400 | 0.256 | 100,327 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.28 s | 0.58 s | 0.58 s |
| the-auction-at-bag-end-medium | 0.22 s | 0.53 s | 0.53 s |
| the-auction-at-bag-end-high | 0.22 s | 0.70 s | 0.70 s |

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
| the-auction-at-bag-end-low | 3.9 | 233 ms | 450 ms | 36 |
| the-auction-at-bag-end-medium | 3.3 | 267 ms | 500 ms | 30 |
| the-auction-at-bag-end-high | 3.2 | 267 ms | 517 ms | 29 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-auction-at-bag-end-low | low | 43 / 150 | 0 | 52,822 / 300,000 | 0 |
| the-auction-at-bag-end-medium | medium | 77 / 300 | 0 | 100,115 / 500,000 | 0 |
| the-auction-at-bag-end-high | high | 77 / 400 | 0 | 100,115 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-auction-at-bag-end-low | 0.74 s (≤ 1 s) | 7.14 s | 7.14 s (≤ 15 s) |
| the-auction-at-bag-end-medium | 0.73 s (≤ 1 s) | 7.24 s | 7.24 s (≤ 15 s) |
| the-auction-at-bag-end-high | 0.71 s (≤ 1 s) | 7.21 s | 7.21 s (≤ 15 s) |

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
| the-auction-at-bag-end-low | 5.9 | 167 ms | 317 ms | 48 |
| the-auction-at-bag-end-medium | 2.6 | 300 ms | 600 ms | 25 |
| the-auction-at-bag-end-high | 1.3 | 892 ms | 1317 ms | 14 |

### Console errors

None.

### Failures

None.
