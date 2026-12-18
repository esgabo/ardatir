## Performance run, 2026-12-17 (bfedf32b)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-secret-door-low | low | 58 / 150 | 0.795 | 42,065 / 300,000 | 0.795 |
| the-secret-door-medium | medium | 91 / 300 | 0.795 | 80,662 / 500,000 | 0.795 |
| the-secret-door-high | high | 91 / 400 | 0.795 | 80,662 / 750,000 | 0.795 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-secret-door-low | 0.28 s | 0.60 s | 0.60 s |
| the-secret-door-medium | 0.24 s | 0.53 s | 0.54 s |
| the-secret-door-high | 0.22 s | 0.58 s | 0.58 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-secret-door-low | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |
| the-secret-door-medium | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |
| the-secret-door-high | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-secret-door-low | 8.7 | 117 ms | 217 ms | 72 |
| the-secret-door-medium | 5.7 | 167 ms | 333 ms | 47 |
| the-secret-door-high | 5.3 | 167 ms | 333 ms | 49 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-secret-door-low | low | 56 / 150 | 0.795 | 40,260 / 300,000 | 0.026 |
| the-secret-door-medium | medium | 89 / 300 | 0.795 | 78,232 / 500,000 | 0.795 |
| the-secret-door-high | high | 89 / 400 | 0.795 | 78,232 / 750,000 | 0.795 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-secret-door-low | 0.76 s (≤ 1 s) | 8.46 s | 8.46 s (≤ 15 s) |
| the-secret-door-medium | 0.72 s (≤ 1 s) | 8.54 s | 8.55 s (≤ 15 s) |
| the-secret-door-high | 0.72 s (≤ 1 s) | 8.50 s | 8.51 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-secret-door-low | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |
| the-secret-door-medium | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |
| the-secret-door-high | 2 kB | 265 kB | 15 kB | 191 kB | 793 kB | 87 kB | 1,353 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-secret-door-low | 15.9 | 67 ms | 117 ms | 95 |
| the-secret-door-medium | 6.4 | 150 ms | 300 ms | 52 |
| the-secret-door-high | 3.8 | 233 ms | 467 ms | 35 |

### Console errors

None.

### Failures

None.
