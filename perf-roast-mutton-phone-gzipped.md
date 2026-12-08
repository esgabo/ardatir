## Performance run, 2026-12-08 (67e9149 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| roast-mutton-low | low | 117 / 150 | 0.615 | 62,294 / 300,000 | 0.615 |
| roast-mutton-medium | medium | 212 / 300 | 0.615 | 124,512 / 500,000 | 0.615 |
| roast-mutton-high | high | 215 / 400 | 0.615 | 124,572 / 750,000 | 0.615 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| roast-mutton-low | 0.91 s (≤ 1 s) | 9.61 s | 9.62 s (≤ 15 s) |
| roast-mutton-medium | 0.91 s (≤ 1 s) | 9.69 s | 9.71 s (≤ 15 s) |
| roast-mutton-high | 1.00 s (≤ 1 s) | 9.91 s | 9.93 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| roast-mutton-low | 2 kB | 254 kB | 15 kB | 188 kB | 921 kB | 87 kB | 1,467 kB |
| roast-mutton-medium | 2 kB | 254 kB | 15 kB | 188 kB | 921 kB | 87 kB | 1,467 kB |
| roast-mutton-high | 2 kB | 254 kB | 15 kB | 188 kB | 921 kB | 87 kB | 1,467 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| roast-mutton-low | 9.5 | 100 ms | 217 ms | 78 |
| roast-mutton-medium | 4.1 | 217 ms | 450 ms | 37 |
| roast-mutton-high | 2.4 | 367 ms | 667 ms | 25 |

### Console errors

None.

### Failures

None.
