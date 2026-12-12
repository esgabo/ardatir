## Performance run, 2026-12-12 (e2016ec)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 67 / 150 | 0.487 | 30,794 / 300,000 | 0.487 |
| meeting-in-bree-medium | medium | 104 / 300 | 0.462 | 52,524 / 500,000 | 0.462 |
| meeting-in-bree-high | high | 105 / 400 | 0.462 | 52,524 / 750,000 | 0.462 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 0.45 s | 1.05 s | 1.06 s |
| meeting-in-bree-medium | 0.29 s | 0.66 s | 0.66 s |
| meeting-in-bree-high | 0.32 s | 0.86 s | 0.86 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |
| meeting-in-bree-medium | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 74 kB | 728 kB |
| meeting-in-bree-high | 2 kB | 263 kB | 15 kB | 188 kB | 185 kB | 87 kB | 741 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| meeting-in-bree-low | 1.6 | 800 ms | 1050 ms | 16 |
| meeting-in-bree-medium | 0.9 | 1142 ms | 1333 ms | 10 |
| meeting-in-bree-high | 1.0 | 692 ms | 1900 ms | 10 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 72 / 150 | 0.205 | 30,954 / 300,000 | 0.205 |
| meeting-in-bree-medium | medium | 113 / 300 | 0.205 | 52,744 / 500,000 | 0.205 |
| meeting-in-bree-high | high | 116 / 400 | 0.205 | 52,804 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 1.02 s ⚠ (≤ 1 s) | 6.04 s | 6.04 s (≤ 15 s) |
| meeting-in-bree-medium | 0.92 s (≤ 1 s) | 6.03 s | 6.05 s (≤ 15 s) |
| meeting-in-bree-high | 0.92 s (≤ 1 s) | 5.62 s | 5.63 s (≤ 15 s) |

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
| meeting-in-bree-low | 2.7 | 317 ms | 650 ms | 25 |
| meeting-in-bree-medium | 0.8 | 1242 ms | 1817 ms | 8 |
| meeting-in-bree-high | 0.6 | 1800 ms | 2100 ms | 7 |

### Console errors

None.

### Failures

None.
