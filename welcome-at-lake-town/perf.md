## Performance run, 2026-12-17 (bfedf32b)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | low | 108 / 150 | 0.641 | 90,462 / 300,000 | 0.256 |
| welcome-at-lake-town-medium | medium | 182 / 300 | 0.256 | 158,056 / 500,000 | 0.256 |
| welcome-at-lake-town-high | high | 182 / 400 | 0.256 | 158,056 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| welcome-at-lake-town-low | 0.29 s | 0.66 s | 0.66 s |
| welcome-at-lake-town-medium | 0.24 s | 0.64 s | 0.64 s |
| welcome-at-lake-town-high | 0.23 s | 0.77 s | 0.78 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |
| welcome-at-lake-town-medium | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |
| welcome-at-lake-town-high | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 3.6 | 250 ms | 500 ms | 33 |
| welcome-at-lake-town-medium | 3.3 | 267 ms | 533 ms | 30 |
| welcome-at-lake-town-high | 2.8 | 283 ms | 583 ms | 28 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | low | 107 / 150 | 0.564 | 86,250 / 300,000 | 0.564 |
| welcome-at-lake-town-medium | medium | 181 / 300 | 0.564 | 151,630 / 500,000 | 0.564 |
| welcome-at-lake-town-high | high | 181 / 400 | 0.564 | 151,630 / 750,000 | 0.564 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| welcome-at-lake-town-low | 0.72 s (≤ 1 s) | 8.51 s | 8.52 s (≤ 15 s) |
| welcome-at-lake-town-medium | 0.74 s (≤ 1 s) | 8.61 s | 8.62 s (≤ 15 s) |
| welcome-at-lake-town-high | 0.73 s (≤ 1 s) | 8.71 s | 8.71 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |
| welcome-at-lake-town-medium | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |
| welcome-at-lake-town-high | 2 kB | 265 kB | 15 kB | 193 kB | 758 kB | 87 kB | 1,319 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 10.0 | 100 ms | 200 ms | 86 |
| welcome-at-lake-town-medium | 5.0 | 183 ms | 350 ms | 45 |
| welcome-at-lake-town-high | 3.0 | 283 ms | 550 ms | 26 |

### Console errors

None.

### Failures

None.
