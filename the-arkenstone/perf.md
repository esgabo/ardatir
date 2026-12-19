## Performance run, 2026-12-19 (6dc94ab2)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | low | 27 / 150 | 0.385 | 40,447 / 300,000 | 0.385 |
| the-arkenstone-medium | medium | 46 / 300 | 0.615 | 65,654 / 500,000 | 0.385 |
| the-arkenstone-high | high | 46 / 400 | 0.615 | 65,654 / 750,000 | 0.385 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-arkenstone-low | 0.35 s | 1.63 s | 1.64 s |
| the-arkenstone-medium | 0.31 s | 1.05 s | 1.07 s |
| the-arkenstone-high | 0.26 s | 0.96 s | 0.96 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |
| the-arkenstone-medium | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |
| the-arkenstone-high | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-arkenstone-low | 2.1 | 417 ms | 817 ms | 19 |
| the-arkenstone-medium | 1.7 | 500 ms | 917 ms | 16 |
| the-arkenstone-high | 1.9 | 467 ms | 950 ms | 19 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | low | 27 / 150 | 0.615 | 34,377 / 300,000 | 0.359 |
| the-arkenstone-medium | medium | 46 / 300 | 0.615 | 61,778 / 500,000 | 0.615 |
| the-arkenstone-high | high | 46 / 400 | 0.615 | 61,778 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-arkenstone-low | 0.86 s (≤ 1 s) | 7.31 s | 7.33 s (≤ 15 s) |
| the-arkenstone-medium | 0.89 s (≤ 1 s) | 7.30 s | 7.31 s (≤ 15 s) |
| the-arkenstone-high | 0.88 s (≤ 1 s) | 7.25 s | 7.26 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |
| the-arkenstone-medium | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |
| the-arkenstone-high | 2 kB | 279 kB | 15 kB | 190 kB | 386 kB | 87 kB | 959 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-arkenstone-low | 5.1 | 192 ms | 417 ms | 42 |
| the-arkenstone-medium | 2.7 | 317 ms | 617 ms | 25 |
| the-arkenstone-high | 1.8 | 458 ms | 1283 ms | 16 |

### Console errors

None.

### Failures

None.
