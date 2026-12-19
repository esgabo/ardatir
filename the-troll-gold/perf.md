## Performance run, 2026-12-19 (fa6a80f0 with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-troll-gold-low | low | 34 / 150 | 0.641 | 34,994 / 300,000 | 0.641 |
| the-troll-gold-medium | medium | 59 / 300 | 0.769 | 66,328 / 500,000 | 0.641 |
| the-troll-gold-high | high | 59 / 400 | 0.769 | 66,328 / 750,000 | 0.641 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-troll-gold-low | 0.33 s | 0.93 s | 0.93 s |
| the-troll-gold-medium | 0.27 s | 0.85 s | 0.86 s |
| the-troll-gold-high | 0.32 s | 1.63 s | 1.64 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-troll-gold-low | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |
| the-troll-gold-medium | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |
| the-troll-gold-high | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-troll-gold-low | 3.7 | 233 ms | 500 ms | 34 |
| the-troll-gold-medium | 1.9 | 433 ms | 800 ms | 18 |
| the-troll-gold-high | 2.0 | 442 ms | 850 ms | 19 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| the-troll-gold-low | low | 32 / 150 | 0.821 | 34,154 / 300,000 | 0.179 |
| the-troll-gold-medium | medium | 57 / 300 | 0.821 | 65,404 / 500,000 | 0.641 |
| the-troll-gold-high | high | 57 / 400 | 0.821 | 65,404 / 750,000 | 0.641 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| the-troll-gold-low | 0.89 s (≤ 1 s) | 8.41 s | 8.42 s (≤ 15 s) |
| the-troll-gold-medium | 0.91 s (≤ 1 s) | 8.42 s | 8.42 s (≤ 15 s) |
| the-troll-gold-high | 0.88 s (≤ 1 s) | 8.70 s | 8.71 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| the-troll-gold-low | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |
| the-troll-gold-medium | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |
| the-troll-gold-high | 2 kB | 266 kB | 15 kB | 190 kB | 666 kB | 87 kB | 1,226 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| the-troll-gold-low | 8.3 | 117 ms | 233 ms | 75 |
| the-troll-gold-medium | 2.7 | 333 ms | 683 ms | 22 |
| the-troll-gold-high | 1.4 | 850 ms | 1000 ms | 14 |

### Console errors

None.

### Failures

None.
