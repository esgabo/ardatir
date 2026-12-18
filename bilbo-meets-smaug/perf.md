## Performance run, 2026-12-18 (097449a1)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | low | 30 / 150 | 0.256 | 34,228 / 300,000 | 0.41 |
| bilbo-meets-smaug-medium | medium | 46 / 300 | 0 | 50,676 / 500,000 | 0.41 |
| bilbo-meets-smaug-high | high | 49 / 400 | 0 | 50,736 / 750,000 | 0.41 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-meets-smaug-low | 0.29 s | 0.60 s | 0.61 s |
| bilbo-meets-smaug-medium | 0.22 s | 0.50 s | 0.50 s |
| bilbo-meets-smaug-high | 0.22 s | 0.59 s | 0.59 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |
| bilbo-meets-smaug-medium | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |
| bilbo-meets-smaug-high | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | 11.1 | 83 ms | 183 ms | 92 |
| bilbo-meets-smaug-medium | 8.5 | 117 ms | 250 ms | 70 |
| bilbo-meets-smaug-high | 7.8 | 117 ms | 267 ms | 59 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | low | 30 / 150 | 0.256 | 34,144 / 300,000 | 0.41 |
| bilbo-meets-smaug-medium | medium | 45 / 300 | 0 | 50,592 / 500,000 | 0.41 |
| bilbo-meets-smaug-high | high | 48 / 400 | 0 | 50,652 / 750,000 | 0.41 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-meets-smaug-low | 0.74 s (≤ 1 s) | 6.14 s | 6.14 s (≤ 15 s) |
| bilbo-meets-smaug-medium | 0.74 s (≤ 1 s) | 6.23 s | 6.24 s (≤ 15 s) |
| bilbo-meets-smaug-high | 0.74 s (≤ 1 s) | 6.23 s | 6.24 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |
| bilbo-meets-smaug-medium | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |
| bilbo-meets-smaug-high | 2 kB | 265 kB | 15 kB | 190 kB | 317 kB | 87 kB | 876 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-meets-smaug-low | 22.2 | 50 ms | 83 ms | 57 |
| bilbo-meets-smaug-medium | 10.3 | 100 ms | 200 ms | 92 |
| bilbo-meets-smaug-high | 6.3 | 150 ms | 300 ms | 50 |

### Console errors

None.

### Failures

None.
