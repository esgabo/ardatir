// The terrain against the real Beleriand geography (content/maps/beleriand.yaml, #142), read from the
// compiled public/data/ that `npm run content` writes (CI runs it before the tests).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ContentIndex, MapGeography } from '../src/data/types.ts';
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

  it('every Beleriand place stands on land, or within 1 unit of water', () => {
    expect(placed.length).toBeGreaterThan(20);
    const wet = placed.filter((p) => ['sea', 'lake'].includes(surfaceAt(geo, p.x, p.z)) && shoreDistance(geo, p.x, p.z, 1) >= 1);
    expect(wet.map((p) => p.id)).toEqual([]);
    for (const p of placed) expect(heightAt(geo, p.x, p.z), p.id).toBeGreaterThanOrEqual(-0.5);
  });

  it('Gondolin lies on the plain inside its ring of mountains, which stand higher than it', () => {
    const g = at('gondolin');
    expect(['land', 'forest']).toContain(surfaceAt(geo, g.x, g.z));
    for (const [x, z] of [[13, 24], [8, 19], [3, 24], [8, 29]]) expect(heightAt(geo, x, z), `ring at ${x},${z}`).toBeGreaterThan(h('gondolin') + 0.5);
  });

  it('Thangorodrim stands higher than the Iron Mountains round it', () => {
    expect(h('thangorodrim')).toBeGreaterThan(heightAt(geo, -15, -4));
  });

  it('the Great Sea lies west and south, and the Havens of Sirion stand on its shore', () => {
    expect(surfaceAt(geo, -29, 20)).toBe('sea');
    expect(surfaceAt(geo, 0, 56)).toBe('sea');
    expect(shoreDistance(geo, at('havens-of-sirion').x, at('havens-of-sirion').z, 1)).toBeLessThan(1);
    expect(surfaceAt(geo, 0, 20)).not.toBe('sea');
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
