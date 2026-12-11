## Performance run, 2026-12-11 (0a1da9e with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | low | 44 / 150 | 0.462 | 32,518 / 300,000 | 0.462 |
| return-to-rivendell-medium | medium | 76 / 300 | 0.462 | 61,526 / 500,000 | 0.462 |
| return-to-rivendell-high | high | 76 / 400 | 0.462 | 61,526 / 750,000 | 0.462 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| return-to-rivendell-low | 0.31 s | 0.82 s | 0.82 s |
| return-to-rivendell-medium | 0.24 s | 0.64 s | 0.64 s |
| return-to-rivendell-high | 0.31 s | 0.78 s | 0.78 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 87 kB | 851 kB |
| return-to-rivendell-medium | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 87 kB | 851 kB |
| return-to-rivendell-high | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 87 kB | 851 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2.7 | 317 ms | 650 ms | 24 |
| return-to-rivendell-medium | 3.2 | 217 ms | 667 ms | 29 |
| return-to-rivendell-high | 1.1 | 983 ms | 1133 ms | 11 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | low | 44 / 150 | 0.026 | 32,538 / 300,000 | 0 |
| return-to-rivendell-medium | medium | 77 / 300 | 0.051 | 61,546 / 500,000 | 0 |
| return-to-rivendell-high | high | 77 / 400 | 0 | 61,546 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| return-to-rivendell-low | 0.96 s (≤ 1 s) | 6.70 s | 6.73 s (≤ 15 s) |
| return-to-rivendell-medium | 0.96 s (≤ 1 s) | 7.12 s | 7.13 s (≤ 15 s) |
| return-to-rivendell-high | 0.77 s (≤ 1 s) | 6.32 s | 6.33 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 87 kB | 851 kB |
| return-to-rivendell-medium | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 87 kB | 851 kB |
| return-to-rivendell-high | 2 kB | 263 kB | 15 kB | 188 kB | 296 kB | 74 kB | 838 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2.8 | 325 ms | 683 ms | 25 |
| return-to-rivendell-medium | 2.1 | 367 ms | 883 ms | 20 |
| return-to-rivendell-high | 1.6 | 800 ms | 1250 ms | 15 |

### Console errors

None.

### Failures

None.
