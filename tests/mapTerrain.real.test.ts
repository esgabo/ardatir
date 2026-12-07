// The terrain against the real Middle-earth geography (content/maps/, #132), read from the compiled
// public/data/ that `npm run content` writes (CI runs it before the tests). Skipped where that data
// is not there, so this branch stands without #132; MAP_DATA_DIR points it at another build.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { distanceToLine } from '../src/data/geometry.ts';
import type { ContentIndex, MapGeography } from '../src/data/types.ts';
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
      expect(['land', 'forest'], id).toContain(surfaceAt(geo, placed.find((q) => q.id === id)!.x, placed.find((q) => q.id === id)!.z));
      expect(h(id), id).toBeLessThan(h('caradhras') * 0.5);
    }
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

  it('cell 1 stays under 60 000 triangles at the real extent; the low-quality cell under 20 000', () => {
    expect(buildTerrain(geo, { cell: 1 }).triangles).toBeLessThan(60_000);
    expect(buildTerrain(geo, { cell: 2 }).triangles).toBeLessThan(20_000);
    // The real extent is wider than 60 000 triangles at a cell of exactly 1, so the build coarsens by a hair; say how much.
    expect(cellFor(geo, 60_000)).toBeLessThanOrEqual(1.2);
    expect(cellFor(geo, 20_000)).toBeLessThanOrEqual(2);
  });
});
