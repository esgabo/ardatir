## Performance run, 2026-12-11 (0a1da9e with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | low | 138 / 150 | 0.974 | 89,222 / 300,000 | 0.974 |
| guests-of-beorn-medium | medium | 242 / 300 | 1 | 161,066 / 500,000 | 1 |
| guests-of-beorn-high | high | 242 / 400 | 1 | 161,066 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| guests-of-beorn-low | 0.57 s | 2.00 s | 2.00 s |
| guests-of-beorn-medium | 0.41 s | 1.82 s | 1.82 s |
| guests-of-beorn-high | 0.55 s | 2.58 s | 2.58 s |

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
| guests-of-beorn-low | 0.8 | 1375 ms | 1850 ms | 8 |
| guests-of-beorn-medium | 0.7 | 1733 ms | 2383 ms | 7 |
| guests-of-beorn-high | 0.6 | 1733 ms | 2733 ms | 6 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| guests-of-beorn-low | low | 143 / 150 | 0.974 | 89,434 / 300,000 | 0.974 |
| guests-of-beorn-medium | medium | 249 / 300 | 1 | 161,318 / 500,000 | 1 |
| guests-of-beorn-high | high | 252 / 400 | 1 | 161,378 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| guests-of-beorn-low | 1.18 s ⚠ (≤ 1 s) | 9.74 s | 9.77 s (≤ 15 s) |
| guests-of-beorn-medium | 1.22 s ⚠ (≤ 1 s) | 10.19 s | 10.19 s (≤ 15 s) |
| guests-of-beorn-high | 1.00 s (≤ 1 s) | 9.57 s | 9.57 s (≤ 15 s) |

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
| guests-of-beorn-low | 4.2 | 233 ms | 433 ms | 39 |
| guests-of-beorn-medium | 1.6 | 517 ms | 1267 ms | 16 |
| guests-of-beorn-high | 1.3 | 833 ms | 1167 ms | 13 |

### Console errors

None.

### Failures

None.
