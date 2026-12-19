## Performance run, 2026-12-19 (6dc94ab2)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorins-farewell-low | low | 28 / 150 | 0.385 | 33,813 / 300,000 | 0.154 |
| thorins-farewell-medium | medium | 48 / 300 | 0.385 | 56,884 / 500,000 | 0.513 |
| thorins-farewell-high | high | 48 / 400 | 0.385 | 56,884 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorins-farewell-low | 0.34 s | 1.65 s | 1.65 s |
| thorins-farewell-medium | 0.26 s | 0.91 s | 0.91 s |
| thorins-farewell-high | 0.28 s | 1.90 s | 1.90 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorins-farewell-low | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |
| thorins-farewell-medium | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |
| thorins-farewell-high | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorins-farewell-low | 1.9 | 433 ms | 900 ms | 17 |
| thorins-farewell-medium | 1.4 | 500 ms | 1450 ms | 15 |
| thorins-farewell-high | 1.6 | 500 ms | 1067 ms | 15 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorins-farewell-low | low | 28 / 150 | 0.897 | 31,617 / 300,000 | 0.154 |
| thorins-farewell-medium | medium | 47 / 300 | 0.897 | 56,872 / 500,000 | 0.513 |
| thorins-farewell-high | high | 47 / 400 | 0.897 | 56,872 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorins-farewell-low | 0.90 s (≤ 1 s) | 7.02 s | 7.04 s (≤ 15 s) |
| thorins-farewell-medium | 1.03 s ⚠ (≤ 1 s) | 7.23 s | 7.23 s (≤ 15 s) |
| thorins-farewell-high | 0.86 s (≤ 1 s) | 7.48 s | 7.49 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorins-farewell-low | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |
| thorins-farewell-medium | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |
| thorins-farewell-high | 2 kB | 279 kB | 15 kB | 190 kB | 352 kB | 87 kB | 925 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorins-farewell-low | 4.9 | 183 ms | 383 ms | 44 |
| thorins-farewell-medium | 2.1 | 367 ms | 850 ms | 18 |
| thorins-farewell-high | 1.0 | 1050 ms | 1667 ms | 11 |

### Console errors

None.

### Failures

None.
