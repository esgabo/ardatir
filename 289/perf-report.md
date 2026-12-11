## Performance run, 2026-12-11 (4d1f300 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | low | 15 / 150 | 0.231 | 22,580 / 300,000 | 0.846 |
| riddles-in-the-dark-medium | medium | 25 / 300 | 0.231 | 30,252 / 500,000 | 0.846 |
| riddles-in-the-dark-high | high | 25 / 400 | 0.231 | 30,252 / 750,000 | 0.846 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| riddles-in-the-dark-low | 0.29 s | 0.52 s | 0.52 s |
| riddles-in-the-dark-medium | 0.23 s | 0.44 s | 0.44 s |
| riddles-in-the-dark-high | 0.22 s | 0.44 s | 0.44 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |
| riddles-in-the-dark-medium | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |
| riddles-in-the-dark-high | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 20.7 | 50 ms | 100 ms | 57 |
| riddles-in-the-dark-medium | 11.8 | 83 ms | 167 ms | 98 |
| riddles-in-the-dark-high | 10.8 | 100 ms | 167 ms | 88 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | low | 15 / 150 | 0.256 | 22,580 / 300,000 | 0.846 |
| riddles-in-the-dark-medium | medium | 25 / 300 | 0.256 | 30,252 / 500,000 | 0.846 |
| riddles-in-the-dark-high | high | 25 / 400 | 0.256 | 30,252 / 750,000 | 0.846 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| riddles-in-the-dark-low | 0.74 s (≤ 1 s) | 5.28 s | 5.29 s (≤ 15 s) |
| riddles-in-the-dark-medium | 0.74 s (≤ 1 s) | 5.30 s | 5.31 s (≤ 15 s) |
| riddles-in-the-dark-high | 0.73 s (≤ 1 s) | 5.26 s | 5.26 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |
| riddles-in-the-dark-medium | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |
| riddles-in-the-dark-high | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 739 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 40.3 | 17 ms | 50 ms | 13 |
| riddles-in-the-dark-medium | 13.8 | 67 ms | 150 ms | 103 |
| riddles-in-the-dark-high | 8.1 | 117 ms | 233 ms | 69 |

### Console errors

None.

### Failures

None.
