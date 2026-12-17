## Performance run, 2026-12-17 (c8929a7c with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-secret-door-low | low | 53 / 150 | 0.795 | 41,977 / 300,000 | 0.795 |
| the-secret-door-medium | medium | 84 / 300 | 0.795 | 80,546 / 500,000 | 0.795 |
| the-secret-door-high | high | 84 / 400 | 0.795 | 80,546 / 750,000 | 0.795 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-secret-door-low | 0.30 s | 0.58 s | 0.58 s |
| the-secret-door-medium | 0.25 s | 0.56 s | 0.56 s |
| the-secret-door-high | 0.27 s | 0.61 s | 0.61 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-secret-door-low | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |
| the-secret-door-medium | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |
| the-secret-door-high | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-secret-door-low | 8.4 | 117 ms | 233 ms | 70 |
| the-secret-door-medium | 5.6 | 167 ms | 333 ms | 49 |
| the-secret-door-high | 5.0 | 183 ms | 367 ms | 44 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-secret-door-low | low | 51 / 150 | 0.795 | 40,172 / 300,000 | 0 |
| the-secret-door-medium | medium | 82 / 300 | 0.795 | 78,116 / 500,000 | 0.795 |
| the-secret-door-high | high | 82 / 400 | 0.795 | 78,116 / 750,000 | 0.795 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-secret-door-low | 0.75 s (≤ 1 s) | 8.16 s | 8.17 s (≤ 15 s) |
| the-secret-door-medium | 0.74 s (≤ 1 s) | 8.20 s | 8.20 s (≤ 15 s) |
| the-secret-door-high | 0.75 s (≤ 1 s) | 8.25 s | 8.25 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-secret-door-low | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |
| the-secret-door-medium | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |
| the-secret-door-high | 2 kB | 264 kB | 15 kB | 191 kB | 730 kB | 87 kB | 1,289 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-secret-door-low | 15.3 | 67 ms | 117 ms | 109 |
| the-secret-door-medium | 5.7 | 150 ms | 317 ms | 49 |
| the-secret-door-high | 3.7 | 233 ms | 717 ms | 32 |

### Console errors

None.

### Failures

None.
