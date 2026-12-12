## Performance run, 2026-12-12 (e2016ec)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 73 / 150 | 0.513 | 63,762 / 300,000 | 0.513 |
| rescued-by-the-eagles-medium | medium | 129 / 300 | 0.513 | 123,150 / 500,000 | 0.513 |
| rescued-by-the-eagles-high | high | 132 / 400 | 0.513 | 123,210 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.31 s | 1.62 s | 1.62 s |
| rescued-by-the-eagles-medium | 0.24 s | 1.68 s | 1.69 s |
| rescued-by-the-eagles-high | 0.31 s | 1.74 s | 1.74 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 74 kB | 1,304 kB |
| rescued-by-the-eagles-medium | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 87 kB | 1,317 kB |
| rescued-by-the-eagles-high | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 87 kB | 1,317 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2.7 | 317 ms | 633 ms | 26 |
| rescued-by-the-eagles-medium | 2.0 | 433 ms | 850 ms | 18 |
| rescued-by-the-eagles-high | 1.7 | 542 ms | 1100 ms | 15 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | low | 73 / 150 | 0.513 | 63,762 / 300,000 | 0.513 |
| rescued-by-the-eagles-medium | medium | 129 / 300 | 0.513 | 123,150 / 500,000 | 0.513 |
| rescued-by-the-eagles-high | high | 132 / 400 | 0.513 | 123,210 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| rescued-by-the-eagles-low | 0.77 s (≤ 1 s) | 8.94 s | 8.96 s (≤ 15 s) |
| rescued-by-the-eagles-medium | 0.96 s (≤ 1 s) | 8.74 s | 8.75 s (≤ 15 s) |
| rescued-by-the-eagles-high | 0.91 s (≤ 1 s) | 9.30 s | 9.31 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 87 kB | 1,317 kB |
| rescued-by-the-eagles-medium | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 87 kB | 1,317 kB |
| rescued-by-the-eagles-high | 2 kB | 263 kB | 15 kB | 191 kB | 758 kB | 87 kB | 1,317 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| rescued-by-the-eagles-low | 6.5 | 150 ms | 283 ms | 58 |
| rescued-by-the-eagles-medium | 2.4 | 392 ms | 717 ms | 23 |
| rescued-by-the-eagles-high | 2.2 | 367 ms | 783 ms | 20 |

### Console errors

None.

### Failures

None.
