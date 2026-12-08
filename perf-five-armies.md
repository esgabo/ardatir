## Performance run, 2026-12-08 (67e9149 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | low | 146 / 150 | 0.718 | 46,490 / 300,000 | 0.718 |
| battle-of-five-armies-medium | medium | 269 / 300 | 0.718 | 92,434 / 500,000 | 0.718 |
| battle-of-five-armies-high | high | 269 / 400 | 0.718 | 92,434 / 750,000 | 0.718 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| battle-of-five-armies-low | 0.31 s | 1.76 s | 1.76 s |
| battle-of-five-armies-medium | 0.29 s | 1.72 s | 1.72 s |
| battle-of-five-armies-high | 0.22 s | 1.85 s | 1.85 s |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| battle-of-five-armies-medium | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| battle-of-five-armies-high | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 8.4 | 117 ms | 233 ms | 73 |
| battle-of-five-armies-medium | 6.0 | 150 ms | 317 ms | 53 |
| battle-of-five-armies-high | 4.8 | 200 ms | 433 ms | 44 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | low | 94 / 150 | 0.744 | 27,252 / 300,000 | 0.462 |
| battle-of-five-armies-medium | medium | 217 / 300 | 0.744 | 73,060 / 500,000 | 0.462 |
| battle-of-five-armies-high | high | 217 / 400 | 0.744 | 73,060 / 750,000 | 0.462 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| battle-of-five-armies-low | 1.06 s ⚠ (≤ 1 s) | 13.34 s | 13.36 s (≤ 15 s) |
| battle-of-five-armies-medium | 0.88 s (≤ 1 s) | 12.61 s | 12.64 s (≤ 15 s) |
| battle-of-five-armies-high | 0.98 s (≤ 1 s) | 12.82 s | 12.84 s (≤ 15 s) |

#### Bytes transferred

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| battle-of-five-armies-medium | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |
| battle-of-five-armies-high | 2 kB | 252 kB | 15 kB | 190 kB | 1,509 kB | 87 kB | 2,055 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 18.8 | 50 ms | 100 ms | 85 |
| battle-of-five-armies-medium | 6.7 | 142 ms | 283 ms | 65 |
| battle-of-five-armies-high | 4.3 | 200 ms | 467 ms | 40 |

### Console errors

None.

### Failures

None.
