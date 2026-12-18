## Performance run, 2026-12-18 (bb6bdc3c with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | low | 40 / 150 | 0.385 | 37,767 / 300,000 | 0.385 |
| the-arkenstone-medium | medium | 72 / 300 | 0.615 | 60,294 / 500,000 | 0.385 |
| the-arkenstone-high | high | 72 / 400 | 0.615 | 60,294 / 750,000 | 0.385 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-arkenstone-low | 0.37 s | 1.12 s | 1.12 s |
| the-arkenstone-medium | 0.27 s | 0.97 s | 0.97 s |
| the-arkenstone-high | 0.32 s | 0.94 s | 0.94 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |
| the-arkenstone-medium | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |
| the-arkenstone-high | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-arkenstone-low | 1.8 | 467 ms | 883 ms | 19 |
| the-arkenstone-medium | 1.7 | 467 ms | 1217 ms | 15 |
| the-arkenstone-high | 1.6 | 508 ms | 967 ms | 15 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | low | 40 / 150 | 0.615 | 31,697 / 300,000 | 0.333 |
| the-arkenstone-medium | medium | 72 / 300 | 0.615 | 56,418 / 500,000 | 0.615 |
| the-arkenstone-high | high | 72 / 400 | 0.615 | 56,418 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-arkenstone-low | 0.98 s (≤ 1 s) | 7.43 s | 7.43 s (≤ 15 s) |
| the-arkenstone-medium | 0.96 s (≤ 1 s) | 7.36 s | 7.37 s (≤ 15 s) |
| the-arkenstone-high | 0.93 s (≤ 1 s) | 7.62 s | 7.63 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-arkenstone-low | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |
| the-arkenstone-medium | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |
| the-arkenstone-high | 2 kB | 265 kB | 15 kB | 190 kB | 373 kB | 87 kB | 932 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-arkenstone-low | 4.9 | 200 ms | 400 ms | 44 |
| the-arkenstone-medium | 2.4 | 358 ms | 700 ms | 22 |
| the-arkenstone-high | 1.6 | 517 ms | 1350 ms | 15 |

### Console errors

None.

### Failures

None.
