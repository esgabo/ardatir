## Performance run, 2026-12-17 (0c6f4ab3 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| not-at-home-low | low | 66 / 150 | 0.897 | 50,750 / 300,000 | 0.897 |
| not-at-home-medium | medium | 110 / 300 | 0.897 | 98,084 / 500,000 | 0.897 |
| not-at-home-high | high | 110 / 400 | 0.897 | 98,084 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| not-at-home-low | 0.30 s | 0.71 s | 0.71 s |
| not-at-home-medium | 0.24 s | 0.68 s | 0.68 s |
| not-at-home-high | 0.24 s | 0.61 s | 0.61 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 6.7 | 150 ms | 283 ms | 61 |
| not-at-home-medium | 5.2 | 183 ms | 350 ms | 47 |
| not-at-home-high | 5.3 | 200 ms | 367 ms | 43 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| not-at-home-low | low | 66 / 150 | 1 | 50,750 / 300,000 | 1 |
| not-at-home-medium | medium | 110 / 300 | 1 | 98,084 / 500,000 | 1 |
| not-at-home-high | high | 110 / 400 | 1 | 98,084 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| not-at-home-low | 0.75 s (≤ 1 s) | 9.41 s | 9.41 s (≤ 15 s) |
| not-at-home-medium | 0.74 s (≤ 1 s) | 9.50 s | 9.50 s (≤ 15 s) |
| not-at-home-high | 0.75 s (≤ 1 s) | 9.44 s | 9.44 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 191 kB | 963 kB | 87 kB | 1,523 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 12.0 | 83 ms | 150 ms | 98 |
| not-at-home-medium | 6.7 | 133 ms | 283 ms | 56 |
| not-at-home-high | 6.0 | 167 ms | 317 ms | 51 |

### Console errors

None.

### Failures

None.
