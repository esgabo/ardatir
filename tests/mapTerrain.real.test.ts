// The terrain against the real Middle-earth geography (content/maps/, #132), read from the compiled
// public/data/ that `npm run content` writes (CI runs it before the tests). Skipped where that data
// is not there, so this branch stands without #132; MAP_DATA_DIR points it at another build.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { distanceToLine } from '../src/data/geometry.ts';
import type { ContentIndex, MapGeography } from '../src/data/types.ts';
import { QUALITY } from '../src/scene/quality.ts';
import { buildTerrain, cellFor, heightAt, shoreDistance, surfaceAt } from '../src/scene/mapTerrain.ts';

const dir = process.env.MAP_DATA_DIR ?? path.resolve(import.meta.dirname, '../public/data');
const geoFile = path.join(dir, 'maps/middle-earth.json');
const have = fs.existsSync(geoFile) && fs.existsSync(path.join(dir, 'index.json'));
const authored = fs.existsSync(path.resolve(import.meta.dirname, '../content/maps/middle-earth.yaml'));

// Once the geography is in content/, its compiled data must exist: a missing file is a failure, not a skip.
if (authored && !have) {
  it('the compiled Middle-earth geography exists (run npm run content)', () => {
    throw new Error(`content/maps/middle-earth.yaml exists but ${geoFile} (or index.json) is missing`);
  });
}

describe.skipIf(!have)(have ? 'mapTerrain on the real Middle-earth geography' : 'mapTerrain on the real Middle-earth geography (SKIPPED: no content/maps/middle-earth.yaml yet, #132 / PR 148)', () => {
  const geo = (have ? JSON.parse(fs.readFileSync(geoFile, 'utf8')) : undefined) as MapGeography;
  const index = (have ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : undefined) as ContentIndex;
  const placed = have ? index.places.flatMap((p) => (p.map ?? []).filter((m) => m.on === 'middle-earth').map((m) => ({ id: p.id, x: m.x, z: m.z }))) : [];

  it('every middle-earth place stands on land, or within 1 unit of water', () => {
    expect(placed.length).toBeGreaterThan(60);
    const wet = placed.filter((p) => ['sea', 'lake'].includes(surfaceAt(geo, p.x, p.z)) && shoreDistance(geo, p.x, p.z, 1) >= 1);
    expect(wet.map((p) => p.id)).toEqual([]);
    for (const p of placed) expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(-0.5);
  });

  it('no place outside a range stands on its snow or mountain; Dagorlad and the Fords of Isen are plain', () => {
    const peaks = placed.filter((p) => ['snow', 'mountain'].includes(surfaceAt(geo, p.x, p.z)));
    for (const p of peaks) {
      const near = geo.ranges.some((r) => r.points && distanceToLine(p.x, p.z, r.points) <= (r.width ?? 2) / 2 + 0.25);
      expect(near, `${p.id} is ${surfaceAt(geo, p.x, p.z)} but no range is within its band`).toBe(true);
    }
    expect(peaks.map((p) => p.id), 'snow on a place').not.toContain('dagorlad');
    const h = (id: string) => { const p = placed.find((q) => q.id === id)!; return heightAt(geo, p.x, p.z); };
    for (const id of ['dagorlad', 'fords-of-isen']) {
      expect(['land', 'forest', 'barren'], id).toContain(surfaceAt(geo, placed.find((q) => q.id === id)!.x, placed.find((q) => q.id === id)!.z));
      expect(h(id), id).toBeLessThan(h('caradhras') * 0.5);
    }
  });

  it('has no cliffs at any range\'s bounding box: the ground is the same either side of its farthest reach', () => {
    let worst = 0, where = '';
    for (const r of geo.ranges) {
      const alone = { ...geo, seas: [], lakes: [], ranges: [r] };   // another range's side, or a shore, must not be mistaken for this one's edge
      const pts = r.points ?? [];
      const xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
      for (const past of [0.8, 1.2, 2, 3]) {   // the foothills end at 0.8, the upland shoulder at 3: no box edge may cut either
        const reach = (r.width ?? 2) / 2 + past;
        const x0 = Math.min(...xs) - reach, x1 = Math.max(...xs) + reach, z0 = Math.min(...zs) - reach, z1 = Math.max(...zs) + reach;
        const step = (ax: number, az: number, bx: number, bz: number) => {
          const d = Math.abs(heightAt(alone, ax, az) - heightAt(alone, bx, bz));
          if (d > worst) { worst = d; where = `${r.id} at (${ax.toFixed(2)}, ${az.toFixed(2)}), ${past} past the band`; }
        };
        for (let x = x0; x <= x1; x += 0.25) { step(x, z0 - 0.01, x, z0 + 0.01); step(x, z1 - 0.01, x, z1 + 0.01); }
        for (let z = z0; z <= z1; z += 0.25) { step(x0 - 0.01, z, x0 + 0.01, z); step(x1 - 0.01, z, x1 + 0.01, z); }
      }
    }
    expect(worst, where).toBeLessThan(0.03);   // 0.02 apart on a smooth slope; a cliff was 0.16–0.4
  });

  const alongRange = (id: string, see: (x: number, z: number) => void) => {
    const pts = geo.ranges.find((r) => r.id === id)!.points!;
    for (let i = 0; i + 1 < pts.length; i++) {
      for (let f = 0; f < 1; f += 0.05) {
        for (const side of [-0.7, 0, 0.7]) see(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f + side, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f + side);
      }
    }
  };

  it('Mordor\'s walls are bare rock: no snow on the Mountains of Shadow or the Ash Mountains (#143)', () => {
    for (const id of ['ephel-duath', 'ered-lithui']) {
      let snow = 0;
      alongRange(id, (x, z) => { if (surfaceAt(geo, x, z) === 'snow') snow++; });
      expect(snow, id).toBe(0);
    }
  });

  it('Minas Tirith stands below the snows of Mindolluin, on no mountain face (#143)', () => {
    const city = placed.find((p) => p.id === 'minas-tirith')!;
    // The faces round the city's pin, not only the point under it: a face is coloured by its middle.
    for (const [dx, dz] of [[0, 0], [-0.3, 0], [0.3, 0], [0, -0.3], [0, 0.3]]) {
      expect(['land', 'forest'], `${dx}, ${dz}`).toContain(surfaceAt(geo, city.x + dx, city.z + dz));
    }
    const mountain = placed.find((p) => p.id === 'mindolluin')!;
    expect(surfaceAt(geo, mountain.x, mountain.z)).toBe('snow');
  });

  const surfaceOf = (id: string) => { const p = placed.find((q) => q.id === id)!; return surfaceAt(geo, p.x, p.z); };

  it('Mordor is ash, the Dead Marshes are marsh and the Battle Plain is barren, not meadow (#143)', () => {
    expect(surfaceOf('mordor')).toBe('ashen');
    expect(surfaceOf('barad-dur')).not.toBe('land');
    expect(surfaceOf('dead-marshes')).toBe('marsh');
    expect(surfaceOf('dagorlad')).toBe('barren');
    expect(surfaceOf('hobbiton')).toBe('land');
    expect(surfaceOf('henneth-annun')).not.toBe('ashen');   // Ithilien stays green, outside the wall
  });

  it('the Lonely Mountain and Mount Doom are mountains, and Dale below is not on one (#143)', () => {
    expect(surfaceOf('erebor')).toBe('mountain');
    expect(surfaceOf('orodruin')).toBe('mountain');
    expect(surfaceOf('dale')).not.toBe('mountain');
    const h = (id: string) => { const p = placed.find((q) => q.id === id)!; return heightAt(geo, p.x, p.z); };
    expect(h('erebor')).toBeGreaterThan(h('dale') + 1);
  });

  it('Mordor\'s ash is Gorgoroth and Lithlad; the worked fields of Nurn by their sea are not ash (#143)', () => {
    for (const [x, z] of [[67, 66], [80, 62], [88, 62]]) expect(surfaceAt(geo, x, z), `${x}, ${z}`).toBe('ashen');
    for (const [x, z] of [[70, 77], [80, 85], [90, 76], [86, 68.5]]) expect(surfaceAt(geo, x, z), `${x}, ${z}`).not.toBe('ashen');
  });

  it('the valley of Dale lies between two spurs of the Mountain, where the hosts of the battle stand (#143)', () => {
    // The elves took the southern spur, the men and Dáin the eastern (The Hobbit, ch. 17); the goblins filled the valley between.
    const valley = heightAt(geo, 74.45, -12.45);
    expect(heightAt(geo, 72.9, -11.1), 'the southern spur').toBeGreaterThan(valley + 0.5);
    expect(heightAt(geo, 76.15, -12.2), 'the eastern spur').toBeGreaterThan(valley + 0.5);
    expect(surfaceAt(geo, 74, -12)).not.toBe('mountain');
    expect(geo.ranges.filter((r) => r.fine).map((r) => r.id)).toEqual(['lonely-mountain', 'erebor-south-spur', 'erebor-east-spur']);
  });

  it('the White Mountains read as snowy on their highest peaks', () => {
    const wm = geo.ranges.find((r) => r.id === 'white-mountains')!;
    let snow = 0;
    for (let t = 0; t < 1; t += 0.01) {
      const pts = wm.points!, i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
      const f = t * (pts.length - 1) - i;
      if (surfaceAt(geo, pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f) === 'snow') snow++;
    }
    expect(snow).toBeGreaterThan(5);
  });

  it('Caradhras is higher than Rivendell, Rivendell higher than the Anduin', () => {
    const h = (id: string) => { const p = placed.find((q) => q.id === id)!; return heightAt(geo, p.x, p.z); };
    expect(h('caradhras')).toBeGreaterThan(h('rivendell'));
    expect(h('rivendell')).toBeGreaterThan(h('anduin'));
  });

  it('the sea at (−46, −4) is below 0, and the west edge of the slab is sea', () => {
    expect(heightAt(geo, -46, -4)).toBeLessThan(0);
    expect(surfaceAt(geo, -70, 0)).toBe('sea');
  });

  it('a ragged forest edge takes no place into a wood and none out of one (#179)', () => {
    expect(placed.filter((p) => surfaceAt(geo, p.x, p.z) === 'forest').map((p) => p.id).sort()).toEqual(
      ['barrow-downs', 'cerin-amroth', 'crickhollow', 'dol-guldur', 'druadan-forest', 'elvenking-halls', 'fangorn', 'forest-gate', 'lothlorien', 'mirkwood', 'old-forest']);
  });

  it('cell 1 stays under 60 000 triangles at the real extent; the low-quality cell under 20 000', () => {
    expect(buildTerrain(geo, { cell: 1 }).triangles).toBeLessThan(60_000);
    expect(buildTerrain(geo, { cell: 2 }).triangles).toBeLessThan(20_000);
    // The real extent is wider than 60 000 triangles at a cell of exactly 1, so the build coarsens by a hair; say how much.
    expect(cellFor(geo, 60_000)).toBeLessThanOrEqual(1.2);
    expect(cellFor(geo, 20_000)).toBeLessThanOrEqual(2);
  });

  it('the map cell each quality asks for builds the real map inside its budget, and the weaker the device the fewer the triangles', () => {
    const tri = (q: keyof typeof QUALITY) => buildTerrain(geo, { cell: QUALITY[q].mapCell }).triangles;
    expect(tri('high')).toBeLessThan(60_000);
    expect(tri('medium')).toBeLessThan(tri('high'));
    expect(tri('low')).toBeLessThan(20_000);
    expect(tri('low')).toBeLessThan(tri('medium'));
  });
});
