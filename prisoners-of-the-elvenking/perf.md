## Performance run, 2026-12-17 (bfedf32b with changes)

Every browser draws in software. The scenarios are measured on Chromium (swiftshader): render counts are the same on any machine and are what gates; times are held against targets and never fail a run; frame rates are the software renderer — not a device measurement. Firefox and WebKit run the smoke checks only; WebKit is Safari's engine, not Safari or iOS.

### laptop

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | low | 94 / 150 | 0.795 | 66,798 / 300,000 | 0.487 |
| prisoners-of-the-elvenking-medium | medium | 148 / 300 | 0.795 | 116,498 / 500,000 | 0.256 |
| prisoners-of-the-elvenking-high | high | 148 / 400 | 0.795 | 116,498 / 750,000 | 0.256 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 0.28 s | 0.71 s | 0.71 s |
| prisoners-of-the-elvenking-medium | 0.24 s | 0.63 s | 0.64 s |
| prisoners-of-the-elvenking-high | 0.22 s | 0.82 s | 0.82 s |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |
| prisoners-of-the-elvenking-medium | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |
| prisoners-of-the-elvenking-high | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 3.2 | 300 ms | 583 ms | 27 |
| prisoners-of-the-elvenking-medium | 3.2 | 292 ms | 567 ms | 28 |
| prisoners-of-the-elvenking-high | 2.7 | 317 ms | 617 ms | 24 |

### android-mid

#### Render counts (peaks over 40 moments, shadow pass included)

| Scenario | Quality | Draw calls / budget | at t | Triangles / budget | at t |
| --- | --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | low | 91 / 150 | 0.821 | 66,798 / 300,000 | 0.513 |
| prisoners-of-the-elvenking-medium | medium | 145 / 300 | 0.821 | 116,316 / 500,000 | 0.513 |
| prisoners-of-the-elvenking-high | high | 145 / 400 | 0.821 | 116,316 / 750,000 | 0.513 |

#### Times (⚠ over target)

| Scenario | First paint | First canvas frame | `ready()` |
| --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 0.74 s (≤ 1 s) | 8.81 s | 8.82 s (≤ 15 s) |
| prisoners-of-the-elvenking-medium | 0.75 s (≤ 1 s) | 8.95 s | 8.95 s (≤ 15 s) |
| prisoners-of-the-elvenking-high | 1.05 s ⚠ (≤ 1 s) | 10.23 s | 10.23 s (≤ 15 s) |

#### Bytes on the wire (as GitHub Pages compresses them; `npm run budget` counts models unpacked)

| Scenario | html | js | css | json | model | font | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |
| prisoners-of-the-elvenking-medium | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |
| prisoners-of-the-elvenking-high | 2 kB | 265 kB | 15 kB | 191 kB | 729 kB | 87 kB | 1,289 kB |

Recordings fetched: none

#### Frames over 10 s of play (software renderer — not a device measurement)

| Scenario | fps | Median | p95 | Over 50 ms |
| --- | --- | --- | --- | --- |
| prisoners-of-the-elvenking-low | 4.6 | 183 ms | 433 ms | 42 |
| prisoners-of-the-elvenking-medium | 2.6 | 308 ms | 783 ms | 22 |
| prisoners-of-the-elvenking-high | 1.1 | 1167 ms | 1283 ms | 11 |

### Console errors

None.

### Failures

None.
