## Performance run, 2026-12-11 (38ea04f)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 57 / 150 | 0.487 | 30,450 / 300,000 | 0.487 |
| meeting-in-bree-medium | medium | 89 / 300 | 0.462 | 52,180 / 500,000 | 0.462 |
| meeting-in-bree-high | high | 90 / 400 | 0.462 | 52,180 / 750,000 | 0.462 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 0.29 s | 0.51 s | 0.51 s |
| meeting-in-bree-medium | 0.35 s | 1.02 s | 1.03 s |
| meeting-in-bree-high | 0.34 s | 0.93 s | 0.93 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |
| meeting-in-bree-medium | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |
| meeting-in-bree-high | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2.5 | 317 ms | 817 ms | 25 |
| meeting-in-bree-medium | 0.8 | 1408 ms | 2067 ms | 8 |
| meeting-in-bree-high | 0.7 | 1475 ms | 2433 ms | 8 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 62 / 150 | 0.205 | 30,610 / 300,000 | 0.205 |
| meeting-in-bree-medium | medium | 98 / 300 | 0.205 | 52,400 / 500,000 | 0.205 |
| meeting-in-bree-high | high | 101 / 400 | 0.205 | 52,460 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 1.00 s (≤ 1 s) | 6.49 s | 6.51 s (≤ 15 s) |
| meeting-in-bree-medium | 0.74 s (≤ 1 s) | 5.58 s | 5.58 s (≤ 15 s) |
| meeting-in-bree-high | 0.97 s (≤ 1 s) | 6.40 s | 6.41 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |
| meeting-in-bree-medium | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |
| meeting-in-bree-high | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| meeting-in-bree-low | 3.5 | 233 ms | 650 ms | 31 |
| meeting-in-bree-medium | 1.2 | 883 ms | 1217 ms | 13 |
| meeting-in-bree-high | 0.6 | 1825 ms | 2133 ms | 6 |

### Console errors

None.

### Failures

None.
