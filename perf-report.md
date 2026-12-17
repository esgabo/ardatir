## Performance run, 2026-12-17 (e6ad09e9 with changes)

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
| welcome-at-lake-town-low | 0.38 s | 1.75 s | 1.75 s |
| welcome-at-lake-town-medium | 0.35 s | 1.66 s | 1.66 s |
| welcome-at-lake-town-high | 0.24 s | 0.84 s | 0.85 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |
| welcome-at-lake-town-medium | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |
| welcome-at-lake-town-high | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 1.3 | 583 ms | 1600 ms | 13 |
| welcome-at-lake-town-medium | 2.2 | 400 ms | 767 ms | 21 |
| welcome-at-lake-town-high | 3.0 | 283 ms | 567 ms | 28 |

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
| welcome-at-lake-town-low | 0.74 s (≤ 1 s) | 8.50 s | 8.50 s (≤ 15 s) |
| welcome-at-lake-town-medium | 0.72 s (≤ 1 s) | 8.65 s | 8.65 s (≤ 15 s) |
| welcome-at-lake-town-high | 0.72 s (≤ 1 s) | 9.26 s | 9.27 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |
| welcome-at-lake-town-medium | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |
| welcome-at-lake-town-high | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,318 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 9.9 | 100 ms | 183 ms | 89 |
| welcome-at-lake-town-medium | 4.7 | 183 ms | 367 ms | 41 |
| welcome-at-lake-town-high | 2.7 | 283 ms | 600 ms | 24 |

### Console errors

None.

### Failures

None.
