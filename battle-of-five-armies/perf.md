## Performance run, 2026-12-19 (6dc94ab2 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | low | 86 / 150 | 0.256 | 104,706 / 300,000 | 0.795 |
| battle-of-five-armies-medium | medium | 146 / 300 | 0.256 | 194,522 / 500,000 | 0.795 |
| battle-of-five-armies-high | high | 146 / 400 | 0.256 | 194,522 / 750,000 | 0.795 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| battle-of-five-armies-low | 0.28 s | 0.71 s | 0.71 s |
| battle-of-five-armies-medium | 0.22 s | 0.64 s | 0.64 s |
| battle-of-five-armies-high | 0.24 s | 0.77 s | 0.77 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |
| battle-of-five-armies-medium | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |
| battle-of-five-armies-high | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 4.9 | 200 ms | 367 ms | 46 |
| battle-of-five-armies-medium | 3.4 | 250 ms | 550 ms | 29 |
| battle-of-five-armies-high | 3.5 | 250 ms | 567 ms | 30 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | low | 82 / 150 | 0 | 94,182 / 300,000 | 0 |
| battle-of-five-armies-medium | medium | 139 / 300 | 0 | 184,930 / 500,000 | 0.744 |
| battle-of-five-armies-high | high | 139 / 400 | 0 | 184,930 / 750,000 | 0.744 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| battle-of-five-armies-low | 0.74 s (≤ 1 s) | 9.19 s | 9.20 s (≤ 15 s) |
| battle-of-five-armies-medium | 0.74 s (≤ 1 s) | 9.35 s | 9.35 s (≤ 15 s) |
| battle-of-five-armies-high | 0.73 s (≤ 1 s) | 9.41 s | 9.42 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |
| battle-of-five-armies-medium | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |
| battle-of-five-armies-high | 2 kB | 279 kB | 15 kB | 194 kB | 877 kB | 87 kB | 1,454 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| battle-of-five-armies-low | 10.6 | 100 ms | 167 ms | 99 |
| battle-of-five-armies-medium | 5.4 | 167 ms | 350 ms | 49 |
| battle-of-five-armies-high | 3.6 | 233 ms | 467 ms | 34 |

### Console errors

None.

### Failures

None.
