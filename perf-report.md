## Performance run, 2026-12-18 (dadf3e8d with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | low | 33 / 150 | 0.385 | 26,878 / 300,000 | 0.385 |
| thorin-is-laid-to-rest-medium | medium | 55 / 300 | 0.385 | 50,386 / 500,000 | 0.385 |
| thorin-is-laid-to-rest-high | high | 55 / 400 | 0.385 | 50,386 / 750,000 | 0.385 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 0.30 s | 0.53 s | 0.53 s |
| thorin-is-laid-to-rest-medium | 0.24 s | 0.45 s | 0.45 s |
| thorin-is-laid-to-rest-high | 0.24 s | 0.52 s | 0.52 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 87 kB | 842 kB |
| thorin-is-laid-to-rest-medium | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 74 kB | 829 kB |
| thorin-is-laid-to-rest-high | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 87 kB | 842 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 5.3 | 167 ms | 350 ms | 49 |
| thorin-is-laid-to-rest-medium | 4.6 | 200 ms | 400 ms | 43 |
| thorin-is-laid-to-rest-high | 4.5 | 217 ms | 417 ms | 40 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | low | 33 / 150 | 0.385 | 26,878 / 300,000 | 0.385 |
| thorin-is-laid-to-rest-medium | medium | 55 / 300 | 0.385 | 50,386 / 500,000 | 0.385 |
| thorin-is-laid-to-rest-high | high | 55 / 400 | 0.385 | 50,386 / 750,000 | 0.385 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 0.74 s (≤ 1 s) | 5.82 s | 5.82 s (≤ 15 s) |
| thorin-is-laid-to-rest-medium | 0.74 s (≤ 1 s) | 5.85 s | 5.86 s (≤ 15 s) |
| thorin-is-laid-to-rest-high | 0.72 s (≤ 1 s) | 5.88 s | 5.88 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 87 kB | 842 kB |
| thorin-is-laid-to-rest-medium | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 87 kB | 842 kB |
| thorin-is-laid-to-rest-high | 2 kB | 265 kB | 15 kB | 189 kB | 284 kB | 87 kB | 842 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| thorin-is-laid-to-rest-low | 12.2 | 83 ms | 150 ms | 105 |
| thorin-is-laid-to-rest-medium | 5.4 | 167 ms | 333 ms | 48 |
| thorin-is-laid-to-rest-high | 2.9 | 283 ms | 550 ms | 26 |

### Console errors

None.

### Failures

None.
