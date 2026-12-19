## Performance run, 2026-12-19 (6dc94ab2)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 70 / 150 | 0.513 | 82,990 / 300,000 | 0.513 |
| rescued-by-the-eagles-medium | medium | 123 / 300 | 0.513 | 155,278 / 500,000 | 0.513 |
| rescued-by-the-eagles-high | high | 126 / 400 | 0.513 | 155,338 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.30 s | 1.79 s | 1.79 s |
| rescued-by-the-eagles-medium | 0.30 s | 1.70 s | 1.71 s |
| rescued-by-the-eagles-high | 0.30 s | 1.97 s | 1.97 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |
| rescued-by-the-eagles-medium | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |
| rescued-by-the-eagles-high | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2.9 | 333 ms | 650 ms | 28 |
| rescued-by-the-eagles-medium | 1.3 | 833 ms | 1517 ms | 12 |
| rescued-by-the-eagles-high | 1.5 | 583 ms | 1600 ms | 13 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 70 / 150 | 0.513 | 82,990 / 300,000 | 0.513 |
| rescued-by-the-eagles-medium | medium | 123 / 300 | 0.513 | 155,278 / 500,000 | 0.513 |
| rescued-by-the-eagles-high | high | 126 / 400 | 0.513 | 155,338 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.98 s (≤ 1 s) | 9.05 s | 9.06 s (≤ 15 s) |
| rescued-by-the-eagles-medium | 0.88 s (≤ 1 s) | 9.32 s | 9.33 s (≤ 15 s) |
| rescued-by-the-eagles-high | 0.89 s (≤ 1 s) | 9.21 s | 9.22 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |
| rescued-by-the-eagles-medium | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |
| rescued-by-the-eagles-high | 2 kB | 279 kB | 15 kB | 192 kB | 771 kB | 87 kB | 1,347 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 5.8 | 150 ms | 333 ms | 52 |
| rescued-by-the-eagles-medium | 2.5 | 333 ms | 717 ms | 23 |
| rescued-by-the-eagles-high | 1.5 | 533 ms | 1500 ms | 13 |

### Console errors

None.

### Failures

None.
