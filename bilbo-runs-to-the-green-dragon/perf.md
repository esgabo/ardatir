## Performance run, 2026-12-11 (4c830f4)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | low | 77 / 150 | 0.872 | 84,594 / 300,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-medium | medium | 138 / 300 | 0.846 | 165,258 / 500,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-high | high | 138 / 400 | 0.821 | 165,258 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 0.28 s | 0.66 s | 0.66 s |
| bilbo-runs-to-the-green-dragon-medium | 0.23 s | 0.56 s | 0.56 s |
| bilbo-runs-to-the-green-dragon-high | 0.24 s | 0.70 s | 0.70 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 74 kB | 1,435 kB |
| bilbo-runs-to-the-green-dragon-medium | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-high | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 87 kB | 1,448 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 1.3 | 817 ms | 850 ms | 14 |
| bilbo-runs-to-the-green-dragon-medium | 1.8 | 600 ms | 817 ms | 17 |
| bilbo-runs-to-the-green-dragon-high | 1.8 | 767 ms | 800 ms | 17 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | low | 91 / 150 | 0.795 | 84,740 / 300,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-medium | medium | 158 / 300 | 0.795 | 165,444 / 500,000 | 0.897 |
| bilbo-runs-to-the-green-dragon-high | high | 167 / 400 | 0.795 | 165,564 / 750,000 | 0.897 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 0.74 s (≤ 1 s) | 9.11 s | 9.11 s (≤ 15 s) |
| bilbo-runs-to-the-green-dragon-medium | 0.73 s (≤ 1 s) | 9.19 s | 9.20 s (≤ 15 s) |
| bilbo-runs-to-the-green-dragon-high | 0.73 s (≤ 1 s) | 9.11 s | 9.11 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-medium | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 87 kB | 1,448 kB |
| bilbo-runs-to-the-green-dragon-high | 2 kB | 263 kB | 15 kB | 192 kB | 889 kB | 87 kB | 1,448 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| bilbo-runs-to-the-green-dragon-low | 5.5 | 167 ms | 350 ms | 45 |
| bilbo-runs-to-the-green-dragon-medium | 2.6 | 317 ms | 617 ms | 24 |
| bilbo-runs-to-the-green-dragon-high | 1.1 | 983 ms | 1533 ms | 11 |

### Console errors

None.

### Failures

None.
