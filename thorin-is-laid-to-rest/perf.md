## Performance run, 2026-12-19 (6dc94ab2)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | low | 51 / 150 | 0.359 | 41,202 / 300,000 | 0.359 |
| thorin-is-laid-to-rest-medium | medium | 85 / 300 | 0.359 | 79,022 / 500,000 | 0.359 |
| thorin-is-laid-to-rest-high | high | 85 / 400 | 0.359 | 79,022 / 750,000 | 0.359 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 0.33 s | 1.72 s | 1.73 s |
| thorin-is-laid-to-rest-medium | 0.31 s | 1.55 s | 1.55 s |
| thorin-is-laid-to-rest-high | 0.37 s | 1.88 s | 1.89 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |
| thorin-is-laid-to-rest-medium | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |
| thorin-is-laid-to-rest-high | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 2.2 | 400 ms | 850 ms | 19 |
| thorin-is-laid-to-rest-medium | 1.6 | 642 ms | 983 ms | 15 |
| thorin-is-laid-to-rest-high | 1.6 | 517 ms | 1400 ms | 14 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | low | 51 / 150 | 0.615 | 41,202 / 300,000 | 0.615 |
| thorin-is-laid-to-rest-medium | medium | 85 / 300 | 0.615 | 79,022 / 500,000 | 0.615 |
| thorin-is-laid-to-rest-high | high | 85 / 400 | 0.615 | 79,022 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 0.96 s (≤ 1 s) | 8.32 s | 8.33 s (≤ 15 s) |
| thorin-is-laid-to-rest-medium | 0.85 s (≤ 1 s) | 8.51 s | 8.52 s (≤ 15 s) |
| thorin-is-laid-to-rest-high | 0.87 s (≤ 1 s) | 8.58 s | 8.59 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |
| thorin-is-laid-to-rest-medium | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |
| thorin-is-laid-to-rest-high | 2 kB | 266 kB | 15 kB | 190 kB | 686 kB | 87 kB | 1,246 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 5.9 | 150 ms | 333 ms | 48 |
| thorin-is-laid-to-rest-medium | 2.2 | 367 ms | 700 ms | 21 |
| thorin-is-laid-to-rest-high | 1.4 | 758 ms | 1083 ms | 14 |

### Console errors

None.

### Failures

None.
