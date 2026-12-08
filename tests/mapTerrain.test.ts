import { describe, expect, it } from 'vitest';
import { boundsOf, buildTerrain, cellFor, forestTrees, heightAt, shoreDistance, surfaceAt } from '../src/scene/mapTerrain.ts';
import { distanceToSegment, insidePolygon } from '../src/data/geometry.ts';
import { albedoFor, PALETTES } from '../src/scene/mapPalette.ts';
import { FIXTURE_GEOGRAPHY as geo, FIXTURE_PLACES } from './fixtures/mapGeography.ts';

const at = (id: string) => FIXTURE_PLACES.find((p) => p.id === id)!;

describe('mapTerrain', () => {
  it('every middle-earth place stands on land', () => {
    // As #132's build check: a place on the water itself (Lake-town on the Long Lake) passes when it is
    // within 1 unit of a shore, because a coarse outline cannot say which side of a quay it stands.
    for (const p of FIXTURE_PLACES) {
      const surface = surfaceAt(geo, p.x, p.z);
      if (surface === 'sea' || surface === 'lake') expect(shoreDistance(geo, p.x, p.z, 1), p.id).toBeLessThan(1);
      else expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(0);
    }
  });

  it('Caradhras is higher than Rivendell, Rivendell higher than the Anduin', () => {
    const h = (id: string) => heightAt(geo, at(id).x, at(id).z);
    expect(h('caradhras')).toBeGreaterThan(h('rivendell'));
    expect(h('rivendell')).toBeGreaterThan(h('anduin'));
  });

  it('the sea at (−46, −4) is below 0', () => {
    expect(heightAt(geo, -46, -4)).toBeLessThan(0);
    expect(surfaceAt(geo, -46, -4)).toBe('sea');
  });

  it('names each surface: lake, forest, mountain, snow, land', () => {
    expect(surfaceAt(geo, 63, 13)).toBe('lake');
    expect(surfaceAt(geo, 20, 50)).toBe('forest');
    expect(surfaceAt(geo, 61, -15)).toBe('forest');
    expect(surfaceAt(geo, 36.5, 22)).toBe('snow');         // a tall range's crest
    expect(surfaceAt(geo, 38.6, 22)).toBe('mountain');     // its flank, just off the band
    expect(surfaceAt(geo, 0, 0)).toBe('land');
  });

  it('is a pure function: asking twice gives the same height', () => {
    expect(heightAt(geo, 12.3, 4.5)).toBe(heightAt(geo, 12.3, 4.5));
  });

  it('the same geography builds identical buffers', () => {
    const a = buildTerrain(geo, { cell: 4 });
    const b = buildTerrain(geo, { cell: 4 });
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(a.triangles).toBe(b.triangles);
  });

  it('is flat-shaded and vertex-coloured: three vertices a triangle, three colours a vertex', () => {
    const t = buildTerrain(geo, { cell: 4 });
    expect(t.positions.length).toBe(t.triangles * 9);
    expect(t.colors.length).toBe(t.triangles * 9);
  });

  it('stands on a slab with cut earth sides: nothing hangs below the slab floor, and the sides reach it', () => {
    const t = buildTerrain(geo, { cell: 4 });
    let lowest = Infinity;
    for (let i = 1; i < t.positions.length; i += 3) lowest = Math.min(lowest, t.positions[i]);
    expect(lowest).toBeLessThan(Math.min(0, heightAt(geo, -46, -4)));
  });

  it('cell 1 stays under 60 000 triangles; the low-quality cell under 20 000', () => {
    expect(buildTerrain(geo, { cell: 1 }).triangles).toBeLessThan(60_000);
    expect(buildTerrain(geo, { cell: 2 }).triangles).toBeLessThan(20_000);
  });

  it('the sea runs to the slab edge: the margin past the geography never invents a shore', () => {
    for (const x of [-60.5, -62, -63.9]) {
      expect(surfaceAt(geo, x, 0), `x ${x}`).toBe('sea');
      expect(heightAt(geo, x, 0), `x ${x}`).toBeLessThan(0);
    }
    // And the mesh's own west edge, at the sea's latitude, is below 0 all the way down the sea's length (short of its two ends, where its coast meets the edge).
    const t = buildTerrain(geo, { cell: 4 });
    let westEdge = 0, below = 0;
    for (let i = 0; i < t.positions.length; i += 3) {
      if (Math.abs(t.positions[i] - -64) < 1e-3 && t.positions[i + 2] > -39.9 && t.positions[i + 2] < 59.9 && t.positions[i + 1] > -0.99) {
        westEdge++; if (t.positions[i + 1] < 0) below++;
      }
    }
    expect(westEdge).toBeGreaterThan(0);
    expect(below).toBe(westEdge);
  });

  it('land beyond the geography stays land at the edge (the margin continues what is there)', () => {
    expect(surfaceAt(geo, 0, 100)).toBe('land');
  });

  it('a range that meets the water is not snow at sea level', () => {
    const coast: typeof geo = { ...geo, seas: [{ id: 'coast-sea', points: [[30, 60], [50, 60], [50, 80], [30, 80]] }], ranges: [{ id: 'coast-range', points: [[40, 40], [40, 62]], width: 3, height: 5, snow: true }] };
    expect(heightAt(coast, 40, 61)).toBeLessThan(0.3);
    expect(surfaceAt(coast, 40, 61)).not.toBe('snow');
  });

  it('cellFor picks a cell that keeps the mesh under a triangle budget', () => {
    const cell = cellFor(geo, 10_000);
    expect(cell).toBeGreaterThanOrEqual(1);
    expect(buildTerrain(geo, { cell }).triangles).toBeLessThanOrEqual(10_000);
    expect(cellFor(geo, 1_000_000)).toBe(1);
  });

  it('peak height and snow stop at the band: ground half a unit past a range is well below its crest', () => {
    const crest = heightAt(geo, 37, 22);
    expect(heightAt(geo, 39.5, 22)).toBeLessThan(crest * 0.5);   // 1 past the band (half 1.5)
    expect(surfaceAt(geo, 39.5, 22)).toBe('land');
    expect(surfaceAt(geo, 39.0, 22)).not.toBe('snow');
  });

  it('a range carries snow only when its geography says so, however tall it is (#143)', () => {
    const ash: typeof geo = { ...geo, ranges: [{ id: 'ash', points: [[38, -30], [37, 22]], width: 3, height: 5 }] };
    for (let z = -28; z < 20; z += 0.5) expect(surfaceAt(ash, 37.5, z), `z ${z}`).toBe('mountain');
  });

  it('a snowless range crossing a snowy one does not take its snow, nor give its bareness (#143)', () => {
    const crossed: typeof geo = { ...geo, ranges: [
      { id: 'white', points: [[38, -30], [37, 22]], width: 3, height: 5, snow: true },
      { id: 'ash', points: [[20, 0], [60, 0]], width: 3, height: 3 },
    ] };
    expect(surfaceAt(crossed, 37.5, 0)).toBe('snow');      // the taller, snowy one is on top there
    expect(surfaceAt(crossed, 50, 0)).toBe('mountain');    // away from it, the bare one is bare
  });

  it('cellFor stops on a budget no mesh can meet', () => {
    expect(cellFor(geo, 5)).toBeGreaterThan(1);
  });

  it('has no cliffs at a range\'s bounding box: the ground is the same either side of the farthest reach', () => {
    // The range's points span x 37–40, z −30–60; its band is 1.5 each side and its shoulder reaches 3 more.
    for (const past of [0.8, 1.2, 2, 3]) {
      const reach = 1.5 + past;
      for (const z of [-20, 0, 20]) expect(Math.abs(heightAt(geo, 40 + reach + 0.01, z) - heightAt(geo, 40 + reach - 0.01, z)), `east z ${z} ${past}`).toBeLessThan(0.03);
      for (const x of [37, 38, 40]) expect(Math.abs(heightAt(geo, x, -30 - reach - 0.01) - heightAt(geo, x, -30 - reach + 0.01)), `north x ${x} ${past}`).toBeLessThan(0.03);
    }
  });

  it('open edges are not coast: the frame of a sea is deep water, not a shore', () => {
    const framed: typeof geo = { ...geo, seas: [{ id: 'framed', points: [[-60, -40], [-40, -40], [-42, 10], [-60, 10]], open: [0, 3, 2] }] };
    // Edges 0 (top), 2 (the east side, standing for a gulf's mouth) and 3 (west) are open; only edge 1 (the coast) is not.
    expect(shoreDistance(framed, -59, 0, 50)).toBeGreaterThan(10);
    expect(heightAt(framed, -59, 0)).toBeLessThan(-0.3);
    expect(heightAt(framed, -64, 0)).toBeLessThan(-0.3);           // and the margin matches it: no step at the rim
  });

  it('the highest peaks of a height-4 range can be snow, and a height-5 range is snow throughout its band', () => {
    const tall: typeof geo = { ...geo, ranges: [{ id: 'white', points: [[38, -30], [37, 22]], width: 3, height: 4, snow: true }] };
    const seen = new Set<string>();
    for (let z = -28; z < 20; z += 0.5) seen.add(surfaceAt(tall, 37.5, z));
    expect(seen.has('snow') && seen.has('mountain')).toBe(true);
    for (let z = -28; z < 20; z += 0.5) expect(surfaceAt(geo, 37.5, z)).toBe('snow');
  });

  const ash: typeof geo = { ...geo, grounds: [{ id: 'ash', kind: 'ashen', points: [[-10, 20], [10, 20], [10, 40], [-10, 40]] }, { id: 'wide', kind: 'barren', points: [[30, 15], [70, 15], [70, 30], [30, 30]] }] };

  it('ground the geography names is that ground: ashen, with mountains and water still on top of it (#143)', () => {
    expect(surfaceAt(ash, 0, 30)).toBe('ashen');
    expect(surfaceAt(ash, 0, 0)).toBe('land');
    expect(surfaceAt(ash, 37, 22)).toBe('snow');      // the range runs through the barren polygon and wins
    expect(surfaceAt(ash, 63, 15.5)).toBe('lake');    // so does the lake
    expect(surfaceAt(ash, 50, 20)).toBe('barren');
  });

  /** The colours of the top faces whose middle satisfies `where`. */
  const faces = (g: typeof geo, where: (x: number, y: number, z: number) => boolean, palette = PALETTES.a) => {
    const t = buildTerrain(g, { cell: 2, palette });
    const out: { colour: number[]; ys: number[] }[] = [];
    for (let i = 0; i < t.triangles; i++) {
      const v = (k: number, a: number) => t.positions[i * 9 + k * 3 + a];
      const x = (v(0, 0) + v(1, 0) + v(2, 0)) / 3, y = (v(0, 1) + v(1, 1) + v(2, 1)) / 3, z = (v(0, 2) + v(1, 2) + v(2, 2)) / 3;
      if (where(x, y, z)) out.push({ colour: [t.colors[i * 9], t.colors[i * 9 + 1], t.colors[i * 9 + 2]], ys: [v(0, 1), v(1, 1), v(2, 1)] });
    }
    return out;
  };

  it('colours each face from the palette, with only a slight tone of its own, so a plain has no stripes (#143)', () => {
    for (const palette of [PALETTES.a, PALETTES.b]) {
      const want = albedoFor(palette.ashen, palette);
      const seen = faces(ash, (x, y, z) => y > -0.5 && x > -8 && x < 8 && z > 22 && z < 38, palette);
      expect(seen.length).toBeGreaterThan(50);
      for (const f of seen) f.colour.forEach((c, k) => expect(Math.abs(c / want[k] - 1)).toBeLessThan(0.035));
      expect(new Set(seen.map((f) => f.colour[0].toFixed(5))).size).toBeGreaterThan(seen.length / 2);
    }
  });

  it('a wood stands up from the ground as a canopy; the ground under its places is unchanged (#143)', () => {
    const wood = faces(geo, (x, _, z) => Math.hypot(x - 20, z - 50) < 3);
    const top = Math.max(...wood.flatMap((f) => f.ys));
    expect(top).toBeGreaterThan(heightAt(geo, 20, 50) + 0.15);
    expect(heightAt(geo, 20, 50)).toBeLessThan(0.3);
  });

  it('cuts the ground finer by a range that asks for it, with no gap where the fine faces meet the others (#143)', () => {
    const lone = (fine: boolean): typeof geo => ({ ...geo, seas: [], lakes: [], forests: [], rivers: [], ranges: [{ id: 'lone', points: [[0, 0], [0.4, -0.6]], width: 1.8, height: 5, ...(fine && { fine: true }) }, { id: 'far', points: [[-20, -12], [20, 12]], width: 3, height: 1 }] });
    const near = (t: ReturnType<typeof buildTerrain>) => {
      let count = 0;
      for (let i = 0; i < t.triangles; i++) if (Math.hypot((t.positions[i * 9] + t.positions[i * 9 + 3] + t.positions[i * 9 + 6]) / 3, (t.positions[i * 9 + 2] + t.positions[i * 9 + 5] + t.positions[i * 9 + 8]) / 3) < 1.5) count++;
      return count;
    };
    const coarse = buildTerrain(lone(false), { cell: 1 }), t = buildTerrain(lone(true), { cell: 1 });
    expect(near(t)).toBeGreaterThan(8 * near(coarse));
    // No gap: every edge of the top, seen from above, is shared by two faces at the same heights, or is the slab's rim.
    const edges = new Map<string, number>();
    for (let i = 0; i < t.triangles; i++) {
      const v = [0, 1, 2].map((k) => [0, 1, 2].map((a) => t.positions[i * 9 + k * 3 + a]));
      if (v.some(([, y]) => y < -0.9)) continue;                          // the walls
      for (let k = 0; k < 3; k++) {
        const key = [v[k], v[(k + 1) % 3]].map((p) => p.map((n) => n.toFixed(3)).join(',')).sort().join(' ');
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    }
    const { x0, x1, z0, z1 } = boundsOf(lone(true));
    const onRim = (p: string) => { const [x, , z] = p.split(',').map(Number); return [x - x0, x - x1, z - z0, z - z1].some((d) => Math.abs(d) < 0.01); };
    // A T-junction leaves a long edge used once beside short ones used once; allowed only where it is straight (no gap to see).
    const lonely = [...edges].filter(([key, n]) => n === 1 && !key.split(' ').every(onRim)).map(([key]) => key.split(' ').map((p) => p.split(',').map(Number)));
    const lies = (p: number[], [a, b]: number[][]) => {
      const d = [0, 1, 2].map((k) => b[k] - a[k]), len = d.reduce((s, v) => s + v * v, 0);
      const u = Math.max(0, Math.min(1, d.reduce((s, v, k) => s + v * (p[k] - a[k]), 0) / len));
      return Math.hypot(...[0, 1, 2].map((k) => p[k] - a[k] - d[k] * u)) < 0.003;
    };
    for (const edge of lonely) {
      expect(lonely.some((other) => other !== edge && lies([0, 1, 2].map((k) => (edge[0][k] + edge[1][k]) / 2), other))
        || lonely.filter((other) => other !== edge && lies([0, 1, 2].map((k) => (other[0][k] + other[1][k]) / 2), edge)).length > 1, `a gap at ${edge[0]}`).toBe(true);
    }
  });

  it('keeps a grid cut along coasts and finer by mountains inside its triangle budget (#143)', () => {
    const busy: typeof geo = { ...geo, ranges: geo.ranges.map((r) => ({ ...r, fine: true })) };
    for (const budget of [60_000, 20_000]) expect(buildTerrain(busy, { cell: 1, maxTriangles: budget }).triangles).toBeLessThanOrEqual(budget);
  });

  it('draws a coast along its outline, not in the steps of the grid (#143)', () => {
    // A slanting shore, so the grid cannot follow it by luck.
    const ring: [number, number][] = [[-30, -20], [-8, -20], [11, 33], [-30, 33]];
    const slant: typeof geo = { ...geo, seas: [{ id: 'slant', points: ring, open: [0, 2, 3] }] };
    for (const cell of [1, 2]) {
      const t = buildTerrain(slant, { cell });
      let wet = 0;
      for (let i = 0; i < t.triangles; i++) {
        const v = [0, 1, 2].map((k) => [0, 1, 2].map((a) => t.positions[i * 9 + k * 3 + a]));
        const inView = v.every(([x, y, z]) => y > -0.9 && x > -20 && x < 20 && z > -17 && z < 30); // not the walls or the frame
        if (!inView || !v.some(([, y]) => y < -0.01)) continue;
        wet++;
        // A face that goes under the water is water to its every corner: none of it is ashore, and it is painted so.
        for (const [x, , z] of v) {
          expect(insidePolygon(x, z, ring) || distanceToSegment(x, z, ring[1], ring[2]) < 0.01, `cell ${cell}: ${x.toFixed(2)}, ${z.toFixed(2)} is ashore`).toBe(true);
        }
        expect(t.colors[i * 9 + 2], 'painted as water').toBeGreaterThan(t.colors[i * 9]);
      }
      expect(wet).toBeGreaterThan(100);
    }
  });

  it('lays its faces unevenly, so a wood is no checkerboard and a range no rail; the slab stays square (#143)', () => {
    const t = buildTerrain(geo, { cell: 2 });
    const b = boundsOf(geo);
    const xs = new Set<string>();
    let outside = 0;
    for (let i = 0; i < t.triangles * 3; i++) {
      const x = t.positions[i * 3], z = t.positions[i * 3 + 2];
      xs.add(x.toFixed(2));
      if (x < b.x0 - 1e-3 || x > b.x1 + 1e-3 || z < b.z0 - 1e-3 || z > b.z1 + 1e-3) outside++;
    }
    expect(xs.size).toBeGreaterThan((4 * (b.x1 - b.x0)) / 2);   // far more places than the grid's columns
    expect(outside).toBe(0);
  });
});

describe('a wood\'s edge and its trees (#179)', () => {
  // The fixture's Mirkwood: a straight band eight units wide, from (60, −30) to (62, 0).
  const from = [60, -30], along = [2, 30];
  const len = Math.hypot(2, 30);
  /** The ground `off` units east of the middle of the band, a fraction `f` of the way down it. */
  const beside = (f: number, off: number): [number, number] => [from[0] + along[0] * f + (off * along[1]) / len, from[1] + along[1] * f - (off * along[0]) / len];
  const woodAt = (off: number) => Array.from({ length: 60 }, (_, i) => surfaceAt(geo, ...beside(0.1 + (i / 60) * 0.8, off)) === 'forest');

  it('is ragged: just inside its band it is wood here and open there, and never past it', () => {
    expect(woodAt(-3.6).some(Boolean)).toBe(true);
    expect(woodAt(-3.6).some((w) => !w)).toBe(true);
    // The geography's band is the most a wood claims (Brethil never crosses the Sirion), and its heart is wood.
    expect(woodAt(-4.1).some(Boolean)).toBe(false);
    expect(woodAt(-2).every(Boolean)).toBe(true);
  });

  it('stands trees on the wood and nowhere else, clear of the places named to it', () => {
    const clear = { x: 61, z: -15 };
    const trees = forestTrees(geo, { max: 5000, clear: [clear] });
    expect(trees.length).toBeGreaterThan(100);
    for (const t of trees) {
      expect(surfaceAt(geo, t.x, t.z)).toBe('forest');
      expect(Math.hypot(t.x - clear.x, t.z - clear.z)).toBeGreaterThan(1.4);
      expect(t.y).toBeGreaterThan(heightAt(geo, t.x, t.z));
    }
  });

  it('is the same wood every time, and no more of it than a device is asked to draw', () => {
    const some = forestTrees(geo, { max: 60 });
    expect(some).toEqual(forestTrees(geo, { max: 60 }));
    expect(some.length).toBeLessThanOrEqual(60);
    expect(some.length).toBeGreaterThan(40);
    // Thinned evenly over every wood, not the first one filled and the rest bare.
    expect(some.some((t) => t.z > 40)).toBe(true);
    expect(forestTrees(geo, { max: 0 })).toEqual([]);
  });
});
