## Performance run, 2026-12-18 (097449a1)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| after-the-fire-low | low | 50 / 150 | 0 | 32,858 / 300,000 | 0.846 |
| after-the-fire-medium | medium | 89 / 300 | 0 | 56,972 / 500,000 | 0.872 |
| after-the-fire-high | high | 95 / 400 | 0 | 56,972 / 750,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| after-the-fire-low | 0.28 s | 0.59 s | 0.59 s |
| after-the-fire-medium | 0.23 s | 0.53 s | 0.53 s |
| after-the-fire-high | 0.23 s | 0.69 s | 0.69 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| after-the-fire-low | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |
| after-the-fire-medium | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |
| after-the-fire-high | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| after-the-fire-low | 4.2 | 233 ms | 433 ms | 37 |
| after-the-fire-medium | 3.8 | 250 ms | 483 ms | 33 |
| after-the-fire-high | 3.4 | 250 ms | 517 ms | 31 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| after-the-fire-low | low | 50 / 150 | 0 | 32,858 / 300,000 | 0.846 |
| after-the-fire-medium | medium | 89 / 300 | 0 | 56,972 / 500,000 | 0.872 |
| after-the-fire-high | high | 95 / 400 | 0 | 56,972 / 750,000 | 0.872 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| after-the-fire-low | 0.74 s (≤ 1 s) | 5.97 s | 5.97 s (≤ 15 s) |
| after-the-fire-medium | 0.72 s (≤ 1 s) | 6.10 s | 6.11 s (≤ 15 s) |
| after-the-fire-high | 0.75 s (≤ 1 s) | 6.10 s | 6.10 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| after-the-fire-low | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |
| after-the-fire-medium | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |
| after-the-fire-high | 2 kB | 265 kB | 15 kB | 190 kB | 255 kB | 87 kB | 815 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| after-the-fire-low | 12.3 | 83 ms | 150 ms | 110 |
| after-the-fire-medium | 6.5 | 150 ms | 283 ms | 59 |
| after-the-fire-high | 0.8 | 1258 ms | 1650 ms | 8 |

### Console errors

None.

### Failures

None.
