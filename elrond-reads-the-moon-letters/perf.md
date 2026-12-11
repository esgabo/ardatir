## Performance run, 2026-12-11 (0a1da9e with changes)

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
| elrond-reads-the-moon-letters-low | 0.37 s | 1.08 s | 1.09 s |
| elrond-reads-the-moon-letters-medium | 0.37 s | 1.65 s | 1.66 s |
| elrond-reads-the-moon-letters-high | 0.24 s | 0.57 s | 0.57 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 1.3 | 908 ms | 1550 ms | 13 |
| elrond-reads-the-moon-letters-medium | 2.4 | 333 ms | 683 ms | 23 |
| elrond-reads-the-moon-letters-high | 3.4 | 275 ms | 500 ms | 29 |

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
| elrond-reads-the-moon-letters-low | 0.79 s (≤ 1 s) | 6.86 s | 6.86 s (≤ 15 s) |
| elrond-reads-the-moon-letters-medium | 0.73 s (≤ 1 s) | 7.05 s | 7.05 s (≤ 15 s) |
| elrond-reads-the-moon-letters-high | 0.84 s (≤ 1 s) | 7.53 s | 7.54 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,029 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 6.1 | 167 ms | 300 ms | 52 |
| elrond-reads-the-moon-letters-medium | 2.2 | 367 ms | 833 ms | 21 |
| elrond-reads-the-moon-letters-high | 0.5 | 1392 ms | 4000 ms | 5 |

### Console errors

None.

### Failures

None.
