## Performance run, 2026-12-17 (bfedf32b)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | low | 100 / 150 | 0.282 | 61,748 / 300,000 | 0.282 |
| barrels-out-of-bond-medium | medium | 162 / 300 | 0.282 | 106,486 / 500,000 | 0.282 |
| barrels-out-of-bond-high | high | 162 / 400 | 0.282 | 106,486 / 750,000 | 0.282 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| barrels-out-of-bond-low | 0.29 s | 0.76 s | 0.76 s |
| barrels-out-of-bond-medium | 0.24 s | 0.65 s | 0.65 s |
| barrels-out-of-bond-high | 0.23 s | 0.88 s | 0.88 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |
| barrels-out-of-bond-medium | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |
| barrels-out-of-bond-high | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | 1.7 | 442 ms | 867 ms | 18 |
| barrels-out-of-bond-medium | 1.8 | 417 ms | 933 ms | 19 |
| barrels-out-of-bond-high | 1.8 | 417 ms | 1233 ms | 16 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | low | 91 / 150 | 0.333 | 59,914 / 300,000 | 0.359 |
| barrels-out-of-bond-medium | medium | 153 / 300 | 0.333 | 103,788 / 500,000 | 0.359 |
| barrels-out-of-bond-high | high | 153 / 400 | 0.333 | 103,788 / 750,000 | 0.359 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| barrels-out-of-bond-low | 0.75 s (≤ 1 s) | 8.57 s | 8.58 s (≤ 15 s) |
| barrels-out-of-bond-medium | 0.72 s (≤ 1 s) | 8.72 s | 8.72 s (≤ 15 s) |
| barrels-out-of-bond-high | 0.74 s (≤ 1 s) | 8.76 s | 8.77 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |
| barrels-out-of-bond-medium | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |
| barrels-out-of-bond-high | 2 kB | 265 kB | 15 kB | 193 kB | 739 kB | 87 kB | 1,301 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| barrels-out-of-bond-low | 5.2 | 183 ms | 350 ms | 45 |
| barrels-out-of-bond-medium | 2.4 | 333 ms | 667 ms | 22 |
| barrels-out-of-bond-high | 1.1 | 1017 ms | 1050 ms | 11 |

### Console errors

None.

### Failures

None.
