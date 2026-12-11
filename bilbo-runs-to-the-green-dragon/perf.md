## Performance run, 2026-12-11 (0a1da9e with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | low | 120 / 150 | 0.872 | 84,594 / 300,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-medium | medium | 224 / 300 | 0.846 | 165,258 / 500,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-high | high | 224 / 400 | 0.821 | 165,258 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 0.28 s | 0.62 s | 0.62 s |
| bilbo-runs-to-the-green-dragon-medium | 0.27 s | 0.74 s | 0.74 s |
| bilbo-runs-to-the-green-dragon-high | 0.23 s | 0.68 s | 0.68 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-medium | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-high | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 1.0 | 1100 ms | 1183 ms | 11 |
| bilbo-runs-to-the-green-dragon-medium | 2.0 | 400 ms | 767 ms | 19 |
| bilbo-runs-to-the-green-dragon-high | 2.1 | 400 ms | 783 ms | 18 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | low | 132 / 150 | 0.821 | 84,740 / 300,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-medium | medium | 240 / 300 | 0.821 | 165,444 / 500,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-high | high | 247 / 400 | 0.795 | 165,564 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 0.74 s (≤ 1 s) | 9.09 s | 9.10 s (≤ 15 s) |
| bilbo-runs-to-the-green-dragon-medium | 0.74 s (≤ 1 s) | 9.20 s | 9.20 s (≤ 15 s) |
| bilbo-runs-to-the-green-dragon-high | 0.72 s (≤ 1 s) | 9.19 s | 9.19 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-medium | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-high | 2 kB | 263 kB | 15 kB | 192 kB | 890 kB | 87 kB | 1,448 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 5.5 | 167 ms | 333 ms | 49 |
| bilbo-runs-to-the-green-dragon-medium | 2.5 | 308 ms | 617 ms | 23 |
| bilbo-runs-to-the-green-dragon-high | 1.0 | 983 ms | 1450 ms | 11 |

### Console errors

None.

### Failures

None.
