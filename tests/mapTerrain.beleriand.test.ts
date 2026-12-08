// The terrain against the real Beleriand geography (content/maps/beleriand.yaml, #142), read from the
// compiled public/data/ that `npm run content` writes (CI runs it before the tests).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentIndex, MapGeography } from '../src/data/types.ts';
import { distanceToLine, distanceToPolygon } from '../src/data/geometry.ts';
import { buildTerrain, cellFor, heightAt, shoreDistance, surfaceAt } from '../src/scene/mapTerrain.ts';

const dir = process.env.MAP_DATA_DIR ?? path.resolve(import.meta.dirname, '../public/data');
const geoFile = path.join(dir, 'maps/beleriand.json');
const have = fs.existsSync(geoFile) && fs.existsSync(path.join(dir, 'index.json'));
const authored = fs.existsSync(path.resolve(import.meta.dirname, '../content/maps/beleriand.yaml'));

if (authored && !have) {
  it('the compiled Beleriand geography exists (run npm run content)', () => {
    throw new Error(`content/maps/beleriand.yaml exists but ${geoFile} (or index.json) is missing`);
  });
}

describe.skipIf(!have)('mapTerrain on the real Beleriand geography', () => {
  const geo = (have ? JSON.parse(fs.readFileSync(geoFile, 'utf8')) : undefined) as MapGeography;
  const index = (have ? JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')) : undefined) as ContentIndex;
  const placed = have ? index.places.flatMap((p) => (p.map ?? []).filter((m) => m.on === 'beleriand').map((m) => ({ id: p.id, x: m.x, z: m.z }))) : [];
  const at = (id: string) => placed.find((p) => p.id === id)!;
  const h = (id: string) => heightAt(geo, at(id).x, at(id).z);

  it('a ragged forest edge takes no place into a wood and none out of one (#179)', () => {
    expect(placed.filter((p) => surfaceAt(geo, p.x, p.z) === 'forest').map((p) => p.id).sort()).toEqual(
      ['brethil', 'cabed-en-aras', 'doriath', 'menegroth', 'nan-elmoth', 'vale-of-sirion']);
  });

  it('every Beleriand place stands on land, or within 1 unit of water', () => {
    expect(placed.length).toBeGreaterThan(20);
    const wet = placed.filter((p) => ['sea', 'lake'].includes(surfaceAt(geo, p.x, p.z)) && shoreDistance(geo, p.x, p.z, 1) >= 1);
    expect(wet.map((p) => p.id)).toEqual([]);
    for (const p of placed) expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(-0.5);
  });

  it('Gondolin lies on the plain inside its ring of mountains, which stand higher than it', () => {
    // The whole plain inside the ring is open land: no wood (Doriath's) reaches into Tumladen.
    for (const [x, z] of [[8, 24], [11, 24], [8, 27], [10, 27], [5, 24], [8, 21]]) expect(surfaceAt(geo, x, z), `plain at ${x},${z}`).toBe('land');
    for (const [x, z] of [[13, 24], [8, 19], [3, 24], [8, 29]]) expect(heightAt(geo, x, z), `ring at ${x},${z}`).toBeGreaterThan(h('gondolin') + 0.5);
  });

  it('Thangorodrim stands higher than the Iron Mountains round it', () => {
    expect(h('thangorodrim')).toBeGreaterThan(heightAt(geo, -15, -4));
  });

  it('the Great Sea lies west and south, and the Havens of Sirion stand on its shore', () => {
    expect(surfaceAt(geo, -29, 20)).toBe('sea');   // west of Nevrast's shore
    expect(surfaceAt(geo, 0, 56)).toBe('sea');
    expect(shoreDistance(geo, at('havens-of-sirion').x, at('havens-of-sirion').z, 1)).toBeLessThan(1);
    expect(surfaceAt(geo, 0, 20)).not.toBe('sea');
  });

  it('Hithlum is walled: no walk from Dor-lómin to Ivrin, or to the sea at Vinyamar, stays off the mountains', () => {
    const crosses = (a: string, b: string) => {
      for (let t = 0; t <= 1; t += 0.01) {
        const x = at(a).x + (at(b).x - at(a).x) * t, z = at(a).z + (at(b).z - at(a).z) * t;
        if (['mountain', 'snow'].includes(surfaceAt(geo, x, z))) return true;
      }
      return false;
    };
    expect(crosses('dor-lomin', 'ivrin')).toBe(true);
    expect(crosses('dor-lomin', 'vinyamar')).toBe(true);
    expect(crosses('dor-lomin', 'tol-sirion')).toBe(true);
  });

  it('rivers rise and end where they should: the Esgalduin does not rise on a mountain, every confluence on the river it meets', () => {
    const on = (r: string) => geo.rivers.find((q) => q.id === r)!.points!;
    const sirion = on('sirion');
    const dist = (p: [number, number], line: [number, number][]) => distanceToLine(p[0], p[1], line);
    for (const id of ['esgalduin']) {
      const src = on(id)[0];
      expect(['mountain', 'snow'], `${id} rises on a mountain`).not.toContain(surfaceAt(geo, src[0], src[1]));
    }
    for (const id of ['narog', 'teiglin', 'esgalduin']) {
      const end = on(id)[on(id).length - 1];
      expect(dist(end, sirion), `${id} joins the Sirion`).toBeLessThan(0.01);
    }
    const coast = geo.seas[0].points!;
    const gelion = on('gelion');
    expect(distanceToPolygon(gelion[gelion.length - 1][0], gelion[gelion.length - 1][1], coast), 'the Gelion reaches the sea').toBeLessThan(0.05);
  });

  it('Tumhalad lies west of the Narog, Nargothrond west of it too', () => {
    const narog = geo.rivers.find((r) => r.id === 'narog')!.points!;
    const eastOf = (id: string) => { const p = at(id); let best = Infinity, bx = 0; for (let i = 0; i < narog.length - 1; i++) { const [x0, z0] = narog[i], [x1, z1] = narog[i + 1]; if ((p.z - z0) * (p.z - z1) <= 0) { const f = (p.z - z0) / (z1 - z0 || 1); bx = x0 + (x1 - x0) * f; best = 0; } } return best === 0 ? bx - p.x : NaN; };
    expect(eastOf('tumhalad')).toBeGreaterThan(0.5);
    expect(eastOf('nargothrond')).toBeGreaterThan(0.5);
  });

  it('Vinyamar stands on the shore, where Ulmo came up from the sea', () => {
    expect(shoreDistance(geo, at('vinyamar').x, at('vinyamar').z, 1)).toBeLessThan(1);
  });

  it('Brethil lies between the Teiglin and the Sirion: no wood east of the Sirion', () => {
    const sirion = geo.rivers.find((r) => r.id === 'sirion')!.points!;
    for (let z = 30; z <= 37; z += 0.5) {
      const xs = sirion.slice(0, -1).flatMap(([x0, z0], i) => { const [x1, z1] = sirion[i + 1]; return (z - z0) * (z - z1) <= 0 && z1 !== z0 ? [x0 + (x1 - x0) * (z - z0) / (z1 - z0)] : []; });
      expect(surfaceAt(geo, xs[0] + 1, z), `east of the Sirion at z ${z}`).not.toBe('forest');
    }
  });

  it('Lake Mithrim is water and Dor-lómin beside it is land', () => {
    expect(surfaceAt(geo, -13.5, 11)).toBe('lake');
    expect(['land', 'forest']).toContain(surfaceAt(geo, at('dor-lomin').x, at('dor-lomin').z));
  });

  it('stays inside the triangle budgets', () => {
    expect(buildTerrain(geo, { cell: 1 }).triangles).toBeLessThan(60_000);
    expect(buildTerrain(geo, { cell: 2 }).triangles).toBeLessThan(20_000);
    expect(cellFor(geo, 60_000)).toBeLessThanOrEqual(1.2);
  });
});
