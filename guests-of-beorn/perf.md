## Performance run, 2026-12-11 (aa4a037 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | low | 95 / 150 | 0.974 | 89,222 / 300,000 | 0.974 |
| guests-of-beorn-medium | medium | 156 / 300 | 1 | 161,066 / 500,000 | 1 |
| guests-of-beorn-high | high | 156 / 400 | 1 | 161,066 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| guests-of-beorn-low | 0.28 s | 0.58 s | 0.58 s |
| guests-of-beorn-medium | 0.22 s | 0.58 s | 0.58 s |
| guests-of-beorn-high | 0.23 s | 0.62 s | 0.62 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |
| guests-of-beorn-medium | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |
| guests-of-beorn-high | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| guests-of-beorn-low | 4.3 | 217 ms | 433 ms | 34 |
| guests-of-beorn-medium | 3.0 | 283 ms | 550 ms | 28 |
| guests-of-beorn-high | 2.8 | 300 ms | 600 ms | 27 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | low | 100 / 150 | 0.974 | 89,434 / 300,000 | 0.974 |
| guests-of-beorn-medium | medium | 163 / 300 | 1 | 161,318 / 500,000 | 1 |
| guests-of-beorn-high | high | 166 / 400 | 1 | 161,378 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| guests-of-beorn-low | 0.73 s (≤ 1 s) | 8.83 s | 8.84 s (≤ 15 s) |
| guests-of-beorn-medium | 0.73 s (≤ 1 s) | 8.94 s | 8.94 s (≤ 15 s) |
| guests-of-beorn-high | 0.72 s (≤ 1 s) | 8.99 s | 9.00 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |
| guests-of-beorn-medium | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |
| guests-of-beorn-high | 2 kB | 263 kB | 15 kB | 192 kB | 866 kB | 87 kB | 1,424 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| guests-of-beorn-low | 9.4 | 100 ms | 233 ms | 75 |
| guests-of-beorn-medium | 4.6 | 200 ms | 417 ms | 42 |
| guests-of-beorn-high | 2.5 | 308 ms | 600 ms | 24 |

### Console errors

None.

### Failures

None.
