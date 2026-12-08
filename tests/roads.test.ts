// How a leg of a road is laid on the ground (scene/roads.ts, #138): a ribbon of triangles along a
// path, offset sideways where a strand is shared, and brought back to the stop at either end.

import { describe, expect, it } from 'vitest';
import { offsetAt, roadStrip, samplePath, smoothPath, thinLine } from '../src/scene/roads.ts';

const flat = () => 0;
/** The area of a strip's triangles, seen from above. */
function area(pos: number[]): number {
  let s = 0;
  for (let i = 0; i < pos.length; i += 9) s += Math.abs((pos[i + 3] - pos[i]) * (pos[i + 8] - pos[i + 2]) - (pos[i + 6] - pos[i]) * (pos[i + 5] - pos[i + 2])) / 2;
  return s;
}

describe('thinLine: a line with the points it does not need left out (#205)', () => {
  it('keeps the ends of a straight run, and every point that stands off it', () => {
    const flat = [0, 1, 2, 3, 4].map((x) => ({ x, y: 0, z: 0 }));
    expect(thinLine(flat, 0.02)).toEqual([flat[0], flat[4]]);
    const hill = [flat[0], flat[1], { x: 2, y: 1, z: 0 }, flat[3], flat[4]];
    expect(thinLine(hill, 0.02)).toEqual(hill);
  });

  it('never strays from the line it thins by more than the tolerance', () => {
    const wavy = Array.from({ length: 60 }, (_, i) => ({ x: i / 10, y: 0.3 * Math.sin(i / 7), z: 0 }));
    const thin = thinLine(wavy, 0.05);
    expect(thin.length).toBeLessThan(wavy.length / 2);
    for (const p of wavy) {
      const k = thin.findIndex((q) => q.x >= p.x - 1e-9);
      const a = thin[Math.max(0, k - 1)], b = thin[k];
      const y = b.x === a.x ? b.y : a.y + ((b.y - a.y) * (p.x - a.x)) / (b.x - a.x);
      expect(Math.abs(p.y - y)).toBeLessThanOrEqual(0.06);
    }
  });
});

describe('samplePath', () => {
  it('is no further apart than the step, ends on the ends, and keeps every bend', () => {
    const pts = samplePath([[0, 0], [10, 0], [10, 5]], 1.5);
    expect(pts[0]).toMatchObject({ x: 0, z: 0, s: 0 });
    expect(pts[pts.length - 1]).toMatchObject({ x: 10, z: 5, s: 1 });
    expect(pts.some((p) => p.x === 10 && p.z === 0)).toBe(true);
    for (let i = 1; i < pts.length; i++) expect(Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)).toBeLessThanOrEqual(1.5 + 1e-9);
  });
});

describe('offsetAt', () => {
  it('is nothing at the stops and all of it a little way along, so strands meet at every pin', () => {
    expect(offsetAt(1, 0)).toBe(0);
    expect(offsetAt(1, 1)).toBe(0);
    expect(offsetAt(1, 0.5)).toBe(1);
    expect(offsetAt(-2, 0.5)).toBe(-2);
    expect(offsetAt(1, 0.125)).toBeCloseTo(0.5);
  });
});

describe('roadStrip', () => {
  it('covers the leg: its length times its width', () => {
    expect(area(roadStrip([[0, 0], [10, 0]], { width: 0.4, offset: 0, step: 1, heightAt: flat }))).toBeCloseTo(4, 5);
  });

  it('lies on the ground it is given, a little above it', () => {
    const pos = roadStrip([[0, 0], [4, 0]], { width: 0.4, offset: 0, step: 1, heightAt: (x) => x, lift: 0.1 });
    for (let i = 0; i < pos.length; i += 3) expect(pos[i + 1]).toBeCloseTo(Math.max(0, pos[i]) + 0.1, 5);
  });

  it('is swung to the side by its offset in the middle and not at the ends', () => {
    // Walking east (+x), the left of the road is north (−z on the map).
    const pos = roadStrip([[0, 0], [10, 0]], { width: 0.2, offset: 1, step: 1, heightAt: flat });
    const zs = (x: number) => { const out: number[] = []; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i] - x) < 1e-9) out.push(pos[i + 2]); return out; };
    const mid = zs(5), end = zs(0);
    expect(Math.min(...mid)).toBeLessThan(-0.8); // the middle is a unit to the left
    expect(Math.max(...end)).toBeLessThanOrEqual(0.1 + 1e-9); // the end is on its stop
    expect(Math.min(...end)).toBeGreaterThanOrEqual(-0.1 - 1e-9);
  });
});

describe('smoothPath: a river drawn from a few points (#143)', () => {
  const course: [number, number][] = [[0, 0], [10, 0], [10, 10], [20, 10]];

  it('still runs through every point of its course, so a place on the river stays on it', () => {
    const out = smoothPath(course, 8);
    for (const [x, z] of course) expect(out.some((p) => Math.hypot(p[0] - x, p[1] - z) < 1e-9), `${x}, ${z}`).toBe(true);
    expect(out[0]).toEqual([0, 0]);
    expect(out[out.length - 1]).toEqual([20, 10]);
  });

  it('turns its corners gently: no step of it bends as sharply as the course did', () => {
    const out = smoothPath(course, 8);
    for (let i = 2; i < out.length; i++) {
      const a = Math.atan2(out[i - 1][1] - out[i - 2][1], out[i - 1][0] - out[i - 2][0]);
      const b = Math.atan2(out[i][1] - out[i - 1][1], out[i][0] - out[i - 1][0]);
      expect(Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))).toBeLessThan(Math.PI / 4);
    }
  });
});

describe('roadStrip: a patterned road (#179)', () => {
  const xs = (pos: number[]) => pos.filter((_, i) => i % 3 === 0);
  const opts = { width: 1, offset: 0, step: 1.2, heightAt: flat };

  it('lays only the dashes, from the start of the leg, with the gaps left bare', () => {
    const pos = roadStrip([[0, 0], [10, 0]], { ...opts, dashes: { on: 2, off: 1 } });
    // Dashes at 0–2, 3–5, 6–8 and 9–10: seven units of ten.
    expect(area(pos)).toBeCloseTo(7, 5);
    expect(Math.min(...xs(pos))).toBeCloseTo(0, 6);
    expect(xs(pos).some((x) => x > 2 + 1e-6 && x < 3 - 1e-6)).toBe(false);
  });

  it('stops where the road has been painted to, mid-dash too', () => {
    const pos = roadStrip([[0, 0], [10, 0]], { ...opts, dashes: { on: 2, off: 1 }, until: 0.4 });
    expect(area(pos)).toBeCloseTo(3, 5); // 0–2 and 3–4
    expect(Math.max(...xs(pos))).toBeCloseTo(4, 6);
  });
});
