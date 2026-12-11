## Performance run, 2026-12-11 (0a1da9e with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| roast-mutton-low | low | 112 / 150 | 0.179 | 62,358 / 300,000 | 1 |
| roast-mutton-medium | medium | 201 / 300 | 0.179 | 121,432 / 500,000 | 1 |
| roast-mutton-high | high | 204 / 400 | 0.179 | 121,492 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| roast-mutton-low | 0.28 s | 0.57 s | 0.57 s |
| roast-mutton-medium | 0.22 s | 0.54 s | 0.54 s |
| roast-mutton-high | 0.22 s | 0.58 s | 0.58 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| roast-mutton-low | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |
| roast-mutton-medium | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |
| roast-mutton-high | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| roast-mutton-low | 6.5 | 150 ms | 300 ms | 54 |
| roast-mutton-medium | 4.3 | 217 ms | 417 ms | 34 |
| roast-mutton-high | 3.9 | 217 ms | 450 ms | 35 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| roast-mutton-low | low | 109 / 150 | 1 | 62,030 / 300,000 | 1 |
| roast-mutton-medium | medium | 199 / 300 | 1 | 121,104 / 500,000 | 1 |
| roast-mutton-high | high | 202 / 400 | 1 | 121,164 / 750,000 | 1 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| roast-mutton-low | 0.73 s (≤ 1 s) | 9.55 s | 9.55 s (≤ 15 s) |
| roast-mutton-medium | 0.78 s (≤ 1 s) | 9.84 s | 9.85 s (≤ 15 s) |
| roast-mutton-high | 0.74 s (≤ 1 s) | 9.67 s | 9.67 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| roast-mutton-low | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |
| roast-mutton-medium | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |
| roast-mutton-high | 2 kB | 263 kB | 15 kB | 191 kB | 1,000 kB | 87 kB | 1,557 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| roast-mutton-low | 12.2 | 83 ms | 150 ms | 107 |
| roast-mutton-medium | 5.3 | 167 ms | 333 ms | 48 |
| roast-mutton-high | 1.0 | 1075 ms | 1650 ms | 10 |

### Console errors

None.

### Failures

None.
