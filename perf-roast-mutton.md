## Performance run, 2026-12-08 (67e9149 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| roast-mutton-low | low | 117 / 150 | 0.615 | 62,294 / 300,000 | 0.615 |
| roast-mutton-medium | medium | 212 / 300 | 0.615 | 124,512 / 500,000 | 0.615 |
| roast-mutton-high | high | 215 / 400 | 0.615 | 124,572 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| roast-mutton-low | 0.44 s | 0.77 s | 0.77 s |
| roast-mutton-medium | 0.23 s | 0.63 s | 0.63 s |
| roast-mutton-high | 0.25 s | 0.65 s | 0.65 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| roast-mutton-low | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| roast-mutton-medium | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| roast-mutton-high | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| roast-mutton-low | 4.6 | 217 ms | 417 ms | 42 |
| roast-mutton-medium | 3.6 | 250 ms | 517 ms | 32 |
| roast-mutton-high | 3.4 | 267 ms | 567 ms | 27 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| roast-mutton-low | low | 117 / 150 | 0.615 | 62,294 / 300,000 | 0.615 |
| roast-mutton-medium | medium | 212 / 300 | 0.615 | 124,512 / 500,000 | 0.615 |
| roast-mutton-high | high | 215 / 400 | 0.615 | 124,572 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| roast-mutton-low | 0.94 s (≤ 1 s) | 15.43 s | 15.44 s ⚠ (≤ 15 s) |
| roast-mutton-medium | 1.39 s ⚠ (≤ 1 s) | 15.89 s | 15.90 s ⚠ (≤ 15 s) |
| roast-mutton-high | 0.77 s (≤ 1 s) | 15.63 s | 15.64 s ⚠ (≤ 15 s) |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| roast-mutton-low | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| roast-mutton-medium | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |
| roast-mutton-high | 2 kB | 254 kB | 15 kB | 188 kB | 2,137 kB | 87 kB | 2,683 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| roast-mutton-low | 8.5 | 117 ms | 233 ms | 73 |
| roast-mutton-medium | 6.9 | 133 ms | 350 ms | 60 |
| roast-mutton-high | 2.7 | 292 ms | 917 ms | 27 |

### Console errors

None.

### Failures

None.
