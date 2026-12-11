## Performance run, 2026-12-11 (fb0156b with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | low | 50 / 150 | 0.231 | 32,768 / 300,000 | 0.513 |
| elrond-reads-the-moon-letters-medium | medium | 89 / 300 | 0.231 | 62,010 / 500,000 | 0.513 |
| elrond-reads-the-moon-letters-high | high | 89 / 400 | 0.231 | 62,010 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 0.29 s | 0.52 s | 0.52 s |
| elrond-reads-the-moon-letters-medium | 0.22 s | 0.48 s | 0.48 s |
| elrond-reads-the-moon-letters-high | 0.24 s | 0.57 s | 0.57 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 3.8 | 233 ms | 450 ms | 35 |
| elrond-reads-the-moon-letters-medium | 3.8 | 250 ms | 483 ms | 34 |
| elrond-reads-the-moon-letters-high | 3.6 | 250 ms | 500 ms | 30 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | low | 46 / 150 | 0.231 | 32,628 / 300,000 | 0.513 |
| elrond-reads-the-moon-letters-medium | medium | 85 / 300 | 0.231 | 61,870 / 500,000 | 0.513 |
| elrond-reads-the-moon-letters-high | high | 85 / 400 | 0.231 | 61,870 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 0.73 s (≤ 1 s) | 6.89 s | 6.89 s (≤ 15 s) |
| elrond-reads-the-moon-letters-medium | 0.72 s (≤ 1 s) | 6.95 s | 6.95 s (≤ 15 s) |
| elrond-reads-the-moon-letters-high | 0.74 s (≤ 1 s) | 6.93 s | 6.93 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 472 kB | 87 kB | 1,028 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 6.0 | 150 ms | 317 ms | 49 |
| elrond-reads-the-moon-letters-medium | 3.0 | 283 ms | 817 ms | 26 |
| elrond-reads-the-moon-letters-high | 1.4 | 892 ms | 967 ms | 14 |

### Console errors

None.

### Failures

None.
