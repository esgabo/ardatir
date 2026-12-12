## Performance run, 2026-12-12 (e2016ec)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 65 / 150 | 0.282 | 55,785 / 300,000 | 0.282 |
| gandalf-leaves-the-company-medium | medium | 107 / 300 | 0.282 | 107,861 / 500,000 | 0.282 |
| gandalf-leaves-the-company-high | high | 107 / 400 | 0.282 | 107,861 / 750,000 | 0.282 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.34 s | 0.81 s | 0.81 s |
| gandalf-leaves-the-company-medium | 0.27 s | 0.67 s | 0.67 s |
| gandalf-leaves-the-company-high | 0.24 s | 0.62 s | 0.62 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 5.8 | 158 ms | 367 ms | 47 |
| gandalf-leaves-the-company-medium | 3.2 | 275 ms | 800 ms | 26 |
| gandalf-leaves-the-company-high | 3.0 | 317 ms | 700 ms | 27 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 65 / 150 | 0.282 | 55,785 / 300,000 | 0.282 |
| gandalf-leaves-the-company-medium | medium | 107 / 300 | 0.282 | 107,861 / 500,000 | 0.282 |
| gandalf-leaves-the-company-high | high | 107 / 400 | 0.282 | 107,861 / 750,000 | 0.282 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.74 s (≤ 1 s) | 8.79 s | 8.79 s (≤ 15 s) |
| gandalf-leaves-the-company-medium | 0.75 s (≤ 1 s) | 8.74 s | 8.74 s (≤ 15 s) |
| gandalf-leaves-the-company-high | 0.94 s (≤ 1 s) | 8.37 s | 8.38 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 190 kB | 746 kB | 87 kB | 1,303 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 6.9 | 133 ms | 317 ms | 61 |
| gandalf-leaves-the-company-medium | 2.2 | 383 ms | 750 ms | 19 |
| gandalf-leaves-the-company-high | 1.5 | 550 ms | 1483 ms | 15 |

### Console errors

None.

### Failures

None.
