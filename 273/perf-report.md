## Performance run, 2026-12-11 (fb926fe with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 57 / 150 | 0.205 | 54,563 / 300,000 | 0.205 |
| gandalf-leaves-the-company-medium | medium | 95 / 300 | 0.231 | 105,425 / 500,000 | 0.231 |
| gandalf-leaves-the-company-high | high | 95 / 400 | 0.231 | 105,425 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.53 s | 0.85 s | 0.85 s |
| gandalf-leaves-the-company-medium | 0.24 s | 0.52 s | 0.52 s |
| gandalf-leaves-the-company-high | 0.26 s | 0.86 s | 0.86 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 87 kB | 1,280 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 74 kB | 1,268 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 87 kB | 1,280 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 14.4 | 67 ms | 117 ms | 106 |
| gandalf-leaves-the-company-medium | 7.8 | 117 ms | 283 ms | 66 |
| gandalf-leaves-the-company-high | 3.7 | 267 ms | 583 ms | 31 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 57 / 150 | 0.205 | 54,563 / 300,000 | 0.205 |
| gandalf-leaves-the-company-medium | medium | 95 / 300 | 0.231 | 105,425 / 500,000 | 0.231 |
| gandalf-leaves-the-company-high | high | 95 / 400 | 0.231 | 105,425 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.97 s (≤ 1 s) | 8.86 s | 8.87 s (≤ 15 s) |
| gandalf-leaves-the-company-medium | 0.74 s (≤ 1 s) | 8.25 s | 8.26 s (≤ 15 s) |
| gandalf-leaves-the-company-high | 0.72 s (≤ 1 s) | 8.30 s | 8.30 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 87 kB | 1,281 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 87 kB | 1,281 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 189 kB | 725 kB | 87 kB | 1,281 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 15.5 | 67 ms | 133 ms | 100 |
| gandalf-leaves-the-company-medium | 5.3 | 167 ms | 350 ms | 45 |
| gandalf-leaves-the-company-high | 1.5 | 533 ms | 1517 ms | 15 |

### Console errors

None.

### Failures

None.
