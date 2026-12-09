import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Host } from '../src/data/types';
import { HOST_MARKS } from '../src/data/types';
import type { PlaceXZ } from '../src/scene/hosts';
import { buildMark, EASE, hostLook, hostTrail, markRadiusPx, trailLength, trailWidth, type MarkPlacement } from '../src/scene/hostMarks';

const places: Record<string, { x: number; z: number }> = { a: { x: 0, z: 0 }, b: { x: 10, z: 0 }, c: { x: 10, z: 10 } };
const placeXZ: PlaceXZ = (id) => places[id];

describe('trailWidth: how wide a tail is drawn along its way (#205)', () => {
  it('thins a column and a fleet towards the end, and keeps a thread the same few pixels', () => {
    expect(trailWidth('column', 20, 1, 0)).toBeCloseTo(23);
    expect(trailWidth('column', 20, 1, 1)).toBeCloseTo(6);
    expect(trailWidth('fleet', 20, 1, 1)).toBeLessThan(trailWidth('fleet', 20, 1, 0));
    expect(trailWidth('trickle', 5, 1, 0)).toBeCloseTo(2.2);
    expect(trailWidth('trickle', 5, 1, 1)).toBeCloseTo(2.2);
  });

  it('is nothing for the marks that leave no tail', () => {
    for (const mark of ['mass', 'swarm', 'flight'] as const) expect(trailWidth(mark, 20, 1, 0)).toBe(0);
  });
});

describe('markRadiusPx', () => {
  it('is never smaller for a heavier host, at any zoom', () => {
    for (const px of [2, 6, 13, 30, 60, 107, 300]) {
      const r = [1, 2, 3, 4, 5].map((w) => markRadiusPx(w, px));
      for (let i = 1; i < r.length; i++) expect(r[i]).toBeGreaterThan(r[i - 1]);
    }
  });

  it('grows with the land while the view is neither far out nor close in, and stays inside its pixel range at both ends', () => {
    // Weight 1 spans 5 to 16 px; weight 5 spans 13 to 40.
    expect(markRadiusPx(1, 1)).toBe(5);
    expect(markRadiusPx(1, 1000)).toBe(16);
    expect(markRadiusPx(5, 1)).toBe(13);
    expect(markRadiusPx(5, 1000)).toBe(40);
    expect(markRadiusPx(3, 40)).toBeGreaterThan(markRadiusPx(3, 20));
    expect(markRadiusPx(3, 40)).toBeLessThan(markRadiusPx(3, 100));
  });
});

const column: Host = {
  faction: 'x', mark: 'column', weight: 3,
  keyframes: [
    { t: 0.1, at: 'a', action: 'hold' },
    { t: 0.3, at: 'b', action: 'march' },
    { t: 0.5, at: 'c', action: 'march' },
    { t: 0.6, at: 'c', action: 'hold' },
    { t: 0.8, at: 'c', action: 'fade' },
  ],
};
const length = (p: readonly (readonly number[])[]) => p.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

describe('hostTrail', () => {
  it('is empty while the host is off the map, and starts at the head', () => {
    expect(hostTrail(column, 0.05, placeXZ, 3)).toEqual([]);
    const tr = hostTrail(column, 0.4, placeXZ, 3);
    expect(tr[0][0]).toBeCloseTo(10, 6);
    expect(tr[0][1]).toBeCloseTo(5, 6);
  });

  it('runs back along the road, no longer than asked', () => {
    const tr = hostTrail(column, 0.4, placeXZ, 1.5);
    expect(length(tr)).toBeCloseTo(1.5, 6);
    expect(tr[tr.length - 1][1]).toBeCloseTo(3.5, 6); // straight back down the leg it is on
  });

  it('bends round a corner it has passed, and goes no further back than a moment ago', () => {
    // Just past the corner at (10, 0), a 3-unit tail turns there.
    const tr = hostTrail(column, 0.31, placeXZ, 3);
    expect(tr.some((p) => Math.abs(p[0] - 10) < 1e-9 && Math.abs(p[1]) < 1e-9)).toBe(true);
    // A short tail from just after the start keeps to the road it has walked: nothing before the first keyframe.
    const early = hostTrail(column, 0.1, placeXZ, 3);
    expect(length(early)).toBe(0);
  });

  it('closes up on a host that has halted, and holds no more of the road than the last moments covered', () => {
    const moving = hostTrail(column, 0.4, placeXZ, 100);
    const halted = hostTrail(column, 0.58, placeXZ, 100);
    expect(length(halted)).toBeLessThan(length(moving));
    const held = hostTrail(column, 0.7, placeXZ, 100);
    expect(length(held)).toBeCloseTo(0, 6);
  });

  it('shortens as the host fades, and shows nothing of a host that is gone', () => {
    const faders: Host = { ...column, keyframes: [{ t: 0.1, at: 'a', action: 'hold' }, { t: 0.5, at: 'b', action: 'march' }, { t: 0.7, at: 'c', action: 'fade' }] };
    const before = length(hostTrail(faders, 0.5, placeXZ, 0.8));
    const half = length(hostTrail(faders, 0.6, placeXZ, 0.8));
    expect(half).toBeLessThan(before);
    expect(hostTrail(faders, 0.7, placeXZ, 3)).toEqual([]);
  });

  it('does not reach back across a gap where the host was gone', () => {
    const back: Host = {
      ...column,
      keyframes: [{ t: 0.1, at: 'a', action: 'hold' }, { t: 0.2, at: 'b', action: 'fade' }, { t: 0.5, at: 'c', action: 'hold' }, { t: 0.6, at: 'c', action: 'march' }],
    };
    // Just after it arrives again at c, nothing of b lies behind it.
    const tr = hostTrail(back, 0.52, placeXZ, 100);
    expect(tr.every((p) => p[0] === 10 && p[1] === 10)).toBe(true);
  });
});

describe('hostLook', () => {
  const grows: Host = {
    faction: 'x', mark: 'column', weight: 2,
    keyframes: [{ t: 0.2, at: 'a', action: 'hold' }, { t: 0.5, at: 'b', action: 'march', mark: 'mass', weight: 4 }, { t: 0.9, at: 'b', action: 'hold' }],
  };

  it('is the plain state where nothing has just changed', () => {
    expect(hostLook(grows, 0.3, placeXZ)).toMatchObject({ on: true, weight: 2, marks: [{ mark: 'column', opacity: 1 }] });
    expect(hostLook(grows, 0.5 + EASE, placeXZ)).toMatchObject({ weight: 4, marks: [{ mark: 'mass', opacity: 1 }] });
  });

  it('eases a change of weight and cross-fades a change of mark over the same short while', () => {
    const at = (t: number) => hostLook(grows, t, placeXZ);
    expect(at(0.5).weight).toBeCloseTo(2, 6);
    expect(at(0.5 + EASE / 2).weight).toBeCloseTo(3, 6);
    const mid = at(0.5 + EASE / 2);
    expect(mid.marks.map((m) => m.mark).sort()).toEqual(['column', 'mass']);
    expect(mid.marks.reduce((s, m) => s + m.opacity, 0)).toBeCloseTo(1, 6);
    const early = at(0.5 + EASE * 0.1);
    expect(early.marks.find((m) => m.mark === 'column')!.opacity).toBeGreaterThan(early.marks.find((m) => m.mark === 'mass')!.opacity);
  });

  it('does not ease an arrival: a host that comes onto the map comes as it is', () => {
    const arrives: Host = { ...grows, keyframes: [{ t: 0.2, at: 'a', action: 'hold', mark: 'swarm', weight: 5 }] };
    expect(hostLook(arrives, 0.2, placeXZ)).toMatchObject({ weight: 5, marks: [{ mark: 'swarm', opacity: 1 }] });
  });

  it('is off, with no mark to draw, before it arrives and after it fades', () => {
    expect(hostLook(grows, 0.1, placeXZ).on).toBe(false);
    const gone: Host = { ...grows, keyframes: [{ t: 0.2, at: 'a', action: 'hold' }, { t: 0.4, at: 'a', action: 'fade' }] };
    expect(hostLook(gone, 0.4, placeXZ)).toMatchObject({ on: false, fade: 0 });
  });
});

describe('trailLength', () => {
  it('is for the marks that leave a way behind them, and nothing for the rest', () => {
    expect(trailLength('column', 1)).toBeGreaterThan(0);
    expect(trailLength('trickle', 1)).toBeGreaterThan(0);
    expect(trailLength('fleet', 1)).toBeGreaterThan(0);
    for (const m of ['mass', 'swarm', 'flight'] as const) expect(trailLength(m, 1)).toBe(0);
  });
});

const place = (over: Partial<MarkPlacement> = {}): MarkPlacement => ({
  x: 50, z: 20, heading: Math.PI / 2, weight: 3, radius: 1, px: 0.05, trail: [[50, 20], [48.5, 20]], seed: 7, ambient: 0, lift: 0, ground: () => 0,
  ...over,
});
const bounds = (m: { positions: number[] }) => {
  const xs = m.positions.filter((_, i) => i % 3 === 0), zs = m.positions.filter((_, i) => i % 3 === 2);
  return { w: Math.max(...xs) - Math.min(...xs), d: Math.max(...zs) - Math.min(...zs), x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
};

describe('buildMark', () => {
  it('draws every mark in the list, as whole triangles with a shade for each vertex', () => {
    for (const mark of HOST_MARKS) {
      const m = buildMark(mark, place());
      expect(m.positions.length, mark).toBeGreaterThan(0);
      expect(m.positions.length % 9, mark).toBe(0);
      expect(m.shades.length, mark).toBe(m.positions.length / 3);
      expect(m.positions.every(Number.isFinite), mark).toBe(true);
      expect(m.shades.every((s) => s > 0 && s <= 1), mark).toBe(true);
    }
  });

  it('lays a halo first, wider than the mark, so a dark host still reads on dark land', () => {
    for (const mark of HOST_MARKS) {
      const m = buildMark(mark, place({ lift: mark === 'flight' ? 2 : 0 }));
      expect(m.haloVertices, mark).toBeGreaterThan(0);
      expect(m.haloVertices % 3, mark).toBe(0);
      expect(m.haloVertices, mark).toBeLessThan(m.shades.length);
      // The mark itself lies inside what the halo covers, and the halo goes beyond it.
      const fill = { positions: m.positions.slice(m.haloVertices * 3) }, halo = { positions: m.positions.slice(0, m.haloVertices * 3) };
      const f = bounds(fill), h = bounds(halo);
      if (mark !== 'flight') {
        expect(h.x0, mark).toBeLessThanOrEqual(f.x0 + 1e-9);
        expect(h.x1, mark).toBeGreaterThanOrEqual(f.x1 - 1e-9);
      }
      expect(h.w * h.d, mark).toBeGreaterThan(0);
    }
  });

  it('fills more of the country the heavier the host is, for every mark that is a body (a thread stays a thread)', () => {
    for (const mark of ['column', 'mass', 'swarm', 'fleet', 'flight'] as const) {
      const small = bounds(buildMark(mark, place({ weight: 1, radius: 0.5, trail: mark === 'column' || mark === 'fleet' ? [[50, 20], [49.5, 20]] : [] })));
      const big = bounds(buildMark(mark, place({ weight: 5, radius: 2.5, trail: mark === 'column' || mark === 'fleet' ? [[50, 20], [47.5, 20]] : [] })));
      expect(big.w * big.d, mark).toBeGreaterThan(small.w * small.d);
    }
  });

  it('is the same every time it is asked: nothing at random, and ambient only shakes a swarm', () => {
    for (const mark of HOST_MARKS) expect(buildMark(mark, place()), mark).toEqual(buildMark(mark, place()));
    const still = buildMark('swarm', place({ ambient: 0 }));
    const later = buildMark('swarm', place({ ambient: 2 }));
    expect(later.positions).not.toEqual(still.positions);
    const wobble = Math.max(...still.positions.map((p, i) => Math.abs(p - later.positions[i])));
    expect(wobble).toBeLessThan(0.5);
    for (const mark of ['column', 'mass', 'trickle', 'fleet', 'flight'] as const) expect(buildMark(mark, place({ ambient: 2 })), mark).toEqual(buildMark(mark, place({ ambient: 0 })));
  });

  it('a column has a head in front and a body behind, a mass sits on the ground in a block, a thread is thin', () => {
    // Heading pi/2 is east (+x): the head is at the front, the body trails west.
    const col = bounds(buildMark('column', place()));
    expect(col.x1).toBeGreaterThan(50);
    expect(col.x0).toBeLessThan(49);
    const thread = bounds(buildMark('trickle', place({ weight: 1 })));
    expect(thread.d).toBeLessThan(col.d);
    // A block has height: its top is above the ground it stands on.
    const block = buildMark('mass', place());
    const ys = block.positions.filter((_, i) => i % 3 === 1);
    expect(Math.max(...ys)).toBeGreaterThan(0);
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(0);
  });

  it('keeps everything on the ground it stands on, over a hill', () => {
    const hill = (x: number) => (x > 50 ? 3 : 0);
    for (const mark of ['column', 'mass', 'trickle', 'fleet'] as const) {
      const m = buildMark(mark, place({ ground: hill }));
      for (let i = 0; i < m.positions.length; i += 3) expect(m.positions[i + 1], mark).toBeGreaterThanOrEqual(hill(m.positions[i]) - 1e-9);
    }
  });

  // Each speck at the height of its own ground strings a swarm up a mountainside, on a map read from above (#225).
  it('lays a swarm out as one body at the height of its own place, however steep the side', () => {
    const steep = (x: number, z: number) => 3 * x - 5 * z;
    const level = buildMark('swarm', place({ ground: () => steep(50, 20) }));
    expect(buildMark('swarm', place({ ground: steep }))).toEqual(level);
  });

  it('lays each speck of a swarm flat, so a steep side does not smear it into a bar (#143)', () => {
    const m = buildMark('swarm', place({ ground: (x) => 4 * x }));
    // Two triangles a speck, six vertices, all at one height.
    for (let i = 0; i < m.positions.length; i += 18) {
      expect(new Set([0, 1, 2, 3, 4, 5].map((k) => m.positions[i + k * 3 + 1].toFixed(6))).size).toBe(1);
    }
  });

  it('puts a flight above the ground, with its shadow on the ground where it really is', () => {
    const f = buildMark('flight', place({ lift: 4, ground: () => 1 }));
    const ys = f.positions.filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(1, 1);
    expect(Math.max(...ys)).toBeGreaterThanOrEqual(5 - 1e-9);
    // The shadow is the dark part.
    const dark = f.shades.filter((s) => s < 0.4).length;
    expect(dark).toBeGreaterThan(0);
    expect(dark).toBeLessThan(f.shades.length);
  });
});

// #237: the wolves' specks were little squares on their corners, which is what a scene's diamond is
// (`.wd-mark span` in style.css, 13px turned 45 degrees): a hollow one and a pale speck read as one thing.
// A square on its corner fills half of the box round it; a dot fills most of it, on the ground and on the screen
// alike (the map's camera only scales north to south).
describe('no mark of a host is a diamond (#237)', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  type P = [number, number];
  /** Each convex piece drawn as a fan: its corners, by the corner its triangles start from. */
  const fans = (positions: number[]): P[][] => {
    const out = new Map<string, Map<string, P>>();
    for (let v = 0; v < positions.length / 3; v += 3) {
      const tri = [0, 1, 2].map((k): P => [positions[3 * (v + k)], positions[3 * (v + k) + 2]]);
      const apex = tri[0].join();
      const corners = out.get(apex) ?? out.set(apex, new Map()).get(apex)!;
      for (const p of tri) corners.set(p.join(), p);
    }
    return [...out.values()].map((m) => [...m.values()]);
  };
  /** How much of the box round a convex shape it fills. */
  const fill = (corners: P[]): number => {
    const cx = corners.reduce((s, p) => s + p[0], 0) / corners.length, cz = corners.reduce((s, p) => s + p[1], 0) / corners.length;
    const round = [...corners].sort((a, b) => Math.atan2(a[1] - cz, a[0] - cx) - Math.atan2(b[1] - cz, b[0] - cx));
    const area = Math.abs(round.reduce((s, p, i) => { const q = round[(i + 1) % round.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    const xs = corners.map((p) => p[0]), zs = corners.map((p) => p[1]);
    return area / ((Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)));
  };

  it('a scene\'s mark is a square turned on its corner, which fills half of its box', () => {
    expect(css.slice(css.indexOf('.wd-mark span {'), css.indexOf('}', css.indexOf('.wd-mark span {')))).toMatch(/width: 13px; height: 13px;[\s\S]*rotate\(45deg\)/);
    expect(fill([[0, -1], [1, 0], [0, 1], [-1, 0]])).toBeCloseTo(0.5);
  });

  it.each([1, 3, 5])('the swarm is round specks, halo and all (weight %i)', (weight) => {
    const m = buildMark('swarm', place({ weight, trail: [] }));
    const specks = fans(m.positions);
    expect(specks.length).toBe(2 * (6 + 3 * weight)); // each speck and its halo
    for (const speck of specks) {
      expect(speck.length).toBeGreaterThanOrEqual(6);
      expect(fill(speck)).toBeGreaterThan(0.7);
    }
  });

  it('the bead at the head of a thread is round too', () => {
    const beads = fans(buildMark('trickle', place({ weight: 1, trail: [] })).positions);
    expect(beads.length).toBe(2);
    for (const bead of beads) expect(fill(bead)).toBeGreaterThan(0.7);
  });
});
