## Performance run, 2026-12-11 (75ad7ec with changes)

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
| elrond-reads-the-moon-letters-low | 0.30 s | 0.59 s | 0.59 s |
| elrond-reads-the-moon-letters-medium | 0.24 s | 0.50 s | 0.50 s |
| elrond-reads-the-moon-letters-high | 0.23 s | 0.56 s | 0.56 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2.8 | 317 ms | 583 ms | 25 |
| elrond-reads-the-moon-letters-medium | 3.6 | 250 ms | 483 ms | 32 |
| elrond-reads-the-moon-letters-high | 3.2 | 275 ms | 500 ms | 28 |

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
| elrond-reads-the-moon-letters-low | 0.76 s (≤ 1 s) | 6.98 s | 6.98 s (≤ 15 s) |
| elrond-reads-the-moon-letters-medium | 0.76 s (≤ 1 s) | 7.03 s | 7.04 s (≤ 15 s) |
| elrond-reads-the-moon-letters-high | 0.73 s (≤ 1 s) | 7.14 s | 7.15 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-medium | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |
| elrond-reads-the-moon-letters-high | 2 kB | 263 kB | 15 kB | 189 kB | 473 kB | 87 kB | 1,028 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| elrond-reads-the-moon-letters-low | 4.5 | 200 ms | 417 ms | 40 |
| elrond-reads-the-moon-letters-medium | 2.1 | 367 ms | 1067 ms | 19 |
| elrond-reads-the-moon-letters-high | 1.0 | 1133 ms | 1800 ms | 10 |

### Console errors

None.

### Failures

None.
