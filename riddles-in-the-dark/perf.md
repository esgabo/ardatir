## Performance run, 2026-12-12 (e2016ec)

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
| riddles-in-the-dark-low | 0.32 s | 0.67 s | 0.67 s |
| riddles-in-the-dark-medium | 0.31 s | 0.92 s | 0.92 s |
| riddles-in-the-dark-high | 0.30 s | 0.76 s | 0.76 s |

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
| riddles-in-the-dark-low | 8.6 | 117 ms | 217 ms | 70 |
| riddles-in-the-dark-medium | 4.9 | 183 ms | 383 ms | 41 |
| riddles-in-the-dark-high | 4.4 | 200 ms | 450 ms | 40 |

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
| riddles-in-the-dark-low | 0.96 s (≤ 1 s) | 5.99 s | 6.00 s (≤ 15 s) |
| riddles-in-the-dark-medium | 1.05 s ⚠ (≤ 1 s) | 6.04 s | 6.05 s (≤ 15 s) |
| riddles-in-the-dark-high | 1.01 s ⚠ (≤ 1 s) | 5.87 s | 5.88 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 740 kB |
| riddles-in-the-dark-medium | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 740 kB |
| riddles-in-the-dark-high | 2 kB | 263 kB | 15 kB | 190 kB | 182 kB | 87 kB | 740 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | 17.2 | 50 ms | 117 ms | 82 |
| riddles-in-the-dark-medium | 6.8 | 133 ms | 300 ms | 56 |
| riddles-in-the-dark-high | 4.6 | 217 ms | 417 ms | 40 |

### Console errors

None.

### Failures

None.
