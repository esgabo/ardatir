## Performance run, 2026-12-11 (b987ebe with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 56 / 150 | 0.385 | 28,970 / 300,000 | 0.385 |
| meeting-in-bree-medium | medium | 89 / 300 | 0.308 | 50,002 / 500,000 | 0.308 |
| meeting-in-bree-high | high | 89 / 400 | 0.256 | 50,002 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 0.37 s | 0.87 s | 0.87 s |
| meeting-in-bree-medium | 0.32 s | 0.74 s | 0.74 s |
| meeting-in-bree-high | 0.26 s | 0.56 s | 0.57 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |
| meeting-in-bree-medium | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |
| meeting-in-bree-high | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| meeting-in-bree-low | 1.5 | 717 ms | 1067 ms | 15 |
| meeting-in-bree-medium | 2.7 | 283 ms | 767 ms | 23 |
| meeting-in-bree-high | 1.4 | 617 ms | 1150 ms | 13 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | low | 62 / 150 | 0.256 | 29,130 / 300,000 | 0.256 |
| meeting-in-bree-medium | medium | 98 / 300 | 0.256 | 50,222 / 500,000 | 0.256 |
| meeting-in-bree-high | high | 104 / 400 | 0.256 | 50,342 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| meeting-in-bree-low | 0.74 s (≤ 1 s) | 5.99 s | 6.01 s (≤ 15 s) |
| meeting-in-bree-medium | 0.94 s (≤ 1 s) | 5.86 s | 5.87 s (≤ 15 s) |
| meeting-in-bree-high | 1.01 s ⚠ (≤ 1 s) | 6.40 s | 6.40 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| meeting-in-bree-low | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |
| meeting-in-bree-medium | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |
| meeting-in-bree-high | 2 kB | 263 kB | 15 kB | 188 kB | 175 kB | 87 kB | 731 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| meeting-in-bree-low | 5.4 | 167 ms | 333 ms | 48 |
| meeting-in-bree-medium | 2.9 | 317 ms | 667 ms | 24 |
| meeting-in-bree-high | 1.2 | 917 ms | 1033 ms | 12 |

### Console errors

None.

### Failures

None.
