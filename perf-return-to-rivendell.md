## Performance run, 2026-12-11 (fb0156b with changes)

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
| return-to-rivendell-low | 0.28 s | 0.50 s | 0.50 s |
| return-to-rivendell-medium | 0.23 s | 0.47 s | 0.47 s |
| return-to-rivendell-high | 0.23 s | 0.54 s | 0.54 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |
| return-to-rivendell-medium | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |
| return-to-rivendell-high | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| return-to-rivendell-low | 4.3 | 217 ms | 417 ms | 37 |
| return-to-rivendell-medium | 4.0 | 233 ms | 450 ms | 34 |
| return-to-rivendell-high | 3.7 | 233 ms | 467 ms | 32 |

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
| return-to-rivendell-low | 0.74 s (≤ 1 s) | 5.89 s | 5.89 s (≤ 15 s) |
| return-to-rivendell-medium | 0.72 s (≤ 1 s) | 6.02 s | 6.02 s (≤ 15 s) |
| return-to-rivendell-high | 0.72 s (≤ 1 s) | 5.93 s | 5.94 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |
| return-to-rivendell-medium | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |
| return-to-rivendell-high | 2 kB | 263 kB | 15 kB | 188 kB | 295 kB | 87 kB | 850 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| return-to-rivendell-low | 6.5 | 150 ms | 317 ms | 52 |
| return-to-rivendell-medium | 3.3 | 250 ms | 550 ms | 28 |
| return-to-rivendell-high | 1.6 | 817 ms | 1233 ms | 16 |

### Console errors

None.

### Failures

None.
