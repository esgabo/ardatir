## Performance run, 2026-12-11 (0a1da9e with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| yule-at-beorns-low | low | 61 / 150 | 0.359 | 57,920 / 300,000 | 0.231 |
| yule-at-beorns-medium | medium | 97 / 300 | 0.231 | 98,378 / 500,000 | 0.231 |
| yule-at-beorns-high | high | 97 / 400 | 0.231 | 98,378 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| yule-at-beorns-low | 0.29 s | 0.56 s | 0.56 s |
| yule-at-beorns-medium | 0.26 s | 0.70 s | 0.70 s |
| yule-at-beorns-high | 0.32 s | 0.95 s | 0.95 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| yule-at-beorns-low | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |
| yule-at-beorns-medium | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |
| yule-at-beorns-high | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| yule-at-beorns-low | 4.7 | 200 ms | 367 ms | 45 |
| yule-at-beorns-medium | 0.9 | 1117 ms | 1800 ms | 10 |
| yule-at-beorns-high | 1.0 | 1167 ms | 1800 ms | 9 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| yule-at-beorns-low | low | 64 / 150 | 0.231 | 58,000 / 300,000 | 0.231 |
| yule-at-beorns-medium | medium | 103 / 300 | 0.231 | 98,498 / 500,000 | 0.231 |
| yule-at-beorns-high | high | 106 / 400 | 0.231 | 98,558 / 750,000 | 0.231 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| yule-at-beorns-low | 1.04 s ⚠ (≤ 1 s) | 7.23 s | 7.26 s (≤ 15 s) |
| yule-at-beorns-medium | 0.80 s (≤ 1 s) | 6.51 s | 6.52 s (≤ 15 s) |
| yule-at-beorns-high | 0.92 s (≤ 1 s) | 6.76 s | 6.77 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| yule-at-beorns-low | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |
| yule-at-beorns-medium | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |
| yule-at-beorns-high | 2 kB | 263 kB | 15 kB | 189 kB | 324 kB | 87 kB | 880 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| yule-at-beorns-low | 8.2 | 117 ms | 233 ms | 71 |
| yule-at-beorns-medium | 3.2 | 283 ms | 600 ms | 28 |
| yule-at-beorns-high | 2.2 | 350 ms | 883 ms | 21 |

### Console errors

None.

### Failures

None.
