## Performance run, 2026-12-17 (50194f10 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| not-at-home-low | low | 66 / 150 | 0.897 | 50,634 / 300,000 | 0.897 |
| not-at-home-medium | medium | 110 / 300 | 0.897 | 97,852 / 500,000 | 0.897 |
| not-at-home-high | high | 110 / 400 | 0.897 | 97,852 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| not-at-home-low | 0.28 s | 0.60 s | 0.61 s |
| not-at-home-medium | 0.22 s | 0.55 s | 0.55 s |
| not-at-home-high | 0.24 s | 1.72 s | 1.72 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 9.4 | 100 ms | 200 ms | 71 |
| not-at-home-medium | 3.5 | 267 ms | 533 ms | 33 |
| not-at-home-high | 3.1 | 300 ms | 617 ms | 28 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| not-at-home-low | low | 66 / 150 | 1 | 50,634 / 300,000 | 1 |
| not-at-home-medium | medium | 110 / 300 | 1 | 97,852 / 500,000 | 1 |
| not-at-home-high | high | 110 / 400 | 1 | 97,852 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| not-at-home-low | 1.01 s ⚠ (≤ 1 s) | 9.94 s | 9.96 s (≤ 15 s) |
| not-at-home-medium | 0.73 s (≤ 1 s) | 9.42 s | 9.42 s (≤ 15 s) |
| not-at-home-high | 0.84 s (≤ 1 s) | 9.67 s | 9.67 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| not-at-home-low | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |
| not-at-home-medium | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |
| not-at-home-high | 2 kB | 265 kB | 15 kB | 191 kB | 961 kB | 87 kB | 1,521 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| not-at-home-low | 15.5 | 67 ms | 117 ms | 99 |
| not-at-home-medium | 6.6 | 125 ms | 350 ms | 54 |
| not-at-home-high | 2.8 | 325 ms | 650 ms | 25 |

### Console errors

None.

### Failures

None.
