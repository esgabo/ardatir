## Performance run, 2026-12-18 (097449a1)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | low | 72 / 150 | 0.744 | 55,630 / 300,000 | 0.923 |
| the-gathering-of-the-clouds-medium | medium | 122 / 300 | 0.744 | 108,448 / 500,000 | 0.923 |
| the-gathering-of-the-clouds-high | high | 122 / 400 | 0.744 | 108,448 / 750,000 | 0.923 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 0.30 s | 0.69 s | 0.69 s |
| the-gathering-of-the-clouds-medium | 0.44 s | 2.00 s | 2.00 s |
| the-gathering-of-the-clouds-high | 0.34 s | 2.40 s | 2.40 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |
| the-gathering-of-the-clouds-medium | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |
| the-gathering-of-the-clouds-high | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 1.4 | 733 ms | 1250 ms | 14 |
| the-gathering-of-the-clouds-medium | 1.3 | 867 ms | 1550 ms | 13 |
| the-gathering-of-the-clouds-high | 1.7 | 483 ms | 1050 ms | 16 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | low | 72 / 150 | 0.769 | 55,630 / 300,000 | 0.923 |
| the-gathering-of-the-clouds-medium | medium | 122 / 300 | 0.769 | 108,448 / 500,000 | 0.923 |
| the-gathering-of-the-clouds-high | high | 122 / 400 | 0.769 | 108,448 / 750,000 | 0.923 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 0.98 s (≤ 1 s) | 10.18 s | 10.20 s (≤ 15 s) |
| the-gathering-of-the-clouds-medium | 1.02 s ⚠ (≤ 1 s) | 10.01 s | 10.01 s (≤ 15 s) |
| the-gathering-of-the-clouds-high | 1.01 s ⚠ (≤ 1 s) | 10.17 s | 10.19 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |
| the-gathering-of-the-clouds-medium | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |
| the-gathering-of-the-clouds-high | 2 kB | 265 kB | 15 kB | 193 kB | 925 kB | 87 kB | 1,487 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-gathering-of-the-clouds-low | 3.9 | 233 ms | 483 ms | 35 |
| the-gathering-of-the-clouds-medium | 1.8 | 625 ms | 1117 ms | 17 |
| the-gathering-of-the-clouds-high | 1.0 | 1133 ms | 1250 ms | 11 |

### Console errors

None.

### Failures

None.
