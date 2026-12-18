## Performance run, 2026-12-18 (097449a1)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| death-of-smaug-low | low | 83 / 150 | 0.487 | 63,508 / 300,000 | 0.487 |
| death-of-smaug-medium | medium | 129 / 300 | 0.487 | 103,090 / 500,000 | 0.487 |
| death-of-smaug-high | high | 132 / 400 | 0.487 | 103,150 / 750,000 | 0.487 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| death-of-smaug-low | 0.28 s | 0.60 s | 0.61 s |
| death-of-smaug-medium | 0.22 s | 0.55 s | 0.55 s |
| death-of-smaug-high | 0.22 s | 0.73 s | 0.73 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| death-of-smaug-low | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |
| death-of-smaug-medium | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |
| death-of-smaug-high | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| death-of-smaug-low | 3.2 | 300 ms | 667 ms | 26 |
| death-of-smaug-medium | 2.5 | 333 ms | 700 ms | 25 |
| death-of-smaug-high | 2.1 | 383 ms | 717 ms | 20 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| death-of-smaug-low | low | 83 / 150 | 0.487 | 63,508 / 300,000 | 0.487 |
| death-of-smaug-medium | medium | 129 / 300 | 0.487 | 103,090 / 500,000 | 0.487 |
| death-of-smaug-high | high | 132 / 400 | 0.487 | 103,150 / 750,000 | 0.487 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| death-of-smaug-low | 0.74 s (≤ 1 s) | 6.88 s | 6.88 s (≤ 15 s) |
| death-of-smaug-medium | 0.72 s (≤ 1 s) | 6.97 s | 6.97 s (≤ 15 s) |
| death-of-smaug-high | 0.73 s (≤ 1 s) | 7.00 s | 7.01 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| death-of-smaug-low | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |
| death-of-smaug-medium | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |
| death-of-smaug-high | 2 kB | 265 kB | 15 kB | 191 kB | 441 kB | 87 kB | 1,002 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| death-of-smaug-low | 7.2 | 133 ms | 267 ms | 63 |
| death-of-smaug-medium | 4.0 | 233 ms | 483 ms | 35 |
| death-of-smaug-high | 2.1 | 367 ms | 717 ms | 20 |

### Console errors

None.

### Failures

None.
