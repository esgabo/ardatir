## Performance run, 2026-12-17 (bfedf32b with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | low | 55 / 150 | 0.205 | 55,190 / 300,000 | 0.872 |
| spiders-of-mirkwood-medium | medium | 91 / 300 | 0.205 | 105,212 / 500,000 | 0.205 |
| spiders-of-mirkwood-high | high | 91 / 400 | 0.205 | 105,212 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| spiders-of-mirkwood-low | 0.30 s | 0.61 s | 0.61 s |
| spiders-of-mirkwood-medium | 0.23 s | 0.54 s | 0.54 s |
| spiders-of-mirkwood-high | 0.23 s | 0.55 s | 0.55 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 87 kB | 1,246 kB |
| spiders-of-mirkwood-medium | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 87 kB | 1,246 kB |
| spiders-of-mirkwood-high | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 87 kB | 1,246 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | 10.3 | 100 ms | 167 ms | 91 |
| spiders-of-mirkwood-medium | 7.1 | 133 ms | 267 ms | 62 |
| spiders-of-mirkwood-high | 6.3 | 150 ms | 300 ms | 57 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | low | 55 / 150 | 0.256 | 55,190 / 300,000 | 0.872 |
| spiders-of-mirkwood-medium | medium | 90 / 300 | 0.205 | 105,188 / 500,000 | 0.205 |
| spiders-of-mirkwood-high | high | 90 / 400 | 0.205 | 105,188 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| spiders-of-mirkwood-low | 0.74 s (≤ 1 s) | 7.89 s | 7.89 s (≤ 15 s) |
| spiders-of-mirkwood-medium | 0.73 s (≤ 1 s) | 7.98 s | 7.99 s (≤ 15 s) |
| spiders-of-mirkwood-high | 0.72 s (≤ 1 s) | 7.92 s | 7.93 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 87 kB | 1,246 kB |
| spiders-of-mirkwood-medium | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 87 kB | 1,246 kB |
| spiders-of-mirkwood-high | 2 kB | 265 kB | 15 kB | 192 kB | 685 kB | 74 kB | 1,233 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| spiders-of-mirkwood-low | 12.3 | 83 ms | 150 ms | 102 |
| spiders-of-mirkwood-medium | 4.7 | 183 ms | 383 ms | 42 |
| spiders-of-mirkwood-high | 2.7 | 317 ms | 617 ms | 27 |

### Console errors

None.

### Failures

None.
