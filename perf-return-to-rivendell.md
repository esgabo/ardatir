## Performance run, 2026-12-11 (fa20bf6 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | low | 50 / 150 | 0.462 | 33,862 / 300,000 | 0.462 |
| return-to-rivendell-medium | medium | 88 / 300 | 0.462 | 64,214 / 500,000 | 0.462 |
| return-to-rivendell-high | high | 88 / 400 | 0.462 | 64,214 / 750,000 | 0.462 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| return-to-rivendell-low | 0.37 s | 0.90 s | 0.90 s |
| return-to-rivendell-medium | 0.29 s | 0.66 s | 0.66 s |
| return-to-rivendell-high | 0.28 s | 0.85 s | 0.86 s |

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
| return-to-rivendell-low | 1.7 | 483 ms | 917 ms | 16 |
| return-to-rivendell-medium | 1.5 | 583 ms | 1350 ms | 16 |
| return-to-rivendell-high | 1.4 | 842 ms | 1000 ms | 14 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| return-to-rivendell-low | low | 50 / 150 | 0.026 | 33,882 / 300,000 | 0 |
| return-to-rivendell-medium | medium | 89 / 300 | 0.051 | 64,234 / 500,000 | 0 |
| return-to-rivendell-high | high | 89 / 400 | 0 | 64,234 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| return-to-rivendell-low | 0.85 s (≤ 1 s) | 6.57 s | 6.58 s (≤ 15 s) |
| return-to-rivendell-medium | 0.93 s (≤ 1 s) | 7.09 s | 7.10 s (≤ 15 s) |
| return-to-rivendell-high | 0.85 s (≤ 1 s) | 6.98 s | 6.98 s (≤ 15 s) |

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
| return-to-rivendell-low | 3.4 | 283 ms | 550 ms | 30 |
| return-to-rivendell-medium | 1.2 | 908 ms | 1433 ms | 12 |
| return-to-rivendell-high | 0.8 | 1367 ms | 1500 ms | 9 |

### Console errors

None.

### Failures

None.
