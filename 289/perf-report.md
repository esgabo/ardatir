## Performance run, 2026-12-11 (a260616 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | low | 16 / 150 | 0.744 | 23,058 / 300,000 | 0.744 |
| riddles-in-the-dark-medium | medium | 25 / 300 | 0.231 | 30,676 / 500,000 | 0.744 |
| riddles-in-the-dark-high | high | 25 / 400 | 0.231 | 30,676 / 750,000 | 0.744 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| riddles-in-the-dark-low | 0.50 s | 1.10 s | 1.10 s |
| riddles-in-the-dark-medium | 0.37 s | 0.96 s | 0.96 s |
| riddles-in-the-dark-high | 0.33 s | 0.72 s | 0.73 s |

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
| riddles-in-the-dark-low | 8.7 | 108 ms | 233 ms | 75 |
| riddles-in-the-dark-medium | 4.7 | 200 ms | 383 ms | 41 |
| riddles-in-the-dark-high | 10.6 | 100 ms | 183 ms | 95 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| riddles-in-the-dark-low | low | 16 / 150 | 0.744 | 23,058 / 300,000 | 0.744 |
| riddles-in-the-dark-medium | medium | 25 / 300 | 0.256 | 30,676 / 500,000 | 0.744 |
| riddles-in-the-dark-high | high | 25 / 400 | 0.256 | 30,676 / 750,000 | 0.744 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| riddles-in-the-dark-low | 0.73 s (≤ 1 s) | 5.28 s | 5.29 s (≤ 15 s) |
| riddles-in-the-dark-medium | 0.72 s (≤ 1 s) | 5.33 s | 5.33 s (≤ 15 s) |
| riddles-in-the-dark-high | 0.73 s (≤ 1 s) | 5.34 s | 5.35 s (≤ 15 s) |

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
| riddles-in-the-dark-low | 38.2 | 17 ms | 50 ms | 21 |
| riddles-in-the-dark-medium | 14.2 | 67 ms | 133 ms | 110 |
| riddles-in-the-dark-high | 8.3 | 117 ms | 217 ms | 67 |

### Console errors

None.

### Failures

None.
