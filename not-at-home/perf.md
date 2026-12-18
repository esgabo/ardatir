## Performance run, 2026-12-18 (unknown commit)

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
| not-at-home-low | 0.40 s | 1.76 s | 1.76 s |
| not-at-home-medium | 0.26 s | 1.61 s | 1.61 s |
| not-at-home-high | 0.36 s | 1.76 s | 1.76 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 3.7 | 258 ms | 500 ms | 36 |
| not-at-home-medium | 2.9 | 300 ms | 683 ms | 24 |
| not-at-home-high | 2.7 | 333 ms | 733 ms | 24 |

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
| not-at-home-low | 0.97 s (≤ 1 s) | 9.85 s | 9.86 s (≤ 15 s) |
| not-at-home-medium | 0.96 s (≤ 1 s) | 9.88 s | 9.89 s (≤ 15 s) |
| not-at-home-high | 0.74 s (≤ 1 s) | 9.39 s | 9.40 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 192 kB | 963 kB | 87 kB | 1,524 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 8.6 | 108 ms | 250 ms | 74 |
| not-at-home-medium | 7.7 | 117 ms | 250 ms | 66 |
| not-at-home-high | 5.3 | 167 ms | 350 ms | 47 |

### Console errors

None.

### Failures

None.
