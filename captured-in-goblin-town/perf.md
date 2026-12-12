## Performance run, 2026-12-12 (e2016ec)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | low | 74 / 150 | 0.615 | 54,756 / 300,000 | 0.487 |
| captured-in-goblin-town-medium | medium | 127 / 300 | 0.692 | 106,036 / 500,000 | 0.513 |
| captured-in-goblin-town-high | high | 127 / 400 | 0.692 | 106,036 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| captured-in-goblin-town-low | 0.31 s | 1.64 s | 1.64 s |
| captured-in-goblin-town-medium | 0.22 s | 0.57 s | 0.57 s |
| captured-in-goblin-town-high | 0.22 s | 0.59 s | 0.59 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |
| captured-in-goblin-town-medium | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |
| captured-in-goblin-town-high | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | 7.0 | 133 ms | 267 ms | 57 |
| captured-in-goblin-town-medium | 6.2 | 150 ms | 300 ms | 56 |
| captured-in-goblin-town-high | 5.9 | 167 ms | 317 ms | 50 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | low | 74 / 150 | 0.615 | 54,796 / 300,000 | 0.179 |
| captured-in-goblin-town-medium | medium | 127 / 300 | 0.692 | 106,076 / 500,000 | 0.179 |
| captured-in-goblin-town-high | high | 127 / 400 | 0.692 | 106,076 / 750,000 | 0.179 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| captured-in-goblin-town-low | 0.74 s (≤ 1 s) | 8.92 s | 8.92 s (≤ 15 s) |
| captured-in-goblin-town-medium | 0.73 s (≤ 1 s) | 8.98 s | 8.98 s (≤ 15 s) |
| captured-in-goblin-town-high | 0.76 s (≤ 1 s) | 9.12 s | 9.13 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |
| captured-in-goblin-town-medium | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |
| captured-in-goblin-town-high | 2 kB | 263 kB | 15 kB | 191 kB | 874 kB | 87 kB | 1,433 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| captured-in-goblin-town-low | 10.6 | 100 ms | 167 ms | 89 |
| captured-in-goblin-town-medium | 6.3 | 150 ms | 283 ms | 55 |
| captured-in-goblin-town-high | 3.4 | 233 ms | 617 ms | 29 |

### Console errors

None.

### Failures

None.
