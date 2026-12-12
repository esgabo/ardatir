## Performance run, 2026-12-11 (27bce51 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 77 / 150 | 0.487 | 52,194 / 300,000 | 0 |
| rescued-by-the-eagles-medium | medium | 126 / 300 | 0.487 | 100,670 / 500,000 | 0 |
| rescued-by-the-eagles-high | high | 129 / 400 | 0.487 | 100,670 / 750,000 | 0 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.34 s | 1.68 s | 1.68 s |
| rescued-by-the-eagles-medium | 0.23 s | 0.56 s | 0.56 s |
| rescued-by-the-eagles-high | 0.56 s | 2.01 s | 2.01 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |
| rescued-by-the-eagles-medium | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |
| rescued-by-the-eagles-high | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 8.5 | 117 ms | 200 ms | 69 |
| rescued-by-the-eagles-medium | 4.9 | 167 ms | 433 ms | 42 |
| rescued-by-the-eagles-high | 4.5 | 200 ms | 450 ms | 40 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 77 / 150 | 0.487 | 52,124 / 300,000 | 0.256 |
| rescued-by-the-eagles-medium | medium | 126 / 300 | 0.487 | 100,600 / 500,000 | 0.256 |
| rescued-by-the-eagles-high | high | 129 / 400 | 0.487 | 100,600 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.74 s (≤ 1 s) | 8.89 s | 8.90 s (≤ 15 s) |
| rescued-by-the-eagles-medium | 1.03 s ⚠ (≤ 1 s) | 8.96 s | 8.97 s (≤ 15 s) |
| rescued-by-the-eagles-high | 1.06 s ⚠ (≤ 1 s) | 9.23 s | 9.25 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |
| rescued-by-the-eagles-medium | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |
| rescued-by-the-eagles-high | 2 kB | 263 kB | 15 kB | 190 kB | 721 kB | 87 kB | 1,278 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 4.7 | 200 ms | 417 ms | 39 |
| rescued-by-the-eagles-medium | 1.2 | 1000 ms | 1100 ms | 12 |
| rescued-by-the-eagles-high | 1.0 | 1008 ms | 1600 ms | 10 |

### Console errors

None.

### Failures

None.
