## Performance run, 2026-12-17 (4e9418ae with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | low | 92 / 150 | 0.641 | 91,276 / 300,000 | 0.256 |
| welcome-at-lake-town-medium | medium | 150 / 300 | 0.256 | 160,066 / 500,000 | 0.256 |
| welcome-at-lake-town-high | high | 150 / 400 | 0.256 | 160,066 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| welcome-at-lake-town-low | 0.45 s | 1.76 s | 1.76 s |
| welcome-at-lake-town-medium | 0.43 s | 1.80 s | 1.80 s |
| welcome-at-lake-town-high | 0.26 s | 2.34 s | 2.34 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,317 kB |
| welcome-at-lake-town-medium | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 74 kB | 1,305 kB |
| welcome-at-lake-town-high | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 74 kB | 1,305 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 1.3 | 1067 ms | 1217 ms | 12 |
| welcome-at-lake-town-medium | 0.9 | 1083 ms | 1667 ms | 9 |
| welcome-at-lake-town-high | 0.9 | 1200 ms | 1900 ms | 9 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | low | 90 / 150 | 0.641 | 86,866 / 300,000 | 0.641 |
| welcome-at-lake-town-medium | medium | 148 / 300 | 0.641 | 153,442 / 500,000 | 0.641 |
| welcome-at-lake-town-high | high | 148 / 400 | 0.641 | 153,442 / 750,000 | 0.641 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| welcome-at-lake-town-low | 0.96 s (≤ 1 s) | 9.62 s | 9.63 s (≤ 15 s) |
| welcome-at-lake-town-medium | 0.94 s (≤ 1 s) | 9.93 s | 9.94 s (≤ 15 s) |
| welcome-at-lake-town-high | 0.98 s (≤ 1 s) | 9.64 s | 9.65 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,317 kB |
| welcome-at-lake-town-medium | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,317 kB |
| welcome-at-lake-town-high | 2 kB | 264 kB | 15 kB | 192 kB | 758 kB | 87 kB | 1,317 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| welcome-at-lake-town-low | 4.5 | 200 ms | 417 ms | 41 |
| welcome-at-lake-town-medium | 1.8 | 400 ms | 1000 ms | 19 |
| welcome-at-lake-town-high | 1.1 | 1033 ms | 1917 ms | 10 |

### Console errors

None.

### Failures

None.
