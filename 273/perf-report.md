## Performance run, 2026-12-11 (75a60c8 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 57 / 150 | 0.205 | 52,981 / 300,000 | 0.205 |
| gandalf-leaves-the-company-medium | medium | 95 / 300 | 0.205 | 102,261 / 500,000 | 0.205 |
| gandalf-leaves-the-company-high | high | 95 / 400 | 0.205 | 102,261 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.27 s | 0.52 s | 0.52 s |
| gandalf-leaves-the-company-medium | 0.24 s | 0.50 s | 0.50 s |
| gandalf-leaves-the-company-high | 0.23 s | 0.53 s | 0.53 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 15.8 | 67 ms | 117 ms | 98 |
| gandalf-leaves-the-company-medium | 9.5 | 100 ms | 200 ms | 83 |
| gandalf-leaves-the-company-high | 8.2 | 117 ms | 233 ms | 66 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | low | 57 / 150 | 0.205 | 52,981 / 300,000 | 0.205 |
| gandalf-leaves-the-company-medium | medium | 95 / 300 | 0.205 | 102,261 / 500,000 | 0.205 |
| gandalf-leaves-the-company-high | high | 95 / 400 | 0.205 | 102,261 / 750,000 | 0.205 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 0.73 s (≤ 1 s) | 8.03 s | 8.03 s (≤ 15 s) |
| gandalf-leaves-the-company-medium | 0.73 s (≤ 1 s) | 8.04 s | 8.05 s (≤ 15 s) |
| gandalf-leaves-the-company-high | 0.72 s (≤ 1 s) | 8.06 s | 8.06 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |
| gandalf-leaves-the-company-medium | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |
| gandalf-leaves-the-company-high | 2 kB | 263 kB | 15 kB | 189 kB | 711 kB | 87 kB | 1,267 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| gandalf-leaves-the-company-low | 16.6 | 67 ms | 117 ms | 92 |
| gandalf-leaves-the-company-medium | 6.1 | 150 ms | 300 ms | 49 |
| gandalf-leaves-the-company-high | 3.7 | 233 ms | 467 ms | 34 |

### Console errors

None.

### Failures

None.
